require("dotenv").config()
const fs = require("fs")
const strftime = require("strftime")
const axios = require("axios")
const epDir = "/var/www/energyprint/current"
const iconv = require("iconv-lite")
const s3Download = require("../../file_upload/s3-download")

async function main() {
    try {
        var d = new Date(Date.now() - 21600000)
        var dateString = strftime('%m%d%Y', d);
        var targetFileName = `Energyprint_Output_${dateString}-h.csv`
        var s3Url = `bill_cache/ardem/${dateString}/${targetFileName}`
        fs.readdir(`${epDir}/ardem_csvs`, async (err, files) => {
            if (!files.includes(targetFileName)) {
                try {
                    const downloadUrl = await s3Download(s3Url)
                    const req = axios.get(downloadUrl, {
                                                        headers: { "Content-Type": "application/json;charset=windows-1252" } , 
                                                        responseType: 'buffer', 
                                                        responseEncoding: "binary"
                                                    } )
                    const res = await req
                    const str = iconv.decode(Buffer.from(res.data, 'binary'), 'win1252');
                    // console.log(str)
                    fs.writeFileSync(`${epDir}/ardem_csvs/${targetFileName}`, str)
                    console.log("Successfully saved delivery file.")
                    process.exit()
                    
                } catch(err) {
                    // console.log(err)
                    console.log(`Historical delivery ${dateString} not found.`)
                    process.exit()
                }  
            } else {
                console.log("File exists already.")
                process.exit()
            }
        })
    } catch(e) {
        process.exit()
    }
}

main()