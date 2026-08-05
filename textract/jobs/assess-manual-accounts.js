const db = require("../../data/db-config");
const { autoProcess } = require("../textract-helpers");


async function main() {
  const tbs = await db("textract_bills as tb")
                      .join("utility_accounts as ua", "ua.id", "tb.utility_account_id")
                      .where({auto_process_in_invoyage: false})
                      .where({
                        "tb.status": "PROCESSED_MANUAL",
                        "ua.auto_process_in_invoyage": false
                      })
                      .where("tb.id", ">", 7000)
                      .whereNotNull("utility_account_id")
                      .whereNull("processing_notes") // uncomment when going to prod
                      .select("tb.*")

  const accountsMap = {}
  for (let tb of tbs) {
    accountsMap[tb.utility_account_id] = accountsMap[tb.utility_account_id] || []
    const errorResponse = await autoProcess({id: tb.id}, {dryRun: true, sync: true})
    if (errorResponse) {
      console.log(errorResponse.data)
      accountsMap[tb.utility_account_id].push({textract_bill_id: tb.id, errors: errorResponse.data.errors})
    }
  }
 
  console.log("textract_bill_id,errors")
  for (let key in accountsMap) {
    for (let obj of accountsMap[key]) {
      const {textract_bill_id, errors} = obj;
      const processingNotes = errors.join(",")
     
      await db("textract_bills").where({id: textract_bill_id}).update({processing_notes: processingNotes})
    }
    console.log(key,Object.values(accountsMap[key]).map(JSON.stringify).join(", "))
  }

  // New rails endpoint compares the autoprocess bill to the saved bill (using iprocessed force auto rules)
  // returns an errors array with details about the below checks
  // compare to the manually saved bill. Determine if it 
    // a: Is perfect
    // b: Would have triggered a validation error
    // c: Would have saved incorrect data (i.e., no error)
  process.exit()
}

main()