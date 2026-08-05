require ("dotenv").config()
const axios = require("axios")
const moment = require("moment")
const {getTimestamps} = require("../../helpers/timeHelpers")
const db = require("../../data/db-config")
URL_REGEX = /(@*)((http|ftp|https):\/\/)*([\w_-]+(?:(?:\.[\w_-]+)+))([\w.,@?^=%&:\/~+#-]*[\w@?^=%&\/~+#-])/ig
BOOLS = {
    auth_req: "Authorization Required For Ongoing Data",
    reqs_3p: "3rd Party Restrictions",
    works_with_3p: "Works with 3rd Parties",
    fees: "Fees for Data Requests Restrictions",
    does_not_charge_fees: "Does Not Charge Fees"
}
var countryConversions = {
    "US Virgin Islands": "VI",
    "Trinidad & Tobago": "CTT",
    "Grenada": "GD",
    "Bahamas": "BS",
    "Mexico": "MX",
    "Dubai": "DU",
    "Abu Dhabi": "AD",
}

async function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
 }

async function insertEpData(acc) {
    try {

        serviceAreas = await db("service_areas")
        const timestamps = getTimestamps()
        const uc = await db("utility_companies as uc")
        .where({id: acc.utility_company_id})
        .first()
        
        if (!uc) return

        const detail = await db("utility_details")
        .where({utility_company_id: uc.id})
        .first()
        
        if (detail) {
            console.log("Detail exists:", detail)
            return
        }
        
        
        // new company info

        let altUrl = ""
        let note = (acc["Historical Data Notes"] || "") + " " + (acc["Notes (Migrated)"] || "") + " " + (acc["Ongoing Data Notes"] || "")
        if (note.trim()) {
            const matches = note.match(URL_REGEX)
            if (matches) {
                altUrl = matches.filter(str => !str.includes("@") && !/^[0-9.]+$/.test(str) && str != acc.accountUrl )[0] || ""
            }
        }
        const companyFieldsToUpdate = {
            url: acc.accountUrl || "",
            alt_url: altUrl, 
            does_not_work_with_third_parties: acc[BOOLS.reqs_3p] && acc[BOOLS.reqs_3p][0] != BOOLS.works_with_3p ? true : false,
            fees_for_data_requests: acc[BOOLS.fees] && acc[BOOLS.fees][0] != BOOLS.does_not_charge_fees ? true : false,
            updated_at: new Date()
        }
        await db("utility_companies").where({id: uc.id}).update(companyFieldsToUpdate)
        
        // new detail info
        const newDetail = {
            
            master_username: acc["Master Username"] || "",
            master_password: acc["Master Password"] || "",
            months_of_data_available: acc["Months of Utility Data Available"] || "",
            utility_company_id: uc.id,
            // ONLINE ACCESS SETUP REQUIREMENTS
            recent_invoice_information: acc["Online Access Setup Requirements"] && acc["Online Access Setup Requirements"].includes("Recent invoice information") ? true : false,
            current_invoice_charges: acc["Online Access Setup Requirements"] && acc["Online Access Setup Requirements"].includes("Current invoice charges") ? true : false,
            tax_id_number: acc["Online Access Setup Requirements"] && acc["Online Access Setup Requirements"].includes("Tax ID number") ? true : false,
            account_phone_number: acc["Online Access Setup Requirements"] && acc["Online Access Setup Requirements"].includes("Account phone number") ? true : false,
            customer_service_set_up: acc["Online Access Setup Requirements"] && acc["Online Access Setup Requirements"].includes("Customer service must set up") ? true : false,
            // ONLINE ACCESS EXCLUSIONS
            disables_mailed_invoices: acc["Online Access Exclusions"] && acc["Online Access Exclusions"].includes("Disables mailed invoices") ? true : false,
            provides_summary_only: acc["Online Access Exclusions"] && acc["Online Access Exclusions"].includes("Provides only billing summary") ? true : false,
            most_recent_invoice_only: acc["Online Access Exclusions"] && acc["Online Access Exclusions"].includes("Provides only most recent invoice") ? true : false,
            only_in_specific_states: acc["Online Access Exclusions"] && acc["Online Access Exclusions"].includes("Available only in specific states/regions") ? true : false,
            online_access_restrictions: acc["Online Access Exclusions"] && acc["Online Access Exclusions"].includes("Online access restrictions (view Historical Data Notes for details)") ? true : false,
            // HISTORICAL DATA METHODS
            hdm_online: acc["Historical Data Method"] && acc["Historical Data Method"].includes("Online") ? true : false,
            hdm_email: acc["Historical Data Method"] && acc["Historical Data Method"].includes("Email") ? true : false,
            hdm_fax: acc["Historical Data Method"] && acc["Historical Data Method"].includes("Fax") ? true : false,
            hdm_mail: acc["Historical Data Method"] && acc["Historical Data Method"].includes("Mail") ? true : false,
            hdm_phone: acc["Historical Data Method"] && acc["Historical Data Method"].includes("Phone") ? true : false,
            hdm_customer: acc["Historical Data Method"] && acc["Historical Data Method"].includes("Customer") ? true : false,
            // PRIMARY ONGOING METHOD
            primary_ongoing_data_method: acc["Primary Ongoing Data Method"] || "",
            // ALTERNATE ONGOING DATA METHODS
            adm_online: acc["Alternate Ongoing Data Method"] && acc["Alternate Ongoing Data Method"].includes("Online") ? true : false,
            adm_auto_email: acc["Alternate Ongoing Data Method"] && acc["Alternate Ongoing Data Method"].includes("Auto Emailed") ? true : false,
            adm_auto_mail: acc["Alternate Ongoing Data Method"] && acc["Alternate Ongoing Data Method"].includes("Auto Mailed") ? true : false,
            adm_req_email: acc["Alternate Ongoing Data Method"] && acc["Alternate Ongoing Data Method"].includes("Request Email") ? true : false, 
            adm_req_fax: acc["Alternate Ongoing Data Method"] && acc["Alternate Ongoing Data Method"].includes("Request Fax") ? true : false,
            adm_req_customer: acc["Alternate Ongoing Data Method"] && acc["Alternate Ongoing Data Method"].includes("Request Customer") ? true : false,
            energyprint_notes: acc["EnergyPrint Notes (Add to Energy Source)"] || "",
            ...timestamps,
        }
        await db("utility_details").insert(newDetail)
        
        
        // Transform and save contacts
        for (let i in acc.contacts) {
            // utility_company_id, first_name, last_name, title, email, phone_number, fax_number, created_at, updated_at
            const contact = acc.contacts[i]
            const newContact = {
                utility_company_id: uc.id,
                first_name: contact.firstName || "",
                last_name: contact.lastName || "",
                phone_number: contact.phone || acc["Phone Number"] || "",
                email: contact.email || "",
                fax_number: acc.Fax || "",
                title: contact.jobTitle || "",
                ...timestamps
            }
            await db("utility_contacts").insert(newContact)
        }
        if (!acc.contacts.length || acc["Phone Number"] && !acc.contacts.map(c => c.phone.replace(/[-\(\)\s]/ig, "")).includes(acc["Phone Number"].replace(/[-\(\)\s]/ig, ""))) {
            const newContact = {
                utility_company_id: uc.id,
                first_name: "Customer",
                last_name: "Service",
                phone_number: acc["Phone Number"] || "",
                email: "",
                fax_number: acc.Fax || "",
                title: "",
                ...timestamps
            }
            const contacts = await db("utility_contacts").where({utility_company_id: uc.id})
            if (!contacts.map(c => c.phone_number.replace(/[-\(\)\s]/ig, "")).includes((acc["Phone Number"] || "").replace(/[-\(\)\s]/ig, ""))) {
                await db("utility_contacts").insert(newContact)
            }
        }
        
        // generate notes
        if (acc["Description"]) {
            const note = acc["Description"]
            const newNote = {
                content: note.trim(),
                created_by_user_id: 0,
                utility_company_id: uc.id,
                ...getTimestamps(),
            }
            await db("utility_notes").insert(newNote)
        }
        if (acc["Ongoing Data Notes"]) {
            const notes = acc["Ongoing Data Notes"].split("\n\n").filter(str => str.trim())
            for (let i in notes) {
                const note = notes[i]
                const newNote = {
                    content: note.trim(),
                    created_by_user_id: 0,
                    utility_company_id: uc.id,
                    ...getTimestamps(),
                }
                await db("utility_notes").insert(newNote)
            }
        }
        if (acc["Historical Data Notes"]) {
            const notes = acc["Historical Data Notes"].split("\n\n").filter(str => str.trim())
            if ( acc["Historical Data Notes"] != acc["Ongoing Data Notes"] ) {
                for (let i in notes) {
                    const note = notes[i]

                    const newNote = {
                        content: note.trim(),
                        created_by_user_id: 0,
                        utility_company_id: uc.id,
                        ...getTimestamps(),
                    }
                    await db("utility_notes").insert(newNote)
                }
            }
        }
        if (acc["Notes (Migrated)"] && !acc["Notes (Migrated)"].includes("City website:")) {
            const newNote = {
                content: acc["Notes (Migrated)"],
                created_by_user_id: 0,
                utility_company_id: uc.id,
                ...getTimestamps(),
            }
            await db("utility_notes").insert(newNote)
        }

        // todo: Service areas
        if (acc["Service Area"]) {

            if (acc["Service Area"][0].split(";").length > 1) {
                acc["Service Area"] = acc["Service Area"][0].split(";")
            }
            for (let i in acc["Service Area"]) {
                let serviceArea = acc["Service Area"][i]
                if (countryConversions[serviceArea]) {
                    serviceArea = countryConversions[serviceArea]
                }
                let savedArea = serviceAreas.find(sa => sa.state_code == serviceArea)
                if (savedArea) {
                    const ud = await db("utility_details").where({utility_company_id: uc.id}).first()
                    await db("utility_details_service_areas").insert({
                        ...getTimestamps(),
                        service_area_id: savedArea.id,
                        utility_detail_id: ud.id
                    })
                } else {
                    console.log(`|${acc["Service Area"][i]}|`)
                }
            }
        }
        
    } catch (e) {
        console.log(e)
    }        
}

    async function getAllAccounts() {
        const accounts = []
        let newAccounts = []
    let offset = 0 
    while (newAccounts.length || offset === 0) {
        console.log('fetching accounts')
        const AC_URL = `http://energyprint63678.api-us1.com/api/3/accounts/?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05&limit=100&offset=${offset}`
        offset += 100

        newAccounts = (await axios.get(AC_URL)).data.accounts
        newAccounts.forEach(n => delete n.links)
        accounts.push(...newAccounts)
        console.log(accounts)
        await new Promise(r => setTimeout(r, 2000));
        
    }
    return accounts
}

async function getAccountContacts(acc) {
    const CONTACTS_URL = `http://energyprint63678.api-us1.com/api/3/accountContacts/?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05&limit=100&filters\[account\]=${acc.id}`
    const accountAssocs = (await axios.get(CONTACTS_URL)).data.accountContacts
    console.log(accountAssocs)
    acc.contacts = []
    for (let i in accountAssocs) {
        const assoc = accountAssocs[i]
        await sleep(1000)
        const contact = await axios.get(assoc.links.contact + "?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05")
        console.log(contact.data.contact)
        acc.contacts.push({...contact.data.contact, jobTitle: assoc.jobTitle || ""})
    }
    return acc    
}

async function attachAccountDetails(acc) {
    const FIELDS_URL = `http://energyprint63678.api-us1.com/api/3/accountCustomFieldMeta/?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05&limit=100&filters\[customerAccountId\]=${acc.id}`
    const accountFields = (await axios.get(FIELDS_URL)).data.accountCustomFieldMeta
    const VALUES_URL = `http://energyprint63678.api-us1.com/api/3/accountCustomFieldData/?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05&limit=100&filters\[customerAccountId\]=${acc.id}`
    const accountFieldValues = (await axios.get(VALUES_URL)).data.accountCustomFieldData
    accountFields.forEach(f => {
        const value = accountFieldValues.find(v => v.customFieldId == f.id)
        if (value) {
            acc[f.fieldLabel] = value.fieldValue
        }
    })
    return acc
}


async function getAllDeals() {
    const deals = []
    let newDeals = []
    let offset = 0 
    while (newDeals.length || offset === 0) {
        const AC_URL = `http://energyprint63678.api-us1.com/api/3/deals/?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05&limit=100&offset=${offset}`
        offset += 100
        newDeals = (await axios.get(AC_URL)).data.deals
        newDeals.forEach(n => delete n.links)
        deals.push(...newDeals)
        await new Promise(r => setTimeout(r, 2000));

    }
    return deals
}
async function getAllTasks() {
    const tasks = []
    let newTasks = []
    let offset = 0 
    while (newTasks.length || offset === 0) {
        const AC_URL = `http://energyprint63678.api-us1.com/api/3/dealTasks/?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05&limit=100&offset=${offset}`
        offset += 100
        newTasks = (await axios.get(AC_URL)).data.dealTasks
        newTasks.forEach(n => delete n.links)
        tasks.push(...newTasks)
        await new Promise(r => setTimeout(r, 2000));

    }
    return tasks
}
async function getAllContacts() {
    const contacts = []
    let newContacts = []
    let offset = 0 
    while (newContacts.length || offset === 0) {
        const AC_URL = `http://energyprint63678.api-us1.com/api/3/contacts/?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05&limit=100&offset=${offset}`
        offset += 100
        newContacts = (await axios.get(AC_URL)).data.contacts
        // newContacts.forEach(n => delete n.links)
        contacts.push(...newContacts)
        await new Promise(r => setTimeout(r, 2000));
        
    }
    return contacts
}
async function getAllActivities() {
    
    const activities = []
    let newActivities = []
    let offset = 0 
    while (newActivities.length || offset === 0) {
            try {
            console.log("one")
            const AC_URL = `http://energyprint63678.api-us1.com/api/3/activities/?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05&limit=100&offset=${offset}`
            offset += 100
            newActivities = (await axios.get(AC_URL)).data.activities
            // newActivities.forEach(n => delete n.links)
            activities.push(...newActivities)
            await new Promise(r => setTimeout(r, 2000));
        } catch(e) {
            console.log(e)
        }
            
        }
        return activities
}

async function getContactAccount(contactId) {
    const AC_URL = `http://energyprint63678.api-us1.com/api/3/contacts/${contactId}/accountContacts?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05`
    const r = await axios.get(AC_URL)
    // console.log(r.data)
    await new Promise(r => setTimeout(r, 2000));
    return r.data.accountContacts[0] ? r.data.accountContacts[0].account : null
}

module.exports = {
                    getAllDeals,
                    getAllTasks,
                    getAllAccounts,
                    getAllActivities,
                    getAllContacts,
                    getContactAccount,
                    attachAccountDetails,
                    getAccountContacts,
                    insertEpData
                }