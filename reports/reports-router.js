const router = require("express").Router()
const checkPropertyAccess = require("../middleware/check-property-access.js")
const Reports = require("./reports-model")

router.get("/:rid/:pid", checkPropertyAccess, (req,res) => {
    const {rid, pid} = req.params;
    Reports.getResponseReport({rid, pid})
        .then(report => res.status(200).json({report}))
        .catch(err => res.status(500).json({err}))
})

router.get("/", (req, res) => {
    res.status(200).json({reports_types: Reports.getAll()})
})


module.exports = router
