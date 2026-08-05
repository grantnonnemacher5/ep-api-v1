const s3 = require("../config/s3");
const db = require('../data/db-config');
const uj_creds = require("../config/urjanet").creds;
const {getTimestamps} = require("../helpers/timeHelpers")
const {getDateYYYYMMDD} = require("../helpers/dateHelpers")
const fs = require("fs")
const s3Download = require("./s3-download")
const {fetchAndApplyMetadata} = require("../textract/textract-helpers")
const {processItemsInBatches} = require("../helpers/async-helpers")
const {calculateChecksumFromBuffer} = require("../helpers/cryptoHelpers")
const {getAllContents} = require("../textract/s3-helpers")

const axios = require("axios")
const TextractHelpers = require("../textract/textract-helpers")

const {headers} = require("../config/utilityapi")

const timestamps = {created_at: new Date(), updated_at: new Date()}

module.exports = {
    uploadLoa,
    uploadUtilityApiPdf,
    uploadUrjanetApiPdf,
    uploadInterval,
    uploadBillZip,
    uploadBillZipStream,
    uploadDelivery,
    uploadTextractBill,
    uploadPromise,
    uploadCustomerPublicBill
}

function uploadPromise(params) {
    return new Promise((resolve, reject) => {
        s3.upload(params, async (err, data) => {
            if (err) {
                reject(err)
            }
            resolve(data)
        })
    })
}

async function uploadUrjanetApiPdf(bill, timeout=10000) {

    const billPdfUrl = bill.SourceLink;
    // console.log(billPdfUrl)
    if (!billPdfUrl) return
    let res;
    const fileRecordParams = {source: "Urjanet", source_bill_id: bill.PK};
    try {
        res = await axios.get(billPdfUrl, {responseType: 'arraybuffer', headers, ...uj_creds, timeout }, uj_creds)
    } catch(e) {
        res = null
        // console.log(e)
    }
    
    if (!res) return
    const file = {
        buffer: res.data,
        name: `${bill.PK}.pdf`
    }

    const params = {
        Bucket: process.env.S3_BUCKET_NAME,
        Key: `bill_cache/urjanet/${file.name}`,
        Body: file.buffer,
        ContentType: "application/pdf",
        CacheControl: 'max-age=172800'
    }
    const existingFile = await db("source_bill_files").where(fileRecordParams).first()
    if (existingFile) return
    s3.upload(params, async (err, data) => {
        if (err) {
            // console.log(err)
        }
        console.log("success")
        try {

            await db("source_bill_files").insert({ ...timestamps, ...fileRecordParams})
        } catch (e) {
            console.log(e)
        }
    })
}

async function uploadUtilityApiPdf(bill) {
    const billPdf = bill.sources.find(s => s.type === 'pdf')
    if (!billPdf) return 
    const url = billPdf.raw_url

    const res = await axios.get(url, {responseType: 'arraybuffer', headers })

    const file = {
        buffer: res.data,
        name: `${bill.uid}.pdf`
    }

    const params = {
        Bucket: process.env.S3_BUCKET_NAME,
        Key: `bill_cache/utilityapi/${file.name}`,
        Body: file.buffer,
        ContentType: "application/pdf",
        CacheControl: 'max-age=172800'
    }

    s3.upload(params, async (err, data) => {
        if (err) {
            console.log(err)
        }
        console.log("file uploaded", data)
        await db("uapi_bills").where({uapi_bill_uid: bill.uid}).update({pdf_saved: true})
        await db("source_bill_files").insert({
            ...getTimestamps(),
            source: "UtilityAPI",
            source_bill_id: bill.uid
        })
    })

}

async function uploadAndGetMetadataForTextractBill(file, params = {}) {
    try {
        console.log(file);
        const prefix = params.prefix;
        const newFileParams = {
            fileName: file.originalname,
            data: file.buffer
        };
        const { fileName, data } = newFileParams;
        const s3Key = `${prefix}${fileName}`;

        const s3Params = {
            Bucket: process.env.S3_BUCKET_NAME,
            Key: s3Key,
            Body: data,
            ContentType: file.mimetype,
            CacheControl: 'max-age=172800'
        };

        console.log("s3Params for upload", s3Params);
        await uploadPromise(s3Params);
        console.log("Uploaded file.");
    } catch (e) {
        console.log(e);
        throw e; // Re-throw the error for proper error handling upstream
    }
}

async function uploadTextractBill(files, params={}) {
    try {
        const currentDateString = getDateYYYYMMDD()
        const prefix = `ml/${currentDateString}/`
        const existingFiles = await getAllContents(prefix);
        
        params.prefix = prefix;
        // Process each file
        const filesToProcess = []
        for (let file of files) {
            const fileChecksum = await calculateChecksumFromBuffer(file.buffer);
            const existingFile = existingFiles.find(f => f.Key === `${prefix}${file.originalname}`);

            // Check if file with the same name and checksum exists
            // if (existingFile && existingFile.ETag === `"${fileChecksum}"`) {
            //     console.log(`Duplicate file skipped: ${file.originalname}`);
            //     continue;
            // }

            // Handle files with the same name but different checksum
            if (existingFile) {
                let appendNumber = 1;
                // Splitting the filename from its extension
                let fileNameParts = file.originalname.split('.');
                let extension = fileNameParts.pop();
                let baseName = fileNameParts.join('.');
            
                // Generating the new filename with number appended before the extension
                let newFileName = `${baseName}[${appendNumber}].${extension}`;
                while (existingFiles.some(f => f.Key === `${prefix}${newFileName}`)) {
                    appendNumber++;
                    newFileName = `${baseName}[${appendNumber}].${extension}`;
                }
                file.originalname = newFileName;
            }
            filesToProcess.push(file)
        }
        if (filesToProcess.length) {
            await processItemsInBatches(filesToProcess, 10, uploadAndGetMetadataForTextractBill, params)
        }
        return filesToProcess.map(f => f.originalname)
    } catch(e) { console.log(e)}
}

async function uploadCustomerPublicBill(files, params = {}) {
    try {
        const prefix = `bill_cache/uploaded_request_bills/`;
        const existingFiles = await getAllContents(prefix);
    
        params.prefix = prefix;
        console.log("Uploading files from PublicBill:", files)
        for (let file of files) {
            if (file.buffer.length === 0) {
            console.log(`Empty file skipped: ${file.originalname}`);
            continue;
            }
    
            const fileChecksum = await calculateChecksumFromBuffer(file.buffer);
            let currentName = file.originalname;
            let existingFile = existingFiles.find(f => f.Key === `${prefix}${currentName}`);
    
            if (existingFile && existingFile.ETag === fileChecksum) {
            console.log(`Duplicate file skipped: ${currentName}`);
            continue;
            }
    
            if (existingFile) {
                let appendNumber = 1;
                let fileNameParts = currentName.split('.');
                let extension = fileNameParts.pop();
                let baseName = fileNameParts.join('.');
                let newFileName = `${baseName}[${appendNumber}].${extension}`;
                while (existingFiles.some(f => f.Key === `${prefix}${newFileName}`)) {
                    appendNumber++;
                    newFileName = `${baseName}[${appendNumber}].${extension}`;
                }
                file.originalname = newFileName;
            }
            console.log(file);

            const newFileParams = {
                fileName: file.originalname,
                data: file.buffer
            };
            const { fileName, data } = newFileParams;
            const s3Key = `${prefix}${fileName}`;



    
            const s3Params = {
                Bucket: process.env.S3_BUCKET_NAME,
                Key: s3Key,
                Body: data,
                ContentType: file.mimetype,
                CacheControl: 'max-age=172800'
            };
    

            console.log("s3Params for upload", s3Params);
            await uploadPromise(s3Params);


            const savedFile = await db("uploaded_request_bills").where({form_file_file_name: file.originalname}).first()

            if (!savedFile) {
                const [newId] = await db("uploaded_request_bills").insert({
                    ...getTimestamps(),
                    user_id: 6165,
                    form_file_file_name: file.originalname,
                    form_file_content_type: file.mimetype,
                    form_file_file_size: file.buffer.length,
                    form_file_updated_at: new Date(),
                    status: "UNPROCESSED", 
                    company_id: params.company_id,
                    request_id: params.request_id || null,
                    utility_account_id: params.request_id ? params.request_id.split("-")[0] : ""
                })
                
                s3Params.Key = s3Params.Key.replace(/(\.[^/.]+)$/, `-${newId}$1`);
            } else {
                s3Params.Key = s3Params.Key.replace(/(\.[^/.]+)$/, `-${savedFile.id}$1`);
            }

            console.log("s3Params for upload", s3Params);
            await uploadPromise(s3Params);

        }
    } catch (e) {
      console.log(e);
      throw e;
    }
  }



async function uploadInterval(newFileParams, thermostatId="test") {
    // todo - unique id for thermostat - use Ecobee / xc / whatever id?
    const prefix = `intervals/thermostats/${thermostatId}/`
    const {fileName, data} = newFileParams

    const params = {
        Bucket: process.env.S3_BUCKET_NAME,
        Key: `${prefix}${fileName}`,
        Body: data,
        ContentType: "text/plain",
        CacheControl: 'max-age=172800'
    }

    console.log(params.Bucket)

    s3.upload(params, (err, data) => {
        if (err) {
            console.log(err)
        }
        console.log("file uploaded", data)
    })

}

async function uploadBillZip(newFileParams) {
    return new Promise(resolve => {
        const {fileName, data} = newFileParams
        const prefix = `bill_cache/zips/`
        
        const params = {
            Bucket: process.env.S3_BUCKET_NAME,
            Key: `${prefix}${fileName}`,
            Body: data,
            ContentType: "application/zip",
            CacheControl: 'max-age=172800'
        }
        
        s3.upload(params, (err, data) => {
            if (err) {
                console.log(err)
            }
            console.log("file uploaded", data)
            resolve(true)
        })    
    })
}

async function uploadBillZipStream(newFileParams) {
    return new Promise(resolve => {

        const {fileName, zipName} = newFileParams
        const body = fs.createReadStream(zipName)
        const prefix = `bill_cache/zips/`
        
        const params = {
            Bucket: process.env.S3_BUCKET_NAME,
            Key: `${prefix}${fileName}`,
            Body: body,
            ContentType: "application/zip",
            CacheControl: 'max-age=172800'
        }
        
        s3.upload(params).on('httpUploadProgress', console.log).send((e, d) => {console.log(e,d); resolve(true)}) 
    })
}

async function uploadLoa(file, user_id) {
    const extensions = {
        "application/pdf" : ".pdf",
        "image/tiff" : ".tiff",
        "image/png" : ".png",
        "image/jpeg " : ".jpeg",
        "image/gif" : ".gif"
    }
    console.log(extensions[file.mimetype])
    if (!extensions[file.mimetype]) return
    
    const [nextId] = await db("onboarding_new_properties").orderBy("id", "desc").limit(1)
    console.log(nextId.id)


    const newFile = {
        ...timestamps,
        user_id: user_id,
        form_file_file_name: file.originalname,
        form_file_content_type: file.mimetype,
        form_file_file_size: 550000,
        form_file_updated_at: timestamps.updated_at,
        form_file_file_size: file.size,
        new_property_id: nextId.id
    
    }
    const [newFormId] = await db("onboarding_uploaded_forms").insert(newFile)

    const params = {
        Bucket: process.env.S3_BUCKET_NAME,
        Key: `onboarding/auth_forms/${newFormId}${extensions[file.mimetype]}`,
        Body: file.buffer,
        ContentType: file.mimetype,
        CacheControl: 'max-age=172800'
    }

    s3.upload(params, (err, data) => {
        if (err) {
            console.log(err)
        }
        console.log("file uploaded", data)
    })

}

async function uploadDelivery(file, name) {

    return new Promise(async resolve => {

        const params = {
            Bucket: process.env.S3_BUCKET_NAME,
            Key: `deliveries/temp/${file.originalname}`,
            Body: file.buffer,
            ContentType: file.mimetype,
            CacheControl: 'max-age=172800'
        }
        
        s3.upload(params, async (err, data) => {
            if (err) {
                console.log(err)
            }
            const downloadUrl = await s3Download(params.Key)
            console.log("file uploaded", data)
            console.log("downloadUrl", downloadUrl)
            resolve(downloadUrl)
        })
    })

}
