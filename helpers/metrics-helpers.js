const db = require("../data/dw-config")

// Weather-normalized EUI, reverse-engineered from the Rails app
// (energyprint/app/models/metrics, esp. WeatherMetricsGenerator and
// Metrics::Regression).
//
// Method: normal-weather adjustment. For each weather-sensitive energy stream
// (heating energy type vs HDD, cooling energy type vs CDD, or the combined
// stream vs TDD when heating type == cooling type, e.g. electric-only
// properties), we regress monthly kbtus against degree days over the trailing
// 24 complete months - the same "current 24-month correlation" window Rails
// uses. The regression slope is the property's weather sensitivity
// (kbtus per degree day). Each month's actual consumption is then adjusted to
// what it would have been under normal weather:
//
//   WN kbtus(month) = actual kbtus(month) + slope * (normal DD - actual DD)
//   WN EUI(month)   = WN kbtus(month) / sq_ft
//
// "Normal" degree days = the average for that calendar month across all years
// available in monthly_degree_days for the property's weather station and
// balance point.

const CORRELATION_THRESHOLD = 0.65 // mirrors Metrics::Constants::CORRELATION_THRESHOLD
const REGRESSION_MONTHS = 24       // mirrors the Rails "current 24-month correlation" window
const MIN_REGRESSION_POINTS = 12

const getPropertiesSql = (propertyGroupIds) => `
  SELECT
    p.id AS property_id,
    p.sq_ft,
    p.weather_station_id,
    p.heating_balance_point,
    p.cooling_balance_point,
    p.heating_energy_type_id,
    p.cooling_energy_type_id
  FROM properties p
  JOIN properties_property_groups ppg ON ppg.property_id = p.id
  WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
  GROUP BY p.id;
`

// Monthly energy kbtus per property per energy type (water excluded).
const getMonthlyKbtusByEnergyTypeSql = (propertyGroupIds) => `
  SELECT
    p.id AS property_id,
    um.energy_type_id,
    mcd.effective_month,
    SUM(mcd.distribution_kbtus) AS kbtus,
    MIN(mcd.month_complete) AS month_complete
  FROM properties p
  JOIN properties_property_groups ppg ON ppg.property_id = p.id
  JOIN utility_meters um ON um.property_id = p.id
  JOIN utility_account_meters uam ON um.id = uam.utility_meter_id
  JOIN monthly_consumption_details mcd ON mcd.utility_account_meter_id = uam.id
  JOIN energy_types et ON um.energy_type_id = et.id
  WHERE ppg.property_group_id IN (${propertyGroupIds.join(",")})
  AND NOT et.water
  AND mcd.estimated = FALSE
  GROUP BY p.id, um.energy_type_id, mcd.effective_month;
`

const getDegreeDaysSql = (weatherStationIds, balancePoints) => `
  SELECT weather_station_id, balance_point, month, hdd, cdd
  FROM monthly_degree_days
  WHERE weather_station_id IN (${weatherStationIds.join(",")})
  AND balance_point IN (${balancePoints.join(",")});
`

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`

// Simple linear regression, equivalent to the Apache Commons SimpleRegression
// the Rails app uses (Metrics::Regression). Like Rails, r2 is only reported
// for non-negative correlations.
const linearRegression = (points) => {
  const n = points.length
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0, sumYY = 0
  for (const [x, y] of points) {
    sumX += x
    sumY += y
    sumXY += x * y
    sumXX += x * x
    sumYY += y * y
  }
  const denominator = n * sumXX - sumX * sumX
  if (!denominator) return null
  const slope = (n * sumXY - sumX * sumY) / denominator
  const rDenominator = Math.sqrt(denominator * (n * sumYY - sumY * sumY))
  const r = rDenominator ? (n * sumXY - sumX * sumY) / rDenominator : null
  return {
    slope,
    r2: r != null && r >= 0 ? r * r : null
  }
}

// The weather-sensitive energy streams for a property, mirroring
// Property#degree_days in Rails: combined (TDD) when heating and cooling
// energy types match (covers electric-only properties), otherwise separate
// heating (HDD) and cooling (CDD) streams.
const getWeatherStreams = (property) => {
  const heatId = property.heating_energy_type_id
  const coolId = property.cooling_energy_type_id
  if (heatId && heatId === coolId) return [{ energyTypeId: heatId, ddType: "tdd" }]

  const streams = []
  if (heatId) streams.push({ energyTypeId: heatId, ddType: "hdd" })
  if (coolId) streams.push({ energyTypeId: coolId, ddType: "cdd" })
  return streams
}

// Degree days for a stream in a given month. tdd uses the cooling balance
// point, matching Rails (Property#combined_balance_point).
const getStreamDegreeDays = (ddByStationBp, property, stream, key) => {
  const balancePoint = stream.ddType === "hdd" ? property.heating_balance_point : property.cooling_balance_point
  const station = ddByStationBp[`${property.weather_station_id}|${balancePoint}`]
  const dd = station && station[key]
  if (!dd) return null
  return stream.ddType === "tdd" ? dd.hdd + dd.cdd : dd[stream.ddType]
}

// Average degree days for a calendar month (1-12) across all years available
// for the station/balance point.
const buildNormalDegreeDays = (ddByStationBp) => {
  const normals = {}
  for (const stationBp in ddByStationBp) {
    const byCalendarMonth = {}
    for (const key in ddByStationBp[stationBp]) {
      const calendarMonth = Number(key.split("-")[1])
      if (!byCalendarMonth[calendarMonth]) byCalendarMonth[calendarMonth] = { hdd: 0, cdd: 0, count: 0 }
      byCalendarMonth[calendarMonth].hdd += ddByStationBp[stationBp][key].hdd
      byCalendarMonth[calendarMonth].cdd += ddByStationBp[stationBp][key].cdd
      byCalendarMonth[calendarMonth].count++
    }
    normals[stationBp] = {}
    for (const calendarMonth in byCalendarMonth) {
      const totals = byCalendarMonth[calendarMonth]
      normals[stationBp][calendarMonth] = { hdd: totals.hdd / totals.count, cdd: totals.cdd / totals.count }
    }
  }
  return normals
}

const getStreamNormalDegreeDays = (normals, property, stream, key) => {
  const balancePoint = stream.ddType === "hdd" ? property.heating_balance_point : property.cooling_balance_point
  const station = normals[`${property.weather_station_id}|${balancePoint}`]
  const dd = station && station[Number(key.split("-")[1])]
  if (!dd) return null
  return stream.ddType === "tdd" ? dd.hdd + dd.cdd : dd[stream.ddType]
}

// Returns { [property_id]: { r2, months: { "YYYY-MM": { wn_kbtus, wn_eui } } } }
//
// r2 is the weakest correlation across the property's weather streams over the
// trailing 24-month window (null = could not be established / negative).
// WN values are populated regardless of correlation strength - flag low r2
// (< CORRELATION_THRESHOLD, 0.65) in the consuming report.
// Months are only populated where complete, non-estimated consumption and
// degree day data exist.
const getMonthlyWeatherNormalizedEui = async (propertyGroupIds) => {
  const properties = (await db.raw(getPropertiesSql(propertyGroupIds)))[0]
  const kbtuRows = (await db.raw(getMonthlyKbtusByEnergyTypeSql(propertyGroupIds)))[0]

  const weatherStationIds = [...new Set(properties.map((p) => p.weather_station_id).filter(Boolean))]
  const balancePoints = [...new Set(properties.flatMap((p) => [p.heating_balance_point, p.cooling_balance_point]).filter((bp) => bp != null))]
  const ddRows = weatherStationIds.length && balancePoints.length
    ? (await db.raw(getDegreeDaysSql(weatherStationIds, balancePoints)))[0]
    : []

  // "stationId|balancePoint" -> { "YYYY-MM": { hdd, cdd } }
  const ddByStationBp = {}
  for (const row of ddRows) {
    const stationBp = `${row.weather_station_id}|${row.balance_point}`
    if (!ddByStationBp[stationBp]) ddByStationBp[stationBp] = {}
    ddByStationBp[stationBp][monthKey(row.month)] = { hdd: Number(row.hdd), cdd: Number(row.cdd) }
  }
  const normalDegreeDays = buildNormalDegreeDays(ddByStationBp)

  // property_id -> energy_type_id -> { "YYYY-MM": kbtus } (complete months only)
  // property_id -> { "YYYY-MM": total kbtus across energy types }
  const kbtusByPropertyType = {}
  const totalsByProperty = {}
  for (const row of kbtuRows) {
    if (!row.month_complete) continue
    const key = monthKey(row.effective_month)
    if (!kbtusByPropertyType[row.property_id]) kbtusByPropertyType[row.property_id] = {}
    if (!kbtusByPropertyType[row.property_id][row.energy_type_id]) kbtusByPropertyType[row.property_id][row.energy_type_id] = {}
    kbtusByPropertyType[row.property_id][row.energy_type_id][key] = Number(row.kbtus)
    if (!totalsByProperty[row.property_id]) totalsByProperty[row.property_id] = {}
    totalsByProperty[row.property_id][key] = (totalsByProperty[row.property_id][key] || 0) + Number(row.kbtus)
  }

  const results = {}
  for (const property of properties) {
    const result = { r2: null, months: {} }
    results[property.property_id] = result

    const totals = totalsByProperty[property.property_id]
    const streams = getWeatherStreams(property)
    if (!totals || !property.weather_station_id || !property.sq_ft || !streams.length) continue

    // Fit each weather stream's regression over its trailing 24 complete months.
    let allStreamsFit = true
    for (const stream of streams) {
      const streamKbtus = kbtusByPropertyType[property.property_id][stream.energyTypeId] || {}
      const points = Object.keys(streamKbtus)
        .sort()
        .map((key) => [getStreamDegreeDays(ddByStationBp, property, stream, key), streamKbtus[key]])
        .filter(([dd]) => dd != null)
        .slice(-REGRESSION_MONTHS)
      const regression = points.length >= MIN_REGRESSION_POINTS ? linearRegression(points) : null
      if (!regression) {
        allStreamsFit = false
        break
      }
      stream.slope = regression.slope
      if (result.r2 == null || (regression.r2 != null && regression.r2 < result.r2)) result.r2 = regression.r2
      if (regression.r2 == null) result.r2 = null // negative correlation taints the property, like Rails' nil r2
    }
    if (!allStreamsFit) continue

    // Adjust each complete month's actual consumption to normal weather.
    for (const key in totals) {
      let adjustment = 0
      let ddComplete = true
      for (const stream of streams) {
        const actualDd = getStreamDegreeDays(ddByStationBp, property, stream, key)
        const normalDd = getStreamNormalDegreeDays(normalDegreeDays, property, stream, key)
        if (actualDd == null || normalDd == null) {
          ddComplete = false
          break
        }
        adjustment += stream.slope * (normalDd - actualDd)
      }
      if (!ddComplete) continue

      const wnKbtus = totals[key] + adjustment
      result.months[key] = {
        wn_kbtus: wnKbtus,
        wn_eui: wnKbtus / property.sq_ft
      }
    }
  }

  return results
}

// Trailing 12-month weather-normalized EUI ending at the given "YYYY-MM" key:
// the sum of the 12 monthly WN EUI values. Null unless all 12 months have
// WN data, mirroring the eui_eci_count = 12 gate on regular EUI.
const getTrailingTwelveWnEui = (propertyWn, endKey) => {
  if (!propertyWn) return null
  const [year, month] = endKey.split("-").map(Number)
  let idx = year * 12 + (month - 1)
  let total = 0
  for (let i = 0; i < 12; i++, idx--) {
    const wnMonth = propertyWn.months[`${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`]
    if (!wnMonth) return null
    total += wnMonth.wn_eui
  }
  return total
}

module.exports = {
  getMonthlyWeatherNormalizedEui,
  getTrailingTwelveWnEui,
  CORRELATION_THRESHOLD
}
