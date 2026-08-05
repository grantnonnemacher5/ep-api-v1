const router = require("express").Router()
const Thermostat = require("./smart-thermostats-model")
router.get("/", (req, res) => {
    Thermostat.getAll()
        .then(thermostats => res.status(200).json({thermostats}))
        .catch(e => res.status(500).json({e}))
    })
    
router.get("/:id", (req, res) => {
    Thermostat.getData(req.params.id)
        .then(thermostat => res.status(200).json({thermostat}))
        .catch(e => res.status(500).json({e}))
})



module.exports = router;