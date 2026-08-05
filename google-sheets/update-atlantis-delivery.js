require ("dotenv").config()

const db = require("../data/dw-config")
const moment = require("moment")
const Spreadsheet = require("./spreadsheet-model")
const deliveries = require("../companies/deliveries")
const {numToSSColumn} = require("../helpers/sheets-helper")
const { getSheetsApiAsync } = require("./sheetsApiPromise")
const util = require('util')
const { getLegacyDelivery } = require("../companies/companies-model")
async function main() {
    const companyIds = [513]
    // const companyIds = [1995]
    const api = await getSheetsApiAsync()
    for (let i in companyIds) {
        const deliveryItems = deliveries[companyIds[i]]
        const sheetIdEntry = deliveryItems.find(d => d.sheetId)
        const sheetId = sheetIdEntry ? sheetIdEntry.sheetId : null
        const deliveryData = await getLegacyDelivery(513, {ignoreCache: true})
        if (sheetId) {
            for (let i in deliveryData) {
                const {rows, name} = deliveryData[i]
            
                const sheetData = [Object.keys(rows[0])] // property names as headers
                const numberOfColumns = sheetData[0].length;
                for (let i in rows) {
                    let row = rows[i]
                    row = Object.values(row).map(v => v === null ? "" : v)
                    
                    for (let i in row) { 
                        const cell = row[i]
                        if (Object.prototype.toString.call(cell) == "[object Date]") {
                            row[i] = moment(cell).format("L")
                        }
                    }
                    sheetData.push(row) // property values each row
                }

                const rowCount = sheetData.length
                
                await Spreadsheet.promises.updateValues(api, sheetId, {range: `'${name}'!A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData})
            }
            const sheetQuery = {spreadsheetId: sheetId}
            const ss = await api.spreadsheets.get(sheetQuery)
            const {sheets} = ss.data;
            for (let i in sheets) {
                sheetToUpdate = sheets[i]                
                // console.log(util.inspect(sheetToUpdate, {showHidden: false, depth: null, colors: true}))
              
                const currentBandedRange = sheetToUpdate.bandedRanges[0]
                const {rowCount, columnCount} = sheetToUpdate.properties.gridProperties
                var filterSettings = {
                    sheetId: sheetToUpdate.properties.sheetId,
                    
                }
                var setFilterSettings = {
                    range: {
                        sheetId: sheetToUpdate.properties.sheetId,
                        startRowIndex: 0,
                        endRowIndex: rowCount,
                        startColumnIndex: 0,
                        endColumnIndex: columnCount
                    }
                }
                
                const newBandedRange = {
                    bandedRange: {
                        ...currentBandedRange,
                        range: {
                            ...currentBandedRange.range,
                            endRowIndex: rowCount,
                            endColumnIndex: columnCount
                        }
                    },
                    fields: "*"
                }
                // clear filter
                // apply filter
                await Spreadsheet.promises.clearFilter(api, sheetId, {filterSettings})
                await Spreadsheet.promises.setFilter(api, sheetId, {filterSettings: setFilterSettings})
                await Spreadsheet.promises.updateBanding(api, sheetId, newBandedRange)


            }
        }
    }
    process.exit()
}

main()