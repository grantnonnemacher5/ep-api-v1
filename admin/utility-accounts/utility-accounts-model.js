const db = require("../../data/db-config")

function all() {
    return db("utility_accounts")
}



module.exports = {
    all,

}