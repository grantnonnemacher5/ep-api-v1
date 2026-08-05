require("dotenv").config()

const fs = require("fs")
const { createMD5 } = require('hash-wasm');
const axios = require("axios")
const token = "eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6Im1pY2hhZWwuaGFybXNAZW5lcmd5cHJpbnQuY29tIiwiaWF0IjoxNzAyMzI2NjAzLCJ1c2VyX2lkIjo1NjkwLCJwZXJzb25faWQiOjk5OTk5OTk5OTk5LCJjb21wYW55X2lkIjoxMSwiZXhwIjoxNzI2MzI2NjAzfQ.gyxUV6otMmik3Vbuwk_GaQK8vXpSlODv-IbERO1B16w"
const baseUrl = "https://live.energyprint.com/v1"
const path = require('path');
const stream = require('stream');
const { promisify } = require('util');
const pipeline = promisify(stream.pipeline);
const GPTBill = require("./openai/extracted_data/bill-model")
const textractBill = require("./textract/textract-bills-model")
const TextractHelpers = require("./textract/textract-helpers");
const db = require("./data/db-config");


async function main() {
  const tbs = await db("textract_bills").where({utility_company_id: 64}).whereIn("status", ["PROCESSED_AUTO", "PROCESSED_MANUAL"])
  const regCharges = []
  for (let tb of tbs) {
    tb.gpt_bill = await db("gpt_bills").where({textract_bill_id: tb.id, archived: false}).first()
    tb.gpt_bill.charges = await db("gpt_charges").where({gpt_bill_id: tb.gpt_bill.id})
    const regulatoryGptCharge = tb.gpt_bill.charges.find(c => /regulatory/i.test(c.description))
  
    if (regulatoryGptCharge) {
      console.log("Found charge on tb:", tb.id)
      const utilityBill = await db("utility_bills").where({archived: false, textract_bill_id: tb.id}).first()
      utilityBill.charges = await db("utility_charges").where({archived: false, utility_bill_id: utilityBill.id})
      const regulatoryChargeToChange = utilityBill.charges.find(c => c.utility_charge_type_id == 2 && c.amount == regulatoryGptCharge.amount)
      if (regulatoryChargeToChange) {
        console.log("About to change Utility Bill #", utilityBill.id)
        console.log("Account #", utilityBill.utility_account_id)
        console.log("Charge to edit:", regulatoryChargeToChange)
        regCharges.push(regulatoryChargeToChange)
        await db("utility_charges").where({id: regulatoryChargeToChange.id}).update({utility_charge_type_id: 3})
      }

    }
    
  }
  console.log("Found this many regulatory charges:", regCharges.length)
}



main()
