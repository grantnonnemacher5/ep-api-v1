const Property = require("../properties/properties-model");
const axios = require("axios");
const { __esModule } = require("helmet/dist/middlewares/expect-ct");
const DEMO_IDS = [3055, 3147, 3159, 3160, 3161, 3163, 3164, 3165, 3166]
const db = "../data/db-config";

const ANONYMIZED_DEFAULTS = {
    "portfolio_id": 9999,
    "property_name": "Demo Property 1",
    "sq_ft": 32844,
    "property_status": "Active",
    "heating_balance_point": 65,
    "cooling_balance_point": 65,
    "tax_id": "",
    "street1": "123 Business Way",
    "street2": "",
    "city": "Philadelphia",
    "state": "PA",
    "zip_code": "19107",
    "latitude": "40",
    "longitude": "-75",
    "country": "US",
    "Primary Construction Type": "BRICK_MORTAR",
    "Primary Use": "OFFICE",
    "year_built": 1997,
    "EnergyStar Score Month Captured": "2020-11-01T00:00:00.000Z",
    "EnergyStar Score": 72,
}


const ANONYMIZED_NAMES = ["1600 Nakatomi Beach", "1000 Gruber Ln", "5000 McClane Rd", "50 Jackson Ct", "999 Harms Way", "11 Main St", "55 Goodway Court", "23 Michael Jordan Blvd", "33 Byrd Ave", "1 Yeezy Street"]

async function deliverK2A() {
    // this should work off a portfolio id in future
    const delivery = []
    for (let i = 0 ; i < DEMO_IDS.length; i++) {
        const propertyInfo = await Property.search({property_id: DEMO_IDS[i]})
        const completeInfo = {property_id: DEMO_IDS[i], ...ANONYMIZED_DEFAULTS, snapshot_metrics: propertyInfo.snapshot_data}
        completeInfo.property_name = ANONYMIZED_NAMES[i]
        completeInfo.street1 = ANONYMIZED_NAMES[i]

        const energystar_dashboard_rating = await db("property_dashboard_energystar_ratings")
                                            .where({property_id: DEMO_IDS[i]})
                                            .first()

        if (energystar_dashboard_rating) {
            completeInfo["EnergyStar Score"] = energystar_dashboard_rating.rating
        } else {
            completeInfo["EnergyStar Score"] = null;
        }
        const meter_monthly_data =  await Property.searchMcd({property_id: DEMO_IDS[i]})
        meter_monthly_data.monthly_data = meter_monthly_data.monthly_data.map(item => { return {...item, gallons: Math.round(item.gallons)}  })
        completeInfo.meter_monthly_data = meter_monthly_data.monthly_data // meter_monthly_data.monthly_data
        completeInfo.property_aggregated_monthly_data = []
        completeInfo.property_energy_type_aggregated_monthly_data = []
        completeInfo.bills = []
        delivery.push(completeInfo)
    }
    
    return delivery

}

const K2A_DEV_ENDPOINT = {url: "https://bob-api.key2act.work/partner/energy-print", token: "e08b9c50-8a9c-4e85-9dad-b9e2180e8fc6"}
const K2A_UAT_ENDPOINT = { url: "https://bob-api.key2act.live/partner/energy-print", token: "45b2aee3-d16c-45a2-9740-d6dddeccec46"}
const K2A_PROD_ENDPOINT = {url: "https://bob-api.key2act.io/partner/energy-print", token: "9d324046-ec2b-4b41-836b-c9cafc926ebf"}

const endpoint = K2A_DEV_ENDPOINT;

function sendDelivery() {
    deliverK2A().then(r => {
        console.log(r[1].meter_monthly_data)
        const headers = {
            headers: {
                "Content-Type": "application/json",
                "ApiKey": endpoint.token
            }
        }
        console.log(endpoint)
        axios.post(endpoint.url, {inserts: r}, headers )
        .then(r => console.log(r))
        .catch(err => console.log(err))
        
    })
}




module.exports = {
    deliverK2A,
    sendDelivery
}