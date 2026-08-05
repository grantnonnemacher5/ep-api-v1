const db = require("../data/db-config")
const {getTimestamps} = require("../helpers/timeHelpers")

function create(company_id) {
    return db("token_revocations").insert({ company_id, ...getTimestamps() })
}

function findBy(filter) {
    return db("token_revocations").where(filter).orderBy("id", "desc").first()
}

module.exports = {
    create,
    findBy
}