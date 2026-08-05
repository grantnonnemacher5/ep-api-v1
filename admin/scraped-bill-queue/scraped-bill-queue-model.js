const db = require("../../data/db-config")
const {getTimestamps} = require("../../helpers/timeHelpers")

const { DateTime } = require("luxon");

function getCheckCutoff() {
    const today = DateTime.now();
    const dayOfWeek = today.weekday; // In Luxon, Monday is 1 and Sunday is 7

    // Thursday is 4 and Friday is 5
    if (dayOfWeek === 1 || dayOfWeek === 2) {
        return "120";
    } else {
        return "72";
    }
}

const CADENCE_CASES = `CASE
WHEN ua.delivery_cadence_override IS NOT NULL AND ua.delivery_cadence_override != '' THEN CAST(ua.delivery_cadence_override AS UNSIGNED) - 3 
WHEN et.bulk_delivery = TRUE THEN 7
WHEN INSTR(ua.delivery_method, 'Twice-monthly') > 0 THEN 15
WHEN INSTR(ua.delivery_method, 'Bi-monthly') > 0 THEN 60
WHEN INSTR(ua.delivery_method, 'Quarterly') > 0 THEN 90
WHEN INSTR(ua.delivery_method, 'Twice-annually') > 0 THEN 182
WHEN INSTR(ua.delivery_method, 'Annually') > 0 THEN 365
ELSE 30
END
`

function markAccountChecked(params) {
  const {utility_account_id, user_id} = params;
  return db("utility_accounts").where({id: utility_account_id}).update({
    last_online_check_at: new Date(),
    last_online_check_by_user_id: user_id,
    ...getTimestamps()
  })
}

function setOnlineFollowUpDate(params) {
  const {follow_up_date, user_id, utility_account_id} = params;
  return db("utility_accounts").where({id: utility_account_id}).update({
    online_follow_up_date: follow_up_date,
    ...getTimestamps()
  })
}

FILTER_MAPPINGS = {
  history: `
  AND (
    ua.data_start_date IS NOT NULL 
    AND ua.status = 'Active'
    AND (
      ua.latest_invoice_date IS NULL
      OR ua.latest_invoice_date <  DATE_SUBTRACT(ua.latest_invoice_date, INTERVAL (${CADENCE_CASES}) + 3 DAY)
    )
  )
  `,
  open: `AND 
    (
      ua.last_online_check_at IS NULL 
      OR ua.last_online_check_at < (NOW() - INTERVAL ${getCheckCutoff()} HOUR)
    ) 
    AND (
      ua.online_follow_up_date < NOW()
      OR ua.online_follow_up_date IS NULL
    )
    AND DATEDIFF(
      date(NOW()), 
      DATE_ADD(ua.latest_invoice_date, INTERVAL (${CADENCE_CASES}) + 3 DAY)
    ) >= 0`,
  closed: `
  AND (
    (
      ua.last_online_check_at IS NOT NULL AND ua.last_online_check_at >= (NOW() - INTERVAL ${getCheckCutoff()} HOUR) 
    ) 
    OR ua.online_follow_up_date > NOW()
  )`,
  fallback: ` 
  (
    ua.last_online_check_at IS NULL 
    OR ua.last_online_check_at < (NOW() - INTERVAL ${getCheckCutoff()} HOUR)
  ) 
  AND (
    ua.online_follow_up_date < NOW()
    OR ua.online_follow_up_date IS NULL
  )
  AND DATEDIFF(
    date(NOW()), 
    DATE_ADD(ua.latest_invoice_date, INTERVAL (${CADENCE_CASES}) + 3 DAY)
  ) >= 10`
}

const latestInvoiceCoalesce = `GREATEST(
  COALESCE(
    (
      SELECT MAX(tb.invoice_date)
      FROM textract_bills tb
      WHERE tb.utility_account_id = ua.id AND tb.invoice_date < CURDATE() AND tb.status = 'GPT_PARSED'
    ),
    '1900-01-01'
  ),
  COALESCE(ua.latest_invoice_date, '1900-01-01')
)`

async function getHistoryQueue() {
  try {


  const sql = `SELECT
  ua.acct_num AS 'acct_num',
  uc.name AS 'Utility',
  uc.id AS 'utility_company_id',
  ua.online_access_url AS 'online_access_url',
  ua.online_access_username AS 'online_access_username',
  ua.online_access_password AS 'online_access_password',
  ua.instructions_for_2fa AS '2-Factor Notes',
  ua.locating_instructions AS 'Locating Instructions',
  ua.online_follow_up_date AS 'online_follow_up_date',
  ua.last_online_check_at AS 'last_online_check_at',
  ua.auto_process_in_invoyage, 
  ua.invoice_requires_manual_processing,
  ua.id AS 'utility_account_id',
  ua.id AS 'id',
  ua.delivery_method AS 'delivery_method',
  DATE_FORMAT(ua.data_start_date, '%m/%d/%Y') AS 'data_start_date'

  FROM utility_accounts ua
    JOIN utility_companies uc on uc.id = ua.utility_company_id

  WHERE 
    ua.data_start_date IS NOT NULL 
    AND ua.status IN ("Active", "Onboarding")
    AND NOT ua.history_complete
  ;
  `

  const results = await db.raw(sql)

  console.log(results)

  return results[0] || []
  } catch(e) {
    console.log(e)
    return []
  }
}

async function getQueue(params) {
  try {
    params.sources = params.sources || ["EP Manual"]
    const filterWhereSql = FILTER_MAPPINGS[params.filter] || ""

  const results = await db.raw(`
      SELECT
      DATEDIFF(
        date(NOW()), 
        DATE_ADD(${latestInvoiceCoalesce}, INTERVAL (${CADENCE_CASES}) + 3 DAY)
      ) AS 'Days Past Estimate',

      ua.acct_num AS 'acct_num',
      GROUP_CONCAT(DISTINCT IF(uam.meter_num = '', NULL, uam.meter_num) ORDER BY um.meter_num ASC SEPARATOR ', ') AS meter_nums,
      uc.name AS 'Utility',
      uc.id AS 'utility_company_id',
      ua.online_access_url AS 'online_access_url',
      ua.online_access_username AS 'online_access_username',
      ua.online_access_password AS 'online_access_password',
      ua.instructions_for_2fa AS '2-Factor Notes',
      ua.locating_instructions AS 'Locating Instructions',
      ua.online_follow_up_date AS 'online_follow_up_date',
      ua.last_online_check_at AS 'last_online_check_at',
      ua.auto_process_in_invoyage, 
      ua.invoice_requires_manual_processing,
      ua.history_complete AS 'history_complete',
      ua.id AS 'utility_account_id',
      ua.id AS 'id',
      um.id AS 'utility_meter_id',
      ub.id AS 'latest_utility_bill_id',
      ${latestInvoiceCoalesce} as latest_invoice_date,
      ua.delivery_method AS 'delivery_method',
      uam.billing_status AS 'billing_status',
      
      DATE_ADD(
          ua.latest_invoice_date, 
          INTERVAL (${CADENCE_CASES}) + 3 DAY
      ) AS 'Estimated Next Invoice Date',
      
      et.display_name AS 'Energy Type'


      FROM utility_account_meters uam
      JOIN utility_meters um
      ON uam.utility_meter_id = um.id
      JOIN properties p
      ON um.property_id = p.id
      JOIN energy_types et
      ON um.energy_type_id = et.id
      JOIN utility_accounts ua
      ON uam.utility_account_id = ua.id
      JOIN utility_companies uc
      ON ua.utility_company_id = uc.id
      LEFT JOIN utility_bills ub
      ON ub.utility_account_id = ua.id AND ua.latest_invoice_date = ub.invoice_date AND ub.archived = 0

      WHERE 

      um.status IN ('Active', 'Onboarding')
      AND uam.status IN ('Active', 'Onboarding')
      
      AND NOT ua.billed_through_other_account
      AND ua.delivery_method LIKE '%Online%'
      AND uam.billing_status IN (
        'Enter Me!',
        'Late Invoice',
        'Missing Invoice',
        'Short History',
        'Non-Responsive',
        'Delayed Invoice'
      )

      AND (
        (ua.download_source IN ('${params.sources.join("','")}')
        ${filterWhereSql}
        ) 
        ${params.sources.includes("EP Manual") ? `OR
        (

          ${FILTER_MAPPINGS["fallback"]}
        ) ` : ""}
      )
      GROUP BY ua.id
      ${["open", "closed"].includes(params.filter) ? "HAVING `Days Past Estimate` >= 0" : ""}

      ORDER BY ${params.order || `\`Days Past Estimate\` DESC`}
    ;`)


  return results[0] || []
  } catch(e) {
    console.log(e)
  }
}

async function getEmailedAndRequestQueue(params) {
  try {

  const results = await db.raw(`
      SELECT
      DATEDIFF(
        date(NOW()), 
        DATE_ADD(${latestInvoiceCoalesce}, INTERVAL (${CADENCE_CASES}) + 30 DAY)
      ) AS 'Days Past Estimate',

      ua.acct_num AS 'acct_num',
      GROUP_CONCAT(DISTINCT IF(uam.meter_num = '', NULL, uam.meter_num) ORDER BY um.meter_num ASC SEPARATOR ', ') AS meter_nums,
      uc.name AS 'Utility',
      uc.id AS 'utility_company_id',
      ua.online_access_url AS 'online_access_url',
      ua.online_access_username AS 'online_access_username',
      ua.online_access_password AS 'online_access_password',
      ua.instructions_for_2fa AS '2-Factor Notes',
      ua.locating_instructions AS 'Locating Instructions',
      ua.online_follow_up_date AS 'online_follow_up_date',
      ua.last_online_check_at AS 'last_online_check_at',
      ua.auto_process_in_invoyage, 
      ua.invoice_requires_manual_processing,
      ua.history_complete AS 'history_complete',
      ua.id AS 'utility_account_id',
      ua.id AS 'id',
      um.id AS 'utility_meter_id',
      ub.id AS 'latest_utility_bill_id',
      ${latestInvoiceCoalesce} as latest_invoice_date,
      ua.delivery_method AS 'delivery_method',
      uam.billing_status AS 'billing_status',
      
      DATE_ADD(
          ua.latest_invoice_date, 
          INTERVAL (${CADENCE_CASES}) + 3 DAY
      ) AS 'Estimated Next Invoice Date',
      
      et.display_name AS 'Energy Type'

      FROM utility_account_meters uam
      JOIN utility_meters um
      ON uam.utility_meter_id = um.id
      JOIN properties p
      ON um.property_id = p.id
      JOIN energy_types et
      ON um.energy_type_id = et.id
      JOIN utility_accounts ua
      ON uam.utility_account_id = ua.id
      JOIN utility_companies uc
      ON ua.utility_company_id = uc.id
      LEFT JOIN utility_bills ub
      ON ub.utility_account_id = ua.id AND ua.latest_invoice_date = ub.invoice_date AND ub.archived = 0

      WHERE 

      um.status IN ('Active', 'Onboarding')
      AND uam.status IN ('Active', 'Onboarding')
      
      AND NOT ua.billed_through_other_account
      AND ua.delivery_method NOT LIKE '%online%'
      AND ua.delivery_method != "Self Entered"

      GROUP BY ua.id
      ${["open", "closed"].includes(params.filter) ? "HAVING `Days Past Estimate` >= 0" : ""}

      ORDER BY ${params.order || `\`Days Past Estimate\` DESC`}
    ;`)


  return results[0] || []
  } catch(e) {
    console.log(e)
  }
}

function getLeaderboard({ month, year, userId }) {
  let query = db('textract_bills as tb')
    .select(
      db.raw("DATE_FORMAT(tb.created_at, '%Y-%m-01') AS month"),
      db.raw('COUNT(*) AS total_uploads'),
      'u.email'
    )
    .leftJoin('users as u', 'u.id', 'tb.uploaded_by_user_id')
    .join('utility_accounts as ua', 'ua.id', 'tb.utility_account_id')
    .where('ua.delivery_method', 'like', '%online%')
    .whereRaw('(u.id != 5690 OR u.id IS NULL)')
    .groupByRaw('1, u.id')
    .orderByRaw('1 DESC');

  if (month && year) {
    const startOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
    const startOfNextMonth = db.raw("DATE_ADD(?, INTERVAL 1 MONTH)", [startOfMonth]);

    query
      .where('tb.created_at', '>=', startOfMonth)
      .where('tb.created_at', '<', startOfNextMonth)
      // .where('tb.invoice_date', '>', db.raw('DATE_SUB(?, INTERVAL 2 MONTH)', [startOfMonth]));
  }

  if (userId) {
    query.where('u.id', userId);
  }

  return query;
}

async function getUsers() {
  try {
    const userIds = await db("textract_bills").distinct("uploaded_by_user_id").pluck("uploaded_by_user_id")

    users = await db("users").whereIn("id", userIds)

    return [...users, {id: 0,  email: "SYSTEM"}]

  } catch(e) {
    console.log(e)
  }
}

function updateHistoryComplete({account, history_complete}) {
  return db("utility_accounts").where({id: account.id}).update({history_complete})
}

module.exports = {
  getQueue,
  markAccountChecked,
  setOnlineFollowUpDate,
  getLeaderboard,
  getUsers,
  getHistoryQueue,
  updateHistoryComplete,
  getEmailedAndRequestQueue
}