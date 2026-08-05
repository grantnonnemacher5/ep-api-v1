require ("dotenv").config()

const db = require("../data/dw-config")
const moment = require("moment")
const Spreadsheet = require("./spreadsheet-model")
const {numToSSColumn} = require("../helpers/sheets-helper")
const { getSheetsApiAsync } = require("./sheetsApiPromise")
const {applyDefaultFilters} = require("./spreadsheet-helpers")

const sheetId = "1lc5H5pyRRuXfbRJlcEjUZbceaYzth7sKmki_SObpbrw"

function applyRowLinks(row) {
  const ep_property_link = `https://live.energyprint.com/admin/properties/${row.property_id}/edit`
  const espm_property_link = `https://portfoliomanager.energystar.gov/pm/property/${row['ESPM Property ID']}`
  const direct_company_link = `https://live.energyprint.com/admin/companies/${row.direct_company_id}/edit`
  const parent_company_link = `https://live.energyprint.com/admin/companies/${row.parent_company_id}/edit`
  row.Property = `=HYPERLINK("${ep_property_link}", "${row.Property}")`
  row['Direct Company'] = row.direct_company_id ? `=HYPERLINK("${direct_company_link}", "${row['Direct Company']}")` : ''
  row['Parent Company'] = row.parent_company_id ? `=HYPERLINK("${parent_company_link}", "${row['Parent Company']}")` : ''
  row['ESPM Property ID'] = row['ESPM Property ID'] ? `=HYPERLINK("${espm_property_link}", "${row['ESPM Property ID']}")` : ''
  delete row.parent_company_id
  delete row.direct_company_id
}

async function main() {
    try {
        const api = await getSheetsApiAsync()

        const results = await db.raw(`
          SELECT 
          p.id AS property_id,
          c2.id AS direct_company_id,
          c1.id AS parent_company_id,
          p.status AS status,
          p.name AS \`Property\`,
          p.energystar_property_id AS \`ESPM Property ID\`,
          p.energystar_customer_id AS \`ESPM Customer ID\`,
          c2.name AS \`Direct Company\`,
          c1.name AS \`Parent Company\`
          
          FROM 
            properties p 
            LEFT JOIN companies c2 ON p.company_id = c2.id
            LEFT JOIN companies c1 ON c2.c1_company_id = c1.id
          where p.status NOT IN ('Inactive', 'Delete')
          and p.self_entered = FALSE`
        )

        const rows = results[0]

        console.log(rows)

        


        const sheetData = [] // property names as headers
        
        
        for (let row of rows) {
          applyRowLinks(row)
          
          row = Object.values(row).map(v => v === null ? "" : v)
          
          for (let i in row) {
            const cell = row[i] 
            if (Object.prototype.toString.call(cell) == "[object Date]") {
              row[i] = moment(cell).format("L")
            }
          }

          sheetData.push(row)
        }

        
        sheetData.unshift(Object.keys(rows[0]))
        
        const numberOfColumns = sheetData[0].length;

        const rowCount = sheetData.length
  
        await Spreadsheet.promises.updateValues(api, sheetId, {range: `Sheet1!A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData, valueInputOption: 'USER_ENTERED',})
        await applyDefaultFilters(sheetId)

        process.exit()
    } catch (e) {
        console.log(e)
        process.exit()
    }
}

main()