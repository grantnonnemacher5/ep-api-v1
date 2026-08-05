// Get the current date
const today = new Date();

// Create a date 5 years in the past
const threeYearsAgo = new Date(today.getFullYear() - 3, today.getMonth(), today.getDate());

const getGenericBilledSql = (propertyGroupIds, options={}) => `SELECT
ANY_VALUE(rbd.Property) AS Property,
ANY_VALUE(rbd.property_id) AS 'Property ID',
${options.waste ? "" : `ANY_VALUE(rbd.customer_property_id) AS 'Customer Property ID',`}
ANY_VALUE(CASE WHEN rbd.street2 IS NULL THEN rbd.street1 ELSE CONCAT(rbd.street1, ' ', rbd.street2) END) AS 'Street Address',
ANY_VALUE(rbd.city) AS 'City',
ANY_VALUE(rbd.state) AS 'State/Province',
ANY_VALUE(rbd.zip_code) AS 'Zip Code',
ANY_VALUE(rbd.country) AS 'Country',
${options.waste ? "" : `ANY_VALUE(rbd.latitude) AS 'Latitude',
ANY_VALUE(rbd.longitude) AS 'Longitude',`}
ANY_VALUE(rbd.\`Primary Construction Type\`) AS \`Primary Construction Type\`,
${options.waste ? "" : `ANY_VALUE(rbd.heating_balance_point) AS 'Heating Balance Point',
ANY_VALUE(rbd.cooling_balance_point) AS 'Cooling Balance Point',`}
${options.waste ? "" : `ANY_VALUE(rbd.year_built) AS 'Year Built',
ANY_VALUE(rbd.sq_ft) AS 'Square Footage',
ANY_VALUE(rbd.\`Weather Station\`) AS \`Weather Station\`,`}
ANY_VALUE(rbd.\`Utility\`) AS 'Utility Company',
ANY_VALUE(rbd.\`Energy Type\`) AS \`${options.waste ? "Waste Type" : "Energy Type"}\`,
ANY_VALUE(rbd.acct_num) AS 'Utility Account Number',
ANY_VALUE(rbd.meter_num) AS '${options.waste ? "Waste Stream" : "Meter Number"}',
ANY_VALUE(rbd.utility_account_meter_id) AS 'Meter ID',
ANY_VALUE(rbd.customer_meter_id) AS 'Customer Meter ID',
ANY_VALUE(rbd.utility_bill_id) AS 'Bill ID',
${options.waste ? "" : `ANY_VALUE(rbd.start_date) AS 'Start Date',`}
ANY_VALUE(rbd.end_date) AS 'End Date',
ANY_VALUE(rbd.bill_invoice_date) AS 'Invoice Date',
ANY_VALUE(rbd.\`Measurement Unit\`) AS \`Measurement Unit\`,
IFNULL(ROUND(SUM(rbd.usage_amount),2),0) AS '${options.waste ? "Total Volume" : "Total Usage"}',
${options.waste ? "" : `IFNULL(ROUND(MAX(rbd.demand_amount), 3),"") AS 'Peak Demand',`}
IFNULL(ROUND(SUM(rbd.usage_cost),2),0) AS '${options.waste ? "Haul Charges" : "Usage Cost"}',
IFNULL(ROUND(SUM(rbd.tax_cost),2),0) AS 'Tax Cost',
IFNULL(ROUND(SUM(rbd.other_applied_cost),2),0) AS 'Other Applied',
IFNULL(ROUND(SUM(rbd.other_unapplied_cost),2),0) AS 'Other Unapplied',
IFNULL(ROUND(SUM(rbd.service_cost),2),0) AS 'Service Cost',
IFNULL(ROUND(SUM(rbd.interim_rate_cost),2),0) AS '${options.alias_interim_rate_cost ? options.alias_interim_rate_cost : "Interim Rate Cost"}',
IFNULL(ROUND(SUM(rbd.demand_cost),2),0) AS 'Demand Cost',
IFNULL(ROUND(SUM(rbd.total_invoice_cost),2),0) AS 'Total Invoice',
ROUND(SUM(rbd.usage_cost) / SUM(rbd.usage_amount),4) AS '${options.waste ? "Haul Charges/(Measurement Unit)" : "Usage Cost/(Measurement Unit)"}',
ROUND(SUM(rbd.total_invoice_cost) / SUM(rbd.usage_amount),4) AS 'Total Cost/(Measurement Unit)',
gu_info.any_estimated_usage AS '${options.waste ? "Volume Estimated" : "Usage Estimated"}',
CONCAT('https://api.energyprint.com/file?uuid=', ANY_VALUE(ub.uuid)) AS 'Invoice File Link',
MAX(rbd.bill_updated_at) AS updated_at
FROM RAW_BILLS_DAILY rbd
INNER JOIN (
  SELECT property_id
  FROM properties_property_groups
  JOIN properties on properties.id = properties_property_groups.property_id
  WHERE property_group_id IN (${propertyGroupIds.join(",")})
  GROUP BY property_id
) ppg ON ppg.property_id = rbd.property_id
INNER JOIN utility_bills ub ON ub.id = rbd.utility_bill_id
  AND ub.estimated = FALSE
  AND ub.archived = FALSE
  ${options.invoiageOnly ? `AND ub.original_creation_source = "Textract"` : ""}
INNER JOIN utility_account_meters uam ON uam.id = rbd.utility_account_meter_id
INNER JOIN utility_meters um ON um.id = uam.utility_meter_id
  ${options.energy_type_ids ? `AND um.energy_type_id IN (${options.energy_type_ids.join(",")})` : ""}
LEFT JOIN (
  SELECT
    uu.utility_bill_id,
    MAX(CASE WHEN gu.estimated IS TRUE THEN 1 ELSE 0 END) AS any_estimated_usage
  FROM utility_usages uu
  LEFT JOIN gpt_usages gu ON uu.gpt_usage_id = gu.id
  GROUP BY uu.utility_bill_id
) gu_info ON gu_info.utility_bill_id = ub.id
${options.date_range ? `WHERE rbd.end_date >= "${options.date_range.start_date}" AND rbd.end_date <= "${options.date_range.end_date}"` : ""}
GROUP BY rbd.utility_account_meter_id, rbd.start_date, rbd.end_date, rbd.bill_invoice_date
ORDER BY rbd.property_id, rbd.utility_account_meter_id, rbd.start_date DESC`;

const getMonthlyMetersSql = (propertyGroupIds, options={}) => `    SELECT 
mcd.effective_month 'Effective Month',
p.name 'Property',
p.id 'Property ID',
CASE WHEN a.street2 IS NULL THEN a.street1 ELSE CONCAT(a.street1, ' ', a.street2) END AS 'Street Address',
a.city 'City',
a.state 'State/Province',
a.zip_code 'Zip Code',
a.country 'Country',
a.latitude 'Latitude',
a.longitude 'Longitude',
rss.Region,
rss.Subregion,
bpct.display_name 'Primary Construction Type',
p.heating_balance_point 'Heating Balance Point',
p.cooling_balance_point 'Cooling Balance Point',
bst.display_name AS 'Building Story Type',
b.year_built 'Year Built',
p.sq_ft AS 'Square Footage',
ws.alpha_id 'Weather Station Alpha ID',
ROUND(IFNULL(hdd.hdd,0),1) 'Heating Degree Days',
ROUND(IFNULL(cdd.cdd,0),1) 'Cooling Degree Days',
uc.name 'Utility Company',
et.display_name AS 'Energy Type',
ua.acct_num 'Utility Account Number',
um.meter_num 'Meter Number',
uam.id 'Meter ID',
ROUND(
  IFNULL(
    CASE WHEN et.id IN (22, 23, 27)
      THEN SUM(mcd.native_unit_usage)
      ELSE (SUM(mcd.distribution_kbtus) / ekm.multiplier)
    END
  , 0)
, 3) AS 'Total Usage (Native Units)',
etmu.display_name 'Native Measurement Unit',
${options.usage_in_therms ? `ROUND(CASE WHEN um.energy_type_id = 2 THEN IFNULL(SUM(mcd.distribution_kbtus),0) / 100 ELSE 0 END, 3) 'Usage In Therms',` : ""}
ROUND(IFNULL(MAX(mcd.demand_consumption),0),3) 'Peak Demand',
dmu.name 'Demand Measurement Unit',
IFNULL((SUM(mcd.gallons)),0) 'Gallons (Water)',
ROUND(IFNULL(SUM(mcd.usage_cost),0),2) 'Usage Cost',
ROUND(IFNULL(SUM(mcd.tax_cost),0),2) 'Tax Cost',
ROUND(IFNULL(SUM(mcd.other_applied_cost),0),2) 'Other Applied Cost',
ROUND(IFNULL(SUM(mcd.other_unapplied_cost),0),2) 'Other Unapplied Cost',
ROUND(IFNULL(SUM(mcd.service_cost),0),2) 'Service Cost',
ROUND(IFNULL(SUM(mcd.interim_rate_cost),0),2) 'Interim Rate Cost',
ROUND(IFNULL(SUM(mcd.demand_cost),0),2) 'Demand Cost',
ROUND(IFNULL(SUM(mcd.total_cost),0),2) '${options.split_invoice_cost ? "Total Applied Cost" : "Total Cost"}',
${options.split_invoice_cost ? `ROUND(IFNULL(SUM(mcd.total_cost),0) + IFNULL(SUM(mcd.other_unapplied_cost),0),2) 'Total Invoice Cost',` : ""}
ROUND(IFNULL(SUM(mcd.usage_cost) / (SUM(mcd.distribution_kbtus) / ekm.multiplier), 0), 3) 'Usage Cost Per Usage Unit',
ROUND(IFNULL(SUM(mcd.total_cost) / (SUM(mcd.distribution_kbtus) / ekm.multiplier), 0), 3) 'Total Cost Per Usage Unit',
CASE WHEN sum(mcd.month_complete) < count(mcd.month_complete) then '0' else '1' END AS 'Month Complete?',
MAX(mcd.created_at) as 'updated_at'
FROM properties p
JOIN utility_meters um ON p.id = um.property_id
JOIN utility_account_meters uam ON um.id = uam.utility_meter_id
JOIN monthly_consumption_details mcd ON mcd.utility_account_meter_id = uam.id
JOIN addresses a ON a.addressable_id = p.id AND a.addressable_type = 'Property'
JOIN buildings b ON p.info_id = b.id
JOIN building_story_types bst ON b.story_type_id = bst.id
JOIN utility_accounts ua ON uam.utility_account_id = ua.id
JOIN utility_companies uc ON ua.utility_company_id = uc.id
JOIN building_primary_construction_types bpct ON b.primary_constr_type_id = bpct.id
JOIN weather_stations ws ON p.weather_station_id = ws.id
JOIN properties_property_groups ppg ON ppg.property_id = p.id
LEFT JOIN monthly_degree_days hdd ON mcd.effective_month = hdd.month AND p.weather_station_id = hdd.weather_station_id AND p.heating_balance_point = hdd.balance_point
LEFT JOIN monthly_degree_days cdd ON mcd.effective_month = cdd.month AND p.weather_station_id = cdd.weather_station_id AND p.cooling_balance_point = cdd.balance_point
LEFT JOIN energy_types et ON um.energy_type_id = et.id
LEFT JOIN regions_subregions_states rss ON a.state = rss.State
LEFT JOIN energy_type_measurement_units etmu ON uam.expected_measurement_unit_id = etmu.id
LEFT JOIN etmu_kbtu_multipliers ekm ON etmu.id = ekm.energy_type_measurement_unit_id
LEFT JOIN energy_type_demand_measurement_units dmu ON dmu.id = um.demand_measurement_unit_id
LEFT JOIN property_through_date_view ptdv ON ptdv.property_id = p.id
WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
${options.energy_type_ids ? `AND um.energy_type_id IN (${options.energy_type_ids.join(",")})` : ""}
AND mcd.estimated = FALSE
GROUP BY p.id, uam.id, mcd.effective_month
ORDER BY p.id, um.energy_type_id,uam.id, mcd.effective_month`

const getMonthlyEnergyTypeSql = (propertyGroupIds, options={}) => options.portfolio ? `
SELECT
mcd.effective_month 'Effective Month',
et.display_name AS 'Energy Type',
ROUND(IFNULL(SUM(mcd.distribution_kbtus), 0),3) AS 'Total Usage (kbtu)',
ROUND(IFNULL(MAX(mcd.demand_consumption),0),3) 'Peak Demand',
ROUND(IFNULL(SUM(mcd.gallons),0),3) 'Gallons (Water)',
ROUND(IFNULL(SUM(mcd.usage_cost),0),2) 'Usage Cost',
ROUND(IFNULL(SUM(mcd.tax_cost),0),2) 'Tax Cost',
ROUND(IFNULL(SUM(mcd.other_applied_cost),0),2) 'Other Applied Cost',
ROUND(IFNULL(SUM(mcd.other_unapplied_cost),0),2) 'Other Unapplied Cost',
ROUND(IFNULL(SUM(mcd.service_cost),0),2) 'Service Cost',
ROUND(IFNULL(SUM(mcd.interim_rate_cost),0),2) 'Interim Rate Cost',
ROUND(IFNULL(SUM(mcd.demand_cost),0),2) 'Demand Cost',
ROUND(IFNULL(SUM(mcd.total_cost),0),2) 'Total Cost',
ROUND(IFNULL(SUM(mcd.usage_cost) / SUM(mcd.distribution_kbtus), 0), 3) 'Usage Cost Per kbtu',
ROUND(IFNULL(SUM(mcd.total_cost) / SUM(mcd.distribution_kbtus), 0), 3) 'Total Cost Per kbtu',
CASE
  WHEN MIN(mcd.month_complete) THEN 1
  ELSE 0
END AS 'Month Complete',
MAX(mcd.created_at) as 'updated_at'
FROM properties p
JOIN utility_meters um ON p.id = um.property_id
JOIN utility_account_meters uam ON um.id = uam.utility_meter_id
JOIN monthly_consumption_details mcd ON mcd.utility_account_meter_id = uam.id
JOIN properties_property_groups ppg ON ppg.property_id = p.id
LEFT JOIN energy_types et ON um.energy_type_id = et.id
LEFT JOIN property_through_date_view ptdv ON ptdv.property_id = p.id
WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
${options.energy_type_ids ? `AND um.energy_type_id IN (${options.energy_type_ids.join(",")})` : ""}
AND mcd.estimated = FALSE
${options.ignore_date_thru ? "" : "AND mcd.effective_month <= ptdv.date_prop_thru"}
GROUP BY um.energy_type_id, mcd.effective_month
ORDER BY um.energy_type_id, mcd.effective_month
;` : `
SELECT
mcd.effective_month 'Effective Month',
p.name 'Property',
p.id 'Property ID',
a.city 'City',
a.state 'State/Province',
a.zip_code 'Zip Code',
a.country 'Country',
a.latitude 'Latitude',
a.longitude 'Longitude',
bpct.display_name 'Primary Construction Type',
p.heating_balance_point 'Heating Balance Point',
p.cooling_balance_point 'Cooling Balance Point',
bst.display_name AS 'Building Story Type',
b.year_built 'Year Built',
rss.Region,
rss.Subregion,
p.sq_ft 'Square Footage',
ws.alpha_id 'Weather Station Alpha ID',
ROUND(IFNULL(hdd.hdd,0),1) 'Heating Degree Days',
ROUND(IFNULL(cdd.cdd,0),1) 'Cooling Degree Days',
ROUND(IFNULL(SUM(mcd.distribution_kbtus), 0),3) AS 'Total Usage (kbtu)',
${options.eligibility_month_ranking ? `ROUND(IFNULL(SUM(mcd.distribution_kbtus), 0),3) / p.sq_ft AS 'Kbtus per Sq. Ft',` : ``}
et.display_name AS 'Energy Type',
ROUND(
  IFNULL(
    CASE 
      WHEN et.id IN (22, 23, 27) THEN SUM(mcd.native_unit_usage)
      WHEN et.water THEN ROUND(SUM(mcd.gallons), 3)
      ELSE (SUM(mcd.distribution_kbtus) / ekm.multiplier)
    END
  , 0)
, 3) AS 'Usage Amount',
etmu.display_name 'Measurement Unit',
${options.usage_in_therms ? `ROUND(CASE WHEN um.energy_type_id = 2 THEN IFNULL(SUM(mcd.distribution_kbtus),0) / 100 ELSE 0 END, 3) 'Usage In Therms',` : ""}
ROUND(IFNULL(MAX(mcd.demand_consumption),0),3) 'Peak Demand',
dmu.name 'Demand Measurement Unit',
ROUND(IFNULL(SUM(mcd.gallons),0),3) 'Gallons (Water)',
CASE WHEN a.street2 IS NULL THEN a.street1 ELSE CONCAT(a.street1, ' ', a.street2) END AS 'Street Address',

ROUND(IFNULL(SUM(mcd.usage_cost),0),2) 'Usage Cost',
ROUND(IFNULL(SUM(mcd.tax_cost),0),2) 'Tax Cost',
ROUND(IFNULL(SUM(mcd.other_applied_cost),0),2) 'Other Applied Cost',
ROUND(IFNULL(SUM(mcd.other_unapplied_cost),0),2) 'Other Unapplied Cost',
ROUND(IFNULL(SUM(mcd.service_cost),0),2) 'Service Cost',
ROUND(IFNULL(SUM(mcd.interim_rate_cost),0),2) 'Interim Rate Cost',
ROUND(IFNULL(SUM(mcd.demand_cost),0),2) 'Demand Cost',
ROUND(IFNULL(SUM(mcd.total_cost),0),2) '${options.split_invoice_cost ? "Total Applied Cost" : "Total Cost"}',
${options.split_invoice_cost ? `ROUND(IFNULL(SUM(mcd.total_cost),0) + IFNULL(SUM(mcd.other_unapplied_cost),0),2) 'Total Invoice Cost',` : ""}
${options.eligibility_month_ranking ? `ROUND(IFNULL(SUM(mcd.total_cost),0),2) / p.sq_ft AS 'Cost per Sq. Ft',` : ``}
ROUND(IFNULL(SUM(mcd.usage_cost) / SUM(mcd.distribution_kbtus), 0), 3) 'Usage Cost Per kbtu',
ROUND(IFNULL(SUM(mcd.total_cost) / SUM(mcd.distribution_kbtus), 0), 3) 'Total Cost Per kbtu',
CASE 
  WHEN MIN(mcd.month_complete) THEN 1 
  ELSE 0 
END AS 'Month Complete',
MAX(mcd.created_at) as 'updated_at'
FROM properties p
JOIN utility_meters um ON p.id = um.property_id
JOIN utility_account_meters uam ON um.id = uam.utility_meter_id
JOIN monthly_consumption_details mcd ON mcd.utility_account_meter_id = uam.id
JOIN addresses a ON a.addressable_id = p.id AND a.addressable_type = 'Property'
JOIN buildings b ON p.info_id = b.id
JOIN building_story_types bst ON b.story_type_id = bst.id
JOIN utility_accounts ua ON uam.utility_account_id = ua.id
JOIN utility_companies uc ON ua.utility_company_id = uc.id
JOIN building_primary_construction_types bpct ON b.primary_constr_type_id = bpct.id
JOIN weather_stations ws ON p.weather_station_id = ws.id
JOIN properties_property_groups ppg ON ppg.property_id = p.id
LEFT JOIN monthly_degree_days hdd ON mcd.effective_month = hdd.month AND p.weather_station_id = hdd.weather_station_id AND p.heating_balance_point = hdd.balance_point
LEFT JOIN monthly_degree_days cdd ON mcd.effective_month = cdd.month AND p.weather_station_id = cdd.weather_station_id AND p.cooling_balance_point = cdd.balance_point
LEFT JOIN energy_types et ON um.energy_type_id = et.id
LEFT JOIN regions_subregions_states rss ON a.state = rss.State
LEFT JOIN energy_type_measurement_units etmu ON uam.expected_measurement_unit_id = etmu.id
LEFT JOIN etmu_kbtu_multipliers ekm ON etmu.id = ekm.energy_type_measurement_unit_id
LEFT JOIN energy_type_demand_measurement_units dmu ON dmu.id = um.demand_measurement_unit_id
LEFT JOIN property_through_date_view ptdv ON ptdv.property_id = p.id
WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
${options.energy_type_ids ? `AND um.energy_type_id IN (${options.energy_type_ids.join(",")})` : ""}
AND mcd.estimated = FALSE
${options.eligibility_month_ranking ? `AND mcd.effective_month = '${options.eligibility_month_ranking.toISOString().split('T')[0]}' AND MIN(mcd.month_complete)` : ``}
${options.ignore_date_thru ? "" : "AND mcd.effective_month <= ptdv.date_prop_thru"}
GROUP BY p.id, um.energy_type_id, ${options.annual ? "YEAR(mcd.effective_month)" : "mcd.effective_month"}
ORDER BY p.id, um.energy_type_id, ${options.annual ? "YEAR(mcd.effective_month)" : "mcd.effective_month"}
;`

const getLineItemsSql = (propertyGroupIds, options = {}) => `
SELECT
  rbd.Property,
  rbd.property_id AS 'Property ID',
  CASE WHEN rbd.street2 IS NULL THEN rbd.street1 ELSE CONCAT(rbd.street1, ' ', rbd.street2) END AS 'Street Address',
  rbd.city AS 'City',
  rbd.state AS 'State/Province',
  rbd.zip_code AS 'Zip Code',
  rbd.country AS 'Country',
  rbd.latitude AS 'Latitude',
  rbd.longitude AS 'Longitude',
  rbd.\`Primary Construction Type\`,
  rbd.heating_balance_point AS 'Heating Balance Point',
  rbd.cooling_balance_point AS 'Cooling Balance Point',
  rbd.year_built AS 'Year Built',
  rbd.sq_ft AS 'Square Footage',
  rbd.\`Weather Station\`,
  rbd.\`Utility\` AS 'Utility Company',
  rbd.\`Energy Type\`,
  rbd.acct_num AS 'Utility Account Number',
  rbd.meter_num AS 'Meter Number',
  rbd.utility_account_meter_id AS 'Meter ID',
  rbd.utility_bill_id AS 'Bill ID',
  rbd.start_date AS 'Bill - Start Date',
  rbd.end_date AS 'Bill - End Date',
  rbd.bill_invoice_date AS 'Invoice Date',
  rbd.bill_updated_at AS updated_at,
  CONCAT('https://api.energyprint.com/file?uuid=', ub.uuid) AS 'Invoice File Link',
  uc.id AS charge_or_usage_id,
  'Charge' AS Type,
  uct.name AS Category,
  gc.description AS Description,
  uc.amount AS Amount,
  uc.start_date,
  uc.end_date,
  0 AS IsEstimated
FROM RAW_BILLS_DAILY rbd
JOIN utility_bills ub ON ub.id = rbd.utility_bill_id
JOIN properties_property_groups ppg ON rbd.property_id = ppg.property_id
JOIN utility_charges uc ON uc.utility_bill_id = ub.id
JOIN utility_charge_types uct ON uct.id = uc.utility_charge_type_id
LEFT JOIN gpt_charges gc ON uc.gpt_charge_id = gc.id
WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
${options.filterCutoff ? `AND rbd.bill_invoice_date > ${threeYearsAgo.toISOString().split('T')[0]}` : ""}
${options.invoiceOnly ? `AND ub.original_creation_source = "Textract"` : ""}
AND ub.estimated = FALSE
UNION ALL
SELECT
  rbd.Property,
  rbd.property_id AS 'Property ID',
  CASE WHEN rbd.street2 IS NULL THEN rbd.street1 ELSE CONCAT(rbd.street1, ' ', rbd.street2) END AS 'Street Address',
  rbd.city AS 'City',
  rbd.state AS 'State/Province',
  rbd.zip_code AS 'Zip Code',
  rbd.country AS 'Country',
  rbd.latitude AS 'Latitude',
  rbd.longitude AS 'Longitude',
  rbd.\`Primary Construction Type\`,
  rbd.heating_balance_point AS 'Heating Balance Point',
  rbd.cooling_balance_point AS 'Cooling Balance Point',
  rbd.year_built AS 'Year Built',
  rbd.sq_ft AS 'Square Footage',
  rbd.\`Weather Station\`,
  rbd.\`Utility\` AS 'Utility Company',
  rbd.\`Energy Type\`,
  rbd.acct_num AS 'Utility Account Number',
  rbd.meter_num AS 'Meter Number',
  rbd.utility_account_meter_id AS 'Meter ID',
  rbd.utility_bill_id AS 'Bill ID',
  rbd.start_date AS 'Bill - Start Date',
  rbd.end_date AS 'Bill - End Date',
  rbd.bill_invoice_date AS 'Invoice Date',
  rbd.bill_updated_at AS updated_at,
  CONCAT('https://api.energyprint.com/file?uuid=', ub.uuid) AS 'Invoice File Link',
  uu.id AS charge_or_usage_id,
  'Usage' AS Type,
  uut.name AS Category,
  gu.description AS Description,
  uu.amount AS Amount,
  uu.start_date,
  uu.end_date,
  gu.estimated AS IsEstimated
FROM RAW_BILLS_DAILY rbd
JOIN utility_bills ub ON ub.id = rbd.utility_bill_id
JOIN properties_property_groups ppg ON rbd.property_id = ppg.property_id
JOIN utility_usages uu ON uu.utility_bill_id = ub.id
JOIN utility_usage_types uut ON uut.id = uu.utility_usage_type_id
LEFT JOIN gpt_usages gu ON uu.gpt_usage_id = gu.id
WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
${options.filterCutoff ? `AND rbd.bill_invoice_date > ${threeYearsAgo.toISOString().split('T')[0]}` : ""}
${options.invoiceOnly ? `AND ub.original_creation_source = "Textract"` : ""}
AND ub.estimated = FALSE
ORDER BY \`Property ID\`, \`Meter ID\`, \`Bill - Start Date\` DESC
`;

function buildUnionSelect(ids) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return '';
  }

  return ids
    .map((id, index) =>  `UNION\nSELECT ${id}`)
    .join('\n');
}

const getNestedGroupQuery = (...propertyGroupIds) => {
  // Ensure input IDs are properly formatted for the SQL query
  const formattedIds = propertyGroupIds.join(',');

  // Construct the SQL query to select a single column of IDs
  return `
    SELECT property_group_id AS group_id
    FROM property_group_associated_groups
    WHERE property_group_id IN (${formattedIds})
    UNION
    SELECT associated_property_group_id AS group_id
    FROM property_group_associated_groups
    WHERE property_group_id IN (${formattedIds})

    ${buildUnionSelect(formattedIds.split(","))}
    
  `;
};


const getWatershedHelperSql = (propertyGroupIds, options={}) => `
          SELECT 
          mcd.effective_month AS 'Start Date',
          LAST_DAY(mcd.effective_month) AS 'End Date',
          c2.name 'Location',
          p.name 'Property Name',
          et.display_name AS 'Energy Type',
          ROUND(
            IFNULL(
              CASE 
                WHEN et.id IN (22, 23, 27) THEN SUM(mcd.native_unit_usage)
                WHEN et.water THEN ROUND(SUM(mcd.gallons), 3)
                ELSE (SUM(mcd.distribution_kbtus) / ekm.multiplier)
              END
            , 0)
          , 3) AS 'Usage Amount',
          CASE 
            WHEN et.water THEN 'Gallons'
            ELSE etmu.display_name
          END AS 'Measurement Unit',
          uc.name as 'Utility Provider'
         
          FROM properties p
          JOIN companies c2 on c2.id = p.company_id
          JOIN utility_meters um ON p.id = um.property_id
          JOIN utility_account_meters uam ON um.id = uam.utility_meter_id
          JOIN monthly_consumption_details mcd ON mcd.utility_account_meter_id = uam.id
          JOIN addresses a ON a.addressable_id = p.id AND a.addressable_type = 'Property'
          JOIN buildings b ON p.info_id = b.id
          JOIN building_story_types bst ON b.story_type_id = bst.id
          JOIN utility_accounts ua ON uam.utility_account_id = ua.id
          JOIN utility_companies uc ON ua.utility_company_id = uc.id
          JOIN building_primary_construction_types bpct ON b.primary_constr_type_id = bpct.id
          JOIN weather_stations ws ON p.weather_station_id = ws.id
          JOIN properties_property_groups ppg ON ppg.property_id = p.id
          LEFT JOIN energy_types et ON um.energy_type_id = et.id
          LEFT JOIN property_metrics_settings pms on pms.property_id = p.id AND pms.energy_type_id = et.id
          LEFT JOIN regions_subregions_states rss ON a.state = rss.State
          LEFT JOIN energy_type_measurement_units etmu ON pms.measurement_unit_id = etmu.id
          LEFT JOIN etmu_kbtu_multipliers ekm ON etmu.id = ekm.energy_type_measurement_unit_id
          LEFT JOIN energy_type_demand_measurement_units dmu ON dmu.id = um.demand_measurement_unit_id
          LEFT JOIN property_through_date_view ptdv ON ptdv.property_id = p.id
          WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
          ${options.energy_type_ids ? `AND um.energy_type_id IN (${options.energy_type_ids.join(",")})` : ""}
          AND mcd.estimated = FALSE
          AND mcd.month_complete = TRUE
          AND mcd.effective_month > "2018-12-31"
          ${options.ignore_date_thru ? "" : "AND mcd.effective_month <= ptdv.date_prop_thru"}
          GROUP BY p.id, um.energy_type_id, mcd.effective_month
          ORDER BY p.id, um.energy_type_id, mcd.effective_month
          ;`

const get2025ElectricCustomReportSql = (propertyGroupIds, options = {}) => `
          SELECT 
            p.name AS \`Facility Name\`,
            uc.name AS \`Utility Name\`,
            DATE_FORMAT(mcd.effective_month, '%Y-%m-01') AS \`Start Date\`,
            LAST_DAY(mcd.effective_month) AS \`End Date\`,
            ROUND(
              IFNULL(
                CASE 
                  WHEN et.id IN (22, 23, 27) THEN SUM(mcd.native_unit_usage)
                  WHEN et.water THEN ROUND(SUM(mcd.gallons), 3)
                  ELSE (SUM(mcd.distribution_kbtus) / COALESCE(ekm.multiplier, 1))
                END
              , 0)
            , 3) AS \`Electricity Consumption (kWh)\`,
            'kWh' AS \`Unit of Measure\`,
            'Unknown' AS \`Renewable Tariff\`,
            MAX(mcd.estimated) AS \`Estimated\`,
            'Using mean cost and usage per day of surrounding bills * days in bill period' AS \`Estimation Approach\`,
            CASE 
              WHEN MAX(mcd.estimated) 
                THEN 'Using mean cost and usage per day of surrounding bills * days in bill period' 
                ELSE '' 
            END AS \`Estimation Approach\`
          FROM properties p
          JOIN properties_property_groups ppg ON ppg.property_id = p.id
          JOIN utility_meters um ON p.id = um.property_id
          JOIN utility_account_meters uam ON um.id = uam.utility_meter_id
          JOIN monthly_consumption_details mcd ON mcd.utility_account_meter_id = uam.id
          JOIN utility_accounts ua ON uam.utility_account_id = ua.id
          JOIN utility_companies uc ON ua.utility_company_id = uc.id
          JOIN energy_types et ON um.energy_type_id = et.id
          LEFT JOIN energy_type_measurement_units etmu ON uam.expected_measurement_unit_id = etmu.id
          LEFT JOIN etmu_kbtu_multipliers ekm ON etmu.id = ekm.energy_type_measurement_unit_id
          ${!options.ignore_date_thru ? `LEFT JOIN property_through_date_view ptdv ON ptdv.property_id = p.id` : ''}
          WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
            AND um.energy_type_id = 1
            AND YEAR(mcd.effective_month) = 2025
          ${!options.ignore_date_thru ? `AND mcd.effective_month <= ptdv.date_prop_thru` : ''}
          GROUP BY p.id, uc.id, mcd.effective_month
          ORDER BY p.name, uc.name, mcd.effective_month;
          `;

function getInvoiageBillablesSql(company_id, options = {}) {
  return `
    SELECT
      tb.id                       AS "Bill Id",
      ua.acct_num                 AS "Account Number",
      uc.name                     AS "Utility",
      COALESCE(m.meter_count, 0)  AS "Account Meter Count",
      tb.created_at               AS "Created At"
    FROM textract_bills tb
    JOIN utility_accounts ua
      ON ua.id = tb.utility_account_id
    JOIN utility_companies uc
      ON uc.id = ua.utility_company_id
    LEFT JOIN (
      SELECT ub.textract_bill_id, COUNT(DISTINCT meter_id) AS meter_count
      FROM utility_bills ub
      JOIN (
        SELECT utility_bill_id, utility_account_meter_id AS meter_id FROM utility_charges
        UNION
        SELECT utility_bill_id, utility_account_meter_id AS meter_id FROM utility_usages
      ) cu ON cu.utility_bill_id = ub.id
      WHERE ub.archived = false
      GROUP BY ub.textract_bill_id
    ) m ON m.textract_bill_id = tb.id
    WHERE tb.company_id = ${company_id}
      AND tb.created_at >= DATE_FORMAT(CURRENT_DATE - INTERVAL ${options.current ? "0" : "1"} MONTH, '%Y-%m-01')
      AND tb.created_at <  DATE_FORMAT(CURRENT_DATE + INTERVAL ${options.current ? "1" : "0"} MONTH, '%Y-%m-01')
      AND tb.status IN ("PROCESSED_AUTO", "PROCESSED_MANUAL")
    ORDER BY tb.created_at DESC;
  `
}

module.exports = {
  getGenericBilledSql,
  getMonthlyEnergyTypeSql,
  getMonthlyMetersSql,
  getLineItemsSql,
  getNestedGroupQuery,
  getWatershedHelperSql,
  get2025ElectricCustomReportSql,
  getInvoiageBillablesSql
}