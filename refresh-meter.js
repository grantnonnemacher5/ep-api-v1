require("dotenv").config()

const uapiClient = require("./utilityapi/client/client");
const uapiBill = require("./utilityapi/bills-model")
const meterId = process.argv[2]

async function main() {
    try {

        const {bills} = await uapiClient.Bills.allForMeter(meterId)
        console.log(bills.length, "bill fetched")
        for (let i in bills) {
            console.log("test hi")
            let bill = bills[i]
            console.log(bill)
            await uapiBill.updateOrCreate(bill)
        }
        
        console.log("done")
    } catch (e) {
        console.log(e)
    }
}

main()