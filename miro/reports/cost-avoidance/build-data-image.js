const fs = require('fs');
const axios = require('axios');
const { createCanvas } = require('canvas');

const jsonData = [
  { name: 'Item 1', col1: 100, col2: -50, col3: 25, col4: -10, col5: 15, col6: -5, col7: 30 },
  { name: 'Item 2', col1: 200, col2: 75, col3: -20, col4: 40, col5: -15, col6: 10, col7: -50 },
  { name: 'Item 3', col1: 300, col2: 125, col3: 60, col4: -30, col5: 25, col6: -20, col7: 70 }
];

// Function to create an image from JSON data
const createImagesFromJSON = (data) => {
  const canvas = createCanvas(960, 800);
  const ctx = canvas.getContext('2d');

    // Set background color
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  
    // Set text style
    ctx.font = '20px Arial';
  
    // Column headers
    const headers = ['Month', 'Actual kWh', 'Baseyear Month', `Baseyear Adjustments ${unit}`, `Baseline ${unit}`, `Cons Avoidance ${unit}`, `Cost Avoidance`, `CO2 Avoidance (Lbs)`, `Target Usage`, "+/- Target"]
    const cellWidth = 118;
    const cellHeight = 40;
  
    headers.forEach((header, index) => {
      ctx.fillStyle = '#000000';
      ctx.fillText(header, 10 + index * cellWidth, 30);
  
      // Draw header cell borders
      ctx.strokeStyle = '#000000'; // Border color
      ctx.lineWidth = 1; // Border width
      ctx.strokeRect(10 + index * cellWidth, 10, cellWidth, cellHeight);
    });
  
    // Draw JSON data as a table with borders
    data.forEach((item, rowIndex) => {
      Object.values(item).forEach((value, colIndex) => {
        // Set color based on value for columns with numeric data
        if (colIndex > 0) {  // Skip the 'Name' column
          ctx.fillStyle = value >= 0 ? '#008000' : '#FF0000';  // Green for positive, red for negative
        } else {
          ctx.fillStyle = '#000000';  // Black for text
        }
  
        // Draw the text
        ctx.fillText(value.toString(), 10 + colIndex * cellWidth, 70 + rowIndex * cellHeight);
  
        // Draw cell borders
        ctx.strokeStyle = '#000000'; // Border color
        ctx.lineWidth = 1; // Border width
        ctx.strokeRect(10 + colIndex * cellWidth, 50 + rowIndex * cellHeight, cellWidth, cellHeight);
      });
    });

  // Save the canvas as an image
  const buffer = canvas.toBuffer('image/png');

  const fileName= './temp/json_data_table.png'
  fs.writeFileSync(fileName, buffer);

  return fileName
};

module.exports = createImagesFromJSON
