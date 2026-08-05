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

module.exports = async (customPromptText, options={}) => {
    const billSchema = getBillSchema(options);

    
    return `Only respond with stringified JSON. Do not explain anything. 

    Look at the provided PDF file and parse charges and usages from it according to the following formats:

    This is the GPT bill structure:
    ${billSchema}
    charges:
    ${chargeSchema}
    usages:
    ${usageSchema}

    In the "prompt_response" describe any difficulties or uncertainties encountered, and respond to any questions asked below.

    Instructions:
    ${customPromptText}

    Your response should consist only of stringified JSON in the structure of the provided data, with any additions or modifications per the provided instructions.

  `
}