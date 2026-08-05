const db = require("../data/db-config")
const {truncateGeorgiaPowerRawText} = require("../helpers/ocr-helpers")
const s3Helpers = require("./s3-helpers")

async function getArrayParsedData(textract_bill_id) {
  console.log("getArrayParsedData START")
  const rawData = await s3Helpers.getTextractRawData(textract_bill_id)
  return parseOcrResponseIntoArrays(rawData)
}

function parseOcrResponseIntoArrays(ocrData) {

  if (!ocrData) return "[RAW BILL DATA NOT FOUND]"
  const blocksById = {};
  const pageToLines = {};
  const lineToWords = {};
  const pages = [];

  console.log(["parseOcrResponseIntoArrays START"]);

  // Build a map of blocks by their Id
  ocrData.Blocks.forEach(block => {
    blocksById[block.Id] = block;
  });

  // Build parent-to-child relationships
  ocrData.Blocks.forEach(block => {
    if (block.BlockType === 'PAGE') {
      pageToLines[block.Id] = [];
      if (block.Relationships) {
        block.Relationships.forEach(relationship => {
          if (relationship.Type === 'CHILD') {
            pageToLines[block.Id].push(...relationship.Ids);
          }
        });
      }
    } else if (block.BlockType === 'LINE') {
      lineToWords[block.Id] = [];
      if (block.Relationships) {
        block.Relationships.forEach(relationship => {
          if (relationship.Type === 'CHILD') {
            lineToWords[block.Id].push(...relationship.Ids);
          }
        });
      }
    }
  });

  // Build pages with lines and words
  Object.keys(pageToLines).forEach(pageId => {
    const lines = [];
    const lineIds = pageToLines[pageId];

    lineIds.forEach(lineId => {
      const lineBlock = blocksById[lineId];
      if (lineBlock.BlockType === 'LINE') {
        const words = [];
        const wordIds = lineToWords[lineId] || [];

        wordIds.forEach(wordId => {
          const wordBlock = blocksById[wordId];
          if (wordBlock.BlockType === 'WORD') {
            words.push(wordBlock.Text);
          }
        });

        lines.push(words);
      }
    });

    pages.push(lines);
  });

  console.log("Parsed data into tables:", pages);

  return truncateGeorgiaPowerRawText(pages);
}

module.exports = {
  parseOcrResponseIntoArrays,
  getArrayParsedData
}