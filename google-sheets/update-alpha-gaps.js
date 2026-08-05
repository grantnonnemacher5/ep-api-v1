require ("dotenv").config()

const moment = require("moment")
const Spreadsheet = require("./spreadsheet-model")
const {numToSSColumn} = require("../helpers/sheets-helper")
const { getSheetsApiAsync } = require("./sheetsApiPromise")
const {findGapsForUAM, getCompanyUamsWithMetadata} = require("../utility-account-meters/utility-account-meter-model")
const sheetId = '15WDV2Xb4u7T3CqSVFh_bB8trdEss2TIFLBEgkMNeMXA'
const {applyDefaultFilters} = require("./spreadsheet-helpers")
const writeSqlToGoogleSheet = require("./helpers/write-sql-to-google-sheet")

async function main() {
    try {
      const api = await getSheetsApiAsync()
   
         
      const rows = await getCompanyUamsWithMetadata(2806, ["Active", "Onboarding"])

      for (let row of rows) {
        const gaps = await findGapsForUAM(row.uam_id)

        row.gaps = gaps.map(g => g.map(d => d.toLocaleString()).join("-")).join(", ")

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
      await Spreadsheet.promises.updateValues(api, sheetId, {range: `'Gaps'!A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData})

      const accountAccessSql = `
      select distinct 
        uc.name, 
        ua.acct_num, 
        ua.latest_invoice_date, 
        REPLACE(ua.delivery_method, 'Invoyage', 'Invoiage') AS delivery_method,
        ua.online_access_url
      FROM textract_bills as tb
      JOIN utility_accounts as ua ON ua.id = tb.utility_account_id
      JOIN utility_companies as uc ON uc.id = ua.utility_company_id
      where tb.company_id = 2806
      order by uc.name, ua.acct_num
      `
      await await writeSqlToGoogleSheet(accountAccessSql, sheetId, "Account Access")


      await applyDefaultFilters(sheetId)

      process.exit()
    } catch (e) {
      console.log(e)
      process.exit()
    }
}

main()