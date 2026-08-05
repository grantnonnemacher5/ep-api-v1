const db = require("../data/db-config")

const getRawResultRows = results => 
  Array.isArray(results) 
    ? results[0]  
    : results.rows || []; 

const reportsSql = {
  "utility_meter_history": (uamId, options={}) => `
  SELECT
  uambd.utility_account_meter_id,
  uambd.start_date,
  uambd.end_date,
  uambd.invoice_date,
  uambd.utility_bill_id,
  uambd.utility_account_id,
  usages.usage_amount,
  usages.\`Measurement Unit\`,
  usages.demand_consumption as demand_amount,
  usages.kbtus,
  usages.supply as supply_usage,
  charges.supply as supply_charge,
  charges.usage_cost,
  charges.demand_cost,
  charges.tax_cost,
  charges.other_applied_cost,
  charges.other_unapplied_cost,
  charges.interim_rate_cost,
  charges.service_cost,
  charges.total_invoice_cost,
  (charges.usage_cost / NULLIF(usages.usage_amount, 0)) AS usage_rate,
  (charges.total_invoice_cost / NULLIF(usages.usage_amount, 0)) AS total_invoice_rate,
  (charges.demand_cost / NULLIF(usages.demand_consumption, 0)) AS demand_rate
FROM (
  SELECT
    am.id AS utility_account_meter_id,
    u.start_date,
    u.end_date,
    u.supply,
    b.invoice_date,
    b.utility_account_id,
    b.id as utility_bill_id
  FROM utility_usages u
  JOIN utility_account_meters am ON am.id = u.utility_account_meter_id
  JOIN utility_meters m ON m.id = am.utility_meter_id
  JOIN utility_bills b ON b.id = u.utility_bill_id
  JOIN properties p ON p.id = m.property_id
  WHERE am.id = ${uamId} AND b.estimated = 0 AND u.archived = 0
  GROUP BY am.id, u.start_date, u.end_date, b.invoice_date
  UNION
  SELECT
    am.id AS utility_account_meter_id,
    c.start_date,
    c.end_date,
    c.supply,
    b.invoice_date,
    b.utility_account_id,
    b.id as utility_bill_id
  FROM utility_charges c
  JOIN utility_account_meters am ON am.id = c.utility_account_meter_id
  JOIN utility_meters m ON m.id = am.utility_meter_id
  JOIN utility_bills b ON b.id = c.utility_bill_id
  JOIN properties p ON p.id = m.property_id
  WHERE am.id = ${uamId} AND b.estimated = 0 AND c.archived = 0
  GROUP BY am.id, c.start_date, c.end_date, b.invoice_date
) uambd
LEFT JOIN (
  SELECT
    u.utility_account_meter_id,
    u.start_date,
    u.end_date,
    u.supply,
    b.invoice_date,
    b.utility_account_id,
    b.id as utility_bill_id,
    etmu.display_name as 'Measurement Unit',
    SUM(CASE WHEN ut.mcd_field = 'usage_amount' THEN u.amount ELSE 0 END) AS usage_amount,
    SUM(CASE WHEN ut.mcd_field = 'demand_consumption' THEN u.amount ELSE 0 END) AS demand_consumption,
    SUM(u.kbtus) AS kbtus
  FROM utility_usages u
  JOIN utility_usage_types ut ON ut.id = u.utility_usage_type_id
  LEFT JOIN energy_type_measurement_units etmu on etmu.id = u.energy_type_measurement_unit_id
  JOIN utility_bills b ON b.id = u.utility_bill_id
  JOIN utility_account_meters am ON am.id = u.utility_account_meter_id
  JOIN utility_meters m ON m.id = am.utility_meter_id
  JOIN properties p ON p.id = m.property_id
  WHERE u.archived = 0 AND b.estimated = 0 AND am.id = ${uamId}
  GROUP BY u.utility_account_meter_id, u.start_date, u.end_date, b.invoice_date
) usages ON usages.utility_account_meter_id = uambd.utility_account_meter_id
  AND usages.start_date = uambd.start_date
  AND usages.end_date = uambd.end_date
  AND usages.invoice_date = uambd.invoice_date
LEFT JOIN (
  SELECT
    c.utility_account_meter_id,
    c.start_date,
    c.end_date,
    c.supply,
    b.invoice_date,
    b.utility_account_id,
    b.id as utility_bill_id,
    SUM(CASE WHEN ct.mcd_field = 'usage_cost' THEN c.amount ELSE 0 END) AS usage_cost,
    SUM(CASE WHEN ct.mcd_field = 'demand_cost' THEN c.amount ELSE 0 END) AS demand_cost,
    SUM(CASE WHEN ct.mcd_field = 'tax_cost' THEN c.amount ELSE 0 END) AS tax_cost,
    SUM(CASE WHEN ct.mcd_field = 'other_applied_cost' THEN c.amount ELSE 0 END) AS other_applied_cost,
    SUM(CASE WHEN ct.mcd_field = 'other_unapplied_cost' THEN c.amount ELSE 0 END) AS other_unapplied_cost,
    SUM(CASE WHEN ct.mcd_field = 'interim_rate_cost' THEN c.amount ELSE 0 END) AS interim_rate_cost,
    SUM(CASE WHEN ct.mcd_field = 'service_cost' THEN c.amount ELSE 0 END) AS service_cost,
    SUM(CASE WHEN ct.apply_to_total_cost = 1 THEN c.amount ELSE 0 END) AS total_invoice_cost
  FROM utility_charges c
  JOIN utility_charge_types ct ON ct.id = c.utility_charge_type_id
  JOIN utility_bills b ON b.id = c.utility_bill_id
  JOIN utility_account_meters am ON am.id = c.utility_account_meter_id
  JOIN utility_meters m ON m.id = am.utility_meter_id
  JOIN properties p ON p.id = m.property_id
  WHERE c.archived = 0 AND b.estimated = 0 AND am.id = ${uamId}
  GROUP BY c.utility_account_meter_id, c.start_date, c.end_date, b.invoice_date
) charges ON charges.utility_account_meter_id = uambd.utility_account_meter_id
  AND charges.start_date = uambd.start_date
  AND charges.end_date = uambd.end_date
  AND charges.invoice_date = uambd.invoice_date
JOIN utility_account_meters am ON am.id = uambd.utility_account_meter_id
JOIN utility_meters m ON m.id = am.utility_meter_id
JOIN properties p ON p.id = m.property_id
WHERE am.id = ${uamId}
${ options.newer_than ? `AND uambd.end_date > '${options.newer_than.toISOString().slice(0, 10)}'` : ``}
GROUP BY uambd.utility_account_meter_id, uambd.start_date, uambd.end_date, uambd.invoice_date
ORDER BY uambd.end_date ASC;`
}

const getUamMeterHistory = async (uamId, options={}) => {
  return getRawResultRows( await db.raw(reportsSql["utility_meter_history"](uamId,  options )) )
}


module.exports = {
  reportsSql,
  getUamMeterHistory
}