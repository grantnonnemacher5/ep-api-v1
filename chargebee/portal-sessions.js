const db = require("../data/db-config")
const chargebee = require("../config/chargebee")
const {uuidRegex} = require("../helpers/regexHelpers")
function create(customer_id) {
  console.log("In portal-sessions.js", customer_id)
  return new Promise((resolve, reject) => {
    redirect_url = `${process.env.RAILS_URL.replace("/api", "")}/user_settings`
    chargebee.portal_session.create({
      redirect_url,
      cancel_url: redirect_url,
      customer: {
        id: `ep-company-${customer_id}`
      }
    }).request(function(error,result) {
      error ? reject(error) : resolve(result)
    });
  });
}

async function getCollectNowLink(id) {
  if (uuidRegex.test(id)) {
    const company = await db("companies").where({uuid: id}).first()
    if (company) {
      id = `ep-company-${company.id}`
    }
  }
  return new Promise((resolve, reject) => {
    var chargebee = require("chargebee");
    chargebee.hosted_page.collect_now({
      customer: {
        id
      },
    }).request(function(error,result) {
      error ? reject(error) : resolve(result)
    });
  })
}


module.exports = {
  create,
  getCollectNowLink
}