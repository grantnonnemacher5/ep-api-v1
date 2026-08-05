require('dotenv').config()

const db = require("../data/db-config")
const uj_db = require("../data/urjanet-config")
const { uploadUrjanetApiPdf } = require("../file_upload/s3-upload")

const timeout = +process.argv[2] || 30000;

console.log(timeout)

async function main() {
    
    const rows = await db("source_bill_files").where({source: "Urjanet"}).select("source_bill_id")
    const ids = rows.map(r => r.source_bill_id)
    const missing_source_bills = await uj_db("Account").where('PK', 'not in', ids)
    console.log(missing_source_bills.length)

    for (let i in missing_source_bills) { 
        await uploadUrjanetApiPdf(missing_source_bills[i], timeout)
    }
}

main()