const router = require("express").Router();
const ValidationModel = require("./validation-model")

router.get("/billdata/accountMeter/:uamId", (req,res) => {
  console.log(req.decodedJwt)
  ValidationModel.getUamData(req.params.uamId, req.decodedJwt.company_id)
    .then(data => res.status(200).json(data))
    .catch(err => res.status(500).json({ err }))
})

router.get("/billdata/meter/:uamId", (req,res) => {
  console.log(req.decodedJwt)
  ValidationModel.getMeterData(req.params.uamId, req.decodedJwt.company_id)
    .then(data => res.status(200).json(data))
    .catch(err => res.status(500).json({ err }))
})

router.post("/meters/", (req,res) => {
  if (!req.decodedJwt.admin) {
    req.body.company_id = req.decodedJwt.company_id
  }
  ValidationModel.listMeters(req.body)
    .then(uams => res.status(200).json({uams}))
    .catch(err => res.status(500).json({ err }))
})

router.post("/uams/", (req,res) => {
  if (!req.decodedJwt.admin) {
    req.body.company_id = req.decodedJwt.company_id
  }
  ValidationModel.listUams(req.body)
    .then(uams => res.status(200).json({uams}))
    .catch(err => res.status(500).json({ err }))
})



module.exports = router;