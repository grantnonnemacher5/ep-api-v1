const TextractBill = require("../textract-bills-model")
const OpenAI = require("../../openai/openai-model")
const GPTBill = require("../../openai/extracted_data/bill-model")
const db = require("../../data/db-config")


const utility_account_ids = process.argv.slice(2)

// 27902 27899 27893

async function main() {
  if (!utility_account_ids.length) return
  console.log(utility_account_ids)
  const billsToParse = await db("textract_bills")
    .whereIn('utility_account_id', utility_account_ids)
    .whereIn('status', ["METADATA_APPLIED", "GPT_PARSED"])
    .pluck("id")
  console.log(billsToParse)
  for (let i in billsToParse) {
    const textract_bill_id = billsToParse[i]
    const tBill = await TextractBill.findByWithNesting({id: textract_bill_id})
    console.log(tBill)
    const parsedLineItems = await OpenAI.parseBill(tBill)
    console.log(parsedLineItems)
    await GPTBill.save(parsedLineItems, tBill)
  }
  process.exit()
}
main()