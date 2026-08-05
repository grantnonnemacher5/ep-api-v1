require("dotenv").config()

const db = require("../../data/db-config")
const { uploadUtilityApiPdf } = require("../../file_upload/s3-upload")
const uapiClient = require("../../utilityapi/client/client");

async function main() {
    const billsWithoutPdf = await db("uapi_bills").where({pdf_saved: false})
    const billUids = billsWithoutPdf.map(b => +b.uapi_bill_uid)
    const meter_uids = [ ...new Set(billsWithoutPdf.map(b => b.uapi_meter_uid)) ]

    const uapiResponse = await uapiClient.Bills.allForMeters(meter_uids)
    let {bills} = uapiResponse
    bills = bills.filter(b => billUids.includes(b.uid) && b.sources.find(s => s.type === 'pdf'))
    for (let i in bills) {
        const bill = bills[i]
        await uploadUtilityApiPdf(bill)
        await sleep(2000)
    }

    process.exit()   
}


function sleep(ms) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

main();