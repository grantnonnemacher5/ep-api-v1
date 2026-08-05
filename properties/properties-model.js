const db = require("../data/db-config")
const {ADMIN_ID} = require("../config/secrets");
const { createMultipartUpload } = require("../config/s3");
const UtilityCompanies = require("../utility_companies/utility-companies-model")
const Uam = require("../utility-account-meters/utility-account-meter-model")
const axios = require("axios");
const s3Download = require('../file_upload/s3-download')
const UtilityBill = require("../utility-bills/utility-bills-model");
const { options } = require("../utility-account-meters/utility-account-meter-router");
const { formatForApi } = require("../helpers/api-json-formatter")
const {groupBy, dropWhile} = require("../helpers/arrayHelpers")
const {getFiscalYear, getMonthName, getFiscalYearMonths} = require("../helpers/dateHelpers")
const {epColors} = require("../helpers/colorHelpers")
const UtilityAccountMeter = require("../utility-account-meters/utility-account-meter-model")

const COST_BUCKETS = ["usage_cost", "tax_cost", "demand_cost", "other_unapplied_cost", "service_cost", "other_applied_cost", "interim_rate_cost"]
const APPLIED_COST_BUCKETS = COST_BUCKETS.filter(cb => cb != 'other_unapplied_cost')



const BILLABLE_STATUSES = ["Onboarding", "Active"]

function find(id) {
    return db("properties").where({id}).first()
}

function findFromIds(ids) {
    return db("properties").whereIn("id", ids)
}

async function getBillablePropertyCount(company_id) {
    const activeProps = await db("properties").whereIn('status', BILLABLE_STATUSES).andWhere({company_id})
    const onboardingProps = await db("onboarding_new_properties as onp")
                                .join("onboarding_property_infos as opi", "opi.new_property_id", "onp.id")
                                .join("property_tiers as pt", "pt.property_id", "opi.id")
                                .whereNot("pt.service_tier_id", 1)
                                .andWhere({property_type: "Onboarding::PropertyInfo"})
                                .andWhere("opi.company_id", company_id)

    const total = activeProps.length + onboardingProps.length

    return total
}


async function getCompanyOnboardingProperties(company_id) {
    const propertyData = await db("onboarding_property_infos as opi")
    .join("onboarding_new_properties as onp", "onp.id", "opi.new_property_id")
    .rightJoin("property_tiers as pt", function() {
        this
        .on("opi.id", "pt.property_id")
    }).where({property_type: "Onboarding::PropertyInfo"})
    .andWhere({company_id})

    const propertyCount = await getBillablePropertyCount(company_id)

    for (let i in propertyData) {
        const meters = await db("onboarding_utility_meters").where({new_property_id: propertyData[i].new_property_id})
        propertyData[i].meter_count = meters.length
        propertyData[i].billable_property_count = propertyCount
    }

    return propertyData
}

const summableColNames = ["other_unapplied_cost", "usage_cost", "tax_cost", "other_applied_cost", "interim_rate_cost", "service_cost", "demand_cost", "distribution_kbtus", "distribution_lbs_co2", "supply_kbtus", "supply_lbs_co2", "gallons"]
const summableMcdCols = summableColNames.map(str => str +" as " + str)

const attachMcdBooleans = query => query.select(db.raw("MIN(month_complete) as month_complete"),
db.raw("MAX(estimated) as estimated"))


async function create(newPropertyParams, utilityAccounts, esCreds, user_id) {
    try {
        const timestamps = {updated_at: new Date(), created_at: new Date()}

        const [new_property_id] = await db("onboarding_new_properties").insert({
            ...timestamps,
            admin_id: ADMIN_ID,
            workflow_state: "unsubmitted", 
            assigned_to: ADMIN_ID,
        })

        newPropertyParams.new_property_id = new_property_id;
        const [onboarding_property_info_id] = await db("onboarding_property_infos").insert({...timestamps, ...newPropertyParams})
        
        const new_property_tier = {
            ...timestamps,
            service_tier_id: 1,
            property_id: onboarding_property_info_id,
            property_type: 'Onboarding::PropertyInfo',
            active: true
        }

        await db("property_tiers").insert(new_property_tier)

        await db("onboarding_internal_notes").insert({
            ...timestamps,
            content: "Property created.",
            user_id: ADMIN_ID,
            system_note: 1,
            new_property_id
        })
        esCreds.new_property_id = new_property_id;

        utilityAccounts.forEach(async ua => {
            ua.new_property_id = new_property_id
            if (ua.username && ua.password) {
                ua.online_access = true;
            }
            try {
                r = await axios.post(`${process.env.RAILS_URL}/onboarding/utility_accounts`, ua)
                console.log(r)
            } catch (err) {
                console.log(err)
            }
        })

        try {
            await axios.post(`${process.env.RAILS_URL}/onboarding/set_energy_star_credentials`, esCreds)
        } catch (err) {
            console.log(err)
        }


        const newForms = await db("onboarding_uploaded_forms").where({new_property_id: null, user_id})
        newForms.forEach(async form => {
            await db("onboarding_uploaded_forms")
            .where({id: form.id})
            .update({new_property_id})
        })

    } catch (err) {
        console.log(err)
    }
    // handle file upload
}

async function getPropertyBills(pid, options={}) {
    // Make sure metadata ids are meaningfully interpreted
    try {

    let property = await getResponseProperty(pid)


    const idPairs = await db("properties as p")
        .join("utility_meters as um", "um.property_id", "p.id")
        .join("utility_account_meters as uam", "uam.utility_meter_id", "um.id")
        .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
        .where({"p.id": pid})
        .whereNot("uam.status", "=", "Delete")
        .select("uam.id as uam_id", "p.id as property_id", "ua.id as ua_id")

    const propertyAccountIds = [ ...new Set( 
        idPairs.filter(pair => pair.property_id === +pid).map(pair => pair.ua_id ) 
    )]

    let billQuery = db("utility_bills as ub")
    .whereIn("ub.utility_account_id", propertyAccountIds)

    if (options.newer_than) {
        billQuery = billQuery.andWhere("ub.created_at", ">", new Date(options.newer_than))
    }

    const bills = await billQuery;
    const billIds = bills.map(b => b.id);
    
    property.bills = await UtilityBill.find(billIds, options)

    return formatForApi(property)
} catch(e) {
    console.log(e)
}
}

function getAll() {
    return db("API_demo_table")
}

async function getVisiblePropertyIds(company_id, person_id) {
    const company = await db('companies').where({company_id}).first()
    const person = await db('people').where({person_id}).first()
    const cpg_id = company.property_group_id;
    const ppg_id = person.property_group_id;
    const ags = await db("property_group_associated_groups").where({property_group_id: cpg_id});
    const pags = await db("property_group_associated_groups").where({property_group_id: ppg_id});

    var pids = await db("properties_property_groups").where({property_group_id: [ ...ags, ...pags ]})

    return [ ...new Set(pids) ]
}

async function getVisibleCompanyPropertyIds(id) {
    const company = await db('companies').where({id: id}).first()
    // get c2 company ids
    let cpg_ids = [company.property_group_id];
    for (let i = 0 ; i < 5 ; i++) {
        const ags = await db("property_group_associated_groups")
        .whereIn('property_group_id', cpg_ids)
        .select("associated_property_group_id");
        cpg_ids = [ ...new Set([ ...cpg_ids, ...ags.map(ag => ag.associated_property_group_id) ]) ]
    }
    
    var pids = await db("properties_property_groups").whereIn('property_group_id', cpg_ids)
    
    return pids
}

async function getCompanyProperties(id) {
    const companyProperties = await getVisibleCompanyPropertyIds(id)
    const companyPropertyIds = companyProperties.map(item => item.property_id)


    return getResponseProperties(companyPropertyIds)

}

function getById(id) {
    return db("API_demo_table").where({ep_bill_group_id: id}).limit(1)
}

async function getResponseProperties(pids, options={}) {
    if (["number", "string"].includes(typeof pids)) {
        pids = [pids]
    }
    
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
        .leftJoin("weather_stations as ws", "ws.id", "p.weather_station_id")
        .whereIn("p.id", pids)
        .select("p.id as id", "p.customer_property_id", "p.metadata", "p.name",  "c.name as company_name", "p.sq_ft", "p.cutoff_date as data_current_through", "p.status", "p.created_at", "p.updated_at", "ws.alpha_id as weather_station_alpha_id", "addresses.street1", "addresses.street2", "addresses.city", "addresses.state", "addresses.country", "addresses.zip_code", "addresses.longitude", "addresses.latitude", "cet.name as cooling_energy_type", "het.name as heating_energy_type", "buildings.year_built", "buildings.energystar_certified", "bpct.name AS construction_type", "pu.name as primary_use", "bst.name as story_type")
        
        
        if (options.nest_meters) {
            for (let i in props) {
                const prop = props[i]

                const meters = await db("utility_account_meters as uam")
                .join("utility_meters as um", "uam.utility_meter_id", "=", "um.id")
                .where("um.property_id", "=", prop.id)
                .whereNot({"uam.status": "Delete"})
                .select("uam.id as utility_account_meter_id")

                const uam_ids = meters.map(m => m.utility_account_meter_id)
                props[i].utility_meters = await Uam.find(uam_ids)
                props[i].notes = await db("property_notes").where({property_id: prop.id})
            }
        }


        try {

            for (let i in props) {
                props[i].metadata = JSON.parse(props[i].metadata)
                props[i].ep_object_type = "Property"
                props[i] = formatForApi(props[i], "property")
            }
        } catch(e) {
            console.log(e)
        }
        

    return props
}

async function getResponseProperty(pid) {
    let props = await getResponseProperties(pid, {nest_meters: true});
    return props[0]
}

async function search(params) {
    try {

        const {property_id} = params
        delete params.property_id
        delete params.company_id
        
        let property = await getResponseProperty(property_id)
        
        // join metadata in here
        
        let query =  db("property_snapshot_infos as psi").where("psi.property_id", "=", property_id)
        const keys = Object.keys(params);
        keys.forEach(key => {
            let comparator = "=";
            let value = params[key];
            if (["<", ">"].includes(value[0])) {
                comparator = value[0]
                value = value.slice(1)
            } else if (value[0] === "=") {
                value = value.slice(1)
            }
            if (key.includes("date")) {
                value = new Date(value).toISOString();
            }
            
            query = query.andWhere(key, comparator, value)
        })
        
        
        property.snapshot_data = await query.leftJoin("historic_property_dashboard_energystar_ratings as hpder", function() {
            this
            .on("hpder.property_id", "psi.property_id")
            .on("hpder.month", "psi.effective_month")
        }).select("psi.*", "hpder.rating as ENERGY_STAR_rating")


        property.snapshot_data = property.snapshot_data.map(snapshot => formatForApi({...snapshot, ep_object_type: "SnapshotInfo"}))
        
        
        
        return formatForApi(property)
    } catch(e) {
        console.log(e)
    }
}

async function getDegreeDays(property_id) {
    let property = await getResponseProperty(property_id)
    let propertyRow = await db("properties").where({id: property_id}).first()
    let wsId = propertyRow.weather_station_id
    property.degree_days = []
    if (!wsId) {
        return property
    }
    property.degree_days = await db("monthly_degree_days").where({weather_station_id: wsId})
    .select("month as effective_month", "hdd as heating_degree_days", "cdd as cooling_degree_days", "created_at", "updated_at")

    return property
}

async function searchMcd(params) {
    try {

        const {property_id} = params
        delete params.property_id
        delete params.company_id
        let property = await getResponseProperty(property_id)
        
        const idPairs = await db("properties as p").where("p.id", "=", property.id)
        .join("utility_meters as um", "um.property_id", "p.id")
        .join("utility_account_meters as uam", "uam.utility_meter_id", "um.id")
        .select("uam.id as uam_id",  "p.id as property_id", 'um.meter_num as meter_num')
        
        var propertyUams = idPairs.map(pair => pair.uam_id )
        let meters = {}
        idPairs.forEach(pair => {meters[pair.uam_id] = pair.meter_num})
        // join metadata in here
        let query = db("monthly_consumption_details as mcd").whereIn('utility_account_meter_id', propertyUams )
        .select("mcd.*", db.raw('ROUND(total_cost,2) AS total_cost'))
        const keys = Object.keys(params);
    keys.forEach(key => {
        let comparator = "=";
        let value = params[key];
        if (["<", ">"].includes(value[0])) {
            comparator = value[0]
            value = value.slice(1)
        } else if (value[0] === "=") {
            value = value.slice(1)
        }
        if (key.includes("date")) {
            value = new Date(value).toISOString();
        }
        
        query = query.andWhere(key, comparator, value)
    })
    
    property.monthly_meter_data = await query

    property.monthly_meter_data = property.monthly_meter_data.map(mcd => 
        formatForApi({
            ...mcd,
            ep_object_type: "MonthlyConsumptionData",
            utility_meter_id: mcd.utility_account_meter_id,
            meter_num: meters[mcd.utility_account_meter_id]
        })
    )
    
    
    
    return formatForApi(property)
    } catch(e) {
        console.log(e)
    }
}

async function searchMcdByProperty(params) {
    try {
    const {property_id, mode} = params
    delete params.property_id
    delete params.company_id
    delete params.mode
    let property = await getResponseProperty(property_id)

    const idPairs = await db("properties as p").where({"p.id": property.id})
    .join("utility_meters as um", "um.property_id", "p.id")
    .join("utility_account_meters as uam", "uam.utility_meter_id", "um.id")
    .join("energy_types as et", "et.id", "um.energy_type_id")
    .select("uam.id as uam_id", "p.id as property_id", "et.id as energy_type_id", "et.name as energy_type_name", "et.water")
    var propertyUams = idPairs.filter(uam => mode 
                                        ? mode === UtilityAccountMeter.getClass(uam)
                                        : true
                                     )
    let sewerUamIds = new Set();

    if (mode == 'water') {
        const sewerUams = propertyUams.filter(uam => uam.energy_type_name == "SEWER_WATER")
        if (sewerUams.length) {
            sewerUamIds = new Set(sewerUams.map(uam => uam.uam_id))
        }
    }

    var propertyUamIds = propertyUams.map(pair => pair.uam_id )
    console.log("propertyUamIds", propertyUamIds)

    // join metadata in here
    let query = db("monthly_consumption_details").whereIn('utility_account_meter_id', propertyUamIds )
    const keys = Object.keys(params);
    keys.forEach(key => {
        let comparator = "=";
        let value = params[key];
        if (["<", ">"].includes(value[0])) {
            comparator = value[0]
            value = value.slice(1)
        } else if (value[0] === "=") {
            value = value.slice(1)
        }
        if (key.includes("date")) {
            value = new Date(value).toISOString();
        }

        query = query.andWhere(key, comparator, value)
    })

    summableMcdCols.forEach(col => {
        if (col === "gallons as gallons" && sewerUamIds.size) {
            query = query.sum({gallons: db.raw(`CASE WHEN utility_account_meter_id IN (${[...sewerUamIds].join(", ")}) THEN 0 ELSE gallons END`)});
        } else {
            query = query.sum(col);
        }
    })
    query = attachMcdBooleans(query)
    query = query.max("demand_consumption as demand_consumption")

    
    property.property_aggregated_monthly_data = await query.groupBy("effective_month").select("effective_month")

    property.property_aggregated_monthly_data = property.property_aggregated_monthly_data.map(mcd => {
        if (mode == 'water' && sewerUamIds.has(mcd.utility_account_meter_id)) {
            console.log("setting gallons to 0 on mcd", mcd)
            mcd.gallons = 0
        }


        return formatForApi({
            property_id: property.id,
            ep_object_type: "MonthlyConsumptionData",
            total_cost: Math.round(APPLIED_COST_BUCKETS.reduce((acc, val) => acc + +mcd[val],0) * 100) / 100,
            ...mcd 
        })
    })
    
    return formatForApi(property)
    } catch(err) {
        console.log(err)
    }
    
}

async function searchMcdByEnergyType(params) {
    try {
    const {property_id, energy_type_name} = params
    delete params.property_id
    delete params.company_id
    delete params.energy_type_name
    let property = await getResponseProperty(property_id)

    const idPairs = await db("properties as p").where({"p.id": property.id})
    .join("utility_meters as um", "um.property_id", "p.id")
    .join("utility_account_meters as uam", "uam.utility_meter_id", "um.id")
    .select("uam.id as uam_id", "p.id as property_id")
    var propertyUams = idPairs.map(pair => pair.uam_id )

    // join metadata in here
    let query = db("monthly_consumption_details as mcd").whereIn('utility_account_meter_id', propertyUams )
    const keys = Object.keys(params);
    keys.forEach(key => {
        let comparator = "=";
        let value = params[key];
        if (["<", ">"].includes(value[0])) {
            comparator = value[0]
            value = value.slice(1)
        } else if (value[0] === "=") {
            value = value.slice(1)
        }
        if (key.includes("date")) {
            value = new Date(value).toISOString();
        }

        query = query.andWhere(key, comparator, value)
    })

    summableMcdCols.forEach(col => {
        query = query.sum(col)
    })
    query = attachMcdBooleans(query)
    query = query.max("demand_consumption as demand_consumption")

    if (energy_type_name) {
        query = query.where({"et.name": energy_type_name})
    }

    property.energy_type_aggregated_monthly_data = 
    await query.join("utility_account_meters as uam", "uam.id", "mcd.utility_account_meter_id")
    .join("utility_meters as um", "um.id", "uam.utility_meter_id")
    .join("energy_types as et", "et.id", "um.energy_type_id")
    .groupBy("effective_month", "et.id")
    .select("effective_month", "et.name as energy_type")

    property.energy_type_aggregated_monthly_data = property.energy_type_aggregated_monthly_data.map(mcd => {
        return formatForApi({
            property_id,
            ep_object_type: "MonthlyConsumptionData",
            total_cost: Math.round(APPLIED_COST_BUCKETS.reduce((acc, val) => acc + +mcd[val],0) * 100) / 100,
            ...mcd 
        })
    })

    
    
    return formatForApi(property)
    } catch(err) {
        console.log(err)
    }
    
}

async function getEPFormInfo() {
    try {
        const utility_companies = await UtilityCompanies.getAll()
        const heating_energy_types = await db("energy_types").where({heating: true})
        const cooling_energy_types = await db("energy_types").where({cooling: true})
        const primary_construction_types = await db("building_primary_construction_types")
        const primary_use_types = await db("primary_uses")
        return {utility_companies, cooling_energy_types: cooling_energy_types.slice(0,2), heating_energy_types, primary_construction_types, primary_use_types}
    } catch (err) {
        console.log(err)
        return
    }

}

async function getPropertyEnergyTypes(property_id, options={}) {
    query = db("energy_types as et")
    .distinct("et.*")
    .join("utility_meters as um", "et.id", "um.energy_type_id")
    .join("properties as p", "p.id", "um.property_id")
    .where({"p.id": property_id})

    if (options.filters) {
        query = query.where(filters)
    }

    return query;
}

async function getPropertyUams(property_id, options={}) {
    return db("properties as p").where("p.id", "=", property_id)
        .join("utility_meters as um", "um.property_id", "p.id")
        .join("utility_account_meters as uam", "uam.utility_meter_id", "um.id")
        .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
        .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
        .join("energy_types as et", "et.id", "um.energy_type_id")
        .join("energy_type_measurement_units as etmu", "etmu.id", "uam.expected_measurement_unit_id")
        .select("uam.*", "etmu.id as measurement_unit_id", "etmu.display_name as measurement_unit_name", "et.display_name as energy_type_display_name", "et.id as energy_type_id", "ua.acct_num", "uc.name as utility_company_name", "et.water")
        .orderBy([
            { column: 'et.id', order: 'asc' },
            { column: 'uc.name', order: 'asc' },
            { column: 'ua.acct_num', order: 'asc' },
            { column: 'um.meter_num', order: 'asc' }
        ])
}

async function updateMetadata(property_id, newMetadata) {
    try {
        const newMetadataString = JSON.stringify(newMetadata)
        await db("properties").where({id: property_id}).update({metadata: newMetadataString})
        return getResponseProperty(property_id)
    } catch (e) {
        console.log(e)
    }
}

function getMeasurementUnit(filter) {
    return db("properties as p")
        .join("property_metrics_settings as pms", "pms.property_id", "p.id")
        .join("energy_types as et", "et.id", "pms.energy_type_id")
        .join("energy_type_measurement_units as etmu", "etmu.id", "pms.measurement_unit_id")
        .join("etmu_kbtu_multipliers as etmuk", "etmuk.energy_type_measurement_unit_id", "etmu.id")
        .where(filter)
        .select("etmu.*", "etmuk.multiplier as kbtu_multiplier")
        .first()
}

const removeHistoricalEstimates = mcds => dropWhile(mcds, mcd => mcd.estimated);

async function getYearOverYearChartData(params={}) {
    try {
        let {property_id, fy_start_month, energy_type_name,company_id} = params;
        console.log("energy_type_name", energy_type_name)
        let water;

        let defaultStartMonth;
        if (company_id) {
            const company = await db("companies").where({id: company_id}).first()
            defaultStartMonth = company.fy_start_month - 1 // converting from ruby date to js
        }

        let property = await find(property_id)
        fy_start_month = +(fy_start_month || defaultStartMonth || 0)

        effectiveMonthFilter = property.cutoff_date ? {effective_month: `<${property.cutoff_date.toISOString().slice(0,10)}`} : null
        
        let mcds, measurement_unit;
        if (energy_type_name == "all-costs") {
            mcds = await searchMcdByProperty({property_id, ...effectiveMonthFilter})
        }
        else if (energy_type_name == "all-energy") {
            mcds = await searchMcdByProperty({property_id, ...effectiveMonthFilter, mode: "kbtu"}) 
        } else if (energy_type_name == 'all-water') {
            water = true
            mcds = await searchMcdByProperty({property_id, ...effectiveMonthFilter, mode: "water"})
        } else if (energy_type_name == "all-materials") {
            mcds = await searchMcdByProperty({property_id, ...effectiveMonthFilter, mode: "materials"}) 
        } 
        
        else if(/utility\-account\-meter/.test(energy_type_name)) {
            console.log("Getting uam")
            let uam_id = energy_type_name.split("-").pop()
            mcds = await UtilityAccountMeter.getMonthly(uam_id)
            if (/water/.test(energy_type_name)) {
                console.log("I see this is water we're dealing with...")
                water = true
            } else {
                measurement_unit = await UtilityAccountMeter.getMeasurementUnit(uam_id)
            }
        } else if (/water/i.test(energy_type_name)) {
            water = true
            mcds = await searchMcdByEnergyType({property_id, energy_type_name, ...effectiveMonthFilter, })
        } 
        
        else if (energy_type_name) {
            mcds = await searchMcdByEnergyType({property_id, energy_type_name, ...effectiveMonthFilter})
            measurement_unit = await getMeasurementUnit({property_id, "et.name": energy_type_name})
            console.log("got a measurement unit", measurement_unit)
        } 
        mcds = mcds.property_aggregated_monthly_data || mcds.energy_type_aggregated_monthly_data || mcds.monthly_meter_data
        mcds = removeHistoricalEstimates(mcds)
        
        let groupedMcds = groupBy(mcds, mcd => getFiscalYear(mcd.effective_month, fy_start_month));

        const energyTypes = await getPropertyEnergyTypes(property_id)
        const utilityAccountMeters = await getPropertyUams(property_id)
    
        for (let year in groupedMcds) {
            const months = getFiscalYearMonths(fy_start_month, +year)
            const existingMonths = groupedMcds[year].map(mcd => mcd.effective_month.toISOString().slice(0, 7));
            months.forEach((month, index) => {
                const monthStr = month.toISOString().slice(0, 7);
                if (!existingMonths.includes(monthStr)) {
                    groupedMcds[year].push({
                        effective_month: new Date(month.getFullYear(), month.getMonth(), 1),
                        total_cost: null,
                        distribution_kbtus: null,
                        gallons: null
                    });
                }
            });
            groupedMcds[year] = groupedMcds[year].sort((a, b) => a.effective_month - b.effective_month);
            // console.log("Sorted groupedMcds for ", year, ": ", groupedMcds[year])
        }
        let summedMcds = {};
        mcds.forEach(mcd => {
            let year = getFiscalYear(mcd.effective_month, fy_start_month);
            summedMcds[year] = summedMcds[year] || Array.from({length: 12}, () => ({total_cost: null, distribution_kbtus: null, gallons: null}));
            let month = mcd.effective_month.getMonth();
            let fy_month = (month - fy_start_month + 12) % 12;
            const prevMonthValues = summedMcds[year][fy_month-1] || {total_cost: 0, distribution_kbtus: 0, gallons: 0};
            summedMcds[year][fy_month] = {
                effective_month: mcd.effective_month,
                total_cost: prevMonthValues.total_cost + mcd.total_cost,
                distribution_kbtus: prevMonthValues.distribution_kbtus + mcd.distribution_kbtus,
                gallons: prevMonthValues.gallons + mcd.gallons
            };
        });

        const formatMcds = (mcds) => Object.entries(mcds).map(([year, months]) => ({
            year,
            data: months.map((month) => ({
                month: month.effective_month,
                total_cost: month.total_cost,
                distribution_kbtus: month.distribution_kbtus,
                gallons: month.gallons,
                usage_cost_per_unit: (!month.distribution_kbtus && !month.supply_kbtus)
                            ? null
                            : month.usage_cost / (month.distribution_kbtus || month.supply_kbtus)
            }))
        }));

        summedMcds = formatMcds(summedMcds);
        groupedMcds = formatMcds(groupedMcds);

        const applyMultiplier = (n, measurementUnit) => {
            if (n == null ||!measurementUnit || !measurementUnit.kbtu_multiplier) return n

            return n / measurementUnit.kbtu_multiplier

        }

        const colorOffset = 17

        const createDatasets = (data, type, measurementUnit, title) => data.map((year, idx) => {
            return {
                title,
                label: `${year.year}`,
                year: +year.year,
                data: year.data.map(mcd => mcd[type]).map(v => applyMultiplier(v, measurementUnit)),
                borderColor: epColors[(+year.year - colorOffset) % epColors.length],
                backgroundColor: epColors[(+year.year - colorOffset) % epColors.length],
                measurementUnit: measurementUnit == "$" 
                    ? "$" 
                    : measurementUnit 
                        ? measurementUnit.display_name 
                        : water ? "gallons" : "kbtus"
            }
        })

        const actualCostDatasets = createDatasets(groupedMcds, 'total_cost', "$", "Monthly Cost");
        const actualCostPerUnitDatasets = createDatasets(groupedMcds, 'usage_cost_per_unit', "$");
        const actualUsageDatasets = createDatasets(groupedMcds, water ? 'gallons' : 'distribution_kbtus', water ? null : measurement_unit, "Monthly Usage");
        const cumulativeCostDatasets = createDatasets(summedMcds, 'total_cost', "$", "Yearly Running Total Cost");
        const cumulativeUsageDatasets = createDatasets(summedMcds, water ? 'gallons' : 'distribution_kbtus', water ? null : measurement_unit, "Yearly Running Total Usage");
        
        const labels = []
        for (let i = 0 ; i < 12 ; i++) {
            labels.push(getMonthName(fy_start_month + i))
        }

        return {
            labels,
            actualCostDatasets,
            actualUsageDatasets,
            cumulativeCostDatasets,
            cumulativeUsageDatasets,
            actualCostPerUnitDatasets,
            energyTypes,
            property,
            utilityAccountMeters
        } 
    } catch(e) {
        console.log(e)
    }

}


module.exports = {
    getAll,
    getById,
    search,
    getCompanyProperties,
    getVisiblePropertyIds,
    searchMcd,
    searchMcdByProperty,
    getPropertyBills,
    searchMcdByEnergyType,
    create,
    getCompanyOnboardingProperties,
    getEPFormInfo,
    getBillablePropertyCount,
    getResponseProperty,
    updateMetadata,
    getDegreeDays,
    getVisibleCompanyPropertyIds,
    getYearOverYearChartData,
    findFromIds,
    find,
    getPropertyUams
}