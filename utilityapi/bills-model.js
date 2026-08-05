// db logic goes here
const { getTimestamps } = require("../helpers/timeHelpers")
const db = require("../data/db-config")
const UapiLineItem = require("./line-items-model")
const { uploadUtilityApiPdf } = require("../file_upload/s3-upload")
const LineItemMapping = require("./line-item-mappings-model")

function all() {
    return db("uapi_bills")
}

async function create(bill) {
    let overlappingCharge;
    const newBill = buildBillFromResponse(bill)
    // overlappingCharge = await findOverlappingCharge(newBill)
    // newBill.status = overlappingCharge ? "DISMISSED" : "UNPROCESSED" // set status appropriately
    newBill.status = "UNPROCESSED"
    return db("uapi_bills").insert(newBill)
}

async function findOverlappingCharge(newBill) {
    const uapiMeter = await db("uapi_meters").where({uapi_meter_uid: newBill.uapi_meter_uid}).first()
    if (uapiMeter.utility_account_meter_id) {
        overlappingCharge = await db("utility_charges")
            .where({utility_account_meter_id: uapiMeter.utility_account_meter_id})
            .andWhere('start_date', '>=', newBill.start_date)
            .andWhere('end_date', '<=', newBill.end_date)
            .first()
    }
}

async function updateOrCreate(bill) {
    try {
        await LineItemMapping.handleLineItemMappingsForBill(bill)
        const newBill = buildBillFromResponse(bill)
        await UapiLineItem.buildFromBill(bill)
        const existingBill = await db("uapi_bills").where({uapi_bill_uid: bill.uid}).first();
        const billPdf = bill.sources.find(s => s.type === 'pdf')
        if (existingBill) {
            delete newBill.created_at
            if (!existingBill.pdf_saved && billPdf) {
                if (!(process.env.NODE_ENV === "development")) {
                    setTimeout(_ => uploadUtilityApiPdf(bill), Math.round(Math.random() * 100000)) // upload 1 every 10 seconds to prevent rate limiting
                }
            }
            
            await db("uapi_bills").where({uapi_bill_uid: bill.uid}).update(newBill)
        } else {
            if (billPdf) {
                try {
                    if (!(process.env.NODE_ENV === "development")) {
                        setTimeout(_ => uploadUtilityApiPdf(bill), Math.round(Math.random() * 100000)) // upload 1 every 10 seconds to prevent rate limiting
                    }
                } catch(e) {
                    console.log(e)
                }
            }
            await create(bill)
        }
        return {success: true}
    } catch(e) {
        console.log(e)
    }
}

function buildBillFromResponse(bill) {
    const {bill_total_cost, bill_total_kwh, bill_total_unit, service_address, 
        bill_total_volume, billing_account, billing_address, billing_contact, 
        service_class, service_identifier, service_tariff} = bill.base

    const meter_numbers = bill.base.meter_numbers.join(",")

    var startDate = new Date(bill.base.bill_start_date);

    startDate.setDate(startDate.getDate() + 1)

    return {
        uapi_bill_uid: bill.uid,
        uapi_meter_uid: bill.meter_uid,
        uapi_auth_uid:  bill.authorization_uid,
        start_date: startDate,
        end_date: bill.base.bill_end_date,
        invoice_date: bill.base.bill_statement_date,
        utility: bill.utility,
        service_identifier,
        service_tariff,
        service_class,
        service_address,
        meter_numbers,
        billing_contact,
        billing_address,
        billing_account,
        bill_total_cost,
        bill_total_volume,
        bill_total_unit,
        bill_total_kwh,
        ...getTimestamps()
    } 
}

module.exports = {
    all,
    create,
    updateOrCreate
}

// db logic goes here
