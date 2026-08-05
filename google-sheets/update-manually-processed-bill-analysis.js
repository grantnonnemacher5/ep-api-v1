const writeSqlToGoogleSheet = require("./helpers/write-sql-to-google-sheet")

const sheetId = "1grxP8B4ITPTKlDJrsA3nARBo6Drg5zwqmrcVGUFYM9g"

const sql = `
SELECT 
  tb.id AS textract_bill_id, 
  ua.id AS utility_account_id,
  uc.id AS utility_company_id,
  ua.acct_num AS acct_num,
  uc.name AS utility_company,
  tb.processing_notes,
  tb.created_at AS uploaded_at,
  tb.updated_at AS processed_at


FROM textract_bills AS tb
JOIN utility_accounts ua on ua.id = tb.utility_account_id
join utility_companies uc on uc.id = ua.utility_company_id
WHERE processing_notes IS NOT NULL
AND ua.auto_process_in_invoyage = false
AND uc.id != 1790
ORDER BY uc.name, ua.acct_num, tb.id;
`

async function main() {
  try {
    await writeSqlToGoogleSheet(sql, sheetId)
  } catch (e) {
    console.log(e)
  }
  process.exit()
}

main()