const db = require("../../data/db-config")
const {getTimestamps} = require("../../helpers/timeHelpers")
module.exports = {
    getAll,
    create,
    update,
    archive
}

function getAll() {
    return db("utility_email_templates").where({"archived": false})
}

async function create(template) {
    const [id] = await db("utility_email_templates").insert(template)
    return db("utility_email_templates").where({id}).first()
}

async function update(template_id, new_template) {

    try {
        await db("utility_email_templates").where({id: template_id}).update({...new_template, ...getTimestamps()})
        return getAll()
    } catch(e) { console.log(e)}
}

async function archive(template_id) {
    try {

        const id = await db("utility_email_templates").where({id: template_id}).update({"archived": true})
        return db("utility_email_templates").where({id: template_id}).first()
    } catch(e) { console.log(e)}
}