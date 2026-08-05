const db = require("../../data/db-config")

function create(meter) {
  return db("gpt_meters").insert(meter)
}

module.exports = {
  create
}