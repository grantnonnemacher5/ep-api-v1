require("dotenv").config()

const {getPropertyBills} = require("./properties/properties-model")

getPropertyBills(6064, params={})
    .then(console.log)
    .catch(console.error)