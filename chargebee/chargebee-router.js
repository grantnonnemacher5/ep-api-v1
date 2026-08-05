const router = require("express").Router()
const Subscription = require("./subscriptions")
const PortalSession = require("./portal-sessions")

router.post("/subscription", (req,res) => {
  console.log(req.body)
  Subscription.buildSubscription(req.body)
    .then(sub => Subscription.create(sub)
                  .then(r => res.status(201).json({subscription: r}))
                  .catch(e => {
                    console.log("In Subscription.create", e)
                    res.status(500).json({e})
                  })    
    ).catch(e => {
      console.log("In buildSubscription", e)
      res.status(500).json({e})
    })
})

router.post("/portal_session", (req,res) => {
  console.log(req.body)
  const {company_id} = req.body;
  PortalSession.create(company_id)
    .then(session =>res.status(200).json({ session }))
    .catch(e => {
      console.log("In create Portal Session", e)
      res.status(500).json({e})
    })
})

router.get("/collect_now_link/:chargebee_customer_id", (req,res) => {
  PortalSession.getCollectNowLink(req.params.chargebee_customer_id)
    .then(session =>res.status(200).json({ session }))
    .catch(e => {
      console.log("In create Portal Session", e)
      res.status(500).json({e})
    })
})

module.exports = router; 