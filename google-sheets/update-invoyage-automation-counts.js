const writeSqlToGoogleSheet = require("./helpers/write-sql-to-google-sheet")


const sql = `SELECT 
uc.name AS \`Utility\`,
COUNT(DISTINCT CASE WHEN ua.auto_process_in_invoyage THEN ua.id END) AS automated_accounts_count,
COUNT(DISTINCT ua.id) AS total_accounts_count,
(COUNT(DISTINCT CASE WHEN ua.auto_process_in_invoyage THEN ua.id END) / COUNT(DISTINCT ua.id)) * 100.0 AS percent_automated
FROM
utility_accounts ua
JOIN utility_companies uc on uc.id =  ua.utility_company_id
WHERE ua.status = "Active"
GROUP BY uc.id
ORDER BY  (COUNT(DISTINCT CASE WHEN ua.auto_process_in_invoyage THEN ua.id END) / COUNT(DISTINCT ua.id)) * 100.0 DESC;`

const sheetId = "1IFUhpHDklFJnUj0HsnWqiYKhxsNcKfh3BmiPPBkpsTw"

async function main() {
  try {
    await writeSqlToGoogleSheet(sql, sheetId, "Invoyage Automations")
    
  } catch (error) {
    console.log(error)
  }
  process.exit()
}


main()