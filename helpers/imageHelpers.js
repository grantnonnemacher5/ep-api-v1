const fs = require('fs');
const pdfPoppler = require('pdf-poppler');
const sharp = require('sharp');
const { PDFDocument } = require('pdf-lib');
const {newTempDirectory} = require("./directoryHelpers")

// async function convertPdfToImages(pdfPath, outputFolder) {
//     let opts = {
//         format: 'jpeg',
//         out_dir: outputFolder,
//         out_prefix: 'page',
//         page: null // all pages
//     };

//     await pdfPoppler.convert(pdfPath, opts);
// }

// async function processImage(inputBuffer) {
//     let image = sharp(inputBuffer);
//     image = image.rotate();
//     image = image.linear(1.2, 0);
//     return image.toBuffer();
// }

// async function convertImagesToPDF(images, outputPath) {
//   const pdfDoc = await PDFDocument.create();
//   for (const imageBuffer of images) {
//       const image = await pdfDoc.embedJpeg(imageBuffer);
//       const page = pdfDoc.addPage([image.width, image.height]);
//       page.drawImage(image, { x: 0, y: 0 });
//   }
//   const pdfBytes = await pdfDoc.save();
//   fs.writeFileSync(outputPath, pdfBytes);
// }

// async function processPdfForOCR(pdfPath, outputPdfPath) {
//   const tempOutputFolder = './temp_folder'
//   await convertPdfToImages(pdfPath, tempOutputFolder);

//   const processedImages = [];
//   const imageFiles = fs.readdirSync(tempOutputFolder);
//   for (const file of imageFiles) {
//       const imageBuffer = fs.readFileSync(`${tempOutputFolder}/${file}`);
//       const processedBuffer = await processImage(imageBuffer);
//       processedImages.push(processedBuffer);
//       fs.unlinkSync(`${tempOutputFolder}/${file}`); // Optionally delete temp images
//   }
  
//   await imagesToPDF(processedImages, outputPdfPath);
//   fs.rmdirSync(tempOutputFolder, { recursive: true }); // Clean up temp folder
// }

module.exports = {
  processPdfForOCR,
  convertImagesToPDF,
  convertPdfToImages,
  processImage
}