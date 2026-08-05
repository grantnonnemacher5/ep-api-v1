require ("dotenv").config()

const moment = require("moment")
const Spreadsheet = require("./spreadsheet-model")
const {numToSSColumn} = require("../helpers/sheets-helper")
const { getSheetsApiAsync } = require("./sheetsApiPromise")
const {findGapsForUAM, getCompanyUamsWithMetadata} = require ("../utility-account-meters/utility-account-meter-model")
const sheetId = '1nrIxNx2qNg2m-YHWK2OuxUyjXDgRTrVaZcCPj0YqLPk'

async function main() {
    try {
      const api = await getSheetsApiAsync()
   
         
      const rows = await getCompanyUamsWithMetadata(2480, ["Active", "Onboarding"])

      for (let row of rows) {
        const gaps = await findGapsForUAM(row.uam_id)

        row.gaps = gaps.map(g => g.map(d => d.toLocaleString()).join("-")).join(", ")

        row["Account Link"] = `${process.env.RAILS_URL.replace("/api", "")}/admin/utility_accounts/${row.utility_account_id}/edit`
        row["Meter Link"] = `${process.env.RAILS_URL.replace("/api", "")}/admin/utility_meters/${row.utility_meter_id}/edit`
        row["UAM Link"] = `${process.env.RAILS_URL.replace("/api", "")}/admin/utility_meters/${row.utility_meter_id}/utility_account_meters/${row.uam_id}/edit`
      }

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
      await Spreadsheet.promises.updateValues(api, sheetId, {range: `A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData})
    
      process.exit()
    } catch (e) {
      console.log(e)
      process.exit()
    }
}

main()