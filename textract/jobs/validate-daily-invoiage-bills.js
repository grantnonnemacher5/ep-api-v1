require("dotenv").config();
const db = require("../../data/db-config");
const { validateWithAI } = require("../invoiage-validations-model");
const {processItemsInBatches} = require("../../helpers/async-helpers")

async function main() {
  try {

    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    const yesterdaysBids = await db("utility_bills")
    .where({archived: false})
    .whereNotNull("textract_bill_id")
    .where("created_at", ">", twentyFourHoursAgo)
    .pluck("id");
    
    console.log("About to validate", yesterdaysBids.length, "bills")
    
    await processItemsInBatches(yesterdaysBids, 10, validateWithAI)
  } catch(e) {
    console.log(e)
  }
  
  process.exit();
}

main();