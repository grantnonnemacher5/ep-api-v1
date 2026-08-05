const { PdfReader } = require("pdfreader");

// Configuration
const Y_TOLERANCE = 0.5; // Reduced for finer line separation (was 1.0)

/**
 * Parse a PDF buffer and return a formatted multiline string
 * @param {Buffer} buffer - PDF file buffer
 * @returns {Promise<string>} - Multiline string with preserved spacing and structure
 */
async function parsePdfBuffer(buffer) {
  return new Promise((resolve, reject) => {
    const lines = [];
    let currentLine = [];
    let prevY = null;
    const dxList = [];

    const pdfReader = new PdfReader(null, { buffer });

    pdfReader.parseBuffer(buffer, (err, item) => {
      if (err) {
        console.log("Parse error:", err);
        return reject(err);
      }
      if (!item) {
        if (currentLine.length > 0) processLine(currentLine);
        return resolve(generateOutput());
      }

      // Handle standard text items
      if (item.text) {
        const y = item.y;
        console.log(`Text: "${item.text}", x: ${item.x}, y: ${y}`);
        if (prevY === null || Math.abs(y - prevY) <= Y_TOLERANCE) {
          currentLine.push({ text: item.text, x: item.x, y: item.y });
        } else {
          if (currentLine.length > 0) processLine(currentLine);
          currentLine = [{ text: item.text, x: item.x, y: item.y }];
        }
        prevY = y;
      }
      // Handle raw buffer from file object
      // else if (item.file && item.file.buffer) {
      //   console.log("Found raw buffer, attempting to decode...");
      //   const rawBuffer = item.file.buffer;
      //   const bufferString = rawBuffer.toString("ascii");

      //   // Extract readable text (basic approach)
      //   const textLines = bufferString
      //     .split("\n")
      //     .map((line) => line.trim())
      //     .filter((line) => line && !line.startsWith("%") && !line.match(/^\d+ \d+ obj/)); // Skip comments and object headers

      //   textLines.forEach((line, index) => {
      //     // Fake x, y coordinates since we don’t have them
      //     const fakeY = index * 10; // Arbitrary vertical spacing
      //     const fakeX = 0; // No horizontal info
      //     currentLine = [{ text: line, x: fakeX, y: fakeY }];
      //     processLine(currentLine);
      //   });
      // }
      // Log other non-text items for debugging
      else {
        console.log("Non-text item:", item);
      }
    });

    function processLine(line) {
      line.sort((a, b) => a.x - b.x);
      for (let i = 1; i < line.length; i++) {
        const dx = line[i].x - line[i - 1].x;
        dxList.push(dx);
      }
      lines.push(line);
    }

    function generateOutput() {
      dxList.sort((a, b) => a - b);
      const medianDx = dxList.length > 0 ? dxList[Math.floor(dxList.length / 2)] : 1;
      const columnThreshold = medianDx * 2; // Wider gap for columns

      return lines
        .map((line) => {
          let lineText = "";
          for (let i = 0; i < line.length; i++) {
            if (i > 0) {
              const dx = line[i].x - line[i - 1].x;
              const spaces = dx <= medianDx ? " " : "     ";
              lineText += spaces;
            }
            lineText += line[i].text;
          }
          return lineText;
        })
        .join("\n");
    }
  });
}

module.exports = { parsePdfBuffer };