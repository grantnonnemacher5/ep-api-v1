const db = require("../data/db-config")
const UtilityBill = require("../utility-bills/utility-bills-model")
const { DateTime } = require("luxon");
const { formatForApi } = require("../helpers/api-json-formatter")

const s3Download = require("../file_upload/s3-download")

const DISALLOWED_UAM_KEYS = ["follow_up_date", "last_sent_date", "last_received_date",
"last_modified_by", "last_modified_by_id"]

const DISALLOWED_ACCOUNT_KEYS = [
    'online_access_username', 'online_access_password', 'process_automatically', 'last_modified_by', 'last_modified_by_id', "utility_company_id"
]

const DISALLOWED_METER_KEYS = [
    'last_modified_by', 'last_modified_by_id', 'energy_source_legacy_id', "energy_type_id"
    
]
// these should be in a monthly data helper model
const summableColNames = ["other_unapplied_cost", "usage_cost", "tax_cost", "other_applied_cost", "interim_rate_cost", "service_cost", "demand_cost", "distribution_kbtus", "distribution_lbs_co2", "supply_kbtus", "supply_lbs_co2"]
const summableMcdCols = summableColNames.map(str => str +" as " + str)

async function getCompanyProperties(id) {
    async function getVisibleCompanyPropertyIds(id) {

        if (id == 11) {
            try {
                const companyPropertyIds = await db("properties").whereNot("status", "=", "Delete").pluck("id")
                return companyPropertyIds
             } catch(e) {
                console.log(e)
             }
        } 
        
        const company = await db('companies').where({id: id}).first()
        // get c2 company ids
        const cpg_id = company.property_group_id;
        const ags = await db("property_group_associated_groups").where({property_group_id: cpg_id}).select("associated_property_group_id");
    
        var pids = await db("properties_property_groups").whereIn('property_group_id', [cpg_id, ...ags.map(a => a.associated_property_group_id)])
    
        return pids
    }


    async function getResponseProperties(pids) {
        if (["number", "string"].includes(typeof pids)) {
            pids = [pids]
        }
        
        const DISALLOWED_KEYS= [
            "info_id", "info_type", "heating_energy_type_id", "cooling_energy_type_id", "cost_avoidance_enabled", "story_type_id", "primary_use_id", "primary_constr_type_id", "last_modified_by_id", "last_modified_by", "company_id"
        ]
        const props = await db("properties as p")
            .join("buildings", function() {
                this.on("p.info_id", "=", "buildings.id").andOn('p.info_type', '=', db.raw('?', ['Building']) )
            })
            .join("addresses", function() {
                this.on("p.id", "=", "addresses.addressable_id").andOn('addresses.addressable_type', '=', db.raw('?', ['Property']) )
            })
            .join("building_primary_construction_types as bpct", "bpct.id", "buildings.primary_constr_type_id")
            .join("primary_uses as pu", "buildings.primary_use_id", "pu.id")
            .join("building_story_types as bst", "bst.id", "buildings.story_type_id")
            .join("energy_types as het", "het.id", "p.heating_energy_type_id")
            .join("energy_types as cet", "cet.id", "p.cooling_energy_type_id")
            .join("companies as c", 'c.id', 'p.company_id')
            .whereIn("p.id", pids)
            .select("p.id as id", "p.customer_property_id", "p.name", "p.sq_ft", "p.cutoff_date", "p.status", "p.created_at", "p.updated_at", "addresses.street1", "addresses.street2", "addresses.city", "addresses.state", "addresses.country", "addresses.zip_code", "c.name as company_name", "cet.name as cooling_energy_type", "het.name as heating_energy_type", "buildings.year_built", "bpct.name AS construction_type", "pu.name as primary_use", "bst.name as story_type")
            
        props.forEach(prop => {
            DISALLOWED_KEYS.forEach(key => delete prop[key])
        })
    
        return props
    }

    try {
        const companyProperties = await getVisibleCompanyPropertyIds(id)
        const companyPropertyIds = companyProperties.map(item => item.property_id || item.id || item)   
    
        return getResponseProperties(companyPropertyIds)

    } catch(e) {
        console.log(e)
    }

}

const find = UtilityBill.findMeters; // aliased after moving find method

function buildUniqueDates(lineItems) {
    return [ ...new Set(lineItems.map(li => `${li.start_date.toISOString()},${li.end_date.toISOString()}`)) ]
        .map(pair => pair.split(","))
        .map(pair => pair.map(DateTime.fromISO))
}

async function findGapsForAccount(utility_account_id) {
    const uams = await db("utility_account_meters").where({utility_account_id})

    let gaps = []
    for (let i in uams) {
        const uam = uams[i]
        console.log(uam.id)
        const uamGaps = await findGapsForUAM(uam.id)
        gaps = [...gaps, ...uamGaps] 
    }

    return gaps
}

async function getAccountNumbersWithSameGap(request) {
    return [...new Set((await getAccountsWithSameGap(request)).map(r => r.acct_num)) ].join(", ")
}
async function getPropertyNamesWithSameGap(request) {
    return [...new Set((await getAccountsWithSameGap(request)).map(r => r.name)) ].join(", ")
}

function getAccountUpdates(issue) {
    return db("utility_account_meters as uam")
                .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
                .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
                .join("utility_meters as um", "um.id", "uam.utility_meter_id")
                .where({"um.id": issue.utility_meter_id, 
                        billing_status: issue.billing_status,
                        latest_invoice_date: issue.latest_invoice_date,
                        "uam.status": "Active",
                    })
                .select("ua.acct_num as acct_num", "uc.name as utility_company_name", "ua.id as utility_account_id")
}

async function getAccountsWithSameGap(request) {
    const issueGaps = await findGapsForAccount(request.utility_account_id)
    
    const lastIssueGap = issueGaps[issueGaps.length - 1]

    const allAccounts = await db("utility_account_meters as uam")
    .join("utility_meters as um","um.id", "uam.utility_meter_id")
    .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
    .join("properties as p", "p.id", "um.property_id")
    .where({"p.company_id": request.c2_id })
    .where({"ua.utility_company_id": request.utility_company_id})
    .whereIn("ua.status", ["Active", "Onboarding"])

    
    const accounts = []

    console.log(allAccounts.length)

    for (let i in allAccounts) {
        const acc = allAccounts[i]
        const accGaps = await findGapsForAccount(acc.utility_account_id)
        const lastAccGap = accGaps[accGaps.length - 1]
        if (lastAccGap && lastIssueGap && lastAccGap[0].ts == lastIssueGap[0].ts && lastAccGap[1].ts == lastIssueGap[1].ts) {
            accounts.push(acc)
        }
    }
    if (accounts.length) {
        return accounts

    } else {
        return [request]
    }
}

async function findGapsForUAM(utility_account_meter_id) {
    let charges = await db("utility_charges").where({utility_account_meter_id, archived: false}).andWhere("start_date", ">", DateTime.now().minus({years: 3}).toJSDate()).orderBy("start_date", "ASC")
    let usages = await db("utility_usages").where({utility_account_meter_id, archived: false}).andWhere("start_date", ">", DateTime.now().minus({years: 3}).toJSDate()).orderBy("start_date", "ASC")
    
    let uniqueDates = buildUniqueDates([...charges, ...usages]).sort((a,b) => a[0] - b[0])

    const gapPairs = []
    for (let i in uniqueDates) {
        if (i != 0) {
            let endDate = uniqueDates[i-1][1]
            let startDate = uniqueDates[i][0]
            if (endDate.plus({days: 1}).ts != startDate.ts && endDate != startDate && startDate > endDate) {
                gapPairs.push([endDate.plus({days: 1}), startDate.minus({days: 1})])
                console.log("found gap:",endDate.toLocaleString(), '-', startDate.toLocaleString())
            }
        }
    }
    return gapPairs
}

const getCompanyUams = async (companyId, statuses=["Active", "Inactive", "Onboarding", "Static"]) => {
    const props = await getCompanyProperties(companyId)
    const propertyIds = props.map(p => p.id)
    const uams = await db("utility_account_meters as uam")
    .join("utility_meters as um", 'uam.utility_meter_id', 'um.id')
    .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
    .whereIn("um.property_id", propertyIds)
    .whereIn("uam.status", statuses)
    .select("uam.id as id", "uam.id as uam_id", "um.id as utility_meter_id", "ua.id as utility_account_id", "ua.utility_company_id as utility_company_id")
    return uams
}

const getCompanyUamsWithMetadata = async (companyId, statuses=["Active", "Inactive", "Onboarding", "Status"]) => {
    const props = await getCompanyProperties(companyId)
    const propertyIds = props.map(p => p.id)
    const uams = await db("utility_account_meters as uam")
    .join("utility_meters as um", 'uam.utility_meter_id', 'um.id')
    .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
    .join("properties as p", 'p.id', 'um.property_id')
    .join("energy_types as et", "et.id", "um.energy_type_id")
    .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
    .whereIn("um.property_id", propertyIds)
    .whereIn("uam.status", statuses)
    .select("p.name as Property", "uc.name as Utility", "ua.acct_num as Account #", "um.meter_num as Meter #", "et.display_name as Energy Type", "ua.id as utility_account_id", "um.id as utility_meter_id", "ua.utility_company_id as utility_company_id", "uam.id as uam_id")
    return uams
}

const list = async companyId => {
    try {
        const uams = await getCompanyUams(companyId)
        if (!uams.length) return
        
        return find(uams.map(u => u.uam_id))   
    } catch(e) {
        console.log(e)
        return {success: false}
    }
}

const getMonthly = async (utility_account_meter_id, options={}) => {
    try {

        const meter = await find(utility_account_meter_id)
        let query = db("monthly_consumption_details as mcd")
        .where({utility_account_meter_id, month_complete: true})
        .orderBy("effective_month", "asc")
        .select("utility_account_meter_id", "id", db.raw("ROUND(total_cost, 2) as total_cost"), "created_at", "effective_month", "usage_cost", "tax_cost", "other_applied_cost", "interim_rate_cost", "service_cost", "demand_cost", "demand_consumption", "distribution_kbtus", "distribution_lbs_co2", "estimated", "gallons", "supply_kbtus", "supply_lbs_co2" )


        if (options.newer_than) {
            query = query.andWhere("created_at", ">", new Date(options.newer_than))
        }

        let mcds = await query
       mcds =  mcds.map(mcd => formatForApi({
           ...mcd,
           ep_object_type: "MonthlyConsumptionData",
           utility_meter_id: mcd.utility_account_meter_id
       }))
        return {
            ...meter,
            monthly_meter_data: mcds     
        }
    } catch (err) {
        console.log(err)
        return null
    }
}

const getBills = async (utility_account_meter_id, options={}) => {
    try {

        const meter = await find(utility_account_meter_id)

        const charges = await db("utility_charges").where({utility_account_meter_id})
        const usages = await db("utility_usages").where({utility_account_meter_id})
        const billIds = [ ...new Set([
            ...charges.map(c => c.utility_bill_id),
            ...usages.map(u => u.utility_bill_id),
        ])]

        const bills = await UtilityBill.find(billIds, {utility_account_meter_id, ...options})

        return {
            ...meter,
            bills
        }
    } catch (err) {
        console.log(err)
        return null
    }
}


async function updateMetadata(uam_id, newMetadata) {
    try {
        const newMetadataString = JSON.stringify(newMetadata)
        await db("utility_account_meters").where({id: uam_id}).update({metadata: newMetadataString})
        return find(uam_id) 
    } catch (e) {
        console.log(e)
    }
}

function getMeasurementUnit(uam_id) {
    // todo: get gallons multiplier if available
    return db("utility_account_meters as uam")
                .join("energy_type_measurement_units as etmu", "etmu.id", "uam.expected_measurement_unit_id")
                .join("etmu_kbtu_multipliers as etmuk", "etmuk.energy_type_measurement_unit_id", "etmu.id")
                .where({"uam.id": uam_id})
                .select("etmu.*", "etmuk.multiplier as kbtu_multiplier")
                .first()
}

function isMaterials(uam) {
    return [22,23,27].includes(uam.energy_type_id)
}

function getClass(uam) {
    if (isMaterials(uam)) {
        return "materials";
    } else if (uam.water) {
        return "water";
    } else {
        return "kbtu"; 
    }
}

module.exports = {
    find,
    list,
    getMonthly,
    getBills,
    getCompanyUams,
    updateMetadata,
    buildUniqueDates,
    findGapsForUAM,
    findGapsForAccount,
    getCompanyProperties,
    getAccountsWithSameGap,
    getAccountNumbersWithSameGap,
    getPropertyNamesWithSameGap,
    getAccountUpdates,
    getCompanyUamsWithMetadata,
    getMeasurementUnit,
    isMaterials,
    getClass
}