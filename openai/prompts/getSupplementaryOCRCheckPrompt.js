const {convertDbDataToGptReturnData} = require("../openai-helpers")
const {getArrayParsedData} = require("../../textract/raw-output-parsers")
const usageSchema = `{
  meter_num: "",
  start: "date_here",
  end: "date_here",
  description: "", 
  amount: 0,
  estimated: false,
  measurement_unit: "" 
}`.replace(/\s|\n/g, "")
const chargeSchema= `{
  meter_num: "",
  start: "date_here",
  end: "date_here",
  description: "",
  amount: 0,
}`.replace(/\s|\n/g, "")

const getBillSchema = (options = {}) => {
  const schema = {
    total_cost: 0,
    start_date: "date_here",
    end_date: "date_here",
    charges: [],
    usages: [],
    prompt_response: "your_response_here"
  };
  if (options.get_invoice_date_from_ai) {
    console.log("Adding invoice date to AI request...")
    schema.invoice_date = "date_here";
  }
  return JSON.stringify(schema).replace(/\s|\n/g, "");
}

module.exports = async (gptBill, customPromptText, options={}) => {
  const billSchema = getBillSchema(options);
  const pageWordLineArray = await getArrayParsedData(gptBill.textract_bill_id)
  // apply rules here

  console.log("Building prompt from data:", pageWordLineArray)
  
  return `Only respond with stringified JSON. Do not explain anything. 

  You are making a supplemental data-processing run after a first pass. I'm providing you with some JSON that represents a utility bill. There is information we want you to verify and/or extract in some subsequent OCR text.

  This is the GPT bill structure:
  ${billSchema}
  charges:
  ${chargeSchema}
  usages:
  ${usageSchema}

  In the "prompt_response" describe any difficulties or uncertainties encountered, and respond to any questions asked below.

  Instructions:
  ${customPromptText}

  This is the GPT-generated bill data:
  ${JSON.stringify(convertDbDataToGptReturnData(gptBill))}

  The data:
  ${JSON.stringify(pageWordLineArray)}

  Your response should consist only of stringified JSON in the structure of the provided data, with any additions or modifications per the provided instructions.

  `
}
