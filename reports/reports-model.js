const dw = require("../data/dw-config")
const {ADMIN_ID} = require("../config/secrets");
const reportSql = require("./reports")



async function getResponseReport( options={}) {
    const rid = options.rid
    const pid = options.pid
    const delivery = reportSql[rid](pid)
    if (!delivery) return []
    const output = []
    for (let i in delivery) {
        const current = delivery[i]
        const report = await dw.raw(current.sql)
        output.push({
            name: current.name,
            generated_at: new Date().toISOString(),
            rows: report[0]
        })
    }
    //deliveryCache[cid] = output
    return output
}

function getAll() {
    return Object.keys(reportSql)
}

module.exports = {
    getResponseReport,
    getAll
}