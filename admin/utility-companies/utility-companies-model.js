const db = require("../../data/db-config")
const {getDaysArray} = require("../../helpers/dateHelpers")
const UtilityAccountMeter = require("../../utility-account-meters/utility-account-meter-model")

function all() {
    return db("utility_companies").whereIn('status', ["Active", "Onboarding"]).whereNull("parent_utility_company_id").orderBy("name", "asc")
}

function removeSensitiveData(r) {
    r.online_access_username = ""
    r.online_access_password = ""
}

async function accounts(utility_company_id, options={}) {

    const query = db("utility_accounts as ua")
        .where({utility_company_id})

    if (options.company_id) {
        const companyUams = await UtilityAccountMeter.getCompanyUams(options.company_id)
        const companyAccountIds = companyUams.map(uam => uam.utility_account_id)
        query.whereIn("ua.id", companyAccountIds)
    }

    const rows = await query;

    if (options.os) {
        rows.forEach(removeSensitiveData)
    }

    return rows

}

const baseUamQuery = _ => db("utility_account_meters as uam") // get supply or distribution options
    .join("utility_meters as um", "um.id", "uam.utility_meter_id")
    .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
    .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
    .join("energy_types as et", "et.id", "um.energy_type_id")
    .join("properties as p", "p.id", "um.property_id")
    .join("energy_type_measurement_units as etmu", "etmu.id", "uam.expected_measurement_unit_id")
    .whereNot({"uam.status": "Delete"})
    .whereNotExists(
        db("utility_account_meters as uam2")
            .select(1)
            .whereRaw("uam2.slave_account_meter_id = uam.id")
        )
    .orderBy("et.id")
    .select("uam.*", "um.meter_num as um_meter_num", 
    "um.premise_num", "um.id as utility_meter_id", 
    "ua.id as utility_account_id", "ua.acct_num", "ua.delivery_method", "ua.delivery_name", "ua.delivery_email", "ua.third_party_eligible",
    "ua.online_access_username", "ua.online_access_password", "ua.online_access_url", 
    "et.display_name", "et.id as energy_type_id", "uam.updated_at", "uam.last_data_updated_at",
    "p.name as property_name", "p.id as property_id", 
    "uc.name as utility_company_name", "uc.id as utility_company_id", "etmu.display_name as measurement_unit_name", "uam.association_type")

const statusOrder = {
    'Active': 1,
    'Onboarding': 2,
    'Inactive': 3,
    'Static': 4,
    'Other': 5 
};

 const sortByStatus = (a, b) => {
    const orderA = statusOrder[a.status] || 5;
    const orderB = statusOrder[b.status] || 5;
    
    return orderA - orderB;
}

async function uams(utility_account_id, options={}) {

    const  uamRowQuery = options.utility_account_meter_id ? baseUamQuery().where({"uam.id": options.utility_account_meter_id }) : baseUamQuery().where({utility_account_id}) 

    console.log("uamRowQuery", uamRowQuery.toSQL())

    if (options.company_id) {
        const companyUams = await UtilityAccountMeter.getCompanyUams(options.company_id)
        const companyUamIds = companyUams.map(uam => uam.uam_id)
        uamRowQuery.whereIn("uam.id", companyUamIds)
    }

    const uamRows = await uamRowQuery;

    console.log("uamRows", uamRows)

    if (uamRows.length && !options.utility_account_meter_id) {
        const associatedAccounts = await baseUamQuery().whereIn("utility_meter_id", uamRows.map(r => r.utility_meter_id)).where("uam.id", "NOT IN", uamRows.map(uam => uam.id)).where("uam.status", "IN", ["Active", "Onboarding"])
        console.log("associatedAccounts", associatedAccounts)
        uamRows.push(...associatedAccounts)
    }
                    
    const uamNotes = await db("utility_account_meter_notes").whereIn("utility_account_meter_id", uamRows.map(r => r.id))
    uamRows.forEach(r => r.notes = [])
    for (let i in uamNotes) {
        let note = uamNotes[i]
        uamRows.find(r => r.id == note.utility_account_meter_id).notes.push(note)
    }

    if (options.os) {
        uamRows.forEach(removeSensitiveData)
    }

    if (options.include_bills && options.start_date && options.end_date && uamRows.length < 10 ) {
        options.ignore_source_bills = true;
        for (let uam of uamRows) {
            console.log("Getting bills for UAM ", uam.id)
            uam.bills = (await UtilityAccountMeter.getBills(uam.id, options)).bills
            .filter(b => 
                (b.end_date > options.start_date && b.end_date < options.end_date) ||
                (b.start_date > options.start_date && b.start_date < options.end_date)
            )
            .sort((a,b) => b.start_date < a.start_date ? 1 : -1)
            uam.calendar_data = buildCalendarDataArray(uam.bills, options)
        }
    }

    const scaffold = await getScaffold(utility_account_id)
    return {uams: uamRows.sort(sortByStatus), scaffold}
}

function buildCalendarDataArray(bills, options = {}) {
    bills = bills.sort((a, b) => a.end_date - b.end_date);
    let { start_date, end_date } = options;
    
    // Cap end_date at 2 years (730 days) after start_date
    const start = new Date(start_date);
    const twoYearsLater = new Date(start.getTime() + (730 * 24 * 60 * 60 * 1000)); // 730 days in ms
    const end = new Date(end_date);
    if (end > twoYearsLater) {
        end_date = twoYearsLater.toISOString().split('T')[0]; // Format as YYYY-MM-DD
    }
    
    const allDays = getDaysArray(start_date, end_date);
    const calendarDays = allDays.map(day => ({
        id: "No Data",
        date: day,
        class: `no-data`
    }));
    
    for (let i = 0; i < bills.length; i++) {
        const bill = bills[i];
        const daysArray = getDaysArray(bill.start_date, bill.end_date);
        calendarDays.push(
            ...daysArray.map(day => ({
                id: bill.id,
                start_date: bill.start_date,
                end_date: bill.end_date,
                date: day,
                class: `saved-data-${i % 2}`,
                link: `${process.env.RAILS_URL.replace("/api", "")}/admin/utility_accounts/${bill.utility_account_id}/utility_bills/new?edit_bill_id=${bill.id}`
            }))
        );
    }

    return calendarDays;
}

function rebuildForScaffold(li, nextDay) {
    const newLi = {}
    const {utility_charge_type_id, utility_usage_type_id, utility_account_meter_id} = li
    newLi.id = Date.now() + Math.round(Math.random() * 1000000)
    newLi.start_date = nextDay
    newLi.end_date = null
    newLi.utility_charge_type_id = utility_charge_type_id
    newLi.utility_usage_type_id = utility_usage_type_id
    newLi.utility_account_meter_id = utility_account_meter_id
    newLi.description = ""
    newLi.applicable = true
    return newLi
}

async function getScaffold(utility_account_id) {
    const utilityBill = await db("utility_bills as ub")
    .where({utility_account_id, archived: false})
    .orderBy("invoice_date", "desc").first()
    if (utilityBill) {
        const scaffold = {}
        const utility_bill_id = utilityBill.id
        scaffold.charges = await db("utility_charges").where({utility_bill_id})
        scaffold.usages = await db("utility_usages").where({utility_bill_id})
        const endDates = [...scaffold.charges, ...scaffold.usages].map(li => new Date(li.end_date))
        const latestDate = new Date(Math.max(...endDates));
        const nextDay = new Date(latestDate);
        nextDay.setDate(nextDay.getDate() + 1);
        scaffold.charges = scaffold.charges.map(c => rebuildForScaffold(c, nextDay))
        scaffold.usages = scaffold.usages.map(u => rebuildForScaffold(u, nextDay))
        scaffold.start_date = nextDay
        scaffold.end_date = null
        return scaffold
    }

    return null

}




module.exports = {
    all,
    accounts,
    uams,
    getScaffold,
    buildCalendarDataArray
}