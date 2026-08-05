const Authorizations = require("./authorizations")
const Bills = require("./bills")
const Meters = require("./meters")

require("dotenv").config()

const UapiAuthorization = require("../authorizations-model")
const UapiMeter = require("../meters-model")
const UapiBill = require("../bills-model")

async function refreshAll() {
    try {

        const { authorizations } = await Authorizations.all()
        for (let i = 0 ; i < authorizations.length ; i++ ) { 
            auth = authorizations[i]
            await UapiAuthorization.updateOrCreate(auth)
        }
        
        const { meters } = await Meters.all()
        meterUids = meters.map(m => m.uid)
        for (let i = 0 ; i < meters.length ; i++ ) { 
            meter = meters[i]
            await UapiMeter.updateOrCreate(meter)
        }
        
        const { bills } = await Bills.allForMeters(meterUids)
        console.log(bills[0])
        for (let i = 0 ; i < bills.length ; i++ ) { 
            bill = bills[i]
            await UapiBill.updateOrCreate(bill)
        }
        console.log("done.")

    } catch (e) {
        console.log(e)
    }
}

module.exports = {
    Authorizations,
    Bills,
    Meters,
    refreshAll
}