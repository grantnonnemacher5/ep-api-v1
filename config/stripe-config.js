const stripe = require("stripe")
module.exports = stripe(process.env.STRIPE_SECRET_KEY || STRIPE_TEST_KEY)
