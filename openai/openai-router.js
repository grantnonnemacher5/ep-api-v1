const router = require("express").Router()
const OpenAI = require("./openai-model")
const TextractBill = require("../textract/textract-bills-model")
const TextractHelpers = require("../textract/textract-helpers")
const GPTBill = require('./extracted_data/bill-model')
const axios = require("axios")
const LineItemMappings = require('../textract/line-item-mappings-model')
const {invoyageLimiter} = require("../middleware/auth-limiter")
const rateLimit = require('express-rate-limit');

const processValidationErrors = async ({ req, res }) => {
  try {
    const { bill } = req.body;
    TextractHelpers.removeBogusIds(bill);

    const railsResponse = await TextractHelpers.getServerValidationErrors(bill);
    res.status(200).json(railsResponse.data);
  } catch (err) {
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

router.post("/parse_tables", async (req, res) => {
  console.log(req.body)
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

router.post("/do_second_pass", async (req, res) => {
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

router.post("/do_supplementary_pass", async (req, res) => {
  OpenAI.performSupplementaryPassOnBill(req.body.textract_bill_id)
    .then(bill => res.status(200).json({bill}))
    .catch(err => {
      console.log(err);
      res.status(500).json({err});
    });
})

router.post("/reparse_account", async (req, res) => {
  console.log(req.body)
  const {utility_account_id } = req.body;
  if (!utility_account_id) {
    res.status(400).json({message: "No utility account id found.", success: false})
  }
  const tbs = await TextractBill.listUnprocessedWhere({utility_account_id})
  res.status(200).json({message: `Started parsing account id #${utility_account_id}. ${tbs.length} unprocessed bills found. ETA ${Math.ceil(tbs.length / 2)} minute/s.`, success: true})
  TextractHelpers.reparseAccount(utility_account_id)
})

router.get("/bills/:id", (req,res) => {
  GPTBill.find(req.params.id).then(r => {
    res.status(200).json({bill: r})
  }).catch(err => res.status(500).json({err}))
})

router.post("/get_validation_errors", invoyageLimiter, async (req,res) => {
  try {
    const {bill} = req.body
    TextractHelpers.removeBogusIds(bill)
    const railsResponse = await TextractHelpers.getServerValidationErrors(bill)
    res.status(200).json(railsResponse.data)

  } catch (err) {
    console.log(err)
    res.status(400).json({success: false, err})
  }
})

router.post("/create_bill", async (req, res) => {
  try {
    const {user_id} = req.decodedJwt;
    const {bill} = req.body
    TextractHelpers.removeBogusIds(bill)
    
    bill.user_id = user_id
    await LineItemMappings.updateFromBill(bill)
    response = await axios.post(`${process.env.RAILS_URL}/create_textract_bill`, {bill, options: {}})
    res.status(200).json(response.data)
  } catch(e) {
    // console.log(e)
    res.status(500).json({success: false})
  }
})

router.post("/revert", async (req, res) => {
  try {
    const {textract_bill_id} = req.body
    response = await axios.post(`${process.env.RAILS_URL}/revert_textract_bill`, {textract_bill_id})
    res.status(200).json(response.data)
  } catch(e) {
    // console.log(e)
    res.status(500).json({success: false})
  }
})

router.post("/skip", async (req, res) => {
  try {
    const {textract_bill_id} = req.body
    response = await axios.post(`${process.env.RAILS_URL}/skip_textract_bill`, {textract_bill_id})
    res.status(200).json(response.data)
  } catch(e) {
    // console.log(e)
    res.status(500).json({success: false})
  }
})

module.exports = router