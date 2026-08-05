const { ChartJSNodeCanvas } = require('chartjs-node-canvas');
const {getChartData} = require("../cost-avoidance-projects/cost-avoidance-projects-model")

// Define the width and height of the chart
const width = 1860; 
const height = 800; 

// Create an instance of ChartJSNodeCanvas
const chartJSNodeCanvas = new ChartJSNodeCanvas({ width, height });

// Function to generate the chart configuration
const generateChartConfig = async (project_id, params={}) => {
  const chartData = await getChartData(project_id, params)
  const {type, datasets, labels, options} = chartData
  return {
    type,
    data: {
      labels,
      datasets,
    },
    options,
  };
};

// Function to create the chart and save it as an image
const createChartImage = async (project_id, params={}) => {
  const config = await generateChartConfig(project_id, params);
  const image = await chartJSNodeCanvas.renderToBuffer(config);
  const fs = require('fs');
  const newFileName = `./temp/${params.chartFileName}.png`
  fs.writeFileSync(newFileName, image);
  console.log('Chart image created successfully.');
  return newFileName
};

module.exports = createChartImage;