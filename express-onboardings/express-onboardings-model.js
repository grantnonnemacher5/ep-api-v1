const db = require("../data/db-config")

function list() {
  return db("express_onboardings")
}

async function create(creds) {
  const [newId] = await  db("express_onboardings").insert(creds)

  return db("express_onboardings").where({id: newId})
}




module.exports = {
  list,
  create
}