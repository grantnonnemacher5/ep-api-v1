require("dotenv").config()

const uapiClient = require("../../utilityapi/client/client");
const UapiAuthorization = require("../../utilityapi/authorizations-model")
const UapiMeter = require("../../utilityapi/meters-model")
const UapiBill = require("../../utilityapi/bills-model")

async function main() {
    try {

        const { authorizations } = await uapiClient.Authorizations.all()
        for (let i = 0 ; i < authorizations.length ; i++ ) { 
            auth = authorizations[i]
            await UapiAuthorization.updateOrCreate(auth)
        }
        
        const { meters } = await uapiClient.Meters.all()
        meterUids = meters.map(m => m.uid)
        for (let i = 0 ; i < meters.length ; i++ ) { 
            meter = meters[i]
            await UapiMeter.updateOrCreate(meter)
        }
        
        const { bills } = await uapiClient.Bills.allForMeters(meterUids)
        for (let i = 0 ; i < bills.length ; i++ ) { 
            bill = bills[i]
            await UapiBill.updateOrCreate(bill)
        }
        console.log("Fetched new bills at", new Date().toLocaleString())
        process.exit()
    } catch (e) {
        console.log(e)
    }
}

main()