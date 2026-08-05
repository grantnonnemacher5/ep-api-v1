const chargebee = require("../config/chargebee")
const Subscription = require("./subscriptions")

function list(params) {
  return new Promise((resolve, reject) => {
      chargebee.invoice.list(params).request(function(error,result) {
          if(error){
            //handle error
            console.log(error);
            reject(error)
          }else{
            resolve(result.list)
          }
      });
  });
}

function get(invoiceId) {
  return new Promise((resolve, reject) => {
    chargebee.invoice.retrieve(invoiceId)
    .request(function(error,result) {
      error ? reject(error) : resolve(result)
    });
  })
}

function destroy(invoiceId) {
  return new Promise((resolve, reject) => {
    chargebee.invoice.delete(invoiceId).request(function(error,result) {
      error ? reject(error) : resolve(result)
    });
  })
}

async function destroyCCFees(subscription_id) {
  let invoices = await list({
    "subscription_id[is]": subscription_id
  })
  invoices = invoices.map(i => i.invoice)
  invoices = invoices.filter(i => !["paid", "voided", "not_paid"].includes(i.status) )
  console.log("INVOICES IN DESTROYCCFEES:", invoices)
  for (let i in invoices) {
    const invoice = invoices[i]
    if (invoice.line_items.length == 1 && invoice.line_items[0].entity_id == 'CC-Fee-USD') {
      await destroy(invoice.id)
    }
  }
}

function addCharge(invoiceId, chargeItem) {
  return new Promise((resolve, reject) => {
    chargebee.invoice.add_charge(invoiceId, chargeItem)
    .request(function(error,result) {
      error ? reject(error) : resolve(result)
    });
  })
}

module.exports = {
  list,
  addCharge,
  get,
  destroy,
  destroyCCFees
}