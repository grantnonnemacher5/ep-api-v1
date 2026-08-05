const db = require("../../data/db-config")
const LineItemMappings = require("../line-item-mappings-model")

async function main(company_id) {
  if (!company_id) {
    console.log("You must provide a company id as a cli arg")
    return
  }
  const textractBills = await db("textract_bills").where({company_id})
  const gptBills = await db("gpt_bills").where({archived: false}).whereIn("textract_bill_id", textractBills.map(tb => tb.id))

  const gptBillsIndexedByTextractBillId = gptBills.reduce((indexedBills, gptb) => {
    indexedBills[gptb.textract_bill_id] = gptb
    return indexedBills;
  }, {})

  console.log(gptBillsIndexedByTextractBillId)
  

  for (let textractBill of textractBills) {
    textractBill.gpt_bill = gptBillsIndexedByTextractBillId[textractBill.id]
    if (!textractBill.gpt_bill) break
    const gpt_bill_id = textractBill.gpt_bill.id;
    const usages = await db("gpt_usages").where({ gpt_bill_id })
    const charges = await db("gpt_charges").where({ gpt_bill_id })

    for (let usage of usages) {
      await LineItemMappings.create("usage", usage, textractBill || {});
    }
    for (let charge of charges) {
      await LineItemMappings.create("charge", charge, textractBill || {});
    }
  }
}



main(process.argv[2]);