var chargebee = require("chargebee");
chargebee.configure({
  site: `energyprint${process.env.NODE_ENV == 'production' ? '' : '-test'}`,
  api_key: process.env.CHARGEBEE_API_KEY || "test_41r6D0MXuFqywPM13t65NsMWFXRcdM9aO"
})

module.exports = chargebee;