const db = require("../data/db-config")

module.exports = {
    getAll,
    getAllPublic
}

function getAll() {
    return db("utility_companies")
}

function getAllPublic() {
    return db("utility_companies").whereIn('status', ["Active", "Onboarding"]).whereNull("parent_utility_company_id").orderBy("name", "asc")
}