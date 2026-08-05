require("dotenv").config()

const uapiClient = require("./utilityapi/client/client");

const meterId = process.argv[2]

async function main() {
    try {

        const {bills} = await uapiClient.Bills.allForMeter(meterId)
        for (let i in bills) {
            let bill = bills[i]
            console.log(bill)
        }
    } catch (e) {
        console.log(e)
    }
}

main()
