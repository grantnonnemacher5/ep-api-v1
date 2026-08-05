const { getTimestamps } = require("../helpers/timeHelpers")
const db = require("../data/db-config")

async function getByBillUid(billUid) {
    return db("uapi_line_items").where({uapi_bill_uid: billUid})
}
NONSTANDARD_USAGE_UNITS = ['kw', 'percent', '%']
async function buildFromBill(bill) {
    const lineItems = bill.line_items;
    if (lineItems && lineItems.length) {

        if (!lineItems.find(li => ![undefined, null].includes(li.volume) && li.unit && !NONSTANDARD_USAGE_UNITS.includes(li.unit.toLowerCase())) && ![undefined, null].includes(bill.base.bill_total_volume)) {
            lineItems.push(getTotalUsageLineItem(bill))
        }
        if (bill.demand && bill.demand.length ) { 
            for (let i in bill.demand) {
                const demandLineItem = bill.demand[i]
                lineItems.push({ uapi_bill_uid: bill.uid,
                    name: demandLineItem.name,
                    unit: "kw", 
                    cost: null, 
                    volume: demandLineItem.demand })
                const authorization = await db("uapi_authorizations").where({uapi_auth_uid: bill.authorization_uid}).first();
                const utility_company_id = authorization.utility_company_id
    
                const existingMappings = await db("uapi_line_item_mappings").where({utility_company_id: utility_company_id})
                const mappingNames = existingMappings.map(m => m.uapi_line_item_name)
                if (!mappingNames.includes(demandLineItem.name)) {
                    await db("uapi_line_item_mappings").insert({
                        ...getTimestamps(),
                        utility_company_id,
                        uapi_line_item_name: demandLineItem.name,
                        supply: false
                    })
                    mappingNames.push(demandLineItem.name)
                }
            }
        }

        lineItems.forEach(li => updateOrCreate(li, bill.uid))
        }

    return {success: true}
}

async function updateOrCreate(lineItem, billUid) {
    try {
        lineItem.uapi_bill_uid = billUid;
        const newLineItem = buildLineItemFromResponse(lineItem)
        newLineItem.uapi_bill_uid = billUid;
        const existingLineItem = await db("uapi_line_items").where({uapi_bill_uid: billUid, name: newLineItem.name}).first();
        if (existingLineItem) {
            delete newLineItem.created_at
            // await db("uapi_line_items").where({uapi_bill_uid: billUid, name: newLineItem.name}).update(newLineItem)
        } else {
            await db("uapi_line_items").insert(newLineItem)
        }
        return {success: true}
    } catch(e) {
        console.log(e)
    }
}

function getTotalUsageLineItem(bill) {
    const uapi_bill_uid = bill.uid;
    const name = "General Usage"
    const unit = bill.base.bill_total_unit
    const volume = bill.base.bill_total_volume;
    const start_date = bill.base.bill_start_date;
    const end_date = bill.base.bill_end_date;
    const cost = null;

    return {
        uapi_bill_uid,
        name,
        start_date,
        end_date,
        unit,
        cost,
        volume,
        ...getTimestamps()
    }
}

function buildLineItemFromResponse(lineItem) {
    const { uapi_bill_uid, name, unit, cost, volume } = lineItem;
    const start_date = lineItem.start;
    const end_date = lineItem.end;

    // if no line items

    return {
        uapi_bill_uid,
        name,
        start_date,
        end_date,
        unit,
        cost,
        volume,
        ...getTimestamps()
    }
}

module.exports = {
    getByBillUid,
    updateOrCreate,
    buildFromBill
}

