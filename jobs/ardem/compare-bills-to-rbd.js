require("dotenv").config()

const dw = require("../../data/dw-config")
const db = require("../../data/db-config")

function getAdjacentDates(date) {
    const dayInMs = 86400000
    const dateInMs = new Date(date).getTime()
    return [new Date(dateInMs), new Date(dateInMs + dayInMs)]
}

const EP_BUCKETS = ["usage_cost", "demand_cost", "tax_cost", "other_applied_cost", "other_unapplied_cost", "interim_rate_cost", "service_cost", "usage_amount", "demand_consumption"]
const DATE_FIELDS = ["start_date", "end_date"]

async function main() {
    let score = 0;
    let total = 1;
    try {
        const ardemBills = await db("ardem_bills")
        total = ardemBills.length;
        for (let i in ardemBills) {
            const bill = ardemBills[i];
            console.log('------------------')
            console.log(bill.id)
            const {utility_account_meter_id, start_date, end_date, bill_invoice_date} = bill;
            const rbdRow = await dw("raw_bill_daily")
            .where({utility_account_meter_id, bill_invoice_date})
            .first();
            // .orWhere({start_ date: getAdjacentDates(start_date)[1], end_date})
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
                            console.log(f, "From Ardem:", bill[f], "In RBD:", rbdRow[f])
                        })
                    }
                } else {
                    EP_BUCKETS.forEach(b => {
                        if ((Math.round(bill[b] || 0) * 100 / 100) - (Math.round(rbdRow[b] || 0) * 100 / 100) !== 0) {
                            console.log(b)
                            console.log("From Ardem:", (Math.round((bill[b] || 0) * 100) / 100).toFixed(2))
                            console.log("From RBD:", (Math.round((rbdRow[b] || 0) * 100) / 100).toFixed(2))
                            console.log("Difference:", ((Math.round((bill[b] || 0) * 100) / 100).toFixed(2) - (Math.round((rbdRow[b] || 0) * 100) / 100)).toFixed(2) )
                        }
                    })
                    DATE_FIELDS.forEach(f => {
                        if (bill[f].toISOString() == rbdRow[f].toISOString()) return
                        console.log(f, "From Ardem:", bill[f], "In RBD:", rbdRow[f])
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