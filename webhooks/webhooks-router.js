const router = require("express").Router();
const db = require("../data/db-config");
const Payments = require("../payments/payments-model");
const Helpers = require("../helpers/timeHelpers")
const restricted = require("../middleware/restricted-middleware");
const checkWebhookOwnership = require("../middleware/check-webhook-ownership")
const validateWebhook = require("../middleware/validate-webhook")
const Webhook = require("./webhooks-model")
const { sha256 } = require("../helpers/cryptoHelpers")
const chargebeeWebhooks = require("../chargebee/webhooks-router")



const validateUapiWebhook = (req, res, next) => {

  const providedSignature = req.headers['x-utilityapi-webhook-signature']
  const secret = process.env.UTILITYAPI_WEBHOOK_SECRET
  const salt = req.headers['x-utilityapi-webhook-salt']
  const body = JSON.stringify(req.body)
  console.log(secret)
  console.log(salt)
  console.log(body)
  const derivedSignature = sha256(`${secret}.${salt}.${body}`)
  console.log(providedSignature)
  console.log(derivedSignature)
  if (providedSignature === derivedSignature) {
    console.log("sigs match")
    next();
  } else {
    console.log("no match")
    next();
  }

}
router.use("/chargebee", chargebeeWebhooks)

router.get("/utilityapi", async (req, res) => {
  try {
    console.log(req.headers)
    res.status(200).json({success: true, message: "Hello from EnergyPrint and a hearty beep boop"})
  } catch (e) {
    res.status(500).json({success: false, message: "Error in utilityapi endpoint", subscription: subscription || null})
  }
})

router.post("/utilityapi", validateWebhook, async (req, res) => {
  try {
    console.log(req.body)
    res.status(200).json({success: true, message: "Hello from EnergyPrint and a hearty beep boop"})
  } catch (e) {
    res.status(500).json({success: false, message: "Error in utilityapi endpoint", subscription: subscription || null})
  }
})

router.get("/", restricted, async (req, res) => {
  const {company_id} = req.decodedJwt;
  Webhook.findByCompany(company_id)
    .then(webhooks => res.status(200).json({webhooks}))
    .catch(error => res.status(500).json({error}))
  })

router.get("/validate", restricted, async (req, res) => {
  const {company_id} = req.decodedJwt;
  Webhook.getCompanySecret(company_id)
    .then(secret => res.status(200).json({secret}))
    .catch(error => res.status(500).json({error}))
})
router.post("/validate/reset", restricted, async (req, res) => {
  const {company_id} = req.decodedJwt;
  Webhook.resetCompanySecret(company_id)
    .then(secret => res.status(200).json({secret}))
    .catch(error => res.status(500).json({error}))
})
  
router.get("/:wid", restricted, checkWebhookOwnership, (req,res) => {
  Webhook.findBy({id: req.params.wid}) 
    .then(r => res.status(200).json({webhook: r}))
    .catch(error => res.status(500).json({error}))
})

router.put("/:wid", restricted, checkWebhookOwnership, (req,res) => {
  Webhook.update(req.params.wid, req.body) 
    .then(r => res.status(200).json({success: true, webhook: r}))
    .catch(error => res.status(500).json({error}))
})

router.post("/:wid/do", restricted, checkWebhookOwnership, (req,res) => {
  Webhook.doWebhook(req.params.wid, req.body)
    .then(r => res.status(200).json({success: true, message: "Did webhook."}))
    .catch(error => res.status(500).json({error}))
})

router.delete("/:wid", restricted, checkWebhookOwnership, (req,res) => {
  Webhook.update(req.params.wid, {archived: true}) 
    .then(r => res.status(204).json({success: true, webhook_id: req.params.wid}))
    .catch(error => res.status(500).json({error}))
})




router.post("/", restricted, validateWebhook, async (req, res) => {
  const {endpoint_url, event_type} = req.body;
  // TODO: validate event type in middleware
  const {company_id} = req.decodedJwt;
  const webhook = {endpoint_url, event_type, company_id}
  Webhook.create(webhook)
    .then(webhooks => res.status(200).json({webhooks}))
    .catch(error => res.status(500).json({error}))
  })
  
  router.post("/do", restricted, async (req, res) => {
    if (req.decodedJwt.user_id != 130) {
      res.status(500).json({success: false})
      return
    }
    const {webhook_id, payload } = req.body;
    Webhook.doWebhook(webhook_id, payload)
      .then(r => res.status(200).json({success: true, message: "Did webhook."}))
      .catch(error => res.status(500).json({error}))
})

router.post("/test", async (req, res) => {
  console.log(req.body)
  res.status(200).json({success: true})
})

router.post("/subscriptionhasregrettablygonedelinquent", async (req, res) => {
  try {
    let subscription;
    subscription = req.body.data.object;
    if (subscription.status === "past_due") {
      console.log("past due!")
      const pastDueSub = await db("stripe_subscriptions").where({subscription_id: subscription.id}).first()
      // update appropriately here  
    }
    res.status(201).json({success: true, message: "Receieved delinquent notif"})
  } catch (e) {
    res.status(500).json({success: false, message: "Error processing delinquent subscription", subscription: subscription || null})
  }
})


router.post("/receiveendorsedpaymentfromstripe", async (req, res) => {
    const timestamps = Helpers.getTimestamps();
    const invoice = req.body.data.object;
    const {total} = invoice;
    const invoice_id = invoice.id;
  
    const subscription_id = invoice.subscription ? invoice.subscription.id : null;
    
    const newPayment = {
                        ...timestamps,
                        invoice_id,
                        subscription_id,
                        amount_in_cents: total
                      }

    db("stripe_payments").insert(newPayment)
      .then(r =>  {
        Payments.checkAmortizedOnboardingFee(subscription_id);
        res.status(201).json({success: true, message: "beep boop payment received"}) 
      })
      .catch(err => {
        console.log(err)
        res.status(500).json({success: false, message: "Error"})
      })

  })

  
  module.exports = router;