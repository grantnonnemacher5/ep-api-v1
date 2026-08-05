require("dotenv").config()
const db = require("../../data/db-config")
const s3Helpers = require("../s3-helpers")
const Tables = require("../tables-model")
const Queries = require("../queries-model")
const {analyze, asyncAnalyze} = require("../textract-helpers")
const {writeFileSync} = require("fs")
const {convertS3KeyToGPTLineItems} = require("../textract-helpers")

async function main() {
  const allContents = await s3Helpers.getAllContents("bill_cache/ardem/04292022/") 

  for (let i in allContents) {
    const file = allContents[i]
    console.log(file)
    await convertS3KeyToGPTLineItems(file.Key)
    console.log("Completed File", i+1)
   


  }
  process.exit()
}





main()