const router = require("express").Router()
const Company = require("./companies-model")
const checkAdmin = require("../middleware/check-admin")

router.get("/", (req, res) => {
        Company.getLegacyDelivery(req.decodedJwt.company_id)
        .then(r => {
            res.status(200).json({delivery: r})
        })
        .catch(err => res.status(500).json({err}))

})

router.get("/all", checkAdmin, (req, res) => {
    let deliveries = Company.getCache()
    res.status(200).json({deliveries, success: true})
})

router.get('/companiesList', checkAdmin, (req,res) => {
    Company.getAllCompanies()
    .then(r => {
        res.status(200).json({companies: r})
    })
    .catch(err => res.status(500).json({err}))
})

router.get('/companiesListWhere', checkAdmin, (req,res) => {
    //var filter = {'status': ['Active', 'Onboarding']}
    Company.getActiveCompanies()
    .then(r => {
        res.status(200).json({companies: r})
    })
    .catch(err => {
        console.log(err)
        res.status(500).json({err})
    })
})

router.get("/active_directs", checkAdmin, (req,res) => {
    Company.getActiveDirectCompanies()
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json({err}))
})

router.post('/updateQboId',checkAdmin, (req, res) => {
    console.log(req.body)
    Company.updateQboId(req.body.id, req.body.qbo_id)
    .then(function(rows) {
        if (!rows){
            return res.status(400).json({success:false});
        }
        return res.json({success:true});
    })
    .catch(function(e) {
        console.log(e)
        res.status(500).json(e)
    })

})

module.exports = router;