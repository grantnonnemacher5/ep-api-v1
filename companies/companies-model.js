require("dotenv").config()
const db = require("../data/db-config")
const dw = require("../data/dw-config")
const deliverySql = require("./deliveries")
const Atlantis = require("./company-helpers/Atlantis")


module.exports = {
    findBy,
    getLegacyDelivery,
    populateCache,
    getAllCompanies,
    getActiveCompanies,
    updateQboId,
    getCache,
    getActiveDirectCompanies
}

const deliveryCache = {

}

function getCache() { return deliveryCache }

async function getLegacyDelivery(cid, options={}) {
    console.log("Building delivery...", cid)
    if (deliveryCache[cid] && !options.ignoreCache) return deliveryCache[cid]
    const delivery = deliverySql[cid]
    if (!delivery) return []
    const output = []
    for (let i in delivery) {
        const current = delivery[i]
        const report = await dw.raw(current.sql)
        if (!report || !report[0] ||  !report[0][0]) {
            console.log("No results found for:", delivery.name, "Skipping update.");
            break; // Exit the loop if results, rows, or rows[0] is falsy
        }
        console.log(current.name)
        if (cid == 513 && /energy_type/i.test(current.name)) {
            // build updated atlantis report
            await Atlantis.applySubmeterSubtractions(report)
            Atlantis.applyDieselSplit(report)
        }
        output.push({
            name: current.name,
            generated_at: new Date().toISOString(),
            headers: Object.keys(report[0][0]),
            rows: report[0]
        })
    }
    deliveryCache[cid] = output
    return output
}

async function populateCache(ids) {
    console.log("Populating cache...")
    const companyIds = ids || Object.keys(deliverySql)
    for (let i in companyIds) {
        const cid = companyIds[i]
        deliveryCache[cid] = await getLegacyDelivery(cid, {ignoreCache: true})
        console.log("Cached delivery:", cid)
    }
    console.log("Finished populating cache.")
    const approxSizeInBytes = Buffer.byteLength(JSON.stringify(deliveryCache), 'utf8');
    console.log(`Data Delivery Cache Size: ${approxSizeInBytes} bytes`);
}

async function getActiveCompanies() {
    return db("companies").whereIn('status', ["Active", "Onboarding"])
}

async function getActiveDirectCompanies() {
    return db("companies").whereIn('status', ["Active", "Onboarding"]).whereIn("customer_type", ["Direct CX", "LI"]).whereNull("c1_company_id").orderBy("name", "asc")
}

async function getAllCompanies() {
    return db("companies")
}

function findBy(filter) {
    return db("companies").where(filter).first()
}

async function updateQboId(id, qbo_id) {
    return db("companies").where("id",'=', id).update({
        'qbo_id': qbo_id
    })
}

