const router = require("express").Router()
const {inspect} = require("util")
const db = require("../data/db-config")
const {getTimestamps} = require("../helpers/timeHelpers")
const {monthDiff} = require("../helpers/dateHelpers")
const Invoice = require("./invoices")
const Subscription = require("./subscriptions")
const basicAuth = require("../middleware/basic-auth")
const Customer = require("./customers")

router.post("/payment_method_updated", basicAuth, async (req, res) => {
  return res.status(200).json({message: "Ok"})

  console.log(req.body)
  let {customer, invoice} = req.body.content

  if (!customer && invoice) {
    let {invoice} = req.body.content
    if (!invoice.line_items.find(li => li.entity_id == "CC-Fee-USD")) {
      customer = (await Customer.list({"id[is]": invoice.customer_id}))[0]
      console.log(customer)
    }
  }
  
  if (customer && ((customer.card) || (customer.payment_method && customer.payment_method.type == "card"))) {
    
    console.log("----------USING CARD--------")
    console.log(customer)
    const subscriptionList = await Subscription.list({
      'customer_id[is]': customer.id,
      'status[is]': "active"
    })
    console.log(subscriptionList)
    
    if (subscriptionList && subscriptionList.length) {
      const {subscription_id} = subscriptionList[0].subscription.id
      await Invoice.destroyCCFees(subscription_id)
    } 
    let invoices = await Invoice.list({
      "customer_id[is]": customer.id,
    })
    invoices = invoices.map(i => i.invoice) // strip root json
    invoices = invoices.filter(i => ["posted", "payment_due", "pending"].includes(i.status)) // strip root json
    console.log(invoices)

    const line_items = invoices.map(i => i.line_items).flat()
    for (let i in invoices) {
      let inv = invoices[i]
      console.log("--------Line Items------")
      console.log(inv.line_items)

      if (!line_items.find(li => li.entity_id == "CC-Fee-USD")) {
        // add 2.9% cc fee to invoices
        const newCharge = {
          unit_price: Math.floor(inv.total * .029),
          item_price_id: "CC-Fee-USD"
        }
        try {

          await Subscription.addItem(inv.customer_id, newCharge)
        } catch(e) {
          console.log(e)
        }
      }
    }


  } else if (customer) {
    // remove 2.9% cc fee from customer invoice, if needed
    console.log("----------NOT USING CARD--------")
    const subscriptionList = await Subscription.list({
      'customer_id[is]': customer.id,
      'status[is]': "active"
    })
    console.log(subscriptionList)
    
    if (subscriptionList && subscriptionList.length) {
      const {subscription_id} = subscriptionList[0].subscription.id
      await Invoice.destroyCCFees(subscription_id)
    } 
  }
  res.status(200).json({message: "Nice"})
})

router.post("/invoice_updated", async (req, res) => {
  try {
    console.log(inspect(req.body, {showHidden: false, depth: null, colors: true}) )
    const {invoice} = req.body.content

    const monthsPastDue = monthDiff(new Date(invoice.due_date * 1000), new Date())

    if (invoice.status == "payment_due" && !invoice.line_items.find(li => li.entity_id == 'Late-Fee-USD')) {
      const newCharge = {
        item_price : {
          item_price_id : "Late-Fee-USD",
          unit_price : Math.floor(invoice.amount_due * .05)
        }
      }
      await invoices.addCharge(invoice.id, newCharge)
    }
    // console.log(content)
    // const match = content.customer.id.match(/\d+$/) || []

    // if invoice is overdue, see if it has a late fee on it
    // if it doesn't have a late fee, add one
    
    res.status(200).json({message: "wow thanks", success: true})
    
  } catch(e) {
    console.log(e)
    res.status(500).json({message: "no good", success: false})
    
  }
})

router.post("/invoice_paid", async (req, res) => {
  try {
    console.log(inspect(req.body, {showHidden: false, depth: null, colors: true}) )
    const {content} = req.body
    console.log(content)
    const match = content.customer.id.match(/\d+$/) || []
    await db("chargebee_payments").insert({
      company_id: match[0],
      amount: content.transaction.amount / 100,
      chargebee_invoice_id: content.invoice.id,
      chargebee_customer_id: content.customer.id,
      chargebee_subscription_id: content.subscription.id,
      payment_method_type: content.customer.payment_method.type,
      ...getTimestamps()

    })
    res.status(200).json({message: "wow thanks", success: true})
    
  } catch(e) {
    console.log(e)
    res.status(500).json({message: "no good", success: false})
    
  }
})

module.exports = router;