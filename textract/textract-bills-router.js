const router = require("express").Router()
const TextractBill = require("./textract-bills-model")
const {extract, processS3Directory, autoProcess} = require("./textract-helpers")
const {uploadTextractBill} = require("../file_upload/s3-upload")
const {getDateYYYYMMDD} = require("../helpers/dateHelpers")
const uploadMulter = require("../middleware/upload-multer")
const mappingsRouter = require("./mappings/mappings-router")
const OpenAI = require("../openai/openai-model")
const onboardingRouter = require("./onboarding/onboarding-router")
const TextractHelpers = require("./textract-helpers")
const ValidationRouter = require("./validation/validation-router")
const AiValidationsRouter = require("./invoiage-validations-router")
router.use("/mappings", mappingsRouter)
router.use("/onboarding", onboardingRouter)
router.use("/validation", ValidationRouter)
router.use("/ai_validations", AiValidationsRouter)

router.get("/", (req,res) => {
  TextractBill.list()
  .then(r => res.status(200).json({textractBills: r}))
  .catch(err => res.status(500).json({err}))
})

router.post("/file", (req,res) => {
  const {bill} = req.body
  TextractBill.getLink(bill)
    .then(r => res.status(200).json({link: r}))
    .catch(err => res.status(500).json({err}))
})

router.post("/auto_process", (req,res) => {
  const params = req.body
  autoProcess(params)
  .then(r => res.status(201).json({success: true}))
  .catch(err => res.status(500).json({err}))
})

router.post("/search", (req,res) => {
  const {os, company_id, admin} = req.decodedJwt
  if (!admin) req.body.company_id = company_id // force non admin to see only their own bills
  TextractBill.search(req.body, {os})
  .then(r => res.status(200).json(r))
  .catch(err => res.status(500).json({err}))
})

router.get("/prompts", (req,res) => {
  OpenAI.listPromptNotes(req.decodedJwt)
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json(err))
})

router.put("/prompts", (req,res) => {
  OpenAI.updatePromptNotes(req.body, req.decodedJwt)
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json(err))
})

router.get("/:id/tables", (req,res) => {
  TextractBill.buildTables({textract_bill_id: req.params.id})
    .then(tables => res.status(200).json({tables}))
    .catch(err => res.status(500).json({err}))
})

router.get("/:id", (req,res) => {
  TextractBill.findByWithNesting({id: req.params.id}, {omit_tables: true})
  .then(r => {
    res.status(200).json(r)
  })
  .catch(err => res.status(500).json({err}))
})

router.put("/:id", (req,res) => {
  TextractBill.updateMatchingTextractBills(req.params.id, req.body)
  .then(textractBill => res.status(200).json({textractBill}))
  .catch(err => res.status(500).json({err}))
})

router.post("/s3dir", (req,res) => {
  console.log(req.body)
  const params = {
    utility_company_id: req.body.utility_company_id,
    utility_account_id: req.body.utility_account_id,
    inferAcctNum: req.body.inferAcctNum,
    auto: req.body.auto,
    user_id: req.body.isSystem ? 0 : req.decodedJwt.user_id
  }
  processS3Directory(req.body.dirName, res, params)
})


router.post("/upload", uploadMulter.any('fileData[]'), (req,res) => {
  console.log(req.body)
  const isAdmin = req.decodedJwt.admin
  const params = {
    utility_account_id: ["null", "undefined"].includes(req.body.utility_account_id) ? null : req.body.utility_account_id,
    user_id: req.decodedJwt.user_id,
    utility_company_id: req.body.utility_company_id == "null" ? null : req.body.utility_company_id,
    inferAcctNum: req.body.inferAccountNum == 'true' ? true : false,
    company_id: isAdmin ? req.body.company_id : req.decodedJwt.company_id
  }
  const currentDateString = getDateYYYYMMDD()
  const directory = `ml/${currentDateString}/`
  uploadTextractBill(req.files, params)
  .then(r => {
    res.status(201).json({message: `Upload complete. Now processing ${req.files.length} files... ETA ${Math.ceil(req.files.length / 10) * 2} minutes...`})
    console.log("Done uploading. About to process s3 directory")
    // return all new file names from uploadTextractBill, attach to params
      params.fileNames = r
      TextractHelpers.processS3Directory(directory, null, params)
    })
    .catch(e => {
      console.log(e)
      console.log("Catching error in /upload")
      res.status(500).json({e})
    })
})

router.post("/prompts/new", (req,res) => {
  OpenAI.createNewPromptNotes(req.decodedJwt)
    .then(r => res.status(201).json(r))
    .catch(err => res.status(500).json(err))
})


router.post("/:id/extract", (req,res) => {
  console.log(req.body.config)
  extract(req.body)
  .then(r => res.status(200).json(r))
  .catch(err => res.status(500).json({err}))
})

router.post("/:id/rebuild_metadata", (req,res) => {
 TextractHelpers.rebuildMetadata(req.params.id)
  .then(r => res.status(200).json({bill: r}))
  .catch(err => {
    console.log("Error rebuilding metadata:", err)
    res.status(500).json({err})
  })
})

module.exports = router;