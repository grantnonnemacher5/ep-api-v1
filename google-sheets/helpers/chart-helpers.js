// Helpers for chart generation in delivery sheets.
//
// Two kinds of charts:
// 1. In-cell sparklines (buildSparklineFormula) - a bare green trend line at
//    the end of each data row, rendered by the native SPARKLINE() formula
//    with inlined values, so no helper columns or floating chart objects.
// 2. Embedded line charts (buildLineChartRequest) - styled timeseries charts
//    added via the Sheets batchUpdate addChart request.

const SPARKLINE_GREEN = "#137333"
const CHART_GREEN = { red: 0x13 / 255, green: 0x73 / 255, blue: 0x33 / 255 }
const FONT = "Arial"

// In-cell trend line: no axes, labels, or markers - just the line.
// Returns "" when there aren't enough points to draw a meaningful line.
const buildSparklineFormula = (values, options = {}) => {
  const numeric = values.filter((v) => typeof v === "number" && isFinite(v))
  if (numeric.length < 2) return ""
  const rounded = numeric.map((v) => Math.round(v * 100) / 100)
  const color = options.color || SPARKLINE_GREEN
  return `=SPARKLINE({${rounded.join(",")}},{"charttype","line";"color","${color}";"linewidth",1})`
}

// Find-or-create a sheet by title; resolves to its numeric sheetId.
const ensureSheet = async (api, spreadsheetId, title) => {
  const ss = await api.spreadsheets.get({
    spreadsheetId,
    fields: "sheets(properties(sheetId,title))"
  })
  const existing = ss.data.sheets.find((s) => s.properties.title === title)
  if (existing) return existing.properties.sheetId

  const response = await api.spreadsheets.batchUpdate({
    spreadsheetId,
    resource: { requests: [{ addSheet: { properties: { title } } }] }
  })
  return response.data.replies[0].addSheet.properties.sheetId
}

// Delete all embedded charts on a sheet so re-runs don't stack duplicates.
const clearChartsOnSheet = async (api, spreadsheetId, sheetId) => {
  const ss = await api.spreadsheets.get({
    spreadsheetId,
    fields: "sheets(properties(sheetId),charts(chartId))"
  })
  const sheet = ss.data.sheets.find((s) => s.properties.sheetId === sheetId)
  const chartIds = ((sheet && sheet.charts) || []).map((c) => c.chartId)
  if (!chartIds.length) return

  await api.spreadsheets.batchUpdate({
    spreadsheetId,
    resource: { requests: chartIds.map((objectId) => ({ deleteEmbeddedObject: { objectId } })) }
  })
}

// A clean single-series line chart over a two-column data block
// (labels in startColumn, values in startColumn + 1, header row first).
//
// Design notes for the professional deliverable:
// - bold title and axis labels, single brand-green series, no legend
// - year-only x labels (the data writer blanks non-January labels), which
//   keeps the bottom axis sparse instead of one tick per month
// - the Sheets API doesn't expose gridline/tick styling on native charts;
//   subtle gridlines beyond this need the chart editor or a different
//   rendering route (flagged for the design pass)
const buildLineChartRequest = ({
  sheetId,
  title,
  yAxisTitle,
  rowCount,
  startColumn,
  anchorRow,
  anchorColumn,
  widthPixels = 860,
  heightPixels = 320
}) => ({
  addChart: {
    chart: {
      spec: {
        title,
        titleTextFormat: { fontFamily: FONT, fontSize: 14, bold: true },
        fontName: FONT,
        basicChart: {
          chartType: "LINE",
          legendPosition: "NO_LEGEND",
          headerCount: 1,
          domains: [{
            domain: {
              sourceRange: {
                sources: [{
                  sheetId,
                  startRowIndex: 0,
                  endRowIndex: rowCount,
                  startColumnIndex: startColumn,
                  endColumnIndex: startColumn + 1
                }]
              }
            }
          }],
          series: [{
            series: {
              sourceRange: {
                sources: [{
                  sheetId,
                  startRowIndex: 0,
                  endRowIndex: rowCount,
                  startColumnIndex: startColumn + 1,
                  endColumnIndex: startColumn + 2
                }]
              }
            },
            targetAxis: "LEFT_AXIS",
            colorStyle: { rgbColor: CHART_GREEN },
            lineStyle: { width: 2, type: "SOLID" }
          }],
          axis: [
            {
              position: "BOTTOM_AXIS",
              format: { fontFamily: FONT, fontSize: 10, bold: true }
            },
            {
              position: "LEFT_AXIS",
              title: yAxisTitle,
              format: { fontFamily: FONT, fontSize: 10, bold: true }
            }
          ]
        }
      },
      position: {
        overlayPosition: {
          anchorCell: { sheetId, rowIndex: anchorRow, columnIndex: anchorColumn },
          widthPixels,
          heightPixels
        }
      }
    }
  }
})

module.exports = {
  buildSparklineFormula,
  ensureSheet,
  clearChartsOnSheet,
  buildLineChartRequest
}
