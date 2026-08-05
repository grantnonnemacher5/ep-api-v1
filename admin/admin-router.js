const router = require("express").Router()
const User = require("../auth/auth-model")
const {generateToken} = require("../auth/auth-helpers")
const utilityRequestsRouter = require("../utility-requests/utility-requests-router")
const uamNotesRouter = require("../utility-account-meter-notes/utility-account-meter-notes-router")
const sbfRouter = require("../source-bill-files/source-bill-files-router.js")
const smartThermostatsRouter = require("../smart-thermostats/smart-thermostats-router")
const propertyRouter = require("./properties/property-router")
const ardemRouter = require("../ardem/ardem-router")
const Company = require('../companies/companies-model')
const deliverySqls = require('../companies/deliveries')
const s3Upload = require("../file_upload/s3-upload")
const chargebeeRouter = require("../chargebee/chargebee-router")

const multer = require("multer");
const storage = multer.memoryStorage();
const utilityCompaniesRouter = require("./utility-companies/utility-companies-router")
const textractBillRouter = require("../textract/textract-bills-router")
const textractConfigsRouter = require("../textract/configurations-router")
const openAiRouter = require("../openai/openai-router")
const chatRouter = require("../openai/chat-router")
const scraperErrorLogRouter = require("../scraper-error-logs/scraper-error-logs-router")
const scrapedBillsRouter = require("./scraped-bill-queue/scraped-bill-queue-router.js")
const billingPortfoliosRouter = require("../property-groups/billing-property-groups-router")
const extractedBillsRouter = require("../openai/extracted_data/bill-router.js")

const fileFilter = (req, file, cb) => {
    cb(null, true)    
}

const upload = multer({
    storage,
    limits: {
        fileSize: 1024 * 1024 * 5
    },
    fileFilter
})

router.use("/openai", openAiRouter)
router.use("/chat", chatRouter)
router.use("/utility_companies", utilityCompaniesRouter)
router.use("/textract_bills", textractBillRouter)
router.use("/extracted_bills", extractedBillsRouter)
router.use("/textract_configurations", textractConfigsRouter)
router.use("/billing_property_groups", billingPortfoliosRouter)
router.use("/utility_email_requests", utilityRequestsRouter)
router.use("/utility_account_meter_notes", uamNotesRouter)
router.use("/source_bill_files", sbfRouter)
router.use("/scraper_error_logs", scraperErrorLogRouter)
router.use("/properties", propertyRouter)
router.use("/thermostats", smartThermostatsRouter)
router.use("/chargebee", chargebeeRouter)
router.use("/ardem", ardemRouter)
router.use("/scraped_bill_queue", scrapedBillsRouter)

router.get("/deliveries", async (req, res) => {
    let deliveries = await Company.getCache()
    console.log(req.query.delivery_id)
    if (req.query.delivery_id && deliveries[req.query.delivery_id]) {
        console.log(req.query.delivery_id)
        deliveries = {[req.query.delivery_id]: deliveries[req.query.delivery_id]}
        res.status(200).json({deliveries, success: true})
    }
    else if (Object.keys(deliveries).length == Object.keys(deliverySqls).length ) {
        res.status(200).json({deliveries, success: true})
    } else {
        res.status(400).json({success: false, message: "Deliveries are still populating."})
    }
})

router.post("/upload_delivery_file", upload.single('file'), (req,res) => {
    console.log("req in endpoint", req)
    console.log(req.file)
    s3Upload.uploadDelivery(req.file)
    .then(data => res.status(200).json({message: "Success", link: data}))
    .catch(e => {console.log(e); res.status(500).json({error: e})});
})

router.post("/login/:uid", (req, res) => {
    User.findBy({id: req.params.uid})
    .then(user => {
        const token = generateToken(user)
        res.status(200).json({message: `Welcome, ${user.email}`, token })
    })
    .catch(err => res.status(500).json({message: "failed to create token"}))
})

module.exports = router;