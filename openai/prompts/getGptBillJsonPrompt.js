const {applyRules} = require("../../textract/split-rules-model")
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
    prompt_response: "your_response_here",
    charges: [],
    usages: [],
  };
  if (options.get_invoice_date_from_ai) {
    console.log("Adding invoice date to AI request...")
    schema.invoice_date = "date_here";
  }
  return JSON.stringify(schema).replace(/\s|\n/g, "");
}

module.exports = async (data, invoyagePromptNotes="", options={}) => {
  try {
 
    const billSchema = getBillSchema(options);

    options.gpt_bill_data_source = options.gpt_bill_data_source || "tables"

    return `Only respond with stringified JSON. Do not explain anything. 
    
    ${!options.gpt_bill_data_source == "tables" ? `I have OCR tables from Amazon Textract.
        The tables are from a utility bill. Infer metadata and line items from the tables. ` : ""}
        
    ${options.gpt_bill_data_source == "html" ? `I have a utility bill that has been parsed into an HTML file.`: ""}

    ${options.gpt_bill_data_source == "pdf" ? `I have a utility bill that's been decoded from PDF.`: ""}


    This is the return structure:
    ${billSchema}

    charges:
    ${chargeSchema}
    usages:
    ${usageSchema}

    Title case line item descriptions aside from acronyms. Use descriptions as they appear on the bill unless otherwise instructed. Always return the most granular, constituent charges available, rather than headers and totals.

    In the "prompt_response" describe any difficulties or uncertainties encountered, and respond to any questions asked below.

    Notes on the below tables:
    Line items have service start and end dates. These may be unique to the line item, but are often consistent across the whole bill.
    Charges will not always be indicated by a dollar sign.
    Line item amounts will not always appear in the same table column. Lines may include both a usage and a charge.
    Service Start Date and End Date may be labelled "Meter Read" dates or similar. If only one read or delivery date is provided, apply it to "end_date".
    Never combine charges. Return all charge amounts as they appear in the below data.

    ${invoyagePromptNotes ? "Important additional rules:" : ""}
    ${invoyagePromptNotes}


    The ${options.gpt_bill_data_source == "tables" ? `tables:` : options.gpt_bill_data_source == "pdf" ? "PDF" : `html:`}
    ${JSON.stringify(await applyRules(data, options.textract_configuration_id))}
    `
  } catch(e) {
    console.log(e)
  }
}
