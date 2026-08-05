const db = require("../data/db-config")
const {arrayUniq} = require("../helpers/arrayHelpers")
const {uploadInterval} = require("../file_upload/s3-upload")
const s3Download = require("../file_upload/s3-download")
const axios = require("axios")

async function getIntervals(id) {
    let targetFile = `${id}/intervals.json` // all in one file for now - TODO: figure out best size for scalability. by week? day? year 
    const prefix = "intervals/thermostats/" // remove "Test" and use thermostat id as prefix
    targetFile = prefix + targetFile
    try {
        const url = await s3Download(targetFile)
        const res = await axios.get(url)
        const intervals = res.data;
        return intervals
    } catch(e) {
        console.error(e)
    }
}

function getAll() {
    return db("smart_thermostats")
}

async function getData(id) {
    let thermostat;
    try {
        thermostat = await db("smart_thermostats").where({ id }).first()
        thermostat.intervals = []
        const intervals = await getIntervals(id)
        thermostat.intervals = intervals.reverse();
        return thermostat
    } catch(e) { 
        console.log(e)
        thermostat.intervals = []
        return thermostat
    }
}

module.exports = {
    getAll,
    getData
}