const { getTimestamps } = require("../helpers/timeHelpers")
const db = require("../data/db-config")

function all() {
    return db("uapi_authorizations")
}

function create(auth) {
    const newAuth = buildAuthFromResponse(auth)
    return db("uapi_authorizations").insert(newAuth)
}

async function updateOrCreate(auth) {
    try {
        const newAuth = buildAuthFromResponse(auth)
        const existingAuthorization = await db("uapi_authorizations").where({uapi_auth_uid: auth.uid}).first();
        if (existingAuthorization) {
            delete newAuth.created_at
            await db("uapi_authorizations").where({uapi_auth_uid: auth.uid}).update(newAuth)
        } else {
            await create(auth)
        }
        return {success: true}
    } catch(e) {
        console.log(e)
    }
}

function buildAuthFromResponse(auth) {
    return {
        uapi_auth_uid: auth.uid, 
        uapi_customer_email: auth.customer_email,
        uapi_customer_signature_name: auth.customer_signature ? auth.customer_signature.full_name : "" ,
        uapi_nickname: auth.nickname, 
        utility: auth.utility, 
        utility_company_id: utilityCompanyMappings[auth.utility] || null, 
        ...getTimestamps()
    } 
}

const utilityCompanyMappings = {
    "ACE": 53,
    "AEPOHIO": 424,
    "BGE": 308,
    "ConEd": 62,
    "ComEd": 78,
    "DOMINION": 38,
    "EVRSRC": 155,
    "LADWP": 452,
    "NATGD": 22,
    "NVE": 97,
    "ORU": 991,
    "PG&E": 71,
    "PORTGE": 436,
    "PEPCO": 140,
    "PSEGLI": 756,
    "RMP": 729,
    "SCE": 160,
    "SDG&E": 172,
    "SMUD": 497,
    "XCEL": 4,
}

module.exports = {
    all,
    create,
    updateOrCreate
}

// db logic goes here
