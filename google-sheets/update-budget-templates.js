require ("dotenv").config()
const writeSqlToGoogleSheet = require("./helpers/write-sql-to-google-sheet")

const db = require("../data/dw-config")
const moment = require("moment")
const Spreadsheet = require("./spreadsheet-model")
const deliveries = require("../companies/deliveries")
const {numToSSColumn} = require("../helpers/sheets-helper")
const { getSheetsApiAsync } = require("./sheetsApiPromise")
const budgetTemplateQueries = require("../companies/company-helpers/budget-template-queries")
const {sleep} = require("../helpers/appHelpers")

const properties = [
  {
    id: 147,
    sheetId: "1nOmvB7pUekmC22fKoS6vjRd-o7J7bZz-0_M0n1tnSTU"
  },
  {
    id: 120,
    sheetId: "1SLKNVjkWJ_JsX54K_Gqggsk-AEfzk6-Pxgxbnxc4-_I"
  },
  {
    id: 3324,
    sheetId: "1sCjWhi2--AbAC26Wl0FehYBVSIzCiZWHzxHnNsVVW64"
  },
  {
    id: 148,
    sheetId: "1BWFYg029dvhEOco8EYYURiVm5y2XIT-aL_0wSE2m0V0"
  },
  {
    id: 23,
    sheetId: "1VJxE0DZyS7bhNIAnYZ_azReHJhPL7j4UpfcUhuZW5bE"
  },
  {
    id: 25,
    sheetId: "1lylxVhiAvGxDKWz47DsAbEu84r5fXweJxuWabwaSoCo"
  },
  {
    id: 119,
    sheetId: "1Unj2VIV9ClZHDXozypS_OlXOLQSHcjlIE4lzHTzn6-M"
  },
  {
    id: 117,
    sheetId: "1l6uz0MKVYh2JaMj52wOocJQsqrvA-r0CI9ieQUL0GMM"
  },
  {
    id: 122,
    sheetId: "18-Xt9zEbXW0PZ1n_0Y0q2SB4auNcw2zXS4Pza9SZX70"
  },
  {
    id: 24,
    sheetId: "1HmVdXYRbjwpLDkRgnBtDiWWnVD4NBaxtbabuxOBHWhA"
  },
  {
    id: 20,
    sheetId: "1zuHpBBQonal0j2crSO2Abozz09JBNHq2xc_4Qqxrbpg"
  },
  {
    id: 197,
    sheetId: "1_rDNVMTjLkqDQAvAtv3JtDZ5LSwExHxY_ck9voTKed0"
  },
  {
    id: 6770,
    sheetId: "1ORJI9AfWASI4yoOrRbg_GBOKH_veEgDIQnf44Mu8DHA"
  },
  {
    id: 40,
    sheetId: "15P6lI-CbdwWLEWHp4jkctcNY1v5a_qhApLbfOquXrlY"
  },
  {
    id: 101,
    sheetId: "1h0sHVl_O1j8b4PcWmjm_re7WtAZcX0RvYcwF7hwJyt8"
  },
  {
    id: 22,
    sheetId: "1fvBAGI2qRBwtuKVwbujr8EA7RHHNgcEapVpuzSIdk4o"
  },

]

async function main() {
    try {
      const api = await getSheetsApiAsync()
      for (let propertyConfig of properties) {
        const {sheetId} = propertyConfig
        for (let queryConfig of budgetTemplateQueries) {
          const results = await db.raw(queryConfig.sql(propertyConfig.id))
          console.log(results)
          const rows = results[0]
          console.log(rows)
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
          await Spreadsheet.promises.updateValues(api, sheetId, {range: `'${queryConfig.name}'!A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData})
        }
        await sleep(30000)
      }
    } catch(e) {
      console.log(e)
    }
    process.exit()
}

main()