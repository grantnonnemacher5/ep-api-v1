const router = require("express").Router()
const uapiClient = require("./client/client")
const UapiMeter = require("./meters-model")
const UapiBill = require("./bills-model")

router.get("/refresh_all", async (req, res) => {
    try {
        await uapiClient.refreshAll()
        res.status(200).json({success: true})
    } catch (e) {
        res.status(500).json({success: false, error: e})
    }
})

router.get("/meters/:meterUid/refresh", async (req, res) => {
    const {meterUid} = req.params;
    const meter = await uapiClient.Meters.find(meterUid)
    await UapiMeter.updateOrCreate(meter)
    const {bills} = await uapiClient.Bills.allForMeters([meterUid])
    for (let i = 0 ; i < bills.length ; i++ ) { 
        bill = bills[i]
        await UapiBill.updateOrCreate(bill)
    }
    res.status(200).json({success: true})
})


router.get("/meters/:meterUid/activate_annual", async (req, res) => {
    try {
        const {meterUid} = req.params;
        const meter = await uapiClient.Meters.activateAnnual(meterUid)
        res.status(200).json({success: true})
    } catch (e) {
        res.status(500).json({success: false, error: e})
    }
})

router.get("/meters/:meterUid/activate", async (req, res) => {
    try {
        const {meterUid} = req.params;
        const meter = await uapiClient.Meters.activate(meterUid)
        res.status(200).json({success: true})
    } catch (e) {
        res.status(500).json({success: false, error: e})
    }
})

router.get("/meters/:meterUid/get_history", async (req, res) => {
    try {
        const {meterUid} = req.params;
        const meter = await uapiClient.Meters.fetchHistory(meterUid)
        res.status(200).json({success: true})
    } catch (e) {
        res.status(500).json({success: false, error: e})
    }
})

router.get("/meters/:meterUid/deactivate", async (req, res) => {
    try {
        const {meterUid} = req.params;
        const meter = await uapiClient.Meters.deactivate(meterUid)
        res.status(200).json({success: true})
    } catch (e) {
        res.status(500).json({success: false, error: e})
    }
})


module.exports = router