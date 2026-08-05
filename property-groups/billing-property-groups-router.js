const router = require("express").Router();
const BillingGroup = require("./billing-property-group-model")

router.get("/:cid", (req, res) => {
  BillingGroup.getByCompany(req.params.cid)
    .then(portfolios => res.status(200).json(portfolios))
    .catch(err => res.status(500).json({err}))
})

router.put("/:pid/update", (req, res) => {
  BillingGroup.update(req.params.pid, req.body)
    .then(company_id => {
      BillingGroup.getByCompany(company_id)
        .then(portfolios => res.status(201).json(portfolios))
        .catch(err => res.status(500).json({err}))
    })
    .catch(err => {
      console.log(err)
      res.status(500).json({err})
    })
})

router.delete("/:pid/destroy", (req, res) => {
  BillingGroup.destroy(req.params.pid)
    .then(company_id => {
      BillingGroup.getByCompany(company_id)
        .then(portfolios => res.status(201).json(portfolios))
        .catch(err => res.status(500).json({err}))
    })
    .catch(err => res.status(500).json({err}))
})



router.post("/:cid/reset", (req,res) => {
  BillingGroup.resetGroups(req.params.cid)
    .then(portfolios => res.status(201).json(portfolios))
    .catch(err => res.status(500).json({success: false}))
})

router.post("/:cid/split", (req,res) => {
  BillingGroup.splitPerProperty(req.params.cid)
    .then(portfolios => res.status(201).json(portfolios))
    .catch(err => res.status(500).json({success: false}))
})

router.post("/move", (req,res) => {
  BillingGroup.moveProperty(req.body)
    .then(r => res.status(200).json({success: true}))
    .catch(err => res.status(500).json({success: false}))
})

router.post("/:cid/new", (req, res) => {
  BillingGroup.create(req.params.cid)
    .then(r => {
      BillingGroup.getByCompany(req.params.cid)
        .then(portfolios => res.status(201).json(portfolios))
        .catch(err => res.status(500).json({err}))
    })
    .catch(err => res.status(500).json({err}))
})


module.exports= router;