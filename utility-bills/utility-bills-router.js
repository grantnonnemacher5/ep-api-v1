const router = require("express").Router();
const UtilityBill = require("./utility-bills-model")
const DailyBills = require("./daily-bills-model")
const checkBillAccess = require("../middleware/check-bill-access")

router.put("/:bid", checkBillAccess, (req,res) => {
    UtilityBill.updateMetadata(req.params.bid, req.body)
        .then(bill => res.status(200).json({bill: bill[0]}))
        .catch(err => res.status(500).json({err}))
})

router.get("/days", (req,res) => { // returns list of days with bills
    DailyBills.getClientDays(req.decodedJwt)
        .then(days => res.status(200).json({days}))
        .catch(err => res.status(500).json({err}))
})

router.get("/days/:date", (req,res) => { // returns bills from a given date
    DailyBills.getDaysBills(req.params.date, req.decodedJwt, req.query.format, {excludeArchivedBills: true})
        .then(days => {
            if (req.query.format == 'xml') {
                res.set("Content-Type", "text/xml");
                return res.status(200).send(days);
            }
        
            res.status(200).json({days})
        
        
        })
        .catch(err => res.status(500).json({err}))
})

router.get("/:bid", checkBillAccess, (req,res) => {
    UtilityBill.find([req.params.bid], {token: req.decodedJwt})
        .then(bill => res.status(200).json({bill: bill[0]}))
        .catch(err => res.status(500).json({err}))
})



module.exports = router