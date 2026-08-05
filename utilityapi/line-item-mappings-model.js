const db = require('../data/db-config')
const {getTimestamps} = require("../helpers/timeHelpers")

module.exports = {
    handleLineItemMappingsForBill,
}

const rejectRegexes = [/\d+\/\d+days*$/ig, /\s*-\s*\d+\s+days*$/ig, /\d+\/\d+\/\d+/ig, /\d+\/\d+/ig, /[\d,.]{2,}/ig, /\d+\/\d+(\s*days)*/ig, /\w{3}\s+\d+\s+\d+/ig]

function sanitizeLineItemName(lin) {
    lin = lin.toLowerCase().trim()
    rejectRegexes.forEach(rgx => lin = lin.replace(rgx, ""))
    return lin
}

async function handleLineItemMappingsForBill(bill) {
    const {line_items} = bill;
    if (!line_items) return
    const lineItemNamesFromBill = [ ...new Set(line_items.map(li => li.name)) ]
    const authorization = await db("uapi_authorizations").where({uapi_auth_uid: bill.authorization_uid}).first();
    const utility_company_id = authorization.utility_company_id
    if (!utility_company_id) return;
    const knownLineItemMappings = await db("uapi_line_item_mappings").where({utility_company_id: utility_company_id})
    const lineItemNames = [ ...new Set(knownLineItemMappings.map(i => sanitizeLineItemName(i.uapi_line_item_name))) ]
    // the above is sanitizing BEFORE checking if they exist, so not saving sanitized entry
    
    console.log("lineItemNames", lineItemNames)
    console.log("lineItemNamesFromBill", lineItemNamesFromBill)
    for (let i = 0 ; i < lineItemNamesFromBill.length ; i++) {
        const lin = lineItemNamesFromBill[i]
        if (lineItemNames.includes(sanitizeLineItemName(lin))) {
        } else {
            lineItemNames.push(sanitizeLineItemName(lin))
            let lineItemDisplayName = lin;
            rejectRegexes.forEach(rgx => lineItemDisplayName = lineItemDisplayName.replace(rgx, ""))
            await db("uapi_line_item_mappings").insert({    uapi_line_item_name: lineItemDisplayName.trim(), 
                                                            utility_company_id,
                                                            ...getTimestamps()})
        }
    }

}
