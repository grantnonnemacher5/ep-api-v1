const TextractBill = require("../textract-bills-model")
const OpenAI = require("../../openai/openai-model")
const GPTBill = require("../../openai/extracted_data/bill-model")
const db = require("../../data/db-config")


async function main() {
  const billsToParse = await db("textract_bills")
    .whereNotNull("utility_company_id")
    .andWhere({status: "METADATA_APPLIED"})
    .pluck("id")
  console.log(billsToParse)
  for (let i in billsToParse) {
    const textract_bill_id = billsToParse[i]
    const tBill = await TextractBill.findByWithNesting({id: textract_bill_id})
    console.log(tBill)
    const parsedLineItems = await OpenAI.parseBill(tBill)
    console.log(parsedLineItems)
    GPTBill.save(parsedLineItems, tBill)
  }

}
main()