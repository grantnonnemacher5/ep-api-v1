require ("dotenv").config()

const db = require("../data/dw-config")
const moment = require("moment")
const Spreadsheet = require("./spreadsheet-model")
const {numToSSColumn} = require("../helpers/sheets-helper")
const { getSheetsApiAsync } = require("./sheetsApiPromise")
const {applyDefaultFilters} = require("./spreadsheet-helpers")
const processedStatuses = ["PROCESSED_AUTO", "PROCESSED_FORCE_AUTO", "PROCESSED_MANUAL"]

const statusEmojiMap = {
  "Completed" : " ✅",
  "Unstarted" : " ❌",
  "In Progress": " 🚧",
  "In Review": " 👀",
  "Needs Attention": " ⚠️"
}

function getEmojiStatus(str) {
    return str + (statusEmojiMap[str] || '')
}

const shortlistQuery = `SELECT uc.id, uc.name, ua.online_access_url, COUNT(DISTINCT uam.id) AS active_online_uams, COUNT(DISTINCT ua.id) as active_online_accounts,  
CASE 
    WHEN COUNT(DISTINCT ua.id) = 0 THEN 0
    ELSE COUNT(DISTINCT uam.id) / CAST(COUNT(DISTINCT ua.id) AS DECIMAL(10,2))
END AS uams_per_online_account
FROM utility_account_meters AS uam
JOIN utility_accounts AS ua ON ua.id = uam.utility_account_id
JOIN utility_companies AS uc on uc.id = ua.utility_company_id
WHERE (uam.status IN ("Active", "Onboarding")
AND ua.status IN ("Active", "Onboarding")
AND ua.delivery_method LIKE "%online%")
GROUP BY uc.id
ORDER BY active_online_uams DESC;`

const sheetId = "1zQdYVmxDOJVCHpoNy6B4JoqrRxBuIuQw4s2U-qcvPgg"
async function main() {
  const api = await getSheetsApiAsync()

  const shortlistResults = await db.raw(shortlistQuery)
  const rows = shortlistResults[0]
  console.log(rows)
  const sheetData = [[...Object.keys(rows[0]), "Scraper Status", "# Processed"]] // property names as headers
  const numberOfColumns = sheetData[0].length;
  const otherUtilities = await db("textract_bills").select("utility_company_id").count("* as processed_document_count").whereNotNull("utility_company_id").whereNotIn("utility_company_id", rows.map(r => r.id)).whereIn("status", processedStatuses).groupBy("utility_company_id")

  for (let row of rows) {
    const companyBills = await db("textract_bills as tb").where({utility_company_id: row.id})
    const scraper = await db("utility_company_scrapers").where({utility_company_id: row.id}).first()
    const scraperStatus = scraper ? scraper.status : "Unstarted"
    const processedBillsCount = companyBills.filter(tb => processedStatuses.includes(tb.status)).length

    row = Object.values(row).map(v => v === null ? "" : v)
    
    for (let i in row) { 
        const cell = row[i]
        if (Object.prototype.toString.call(cell) == "[object Date]") {
            row[i] = moment(cell).format("L")
        }
    }

    row.push(getEmojiStatus(scraperStatus))
    row.push(processedBillsCount)
    sheetData.push(row)
  }

  for ( let tb of otherUtilities) {
    const utilityResults = await db.raw(`SELECT uc.id, uc.name, ua.online_access_url, COUNT(DISTINCT uam.id) AS active_uams, COUNT(DISTINCT ua.id) as active_accounts,  
    CASE 
        WHEN COUNT(DISTINCT ua.id) = 0 THEN 0
        ELSE COUNT(DISTINCT uam.id) / CAST(COUNT(DISTINCT ua.id) AS DECIMAL(10,2))
    END AS uams_per_account
    FROM utility_account_meters AS uam
    JOIN utility_accounts AS ua ON ua.id = uam.utility_account_id
    JOIN utility_companies AS uc on uc.id = ua.utility_company_id
    WHERE utility_company_id = ${tb.utility_company_id}
    GROUP BY uc.id
    ORDER BY active_uams DESC;`)
    const utility = utilityResults[0][0]
    if (utility) {
      // row = [utility.id, utility.name, "Request Only", utility.active_uams, utility.active_accounts, utility.uams_per_account, "N/A ✉️", tb.processed_document_count] 
      row = [utility.id, utility.name, "Request Only", "", "", "", "N/A ✉️", tb.processed_document_count] 
      sheetData.push(row)
    }
  }

  // const whiteSpace = new Array(numberOfColumns).fill("")
  // sheetData.push([`Generated ${new Date().toUTCString()}`, ...whiteSpace.slice(1)])
  // for (let i = 0 ; i < 500; i++) {
  //   sheetData.push(whiteSpace)
  // }
  const rowCount = sheetData.length
  
  await Spreadsheet.promises.updateValues(api, sheetId, {range: `Sheet1!A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData})
  await applyDefaultFilters(sheetId)

  process.exit()
}

main()