require("dotenv").config()
const fs = require("fs")
const strftime = require("strftime")
const axios = require("axios")
const epDir = "/var/www/energyprint/current"
const iconv = require("iconv-lite")
const s3Download = require("../../file_upload/s3-download")

async function main() {
    var d = new Date(Date.now() - 21600000)
    var dateStrings = ["05302022",
        "06012022",
        "06022022",
        "06062022",
        "06072022",
        "06082022",
        "06092022",
        "06132022",
        "06142022",
        "06152022",
        "06172022",
        "06182022"];
        for (let i in dateStrings) {
        console.log(i)
        let dateString = dateStrings[i]
        console.log(dateString)
        try {

            var targetFileName = `Energyprint_Output_${dateString}.csv`
            var s3Url = `bill_cache/ardem/${dateString}/${targetFileName}`
            fs.readdir(`${epDir}/ardem_csvs`, async (err, files) => {
                console.log(`${epDir}/ardem_csvs`, files, targetFileName)
                if (!files.includes(targetFileName)) {
                try {
                    const downloadUrl = await s3Download(s3Url)
                    console.log(downloadUrl)
                    const req = axios.get(downloadUrl, {
                        headers: { "Content-Type": "application/json;charset=windows-1252" } , 
                        responseType: 'buffer', 
                        responseEncoding: "binary"
                    } )
                    const res = await req
                    const str = iconv.decode(Buffer.from(res.data, 'binary'), 'win1252');
                    console.log(str)
                    fs.writeFileSync(`${epDir}/ardem_csvs/${targetFileName}`, str)
                    console.log("Successfully saved delivery file.")
                    // process.exit()
                    
                } catch(err) {
                    console.log(err)
                    // process.exit()
                }  
            } else {
                console.log("File exists already.")
                // process.exit()
            }
        })
    } catch(e) {
        console.log(e)
    }
    }
}

main()