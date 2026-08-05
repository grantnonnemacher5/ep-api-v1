const fs = require('fs');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
async function createPDF(content) {
  const pdfDoc = await PDFDocument.create();
  const timesRomanFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const page = pdfDoc.addPage([600, 400]);
  page.drawText(content, {
    x: 50,
    y: 350,
    size: 50,
    font: timesRomanFont,
    color: rgb(1, 0, 0),
  });
  const pdfBytes = await pdfDoc.save();
  return pdfBytes;
}

const ACCT_NUMS = ["1123492", "21389401", "855-2222", "481049", "7789239"]

async function main() {
  const numOfFiles = 10; // Adjust this number as needed

  for (let acct_num of ACCT_NUMS) {
    for (let i = 1; i <= numOfFiles; i++) {
      const content = `Acct #${acct_num}\n\n\n File ${i}`;
      const pdfBytes = await createPDF(content);
      fs.writeFileSync(`./dummy_pdfs/${acct_num}_File${i}.pdf`, pdfBytes);
    }

  }

  console.log("PDFs generated!");
}

main();
