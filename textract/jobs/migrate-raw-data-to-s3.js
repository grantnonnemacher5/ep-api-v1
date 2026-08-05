require("dotenv").config(); // if you use a .env
const db = require("../../data/db-config")
const {uploadTextractRawData} = require("../../file_upload/s3-upload")
const s3Helpers = require("../s3-helpers")

// If that table huge, we gon batch it so we ain’t load the entire table at once
const BATCH_SIZE = 10;

async function migrateTextractRawData() {
  let rows = [1]
  let offset = 0;
  // Grab a chunk of rows
  while (rows.length) {
    const rows = await db("textract_raw_data")
      .where("textract_bill_id", ">", "34194")
      .limit(BATCH_SIZE)
      .offset(offset)
  
    // Upload each row's JSON to S3
    console.log("Processing ", rows.length, " rows...")
    for (const row of rows) {
      console.log("------- Processing ", row.textract_bill_id, " ----------------")
      const existingS3Data = await s3Helpers.getTextractRawData(row.textract_bill_id)
      if (!existingS3Data) {
        try {
          console.log("Uploading...", row.textract_bill_id)
          await uploadTextractRawData({id: row.textract_bill_id}, JSON.parse(row.json))
  
        } catch(e) {
          console.log("Error saving json to s3...", e)
        }
      } else {
        console.log(row.textract_bill_id, " already exists in S3.")
      }
    }
    offset += BATCH_SIZE
  }
}

// Execute the migration
migrateTextractRawData()
  .then(() => {
    console.log("Migration complete!");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  });