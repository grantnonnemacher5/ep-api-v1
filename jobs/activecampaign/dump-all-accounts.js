require ("dotenv").config()

const fs = require("fs")

const moment = require("moment")

const doRequest = require("../../google-sheets/doRequest")
const Spreadsheet = require("../../google-sheets/spreadsheet-model")
const UNPAIRED_AC_ACCOUNT_SHEET = "1sbk16CMPmqHq50ffB0AtVyxyQYvbwijTvVfah08xtCc"
const {numToSSColumn} = require("../../helpers/sheets-helper")



async function main() {

    // const pairedAccounts = JSON.parse(fs.readFileSync('./ac-accounts-with-metadata-and-ucids.json')).filter(acc => acc.utility_company_id)
    // console.log(pairedAccounts.map(acc => [acc.utility_company_id, acc["Service Area"]]))
    const accounts = JSON.parse(fs.readFileSync('./all-accounts-unscoped.json'))

    console.log(accounts.length)


    const accountKeys = [ ...new Set(accounts.map(a => Object.keys(a)).flat()) ].filter(k => k != "contacts")

    const contactKeys = [ ...new Set(accounts.map(a => a.contacts.map(c => Object.keys(c)).flat()).flat())]

    console.log(accountKeys)
    console.log(contactKeys)

    const allContacts = []

    for (let i in accounts) {
        let acc = accounts[i]
        if (acc.contacts.length) {
            acc.contacts.forEach(c => {
                allContacts.push({...acc, ...c})
            })
        } else {
            allContacts.push(acc)
        }
    }

    const rows = allContacts.map(c => [...accountKeys.map(k => c[k]), ...contactKeys.map(k => c[k])])

    const sheetData = [[...accountKeys, ...contactKeys]] // property names as headers
    console.log(sheetData)
    for (let i in rows) {
        const account = rows[i]
        console.log(account)
        const row = account.map(v => [null, undefined].includes(v) ? "" : v.toString())
        
        sheetData.push(row) // property values each row
    }
    const numberOfColumns = sheetData[0].length;
    // const whiteSpace = new Array(numberOfColumns).fill("")
    // sheetData.push([`Generated ${new Date().toUTCString()}`, ...whiteSpace.slice(1)])
    // for (let i = 0 ; i < 500; i++) {
    //     sheetData.push(whiteSpace)
    // }
    const rowCount = sheetData.length
    console.log(numberOfColumns)
    doRequest(api => Spreadsheet.updateValues(api, UNPAIRED_AC_ACCOUNT_SHEET, {range: `A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData}))

}
main()
