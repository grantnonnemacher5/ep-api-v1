require("dotenv").config()

const db = require("../../data/db-config")
const {DateTime} = require("luxon")
const {getTimestamps} = require("../../helpers/timeHelpers")
const emailer = require("../../emailer/emailer")

const STATUS_MAPPINGS = {
  "METADATA_APPLIED": "UNPROCESSED",
  "GPT_PARSED": "UNPROCESSED"
}

function buildBillMapping(textractBills) {
  return textractBills.reduce((map, tb) => {
    const status = STATUS_MAPPINGS[tb.status] || tb.status;
    map[status] = [...(map[status] || []), tb];
    return map;
  }, {});
}

async function main() {
  const twentyFourHoursAgo = DateTime.local().minus({ hours: 24 }).toISO()

  const newTextractBills = await db("textract_bills as tb")
    .leftJoin("utility_companies as uc", "uc.id", "tb.utility_company_id")
    .where("tb.created_at", ">", twentyFourHoursAgo)
    .where("company_id", "11")
    .orderBy("uc.name",  "asc")
    .select("tb.*")

  if (!newTextractBills.length) process.exit()
  const utilityCompanyIds = [...new Set(newTextractBills.map(tb => tb.utility_company_id))]

  
  let emailBodyBuilder = ""

  const billMapping = buildBillMapping(newTextractBills)

  const counts = Object.entries(billMapping).reduce((acc, [key, value]) => {
    acc[key] = value.length
    return acc
  }, {})
  console.log(counts)

  emailBodyBuilder +=  `<h3>Total:</h3>
  ${counts.PROCESSED_AUTO ? `Auto Imported: ${counts.PROCESSED_AUTO}<br>` : ''}
  ${counts.PROCESSED_MANUAL ? `Manually Imported: ${counts.PROCESSED_MANUAL}<br>` : ''}
  ${counts.UNPROCESSED ? `Unprocessed: ${counts.UNPROCESSED}<br>` : ''}
  ${counts.PROCESSED_FORCE ? `Skipped: ${counts.PROCESSED_FORCE}<br>` : ''}
  ${counts.PROCESSED_FORCE_AUTO ? `Auto Skipped: ${counts.PROCESSED_FORCE_AUTO}<br>` : ''}
  ${counts.ERROR ? `Error: ${counts.ERROR}<br>` : ''}<br>`

  let unprocessedBillBuilder = "<hr><h3>With Unprocessed</h3>"
  let allProcessedBillBuilder = "<hr><h3>All Processed</h3>"

  for (let utility_company_id of utilityCompanyIds) {
    const utilityTextractBills = newTextractBills.filter(tb => tb.utility_company_id == utility_company_id)
    const billMapping = buildBillMapping(utilityTextractBills)
    const utilityCounts = Object.entries(billMapping).reduce((acc, [key, value]) => {
      acc[key] = value.length
      return acc
    }, {})
    const utilityCompany = !utility_company_id ? {name: "Unmapped Company ⚠"} : await db("utility_companies").where({id: utility_company_id}).first()
    const summaryString = `<b>${utilityCompany.name}:</b>
    <br>
    ${utilityCounts.PROCESSED_AUTO ? `Auto Imported: ${utilityCounts.PROCESSED_AUTO}<br>` : ''}
    ${utilityCounts.PROCESSED_MANUAL ? `Manually Imported: ${utilityCounts.PROCESSED_MANUAL}<br>` : ''}
    ${utilityCounts.UNPROCESSED ? `Unprocessed: ${utilityCounts.UNPROCESSED}<br>` : ''}
    ${utilityCounts.PROCESSED_FORCE ? `Skipped: ${utilityCounts.PROCESSED_FORCE}<br>` : ''}
    ${utilityCounts.PROCESSED_FORCE_AUTO ? `Auto Skipped: ${utilityCounts.PROCESSED_FORCE_AUTO}<br>` : ''}
    ${utilityCounts.ERROR ? `Error: ${utilityCounts.ERROR}<br>` : ''}<br>`
    if (utilityCounts.UNPROCESSED || utilityCounts.ERROR) {
      unprocessedBillBuilder += summaryString
    } else {
      allProcessedBillBuilder += summaryString
    }
    const newSummaryRow = {
      utility_company_id,
      processed_manual: utilityCounts.PROCESSED_MANUAL || 0,
      unprocessed: utilityCounts.UNPROCESSED || 0,
      processed_auto: utilityCounts.PROCESSED_AUTO || 0,
      processed_force: utilityCounts.PROCESSED_FORCE_AUTO || 0,
      error: utilityCounts.ERROR || 0,
      ...getTimestamps()
    }
    const existingRecord = await db("textract_import_logs").where("created_at", ">", twentyFourHoursAgo).where({utility_company_id}).first()
    if (!existingRecord) {
      await db("textract_import_logs").insert(newSummaryRow)
    }
  }
  emailBodyBuilder = emailBodyBuilder + unprocessedBillBuilder + allProcessedBillBuilder

  const now = DateTime.now()
  const dateString = now.toFormat('MM/dd/yyyy');
  const deliveryIdString = now.toFormat("yyyyMMdd")
  // send email
  await emailer.send({
    to: process.env.DATA_TEAM_EMAILS,
    subject: `Invoyage Nightly Import Complete ${dateString}`,
    html: `Hi, Data Team! 👋 <br><br>
${newTextractBills.length} bills have been imported to Invoyage in the past 24 hours. <a href="https://my.energyprint.com/invoyage?delivery_id=${deliveryIdString}&utility_company_id=all&status=ALL">See them here</a>.
<br><br>
${emailBodyBuilder}
`
  })


  await db("textract_bills").whereIn("id", newTextractBills.map(tb => tb.id)).update({delivery_id: deliveryIdString})
  


  process.exit()

}

main()