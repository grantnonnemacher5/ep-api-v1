require("dotenv").config()

const fs = require("fs");
const moment = require("moment");
const {uploadInterval} = require("../file_upload/s3-upload")
const parseCsv = (data, sep=';') => {
    data = data.split("\r\n")
    for (let i in data) { data[i] = data[i] ? data[i].split(sep) : null }
    return data.filter(d => d)
}

// future flow, nightly scrape
// for each SmartThermostat:
    // get last day's intervals (from vitality)
    // check if already in our cloud (s3)
    // if new, save

const intervalSizeInMinutes = (arr) => {
    const [p1,p2] = arr
    const t1 = moment(p1.Time)
    const t2 = moment(p2.Time)
    return t1.diff(t2) / 60000
}
// module.exports = filename => {

    var file = fs.readFileSync("./interval-data-sandbox/2.csv", "utf8")
    let intervalJson = []
    const intervalData = parseCsv(file, ",")
    const keys = intervalData.shift()
    
    for (let i in intervalData) { intervalJson.push(keys.reduce((a,v) =>  { 
        let newEntry;
         newEntry = +intervalData[i][keys.findIndex(k => k === v)] || intervalData[i][keys.findIndex(k => k === v)]
        return {...a, [v]: newEntry } 
    }, {})) }
    
    
    const start_time = intervalJson[0].Time
    const end_time = intervalJson[intervalJson.length-1].Time
    const fileName = `intervals.json`.replace(/\s/g, "")
    
    console.log(fileName)
    
    const data = JSON.stringify(intervalJson)
    
    uploadInterval({data, fileName}, 2)
    
    
// }