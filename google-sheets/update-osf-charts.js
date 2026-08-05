require("dotenv").config()

const Spreadsheet = require("./spreadsheet-model")
const { getSheetsApiAsync } = require("./sheetsApiPromise")
const { numToSSColumn } = require("../helpers/sheets-helper")
const { ensureSheet, clearChartsOnSheet, buildLineChartRequest } = require("./helpers/chart-helpers")
const { getOsfTable1JS, getOsfTable2JS, getOsfTable3JS } = require("../companies/osf-helpers")

// Long-term average timeseries charts for the OSF delivery, one per metric,
// on a "Charts" sheet. Each chart reads from a 2-column data block (year
// label + monthly average) written to the same sheet. Run after the
// deliveries have been updated:
//   node google-sheets/update-osf-charts.js

const SPREADSHEET_ID = "1tTY_XruEvUKR1fYWShZcd3p8GJb1wQo4oBTuXF8R_6E" // TODO: real OSF report sheet id
const PROPERTY_GROUP_IDS = [11574]
const CHARTS_SHEET_NAME = "Charts"

const CHART_CONFIGS = [
  {
    getRows: () => getOsfTable1JS(PROPERTY_GROUP_IDS),
    valueKey: "EUI",
    title: "Average Site EUI by Year",
    yAxisTitle: "Average EUI (kbtu/sqft)"
  },
  {
    getRows: () => getOsfTable2JS(PROPERTY_GROUP_IDS),
    valueKey: "WN EUI",
    title: "Average Weather-Adjusted Site EUI by Year",
    yAxisTitle: "Average WN EUI (kbtu/sqft)"
  },
  {
    getRows: () => getOsfTable3JS(PROPERTY_GROUP_IDS),
    valueKey: "WUI",
    title: "Average Site WUI by Year",
    yAxisTitle: "Average WUI (gal/sqft)"
  }
]

// Average a table's numeric column by month across all properties.
// Non-numeric cells ("Insufficient Data") are excluded from the average.
// Labels are blank except Januarys (and the first point), so the chart's
// x axis shows one tick label per year.
const averageByMonth = (rows, valueKey) => {
  const byMonth = {}
  for (const row of rows) {
    if (typeof row[valueKey] !== "number") continue
    const key = `${row.Month.getFullYear()}-${String(row.Month.getMonth() + 1).padStart(2, "0")}`
    if (!byMonth[key]) byMonth[key] = { total: 0, count: 0, year: row.Month.getFullYear(), calendarMonth: row.Month.getMonth() }
    byMonth[key].total += row[valueKey]
    byMonth[key].count++
  }

  return Object.keys(byMonth).sort().map((key, i) => {
    const month = byMonth[key]
    return {
      label: month.calendarMonth === 0 || i === 0 ? String(month.year) : "",
      value: Math.round((month.total / month.count) * 10) / 10
    }
  })
}

async function main() {
  const api = await getSheetsApiAsync()
  const chartsSheetId = await ensureSheet(api, SPREADSHEET_ID, CHARTS_SHEET_NAME)
  await clearChartsOnSheet(api, SPREADSHEET_ID, chartsSheetId)

  const requests = []
  for (let i = 0; i < CHART_CONFIGS.length; i++) {
    const config = CHART_CONFIGS[i]
    const series = averageByMonth(await config.getRows(), config.valueKey)
    if (!series.length) {
      console.log(`No data for "${config.title}". Skipping.`)
      continue
    }

    // Data block: 2 columns per chart with a spacer column between blocks.
    const startColumn = i * 3
    const values = [["", config.yAxisTitle], ...series.map((point) => [point.label, point.value])]
    const range = `${CHARTS_SHEET_NAME}!${numToSSColumn(startColumn + 1)}1:${numToSSColumn(startColumn + 2)}${values.length}`
    await Spreadsheet.promises.updateValues(api, SPREADSHEET_ID, { range, rows: values, valueInputOption: "RAW" })

    requests.push(buildLineChartRequest({
      sheetId: chartsSheetId,
      title: config.title,
      yAxisTitle: config.yAxisTitle,
      rowCount: values.length,
      startColumn,
      anchorRow: i * 17, // stack charts vertically, ~320px each
      anchorColumn: 10   // column K, clear of the data blocks
    }))
  }

  if (requests.length) {
    await api.spreadsheets.batchUpdate({ spreadsheetId: SPREADSHEET_ID, resource: { requests } })
  }
  console.log(`${requests.length} chart(s) updated on "${CHARTS_SHEET_NAME}".`)
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("Error updating OSF charts:", error)
      process.exit(1)
    })
}

module.exports = { main, averageByMonth }
