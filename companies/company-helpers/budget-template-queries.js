module.exports = [
  {
    name: "Property Data",
    sql: pid => `SELECT 
    p.id 'property_id',
    p.name 'Property',
    ptdvd.date_prop_thru,
    date(NOW()) 'Todays Date'
    
    FROM properties p
    INNER JOIN property_through_date_view_daily ptdvd ON ptdvd.property_id = p.id
    WHERE p.id = ${pid};
  `
  },
  {
    name: "Energy Types",
    sql: pid => `SELECT 
      et.id 'energy_type_id',
      et.name 'Technical Name',
      IFNULL(a.\`Energy Type\`,'') 'Energy Type',
      IFNULL(a.\`Provider Name\`,'') 'Provider Name',
      IFNULL(a.\`Energy Unit\`,'') 'Energy Unit'
      
      FROM energy_types et
      LEFT JOIN (
    SELECT
      p.id 'property_id',
      p.name 'Property',
      et.id 'energy_type_id',
      et.display_name 'Energy Type',
      uc.name 'Provider Name',
      etmu.display_name 'Energy Unit'
      
      
    FROM monthly_consumption_details mcd
      INNER JOIN utility_account_meters uam ON mcd.utility_account_meter_id = uam.id
      INNER JOIN utility_meters um ON uam.utility_meter_id = um.id
      INNER JOIN utility_accounts ua ON uam.utility_account_id = ua.id  
      INNER JOIN utility_companies uc ON ua.utility_company_id = uc.id
      INNER JOIN properties p ON um.property_id = p.id
      INNER JOIN energy_types et ON um.energy_type_id = et.id
      AND et.water = 0
      INNER JOIN energy_type_measurement_units etmu ON uam.expected_measurement_unit_id = etmu.id
      LEFT JOIN etmu_kbtu_multipliers ekm ON uam.expected_measurement_unit_id = ekm.energy_type_measurement_unit_id

    WHERE p.id = ${pid}
    ##AND es.energy_type_id IN (2)
    #AND mcd.effective_month >= '2016-01-01'
    #AND mcd.effective_month >= STR_TO_DATE(DATE_FORMAT(DATE_SUB(now(),INTERVAL 2 year),'01/01/%Y'),'%m/%d/%Y') #THIS RETURNS THE FIRST DAY & MONTH OF 2 YEARS AGO FROM TODAY IN MM/DD/YYYY FORMAT
    AND um.energy_type_id NOT IN (8,9,10,11,12)
    GROUP BY p.id,et.id,etmu.id,uc.id
    ORDER by p.id,et.id,etmu.id,uc.id
      ) AS a ON a.energy_type_id = et.id
      WHERE et.water = 0;`
  },
  {
    name: "Degree Days",
    sql: pid => `SELECT 
      HDD.month \`month_start\`,
      LAST_DAY(HDD.month) \`mont_ending\`,
      HDD.hdd \`HDD\`,
      CDD.cdd \`CDD\`,
      ROUND(SUM(HDD.hdd + CDD.cdd),1) \`TDD\`

      FROM properties p
      INNER JOIN property_through_date_view_daily ptdvd ON ptdvd.property_id = p.id
      INNER JOIN monthly_degree_days HDD ON p.weather_station_id = HDD.weather_station_id
      AND p.heating_balance_point = HDD.balance_point
      INNER JOIN monthly_degree_days CDD ON p.weather_station_id = CDD.weather_station_id
      AND p.cooling_balance_point = CDD.balance_point

    WHERE HDD.month = CDD.month

      AND p.id = ${pid}

      AND HDD.month <= ptdvd.date_prop_thru
      AND HDD.month >= STR_TO_DATE(DATE_FORMAT(DATE_SUB(now(),INTERVAL 2 year),'01/01/%Y'),'%m/%d/%Y')  #THIS RETURNS THE FIRST DAY & MONTH OF 2 YEARS AGO FROM TODAY IN MM/DD/YYYY FORMAT

    group by HDD.month
    ORDER by HDD.month
    ;`
  },
  {
  name: "Consumption Data",
  sql: pid => `
  SELECT
    et.display_name \`energy_type\`,
    etmu.display_name \`unit\`,
    
    mcd.effective_month as 'Start Date',
    LAST_DAY(mcd.effective_month) AS 'End Date',
    SUM(mcd.distribution_kbtus)/ekm.multiplier 'usage', ##FIX THIS THROUGH THE MULT TABLE
    SUM(mcd.total_cost) 'total_cost',
    IFNULL(SUM(mcd.total_cost)/(SUM(mcd.distribution_kbtus)/ekm.multiplier),0) as 'total_cost/unit',
    SUM(mcd.distribution_kbtus) 'kbtus'

  FROM monthly_consumption_details mcd
    INNER JOIN utility_account_meters uam ON mcd.utility_account_meter_id = uam.id
    INNER JOIN utility_meters um ON uam.utility_meter_id = um.id
    INNER JOIN utility_accounts ua ON uam.utility_account_id = ua.id  
    INNER JOIN utility_companies uc ON ua.utility_company_id = uc.id
    INNER JOIN properties p ON um.property_id = p.id
    INNER JOIN property_through_date_view_daily ptdvd ON ptdvd.property_id = p.id
    INNER JOIN energy_types et ON um.energy_type_id = et.id
    INNER JOIN energy_type_measurement_units etmu ON uam.expected_measurement_unit_id = etmu.id
    LEFT JOIN etmu_kbtu_multipliers ekm ON uam.expected_measurement_unit_id = ekm.energy_type_measurement_unit_id

  WHERE p.id = ${pid}
  AND mcd.effective_month <= ptdvd.date_prop_thru
  AND mcd.effective_month >= STR_TO_DATE(DATE_FORMAT(DATE_SUB(now(),INTERVAL 2 year),'01/01/%Y'),'%m/%d/%Y') #THIS RETURNS THE FIRST DAY & MONTH OF 2 YEARS AGO FROM TODAY IN MM/DD/YYYY FORMAT
  AND um.energy_type_id NOT IN (8,9,10,11,12)
  GROUP BY um.energy_type_id, mcd.effective_month
  ORDER by um.energy_type_id, mcd.utility_account_meter_id, mcd.effective_month

  ;`
  }
]