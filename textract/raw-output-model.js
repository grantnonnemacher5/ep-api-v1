const db = require("../data/db-config")
// const {validateHTML} = require("../helpers/html-helpers");
const { getTimestamps } = require("../helpers/timeHelpers");
const {applyTemplateData} = require("../openai/template-utils")
const OpenAI = require("../openai/openai-model")
const {getArrayParsedData, parseOcrResponseIntoArrays} = require("./raw-output-parsers")
const s3Helpers = require("./s3-helpers")

async function handleHtmlBill(textract_bill_id, isImprovement = false) {
  const textractBill = await db("textract_bills").where({id: textract_bill_id}).first()
  console.log("Beginnign html processing for textractBill:", textractBill)
  const rawData = await s3Helpers.getTextractRawData(textract_bill_id)
  let rawDataArrays = parseOcrResponseIntoArrays(rawData);

  if (JSON.stringify(rawDataArrays).size > 300000) return
  const existingHtmlBill = await db("gpt_html_bills").where({ textract_bill_id }).first();

  const promptNotes = await db("invoyage_prompt_notes").where({
    attachable_type: "utility_company",
    attachable_id: textractBill.utility_company_id
  }).first()
  let html_notes;
  if (promptNotes) {
    console.log("HEre are the promptNotes", promptNotes)
    html_notes = promptNotes.html_notes
    console.log("Looking at html_notes:", html_notes)
    if (html_notes) {
      html_notes = await applyTemplateData(html_notes, textractBill)
    }
  }

  if (!existingHtmlBill || isImprovement) {
    console.log("About to make request to OpenAI...");
    const responseHtml = isImprovement
      ? await OpenAI.improveExistingHTML(rawDataArrays, existingHtmlBill.html, html_notes)
      : await OpenAI.convertRawOCRToHtml({ rawDataArrays, html_notes });

    const HTMLValidation = {isValid: true} // validateHTML(responseHtml);
    if (HTMLValidation.isValid) {
      const dataToPersist = {
        html: responseHtml,
        textract_bill_id: textract_bill_id,
        ...(isImprovement ? { updated_at: new Date() } : getTimestamps()),
      };

      if (isImprovement) {
        await db("gpt_html_bills").where({ textract_bill_id }).update(dataToPersist);
      } else {
        await db("gpt_html_bills").insert(dataToPersist);
      }
    }
    return responseHtml;
  } else {
    return existingHtmlBill.html;
  }
}

async function parseRawDataToHTML(textract_bill_id) {
  return handleHtmlBill(textract_bill_id);
}

async function improveHtml(textract_bill_id) {
  return handleHtmlBill(textract_bill_id, true);
}


module.exports = {
  parseRawDataToHTML,
  improveHtml
}