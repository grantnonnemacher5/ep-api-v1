const router = require("express").Router()
const {onboardingFormData, createUtilityCompany, createUtilityAccount, createUtilityMeter} = require("./onboarding-model")


router.post("/utility_company", (req,res) => {
  createUtilityCompany(req.body)
    .then(newBill => res.status(201).json({newBill, success: true}))
    .catch(err => res.status(500).json({success: false}))
})

router.post("/utility_account", (req,res) => {
  createUtilityAccount(req.body, req.decodedJwt)
    .then(newBill => res.status(201).json({newBill, success: true}))
    .catch(err => res.status(500).json({success: false}))
})

router.post("/utility_meter", (req,res) => {
  console.log(req.body)
  createUtilityMeter(req.body, req.decodedJwt)
    .then(newBill => res.status(201).json({newBill, success: true}))
    .catch(err => res.status(500).json({success: false}))
})

router.get("/formdata", (req,res) => {
  onboardingFormData(req.decodedJwt)
  .then(form => res.status(200).json(form))
  .catch(err => res.status(500).json(err))
})

module.exports = router;