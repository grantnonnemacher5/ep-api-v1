require("dotenv").config()
const db = require("../../data/db-config")
const {getTimestamps} = require("../../helpers/timeHelpers")

async function main() {
        const bills = await db("uapi_bills").where({pdf_saved: true})
        for (let i in bills) {
            bill = bills[i]
            await db("source_bill_files").insert({
                ...getTimestamps(),
                source: "UtilityAPI",
                source_bill_id: bill.uapi_bill_uid
            })
        }
        process.exit()
}

main()