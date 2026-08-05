const { default: axios } = require("axios")
const db = require("../data/db-config")
const {blake3} = require("hash-wasm")
const {getTimestamps} = require("../helpers/timeHelpers")

module.exports = {
    getAll,
    findByCompany,
    create,
    update,
    doWebhook,
    getCompanySecret,
    resetCompanySecret,
    findBy
}

function getAll() {
    return db("webhooks").where({archived: false})
}

function findBy(filter) {
    return db("webhooks").where(filter).first()
}

function findBy(filter) {
    return db("webhooks").where(filter).first()
}

async function update(wid, changes) {
    delete changes.id
    delete changes.updated_at
    delete changes.created_at
    delete changes.company_id
    await db("webhooks").where({id: wid}).update(changes)
    return db("webhooks").where({id: wid}).first() 
}

function findByCompany(company_id) {
    return db("webhooks").where({archived: false, company_id})
}

async function getCompanySecret(company_id) {
    const company = await db("companies").where({id: company_id}).first();
    if (!company.webhook_signing_secret) {
        const newSecret = await genSecret()
        await db("companies").where({id: company_id}).update({webhook_signing_secret: newSecret})
        return {webhook_signing_secret: newSecret}
    } else {
        return {webhook_signing_secret: company.webhook_signing_secret}
    }
}

async function resetCompanySecret(company_id) {
    await db("companies").where({id: company_id}).update({webhook_signing_secret: null})
    return getCompanySecret(company_id)

}

async function create(newWebhook) {
    try {

        const webhooks = await getAll();
        if (!webhooks.length) {
            getCompanySecret(newWebhook.company_id);
        }
        newWebhook = {...newWebhook, ...getTimestamps(), active: true, archived: false}
        await db("webhooks").insert(newWebhook)

        return findByCompany(newWebhook.company_id)
    } catch(e) {
        console.log(e)
    }
}

function update(id, changes) {
    delete changes.id;
    delete changes.created_at;
    return db("webhooks").where({id}).update(changes);
}

async function sign(webhook, nonce, data={}) {
    const {webhook_signing_secret} = await db('companies').where({id: webhook.company_id}).first();
    const signature = await blake3(`${webhook_signing_secret}.${nonce}.${JSON.stringify(data)}`)
    return signature

}

async function genSecret() {
    const hash = await blake3(Date.now().toString())
    return hash.slice(-10)
}

async function doWebhook(id, data={}) {
    try {

        const webhook = await db("webhooks").where({id}).first()
        const nonce = Date.now();
        
        const {event_type, endpoint_url} = webhook
        const ep_webhook_signature = await sign(webhook, nonce, data)
        
        const payload = {
            event_type,
            nonce, 
            time: new Date(nonce).toISOString(),
            ep_webhook_signature,
            data,
        }
        // const agent = new https.Agent({  
        //     rejectUnauthorized: false
        // });
        axios.post(endpoint_url, payload)
        .then(r => console.log("Webhook complete:", r.data))
        .catch(console.error)
    } catch(e) {
        console.log(e)
    }
}