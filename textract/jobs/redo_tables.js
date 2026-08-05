const TextractBill = require("../textract-bills-model")
const OpenAI = require("../../openai/openai-model")
const GPTBill = require("../../openai/extracted_data/bill-model")

const tbids = [1267, 1348, 1418, 1443, 1499, 1500, 1502, 1503, 1504, 1505, 1562]

async function main() {

  for (let tbid of tbids) {
    const textract_bill_id = tbid;
    const tBill = await TextractBill.findByWithNesting({id: textract_bill_id})
    const parsedLineItems = await OpenAI.parseBill(tBill)
    console.log(parsedLineItems)
    await GPTBill.save(parsedLineItems, tBill)
  }
}

main()