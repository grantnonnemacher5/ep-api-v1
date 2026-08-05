require("dotenv").config()
const db = require("../data/db-config")
const uj_db = require("../data/urjanet-config")
const { uploadUrjanetApiPdf } = require("../file_upload/s3-upload")


const initialize = async () => {
    try {
        const bills = await uj_db("Account")
        for (let i in bills) {
            // todo - reduce work in future runs
            await uploadUrjanetApiPdf(bills[i])
        }
    } catch(e) {
        console.log(e)
    }
    
}

const update = async () => {
    try {
        const newestUpload = await db("source_bill_files").where({source: "Urjanet"}).orderBy("source_bill_id", "desc").first()
        if (!newestUpload) return initialize()
        const ujBill = await uj_db("Account").where({PK: newestUpload.source_bill_id}).first()
        const newUjBills = await uj_db("Account").where("PK", ">", ujBill.PK).orderBy("PK", "asc").limit(50000)
        for (let i in newUjBills) { 
            console.log(newUjBills[i] ? newUjBills[i].PK : newUjBills[i])
            await uploadUrjanetApiPdf(newUjBills[i])
        }

    } catch(e) {
        console.log(e)
    }
}

const updateAll = async () => {
    try {
        const unsavedBills = await db("source_bill_files").where({source: "Urjanet"})
        // console.log(unsavedBills[0])
        const newUjBills = await uj_db("Account").whereNotIn("PK", unsavedBills.map(b => b.source_bill_id))
        console.log(newUjBills.length)
        for (let i in newUjBills) { 
            console.log(newUjBills[i] ? newUjBills[i].PK : newUjBills[i])
            await uploadUrjanetApiPdf(newUjBills[i], 180000)
        }

    } catch(e) {
        // console.log(e)
    }
}

const doJob = async () => {
    await updateAll()
    console.log("update complete")
    process.exit()
}
  
doJob();

module.exports = doJob;