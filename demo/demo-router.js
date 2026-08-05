const router = require("express").Router()
const Demo = require("./demo-model.js")


router.get("/properties/1426/snapshots", (req, res) => {
    Demo.getPropertySnapshots()
        .then(r => {
            res.status(200).json(r)
        })
        .catch(err => res.status(500).json({err}))
    })
    
router.get("/properties/1426/monthly", (req, res) => {
    Demo.getPropertyMonthlyData()
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json({err}))
})

router.get("/properties/1426/bills", (req, res) => {
    Demo.getPropertyBills()
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json({err}))
})

router.get("/properties/1426", (req, res) => {
    Demo.getDemoProperty()
    .then(r => res.status(200).json({property: r}))
    .catch(err => res.status(500).json({err}))
})

router.get("/properties", (req, res) => {
    Demo.getPropertyList()
        .then(r => {
            res.status(200).json(r)
        })
        .catch(err => res.status(500).json({err}))
})


module.exports = router;