const db = require("../data/dw-config")

const { getMonthlyWeatherNormalizedEui, getTrailingTwelveWnEui, CORRELATION_THRESHOLD } = require("../helpers/metrics-helpers")

const { buildSparklineFormula } = require("../google-sheets/helpers/chart-helpers")

// OSF fiscal year start month (1 = January, 10 = October, etc).
// Placeholder per MH 2026-06 - update when OSF confirms their fiscal calendar.
const FISCAL_YEAR_START_MONTH = 1

// Monthly EUI (trailing 12-month, from pmgd) and ENERGY STAR score per property per month.
const getMetricsSql = (propertyGroupIds) => `
  SELECT
    p.id AS property_id,
    p.name AS property,
    pmgd.effective_month,
    CASE WHEN pmgd.eui_eci_count = 12 THEN pmgd.EUI ELSE NULL END AS eui,
    hpder.rating AS energy_star_score
  FROM property_metrics_granular_daily pmgd
  JOIN properties p ON p.id = pmgd.property_id
  JOIN properties_property_groups ppg ON ppg.property_id = p.id
  LEFT JOIN historic_property_dashboard_energystar_ratings hpder
    ON hpder.property_id = p.id AND hpder.month = pmgd.effective_month
  WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
  AND pmgd.energy_type_id = 0
  GROUP BY p.id, pmgd.effective_month
  ORDER BY p.name, pmgd.effective_month;
`

// Monthly energy consumption (kbtu, water excluded) per property per month.
// Used to compute FYTD change in JS. month_complete only, so partial months
// don't get compared against full prior-year months.
const getMonthlyKbtuSql = (propertyGroupIds) => `
  SELECT
    p.id AS property_id,
    mcd.effective_month,
    SUM(mcd.distribution_kbtus) AS kbtus
  FROM properties p
  JOIN properties_property_groups ppg ON ppg.property_id = p.id
  JOIN utility_meters um ON um.property_id = p.id
  JOIN utility_account_meters uam ON um.id = uam.utility_meter_id
  JOIN monthly_consumption_details mcd ON mcd.utility_account_meter_id = uam.id
  JOIN energy_types et ON um.energy_type_id = et.id
  WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
  AND NOT et.water
  AND mcd.estimated = FALSE
  AND mcd.month_complete = TRUE
  GROUP BY p.id, mcd.effective_month;
`

// Months as a single integer (year * 12 + month) so month math is plain arithmetic.
const monthIndex = (date) => date.getFullYear() * 12 + date.getMonth()

// Index of the fiscal year start month at or before the given month.
const fiscalYearStartIndex = (idx) => {
  const fyStartMonth = FISCAL_YEAR_START_MONTH - 1 // zero-based
  return idx - ((idx % 12 - fyStartMonth + 12) % 12)
}

// % change in fiscal-year-to-date consumption vs the same months last year.
// (Spec is kbtu/sqft, but sqft cancels out of the % change.)
// Returns null unless every month in both windows has data.
const getFytdPercentChange = (kbtusByMonth, idx) => {
  let current = 0
  let prior = 0
  for (let i = fiscalYearStartIndex(idx); i <= idx; i++) {
    if (kbtusByMonth[i] == null || kbtusByMonth[i - 12] == null) return null
    current += kbtusByMonth[i]
    prior += kbtusByMonth[i - 12]
  }
  if (!prior) return null
  return ((current - prior) / prior) * 100
}

// % change in trailing-12-month EUI vs the EUI monthsBack months ago.
const getEuiPercentChange = (euisByMonth, idx, monthsBack) => {
  const current = euisByMonth[idx]
  const prior = euisByMonth[idx - monthsBack]
  if (current == null || prior == null || !prior) return null
  return ((current - prior) / prior) * 100
}

// Green: EUI improved by 1%+, Red: worsened by 1%+, Yellow: in between.
const getTrendIcon = (percentChange) => {
  if (percentChange == null) return ""
  if (percentChange <= -1) return "🟢"
  if (percentChange >= 1) return "🔴"
  return "🟡"
}

const round1 = (n) => Math.round(n * 10) / 10
const round2 = (n) => Math.round(n * 100) / 100

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`

const formatCorrelation = (r2) => {
  if (r2 == null) return "Low (n/a)"
  return r2 < CORRELATION_THRESHOLD ? `${round2(r2)} (Low)` : `${round2(r2)}`
}

// The last n monthly values (where present) ending at idx, oldest first.
// Feeds the in-row sparkline trend lines.
const getTrailingValues = (valuesByMonth, idx, n) => {
  const values = []
  for (let i = idx - n + 1; i <= idx; i++) {
    if (valuesByMonth[i] != null) values.push(valuesByMonth[i])
  }
  return values
}

// Table 1: one row per property per month.
// ENERGY STAR score, EUI, FYTD change, EUI trend icon, 12-month % change in EUI.
const getOsfTable1JS = async (propertyGroupIds) => {
  const metricRows = (await db.raw(getMetricsSql(propertyGroupIds)))[0]
  const kbtuRows = (await db.raw(getMonthlyKbtuSql(propertyGroupIds)))[0]
  const wnByProperty = await getMonthlyWeatherNormalizedEui(propertyGroupIds)

  // property_id -> { monthIndex -> kbtus }
  const kbtusByProperty = {}
  for (const row of kbtuRows) {
    if (!kbtusByProperty[row.property_id]) kbtusByProperty[row.property_id] = {}
    kbtusByProperty[row.property_id][monthIndex(row.effective_month)] = Number(row.kbtus)
  }

  // property_id -> { monthIndex -> EUI }
  const euisByProperty = {}
  for (const row of metricRows) {
    if (row.eui == null) continue
    if (!euisByProperty[row.property_id]) euisByProperty[row.property_id] = {}
    euisByProperty[row.property_id][monthIndex(row.effective_month)] = Number(row.eui)
  }

  return metricRows.map((row) => {
    const idx = monthIndex(row.effective_month)
    const fytdChange = getFytdPercentChange(kbtusByProperty[row.property_id] || {}, idx)
    const threeMonthChange = getEuiPercentChange(euisByProperty[row.property_id] || {}, idx, 3)
    const twelveMonthChange = getEuiPercentChange(euisByProperty[row.property_id] || {}, idx, 12)
    const wn = wnByProperty[row.property_id]
    const wnEui = getTrailingTwelveWnEui(wn, monthKey(row.effective_month))

    return {
      "Property": row.property,
      "Month": row.effective_month,
      "ENERGY STAR Score": row.energy_star_score == null ? "No Score" : row.energy_star_score,
      "EUI": row.eui == null ? "Insufficient Data" : round1(row.eui),
      "FYTD Change": fytdChange == null ? "Insufficient Data" : round1(fytdChange),
      "3 Month EUI % Change": threeMonthChange == null ? "Insufficient Data" : round1(threeMonthChange),
      "EUI Trend Icon": getTrendIcon(threeMonthChange),
      "12 Month EUI % Change": twelveMonthChange == null ? "Insufficient Data" : round1(twelveMonthChange),
      "WN EUI": wnEui == null ? "Insufficient Data" : round1(wnEui),
      "Weather Correlation (R2)": wnEui == null ? "" : formatCorrelation(wn.r2),
      "Site EUI by Date": buildSparklineFormula(getTrailingValues(euisByProperty[row.property_id] || {}, idx, 12))
    }
  })
}

// Property name, square footage, and city for Table 2.
const getOsfPropertiesSql = (propertyGroupIds) => `
  SELECT
    p.id AS property_id,
    p.name AS property,
    p.sq_ft,
    a.city
  FROM properties p
  JOIN properties_property_groups ppg ON ppg.property_id = p.id
  LEFT JOIN addresses a ON a.addressable_id = p.id AND a.addressable_type = 'Property'
  WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
  GROUP BY p.id
  ORDER BY p.name;
`

const keyToMonthIndex = (key) => {
  const [year, month] = key.split("-").map(Number)
  return year * 12 + (month - 1)
}

// monthIndex -> trailing-12 WN EUI, for one property's WN results.
const buildWnEuisByMonth = (wn) => {
  const wnEuisByMonth = {}
  for (const key of Object.keys(wn.months)) {
    const trailingTwelve = getTrailingTwelveWnEui(wn, key)
    if (trailingTwelve != null) wnEuisByMonth[keyToMonthIndex(key)] = trailingTwelve
  }
  return wnEuisByMonth
}

// Table 2: weather-normalized analog of Table 1, one row per property per month.
// WN EUI (trailing 12-month), trend icon on its 3-month % change, FYTD change
// in WN consumption, 12-month % change, square footage, city.
const getOsfTable2JS = async (propertyGroupIds) => {
  const properties = (await db.raw(getOsfPropertiesSql(propertyGroupIds)))[0]
  const wnByProperty = await getMonthlyWeatherNormalizedEui(propertyGroupIds)

  const rows = []
  for (const property of properties) {
    const wn = wnByProperty[property.property_id]
    if (!wn) continue
    const monthKeys = Object.keys(wn.months).sort()

    // monthIndex maps: monthly WN kbtus for FYTD, trailing-12 WN EUI for % changes
    const wnKbtusByMonth = {}
    for (const key of monthKeys) {
      wnKbtusByMonth[keyToMonthIndex(key)] = wn.months[key].wn_kbtus
    }
    const wnEuisByMonth = buildWnEuisByMonth(wn)

    for (const key of monthKeys) {
      const idx = keyToMonthIndex(key)
      const wnEui = wnEuisByMonth[idx]
      const threeMonthChange = getEuiPercentChange(wnEuisByMonth, idx, 3)
      const fytdChange = getFytdPercentChange(wnKbtusByMonth, idx)
      const twelveMonthChange = getEuiPercentChange(wnEuisByMonth, idx, 12)

      rows.push({
        "Property": property.property,
        "Month": new Date(Math.floor(idx / 12), idx % 12, 1),
        "WN EUI": wnEui == null ? "Insufficient Data" : round1(wnEui),
        "3 Month Change Icon": getTrendIcon(threeMonthChange),
        "FYTD Change": fytdChange == null ? "Insufficient Data" : round1(fytdChange),
        "12 Month % Change": twelveMonthChange == null ? "Insufficient Data" : round1(twelveMonthChange),
        "SF": property.sq_ft,
        "City": property.city,
        "Weather Correlation (R2)": formatCorrelation(wn.r2),
        "Weather-Adjusted Site EUI by Date": buildSparklineFormula(getTrailingValues(wnEuisByMonth, idx, 12))
      })
    }
  }
  return rows
}

// Potable and irrigation water only, per OSF.
const WATER_ENERGY_TYPE_IDS = [8, 11]

// Monthly water consumption (gallons) per property per month.
const getMonthlyGallonsSql = (propertyGroupIds) => `
  SELECT
    p.id AS property_id,
    p.name AS property,
    p.sq_ft,
    mcd.effective_month,
    SUM(mcd.gallons) AS gallons
  FROM properties p
  JOIN properties_property_groups ppg ON ppg.property_id = p.id
  JOIN utility_meters um ON um.property_id = p.id
  JOIN utility_account_meters uam ON um.id = uam.utility_meter_id
  JOIN monthly_consumption_details mcd ON mcd.utility_account_meter_id = uam.id
  WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
  AND um.energy_type_id IN (${WATER_ENERGY_TYPE_IDS.join(",")})
  AND mcd.estimated = FALSE
  AND mcd.month_complete = TRUE
  GROUP BY p.id, mcd.effective_month
  ORDER BY p.name, mcd.effective_month;
`

// Trailing 12-month WUI (gallons/sqft). Null unless all 12 months have data.
const getTrailingTwelveWui = (gallonsByMonth, idx, sqFt) => {
  if (!sqFt) return null
  let total = 0
  for (let i = idx - 11; i <= idx; i++) {
    if (gallonsByMonth[i] == null) return null
    total += gallonsByMonth[i]
  }
  return total / sqFt
}

// Table 3: water, one row per property per month.
// WUI (trailing 12-month gallons/sqft), 3-month and 12-month % changes,
// trend icon on the 3-month change.
const getOsfTable3JS = async (propertyGroupIds) => {
  const gallonRows = (await db.raw(getMonthlyGallonsSql(propertyGroupIds)))[0]

  // property_id -> { monthIndex -> gallons }
  const gallonsByProperty = {}
  for (const row of gallonRows) {
    if (!gallonsByProperty[row.property_id]) gallonsByProperty[row.property_id] = {}
    gallonsByProperty[row.property_id][monthIndex(row.effective_month)] = Number(row.gallons)
  }

  // property_id -> { monthIndex -> trailing-12 WUI }
  const wuisByProperty = {}
  for (const row of gallonRows) {
    const idx = monthIndex(row.effective_month)
    const wui = getTrailingTwelveWui(gallonsByProperty[row.property_id], idx, row.sq_ft)
    if (wui == null) continue
    if (!wuisByProperty[row.property_id]) wuisByProperty[row.property_id] = {}
    wuisByProperty[row.property_id][idx] = wui
  }

  return gallonRows.map((row) => {
    const idx = monthIndex(row.effective_month)
    const wuis = wuisByProperty[row.property_id] || {}
    const threeMonthChange = getEuiPercentChange(wuis, idx, 3)
    const twelveMonthChange = getEuiPercentChange(wuis, idx, 12)

    return {
      "Property": row.property,
      "Month": row.effective_month,
      "WUI": wuis[idx] == null ? "Insufficient Data" : round1(wuis[idx]),
      "3 Month % Change": threeMonthChange == null ? "Insufficient Data" : round1(threeMonthChange),
      "12 Month % Change": twelveMonthChange == null ? "Insufficient Data" : round1(twelveMonthChange),
      "WUI Trend Icon": getTrendIcon(threeMonthChange),
      "Site WUI by Date": buildSparklineFormula(getTrailingValues(wuis, idx, 12))
    }
  })
}

// All notes for the group's properties; grouped into months in JS so long
// descriptions don't hit GROUP_CONCAT length limits.
const getNotesSql = (propertyGroupIds) => `
  SELECT
    p.id AS property_id,
    p.name AS property,
    pn.event_date,
    pn.description
  FROM property_notes pn
  JOIN properties p ON p.id = pn.property_id
  JOIN properties_property_groups ppg ON ppg.property_id = p.id
  WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
  ORDER BY pn.event_date DESC, p.name;
`

// Table 4: notes, one row per property per month that has notes.
// Month, 12-month WN EUI % change, site name, note text (a month's notes
// concatenated in event_date order).
const getOsfTable4JS = async (propertyGroupIds) => {
  const noteRows = (await db.raw(getNotesSql(propertyGroupIds)))[0]
  const wnByProperty = await getMonthlyWeatherNormalizedEui(propertyGroupIds)

  // Rows arrive sorted by property/event_date - collapse runs sharing a month.
  const grouped = []
  for (const note of noteRows) {
    const idx = monthIndex(note.event_date)
    const last = grouped[grouped.length - 1]
    if (last && last.property_id === note.property_id && last.idx === idx) {
      last.descriptions.push(note.description)
    } else {
      grouped.push({ property_id: note.property_id, property: note.property, idx, descriptions: [note.description] })
    }
  }

  const wnEuisByProperty = {}
  return grouped.map((group) => {
    const wn = wnByProperty[group.property_id]
    if (wn && !wnEuisByProperty[group.property_id]) wnEuisByProperty[group.property_id] = buildWnEuisByMonth(wn)
    const twelveMonthChange = getEuiPercentChange(wnEuisByProperty[group.property_id] || {}, group.idx, 12)

    return {
      "Month": new Date(Math.floor(group.idx / 12), group.idx % 12, 1),
      "12 Month WN EUI % Change": twelveMonthChange == null ? "Insufficient Data" : round1(twelveMonthChange),
      "Site Name": group.property,
      "Note Text": group.descriptions.join("\n")
    }
  })
}

const getOsfTable5JS = async (propertyGroupIds) => `
SELECT
  p.name                                                                AS 'Facility Name',
  a.city                                                                AS 'City',
  MONTH(mcd.effective_month)                                            AS 'Month',
  YEAR(mcd.effective_month)                                             AS 'Year',
  /* ---------- Usage ---------- */
  ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id = 1  THEN mcd.distribution_kbtus END), 0) / 3.412, 3)
                                                                        AS 'kWh (Regular)',
  ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id = 24 THEN mcd.distribution_kbtus END), 0) / 3.412, 3)
                                                                        AS 'kWh (Solar)',
  ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id = 2  THEN mcd.distribution_kbtus END), 0) / 100, 3)
                                                                        AS 'Therms (Gas Usage)',
  /* ---------- Cost ---------- */
  ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id = 1  THEN mcd.total_cost END), 0), 2)
                                                                        AS 'Electricity Cost Total (Regular, $)',
  -- Credits: negative solar charges, reported as a positive number.
  -- Alternative if credits live in their own column:
  --   ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id = 24 THEN mcd.other_applied_cost END), 0), 2)
  ROUND(IFNULL(-SUM(CASE WHEN um.energy_type_id = 24 AND mcd.total_cost < 0 THEN mcd.total_cost END), 0), 2)
                                                                        AS 'Community Solar Credits ($)',
  --   ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id = 24 THEN mcd.usage_cost END), 0), 2)
  ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id = 24 AND mcd.total_cost > 0 THEN mcd.total_cost END), 0), 2)
                                                                        AS 'Community Solar Cost ($)',
  ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id = 2  THEN mcd.total_cost END), 0), 2)
                                                                        AS 'Gas Cost ($)',
  ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id IN (8, 9, 10) THEN mcd.gallons END), 0), 3)
                                                                        AS 'Water and Sewer (gal)',
  ROUND(IFNULL(SUM(CASE WHEN um.energy_type_id IN (8, 9, 10) THEN mcd.total_cost END), 0), 2)
                                                                        AS 'Water & Sewer Cost ($)',
  (SELECT ROUND(IFNULL(MAX(hdd.hdd), 0), 1)
     FROM monthly_degree_days hdd
    WHERE hdd.month              = mcd.effective_month
      AND hdd.weather_station_id = p.weather_station_id
      AND hdd.balance_point      = p.heating_balance_point)             AS 'HDD',
  (SELECT ROUND(IFNULL(MAX(cdd.cdd), 0), 1)
     FROM monthly_degree_days cdd
    WHERE cdd.month              = mcd.effective_month
      AND cdd.weather_station_id = p.weather_station_id
      AND cdd.balance_point      = p.cooling_balance_point)             AS 'CDD'

FROM properties p
JOIN utility_meters um ON p.id = um.property_id
JOIN utility_account_meters uam ON um.id = uam.utility_meter_id
JOIN monthly_consumption_details mcd ON mcd.utility_account_meter_id = uam.id
JOIN addresses a ON a.addressable_id = p.id AND a.addressable_type = 'Property'
JOIN properties_property_groups ppg ON ppg.property_id = p.id
WHERE ppg.property_group_id IN (11574)
AND um.energy_type_id IN (1, 2, 8, 9, 10, 24)
AND mcd.estimated = FALSE

GROUP BY p.id, mcd.effective_month
ORDER BY p.name, mcd.effective_month
`

module.exports = {
  getOsfTable1JS,
  getOsfTable2JS,
  getOsfTable3JS,
  getOsfTable4JS,
  getOsfTable5JS
}
