require("dotenv").config()

const axios = require("axios")
const s3Download = require("../file_upload/s3-download")
const db = require("../data/db-config")

const moment = require("moment")
const doRequest = require("./doRequest")
const Spreadsheet = require("./spreadsheet-model")
const {numToSSColumn} = require("../helpers/sheets-helper")
const DATE_INDICES = [9,10,11,25,26]
const emailer = require("../emailer/emailer")

const ARDEM_BROKEN_LINK_SHEET_ID = "1PM2x2JQaT78zod-GFo3R6D1K5NizquwDL4l5usCKrmw"


async function main() {
    try {
        const oneMonthAgo = moment().subtract(1, 'months').toDate()
        const ardemBills = await db("ardem_bills").where({link_works: false})
        for (let i in ardemBills) {
            bill = ardemBills[i]
            const {id, delivery_id, pdf_source} = bill

            try {
                const key = `bill_cache/ardem/${delivery_id.replace(/_1.csv$/i, "").replace(/[^\d]/gi, "")}/${pdf_source}`
                console.log(key)
                const url = await s3Download(key)
                const res = await axios.get(url, {responseType: 'arraybuffer'})
                if (res.data) {
                    console.log(id, "good")
                    await db("ardem_bills").where({id: id}).update({link_works: true})
                }
            } catch (err) {
                console.log(id, "bad")
            }
        }



        // UPDATE SHEET
        const brokenBills = await db("ardem_bills")
                                .where({link_works: false})
                                .orderBy("id", "asc")

        const oneHourAgo = new Date();
        oneHourAgo.setHours(oneHourAgo.getHours() - 1);

        if (brokenBills.find(b => new Date(b.created_at) > oneHourAgo)) {
            await emailer.send({
                to: "michael.harms@energyprint.com",
                subject: "⚠ Broken ARDEM Bill Files detected ⚠",
                body: "Please check the ARDEM Broken Links Google Sheet for details."
            })
        }
        const rows = brokenBills

        const sheetData = [Object.keys(rows[0])] // property names as headers
        const numberOfColumns = sheetData[0].length;
        for (let i in rows) {
            const bill = rows[i]
            const row = Object.values(bill).map(v => v === null ? "" : v)
            DATE_INDICES.forEach(idx => {
                if (row[idx]) row[idx] = moment(row[idx]).format("L") // convert isostring to date
            })
            sheetData.push(row) // property values each row
        }
        const whiteSpace = new Array(numberOfColumns).fill("")
        sheetData.push([`Generated ${new Date().toUTCString()}`, ...whiteSpace.slice(1)])
        for (let i = 0 ; i < 500; i++) {
            sheetData.push(whiteSpace)
        }
        // console.log(sheetData)
        const rowCount = sheetData.length
        doRequest(api => Spreadsheet.updateValues(api, ARDEM_BROKEN_LINK_SHEET_ID, {range: `A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData}))


    } catch (err) {
        console.log(err)
        process.exit()
    }
}

main()