const {Frame, Shape, Text, Image } = require("../../api/client")
const createChartImage = require("../../../charts/saveCostAvoidanceChart")
const { createHeaderWithText, buildFrame, applyLogo, getTextColor } = require("../../miro-helpers")

module.exports = async (params) => {
  const {board, project, property, brandColor, avoidance_report, wn, frames, logoUrl} = params;
  const {energy_type_name, wn_usage_cost_avoidance, usage_cost_avoidance, wn_usage_avoidance, usage_avoidance, wn_co2_avoidance, co2_avoidance, energy_unit, total_cost_avoidance, wn_cost_avoidance } = avoidance_report.cost_avoidance

  const titleText = `${energy_type_name || "All"} (${wn ? "Weather Normalized" : "Billed"})`

  const frame = await buildFrame({ board, frames, titleText})

  frames.push(frame)

  const titleRectangle = await createHeaderWithText({board, frame, brandColor, titleText})

  const chartFileLocation = await createChartImage(project.id, {
    chartFileName: `${project.id}-${energy_type_name || "All"}-${wn ? "wn" : "billed"}-cost-avoidance`,
    energy_type_id: avoidance_report.energy_type_id,
    wn,
  });

  await Image.createWithUpload(board.id, {
    resource: chartFileLocation,
    geometry: {
      width: 1860,
      height: 800
    },
    position: {
      x: frame.position.x,
      y: frame.position.y + 80
    }
  });


  // set data items
  // set logo
  await buildDataGrid({board, energy_unit, brandColor, frame, wn, wn_usage_cost_avoidance, usage_cost_avoidance, wn_usage_avoidance, usage_avoidance, wn_co2_avoidance, co2_avoidance, total_cost_avoidance, wn_cost_avoidance})
  await applyLogo({board, frame, logoUrl})
}


async function buildDataGrid({board, energy_unit, brandColor, frame, wn, wn_usage_cost_avoidance, usage_cost_avoidance, wn_usage_avoidance, usage_avoidance, wn_co2_avoidance, co2_avoidance, total_cost_avoidance, wn_cost_avoidance }) {
  
  const gridWidth = 320;
  const gridHeight = 36;
  const fontSize = 28;
  const headers = ["Cost", "Consumption", "Carbon"];
  const values = [
    `${(wn ? wn_cost_avoidance : total_cost_avoidance).toLocaleString('en-US', {style: 'currency', currency: 'USD'})}`,
    `${(wn ? wn_usage_avoidance : usage_avoidance).toFixed(2)} ${energy_unit}`,
    `${((wn ? wn_co2_avoidance : co2_avoidance) || 0).toFixed(2)} Lbs`
  ];

  for (let i = 0; i < headers.length; i++) {
    try {
      const valueTextColor = values[i].startsWith('-') ? '#ff0000' : (values[i] === '$0.00' || values[i] === '0.00 Lb' || values[i] === `0.00 ${energy_unit}` ? '#000000' : '#00ff00');
      // Calculate positions
      const xOffset = (i * gridWidth) - ((frame.geometry.width / 2) - (gridWidth / 2) - 500);
      const headerY = frame.position.y + ((frame.geometry.height / 2) - (gridHeight / 2) - gridHeight - 10); // Adjusted for padding
      const valueY = headerY + gridHeight;
  
      // Create header rectangles
      const headerRectangle = await Shape.create(board.id, {
        geometry: { width: gridWidth, height: gridHeight },
        position: { x: frame.position.x + xOffset, y: headerY },
        style: { fillColor: brandColor, borderOpacity: 1 },
      });
  
      // Create header text
      await Text.create(board.id, {
        data: { content: `<b>${headers[i]}</b>` },
        position: { x: headerRectangle.position.x, y: headerRectangle.position.y },
        geometry: { width: headerRectangle.geometry.width },
        style: { fontSize, textAlign: 'center', color: '#ffffff' },
      });
  
      // Create value rectangles
      const valueRectangle = await Shape.create(board.id, {
        geometry: { width: gridWidth, height: gridHeight },
        position: { x: headerRectangle.position.x, y: valueY },
        style: { fillColor: '#ffffff', borderOpacity: 1 },
      });
  
      // Create value text
      await Text.create(board.id, {
        data: { content: values[i] },
        position: { x: valueRectangle.position.x, y: valueRectangle.position.y },
        geometry: { width: valueRectangle.geometry.width },
        style: { fontSize, textAlign: 'center', color: getTextColor(values[i], energy_unit) },
      });
    } catch (error) {
      console.error('Failed to create shapes or text:', error);
    }
  }
}