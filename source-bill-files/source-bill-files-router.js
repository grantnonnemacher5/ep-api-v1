const router = require("express").Router()
const SourceBillFile = require('./source-bill-files-model')
const {uploadBillZip, uploadBillZipStream} = require("../file_upload/s3-upload")
const s3Download = require("../file_upload/s3-download")
const {exec} = require("child_process")
const fs = require('fs')
const { upload } = require("../config/s3")
const db = require("../data/db-config")
var archiver = require('archiver');
const { getTimestamps } = require("../helpers/timeHelpers")


router.post("/", async (req,res) => {
    console.log('req.body', req.body)
    const {utility_bill_ids, property_name, property_id, synchronous} = req.body;

    
    const jobTime = Date.now();

    let fileName = `${property_name ? property_name.replace(/[^a-z0-9]/ig, "") + "-" + property_id : jobTime}.zip`
    if (!utility_bill_ids) {
        res.status(400).json({success: false, message: "Please provide a comma-separated list of utility bill ids."})
        return
    }

    const url = await s3Download(`bill_cache/zips/${fileName}`)
    if (utility_bill_ids.length > 500 && !property_name && !synchronous) {
        res.status(200).json({success: true, downloadUrl: url, delay: true})
    }

    exec(`mkdir ./temp/${jobTime}`, async (stdout, stderr, err) => {    
        if (err) {
            console.log(stderr)
            return
        }
        const wroteFiles = await SourceBillFile.writeFiles(utility_bill_ids, jobTime)
        if (!wroteFiles) {
            res.status(400).json({success: false, message: "No source files were found for the entered bill ids."})
            return // send error and don't bother trying to zip if no files found
        }

        var output = fs.createWriteStream(`./temp/${fileName}`);
        var archive = archiver('zip');
        
        output.on('close', async function() {
            console.log("Uploading archive...")
            try {
                await uploadBillZipStream({fileName, zipName: `${process.env.NODE_ROOT}/temp/${fileName}`})
            } catch(e) {
                console.log(e)
            }
            console.log(url)
            exec(`rm -rf ./temp/${jobTime} ./temp/${fileName}`, (err, stderr, stdout) => console.log(err, stderr, stdout))
            if (utility_bill_ids.length <= 500 || property_name || synchronous) {
                await db("bill_exports").insert({export_type: "Property", export_id: property_id, s3_key: `bill_cache/zips/${fileName}`, ...getTimestamps()})
                res.status(200).json({success: true, downloadUrl: url})
            }  
        });
        
        archive.on('error', function(err){
            throw err;
        });

        archive.pipe(output);
        archive.directory(`./temp/${jobTime}`, false);
        archive.finalize();

        console.log("Compressing archive...")
    
        
    })

    
})

module.exports = router;