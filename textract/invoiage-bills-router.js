const router = require("express").Router()
const TextractBill = require("./textract-bills-model")
const LineItemMappings = require("./line-item-mappings-model")
const {extract, processS3Directory, autoProcess, verifyTextractBillOwnership} = require("./textract-helpers")
const {uploadTextractBill} = require("../file_upload/s3-upload")
const {getDateYYYYMMDD} = require("../helpers/dateHelpers")
const uploadMulter = require("../middleware/upload-multer")
const mappingsRouter = require("./mappings/mappings-router")
const OpenAI = require("../openai/openai-model")
const onboardingRouter = require("./onboarding/onboarding-router")
const TextractHelpers = require("./textract-helpers")
const ValidationRouter = require("./validation/validation-router")
const GPTBill = require('../openai/extracted_data/bill-model')
const configurationsRouter = require("./configurations-router")
const axios = require("axios")
const rateLimit = require('express-rate-limit');

router.use("/mappings", mappingsRouter)
router.use("/onboarding", onboardingRouter)
router.use("/validation", ValidationRouter)
router.use("/configurations", configurationsRouter)

router.post("/file", (req,res) => {
  const {bill} = req.body
  TextractBill.getLink(bill)
    .then(r => res.status(200).json({link: r}))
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
  // needs to work off company id
  OpenAI.listPromptNotes(req.decodedJwt)
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json(err))
})

router.put("/prompts", (req,res) => {
  // needs to work off company id
  OpenAI.updatePromptNotes(req.body,  req.decodedJwt)
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json(err))
})

router.get("/:id/tables", verifyTextractBillOwnership, (req,res) => {
  TextractBill.buildTables({textract_bill_id: req.params.id})
    .then(tables => res.status(200).json({tables}))
    .catch(err => res.status(500).json({err}))
})

router.get("/:id", verifyTextractBillOwnership, (req,res) => {
  TextractBill.findByWithNesting({id: req.params.id}, {omit_tables: true})
  .then(r => {
    res.status(200).json(r)
  })
  .catch(err => res.status(500).json({err}))
})

router.put("/:id", verifyTextractBillOwnership, (req,res) => {
  TextractBill.updateMatchingTextractBills(req.params.id, req.body)
  .then(textractBill => res.status(200).json({textractBill}))
  .catch(err => res.status(500).json({err}))
})

router.post("/upload", uploadMulter.any('fileData[]'), (req,res) => {
  console.log("req.body", req.body)
  console.log("req.Files", req.files)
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
  // needs company id
  OpenAI.createNewPromptNotes(req.decodedJwt)
    .then(r => res.status(201).json(r))
    .catch(err => res.status(500).json(err))
})


router.post("/:id/extract", verifyTextractBillOwnership, (req,res) => {
  extract(req.body)
  .then(r => res.status(200).json(r))
  .catch(err => res.status(500).json({err}))
})

router.post("/:id/rebuild_metadata", verifyTextractBillOwnership, (req,res) => {
  TextractHelpers.rebuildMetadata(req.params.id)
   .then(r => res.status(200).json({bill: r}))
   .catch(err => res.status(500).json({err}))
 })

router.post("/parse_tables", verifyTextractBillOwnership, async (req, res) => {
  console.log(req.body)

  // validate ownership

  const {textract_bill_id } = req.body;
  const tBill = await TextractBill.findByWithNesting({id: textract_bill_id})
  
  if (tBill.processed) {
    res.status(400).json({success: false, message: "You cannot reparse a processed bill."})
  }

  const parsedLineItems = await OpenAI.parseBill(tBill)
  GPTBill.save(parsedLineItems, tBill, {first_parsing: true})
    .then(async (r) => {
      const bill = await TextractBill.findByWithNesting({id: textract_bill_id})
      res.status(200).json({bill})
    })
    .catch(err => {
      console.log(err)
      res.status(500).json({err})
    })
})

router.post("/do_second_pass", verifyTextractBillOwnership, async (req, res) => {
  console.log("hi in do_second_pass", req.body)
  const {textract_bill_id } = req.body;
  const tBill = await TextractBill.findByWithNesting({id: textract_bill_id})

  console.log("About to do second pass on tBill:", tBill)

  const parsedLineItems = await OpenAI.doSecondPass(tBill)
  console.log("parsedLineItems in openai-router", parsedLineItems)
  if (!parsedLineItems) {
    res.status(400).json({message: "Something went wrong"})
    return
  }
  GPTBill.save(parsedLineItems, tBill)
    .then(async (r) => {
      const bill = await TextractBill.findByWithNesting({id: textract_bill_id})
      res.status(200).json({bill})
    })
    .catch(err => {
      console.log(err)
      res.status(500).json({err})
    })
})


router.post("/do_supplementary_pass", verifyTextractBillOwnership, async (req, res) => {
  OpenAI.performSupplementaryPassOnBill(req.body.textract_bill_id)
    .then(bill => res.status(200).json({bill}))
    .catch(err => {
      console.log(err);
      res.status(500).json({err});
    });
})


// From openai - revert, skip, save

router.post("/create_bill", verifyTextractBillOwnership, async (req, res) => {
  try {
    const {user_id} = req.decodedJwt;
    const {bill} = req.body
    TextractHelpers.removeBogusIds(bill)
    
    bill.user_id = user_id
    await LineItemMappings.updateFromBill(bill)
    response = await axios.post(`${process.env.RAILS_URL}/create_textract_bill`, {bill, options: {}})
    res.status(200).json(response.data)
  } catch(e) {
    console.log(e)
    res.status(500).json({success: false})
  }
})

router.post("/revert", verifyTextractBillOwnership, async (req, res) => {
  try {
    const {textract_bill_id} = req.body
    response = await axios.post(`${process.env.RAILS_URL}/revert_textract_bill`, {textract_bill_id})
    res.status(200).json(response.data)
  } catch(e) {
    console.log(e)
    res.status(500).json({success: false})
  }
})

router.post("/skip", verifyTextractBillOwnership, async (req, res) => {
  try {
    const {textract_bill_id} = req.body
    response = await axios.post(`${process.env.RAILS_URL}/skip_textract_bill`, {textract_bill_id})
    res.status(200).json(response.data)
  } catch(e) {
    console.log(e)
    res.status(500).json({success: false})
  }
})

const processValidationErrors = async ({ req, res }) => {
  try {
    const { bill } = req.body;
    TextractHelpers.removeBogusIds(bill);

    const railsResponse = await TextractHelpers.getServerValidationErrors(bill);
    res.status(200).json(railsResponse.data);
  } catch (err) {
    console.error(err);
    res.status(400).json({ success: false, err });
  }
};

const validationRateLimiter = rateLimit({
  windowMs: 3000,
  max: 2,
  message: 'Too many requests, please try again later.'
});

router.post('/get_validation_errors', validationRateLimiter, (req, res) => {
  processValidationErrors({ req, res });
});


module.exports = router;