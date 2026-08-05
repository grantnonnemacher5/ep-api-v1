require("dotenv").config()
const db = require("../../data/db-config")
const s3Helpers = require("../s3-helpers")
const Tables = require("../tables-model")
const Queries = require("../queries-model")
const {analyze, asyncAnalyze} = require("../textract-helpers")
const {writeFileSync} = require("fs")
const {convertS3KeyToGPTLineItems} = require("../textract-helpers")

const configs = {
    atmos: {
        utility_company_id: 44,
        directory: "atmos",
        accountParser: key => key.split("-")[1]
    }
}

async function main() {
  for (key in configs) {
    const config = configs[key]
    const acctNums = (await db("utility_accounts")
                            .where({utility_company_id: config.utility_company_id})
                            .whereIn("status", ["Active", "Onboarding"])
                            .distinct("acct_num")).map(r => r.acct_num)
    const allContents = await s3Helpers.getAllContents(`bill_cache/scrapes/${config.directory}/`) 
    console.log(allContents.length)
    const savedKeys = (await db("textract_bills").distinct("s3_key")).map(r => r.s3_key)
    const filesToImport = allContents.filter(file => {
      console.log(file.Key)
      const exists = savedKeys.includes(file.Key) 
      const isTrackedAccount = acctNums.includes(config.accountParser(file.Key)) 
      return !exists && isTrackedAccount
    })

    console.log(filesToImport.length)

    for (let i = 0; i < filesToImport.length; i++) {
      const file = filesToImport[i]
      console.log(file)
      await convertS3KeyToGPTLineItems(file.Key)
      console.log("Completed File", i+1)
    }
  }
  process.exit()
}





main()