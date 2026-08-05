require ("dotenv").config()

const fs = require("fs")

const moment = require("moment")

const doRequest = require("../../google-sheets/doRequest")
const Spreadsheet = require("../../google-sheets/spreadsheet-model")
const UNPAIRED_AC_ACCOUNT_SHEET = "1Cnc9PQshfhVDcNKEZnqNNVcoeLRQGXvsWDhYSepHb74"
const {numToSSColumn} = require("../../helpers/sheets-helper")



async function main() {

    // const pairedAccounts = JSON.parse(fs.readFileSync('./ac-accounts-with-metadata-and-ucids.json')).filter(acc => acc.utility_company_id)
    // console.log(pairedAccounts.map(acc => [acc.utility_company_id, acc["Service Area"]]))
    const accounts = JSON.parse(fs.readFileSync('./ac-accounts-with-metadata-no-ucid.json')).filter(acc => acc["Record Type"] == "Utility")
    const pairedAccountIds = JSON.parse(fs.readFileSync('./ac-accounts-with-metadata-and-ucids.json')).filter(acc => acc.utility_company_id).map(a => a.id)
    let unpairedAccounts = accounts.filter(acc => !pairedAccountIds.includes(acc.id))
    console.log(pairedAccountIds)
    console.log(unpairedAccounts.length)
    // fs.writeFile("ac-unpaired-utilities.json", JSON.stringify(unpairedAccounts), (err) => {
    //     console.log("wrote file")
    //     process.exit()
    // });

    const rows = unpairedAccounts.map(r => [r.name, r["Record Type"], r.City, r['State/Province'], r.id])
    console.log(rows)

    const sheetData = [["Name", "Record Type", "City", "State", "AC Account Id"]] // property names as headers
    console.log(sheetData)
    for (let i in rows) {
        const uam = rows[i]
        console.log(uam)
        const row = Object.values(uam).map(v => [null, undefined].includes(v) ? "" : v.toString())
        
        sheetData.push(row) // property values each row
    }
    const numberOfColumns = [ ...new Set(sheetData.map(s => s.length))].sort().reverse()[0];
    // const whiteSpace = new Array(numberOfColumns).fill("")
    // sheetData.push([`Generated ${new Date().toUTCString()}`, ...whiteSpace.slice(1)])
    // for (let i = 0 ; i < 500; i++) {
    //     sheetData.push(whiteSpace)
    // }
    const rowCount = sheetData.length
    console.log(numberOfColumns)
    // doRequest(api => Spreadsheet.updateValues(api, UNPAIRED_AC_ACCOUNT_SHEET, {range: `A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData}))

}
main()
