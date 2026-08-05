const writeSqlToGoogleSheet = require("../../../google-sheets/helpers/write-sql-to-google-sheet")

const sheetId = "11kVHZZILXgBha_e0DfOVHqSXywINL0v97v635ynC53s"

const getTextractBillCountSql = (term="monthly") => `SELECT 
${term === 'alltime' ? `'1' as 'Month',` : ``}
${term === 'monthly' ? `STR_TO_DATE(CONCAT( '01', '/', MONTH(ub.created_at), '/', YEAR(ub.created_at)), '%d/%m/%Y') AS 'Month',` : ``}
${term === 'daily' ? `STR_TO_DATE(CONCAT( DAY(ub.created_at), '/', MONTH(ub.created_at), '/', YEAR(ub.created_at)), '%d/%m/%Y') AS 'Day',` : ``}
    COUNT(DISTINCT CASE WHEN tb.status = 'PROCESSED_AUTO' THEN ua.utility_company_id END) AS 'Utilities with Automated Bills',
    COUNT(DISTINCT ua.utility_company_id) AS 'Total Unique Utilities via Invoyage', 
    COUNT(DISTINCT tb.utility_account_id) AS 'Unique Accounts via Invoyage', 
    COUNT(DISTINCT uc.utility_account_meter_id) AS 'Unique UAMS via Invoyage', 
    COUNT(DISTINCT CASE WHEN tb.status = 'PROCESSED_AUTO' THEN CONCAT(uc.utility_account_meter_id, '-', uc.end_date) END) AS 'UAM/Bills Processed Auto (Invoyage)',
    COUNT(DISTINCT CASE WHEN tb.status = 'PROCESSED_MANUAL' THEN CONCAT(uc.utility_account_meter_id, '-', uc.end_date) END) AS 'UAM/Bills Processed Manual (Invoyage)',
    COUNT(DISTINCT uc.utility_account_meter_id, uc.end_date) AS 'Total UAM/Bills (Invoyage)',

    COUNT(DISTINCT CASE WHEN tb.status = 'PROCESSED_AUTO' THEN tb.id END) AS 'Bills Processed Auto (Invoyage)',
    COUNT(DISTINCT CASE WHEN tb.status = 'PROCESSED_MANUAL' THEN tb.id END) AS 'Bills Processed Manual (Invoyage)'
     /* (SELECT COUNT(*) 
     FROM utility_bills sub
     WHERE sub.archived = FALSE 
     AND sub.estimated = FALSE 
     AND NOT sub.self_entered
     AND sub.original_creation_source = "ARDEM"
     AND sub.created_by_user_id = 0
     AND MONTH(sub.created_at) = MONTH(ub.created_at)
     AND YEAR(sub.created_at) = YEAR(ub.created_at)) AS 'ARDEM Bills (Auto)', 
    (SELECT COUNT(*) 
     FROM utility_bills sub
     WHERE sub.archived = FALSE 
     AND sub.estimated = FALSE 
     AND NOT sub.self_entered
     AND sub.original_creation_source = "ARDEM"
     AND MONTH(sub.created_at) = MONTH(ub.created_at)
     AND YEAR(sub.created_at) = YEAR(ub.created_at)) AS 'ARDEM Bills (Total)',
    (SELECT COUNT(*) 
     FROM utility_bills sub
     WHERE sub.archived = FALSE 
     AND sub.estimated = FALSE 
     AND sub.original_creation_source = "Textract"
     AND NOT sub.self_entered
     AND MONTH(sub.created_at) = MONTH(ub.created_at)
     AND YEAR(sub.created_at) = YEAR(ub.created_at)) AS 'Total Invoyage Bills',
    (SELECT COUNT(*) 
     FROM utility_bills sub
     WHERE sub.archived = FALSE 
     AND sub.estimated = FALSE 
     AND sub.original_creation_source NOT IN ("ARDEM", "Textract")
     AND NOT sub.self_entered
     AND MONTH(sub.created_at) = MONTH(ub.created_at)
     AND YEAR(sub.created_at) = YEAR(ub.created_at)) AS 'Fully Manual (Old Fashioned) Bills',


   (SELECT COUNT(*) 
     FROM utility_bills sub
     WHERE sub.archived = FALSE 
     AND NOT sub.self_entered
     AND sub.estimated = FALSE 
     AND MONTH(sub.created_at) = MONTH(ub.created_at)
     AND YEAR(sub.created_at) = YEAR(ub.created_at)) AS 'Total Bills',
     (COUNT(DISTINCT CASE WHEN tb.status = 'PROCESSED_AUTO' THEN tb.id END) / (SELECT COUNT(*) FROM utility_bills sub WHERE sub.archived = FALSE AND NOT sub.self_entered AND sub.estimated = FALSE AND MONTH(sub.created_at) = MONTH(ub.created_at) AND YEAR(sub.created_at) = YEAR(ub.created_at)) * 100) AS '% Processed Auto (Invoyage)' */
FROM utility_bills ub
JOIN utility_accounts ua ON ub.utility_account_id = ua.id
JOIN utility_charges uc ON uc.utility_bill_id = ub.id
JOIN textract_bills tb ON ub.textract_bill_id = tb.id
JOIN utility_account_meters uam ON uam.id = uc.utility_account_meter_id
JOIN utility_meters um on um.id = uam.utility_meter_id
JOIN energy_types et ON et.id = um.energy_type_id
WHERE ub.original_creation_source = "Textract"
AND NOT ub.archived
AND NOT ub.estimated
AND NOT ub.self_entered
GROUP BY ${term=="daily" ? `Day` : `Month`} 
ORDER BY ${term=="daily" ? `Day` : `Month`} ASC;`

async function main() {
  try {
    console.log("Doing alltime")
    await writeSqlToGoogleSheet(getTextractBillCountSql("alltime"), sheetId, "All-Time")
    console.log("Doing monthly")
    await writeSqlToGoogleSheet(getTextractBillCountSql("monthly"), sheetId,"Monthly")
    console.log("Doing daily")
    await writeSqlToGoogleSheet(getTextractBillCountSql("daily"), sheetId, "Daily")
  } catch (e) {
    console.log(e)
  }
  process.exit()
}

main()