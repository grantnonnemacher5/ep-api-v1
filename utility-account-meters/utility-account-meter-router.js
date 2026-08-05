const router = require("express").Router();
const Uam = require("./utility-account-meter-model")
const checkMeterAccess = require("../middleware/check-meter-access")
router.get("/", (req,res) => {
    // get list of meters

    Uam.list(req.decodedJwt.company_id)
        .then(utility_meters => res.status(200).json({utility_meters}))
        .catch(err => res.status(500).json({err}))
})

router.get("/:mid/monthly", checkMeterAccess, (req,res) => {
    // get mcd for meter
    Uam.getMonthly(req.params.mid,req.query)
        .then(meter => res.status(200).json(meter))
        .catch(err => res.status(500).json({err}))
})
router.get("/:mid/bills", checkMeterAccess, (req,res) => {
    // get relevant bills for meter
    req.query.token = req.decodedJwt
    Uam.getBills(req.params.mid,req.query)
        .then(meter => res.status(200).json(meter))
        .catch(err => res.status(500).json({err}))
})

router.get("/:mid", checkMeterAccess, (req,res) => {
    Uam.find(req.params.mid)
        .then(utility_meters => res.status(200).json({utility_meter: utility_meters[0]}))
        .catch(err => res.status(500).json({err}))
})           

router.put("/:mid", checkMeterAccess, (req,res) => {
    Uam.updateMetadata(req.params.mid, req.body)
        .then(utility_meter => res.status(200).json({utility_meter}))
        .catch(err => res.status(500).json({err}))
})           


module.exports = router;