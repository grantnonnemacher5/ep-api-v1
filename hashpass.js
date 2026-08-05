require("dotenv").config()
const bcrypt = require("bcryptjs")
const db = require("./data/db-config")

const pass = bcrypt.hashSync('api demo welcome1')

db('api_users').insert({username: "key2act", password: pass, company_id: 2221})
.then(r => console.log(r))
.catch(err => console.log(err))