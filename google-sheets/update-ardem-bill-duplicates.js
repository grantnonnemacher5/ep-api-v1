require ("dotenv").config()

const db = require("../data/db-config")

const doRequest = require("./doRequest")
const mo = require("moment")
const Spreadsheet = require("./spreadsheet-model")
const ARDEM_UAM_SHEET_ID = "1V4_y2t_vyBxRnXDzH8gG4o2YkWtGwqnIn-EpxMqEMMU"
const {numToSSColumn} = require("../helpers/sheets-helper")

async function main() {

    const uams = await db("ardem_bill_duplicate_records")
    .join("ardem_bills", "ardem_bills.id", "ardem_bill_id")
    
    const sheetData = []
    for (let i in uams) {
        const uam = uams[i]
        const row = [uam.utility_account_meter_id, uam.utility, uam.acct_num, uam.meter_number, uam.energy_type,
            mo(uam.bill_invoice_date).format('l'), mo(uam.start_date).format('l'), mo(uam.end_date).format('l'), uam.usage_amount, uam.demand_amount, uam.usage_cost, uam.demand_cost, 
            uam.tax_cost, uam.other_applied_cost, uam.other_unapplied_cost, uam.interim_rate_cost, uam.service_cost, 
            uam.total_invoice_cost, uam.original_delivery_id, uam.duplicate_delivery_id, uam.pdf_source, uam.second_filename]
            sheetData.push(row) // property values each row
        }
    const numberOfColumns = sheetData[0].length;
        
    sheetData.push([`Generated ${new Date().toUTCString()}`])
    const rowCount = sheetData.length + 1
    doRequest(api => Spreadsheet.updateValues(api, ARDEM_UAM_SHEET_ID, {range: `A2:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData}))
}
main();