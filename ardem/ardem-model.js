require ("dotenv").config()

const db = require("../data/db-config")
const axios = require('axios')
const mo = require("moment")

const doRequest = require("../google-sheets/doRequest")
const Spreadsheet = require("../google-sheets/spreadsheet-model")
const ARDEM_METER_DENYLIST_SHEET_ID = "1V5Cv4hjfikEVCxieBAQIynKuhSpeo5QD_j-eBWTekQc"
const {numToSSColumn} = require("../helpers/sheets-helper")

function getUniqueAccountMeters(data) {
    return Object.values(data.reduce((r, o) => {
        const keyName = `${o.acct_num || ""}-${o.utility || ""}-${o.meter_number || ""}-${o.energy_type || ""}`
        r[keyName] = r[keyName] || o;
        return r;
    },{}));
}

const equalRows = (r1, r2) => {
    for (let i = 0; i < 4; i++) {
        if (r1[i] != r2[i]) return false
    }
    return true
}

Object.defineProperty(Array.prototype, "removeDuplicatesPresentIn", {
    value: function(arr) { return this.filter(m => arr.every(am => !equalRows(m, am)) )}
})

async function updateDenylist() {
    try {

        let res = await axios.get(`https://sheets.googleapis.com/v4/spreadsheets/${ARDEM_METER_DENYLIST_SHEET_ID}/values/Sheet1!A2:E900?key=${process.env.SHEETS_API_KEY}`)
        let existingRows = res.data.values; // rows already denied
        
        let allowedMetersRes = await axios.get(`https://sheets.googleapis.com/v4/spreadsheets/${ARDEM_METER_DENYLIST_SHEET_ID}/values/Sheet2!A2:E900?key=${process.env.SHEETS_API_KEY}`)
        let allowedRows = allowedMetersRes.data.values;
        
        let junkyardMetersRes = await axios.get(`https://sheets.googleapis.com/v4/spreadsheets/${ARDEM_METER_DENYLIST_SHEET_ID}/values/Sheet3!A2:E900?key=${process.env.SHEETS_API_KEY}`)
        let junkyardRows = junkyardMetersRes.data.values;
        
        let skippedBills = await db("ardem_bills")
            .whereNull("utility_account_meter_id")
            .andWhere({status: "PROCESSED_FORCE"})
            
        let skippedMeters = getUniqueAccountMeters(skippedBills)
        //format as row data array
        skippedMeters = skippedMeters.map(m => [(m.meter_number || '').trim(), (m.acct_num || '').trim(), (m.utility || '').trim(), (m.energy_type || '').trim(), mo().format('l')])
        // remove already listed meters
        skippedMeters = skippedMeters.removeDuplicatesPresentIn(existingRows) // filter out allowed meters fr)om skippedBill list
        // remove explicitly allowed meters
        skippedMeters = skippedMeters.removeDuplicatesPresentIn(allowedRows)
        // remove allowed meters from Sheet1 (should be done already, in theory)
        existingRows = existingRows.removeDuplicatesPresentIn(allowedRows)
        // add new entries to existing data
        if (junkyardRows) {
            skippedMeters = skippedMeters.removeDuplicatesPresentIn(junkyardRows)
        }
        const newRows = existingRows.concat(skippedMeters)
        
        const numberOfColumns = 5;
        const rowCount = newRows.length + 1
        if (!newRows.every(nr => existingRows.find(er => equalRows(er, nr)))) {
            console.log(`${existingRows.length} rows already existed. Writing ${newRows.length} rows...`)
            if (process.env.NODE_ENV == "production") {
                doRequest(api => Spreadsheet.updateValues(api, ARDEM_METER_DENYLIST_SHEET_ID, {range: `A2:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: newRows}))
            }
        } else {
            console.log(`Nothing to update.`)
            // process.exit()
        }
    } catch(e) {
        console.log(e)
        // process.exit()
    }
}

module.exports = {
    updateDenylist
}