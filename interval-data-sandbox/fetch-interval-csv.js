require("dotenv").config()

const axios = require("axios")
const s3Download = require("../file_upload/s3-download")

const targetFile = `intervals/thermostats/test/2022-06-169:10AM-2022-06-108:10PM.json`

// module.exports = targetFile => {
async function main() {
    // const prefix = "intervals/thermostats/test" // remove "Test" and use thermostat id as prefix
    // targetFile = prefix + targetFile
    try {
        const url = await s3Download(targetFile)
        const res = await axios.get(url)
        const intervals = res.data;
        console.log(intervals)
        // return intervals
    } catch(e) {
        console.error(e)
    }
}
    
main()