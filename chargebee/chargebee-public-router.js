const router = require("express").Router()
const PortalSession = require("./portal-sessions")

router.get("/pay_now/:chargebee_customer_id", (req,res) => {
  PortalSession.getCollectNowLink(req.params.chargebee_customer_id)
    .then(session => res.redirect(session.hosted_page.url))
    .catch(e => {
      console.log("In create Portal Session", e)
      res.status(500).json({e})
    })
})

module.exports = router; 