module.exports = {
  "utility_meter_history" : pid => [//Utility Meter History Report
    {name: "Utility Meter History Report", sql: `
      SELECT
      rbvd.\`C1 Company\`,
      rbvd.\`Direct Company\`,
      rbvd.property_id,
      rbvd.Property,
      rbvd.acct_num,
      rbvd.meter_num,
      rbvd.Utility,
      rbvd.\`Energy Type\`,
      rbvd.\`Measurement Unit\`,
      rbvd.start_date 'Start Date',
      rbvd.end_date 'End Date',
      rbvd.bill_invoice_date 'Invoice Date',
      IFNULL(ROUND(SUM(rbvd.usage_amount),2),0) 'Total (Measurement Unit)',
      IFNULL(ROUND(SUM(rbvd.usage_cost),2),0) 'Usage Cost',
      IFNULL(ROUND(SUM(rbvd.service_cost),2),0) 'Service Fees',
      IFNULL(ROUND(SUM(rbvd.interim_rate_cost),2),0) 'Interim',
      IFNULL(ROUND(SUM(rbvd.other_applied_cost),2),0) 'Other Applied',
      IFNULL(ROUND(SUM(rbvd.other_unapplied_cost),2),0) 'Other Unapplied',
      IFNULL(ROUND(SUM(rbvd.tax_cost),2),0) 'Taxes',
      IFNULL(ROUND(SUM(rbvd.total_invoice_cost),2),0) 'Total Invoice',
      ROUND(SUM(rbvd.usage_cost) / SUM(rbvd.usage_amount),4) 'Usage Cost/(Measurement Unit)',
      ROUND(SUM(rbvd.total_invoice_cost) / SUM(rbvd.usage_amount),4) 'Total Cost/(Measurement Unit)'
      FROM RAW_BILLS_DAILY rbvd
      WHERE rbvd.property_id IN (${pid})
      GROUP BY rbvd.utility_account_meter_id, rbvd.start_date, rbvd.end_date, rbvd.bill_invoice_date
      Order By rbvd.utility_account_meter_id, rbvd.start_date DESC;
    `}
  ],
  "utility_meter_demand_history" : pid => [
    {name: "Utility Meter Demand History Report", sql: `
      SELECT 
      rbvd.\`C1 Company\`,
      rbvd.\`Direct Company\`,
      rbvd.property_id,
      rbvd.Property,
      rbvd.acct_num,
      rbvd.meter_num,
      rbvd.Utility,
      rbvd.\`Energy Type\`,
      rbvd.\`Measurement Unit\`,
      rbvd.start_date 'Start Date',
      rbvd.end_date 'End Date',
      rbvd.bill_invoice_date 'Invoice Date',
      IFNULL(ROUND(SUM(rbvd.usage_amount),2),0) 'Total Usage (Measurement Units)',
      IFNULL(ROUND(SUM(rbvd.usage_cost), 2),0) 'Usage Cost',
      IFNULL(ROUND(SUM(rbvd.demand_amount),2),0) 'Billed Demand',
      IFNULL(ROUND(SUM(rbvd.demand_cost),2),0) 'Demand Cost',
      IFNULL(ROUND(SUM(rbvd.total_invoice_cost),2),0) 'Total Invoice',
      ROUND(SUM(rbvd.usage_cost) / SUM(rbvd.usage_amount) , 4) 'Usage Cost / (Measurement Unit)',
      ROUND(SUM(rbvd.demand_cost) / SUM(rbvd.demand_amount) , 4) 'Demand Cost / (Measurement Unit)'
      FROM RAW_BILLS_ALL_DAILY rbvd
      WHERE rbvd.property_id IN (${pid})
      GROUP BY rbvd.utility_account_meter_id, rbvd.start_date, rbvd.end_date, rbvd.bill_invoice_date
      ORDER BY rbvd.utility_account_meter_id, rbvd.start_date DESC
    `}
  ],
  "monthly_meter_history" : pid => [
    {name: "Monthly Meter History Report", sql: `
      SELECT
      ua.acct_num 'Account Number',
      um.meter_num 'Meter Number',
      uc.name 'Utility',
      et.display_name 'Energy Type',
      etmu.display_name 'Measurement Units',
      CASE WHEN mcd.month_complete = 1 THEN 'Yes' ELSE 'No' END AS 'Month Complete?',
      mcd.effective_month 'Start Date',
      DATE_SUB(DATE_ADD(mcd.effective_month, INTERVAL 1 month), INTERVAL 1 DAY) 'End Date',
      ROUND(SUM(mcd.distribution_kbtus)/ekm.multiplier,2) 'Total (Measurement Units)',
      IFNULL(ROUND(SUM(mcd.usage_cost),2) ,0) 'Usage Cost',
      IFNULL(ROUND(SUM(mcd.service_cost),2),0) 'Service Fees',
      IFNULL(ROUND(SUM(mcd.interim_rate_cost),2),0) 'Interim',
      IFNULL(ROUND(SUM(mcd.other_applied_cost),2),0) 'Other Applied',
      IFNULL(ROUND(SUM(mcd.other_unapplied_cost),2),0) 'Other Unapplied',
      IFNULL(ROUND(SUM(mcd.tax_cost),2),0) 'Taxes',
      IFNULL(ROUND(SUM(mcd.total_cost),2),0) 'Total Invoice',
      ROUND(mcd.usage_cost / (mcd.distribution_kbtus / ekm.multiplier), 4) 'Usage Cost/(Measurement Unit)',
      ROUND(mcd.total_cost / (mcd.distribution_kbtus / ekm.multiplier), 4) 'Total Cost/(Measurement Unit)'
      FROM monthly_consumption_details mcd
      JOIN utility_account_meters uam ON mcd.utility_account_meter_id = uam.id
      JOIN utility_meters um ON uam.utility_meter_id = um.id
      JOIN properties p ON um.property_id = p.id
      JOIN utility_accounts ua ON uam.utility_account_id = ua.id
      JOIN utility_companies uc ON ua.utility_company_id = uc.id
      JOIN energy_types et ON um.energy_type_id = et.id
      JOIN etmu_kbtu_multipliers ekm ON ekm.energy_type_measurement_unit_id = uam.expected_measurement_unit_id
      JOIN energy_type_measurement_units etmu ON uam.expected_measurement_unit_id = etmu.id
      WHERE p.id IN (${pid})
      GROUP BY uam.id, um.id, mcd.effective_month
      ORDER BY uam.id, mcd.effective_month ASC
    `}
  ],
  "energy_history_detail_report" : pid => [//Took too long timed out on request disabling for now
    {name: "Energy History Detail Report", sql: `
      SELECT * FROM (
        (SELECT
            mcd.effective_month 'Month',
            'Month' AS 'Aggregation',
            IFNULL(SUM(mcd.distribution_kbtus) / ekm.multiplier,0) AS 'Energy Usage (Measurement Units)',
            etmu.display_name AS 'Measurement Units',
            IFNULL(SUM(mcd.usage_cost),0) AS 'Usage Charges',
            IFNULL(SUM(mcd.service_cost),0) AS 'Service Charges',
            IFNULL(SUM(mcd.interim_rate_cost),0) AS 'Interim Rate Charges',
            IFNULL(SUM(mcd.other_applied_cost),0) AS 'Other Applied Charges',
            IFNULL(SUM(mcd.other_unapplied_cost),0) AS 'Other Unapplied Charges',
            IFNULL(SUM(mcd.tax_cost),0) AS 'Taxes',
            IFNULL(SUM(mcd.total_cost),0) AS 'Total Invoice (Energy Type)',
            et.full_display_name AS 'Energy Type',
            IFNULL(SUM(mcd.total_cost) / (SUM(mcd.distribution_kbtus) / ekm.multiplier),0) AS 'Total Cost per (Measurement Unit)',
            IFNULL(SUM(mcd.distribution_kbtus),0) AS 'KBTU Conversion',
            IFNULL(SUM(mcd.total_cost) / SUM(mcd.distribution_kbtus),0) AS 'Cost per KBTU'
          FROM monthly_consumption_details mcd
            JOIN utility_account_meters uam
              ON mcd.utility_account_meter_id = uam.id
            JOIN utility_meters um
              ON uam.utility_meter_id = um.id
            JOIN properties p
              ON um.property_id = p.id
            JOIN property_metrics_settings pms
              ON pms.property_id = p.id
              AND um.energy_type_id = pms.energy_type_id
            JOIN etmu_kbtu_multipliers ekm
              ON ekm.energy_type_measurement_unit_id = pms.measurement_unit_id
            JOIN energy_type_measurement_units etmu
              ON pms.measurement_unit_id = etmu.id
            JOIN energy_types et
              ON um.energy_type_id = et.id
          WHERE p.id IN (${pid})
          GROUP BY p.id,
                   um.id,
                   mcd.effective_month)
        UNION
        (SELECT 
           
            MAX(mcd.effective_month) 'Month',
            'Quarter' AS 'Aggregation',
            IFNULL(SUM(mcd.distribution_kbtus) / ekm.multiplier,0) AS 'Energy Usage (Measurement Units)',
            etmu.display_name AS 'Measurement Units',
            IFNULL(SUM(mcd.usage_cost),0) AS 'Usage Charges',
            IFNULL(SUM(mcd.service_cost),0) AS 'Service Charges',
            IFNULL(SUM(mcd.interim_rate_cost),0) AS 'Interim Rate Charges',
            IFNULL(SUM(mcd.other_applied_cost),0) AS 'Other Applied Charges',
            IFNULL(SUM(mcd.other_unapplied_cost),0) AS 'Other Unapplied Charges',
            IFNULL(SUM(mcd.tax_cost),0) AS 'Taxes',
            IFNULL(SUM(mcd.total_cost),0) AS 'Total Invoice (Energy Type)',
            et.full_display_name AS 'Energy Type',
            IFNULL(SUM(mcd.total_cost) / (SUM(mcd.distribution_kbtus) / ekm.multiplier),0) AS 'Total Cost per (Measurement Unit)',
            IFNULL(SUM(mcd.distribution_kbtus),0) AS 'KBTU Conversion',
            IFNULL(SUM(mcd.total_cost) / SUM(mcd.distribution_kbtus),0) AS 'Cost per KBTU'
          FROM monthly_consumption_details mcd
            JOIN utility_account_meters uam
              ON mcd.utility_account_meter_id = uam.id
            JOIN utility_meters um
              ON uam.utility_meter_id = um.id
            JOIN properties p
              ON um.property_id = p.id
            JOIN property_metrics_settings pms
              ON pms.property_id = p.id
              AND um.energy_type_id = pms.energy_type_id
            JOIN etmu_kbtu_multipliers ekm
              ON ekm.energy_type_measurement_unit_id = pms.measurement_unit_id
            JOIN energy_type_measurement_units etmu
              ON pms.measurement_unit_id = etmu.id
            JOIN energy_types et
              ON um.energy_type_id = et.id
          WHERE p.id IN (${pid})
          GROUP BY p.id,
                   um.id,
                   QUARTER(mcd.effective_month),
                    year(mcd.effective_month))
        UNION
        (SELECT 
            
            MAX(mcd.effective_month) 'Month',
            'Year' AS 'Aggregation',
            IFNULL(SUM(mcd.distribution_kbtus) / ekm.multiplier,0) AS 'Energy Usage (Measurement Units)',
            etmu.display_name AS 'Measurement Units',
            IFNULL(SUM(mcd.usage_cost),0) AS 'Usage Charges',
            IFNULL(SUM(mcd.service_cost),0) AS 'Service Charges',
            IFNULL(SUM(mcd.interim_rate_cost),0) AS 'Interim Rate Charges',
            IFNULL(SUM(mcd.other_applied_cost),0) AS 'Other Applied Charges',
            IFNULL(SUM(mcd.other_unapplied_cost),0) AS 'Other Unapplied Charges',
            IFNULL(SUM(mcd.tax_cost),0) AS 'Taxes',
            IFNULL(SUM(mcd.total_cost),0) AS 'Total Invoice (Energy Type)',
            et.full_display_name AS 'Energy Type',
            IFNULL(SUM(mcd.total_cost) / (SUM(mcd.distribution_kbtus) / ekm.multiplier),0) AS 'Total Cost per (Measurement Unit)',
            IFNULL(SUM(mcd.distribution_kbtus),0) AS 'KBTU Conversion',
            IFNULL(SUM(mcd.total_cost) / SUM(mcd.distribution_kbtus),0) AS 'Cost per KBTU'
          FROM monthly_consumption_details mcd
            JOIN utility_account_meters uam
              ON mcd.utility_account_meter_id = uam.id
            JOIN utility_meters um
              ON uam.utility_meter_id = um.id
            JOIN properties p
              ON um.property_id = p.id
            JOIN property_metrics_settings pms
              ON pms.property_id = p.id
              AND um.energy_type_id = pms.energy_type_id
            JOIN etmu_kbtu_multipliers ekm
              ON ekm.energy_type_measurement_unit_id = pms.measurement_unit_id
            JOIN energy_type_measurement_units etmu
              ON pms.measurement_unit_id = etmu.id
            JOIN energy_types et
              ON um.energy_type_id = et.id
          WHERE p.id IN (${pid})
          GROUP BY p.id,
                   um.id,
                   year(mcd.effective_month))
      UNION
      
      (SELECT
            mcd.effective_month 'Month',
            'Month' AS 'Aggregation',
            NULL AS 'Energy Usage (Measurement Units)',
            'TOTAL' AS 'Measurement Units',
            IFNULL(SUM(mcd.usage_cost),0) AS 'Usage Charges',
            IFNULL(SUM(mcd.service_cost),0) AS 'Service Charges',
            IFNULL(SUM(mcd.interim_rate_cost),0) AS 'Interim Rate Charges',
            IFNULL(SUM(mcd.other_applied_cost),0) AS 'Other Applied Charges',
            IFNULL(SUM(mcd.other_unapplied_cost),0) AS 'Other Unapplied Charges',
            IFNULL(SUM(mcd.tax_cost),0) AS 'Taxes',
            IFNULL(SUM(mcd.total_cost),0) AS 'Total Invoice (Energy Type)',
            'Total' AS 'Energy Type',
            NULL AS 'Total Cost per (Measurement Unit)',
            IFNULL(SUM(mcd.distribution_kbtus),0) AS 'KBTU Conversion',
            IFNULL(SUM(mcd.total_cost) / SUM(mcd.distribution_kbtus),0) AS 'Cost per KBTU'
          FROM monthly_consumption_details mcd
            JOIN utility_account_meters uam
              ON mcd.utility_account_meter_id = uam.id
            JOIN utility_meters um
              ON uam.utility_meter_id = um.id
            JOIN properties p
              ON um.property_id = p.id
            JOIN property_metrics_settings pms
              ON pms.property_id = p.id
              AND um.energy_type_id = pms.energy_type_id
            JOIN etmu_kbtu_multipliers ekm
              ON ekm.energy_type_measurement_unit_id = pms.measurement_unit_id
            JOIN energy_type_measurement_units etmu
              ON pms.measurement_unit_id = etmu.id
            JOIN energy_types et
              ON um.energy_type_id = et.id
          WHERE p.id IN (${pid})
          GROUP BY p.id,
                   
                   mcd.effective_month)
        UNION
        (SELECT 
           
            MAX(mcd.effective_month) 'Month',
            'Quarter' AS 'Aggregation',
            NULL AS 'Energy Usage (Measurement Units)',
            'TOTAL' AS 'Measurement Units',
            IFNULL(SUM(mcd.usage_cost),0) AS 'Usage Charges',
            IFNULL(SUM(mcd.service_cost),0) AS 'Service Charges',
            IFNULL(SUM(mcd.interim_rate_cost),0) AS 'Interim Rate Charges',
            IFNULL(SUM(mcd.other_applied_cost),0) AS 'Other Applied Charges',
            IFNULL(SUM(mcd.other_unapplied_cost),0) AS 'Other Unapplied Charges',
            IFNULL(SUM(mcd.tax_cost),0) AS 'Taxes',
            IFNULL(SUM(mcd.total_cost),0) AS 'Total Invoice (Energy Type)',
            'Total' AS 'Energy Type',
            NULL AS 'Total Cost per (Measurement Unit)',
            IFNULL(SUM(mcd.distribution_kbtus),0) AS 'KBTU Conversion',
            IFNULL(SUM(mcd.total_cost) / SUM(mcd.distribution_kbtus),0) AS 'Cost per KBTU'
          FROM monthly_consumption_details mcd
            JOIN utility_account_meters uam
              ON mcd.utility_account_meter_id = uam.id
            JOIN utility_meters um
              ON uam.utility_meter_id = um.id
            JOIN properties p
              ON um.property_id = p.id
            JOIN property_metrics_settings pms
              ON pms.property_id = p.id
              AND um.energy_type_id = pms.energy_type_id
            JOIN etmu_kbtu_multipliers ekm
              ON ekm.energy_type_measurement_unit_id = pms.measurement_unit_id
            JOIN energy_type_measurement_units etmu
              ON pms.measurement_unit_id = etmu.id
            JOIN energy_types et
              ON um.energy_type_id = et.id
          WHERE p.id IN (${pid})
          GROUP BY p.id,
                   
                   QUARTER(mcd.effective_month),
                    year(mcd.effective_month))
        UNION
        (SELECT 
            MAX(mcd.effective_month) 'Month',
            'Year' AS 'Aggregation',
            NULL AS 'Energy Usage (Measurement Units)',
            'TOTAL' AS 'Measurement Units',
            IFNULL(SUM(mcd.usage_cost),0) AS 'Usage Charges',
            IFNULL(SUM(mcd.service_cost),0) AS 'Service Charges',
            IFNULL(SUM(mcd.interim_rate_cost),0) AS 'Interim Rate Charges',
            IFNULL(SUM(mcd.other_applied_cost),0) AS 'Other Applied Charges',
            IFNULL(SUM(mcd.other_unapplied_cost),0) AS 'Other Unapplied Charges',
            IFNULL(SUM(mcd.tax_cost),0) AS 'Taxes',
            IFNULL(SUM(mcd.total_cost),0) AS 'Total Invoice (Energy Type)',
            'Total' AS 'Energy Type',
            NULL AS 'Total Cost per (Measurement Unit)',
            IFNULL(SUM(mcd.distribution_kbtus),0) AS 'KBTU Conversion',
            IFNULL(SUM(mcd.total_cost) / SUM(mcd.distribution_kbtus),0) AS 'Cost per KBTU'
          FROM monthly_consumption_details mcd
            JOIN utility_account_meters uam
              ON mcd.utility_account_meter_id = uam.id
            JOIN utility_meters um
              ON uam.utility_meter_id = um.id
            JOIN properties p
              ON um.property_id = p.id
            JOIN property_metrics_settings pms
              ON pms.property_id = p.id
              AND um.energy_type_id = pms.energy_type_id
            JOIN etmu_kbtu_multipliers ekm
              ON ekm.energy_type_measurement_unit_id = pms.measurement_unit_id
            JOIN energy_type_measurement_units etmu
              ON pms.measurement_unit_id = etmu.id
            JOIN energy_types et
              ON um.energy_type_id = et.id
          WHERE p.id IN (${pid})
          GROUP BY p.id,
                   
                   year(mcd.effective_month))
        ) a ORDER BY 1, 2, 12
    `}
  ],
  "cost_avoidance_summary" : pid => [
    {name: "Cost Avoidance Summary Report", sql: `
      (SELECT 
        cad.property_name,
        cad.project_name 'CA Project',
        'All' AS 'Energy Type',
        cad.effective_month 'Month', 
        'KBTUs' AS 'Measurement Units',
        ROUND(SUM(cad.sum_distribution_kbtus ),2) AS 'Actual Consumption NU', 
        ROUND(SUM(cad.baseline_adjustments_kbtus),2)  AS 'BL adjustments NU', 
        ROUND(SUM(cad.adjusted_baseline_kbtus),2) 'Billed Baseline Consumption NU',
        ROUND(SUM(cad.BILLED_CONSUMPTION_AVOIDANCE),2) 'Billed Consumption Avoidance NU',
        ROUND(SUM(cad.BILLED_TOTAL_COST_AVOIDANCE),2) 'Billed Total Cost Avoidance',
        ROUND(SUM(cad.WN_CONSUMPTION),2) 'WN Consumption',
        ROUND(SUM(cad.WN_CONSUMPTION_AVOIDANCE_NU),2) 'WN Consumption Avoidance',
        ROUND(SUM(cad.WN_TOTAL_COST_AVOIDANCE),2) 'WN Total Cost Avoidance'
      
        FROM cost_avoidance_daily cad 
        JOIN etmu_kbtu_multipliers ekm ON cad.energy_type_measurement_unit_id = ekm.energy_type_measurement_unit_id
        
        WHERE property_id IN (${pid})
        GROUP BY cad.property_id, cad.project_id, cad.effective_month
        ORDER BY cad.property_id, cad.project_id, cad.effective_month)
      
      UNION
      
      (SELECT 
        cad.property_name,
        cad.project_name 'CA Project',
        cad.energy_type_id AS 'Energy Type',
        cad.effective_month 'Month', 
        cad.\`Measurement Units\` AS 'Measurement Units',
        ROUND(SUM(cad.sum_distribution_NU ),2) AS 'Actual Consumption NU', 
        ROUND(SUM(cad.baseline_adjustments_kbtus / ekm.multiplier),2)  AS 'BL adjustments NU', 
        ROUND(SUM(cad.adjusted_baseline_NU),2) 'Billed Baseline Consumption NU',
        ROUND(SUM(cad.BILLED_CONSUMPTION_AVOIDANCE_NU),2) 'Billed Consumption Avoidance NU',
        ROUND(SUM(cad.BILLED_TOTAL_COST_AVOIDANCE),2) 'Billed Total Cost Avoidance',
        ROUND(SUM(cad.WN_CONSUMPTION_NU),2) 'WN Consumption',
        ROUND(SUM(cad.WN_CONSUMPTION_AVOIDANCE_NU),2) 'WN Consumption Avoidance',
        ROUND(SUM(cad.WN_TOTAL_COST_AVOIDANCE),2) 'WN Total Cost Avoidance'
        FROM cost_avoidance_daily cad 
        JOIN etmu_kbtu_multipliers ekm ON cad.energy_type_measurement_unit_id = ekm.energy_type_measurement_unit_id
        
        WHERE property_id IN (${pid})
        GROUP BY cad.property_id, cad.energy_type_id, cad.effective_month
        ORDER BY cad.property_id, cad.energy_type_id, cad.effective_month)
    `}
  ],
  "cost_avoidance_detail" : pid => [
    {name: "Cost Avoidance Detail Report", sql: `
      SELECT 
      cad.property_name,
      cad.project_name 'CA Project',
      'All' AS 'Energy Type',
      cad.effective_month 'Month', 
      'KBTUs' AS 'Measurement Units',
      ROUND(SUM(cad.sum_distribution_kbtus ),2) AS 'Actual Consumption NU', 
      ROUND(SUM(cad.baseline_adjustments_kbtus),2)  AS 'BL adjustments NU', 
      ROUND(SUM(cad.adjusted_baseline_kbtus),2) 'Billed Baseline Consumption NU',
      ROUND(SUM(cad.BILLED_CONSUMPTION_AVOIDANCE),2) 'Billed Consumption Avoidance NU',
      ROUND(SUM(cad.billed_usage_cost_avoidance),2) 'Billed Usage Cost Avoidance',
      ROUND(SUM(cad.DEMAND_COST_AVOIDANCE),2) 'Billed Demand Cost Avoidance', 
      ROUND(SUM(cad.FIXED_COST_AVOIDANCE), 2) 'Billed Other Cost Avoidance',
      ROUND(SUM(cad.BILLED_TOTAL_COST_AVOIDANCE),2) 'Billed Total Cost Avoidance',
      ROUND(SUM(cad.WN_CONSUMPTION),2) 'WN Consumption',
      ROUND(SUM(cad.WN_CONSUMPTION_AVOIDANCE),2) 'WN Consumption Avoidance',
      ROUND(SUM(cad.wn_usage_cost_avoidance),2) 'WN Usage Cost Avoidance',
      ROUND(SUM(cad.DEMAND_COST_AVOIDANCE),2) 'WN Demand Cost Avoidance',
      ROUND(SUM(cad.FIXED_COST_AVOIDANCE), 2) 'WN Other Cost Avoidance',
      ROUND(SUM(cad.WN_TOTAL_COST_AVOIDANCE),2) 'WN Total Cost Avoidance'
      FROM cost_avoidance_daily cad 
      JOIN etmu_kbtu_multipliers ekm ON cad.energy_type_measurement_unit_id = ekm.energy_type_measurement_unit_id
      WHERE property_id IN (${pid})
      GROUP BY cad.property_id, cad.project_id, cad.effective_month
      ORDER BY cad.property_id, cad.project_id, cad.effective_month;
    `}
  ],
  "cost_avoidance_expanded" : pid => [
    {name: "Cost Avoidance Expanded Report", sql: `
      (SELECT 
      cad.property_name 'Property Name',
      cad.project_name 'CA Project',
      'All' AS 'Energy Type',
      cad.effective_month 'Month', 
      'KBTUs' AS 'Measurement Units',
      ROUND(SUM(cad.sum_distribution_kbtus ),2) AS 'Actual Consumption NU', 
      ROUND(SUM(cad.baseline_adjustments_kbtus),2)  AS 'BL adjustments NU', 
      ROUND(SUM(cad.adjusted_baseline_kbtus),2) 'Baseline Consumption NU',
      ROUND(SUM(cad.BILLED_CONSUMPTION_AVOIDANCE),2) 'Consumption Avoidance NU',
      NULL AS 'Rate in NU',
      ROUND(SUM(cad.billed_usage_cost_avoidance),2) 'Usage Cost Avoidance',
      NULL AS 'CP Demand Consumption', 
      NULL AS 'BL Demand Consumption', 
      NULL AS 'Demand Avoidance', 
      ROUND(SUM(cad.sum_demand_cost),2) 'Demand Cost', 
      ROUND(SUM(cad.baseline_demand_cost),2) 'Baseline Demand Cost', 
      NULL AS 'Demand Rate', 
      ROUND(SUM(cad.DEMAND_COST_AVOIDANCE),2) 'Demand Cost Avoidance', 
      ROUND(SUM(cad.sum_other_unapplied_cost) + SUM(cad.sum_service_cost) + SUM(cad.sum_interim_rate_cost),2) AS 'Fixed costs', 
      ROUND(SUM(cad.baseline_other_unapplied_cost) + SUM(cad.baseline_service_cost) + SUM(cad.baseline_interim_rate_cost),2) AS 'BL Fixed costs',
      ROUND(SUM(cad.FIXED_COST_AVOIDANCE), 2) 'Fixed Cost Avoidance',
      ROUND(SUM(cad.BILLED_TOTAL_COST_AVOIDANCE),2) 'Billed Cost Avoidance',
      ROUND(SUM(cad.WN_CONSUMPTION),2) 'WN Consumption',
      ROUND(SUM(cad.wn_usage_cost_avoidance),2) 'WN Usage Cost Avoidance',
      ROUND(SUM(cad.WN_TOTAL_COST_AVOIDANCE),2) 'WN Total Cost Avoidance',
      ROUND(SUM(cad.tdd),2) 'Degree Days'
      FROM cost_avoidance_daily cad 
      JOIN etmu_kbtu_multipliers ekm ON cad.energy_type_measurement_unit_id = ekm.energy_type_measurement_unit_id
      WHERE property_id IN (${pid})
      GROUP BY cad.property_id, cad.project_id, cad.effective_month
      ORDER BY cad.property_id, cad.project_id, cad.effective_month)
    UNION
    (SELECT 
      cad.property_name 'Property Name',
      cad.project_name 'CA Project',
      cad.\`Energy Type\`,
      cad.effective_month 'Month', 
      cad.\`Measurement Units\`,
      ROUND((cad.sum_distribution_NU),2) AS 'Actual Consumption NU', 
      ROUND(cad.baseline_adjustments_kbtus / ekm.multiplier,2) AS 'BL adjustments NU', 
      ROUND(cad.adjusted_baseline_NU,2) 'Baseline Consumption NU',
      ROUND(cad.BILLED_CONSUMPTION_AVOIDANCE_NU,2) 'Consumption Avoidance NU',
      ROUND(cad.Decided_Rate,2) 'Rate in NU',
      ROUND(cad.billed_usage_cost_avoidance,2) 'Usage Cost Avoidance',
      ROUND(cad.sum_demand_consumption,2) 'CP Demand Consumption', 
      ROUND(cad.baseline_demand_consumption,2) 'BL Demand Consumption', 
      ROUND(cad.DEMAND_AVOIDANCE,2) 'Demand Avoidance', 
      ROUND(cad.sum_demand_cost,2) 'Demand Cost', 
      ROUND(cad.baseline_demand_cost,2) 'Baseline Demand Cost', 
      ROUND(cad.DECIDED_DEMAND_RATE,2) 'Demand Rate', 
      ROUND(cad.DEMAND_COST_AVOIDANCE,2) 'Demand Cost Avoidance', 
      ROUND(cad.sum_other_unapplied_cost + cad.sum_service_cost + cad.sum_interim_rate_cost,2) AS 'Fixed costs', 
      ROUND(cad.baseline_other_unapplied_cost + cad.baseline_service_cost + cad.baseline_interim_rate_cost,2) AS 'BL Fixed costs',
      ROUND(cad.FIXED_COST_AVOIDANCE, 2) 'Fixed Cost Avoidance',
      ROUND(cad.BILLED_TOTAL_COST_AVOIDANCE,2) 'Billed Cost Avoidance',
      ROUND(cad.WN_CONSUMPTION_NU,2) 'WN Consumption',
      ROUND(cad.wn_usage_cost_avoidance,2) 'WN Usage Cost Avoidance',
      ROUND(cad.WN_TOTAL_COST_AVOIDANCE,2) 'WN Total Cost Avoidance',
      CASE WHEN cad.indicated_degree_day_set LIKE 'TDD%' THEN cad.tdd ELSE 
          CASE WHEN cad.indicated_degree_day_set LIKE 'HDD%' THEN cad.hdd ELSE 
            CASE WHEN cad.indicated_degree_day_set LIKE 'CDD%' THEN cad.cdd ELSE 'N/A' END END END AS 'Degree Days'
      FROM cost_avoidance_daily cad 
      JOIN etmu_kbtu_multipliers ekm ON cad.energy_type_measurement_unit_id = ekm.energy_type_measurement_unit_id
      WHERE property_id IN (${pid})
      GROUP BY cad.property_id, cad.energy_type_id, cad.effective_month
      ORDER BY cad.property_id, cad.energy_type_id, cad.effective_month)
    `}
  ],
  "property_energy_journal" : pid => [
    {name: "Property Energy Journal Report", sql: `
      (SELECT
        p.name 'Property',
        pn.event_date 'Date',
        CONCAT(p1.first_name, ' ', p1.last_name) 'Created By',
        pn.note_type 'Type',
        pn.description 'Note'
        FROM properties p
        JOIN property_notes pn ON p.id = pn.property_id
        LEFT JOIN people p1 ON pn.person_id = p1.id
        WHERE p.id IN (${pid}))
        UNION
        (SELECT
        p.name 'Property',
          pi.month 'Date',
          'System' AS 'Created By',
          'Insight' AS 'Type',
          CASE WHEN pig.resolved = 1 
          THEN CONCAT(pi.description, ' Resolved: ', pig.resolution_description, ' (', CONCAT(p1.first_name, ' ', p1.last_name), ')') 
          ELSE pi.description END AS 'Note'
        FROM properties p
        JOIN property_insights pi ON p.id = pi.property_id
        LEFT JOIN property_insight_groups pig ON pi.property_insight_group_id = pig.id
        LEFT JOIN people p1 ON pig.resolved_by_user_id = p1.user_id
        WHERE p.id IN (${pid})
        AND pi.hide_from_user = 0)
        ORDER BY 1,2 DESC
    `}
  ]
}