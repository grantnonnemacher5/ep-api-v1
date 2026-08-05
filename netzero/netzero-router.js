const router = require("express").Router()
const Netzero = require("./netzero-model")

router.get("/refresh_properties", (req, res) => {
    Netzero.refreshPropertyList(_ => res.status(200).json({success: true}))
    .then(r => r)
    .catch(err => res.status(500).json({success: false, err}))
})

router.post("/sync/:nzp_id", (req, res) => {
    Netzero.syncProperty(req.params.nzp_id, _ => res.status(201).json({success: true}))
    .then(r => r)
    .catch(err => res.status(500).json({success: false, err}))
})

router.post("/remove/:nzp_id", (req, res) => {
    Netzero.destroyExistingUsages(req.params.nzp_id, _ => res.status(201).json({success: true}), {nuke: true})
    .then(r => r)
    .catch(err => res.status(500).json({success: false, err}))
})


module.exports = router