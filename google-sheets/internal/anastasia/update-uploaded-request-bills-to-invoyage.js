const writeSqlToGoogleSheet = require("../../helpers/write-sql-to-google-sheet")


const uploadedRequestBillsSentToInvoyageSql = `
            SELECT
                * from textract_bills where s3_key LIKE '%uploaded_request_bills%';
            `

const sheetId = "1--34JPOtoBKNwShVPZC2l1eh7MGbcpqzdQVXQj_Wcnw"

async function main() {
  try {
    await writeSqlToGoogleSheet(uploadedRequestBillsSentToInvoyageSql, sheetId, "Invoyage Bills", 10)
    
  } catch (error) {
    console.log(error)
  }
  process.exit()
}


main()
        