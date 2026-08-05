const {Frame, Shape, Text, Image } = require("../../api/client")
const {slideHeaderHeight} = require("../../constants")
const  {buildFrame, createHeaderWithText, applyLogo, getTextColor} = require("../../miro-helpers")
const {sleep} = require("../../../helpers/appHelpers")
const {lightenColor} = require("../../../helpers/colorHelpers")
 
module.exports = async (params) => {
  const {board, project, property, brandColor, avoidance_report, wn, frames, logoUrl} = params;
  const {energy_type_name, savings_range_months, energy_unit } = avoidance_report.cost_avoidance

  const titleText = `${energy_type_name || "All"} Data (${wn ? "Weather Normalized" : "Billed"})`



  await buildDataGrids({board, energy_unit, brandColor, frames, titleText, logoUrl, avoidance_report, wn})

}

function formatDate(dateString) {
  const date = new Date(dateString);
  return `${date.getMonth() + 1}/${date.getYear().toString().slice(-2)}`;
}


function reformatSavingsRange(savingsRangeMonths, energy_unit, wn) {
  return savingsRangeMonths.map(month => ({
    'Month': formatDate(month.month),
    'Baseyear Month': formatDate(month.baseline_month),
    [`Baseyear Adjustments ${energy_unit}`]: month.baseline_adjustment,
    [`Baseline ${energy_unit}`]: (wn ? month.wn_baseline_usage.toFixed(2) : month.adjusted_baseline_usage.toFixed(2)),
    [`Actual ${energy_unit}`]: month.actual_usage.toFixed(2),
    [`Cons Avoidance ${energy_unit}`]: (wn ? month.wn_usage_avoidance.toFixed(2) : month.usage_avoidance.toFixed(2)),
    'Cost Avoidance': (wn ? month.wn_total_cost_avoidance : month.total_cost_avoidance).toLocaleString('en-US', {style: 'currency', currency: 'USD'}),
    'CO2 Avoidance (Lbs)': (wn ? month.wn_co2_avoidance.toFixed(2) : month.co2_avoidance.toFixed(2)),
    'Target Usage': (wn ? month.wn_target_usage.toFixed(2) : month.target_usage.toFixed(2)),
    '+/- Target': (wn ? month.wn_target_delta.toFixed(2) : month.target_delta.toFixed(2))
  }))
}

async function buildDataGrids({board, energy_unit, brandColor, frames, wn, avoidance_report, titleText, logoUrl}) {
  
  let savingsRangeMonths =[ ...avoidance_report.cost_avoidance.savings_range_months ];
  console.log(`Building data grid for ${wn ? "Weather Normalized" : "Billed"}, ${energy_unit}`)
  const gridWidth = 192; // Adjusted for 10 columns in 1920px width
  const gridHeight = 30;
  const gridHeaderHeight = gridHeight * 3.5
  const fontSize = 24; // Adjusted for better fit in smaller cells
  const headers = ['Month', 'Baseyear Month', `Baseyear Adjustments ${energy_unit}`, `Baseline ${energy_unit}`, `Actual ${energy_unit}`, `Cons Avoidance ${energy_unit}`, `Cost Avoidance`, `CO2 Avoidance (Lbs)`, `Target Usage`, "+/- Target"];

  savingsRangeMonths = reformatSavingsRange(savingsRangeMonths, energy_unit, wn)

  let yOffset = 0;
  let framesCreated = 0;

  for (let monthIndex = 0; monthIndex < savingsRangeMonths.length; monthIndex += 24) {
    framesCreated++;
    const frame = await buildFrame({ board, frames, titleText: `${titleText} ${framesCreated}` });
    frames.push(frame)
    const titleRectangle = await createHeaderWithText({board, frame, brandColor, titleText: `${titleText} ${framesCreated}`})
    const headerY = frame.position.y - (frame.geometry.height / 2) + (titleRectangle.geometry.height) + (gridHeaderHeight / 2); // Start headers 20px from top of frame

    // Create headers
    for (let colIndex = 0; colIndex < headers.length ; colIndex++) {
      try {
        const header = headers[colIndex]
        const headerRectangle = await Shape.create(board.id, {
          geometry: { width: gridWidth, height: gridHeaderHeight },
          position: { x: frame.position.x - (frame.geometry.width / 2) + (gridWidth / 2) + (colIndex * gridWidth), y: headerY },
          style: { fillColor: lightenColor(brandColor, 10), borderOpacity: 1 },
        });

        await Text.create(board.id, {
          data: { content: `<b>${header}</b>` },
          position: { x: headerRectangle.position.x, y: headerRectangle.position.y },
          geometry: { width: headerRectangle.geometry.width - 6 },
          style: { fontSize, textAlign: 'center', color: '#ffffff' },
        });
      } catch (e) {
        console.error(`Failed to create header for column ${header}:`, e.message);
      }
    };

    // Create rows for each month in the current batch
    months = savingsRangeMonths.slice(monthIndex, monthIndex + 24)
    for (let rowIndex = 0; rowIndex < months.length; rowIndex += 20) { // Process in batches of 20
      const monthBatch = months.slice(rowIndex, rowIndex + 20);
      const promises = [];
      const coloredIndexes = [5,6,7,9]
    
      for (let batchIndex = 0; batchIndex < monthBatch.length; batchIndex++) {
        const monthData = monthBatch[batchIndex];
        const rowY = headerY + (gridHeaderHeight / 2) + (gridHeight / 2) + (gridHeight * (rowIndex + batchIndex)); // Position rows below headers
    
        for (let colIndex = 0; colIndex < headers.length; colIndex++) {
          const header = headers[colIndex];
          const cellValue = monthData[header]; // Assuming monthData is an object with keys matching headers
          const valueTextColor = coloredIndexes.includes(colIndex) ? getTextColor(cellValue, energy_unit, colIndex == 9) : "#000000";
    
          const valueRectanglePromise = Shape.create(board.id, {
            geometry: { width: gridWidth, height: gridHeight },
            position: { x: frame.position.x - (frame.geometry.width / 2) + (gridWidth / 2) + (colIndex * gridWidth), y: rowY },
            style: { fillColor: '#ffffff', borderOpacity: 1 },
          }).then(valueRectangle => {
            return Text.create(board.id, {
              data: { content: cellValue },
              position: { x: valueRectangle.position.x, y: valueRectangle.position.y },
              geometry: { width: valueRectangle.geometry.width - 6 },
              style: { fontSize, textAlign: 'center', color: valueTextColor },
            });
          });
    
          promises.push(valueRectanglePromise);
        }
      }
      try {
        // await Promise.all(promises.flat()); // Flatten the array of promises and wait for all
        await Promise.all(promises);
      } catch (e) {
        console.error('Failed to create some rows in batch:', e.message);
      }
    }
    await applyLogo({board, frame, logoUrl})
    await sleep(30000)
  }
}





