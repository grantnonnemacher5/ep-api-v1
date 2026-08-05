const router = require("express").Router()
const Properties = require("./properties-model")
const Shareables = require("../shareables/shareables-model.js")
const K2A = require("../deliveries/k2a_demo_delivery");
const s3Upload = require("../file_upload/s3-upload")
const multer = require("multer");
const storage = multer.memoryStorage();

const checkPropertyAccess = require("../middleware/check-property-access.js")

const fileFilter = (req, file, cb) => {
    if (['image/jpeg', 'image/png', 'application/pdf', 
    'image/tiff', 'image/gif']
    .includes(file.mimetype)) {
        cb(null, true)    
    }
    cb(null, false)
}

const upload = multer({
    storage,
    limits: {
        fileSize: 1024 * 1024 * 5
    },
    fileFilter
})

router.get("/", (req, res) => {
    console.log(req.decodedJwt)
    if (req.decodedJwt) {
        Properties.getCompanyProperties(req.decodedJwt.company_id)
        .then(r => res.status(200).json({properties: r}))
        .catch(err => res.status(500).json(err))
    } else if (req.decodedWidgetJwt) {
        Properties.findFromIds(req.decodedWidgetJwt.selectedPropertyIds)
        .then(r => res.status(200).json({properties: r}))
        .catch(err => res.status(500).json(err))

    }
})

router.post("/create", (req,res) => {
    const newPropertyParams = req.body.property;
    const utilityAccounts = req.body.accounts;
    const esCreds = req.body.esCreds;
    const user_id = req.decodedJwt.user_id
    newPropertyParams.company_id = req.decodedJwt.company_id;
    Properties.create(newPropertyParams, utilityAccounts, esCreds, user_id)
    .then(r => res.status(201).json(r))
    .catch(err => console.log(err))
})

router.post("/upload_file", upload.single('uploaded_file'), (req,res) => {
    console.log(req.file)
    const user_id = req.decodedJwt.user_id;
    s3Upload.uploadLoa(req.file, user_id)
    .then(data => res.status(200).json({message: "Success"}))
    .catch(e => {console.log(e); res.status(500).json({error: e})});
})

router.get("/new", (req,res) => {
    // returns metadata for property creation (energy types, utility companies, etc)
    Properties.getEPFormInfo()
    .then(r => res.status(200).json(r))
    .catch(e => res.status(500).json(e))

})

router.get("/onboarding", (req,res) => {
    
    const company_id = req.decodedJwt.company_id;
    Properties.getCompanyOnboardingProperties(company_id)
    .then(r => res.status(200).json(r))
    .catch(err => console.log(err))
})

router.get("/:pid/monthly", checkPropertyAccess, (req,res) => {
    const params = req.body;
    if (Object.keys(req.query).length) {
        Object.keys(req.query).forEach(key => {
            params[key] = req.query[key]
        })
    }
    params['property_id'] = req.params.pid;
    Properties.searchMcdByProperty(params)
    .then(property => {
        res.status(200).json({property})
    })
    .catch(err => {
        console.log(err)
        res.status(400).json({err})
    })
})

router.get("/:pid/monthly/meters", checkPropertyAccess, (req,res) => {
    const params = req.body;
    if (Object.keys(req.query).length) {
        Object.keys(req.query).forEach(key => {
            params[key] = req.query[key]
        })
    }
    params['property_id'] = req.params.pid;
    Properties.searchMcd(params)
    .then(property => res.status(200).json({property}))
    .catch(err => res.status(400).json({err}))
})

router.get("/:pid/bills", checkPropertyAccess, (req,res) => {
    req.query.token = req.decodedJwt
    Properties.getPropertyBills(req.params.pid, req.query)
        .then(property => res.status(200).json({property}))
        .catch(err => {
            console.log(err)
            res.status(500).json({err})})
})

router.get("/k2a", (req, res) => {
    K2A.deliverK2A()
    .then(property => res.status(200).json({inserts: r}))   
    .catch(err => res.status(500).json({error: err}))   
})



router.get("/:pid/snapshots", checkPropertyAccess, (req,res) => {
    const params = req.body;
    if (Object.keys(req.query).length) {
        Object.keys(req.query).forEach(key => {
            params[key] = req.query[key]
        })
    }
    params['property_id'] = req.params.pid;
    Properties.search(params)
    .then(property => res.status(200).json({property}))
    .catch(err => res.status(400).json({err}))
})

router.get("/:pid/monthly/energytype", checkPropertyAccess, (req,res) => {
    const params = req.body;
    if (Object.keys(req.query).length) {
        Object.keys(req.query).forEach(key => {
            params[key] = req.query[key]
        })
    }
    params['property_id'] = +req.params.pid;
    Properties.searchMcdByEnergyType(params)
    .then(property => {
                res.status(200).json({property})
    })
    .catch(err => {
        console.log(err)
        res.status(400).json({err})
    })
})

router.get("/:pid/degreedays", checkPropertyAccess, (req,res) => {
    Properties.getDegreeDays(req.params.pid)
        .then(property => res.status(200).json({property}))
        .catch(err => res.status(500).json({err}))
})


router.post("/:pid/yearoveryear", checkPropertyAccess, (req,res) => {
    const {fy_start_month, energy_type_name} = req.body;
    Properties.getYearOverYearChartData({property_id: req.params.pid, fy_start_month, energy_type_name })
        .then(data => res.status(200).json(data))
        .catch(err => res.status(500).json({err}))
})

router.post("/generate_shareables", async (req,res) => {

    try {
        const shareables = await Shareables.generateSharingToken(req.body, req.decodedJwt)
        res.status(201).json(shareables)
    } catch(error) {
        res.status(500).json({error})
    }

})

router.get("/:pid", checkPropertyAccess, (req,res) => {
    Properties.getResponseProperty(req.params.pid)
        .then(property => res.status(200).json({property}))
        .catch(err => res.status(500).json({err}))
})

router.put("/:pid", checkPropertyAccess, (req,res) => {
    Properties.updateMetadata(req.params.pid, req.body)
        .then(property => res.status(200).json({property}))
        .catch(err => res.status(500).json({err}))
})


router.post("/search", (req,res) => {
    const params = req.body;
    Properties.search(params)
    .then(r => res.status(200).json(r))
    .catch(err => res.status(400).json({err}))
})

// router.get(/^\/(.+)/, (req, res) => {
//     const id = req.params[0];
//     Properties.getById(id)
//     .then(r => res.status(200).json(r))
//     .catch(err => res.status(400).json({message: `Couldn't find a property with id ${id}`}))
// })


module.exports = router;