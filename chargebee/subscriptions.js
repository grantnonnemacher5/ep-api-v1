const chargebee = require("../config/chargebee")
const db = require("../data/db-config")
function list(params) {
  return new Promise((resolve, reject) => {
      chargebee.subscription.list(params).request(function(error,result) {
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

async function buildSubscription(params) {
  let {company, cost_map, history_months, billing_property_group, shipping_address, multiple_companies} = params
  if (company.company) company = company.company
  if (billing_property_group && billing_property_group.billing_property_group) billing_property_group = billing_property_group.billing_property_group
  try {

    const contract = await db("company_contracts")
    .where({company_id: company.id, use_chargebee: true})
    .orderBy("sign_date", "DESC")
    .orderBy("created_at", "DESC")
    .first()
    if (!contract) return
    console.log(contract)
    const billingCadence = contract.billing_cadence
    console.log(history_months)
    const chargeItems = history_months 
                                ? [{item_price_id: "Historical-Import-USD", quantity: history_months}] 
                                : []
    
    if (cost_map["Additional Meters"] && contract.per_additional_meter) {
      chargeItems.push({
        item_price_id: `Additional-Meters-USD-${billingCadence}`,
        quantity: cost_map["Additional Meters"],
        unit_price: contract.per_additional_meter * 100
      })
    }
    delete cost_map["Additional Meters"]

    const subscription_items = [ 
      ...chargeItems,
      { item_price_id: `Per-${contract.billing_unit}-Subscription-USD-${billingCadence}` }
    ]
    
    const tzOffset = 60 * 60 * 6

    const startDateParams = contract.start_date && new Date() < new Date(contract.start_date) // if start date is after now
                      ? {status: "future", start_date: Math.floor(new Date(contract.start_date).getTime() / 1000 ) + tzOffset }
                      : {status: "active"} 

    console.log("startDateParams", startDateParams)

    const addonType = contract.billing_unit == "Property" 
                        ? "Properties"
                        : "Meters"

    const products = Object.keys(cost_map)
    for (let i in products) {
      const product = products[i]
      const properties = cost_map[product]
      if (product && product.length) {
        console.log("product", product)
        const customAutoFetch = (product == "Auto-Fetch" && contract[`per_${product.replace(/-/g, "_").toLowerCase()}_meter`])
        
        const customPriceString = customAutoFetch ? "-Custom-Price" : ""
        console.log("customPriceString", customPriceString)

        subscription_items.push({
            item_price_id: `${product}-${addonType}${customPriceString}-USD-${billingCadence}`,
            quantity: properties.length,
            unit_price: (!customAutoFetch && product == "Auto-Fetch") 
                    ? null
                    : (contract[`per_${product.toLowerCase()}`] || contract[`per_${product.replace(/-/g, "_").toLowerCase()}_meter`]) * 100 || null
        })
      }
    }
    
    console.log(subscription_items)

    let sub = {
      customer_id: billing_property_group && !billing_property_group.default ? `ep-portfolio-${billing_property_group.id}` : `ep-company-${company.id}`,
      auto_collection: "off",
      ...startDateParams,
      subscription_items
    }

    if (!multiple_companies && billing_property_group) {
      sub.customer_id = `ep-company-${company.id}`
      sub.id = `ep-portfolio-${billing_property_group.id}`
      if (shipping_address) sub = {...sub, ...shipping_address}
    }
    console.log(sub)
    return sub
  } catch(e) {
    console.log(e)
  }
}

function create(subscription) {
  return new Promise((resolve, reject) => { 
    const cbs = chargebee.subscription;
    // see if customer has an active sub 
    const listParams = subscription.id 
    ? { 'id[is]': subscription.id } 
    : { 'customer_id[is]': subscription.customer_id }
    listParams['status[is]'] = "active"
    cbs.list(listParams).request((e,r) => {
      if (e) { reject(e)}
      const subList = r.list
      // if no active sub exists, create one
      if (!subList.length) {
        if (subscription.subscription_items.length > 1)  { // ensure it's not empty
          cbs.create_with_items(subscription.customer_id,subscription)
          .request(function(e,r) {
            e ? reject(e) : resolve(r)
          });
        } else {
          resolve(null)
        }
      } else {
        const subId = subList[0].subscription.id
        subscription.replace_items_list = true
        cbs.update_for_items(subId,subscription)
        .request(function(e,r) {
          e ? reject(e) : resolve(r)
        });
      }
    });
  });
}

function addItem(customer_id, charge) {
  // TODO: Create_or_update
  return new Promise((resolve, reject) => { 
    const cbs = chargebee.subscription;
    // see if customer has an active sub 
    cbs.list({
        'customer_id[is]': customer_id,
        'status[is]': "active"
      }).request((e,r) => {
      if (e) { reject(e)}
      const subList = r.list
      // if no active sub exists, create one
      if (subList.length) {  
        const subId = subList[0].subscription.id
        cbs.update_for_items(subId,{
          subscription_items: [
            charge
          ]
        })
        .request(function(e,r) {
          e ? reject(e) : resolve(r)
        });
      }
      resolve(null)
    });
  });
}

module.exports = {
  list,
  create,
  buildSubscription,
  addItem
}