const fs = require("fs");
const moment = require("moment");

const parseCsv = (data, sep=';') => {
    data = data.split("\r\n")
    for (let i in data) { data[i] = data[i] ? data[i].split(sep) : null }
    return data.filter(d => d)
}

const intervalSizeInMinutes = (arr) => {
    const [p1,p2] = arr
    const t1 = moment(p1.Time)
    const t2 = moment(p2.Time)
    return t1.diff(t2) / 60000
}

var file = fs.readFileSync("Test - Historian.csv", "utf8")
let intervalJson = []
const intervalData = parseCsv(file)
const keys = intervalData.shift()

for (let i in intervalData) { intervalJson.push(keys.reduce((a,v) =>  { return {...a, [v]: intervalData[i][keys.findIndex(k => k === v)] } }, {})) }

intervalJson = intervalJson.map(obj => { return {...obj, Time: new Date(obj.Time) } }).sort((a,b) => b.Time - a.Time)
const interval = intervalSizeInMinutes(intervalJson) 
console.log(intervalJson.slice(0,2))
const cutoff = intervalJson.findIndex((dataPoint, index) => index && moment(intervalJson[index-1].Time).diff(moment(dataPoint.Time)) / 60000 != interval )

intervalJson = intervalJson.slice(0,cutoff)
intervalJson = intervalJson.sort((a,b) => a.Time - b.Time)

const start_time = intervalJson[0].Time
const end_time = intervalJson[intervalJson.length-1].Time

console.log({
    fetched_at: new Date(),
    data_points: intervalJson,
    start_time, 
    end_time, 
    interval_size: `${interval}m`,
})
