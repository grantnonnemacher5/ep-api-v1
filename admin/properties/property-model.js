const db = require("../../data/db-config")

function all() {
    return db('properties').where({'status': 'active'})
}

module.exports = {
    all
}