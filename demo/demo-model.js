
const db = require("../data/db-config")
const Property = require("../properties/properties-model")

const anonymizer = { 
    name: "Acme HQ",
    street1: "123 Acme Blvd",
    city: "Mason City",
    state: "Iowa",
    zip_code: "50401",
    company_name: "Acme"
}

function anonymizeMeter(m) { 
    m.property_name = anonymizer.name
    m.meter_num = `1-${m.id}` 
    m.premise_num= `12345-${m.id}`
    m.secondary_meter_num= ""
    m.service_name= null
    m.service_address= null
    m.utility_account = {
        ...m.utility_account,
        acct_num: `123-4567-${m.utility_account.id}`,
        master_acct_num: null,
        delivery_name: "Jane Doe",
        delivery_email: "jane.doe@acme.com"
    }
    return m
}

function anonymizePropertyMeters(p) {

    p.utility_meters.forEach(m => {
        m = anonymizeMeter(m)
    })
    return p
}

async function getDemoProperty() {
    try {

        const property = await Property.getResponseProperty(1426)
        // anonymize
        anonymizePropertyMeters(property)
        return {...property, ...anonymizer}
    } catch(e) {
        console.log(e)
    }
}

async function getPropertyList() {
    const property = await getDemoProperty()
    delete property.utility_meters
    return {properties: [property]}
}

async function getPropertySnapshots() {
    const prop = await Property.search({property_id: 1426})
    anonymizePropertyMeters(prop)
    return {...prop, ...anonymizer}
}

async function getPropertyMonthlyData() {
    const prop = await Property.searchMcdByProperty({property_id: 1426})
    anonymizePropertyMeters(prop)
    return {...prop, ...anonymizer}
}

async function getPropertyBills() {
    const prop = await Property.getPropertyBills(1426)
    anonymizePropertyMeters(prop)

    prop.bills.forEach(bill => bill.source = null)
    return {...prop, ...anonymizer}
}


module.exports = {
    getPropertyList,
    getPropertySnapshots,
    getPropertyMonthlyData,
    getPropertyBills,
    getDemoProperty
}

