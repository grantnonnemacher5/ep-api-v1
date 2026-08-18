const {
  getGenericBilledSql,
  getMonthlyEnergyTypeSql,
  getMonthlyMetersSql,
  getLineItemsSql,
  getNestedGroupQuery,
  getWatershedHelperSql,
  getMostRecentBillWithPortfolioSQL,
  get2025ElectricCustomReportSql,
  getInvoiageBillablesSql
} = require("./delivery-helpers")

const {getRunMonthDate, formatMonthYear } = require("../helpers/dateHelpers")

const {getMostRecentBillWithPortfolioJS} = require("./delivery-builders")

const {getOsfTable1JS, getOsfTable2JS, getOsfTable3JS, getOsfTable4JS, getOsfTable5JS} = require("./osf-helpers")

module.exports = {
  246: [//ryan companies 
    {
    name: "Commercial",
    sql: `(SELECT
      rbd.\`C1 Company\`,
      rbd.\`Direct Company\`,
      rbd.property_id,
      rbd.Property,
      rbd.acct_num,
      rbd.meter_num,
      rbd.Utility,
      rbd.\`Energy Type\`,
      rbd.\`Measurement Unit\`,
      rbd.start_date 'Start Date',
      rbd.end_date 'End Date',
      rbd.bill_invoice_date 'Invoice Date',
      IFNULL(ROUND(SUM(rbd.usage_amount),2),0) 'Total (Measurement Unit)',
      IFNULL(ROUND(SUM(rbd.usage_cost),2),0) 'Usage Cost',
      IFNULL(ROUND(SUM(rbd.service_cost),2),0) 'Service Fees',
      IFNULL(ROUND(SUM(rbd.interim_rate_cost),2),0) 'Interim',
      IFNULL(ROUND(SUM(rbd.other_applied_cost),2),0) 'Other Applied',
      IFNULL(ROUND(SUM(rbd.other_unapplied_cost),2),0) 'Other Unapplied',
      IFNULL(ROUND(SUM(rbd.tax_cost),2),0) 'Taxes',
      IFNULL(ROUND(SUM(rbd.total_invoice_cost),2),0) 'Total Invoice',
      ROUND(SUM(rbd.usage_cost) / SUM(rbd.usage_amount),4) 'Usage Cost/(Measurement Unit)',
      ROUND(SUM(rbd.total_invoice_cost) / SUM(rbd.usage_amount),4) 'Total Cost/(Measurement Unit)'
      FROM RAW_BILLS_DAILY rbd
      WHERE rbd.property_id IN (
    
      SELECT ppg.property_id FROM properties_property_groups ppg
      WHERE ppg.property_group_id = 8542
      
      )
      
                          
      GROUP BY rbd.utility_account_meter_id, rbd.start_date, rbd.end_date, rbd.bill_invoice_date
      Order By rbd.property_id, rbd.utility_account_meter_id, rbd.start_date DESC  
        )
    `},
    {
    name: "Multifamily", sheetId: "1w4373aToiO7Y3I68kSLJ_h8bQh5WruakKLhPeHMeQNg",
    sql: `(SELECT
      rbd.\`C1 Company\`,
      rbd.\`Direct Company\`,
      rbd.property_id,
      rbd.Property,
      rbd.acct_num,
      rbd.meter_num,
      rbd.Utility,
      rbd.\`Energy Type\`,
      rbd.\`Measurement Unit\`,
      rbd.start_date 'Start Date',
      rbd.end_date 'End Date',
      rbd.bill_invoice_date 'Invoice Date',
      IFNULL(ROUND(SUM(rbd.usage_amount),2),0) 'Total (Measurement Unit)',
      IFNULL(ROUND(SUM(rbd.usage_cost),2),0) 'Usage Cost',
      IFNULL(ROUND(SUM(rbd.service_cost),2),0) 'Service Fees',
      IFNULL(ROUND(SUM(rbd.interim_rate_cost),2),0) 'Interim',
      IFNULL(ROUND(SUM(rbd.other_applied_cost),2),0) 'Other Applied',
      IFNULL(ROUND(SUM(rbd.other_unapplied_cost),2),0) 'Other Unapplied',
      IFNULL(ROUND(SUM(rbd.tax_cost),2),0) 'Taxes',
      IFNULL(ROUND(SUM(rbd.total_invoice_cost),2),0) 'Total Invoice',
      ROUND(SUM(rbd.usage_cost) / SUM(rbd.usage_amount),4) 'Usage Cost/(Measurement Unit)',
      ROUND(SUM(rbd.total_invoice_cost) / SUM(rbd.usage_amount),4) 'Total Cost/(Measurement Unit)'
      FROM RAW_BILLS_DAILY rbd
      WHERE rbd.property_id IN (
    
      SELECT ppg.property_id FROM properties_property_groups ppg
      WHERE ppg.property_group_id = 8543
      
      )
      
                          
      GROUP BY rbd.utility_account_meter_id, rbd.start_date, rbd.end_date, rbd.bill_invoice_date
      Order By rbd.property_id, rbd.utility_account_meter_id, rbd.start_date DESC  
        )
    `}
  ],
  513: [//Atlantis
      {name: "ENERGY_TYPES", sheetId: "1YxYy5lL0PpuQcnPcJihh-VVLTCxJj5YU0XchUQV1lco",
      sql: `SELECT 
      #iwmvd.\`Direct Company\`,
      iwmvd.property_id,
      
      #CASE STATEMENTS:
      CASE 
        WHEN (iwmvd.energy_type_id = 6 AND iwmvd.property_id IN (1932,6921)) THEN 'Diesel (Mobile)'
        WHEN (iwmvd.energy_type_id = 6 AND iwmvd.property_id IN (1889,1890,1883,1906)) THEN 'Diesel (Stationary)'
        WHEN (iwmvd.energy_type_id = 6 AND iwmvd.property_id IN (1884,1919,1899,1903,1888,1886,1931)) THEN 'Diesel (Highspeed)'
        ELSE iwmvd.\`Energy Type\`
      END AS 'Energy Type',
      iwmvd.effective_month,
      
      #iwmvd.Property,
      #iwmvd.sq_ft,
      #iwmvd.p_status 'Property Status',
      #iwmvd.heating_balance_point,
      #iwmvd.cooling_balance_point,
      #ws.alpha_id 'Weather Station',
      #iwmvd.tax_id,
      #iwmvd.street1,
      #iwmvd.street2,
      #iwmvd.city,
      #iwmvd.state,
      #iwmvd.zip_code,
      #iwmvd.latitude,
      #iwmvd.longitude,
      #a.country,
      #bpct.display_name 'Primary Construction Type',
      #iwmvd.\`Primary Use\`,
      #b.year_built,
      #iwmvd.\`Energy Type\`,
      
      /*
      "Diesel (Stationary)"
      1889	The Cove - "Diesel (Stationary)"
      1890	Coral Towers - "Diesel (Stationary)"
      1883	Beach Towers - "Diesel (Stationary)"
      
      "Diesel (Mobile)"
      1932	Golf Course - "Diesel (Mobile)"
      6921	Fuel Depot - "Diesel (Mobile)"
      
      "High-Speed Diesel":
      1884	Convention Center - "High-Speed Diesel"
      1919	Harborside - "High-Speed Diesel"
      1906	Laundry - "High-Speed Diesel"
      1899	Ocean Club Villas 1-4 - "High-Speed Diesel"
      1903	RO Plant / Lift Station - "High-Speed Diesel"
      1888	Royal Towers - "High-Speed Diesel"
      */
      
      #iwmvd.sum_distribution_kbtus,
      CASE WHEN iwmvd.energy_type_id IN (8,9,10,11,12,26) #WATER TYPES
           THEN iwmvd.sum_gallons
           ELSE iwmvd.sum_distribution_kbtus
           END AS 'sum_distribution_kbtus', #SE WANTS TO SEE ALL UNITS IN THE SAME COLUMN. THEY'LL INFER FROM THE "Energy Type" COLUMN WHICH IS WHICH.
      iwmvd.sum_demand_consumption,
      iwmvd.sum_usage_cost,
      #iwmvd.sum_demand_cost,
      iwmvd.sum_tax_cost,
      #iwmvd.sum_other_applied_cost,
      #iwmvd.sum_other_unapplied_cost,
      #iwmvd.sum_interim_rate_cost,
      #iwmvd.sum_service_cost,
      iwmvd.sum_total_cost,
      #iwmvd.sum_gallons,
      iwmvd.Property
      
       FROM IA_WNCA_Master_View_Daily iwmvd
       LEFT JOIN weather_stations ws ON iwmvd.weather_station_id = ws.id
       JOIN addresses a ON iwmvd.property_id = a.addressable_id AND a.addressable_type = 'Property'
       JOIN properties p ON iwmvd.property_id = p.id
       JOIN buildings b ON p.info_id = b.id
       JOIN building_primary_construction_types bpct ON b.primary_constr_type_id = bpct.id
       JOIN properties_property_groups ppg ON p.id = ppg.property_id
       WHERE  ppg.property_group_id = 2849 AND year(iwmvd.effective_month) >= 2018
       ORDER BY iwmvd.property_id, iwmvd.energy_type_id, iwmvd.effective_month
      ;`
      },
      {name: "METRICS",
       sql: `       
        SELECT 
        p.id 'property_id',
        cmt.name 'Energy Type',
        cmv.effective_month,
        #cmv.value 'sum_distribution_kbtus',
        CASE WHEN (cmt.name = 'Gasoline' AND cmt.measurement_unit = 'Gallons') 
            THEN (cmv.value*120.238)
            ELSE cmv.value
            END AS 'sum_distribution_kbtus',
        '' as 'sum_demand_consumption',
        '' AS 'sum_usage_cost',
        '' AS 'sum_tax_cost',
        cmv.cost 'sum_total_cost',

        p.name AS 'Property',
        cmv.note,
        cmt.measurement_unit 'unit'


        FROM custom_metric_values cmv 
        JOIN property_custom_metric_types pcmt 
        ON cmv.property_custom_metric_type_id = pcmt.id
        JOIN properties p ON pcmt.property_id = p.id
        JOIN companies c ON p.company_id = c.id
        JOIN custom_metric_types cmt ON pcmt.custom_metric_type_id = cmt.id
        JOIN properties_property_groups ppg ON p.id = ppg.property_id
        WHERE ppg.property_group_id = 2849 AND year(cmv.effective_month) >= 2018
        AND p.status NOT IN ('Delete', 'Inactive')
        ORDER BY p.id, cmt.name, cmv.effective_month;`
      },
      {
        name: "Meters", 
        sql: getMonthlyMetersSql([2849])
      },
      {
        name: "Billed", 
        sql: getGenericBilledSql([2849])
      },
      {
        name: "Monthly By Property", 
        sql: getMonthlyEnergyTypeSql([2849])
      },
      {
        name: "Annual By Property", 
        sql: getMonthlyEnergyTypeSql([2849], {annual: true})
      }
  ],
  2234: [//Logan City School District
    {name: "Utility Meter History Report", sheetId: "1_yRF4UqgOOOefnGT7tdsRASLj9XDX0riwOYbGpdOKQc",
    sql: `(SELECT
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
      WHERE rbvd.property_id IN (SELECT cp.property_id FROM company_pgextrap cp
      WHERE cp.company_property_group_id = 8802)                      #There is another place after the union where you need to plug in the same property ID for totals aggregation
      GROUP BY rbvd.utility_account_meter_id, rbvd.start_date, rbvd.end_date, rbvd.bill_invoice_date
      Order By rbvd.utility_account_meter_id, rbvd.start_date DESC  #If running the totals union, comment this line out
        )
        
      ################### Union is for Totals row at the bottom of the report #########################
      /*
      UNION
    ​
      (SELECT
        'Totals:' AS acct_num,
        rbvd.meter_num,
        rbvd.Utility,
        rbvd.\`Energy Type\`,
        rbvd.\`Measurement Unit\`,
        NULL AS 'Start Date',
        NULL AS 'End Date',
        NULL AS 'Invoice Date',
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
        FROM RAW_BILL_VIEW_daily rbvd
        WHERE rbvd.property_id IN (5308)    #plug in prop_id from above here to get totals line at the bottom
        GROUP BY rbvd.utility_account_meter_id, rbvd.energy_type_id) ORDER BY 2, 6 DESC 
        */
      `}
  ],
  2139: [//Crowley Maritime Corporation
    {name: "Custom Delivery", sheetId: '1pL4xD5eL-Ok9Fzjs6IkV3iOfTqEsR8PHhilScwffGak', 
      sql: `
        SELECT cad.property_name \`Property\`,
        cad.effective_month \`Month\`,
        cad.\`Energy Type\` \`Energy Type\`,
        cad.meter_count \`# of Meters\`,
        cad.\`Utility Company\` \`Utility Company\`,
        cad.alpha_id \`Weather Station\`,
        IFNULL(hdd.hdd, 'No Weather Data') \`Heating Degree Days\`,
        IFNULL(cdd.cdd, 'No Weather Data') \`Cooling Degree Days\`,
        CASE WHEN cdd.cdd IS NULL AND hdd.hdd IS NULL THEN 'No Weather Data' 
              ELSE ROUND(IFNULL(cdd.cdd, 0) + IFNULL(hdd.hdd, 0), 1) END \`Total Degree Days\`,
        SUM(IFNULL(cad.sum_distribution_kbtus, 0)) \`Consumption kBtu\`,
        ROUND(SUM(IFNULL(cad.sum_distribution_NU, 0)), 4) \`Consumption (Measurement Unit)\`,
        cad.\`Measurement Units\` \`Measurement Unit\`,
        SUM(IFNULL(cad.sum_demand_consumption, 0)) \`Demand Consumption\`,
        (SELECT etdmu.name
          FROM utility_meters um2
          JOIN energy_type_demand_measurement_units etdmu ON um2.demand_measurement_unit_id = etdmu.id
          WHERE um2.property_id = cad.property_id
          AND um2.energy_type_id = cad.energy_type_id 
          LIMIT 1) \`Demand Unit\`,
        SUM(IFNULL(cad.sum_usage_cost, 0)) \`Usage Cost\`,
        SUM(IFNULL(cad.sum_demand_cost, 0)) \`Demand Cost\`,
        SUM(IFNULL(cad.sum_service_cost, 0)) \`Service Cost\`,
        SUM(IFNULL(cad.sum_interim_rate_cost, 0)) \`Interim Rate Cost\`,
        SUM(IFNULL(cad.sum_other_applied_cost, 0)) \`Other Applied Cost\`,
        SUM(IFNULL(cad.sum_other_unapplied_cost, 0)) \`Other Unapplied Cost\`,
        SUM(IFNULL(cad.sum_tax_cost, 0)) \`Tax Cost\`,
        ROUND(SUM(IFNULL(cad.sum_total_cost, 0)), 2) \`Total Cost\`,
        (SELECT uam2.customer_meter_nickname
          FROM utility_meters um2
          JOIN utility_account_meters uam2 ON um2.id = uam2.utility_meter_id
          WHERE um2.property_id = cad.property_id
          LIMIT 1) \`Currency\`,
        CASE WHEN pmgd.eui_eci_count = 12 THEN pmgd.EUI ELSE 'Insufficient Data' END \`EUI (annual kbtu/sqft)\`,
        CASE WHEN pmgd.eui_eci_count = 12 THEN pmgd.ECI ELSE 'Insufficient Data' END \`ECI (annual $/sqft)\`,
        pmgd.\`Energy Rate\` \`Usage Cost/kBtu\`,
        (pmgd.total_cost / pmgd.distribution_kbtus) \`Total Cost/kBtu\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE pmgd.WN_CONSUMPTION END \`Weather Normalized Consumption (kbtu)\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE pmgd.WN_CONSUMPTION_AVOIDANCE END \`Weather Normalized Consumption Avoidance (kbtu)\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE pmgd.BILLED_CONSUMPTION_AVOIDANCE END \`Billed Consumption Avoidance (kbtu)\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE cad.DEMAND_AVOIDANCE END \`Demand Avoidance (kW)\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE cad.DEMAND_COST_AVOIDANCE END \`Demand Cost Avoidance\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE cad.FIXED_COST_AVOIDANCE END \`Fixed Cost Avoidance\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE cad.billed_usage_cost_avoidance END \`Billed Usage Cost Avoidance\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE cad.BILLED_TOTAL_COST_AVOIDANCE END \`Billed Total Cost Avoidance\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE IFNULL(cad.wn_usage_cost_avoidance, 'No Weather Data') END \`Weather Normalized Usage Cost Avoidance\`,
        CASE WHEN cad.project_scenario_id = 4 THEN 'No Eligible Baseline' 
              ELSE IFNULL(cad.WN_TOTAL_COST_AVOIDANCE, 'No Weather Data') END \`Weather Normalized Total Cost Avoidance\`,
        CASE WHEN cad.street2 IS NULL THEN cad.street1 
              ELSE CONCAT(cad.street1, ' ', cad.street2) END \`Address\`,
        cad.city \`City\`,
        cad.state \`State\`,
        cad.zip_code \`Zip Code\`,
        cad.country \`Country\`,
        cad.latitude \`Latitude\`,
        cad.longitude \`Longitude\`,
        cad.Region,
        cad.Subregion,
        cad.\`Primary Use\` \`Primary Use\`,
        cad.\`Primary Use Category\` \`Primary Use Category\`,
        cad.\`Construction Type\` \`Construction Type\`,
        cad.sq_ft \`Sq Ft\`,
        cad.\`Story Type\`,
        cad.year_built \`Year Built\`
      FROM cost_avoidance_daily cad
      JOIN properties p 
          ON cad.property_id = p.id
      JOIN property_metrics_granular_daily pmgd
          ON cad.property_id = pmgd.property_id
          AND cad.energy_type_id = pmgd.energy_type_id
          AND cad.effective_month = pmgd.effective_month
      LEFT JOIN monthly_degree_days hdd
          ON cad.effective_month = hdd.month
          AND hdd.balance_point = CASE WHEN cad.heating_balance_point IS NULL 
                                      THEN p.heating_balance_point 
                                      ELSE cad.heating_balance_point END
          AND hdd.weather_station_id = cad.weather_station_id
      LEFT JOIN monthly_degree_days cdd
          ON cad.effective_month = cdd.month
          AND cdd.balance_point = CASE WHEN cad.cooling_balance_point IS NULL 
                                      THEN p.cooling_balance_point 
                                      ELSE cad.cooling_balance_point END
          AND cdd.weather_station_id = cad.weather_station_id
      WHERE (cad.project_scenario_id IN (1,2,4) AND cad.direct_company_id = 2139)
        OR (cad.project_scenario_id IN (1,2,4) AND cad.c1_company_id = 2139)
      GROUP BY cad.property_id, cad.energy_type_id, cad.effective_month
      ORDER BY cad.property_name, cad.energy_type_id, cad.effective_month;
    `},
    {
      name: "Billed", 
      sheetId: '1pL4xD5eL-Ok9Fzjs6IkV3iOfTqEsR8PHhilScwffGak', 
      sql: getGenericBilledSql([8363])
    },
    // {
    //   name: "Custom Monthly - Electric", 
    //   sheetId: '1pL4xD5eL-Ok9Fzjs6IkV3iOfTqEsR8PHhilScwffGak', 
    //   sql: get2025ElectricCustomReportSql([8363])
    // },
  ],
  375: [//Gardiner
    {name: "Gardiner MT1", sheetId: "1nX0KrTTJcUvqp7y1hgGya1stn8c_FgNOhBGuu1s6hhE", sql: `
      SELECT
        'MT1' AS 'MT1',
        CONCAT(  #Meter_Name
          CASE
            WHEN rbd.energy_type_id = 1 THEN 'Electric'
            WHEN rbd.energy_type_id = 2 THEN 'Gas'
            WHEN rbd.energy_type_id = 3 THEN 'Steam'
            WHEN rbd.energy_type_id = 6 THEN 'Diesel'
            WHEN rbd.energy_type_id = 7 THEN 'Propane'
            WHEN rbd.energy_type_id IN (8,9,10,11,12) THEN 'Water'
            ELSE 'N/A'
          END
          , " ",rbd.meter_num) AS 'Meter_Name',
        rbd.acct_num AS 'Account_Name',
        CASE
          WHEN rbd.energy_type_id = 1 THEN 'E'
          WHEN rbd.energy_type_id = 2 THEN
            CASE WHEN rbd.expected_measurement_unit_id = 5 THEN 'V'
                WHEN rbd.expected_measurement_unit_id = 7 THEN 'U'
                ELSE 'G'
            END
          WHEN rbd.energy_type_id = 3 THEN 'T'
          WHEN rbd.energy_type_id = 6 THEN 'D'
          WHEN rbd.energy_type_id = 7 THEN 'P'
          WHEN rbd.energy_type_id IN (8,9,10,11,12) THEN 'W'
          ELSE CONCAT(etmu.name, ' - ', etmu.display_name, ': MEASUREMENT UNIT MISS-MATCH')
        END AS 'Utility',
        CASE
          WHEN rbd.energy_type_id = 1 THEN '3413'
          WHEN rbd.energy_type_id = 2 THEN
            CASE WHEN rbd.expected_measurement_unit_id = 5 THEN '102000'
                WHEN rbd.expected_measurement_unit_id = 7 THEN '1020000'
                ELSE '100000'
            END
          WHEN rbd.expected_measurement_unit_id = 5 THEN '102000'
          WHEN rbd.expected_measurement_unit_id = 7 THEN '1020000'
          WHEN rbd.energy_type_id = 3 THEN '1040000'
          WHEN rbd.energy_type_id = 6 THEN '130000'
          WHEN rbd.energy_type_id = 7 THEN '91500'
          WHEN rbd.energy_type_id IN (8,9,10,11,12) THEN '748.0519'
          ELSE 'MISS-MATCH'
        END AS 'BTU/unit Factor',
        CASE
          WHEN rbd.energy_type_id = 1 THEN '3413'
          WHEN rbd.energy_type_id = 2 THEN
            CASE WHEN rbd.expected_measurement_unit_id = 5 THEN '1000'
                WHEN rbd.expected_measurement_unit_id = 7 THEN '1000'
                ELSE '100000'
            END
          WHEN rbd.energy_type_id = 3 THEN '1000'
          WHEN rbd.energy_type_id = 6 THEN '130000'
          WHEN rbd.energy_type_id = 7 THEN '91500'
          WHEN rbd.energy_type_id IN (8,9,10,11,12) THEN '31.1688'
          ELSE 'MISS-MATCH'
        END AS 'BTUH/unit',
        DATE_FORMAT(rbd.end_date, '%Y') AS 'Year',
        DATE_FORMAT(rbd.end_date, '%c') AS 'Month',
        DATE_FORMAT(rbd.end_date, '%e') AS 'Day',
        CAST(DATEDIFF(rbd.end_date, rbd.start_date) AS char) AS 'Number_of_days_in_bill_period',
        CASE WHEN CAST(rbd.total_invoice_cost AS char) = 0 THEN '' ELSE CAST(rbd.total_invoice_cost AS char) END AS 'Total_Cost',
        IFNULL(CASE 
                WHEN (IFNULL(rbd.service_cost,0) + IFNULL(rbd.interim_rate_cost,0) + IFNULL(rbd.other_applied_cost,0) + IFNULL(rbd.other_unapplied_cost,0)) = 0 THEN ''
                ELSE CAST((IFNULL(rbd.service_cost,0) + IFNULL(rbd.interim_rate_cost,0) + IFNULL(rbd.other_applied_cost,0) + IFNULL(rbd.other_unapplied_cost,0)) AS char)
              END, '') AS 'Miscellaneous',
        '' AS 'CREDIT',
        IFNULL(CASE 
                WHEN rbd.tax_cost = 0 THEN ''
                ELSE CAST(rbd.tax_cost AS char) END, '') AS 'Tax',
        CASE
          WHEN rbd.usage_cost = 0 THEN ''
          ELSE CAST(rbd.usage_cost AS char)
        END AS 'On_Peak_Quantity_Cost',
        ROUND(CASE
                WHEN rbd.energy_type_id IN (1,2,3,6,7) THEN (CASE WHEN CAST(rbd.usage_amount AS char) = 0 THEN '' ELSE CAST(rbd.usage_amount AS char) END)
                WHEN rbd.energy_type_id IN (8,9,10,11,12) THEN (CASE WHEN CAST(rbd.gallons AS char) = 0 THEN '' ELSE CAST(rbd.gallons AS char) END)
                ELSE 'MISS-MATCH'
              END , 4) AS 'On_Peak_Quantity',
        '' AS 'Off_Peak_Quantity_Cost',
        '' AS 'Off_Peak_Quantity',
        '' AS 'Partial_Peak_Cost',
        '' AS 'Partial_Peak_Quantity',
        '' AS 'Super_Off_Peak_Cost',
        '' AS 'Super_Off_Peak_Quantity',
        CASE
          WHEN CAST(rbd.demand_cost AS char) = 0 THEN ''
          WHEN CAST(rbd.demand_cost AS char) IS NULL THEN ''
          ELSE CAST(rbd.demand_cost AS char) END AS 'On_Peak_Demand_Cost',
        CASE
          WHEN CAST(rbd.demand_amount AS char) = 0 THEN ''
          WHEN CAST(rbd.demand_amount AS char) IS NULL THEN ''
          ELSE CAST(rbd.demand_amount AS char) END AS 'On_Peak_Demand'
      FROM RAW_BILLS_DAILY rbd
      INNER JOIN properties_property_groups ppg
        ON rbd.property_id = ppg.property_id
      INNER JOIN energy_type_measurement_units etmu ON etmu.id = rbd.measurement_unit_id
      WHERE ppg.property_group_id = 8244
        GROUP BY rbd.line_item_group_id
        ORDER BY rbd.energy_type_id, rbd.Property, rbd.acct_num, rbd.meter_num, rbd.start_date
    `}
  ],
  417: [//Atrium Health
    {name: "Utility Meter History Report w/Demand", sql: `
      select * FROM Atrium_UMHR_w_Demand_view;
    `}
  ],
  1995: [//MacDonald-Miller Facility Solutions
    {name: "Raw Bills", sheetId: "17pOU6fNqhcVnLBLFy7IqPkBPROpzSXqRNrGFhoYTqW0", sql: `
      SELECT
        rbd.ep_bill_group_id,
        rbd.start_date 'Start Date',
        rbd.end_date 'End Date',
        rbd.bill_invoice_date 'Invoice Date',
        rbd.property_id 'Property ID',
        rbd.Property,
        CASE WHEN rbd.street2 = '' THEN rbd.street1 ELSE CONCAT(rbd.street1, ' ', rbd.street2) END AS 'Street Address',
        rbd.city 'City',
        rbd.state 'State',
        rbd.zip_code 'Zip Code',
        rbd.latitude 'Latitude',
        rbd.longitude 'Longitude',
        rbd.country 'Country',
        rbd.Region,
        rbd.Subregion,
        rbd.\`Primary Construction Type\`,
        pu.display_name 'Primary Use',
        puc.display_name 'Primary Use Category',
        rbd.sq_ft 'Square Feet',
        bst.display_name 'Story-Type',
        rbd.year_built 'Year Built',
        rbd.\`Direct Company\`,
        rbd.\`C1 Company\`,
        CONCAT(rbd.CRM_first_name, ' ', rbd.CRM_last_name) 'Assigned CSM',
        rbd.CRM_login 'CSM Email',
        rbd.Utility 'Utility Company',
        rbd.acct_num 'Utility Account #',
        rbd.meter_number 'Meter #',
        rbd.association_type 'Association Type',
        rbd.\`Energy Type\`,
        rbd.\`Measurement Unit\`,
        IFNULL(ROUND(SUM(rbd.usage_amount),2),0) 'Consumption',
        IFNULL(ROUND(SUM(rbd.demand_amount),2),0) 'Billed Demand',
        IFNULL(ROUND(SUM(rbd.usage_cost),2),0) AS 'Consumption Cost',
        IFNULL(ROUND(SUM(rbd.demand_cost),2),0) 'Demand Cost',
        IFNULL(ROUND(SUM(rbd.service_cost),2),0) 'Service Cost',
        IFNULL(ROUND(SUM(rbd.interim_rate_cost),2),0) 'Interim Rate Cost',
        IFNULL(ROUND(SUM(rbd.other_applied_cost),2),0) 'Other Applied Cost',
        IFNULL(ROUND(SUM(rbd.other_unapplied_cost),2),0) 'Other Unapplied Cost',
        IFNULL(ROUND(SUM(rbd.tax_cost),2),0) 'Tax Cost',
        IFNULL(ROUND(SUM(rbd.total_invoice_cost),2),0) 'Total Invoice Cost',
        IFNULL(ROUND(SUM(rbd.kbtus),2),0) 'Consumption kbtus',
        IFNULL(ROUND(SUM(rbd.gallons),2),0) 'Gallons',
        MAX(rbd.bill_updated_at) 'Last Updated'

        FROM RAW_BILLS_DAILY rbd
        JOIN buildings b ON rbd.info_id = b.id AND rbd.info_type = 'Building'
        JOIN building_story_types bst ON b.story_type_id = bst.id
        JOIN primary_uses pu ON b.primary_use_id = pu.id
        JOIN primary_use_categories puc ON pu.primary_use_category_id = puc.id
        JOIN properties_property_groups ppg ON ppg.property_id = rbd.property_id

        WHERE ppg.property_group_id = 8641
          GROUP BY rbd.property_id, rbd.energy_type_id, rbd.ep_bill_group_id, rbd.association_type
          ORDER BY rbd.property_id, rbd.energy_type_id, rbd.association_type, rbd.meter_number, rbd.start_date
        ;
    `},
    {name: "Summary", sql: `
      SELECT 
        p.id 'Property ID',
        p.name 'Property',
        pmgd.effective_month 'Effective Month',
        'All' AS 'Energy Type',
        IFNULL(ROUND(pmgd.ECI,3),'Insufficient Data') 'ECI',
        IFNULL(ROUND(pmgd.EUI,2),'Insufficient Data') 'EUI',
        IFNULL(hpder.rating, 'No Score') 'Score',
        MAX(pmgd.data_updated_at) 'Last Updated'
        FROM property_metrics_granular_daily pmgd
        right JOIN properties p ON p.id = pmgd.property_id
        JOIN properties_property_groups ppg ON ppg.property_id = p.id
        left JOIN historic_property_dashboard_energystar_ratings hpder ON hpder.property_id = p.id AND pmgd.effective_month = hpder.month
        WHERE ppg.property_group_id =  8641
        AND pmgd.eui_eci_count = 12 AND pmgd.energy_type_id = 0
        GROUP BY p.id, pmgd.effective_month
    
        UNION
        
      SELECT
        p.id 'Property ID',
        p.name 'Property',
        pmgd.effective_month 'Effective Month',
        pmgd.\`Energy Type\` AS 'Energy Type',
        IFNULL(ROUND(pmgd.ECI,3),'Insufficient Data') 'ECI',
        IFNULL(ROUND(pmgd.EUI,2),'Insufficient Data') 'EUI',
        IFNULL(hpder.rating, 'No Score') 'Score',
        MAX(pmgd.data_updated_at) 'Last Updated'
        FROM property_metrics_granular_daily pmgd
        right JOIN properties p ON p.id = pmgd.property_id
        JOIN properties_property_groups ppg ON ppg.property_id = p.id
        left JOIN historic_property_dashboard_energystar_ratings hpder ON hpder.property_id = p.id AND pmgd.effective_month = hpder.month
        WHERE ppg.property_group_id =  8641
        AND pmgd.eui_eci_count = 12 
        AND pmgd.energy_type_id <> 0
        GROUP BY p.id,pmgd.energy_type_id, pmgd.effective_month
        ORDER BY \`Property\`, \`Energy Type\`, \`Effective Month\`
      ;
    `}
  ],
  1942: [//Smith Seckman Reid (SSR) 4733
    {name: "Raw Bills", sheetId: "15O3uVGYFUx-33QnbnmpX0cE2892Rj2WRoXRlqXfcMU0", sql: `
      SELECT
      rbd.start_date 'Start Date (Inclusive)',
      DATE_ADD(rbd.end_date, INTERVAL 1 DAY) 'End Date (Exclusive)',
      IFNULL(ROUND(SUM(rbd.usage_amount),2),0) 'Consumption',
      IFNULL(ROUND(SUM(rbd.usage_cost),2),0) AS 'Consumption Cost',
      CASE WHEN rbd.energy_type_id = 1 THEN IFNULL(ROUND(SUM(rbd.usage_cost) / SUM(rbd.usage_amount),3),0) ELSE
      IFNULL(ROUND(SUM(rbd.usage_cost) / SUM(rbd.usage_amount),2),0) END AS 'Unit Energy Cost',
      rbd.bill_invoice_date 'Invoice Date',
      rbd.Property,
      rbd.property_status 'Property Status',
      rbd.acct_num 'Account #',
      rbd.meter_number 'Meter #',
      rbd.association_type 'Association Type',
      rbd.Utility,
      rbd.\`Energy Type\`,
      rbd.\`Measurement Unit\`,
      IFNULL(ROUND(SUM(rbd.total_invoice_cost),2),0) 'Total Cost',
      IFNULL(ROUND(SUM(rbd.kbtus),2),0) 'Consumption kbtus',
      IFNULL(ROUND(SUM(rbd.demand_amount),2),0) 'Billed Demand',
      IFNULL(ROUND(SUM(rbd.demand_cost),2),0) 'Demand Cost'
    
      FROM RAW_BILLS_DAILY rbd
      WHERE property_id IN (4733) AND rbd.meter_status = 'Active'
        GROUP BY rbd.property_id, rbd.energy_type_id, rbd.utility_bill_id, rbd.association_type
        ORDER BY rbd.property_id, rbd.energy_type_id, rbd.association_type, rbd.meter_number, rbd.start_date
      ;
    `},
    {name: "Energy Types", sql: `
      SELECT
      mcd.effective_month 'Start Date (Inclusive)',
      DATE_ADD(mcd.effective_month, INTERVAL 1 MONTH) 'End Date (Exclusive)',
      IFNULL(ROUND(SUM(mcd.distribution_kbtus),2),0) 'Consumption kbtus',
      IFNULL(ROUND(SUM(mcd.usage_cost),2),0) 'Consumption Cost',
      CASE WHEN um.energy_type_id = 1 THEN IFNULL(ROUND(SUM(mcd.usage_cost) / SUM(mcd.distribution_kbtus),3),0) ELSE 
      IFNULL(ROUND(SUM(mcd.usage_cost) / SUM(mcd.distribution_kbtus),4),0) END AS 'Unit Energy Cost',
      p.name 'Property',
      p.status 'Property Status',
      COUNT(um.id) 'Meter Count',
      et.display_name 'Energy Type',
      IFNULL(ROUND(SUM(mcd.total_cost),2),0) 'Total Cost',
      IFNULL(ROUND(SUM(mcd.demand_consumption),2),0) 'Demand Consumption',
      IFNULL(ROUND(SUM(mcd.demand_cost),2),0) 'Demand Cost'
      FROM monthly_consumption_details mcd
      JOIN utility_account_meters uam ON mcd.utility_account_meter_id = uam.id
      JOIN utility_meters um ON uam.utility_meter_id = um.id
      JOIN properties p ON um.property_id = p.id
      JOIN utility_accounts ua ON uam.utility_account_id = ua.id
      JOIN utility_companies uc ON ua.utility_company_id = uc.id
      JOIN energy_types et ON um.energy_type_id = et.id
      Where p.id IN (4733) AND um.status = 'Active'
        GROUP BY p.id, um.energy_type_id, mcd.effective_month
        ORDER BY p.id, um.energy_type_id, mcd.effective_month 
      ;
    `},
    {name: "Meters", sql: `
      SELECT
      mcd.effective_month 'Start Date (Inclusive)',
      DATE_ADD(mcd.effective_month, INTERVAL 1 MONTH) 'End Date (Exclusive)',
      IFNULL(ROUND(SUM(mcd.distribution_kbtus),2),0) 'Consumption kbtus',
      IFNULL(ROUND(SUM(mcd.usage_cost),2),0) 'Consumption Cost',
      CASE WHEN um.energy_type_id = 1 THEN IFNULL(ROUND(SUM(mcd.usage_cost) / SUM(mcd.distribution_kbtus),3),0) ELSE 
      IFNULL(ROUND(SUM(mcd.usage_cost) / SUM(mcd.distribution_kbtus),4),0) END AS 'Unit Energy Cost',
      p.name 'Property',
      p.status 'Property Status',
      um.meter_num 'Meter #',
      uam.association_type 'Association Type',
      uc.name 'Utility',
      et.display_name 'Energy Type',
      IFNULL(ROUND(SUM(mcd.total_cost),2),0) 'Total Cost',
      IFNULL(ROUND(SUM(mcd.demand_consumption),2),0) 'Demand Consumption',
      IFNULL(ROUND(SUM(mcd.demand_cost),2),0) 'Demand Cost'
      FROM monthly_consumption_details mcd
      JOIN utility_account_meters uam ON mcd.utility_account_meter_id = uam.id
      JOIN utility_meters um ON uam.utility_meter_id = um.id
      JOIN properties p ON um.property_id = p.id
      JOIN utility_accounts ua ON uam.utility_account_id = ua.id
      JOIN utility_companies uc ON ua.utility_company_id = uc.id
      JOIN energy_types et ON um.energy_type_id = et.id
      Where p.id IN (4733) AND um.status = 'Active'
        GROUP BY p.id, um.id, uam.association_type, mcd.effective_month
        ORDER BY p.id, um.id, uam.association_type, mcd.effective_month 
      ;
    `},
    {name: "Energy Star", sql: `
    SELECT 
    p.name 'Property',
    CONCAT(MONTHNAME(pmgd.effective_month), " ", year(pmgd.effective_month)) 'Month',
    IFNULL(ROUND(pmgd.EUI,1),'Insufficient Data') AS 'EUI',
    IFNULL(hpder.rating, 'No Score') 'Score'
    FROM property_metrics_granular_daily pmgd
    right JOIN properties p ON p.id = pmgd.property_id
    left JOIN historic_property_dashboard_energystar_ratings hpder ON hpder.property_id = p.id AND pmgd.effective_month = hpder.month
    WHERE p.id IN (4733) AND pmgd.energy_type_id = 0 AND pmgd.eui_eci_count = 12
    GROUP BY p.id, pmgd.effective_month
    ORDER BY p.id, pmgd.effective_month;
    `},
  ],
  2714: [// All-Star
    {
      name: "Energy Types", 
      sheetId: "1tD9nng2nxffGX_euHonCse8C54roahp2JvQZQ3oqIwg", 
      sql: getMonthlyEnergyTypeSql([10058])
    },
    {
      name: "Meters", 
      sql: getMonthlyMetersSql([10058])
    },
    {
      name: "Billed", 
      sql: getGenericBilledSql([10058])
    },
    // {
    //   name: "Line Items", 
    //   sql: getLineItemsSql([10058])
    // }
  ],
  2738: [// Hamra Enterprises
    {
      name: "Energy Types", 
      sheetId: "1dLz6W6MCoKKYSvEYVuWyJmducEmMncp-_JXaLLaMO-s", 
      sql: getMonthlyEnergyTypeSql([10151])
    },
    {
      name: "Meters", 
      sql: getMonthlyMetersSql([10151])
    },
    {
      name: "Billed", 
      sql: getGenericBilledSql([10151])
    },
    // {
    //   name: "Line Items", 
    //   sql: getLineItemsSql([10151])
    // }
  ],
  2741: [// WKS Restaurant Group
    {
      name: "Energy Types", 
      sheetId: "19zNnzA2QzPXyHmj5nCHzf7ckjcd-V5Vxuz1YKWJzLUE", 
      sql: getMonthlyEnergyTypeSql([10157])
    },
    {
      name: "Meters", 
      sql: getMonthlyMetersSql([10157])
    },
    {
      name: "Billed", 
      sql: getGenericBilledSql([10157])
    },
    // {
    //   name: "Line Items", 
    //   sql: getLineItemsSql([10157])
    // }
  ],
  2822: [ // Utility Management Services
    // {
    //   name: "Billed", 
    //   sheetId: "1GITIk-VFzxKah8EoRAYCq876Y2oTOXx1Jf_XWPUaNYQ",
    //   sql: getGenericBilledSql([10422])
    // },
    {
      sheetId: "1GITIk-VFzxKah8EoRAYCq876Y2oTOXx1Jf_XWPUaNYQ",
      name: "Line Items", 
      sql: getLineItemsSql([10422])
    }
  
  ],
//   2723: [// Carrier Abound
//   {
//     name: "Energy Types", 
//     sheetId: "1O7QvIM248akUJ8dgqk3OJB5S424wm8tKvUFD-FG-Bjw", 
//     sql: getMonthlyEnergyTypeSql([10106], {ignore_date_thru: true})
//   },
//   {
//     name: "Meters", 
//     sql: getMonthlyMetersSql([10106])
//   },
//   // {
//   //   name: "Billed", 
//   //   sql: getGenericBilledSql([10106])
//   // },
//   // {
//   //   name: "Line Items", 
//   //   sql: getLineItemsSql([10106])
//   // }
// ],
1520: [
  {
    name: "Monthly (Meters)", 
    sheetId: "1ORqwq0oyYZjJF0jk-pD3rGgKMACJYVW4Cy9G6yGrbdo", 
    sql: getMonthlyMetersSql([7994])
  },
  {
    name: "Billed", 
    sql: getGenericBilledSql([7994])
  },
],
2729: [ // Eneration
  {
    name: "Meter Inventory", 
    sheetId: "1W2eWlo3N9oXVgpLTrC0j6OrM52E8HMuc7xLVbeQ_nWQ", 
    sheetOptions: {valueInputOption: 'USER_ENTERED'},
    sql: `SELECT 
        CONCAT('=HYPERLINK("https://live.energyprint.com/admin/companies/', c2.id, '/edit", "', c2.name, '")') AS "Entity",
        CONCAT('=HYPERLINK("https://live.energyprint.com/admin/properties/', p.id, '/edit", "', p.name, '")') AS "Property",
        CONCAT('=HYPERLINK("https://live.energyprint.com/admin/utility_companies/', uc.id, '/edit", "', uc.name, '")') AS "Utility",
        CONCAT('=HYPERLINK("https://live.energyprint.com/admin/utility_accounts/', ua.id, '/edit", "', ua.acct_num, '")') AS "Account",
        CONCAT('=HYPERLINK("https://live.energyprint.com/admin/utility_meters/', um.id, '/edit", "', um.meter_num, '")') AS "Meter",
        um.status AS "Status"
    FROM utility_account_meters uam
        JOIN utility_accounts ua ON ua.id = uam.utility_account_id
        JOIN utility_companies uc ON uc.id = ua.utility_company_id
        JOIN utility_meters um ON um.id = uam.utility_meter_id
        JOIN properties p ON p.id = um.property_id
        JOIN companies c2 ON c2.id = p.company_id
    WHERE c2.id IN (2785, 2729, 2786, 2784) 
    AND uam.self_entered = false
    AND uam.status != "Delete";`
      },
  {
    name: "Monthly (Meters)", 
    sheetId: "1W2eWlo3N9oXVgpLTrC0j6OrM52E8HMuc7xLVbeQ_nWQ", 
    sql: getMonthlyMetersSql([getNestedGroupQuery(10121)])
  },
  {
    name: "Billed", 
    sheetId: "1W2eWlo3N9oXVgpLTrC0j6OrM52E8HMuc7xLVbeQ_nWQ", 
    sql: getGenericBilledSql([getNestedGroupQuery(10121)])
  },
  {
    name: "Most Recent Billing - By Account", 
    sheetId: "1W2eWlo3N9oXVgpLTrC0j6OrM52E8HMuc7xLVbeQ_nWQ", 
    cb: _ => getMostRecentBillWithPortfolioJS([10302, 10304, 10305, 10306, 10317, 10338, 10395], {aggregation: "account"})
  },
  {
    name: "Most Recent Billing - By Property", 
    cb: _ => getMostRecentBillWithPortfolioJS([10302, 10304, 10305, 10306, 10317, 10338, 10395], {aggregation: "property"})
  },
  {
    name: "Most Recent Billing - By Portfolio", 
    cb: _ => getMostRecentBillWithPortfolioJS([10302, 10304, 10305, 10306, 10317, 10338, 10395], {aggregation: "portfolio"})
  },
],

2730: [ // Shareable sheet
  {
    name: "Energy Types", 
    sheetId: "1W2eWlo3N9oXVgpLTrC0j6OrM52E8HMuc7xLVbeQ_nWQ", 
    sql: getMonthlyEnergyTypeSql([getNestedGroupQuery(10121)], {ignore_date_thru: true})
  },
],
2286: [ // Marvin
  {
    name: "Energy Types", 
    sheetId: "1PLri7bbG6K3S1B7ijQX4P7KtQ2Ol6tinrt4V0F1O3ag", 
    sql: getMonthlyEnergyTypeSql([9006,10328], {ignore_date_thru: true})
  },
  {
    name: "Monthly", 
    sheetId: "1PLri7bbG6K3S1B7ijQX4P7KtQ2Ol6tinrt4V0F1O3ag", 
    sql: getMonthlyMetersSql([9006,10328])
  },
  {
    name: "Billed", 
    sheetId: "1PLri7bbG6K3S1B7ijQX4P7KtQ2Ol6tinrt4V0F1O3ag", 
    sql: getGenericBilledSql([9006,10328], {energy_type_ids: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,24,25,26,28]})
  },
  {
    name: "Billed - Waste",
    sheetId: "1PLri7bbG6K3S1B7ijQX4P7KtQ2Ol6tinrt4V0F1O3ag",
    sql: getGenericBilledSql([9006,10328], {energy_type_ids: [22,23,27], alias_interim_rate_cost: "Rebate Amount", waste: true})
  },
  {
    name: "Line Items", 
    sql: getLineItemsSql([9006,10328])
  },
  // {
  //   name: `Ranking - ${formatMonthYear(getRunMonthDate('previous'))}`, 
  //   sheetId: "1PLri7bbG6K3S1B7ijQX4P7KtQ2Ol6tinrt4V0F1O3ag", 
  //   sql: getMonthlyEnergyTypeSql([9006,10328], {ignore_date_thru: true, eligibility_month_ranking: getRunMonthDate('previous')})
  // },
  // {
  //   name: `Ranking - ${formatMonthYear(getRunMonthDate('current'))}`, 
  //   sheetId: "1PLri7bbG6K3S1B7ijQX4P7KtQ2Ol6tinrt4V0F1O3ag", 
  //   sql: getMonthlyEnergyTypeSql([9006,10328], {ignore_date_thru: true, eligibility_month_ranking: getRunMonthDate('current')})
  // },
  {
    name: `Gas - Billed ${(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 2); return d.toLocaleString('en-US', { month: 'long', year: 'numeric' }); })()}`,
    sheetId: "1PLri7bbG6K3S1B7ijQX4P7KtQ2Ol6tinrt4V0F1O3ag", 
    sql: getGenericBilledSql([9006,10328], {
      energy_type_ids: [2], 
      date_range: {
        start_date: `${(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 2); return d.toISOString().slice(0, 10); })()}`,
        end_date: `${(() => { const d = new Date(); d.setDate(0); return `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()}`
      }
    })
  },
],
2781: [ // Highland Fleets
  // {
  //   name: "Energy Types", 
  //   sheetId: "1M-3dxov50aiT-aiA0Od3XtkW_bx8sjhu_8t86y0N_U0", 
  //   sql: getMonthlyEnergyTypeSql([10280], {ignore_date_thru: true})
  // },
  // {
  //   name: "Monthly", 
  //   sheetId: "1M-3dxov50aiT-aiA0Od3XtkW_bx8sjhu_8t86y0N_U0", 
  //   sql: getMonthlyMetersSql([10280])
  // },
  {
    name: "Bills", 
    sheetId: "1M-3dxov50aiT-aiA0Od3XtkW_bx8sjhu_8t86y0N_U0", 
    sql: getGenericBilledSql([10280])
  },
  // {
  //   name: "Line Items", 
  //   sql: getLineItemsSql([10280])
  // }
],
2351: [ // Horseheads
  // {
  //   name: "Energy Types", 
  //   sheetId: "1M-3dxov50aiT-aiA0Od3XtkW_bx8sjhu_8t86y0N_U0", 
  //   sql: getMonthlyEnergyTypeSql([10280], {ignore_date_thru: true})
  // },
  // {
  //   name: "Monthly", 
  //   sheetId: "1M-3dxov50aiT-aiA0Od3XtkW_bx8sjhu_8t86y0N_U0", 
  //   sql: getMonthlyMetersSql([10280])
  // },
  {
    name: "Bills", 
    sheetId: "1Dho54q_bpPTrpgGWM9MSowWc7VqTntb7sO2615LNOzU", 
    sql: getGenericBilledSql([9252], {invoiageOnly: true})
  },
  // {
  //   name: "Line Items", 
  //   sql: getLineItemsSql([9252], {invoiageOnly: true})
  // }
],
2806: [ // Alpha ACS / Alpha Controls
  {
    name: "Monthly - Energy Types", 
    sheetId: "15WDV2Xb4u7T3CqSVFh_bB8trdEss2TIFLBEgkMNeMXA", 
    sql: getMonthlyEnergyTypeSql([10368], {ignore_date_thru: true})
  },
  {
    name: "Monthly - Meters", 
    sheetId: "15WDV2Xb4u7T3CqSVFh_bB8trdEss2TIFLBEgkMNeMXA", 
    sql: getMonthlyMetersSql([10368])
  },
  {
    name: "Bills", 
    sheetId: "15WDV2Xb4u7T3CqSVFh_bB8trdEss2TIFLBEgkMNeMXA", 
    sql: getGenericBilledSql([10368])
  },
  {
    name: `Bills Processed ${(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleString('en-US', { month: 'long', year: 'numeric' }); })()}`,
    sheetId: "15WDV2Xb4u7T3CqSVFh_bB8trdEss2TIFLBEgkMNeMXA", 
    sql: getInvoiageBillablesSql(2806)
  },
  {
    name: `Bills Processed ${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })}`,
    sheetId: "15WDV2Xb4u7T3CqSVFh_bB8trdEss2TIFLBEgkMNeMXA", 
    sql: getInvoiageBillablesSql(2806, {current: true})
  },
  // {
  //   name: "Line Items", 
  //   sql: getLineItemsSql([10368], {invoiageOnly: true})
  // }
],
2805: [ // Ruyle
  {
    name: "Monthly - Energy Types", 
    sheetId: "1ZQLDIsnbeAceTBjFyceGCUGj47u15GOplqbU5VZ6YM8", 
    primaryPropertyGroupIds: [10366],
    sql: getMonthlyEnergyTypeSql([10380, 10405, 10406, 10435, 10366], {ignore_date_thru: true})
  },
  {
    name: "Monthly - Meters", 
    sheetId: "1ZQLDIsnbeAceTBjFyceGCUGj47u15GOplqbU5VZ6YM8", 
    sql: getMonthlyMetersSql([10380, 10405, 10406, 10435, 10366])
  },
  {
    name: "Billed", 
    sheetId: "1ZQLDIsnbeAceTBjFyceGCUGj47u15GOplqbU5VZ6YM8", 
    sql: getGenericBilledSql([10380, 10405, 10406, 10435, 10366])
  },
  {
    name: "Line Items", 
    sql: getLineItemsSql([10380, 10405, 10406, 10435, 10366], {invoiageOnly: true})
  }
],
3219: [ // OSF
  {
    name: "Monthly - Energy Types", 
    sheetId: "1tTY_XruEvUKR1fYWShZcd3p8GJb1wQo4oBTuXF8R_6E", 
    primaryPropertyGroupIds: [11574],
    sql: getMonthlyEnergyTypeSql([11574], {ignore_date_thru: true, split_invoice_cost: true, usage_in_therms: true})
  },
  {
    name: "Monthly - Meters",
    sheetId: "1tTY_XruEvUKR1fYWShZcd3p8GJb1wQo4oBTuXF8R_6E",
    sql: getMonthlyMetersSql([11574], {split_invoice_cost: true, usage_in_therms: true})
  },
  {
    name: "Billed", 
    sheetId: "1tTY_XruEvUKR1fYWShZcd3p8GJb1wQo4oBTuXF8R_6E", 
    sql: getGenericBilledSql([11574])
  },
  {
    name: "Line Items",
    sql: getLineItemsSql([11574])
  },
  {
    name: "EUI Analysis",
    sheetId: "1tTY_XruEvUKR1fYWShZcd3p8GJb1wQo4oBTuXF8R_6E", // TODO: replace with real OSF report sheet id
    cb: _ => getOsfTable1JS([11574])
  },
  {
    name: "WN EUI Analysis",
    sheetId: "1tTY_XruEvUKR1fYWShZcd3p8GJb1wQo4oBTuXF8R_6E",
    cb: _ => getOsfTable2JS([11574])
  },
  {
    name: "WUI Analysis",
    sheetId: "1tTY_XruEvUKR1fYWShZcd3p8GJb1wQo4oBTuXF8R_6E",
    cb: _ => getOsfTable3JS([11574])
  },
  {
    name: "Notes",
    sheetId: "1tTY_XruEvUKR1fYWShZcd3p8GJb1wQo4oBTuXF8R_6E",
    cb: _ => getOsfTable4JS([11574])
  },
  {
    name: "Monthly - Facilities",
    sheetId: "1tTY_XruEvUKR1fYWShZcd3p8GJb1wQo4oBTuXF8R_6E",
    cb: _ => getOsfTable5JS([11574])
  }
],
2866: [ // Forefront
  {
    name: "Billed", 
    sheetId: "1ZQLDIsnbeAceTBjFyceGCUGj47u15GOplqbU5VZ6YM8", 
    sql: getGenericBilledSql([10853])
  },
  {
    name: "Line Items", 
    sql: getLineItemsSql([10853], {invoiageOnly: true})
  }
],
1129: [ // Crothall Healthcare
  {
    name: "Monthly - Energy Types",
    sheetId: "1Qwf66nEQK_LoLwGISVbcrqu57sX-vkN9IvTa3iFD8dE",
    sql: getMonthlyEnergyTypeSql([getNestedGroupQuery(5349)], {ignore_date_thru: true})
  },
  {
    name: "Monthly - Meters",
    sheetId: "1Qwf66nEQK_LoLwGISVbcrqu57sX-vkN9IvTa3iFD8dE",
    sql: getMonthlyMetersSql([getNestedGroupQuery(5349)])
  },
  {
    name: "Billed",
    sheetId: "1Qwf66nEQK_LoLwGISVbcrqu57sX-vkN9IvTa3iFD8dE",
    sql: getGenericBilledSql([getNestedGroupQuery(5349)])
  },
  {
    name: "Monthly - Energy Types - Whole Portfolio",
    sheetId: "1Qwf66nEQK_LoLwGISVbcrqu57sX-vkN9IvTa3iFD8dE",
    sql: getMonthlyEnergyTypeSql([getNestedGroupQuery(5349)], {ignore_date_thru: true, portfolio: true})
  },
],
3473: [ // Ascendant Facilities Partners (AFP) - property group 12096
  {
    // Electric (energy_type 1) + Solar (energy_type 24). Solar meters appear as their
    // own rows: only the Solar columns are populated for them. Charge buckets are
    // residual so Fixed + Energy + Demand + Account = Bill Total. Every rbd column is
    // IFNULL'd to 0 first: nullable cost columns (e.g. demand_cost on a non-demand
    // bill) would otherwise null out the whole subtraction and drop the row from SUM.
    name: "AFP - Electric",
    sheetId: "1yXK9mpUVShz2ghwoVel4YD7i2AJF8yBHaVmiz8b0m_8",
    sql: `SELECT
      ANY_VALUE(rbd.Property) AS 'Property',
      ANY_VALUE(rbd.acct_num) AS 'Account Number',
      ANY_VALUE(rbd.meter_num) AS 'Meter Number',
      ANY_VALUE(rbd.\`Energy Type\`) AS 'Energy Type',
      ANY_VALUE(rbd.start_date) AS 'Start Date',
      ANY_VALUE(rbd.end_date) AS 'End Date',
      ANY_VALUE(rbd.bill_invoice_date) AS 'Invoice Date',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id = 1 THEN IFNULL(rbd.usage_amount,0) ELSE 0 END),2),0) AS 'Energy Usage (kWh)',
      IFNULL(ROUND(MAX(CASE WHEN rbd.energy_type_id = 1 THEN rbd.demand_amount ELSE NULL END),3),0) AS 'Demand Usage (kW)',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id = 1 THEN IFNULL(rbd.service_cost,0) ELSE 0 END),2),0) AS 'Fixed Charges',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id = 1 THEN (IFNULL(rbd.total_invoice_cost,0) - IFNULL(rbd.service_cost,0) - IFNULL(rbd.demand_cost,0) - IFNULL(rbd.other_unapplied_cost,0)) ELSE 0 END),2),0) AS 'Energy Charges',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id = 1 THEN IFNULL(rbd.demand_cost,0) ELSE 0 END),2),0) AS 'Demand Charges',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id = 1 THEN IFNULL(rbd.other_unapplied_cost,0) ELSE 0 END),2),0) AS 'Account Charges',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id = 1 THEN IFNULL(rbd.total_invoice_cost,0) ELSE 0 END),2),0) AS 'Bill Total',
      IFNULL(ROUND(
        SUM(CASE WHEN rbd.energy_type_id = 1 THEN (IFNULL(rbd.total_invoice_cost,0) - IFNULL(rbd.service_cost,0) - IFNULL(rbd.demand_cost,0) - IFNULL(rbd.other_unapplied_cost,0)) ELSE 0 END)
        / NULLIF(SUM(CASE WHEN rbd.energy_type_id = 1 THEN IFNULL(rbd.usage_amount,0) ELSE 0 END),0)
      ,4),0) AS 'Energy Cost/kWh',
      IFNULL(ROUND(
        SUM(CASE WHEN rbd.energy_type_id = 1 THEN IFNULL(rbd.demand_cost,0) ELSE 0 END)
        / NULLIF(MAX(CASE WHEN rbd.energy_type_id = 1 THEN rbd.demand_amount ELSE NULL END),0)
      ,4),0) AS 'Demand Cost/kW',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id = 24 THEN ABS(IFNULL(rbd.usage_amount,0)) ELSE 0 END),2),0) AS 'Solar kWh Sold',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id = 24 THEN ABS(IFNULL(rbd.usage_cost,0)) ELSE 0 END),2),0) AS 'Solar Credit ($)'
    FROM RAW_BILLS_DAILY rbd
    INNER JOIN (
      SELECT property_id FROM properties_property_groups WHERE property_group_id IN (12096) GROUP BY property_id
    ) ppg ON ppg.property_id = rbd.property_id
    INNER JOIN utility_bills ub ON ub.id = rbd.utility_bill_id AND ub.estimated = FALSE AND ub.archived = FALSE
    WHERE rbd.energy_type_id IN (1, 24)
    GROUP BY rbd.utility_account_meter_id, rbd.start_date, rbd.end_date, rbd.bill_invoice_date
    ORDER BY rbd.property_id, rbd.energy_type_id, rbd.utility_account_meter_id, rbd.start_date DESC`,
  },
  {
    // Water (energy_type 8, 11) + Sewer (energy_type 10). Consumption normalized to
    // kGal via the gallons column. Each row is a single meter, so cost columns route
    // by energy type. All rbd columns IFNULL'd to 0 so empty buckets show 0, not blank.
    name: "AFP - Water",
    sheetId: "1yXK9mpUVShz2ghwoVel4YD7i2AJF8yBHaVmiz8b0m_8",
    sql: `SELECT
      ANY_VALUE(rbd.Property) AS 'Property',
      ANY_VALUE(rbd.acct_num) AS 'Account Number',
      ANY_VALUE(rbd.meter_num) AS 'Meter Number',
      ANY_VALUE(rbd.\`Energy Type\`) AS 'Energy Type',
      ANY_VALUE(rbd.start_date) AS 'Start Date',
      ANY_VALUE(rbd.end_date) AS 'End Date',
      ANY_VALUE(rbd.bill_invoice_date) AS 'Invoice Date',
      IFNULL(ROUND(SUM(IFNULL(rbd.gallons,0)) / 1000,3),0) AS 'Consumption (kGal)',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id IN (8,11) THEN IFNULL(rbd.usage_cost,0) ELSE 0 END),2),0) AS 'Water Cost',
      IFNULL(ROUND(SUM(CASE WHEN rbd.energy_type_id = 10 THEN IFNULL(rbd.usage_cost,0) ELSE 0 END),2),0) AS 'Sewer Cost',
      IFNULL(ROUND(SUM(IFNULL(rbd.service_cost,0)),2),0) AS 'Fixed Charges',
      IFNULL(ROUND(SUM(IFNULL(rbd.other_unapplied_cost,0)),2),0) AS 'Account Charges',
      IFNULL(ROUND(SUM(IFNULL(rbd.total_invoice_cost,0)),2),0) AS 'Bill Total',
      IFNULL(ROUND(
        SUM(CASE WHEN rbd.energy_type_id IN (8,11) THEN IFNULL(rbd.usage_cost,0) ELSE 0 END)
        / NULLIF(SUM(IFNULL(rbd.gallons,0)) / 1000,0)
      ,4),0) AS 'Consumption Cost/kGal',
      IFNULL(ROUND(
        SUM(CASE WHEN rbd.energy_type_id = 10 THEN IFNULL(rbd.usage_cost,0) ELSE 0 END)
        / NULLIF(SUM(IFNULL(rbd.gallons,0)) / 1000,0)
      ,4),0) AS 'Sewer Cost/kGal'
    FROM RAW_BILLS_DAILY rbd
    INNER JOIN (
      SELECT property_id FROM properties_property_groups WHERE property_group_id IN (12096) GROUP BY property_id
    ) ppg ON ppg.property_id = rbd.property_id
    INNER JOIN utility_bills ub ON ub.id = rbd.utility_bill_id AND ub.estimated = FALSE AND ub.archived = FALSE
    WHERE rbd.energy_type_id IN (8, 10, 11)
    GROUP BY rbd.utility_account_meter_id, rbd.start_date, rbd.end_date, rbd.bill_invoice_date
    ORDER BY rbd.property_id, rbd.energy_type_id, rbd.utility_account_meter_id, rbd.start_date DESC`,
  },
  {
    // Gas (energy_type 2). Consumption normalized to CCF via kbtus (1 CCF = 102 kBtu,
    // matching the BTU/unit factor used in the Gardiner delivery). Gas Cost is residual
    // so Fixed + Gas + Account = Bill Total. All rbd columns IFNULL'd to 0.
    name: "AFP - Gas",
    sheetId: "1yXK9mpUVShz2ghwoVel4YD7i2AJF8yBHaVmiz8b0m_8",
    sql: `SELECT
      ANY_VALUE(rbd.Property) AS 'Property',
      ANY_VALUE(rbd.acct_num) AS 'Account Number',
      ANY_VALUE(rbd.meter_num) AS 'Meter Number',
      ANY_VALUE(rbd.\`Energy Type\`) AS 'Energy Type',
      ANY_VALUE(rbd.start_date) AS 'Start Date',
      ANY_VALUE(rbd.end_date) AS 'End Date',
      ANY_VALUE(rbd.bill_invoice_date) AS 'Invoice Date',
      IFNULL(ROUND(SUM(IFNULL(rbd.kbtus,0)) / 102,3),0) AS 'Consumption (CCF)',
      IFNULL(ROUND(SUM(IFNULL(rbd.service_cost,0)),2),0) AS 'Fixed Charges ($)',
      IFNULL(ROUND(SUM(IFNULL(rbd.total_invoice_cost,0) - IFNULL(rbd.service_cost,0) - IFNULL(rbd.other_unapplied_cost,0)),2),0) AS 'Gas Cost ($)',
      IFNULL(ROUND(SUM(IFNULL(rbd.other_unapplied_cost,0)),2),0) AS 'Account Charges ($)',
      IFNULL(ROUND(SUM(IFNULL(rbd.total_invoice_cost,0)),2),0) AS 'Bill Total ($)'
    FROM RAW_BILLS_DAILY rbd
    INNER JOIN (
      SELECT property_id FROM properties_property_groups WHERE property_group_id IN (12096) GROUP BY property_id
    ) ppg ON ppg.property_id = rbd.property_id
    INNER JOIN utility_bills ub ON ub.id = rbd.utility_bill_id AND ub.estimated = FALSE AND ub.archived = FALSE
    WHERE rbd.energy_type_id = 2
    GROUP BY rbd.utility_account_meter_id, rbd.start_date, rbd.end_date, rbd.bill_invoice_date
    ORDER BY rbd.property_id, rbd.utility_account_meter_id, rbd.start_date DESC`,
  },
],
default: (params) => [
  {
    name: "Monthly - Energy Types", 
    sheetId: params.google_sheet_id, 
    sql: getMonthlyEnergyTypeSql([getNestedGroupQuery(params.property_group_id)], {ignore_date_thru: true})
  },
  {
    name: "Monthly - Meters", 
    sheetId: params.google_sheet_id, 
    sql: getMonthlyMetersSql([getNestedGroupQuery(params.property_group_id)])
  },
  {
    name: "Billed", 
    sheetId: params.google_sheet_id, 
    sql: getGenericBilledSql([getNestedGroupQuery(params.property_group_id)])
  },
  // {
  //   name: "Line Items", 
  //   sql: getLineItemsSql([getNestedGroupQuery(params.property_group_id)], {invoiageOnly: true, filterCutoff:true})
  // }
]
// 2780: [
//   // {
//   //   name: "Energy Types", 
//   //   sheetId: "1z5HqwTdxdefzhCo4o8_0i4K9NQYsQg8L8KrHwjGiMIk", 
//   //   sql: getMonthlyEnergyTypeSql([10296])
//   // },
//   // {
//   //   name: "Meters", 
//   //   sql: getMonthlyMetersSql([10296])
//   // },
//   {
//     name: "Billed", 
//     sheetId: "1z5HqwTdxdefzhCo4o8_0i4K9NQYsQg8L8KrHwjGiMIk",
//     sql: getGenericBilledSql([10296])
//   },
//   {
//     sheetId: "1z5HqwTdxdefzhCo4o8_0i4K9NQYsQg8L8KrHwjGiMIk",
//     name: "Line Items", 
//     sql: getLineItemsSql([10296])
//   }
// ]
}
