require("dotenv").config()

const dw = require("../../data/dw-config")
const db = require("../../data/db-config")

function getAdjacentDates(date) {
    const dayInMs = 86400000
    const dateInMs = new Date(date).getTime()
    return [new Date(dateInMs), new Date(dateInMs + dayInMs)]
}

const CHARGE_BUCKETS = ["usage_cost", "tax_cost", "other_applied_cost", "other_unapplied_cost", "interim_rate_cost", "service_cost", "demand_cost"]
const USAGE_BUCKETS = ["usage_amount", "demand_amount"]
const EP_BUCKETS = [...CHARGE_BUCKETS, ...USAGE_BUCKETS]
const DATE_FIELDS = ["start_date", "end_date"]

async function main() {
    let score = 0;
    let total = 1;
    try {
        const uapiAutoBills = await db("utility_bills as ub")
            .whereNotNull("uapi_bill_uid").andWhere({"created_by_user_id": 0, "ub.archived": false})
        total = uapiAutoBills.length;
        for (let i in uapiAutoBills) {
            
            const billToSum = uapiAutoBills[i];
            billToSum.utility_charges = await db("utility_charges").where({utility_bill_id: billToSum.id})
            billToSum.utility_usages = await db("utility_usages").where({utility_bill_id: billToSum.id})
            const bill = {};
            CHARGE_BUCKETS.forEach((bucket,i) => {
                bill[bucket] = billToSum.utility_charges.filter(c => c.utility_charge_type_id == i + 1).reduce((a,v) => a + v.amount, 0)
            })
            USAGE_BUCKETS.forEach((bucket,i) => {
                bill[bucket] = +billToSum.utility_usages.filter(c => c.utility_usage_type_id == i + 1).reduce((a,v) => a + v.amount, 0)
            })
        
            bill.start_date = billToSum.utility_charges[0].start_date
            bill.end_date = billToSum.utility_charges[0].end_date
            bill.utility_account_meter_id = billToSum.utility_charges[0].utility_account_meter_id
            console.log('------------------')
            console.log(billToSum.uapi_bill_uid)
            const {utility_account_meter_id, start_date, end_date} = bill;
            const rbdRow = await dw("raw_bill_daily")
            .where({utility_account_meter_id, start_date, end_date})
            .first();
            if (rbdRow) {
                if (DATE_FIELDS.every(b => bill[b])) {

                    if (EP_BUCKETS.every(bucket => {
                        return ((Math.round(bill[bucket] || 0) * 100 / 100) - (Math.round(rbdRow[bucket] || 0) * 100 / 100)) === 0
                    })) {
                        if (DATE_FIELDS.every(f => bill[f].toISOString() == rbdRow[f].toISOString() )) {
                            console.log("Perfect match")
                        score += 1
                    } else {
                        DATE_FIELDS.forEach(f => {
                            if (bill[f].toISOString() == rbdRow[f].toISOString()) return
                            console.log(f, "From Uapi:", bill[f], "In RBD:", rbdRow[f])
                        })
                    }
                } else {
                    EP_BUCKETS.forEach(b => {
                        if ((Math.round(bill[b] || 0) * 100 / 100) - (Math.round(rbdRow[b] || 0) * 100 / 100) !== 0) {
                            console.log(b)
                            console.log("From Uapi:", (Math.round((bill[b] || 0) * 100) / 100).toFixed(2))
                            console.log("From RBD:", (Math.round((rbdRow[b] || 0) * 100) / 100).toFixed(2))
                            console.log("Difference:", ((Math.round((bill[b] || 0) * 100) / 100).toFixed(2) - (Math.round((rbdRow[b] || 0) * 100) / 100)).toFixed(2) )
                        }
                    })
                    DATE_FIELDS.forEach(f => {
                        if (bill[f].toISOString() == rbdRow[f].toISOString()) return
                        console.log(f, "From Uapi:", bill[f], "In RBD:", rbdRow[f])
                    })
                }
            } else {
                console.log("Missing dates")
            }
            } else {
                console.log("no rbd")
            }
        }        
    } catch(err) {
        console.log("ERROR")
        console.log(err)
    }
    console.log('------------------')
    console.log(`${score}/${total} bills appear correct.`)
    console.log(`${Math.round((score / total) * 10000) / 100}%`)
    process.exit()
}

main()