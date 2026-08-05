const db = require("../data/db-config")
const {getTimestamps} = require("../helpers/timeHelpers")
const {descriptionRegex, cleanDescriptionString} = require("../helpers/regexHelpers")
                                        
async function applyMappingsToBill(bill) {
    const textractBill = await db("textract_bills").where({id: bill.textract_bill_id}).first()
    const uc_id = textractBill.utility_company_id
    const chargeDescriptions = bill.charges.map(c => c.description).map(cleanDescriptionString)
    const usageDescriptions = bill.usages.map(u => u.description).map(cleanDescriptionString)
    const usageMappings = await db("textract_bill_usage_mappings").whereIn("description", usageDescriptions).where({company_id: textractBill.company_id})
    const chargeMappings = await db("textract_bill_charge_mappings").whereIn("description", chargeDescriptions).where({company_id: textractBill.company_id})

    // console.log("usageMappings:", usageMappings)
    // console.log("chargeMappings:", chargeMappings)
    
    // console.log("bill before applying mappings", bill)
    const normalizeString = (str) => str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

    bill.usages.forEach(u => {
        const foundMapping = usageMappings.find(mapping => normalizeString(mapping.description) == normalizeString(cleanDescriptionString(u.description)) && (!uc_id || mapping.utility_company_id == uc_id))
        if (foundMapping) {
            u.applicable = foundMapping.applicable
            u.utility_usage_type_id = foundMapping.utility_usage_type_id
        }
    })
    bill.charges.forEach(c => {
        const foundMapping = chargeMappings.find(mapping => normalizeString(mapping.description) == normalizeString(cleanDescriptionString(c.description)) && (!uc_id || mapping.utility_company_id == uc_id))
        if (foundMapping) {
            c.applicable = foundMapping.applicable
            c.utility_charge_type_id = foundMapping.utility_charge_type_id
        }
    })
    bill.charges = bill.charges.sort((a, b) => b.applicable - a.applicable)
    // console.log("bill after", bill)
}

async function updateFromBill(bill) {
    try {
        const textractBill = await db("textract_bills").where({id: bill.textract_bill_id}).first()
        const {company_id} = textractBill
        const charges = bill.charges
        // console.log(charges[0])
        for (let i in charges) {
            charge = charges[i]
            if (charge.description) {

                const cleanDescription = cleanDescriptionString(charge.description)        
                const existingRow = await db("textract_bill_charge_mappings").where({description: cleanDescription, company_id}).first()
                // console.log("existingRow", existingRow)
                
                if (!existingRow) {
                    console.log("saving ", cleanDescription)
                    await db("textract_bill_charge_mappings").insert({
                        description: cleanDescription,
                        ack: true,
                        applicable: charge.applicable,
                        utility_charge_type_id: charge.utility_charge_type_id,
                        company_id
                    })
                } else if (existingRow.ack == false) {
                    await db("textract_bill_charge_mappings").update({
                        ack: true,
                        applicable: charge.applicable,
                        utility_charge_type_id: charge.utility_charge_type_id
                    }).where({id: existingRow.id})  
                }
            }
        }
        const usages = bill.usages
        // console.log("usages", usages)
        for (let i in usages) {
            usage = usages[i]
            if (usage.description) {   
                const cleanDescription = cleanDescriptionString(usages[i].description)        
                const existingRow = await db("textract_bill_usage_mappings").where({description: cleanDescription}).first()
                if (!existingRow) {
                    console.log("saving ", cleanDescription)
                    await db("textract_bill_usage_mappings").insert({
                        description: cleanDescription,
                        applicable: usage.applicable,
                        utility_usage_type_id: usage.utility_usage_type_id,
                        company_id
                    })
                } else if (existingRow.ack === false) {
                    await db("textract_bill_usage_mappings").update({
                        applicable: usage.applicable,
                        utility_usage_type_id: usage.utility_usage_type_id
                    }).where({id: existingRow.id})
                }
            }
        }
    } catch(e) { console.log(e )}
}

async function create(role, lineItem, textractBill) {
    const {utility_company_id} = textractBill
    if (typeof lineItem.description !== 'string') return;
    
    try {
        const notTracked = /not tracked/i.test(lineItem.description)
        const cleanDescription = cleanDescriptionString(lineItem.description)        
        // console.log("cleanDescription", cleanDescription)
        const existingRow = await db(`textract_bill_${role}_mappings`).where({company_id: textractBill.company_id, description: cleanDescription, utility_company_id}).first()
        // console.log("existingRow", existingRow)
        if (!existingRow) {
            await db(`textract_bill_${role}_mappings`).insert({
                description: cleanDescription,
                utility_company_id,
                company_id: textractBill.company_id,
                [`utility_${role}_type_id`]: notTracked ? 8 : null,
                applicable: notTracked ? false : undefined,
                ...getTimestamps()
            })
        }
    } catch(e) {
        console.log(e)
    }
}

module.exports = {
    updateFromBill,
    applyMappingsToBill,
    create
}