require("dotenv").config()
const db = require("../data/db-config")
const UtilityBill = require('../utility-bills/utility-bills-model')
const { getTimestamps } = require("../helpers/timeHelpers")
const getValidationPrompt = require("../openai/prompts/getValidationPrompt")
const s3Helpers = require("./s3-helpers")
const {getChatCompletion} = require("../openai/openai-model")
const {getGrokChatCompletion} = require("../grok/grok-model")
const {parseOcrResponseIntoArrays} = require("./raw-output-parsers")
const {applyTemplateData} = require("../openai/template-utils")
const { findByWithNesting } = require("./textract-bills-model")

function cleanBill(bill) {
  console.log("Cleaning bill..", bill)
  bill.charges = bill.charges.map(c => cleanChargeOrUsage(c))
  bill.usages = bill.usages.map(c => cleanChargeOrUsage(c))
  delete bill.source
  delete bill.start_date
  delete bill.end_date
  delete bill.created_at
  delete bill.estimated
  delete bill.account_holder_name
  delete bill.amount_due
  delete bill.previous_balance
  delete bill.amount_paid
  delete bill.archived
  delete bill.archive_reason
  delete bill.metadata
  return bill
}

function cleanChargeOrUsage(chargeOrUsage) {
  const clone = { ...chargeOrUsage }

  const keepKeys = [
    'amount',
    'utility_meter_id',
    'description',
    'utility_charge_type',  // for charges
    'utility_usage_type',   // for usages
    'start_date',
    'end_date',
    'measurement_unit',
    'estimated_meter_read'
  ]
  Object.keys(clone).forEach(key => {
    if (!keepKeys.includes(key)) {
      delete clone[key]
    }
  })

  return clone
}

async function validateWithAI(utilityBillId) {
  const utilityBill = await db("utility_bills").where({id: utilityBillId}).first()
  const {textract_bill_id, utility_account_id, archived} = utilityBill
  if (!textract_bill_id || archived) return

  const textractBill = await db("textract_bills").where({id: textract_bill_id})

  const existingValidation = await db("ai_validations").where({utility_bill_id: utilityBillId}).first()

  if (existingValidation) return

  const [savedBill] = await UtilityBill.find([utilityBillId])
  const NEW_BILL_JSON = cleanBill(savedBill)

  const previousValidationPromptNotes = await getValidationExceptionPromptTextForAccount(utilityBill.utility_account_id)

  const invoiceDate = new Date(utilityBill.invoice_date);
  const twelveMonthsBeforeDate = new Date(invoiceDate);
  twelveMonthsBeforeDate.setMonth(twelveMonthsBeforeDate.getMonth() - 12);

  const historicalBillIds = await db("utility_bills")
    .where({utility_account_id, archived: false})
    .where("invoice_date", ">", twelveMonthsBeforeDate)
    .where("invoice_date", "<", invoiceDate)
    .orderBy("invoice_date", "desc")
    .pluck("id")


  const billHistory = await UtilityBill.find(historicalBillIds)

  billHistory.forEach(bill => {
    delete bill.meters
    delete bill.meter_ids
  })

  const BILL_HISTORY_JSON = billHistory.map(bill => cleanBill(bill))

  let RAW_BILL_EXTRACT = JSON.stringify(parseOcrResponseIntoArrays(await s3Helpers.getTextractRawData(textract_bill_id)))

  if (RAW_BILL_EXTRACT.length > 200000) {
    RAW_BILL_EXTRACT = "Raw data too large... Infer based on history alone."
  }
  const promptParams= {
    NEW_BILL_JSON,
    BILL_HISTORY_JSON,
    RAW_BILL_EXTRACT,
    previousValidationPromptNotes
  }

  let prompt = getValidationPrompt(promptParams)

  prompot = applyTemplateData(prompt, textractBill)

  // apply template strings

  console.log("About to execute a prompt with this many characters:", prompt.length)
  // execute prompt
  try {

    validationResponse = await getGrokChatCompletion(prompt, "grok-4.3", "json", {skip_reasoning_upload: true})

    console.log("validationResponse", validationResponse)

    await db("ai_validations")
    .insert({
      utility_bill_id: utilityBill.id,
      response: validationResponse.response,
      severity: validationResponse.status,
      next_steps: validationResponse.next_steps,
      confidence: validationResponse.confidence,
      summary: validationResponse.summary,
      ...getTimestamps()
    })
  } catch(e) { console.log(e);
    await db("ai_validations")
    .insert({
      utility_bill_id: utilityBill.id,
      response: `ERROR in ai resquest: ${e}`,
      severity: "WARN",
      next_steps: "",
      confidence: 50,
      summary: "An error occurred.",
      ...getTimestamps()
    })

   }

}

function list(params={}, token) {
  const validationsQuery = db("ai_validations as av")
  .join("utility_bills as ub", "ub.id", "av.utility_bill_id")
  .join("utility_accounts as ua", "ua.id", "ub.utility_account_id")
  .join("textract_bills as tb", "tb.id", "ub.textract_bill_id")
  .leftJoin("users as u", "u.id", "ub.created_by_user_id")
  .leftJoin("users as u2", "u2.id", "av.validated_by_user_id")
  .select("av.*", "ua.acct_num", "ub.utility_account_id", "ub.textract_bill_id", "u.email as created_by_user", "u2.email as validated_by_user")
  .where({"ub.archived": false})
  .orderBy("human_validation_status", "desc")
  .orderBy("confidence", "asc")
  .orderBy("av.id", "desc")

  if (token.admin && params.client && params.client != "all") {
    validationsQuery.where({"tb.company_id": params.client})
  }


  if (!token.admin) {
    validationsQuery.where({"tb.company_id": token.company_id})
  }
  if (params.confidenceRange) {
    validationsQuery.where("confidence", ">=", params.confidenceRange[0])
    validationsQuery.where("confidence", "<=", params.confidenceRange[1])
  }
  if (params.dateRange && params.dateRange[0] && params.dateRange[1]) {
    validationsQuery.where("ub.created_at", ">=", params.dateRange[0])
    validationsQuery.where("ub.created_at", "<=", params.dateRange[1])
  }
  if (params.filters) {
    validationsQuery.where(params.filters).orderBy(
      params.sort || "id",
      params.order || 'desc'
    )
  } else {
    validationsQuery.orderBy("human_validation_status", "desc").orderBy("av.id", "desc")
  }

  return validationsQuery
}

function update(id, paramsToUpdate) {
  return db("ai_validations").where({id}).update({...paramsToUpdate, updated_at: new Date() })
}

async function getValidationExceptionPromptTextForAccount(utilityAccountId) {

  const billIds = await db("utility_bills as ub").where({utility_account_id: utilityAccountId}).pluck("id")

  const previousValidations = await db("ai_validations as av")
    .join("utility_bills as ub", "ub.id", "av.utility_bill_id")
    .whereIn("ub.id", billIds)
    .where({
    "av.human_validation_status": "Checked",
    "ub.archived": false}).pluck("summary")

    return previousValidations.filter(summary => summary).join("\n")
}

module.exports = {
  validateWithAI,
  list,
  update,
  getValidationExceptionPromptTextForAccount
}
