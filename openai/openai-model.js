require("dotenv").config()
const OpenAI = require("openai");
const util = require('util')
const getGptBillJsonPrompt = require("./prompts/getGptBillJsonPrompt");
const getSecondPassPrompt = require("./prompts/getSecondPassPrompt");
const parseOCRToHTMLPrompt = require("./prompts/parseRawOCRToHTMLPrompt.js")
const improveHtmlPrompt = require("./prompts/improveHtmlPrompt.js")
const { getTimestamps } = require("../helpers/timeHelpers");
const db = require("../data/db-config")
const {applyTemplateData} = require("./template-utils.js")
const {findByWithNesting} = require("../textract/textract-bills-model.js")
const {truncateTextractTables} = require("../helpers/ocr-helpers.js")
const {save} = require("./extracted_data/bill-model.js")
const getSupplementaryOCRCheckPrompt = require("./prompts/getSupplementaryOCRCheckPrompt.js");
const getPDFPrompt = require("./prompts/getPDFPrompt.js");
const { applyRules } = require("../textract/split-rules-model.js");
const { openaiConfig, xaiConfig, geminiConfig } = require("./ai-configurations.js");
const {getTextractConfig} = require("../textract/textract-config-helpers.js")
const s3 = require("../config/s3");
const {uploadReasoningForGPTBill} = require("../textract/s3-helpers")
const {billFields} = require("./prompts/schema/urjanet-fields.js")
const fetch = require('node-fetch');
if (!globalThis.fetch) {
  globalThis.fetch = fetch;
  globalThis.Request = fetch.Request;
  globalThis.Response = fetch.Response;
  globalThis.Headers = fetch.Headers;
}
const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY);

const DEFAULT_MODEL = "gpt-5-mini-high"

function listPromptNotes(token) {
  const {company_id} = token;
  return db("invoyage_prompt_notes").where({company_id}).orWhere({attachable_type: "company", attachable_id: company_id}).orderBy("attachable_type", "asc")
}

async function updatePromptNotes(newNotes, token) {
  try {

    const {company_id} = token;
    await db("invoyage_prompt_notes").where({id: newNotes.id, company_id}).update(newNotes)
    // MAKE THIS WORKW ITH DATA STANDARD
    return listPromptNotes(token)
  } catch(e) {
    console.log(e)
  }
}

async function createNewPromptNotes(token) {
  const {company_id} = token;
  await db("invoyage_prompt_notes").insert({
    name: "New Note",
    attachable_type: "utility_company",
    prompt_notes: "",
    second_pass_notes: "",
    html_notes: "",
    supplementary_ocr_instructions: "",
    company_id,
    ...getTimestamps()
  })
  return db("invoyage_prompt_notes").orderBy("id", "desc").first()
}

/**
 * getChatCompletion
 * -------------------------------------------------
 * Unified chat entry point:
 *   • OpenAI (default)
 *   • xAI Grok
 *   • Google Gemini (native SDK)
 */
/**
 * getChatCompletion
 * -------------------------------------------------
 * Unified chat entry point:
 *   • OpenAI (default)
 *   • xAI Grok
 *   • Google Gemini (native SDK)
 *
 * Requires:
 *   npm install openai @google/generative-ai node-fetch@2.6.12
 *
 * Add the fetch poly-fill once at the top of the file:
 *   const fetch = require('node-fetch');
 *   if (!globalThis.fetch) {
 *     globalThis.fetch = fetch;
 *     globalThis.Request = fetch.Request;
 *     globalThis.Response = fetch.Response;
 *     globalThis.Headers = fetch.Headers;
 *   }
 */
async function getChatCompletion(prompt, model, format = "json", options = {}) {
  model = model || DEFAULT_MODEL;

  try {
    console.log(`Getting chat completion with ${model}...`);

    // -------------------------------------------------
    // 1. GEMINI – native SDK
    // -------------------------------------------------
    if (model.includes("gemini")) {
      // Normalise model name (strip optional "models/" prefix)
      const geminiModel = model.replace(/^models\//, "");

      // Grok-2 style instruction for Gemini
      if (/grok-2/.test(model)) {
        prompt +=
          "\nImportantly, you do not need to return a prompt_response at all. Focus on returning only syntactically accurate JSON.";
      }

      const genModel = genAI.getGenerativeModel({
        model: geminiModel,
        generationConfig: {
          temperature: 0,
          responseMimeType: format === "json" ? "application/json" : "text/plain",
        },
      });

      console.log(`About to request Gemini generateContent (model: ${geminiModel})`);

      const result = await genModel.generateContent(prompt);
      const candidate = result.response.candidates?.[0];
      if (!candidate) throw new Error("Gemini returned no candidates");

      const part = candidate.content.parts[0];
      let responseText = part?.text?.trim() ?? "";

      // -------------------------------------------------
      // Reasoning handling (Gemini puts it in the same text)
      // -------------------------------------------------
      let reasoningText = "";
      if (/```json/.test(responseText)) {
        const parts = responseText.split(/```json/);
        if (parts.length > 1) {
          reasoningText = parts[0].trim();
          responseText = parts[1].split(/```/)[0].trim();
        }
      }

      // Upload reasoning
      if (reasoningText && !options.skip_reasoning_upload) {
        const [maxRow] = await db('gpt_bills').max('id');
        const nextId = (Object.values(maxRow || {})[0] || 0) + 1;
        console.log("Uploading reasoning for Gemini bill", nextId);
        await uploadReasoningForGPTBill(nextId, reasoningText);
      }

      // -------------------------------------------------
      // Return plain text if not JSON
      // -------------------------------------------------
      if (format !== "json") return responseText;

      // Clean any remaining markdown
      if (/```json/.test(responseText)) {
        responseText = responseText.split(/```json/)[1].split(/```/)[0].trim();
      }

      // Parse nested JSON strings
      let parsed = responseText;
      while (typeof parsed === "string") {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          break; // not JSON
        }
      }

      // Gemini has no citations – ignore that part
      return parsed;
    }

    // -------------------------------------------------
    // 2. OPENAI / GROK – unchanged (cleaned up)
    // -------------------------------------------------
    let ai;
    if (model.includes("grok")) {
      ai = new OpenAI(xaiConfig);
    } else {
      ai = new OpenAI(openaiConfig);
    }

    // Grok-2 instruction
    if (/grok-2/.test(model)) {
      prompt +=
        "\nImportantly, you do not need to return a prompt_response at all. Focus on returning only syntactically accurate JSON.";
    }

    const completionParams = {
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0,
      response_format: format === "json" ? { type: "json_object" } : undefined,
    };

    // OpenAI-specific tweaks
    if (model.includes("mini") || model.includes("o3")) {
      delete completionParams.temperature;
      const parts = model.split("-");
      completionParams.reasoning_effort = parts.pop();
      completionParams.model = parts.join("-");
    }

    if (["grok-4-fast", "grok-4-1-fast"].includes(model)) {
      // completionParams.search_parameters = { mode: "off" };
    }

    console.log("About to request OpenAI/Grok chat completion");

    let response = await ai.chat.completions.create(completionParams);
    const data = response.data ?? response;

    console.log(data);

    if (format !== "json") {
      return data.choices[0].message.content;
    }

    const msg = data.choices[0].message;
    let responseText = msg.content ?? "";
    let reasoningText = msg.reasoning_content ?? "";

    // Citations
    if (reasoningText && data.citations) {
      reasoningText += JSON.stringify(data.citations);
    }

    // Upload reasoning
    if (reasoningText && !options.skip_reasoning_upload) {
      const [maxRow] = await db('gpt_bills').max('id');
      const nextId = (Object.values(maxRow || {})[0] || 0) + 1;
      console.log("Uploading reasoning for OpenAI/Grok bill", nextId);
      await uploadReasoningForGPTBill(nextId, reasoningText);
    }

    // Strip markdown
    if (/```json/.test(responseText)) {
      responseText = responseText.split(/```json/)[1].split(/```/)[0].trim();
    }

    // Parse nested JSON strings
    let parsed = responseText;
    while (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        break;
      }
    }

    // Append citations to `prompt_response` if present
    if (data.citations && parsed?.prompt_response != null) {
      parsed.prompt_response +=
        "The following resources provided information for this response: \n" +
        JSON.stringify(data.citations);
    }

    return parsed;

  } catch (e) {
    console.error("Error during API call:", e);
    throw e; // Re-throw so caller can handle
  }
}

/**
 * getPDFChatCompletion
 * -------------------------------------------------
 * Unified entry point:
 *   • OpenAI (any model not containing "grok" or "gemini")
 *   • xAI Grok
 *   • Google Gemini (native SDK)
 */
async function getPDFChatCompletion(prompt, model, format = "json", options = {}) {
  try {
    model = model || DEFAULT_MODEL;

    // -------------------------------------------------
    // 1. Build the *system* prompt (used for every provider)
    // -------------------------------------------------
    const systemPrompt = `You are a data entry professional tasked with converting a PDF to JSON charges and usages according to the user's schema. Pay attention to detail and focus on returning complete, accurate data. The data will be provided in PDF format. Always respond with stringified JSON of a bill with \`charges\` and \`usages\` arrays`;

    // -------------------------------------------------
    // 2. GEMINI – native SDK
    // -------------------------------------------------
    if (model.includes("gemini")) {
      // Normalise model name (strip optional "models/" prefix)
      const geminiModel = model.replace(/^models\//, "");

      const genModel = genAI.getGenerativeModel({
        model: geminiModel,
        generationConfig: {
          temperature: 0,
          // Force JSON – Gemini will obey the prompt + mime type
          responseMimeType: format === "json" ? "application/json" : "text/plain",
        },
        // Ask Gemini to include its internal reasoning (optional)
        // This mirrors OpenAI's `reasoning_content`
        safetySettings: [], // keep default
        // No extra_body – Gemini uses `systemInstruction` for system prompt
        systemInstruction: { // <-- Gemini system prompt
          parts: [{ text: systemPrompt }],
        },
      });

      console.log(`About to request Gemini generateContent (model: ${geminiModel})`);

      // Single-shot request – Gemini does not have a "messages" array
      const result = await genModel.generateContent([
        // User message
        { text: prompt },
        // Optional: request reasoning (Gemini returns it in the same part)
        // We just ask in the prompt: "Include your step-by-step reasoning before the JSON."
      ]);

      const candidate = result.response.candidates?.[0];
      if (!candidate) {
        throw new Error("Gemini returned no candidates");
      }

      // Gemini puts everything in `parts`
      const part = candidate.content.parts[0];
      let responseText = part?.text?.trim() ?? "";

      // -------------------------------------------------
      // Reasoning handling (Gemini does not have a separate field)
      // -------------------------------------------------
      let reasoningText = "";
      if (responseText.includes("```json")) {
        // Split reasoning (everything before the first ```json) and JSON
        const parts = responseText.split(/```json/);
        if (parts.length > 1) {
          reasoningText = parts[0].trim();
          responseText = parts[1].split(/```/)[0].trim();
        }
      }

      // Upload reasoning (same logic you already have)
      if (reasoningText && !options.skip_reasoning_upload) {
        const [maxRow] = await db('gpt_bills').max('id');
        const nextId = (Object.values(maxRow || {})[0] ?? 0) + 1;
        console.log("Uploading reasoning for Gemini bill", nextId);
        await uploadReasoningForGPTBill(nextId, reasoningText);
      }

      // -------------------------------------------------
      // Return plain text if not JSON
      // -------------------------------------------------
      if (format !== "json") return responseText;

      // -------------------------------------------------
      // Parse JSON (clean markdown if still present)
      // -------------------------------------------------
      if (/```json/.test(responseText)) {
        responseText = responseText.split(/```json/)[1].split(/```/)[0].trim();
      }

      const parsedJson = JSON.parse(responseText);

      // Gemini has no `citations` field – you can ignore or add a placeholder
      // parsedJson.prompt_response += ...

      return parsedJson;
    }

    // -------------------------------------------------
    // 3. OPENAI / GROK – unchanged (except a few clean-ups)
    // -------------------------------------------------
    let client;
    if (model.includes("grok")) {
      client = new OpenAI(xaiConfig);
    } else {
      client = new OpenAI(openaiConfig);
    }

    const chatCompletionParams = {
      model,
      temperature: 0,
      response_format: format === "json" ? { type: "json_object" } : undefined,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user",   content: prompt },
      ],
    };

    // ---- OpenAI-specific tweaks ---------------------------------
    if (model.includes("mini") || model.includes("o3")) {
      delete chatCompletionParams.temperature;
      const parts = model.split("-");
      chatCompletionParams.reasoning_effort = parts.pop();
      chatCompletionParams.model = parts.join("-");
    }

    if (["grok-4-fast", "grok-4-1-fast"].includes(model)) {
      // chatCompletionParams.search_parameters = { mode: "off" };
    }

    console.log("Prompt built:", prompt);
    console.log("About to request OpenAI/Grok chat completion");

    const response = await client.chat.completions.create(chatCompletionParams);

    // Normalise response shape (some SDK versions return .data, some the object)
    const data = response.data ?? response;

    if (format !== "json") {
      return data.choices[0].message.content;
    }

    const msg = data.choices[0].message;
    let responseText = msg.content ?? "";
    let reasoningText = msg.reasoning_content ?? "";

    // Citations handling (OpenAI/Grok)
    if (reasoningText && data.citations) {
      reasoningText += JSON.stringify(data.citations);
    }

    // Upload reasoning
    if (reasoningText && !options.skip_reasoning_upload) {
      const [maxRow] = await db('gpt_bills').max('id');
      const nextId = (Object.values(maxRow || {})[0] ?? 0) + 1;
      console.log("Uploading reasoning for OpenAI/Grok bill", nextId);
      await uploadReasoningForGPTBill(nextId, reasoningText);
    }

    // Clean markdown-wrapped JSON
    if (/```json/.test(responseText)) {
      responseText = responseText.split(/```json/)[1].split(/```/)[0].trim();
    }

    const parsedJson = JSON.parse(responseText);

    if (data.citations) {
      parsedJson.prompt_response +=
        "The following resources provided information for this response: \n" +
        JSON.stringify(data.citations);
    }

    return parsedJson;

  } catch (e) {
    console.error("Error in getPDFChatCompletion:", e);
    throw e;
  }
}

async function getCustomPrompts(textractBill, mode="first_pass") {
  const paramToPluck = mode == "first_pass" 
    ? "prompt_notes" 
    : mode == "second_pass" 
      ? "second_pass_notes"
      : mode == "html" 
        ? "html_notes" 
        : mode == "supplementary_ocr"
          ? "supplementary_ocr_instructions"
          : mode == "pdf_reader"
          ? "pdf_reader"
          : "first_pass"
    let companyPrompts = '';

    companyPrompts = (await db("invoyage_prompt_notes")
      .where({
        company_id: textractBill.company_id,
        attachable_id: textractBill.utility_company_id,
        attachable_type: "utility_company"
      })
      .pluck(paramToPluck))
      .join(", ");
    
    if (!companyPrompts) {
      companyPrompts = (await db("invoyage_prompt_notes")
        .where({
          company_id: 11,
          attachable_id: textractBill.utility_company_id,
          attachable_type: "utility_company"
        })
        .pluck(paramToPluck))
        .join(", ");
    }
  const accountPrompts = (await db("invoyage_prompt_notes").where({attachable_id: textractBill.utility_account_id, attachable_type: "utility_account"}).pluck(paramToPluck)).join(", ")
  const clientCompanyPrompts = (await db("invoyage_prompt_notes").where({attachable_id: textractBill.company_id, attachable_type: "company"}).pluck(paramToPluck)).join(", ")
  const clientCompanyString = clientCompanyPrompts ? `The following prompts are the highest priority and override any prior conflicting instructions. Ensure you follow the following instructions above all others: ${clientCompanyPrompts}` : ""
  return companyPrompts + accountPrompts + "\n" + clientCompanyString
}

const buildResponse = (builder, newRes) => {
  console.log("building charges from newRes", newRes)
  const keysToBuild = ["total_cost", "start_date", "end_date", "invoice_date", "prompt_response", "citations", ...billFields.map(bf => bf.name), "rate"]
  for (let key of keysToBuild) {
    if (!builder[key] && newRes[key] && newRes[key] !== "date_here") {
      builder[key] = newRes[key];
    }
  }

  builder.charges.push(...newRes.charges);
  builder.usages.push(...newRes.usages);

  return builder;
};

async function processTables(textractBill, options) {
  try {
    const {
      getPromptFunction,
      getCustomPromptsArgs = [],
      initialCheck = () => true,
    } = options;

    if (!initialCheck()) return;

    const textractConfig = await getTextractConfig(textractBill)

    const promptOptions = {
      ...textractConfig, 
      textract_configuration_id: textractConfig.id,
      gptBill: options.gptBill
    }

    const promptText = await applyTemplateData(
      await getCustomPrompts(textractBill, ...getCustomPromptsArgs),
      textractBill
    );

    const tableValues = textractBill.tables.map((t) => ({
      title: t.title,
      page: t.page,
      rows: t.rows,
    }));

    let nextPromptTables = [];
    let responseBuilder = {
      charges: [],
      usages: [],
      meters: [],
    };

    for (let i = 0; i < tableValues.length; i++) {
      const nextTable = [["Title", tableValues[i].title], ...(tableValues[i].rows || [])];
      const currentSize =
        JSON.stringify(nextPromptTables).length + JSON.stringify(nextTable).length;

      if (currentSize < 50000) {
        nextPromptTables.push(nextTable);
      } else {
        console.log("Limit reached, executing partial prompt");
        nextPromptTables = await applyRules(nextPromptTables, textractConfig.id)
        const currentPrompt = await getPromptFunction(nextPromptTables, promptText, promptOptions);
        console.log(currentPrompt);
        console.log("Sending prompt to...", textractConfig.ai_model)
        const lineItemsResponse = await getChatCompletion(currentPrompt, textractConfig.ai_model);
        console.log(lineItemsResponse)
        responseBuilder = buildResponse(responseBuilder, lineItemsResponse);
        nextPromptTables = [nextTable];
      }
    }

    if (nextPromptTables.length) {
      console.log("Tables complete. Finishing up final prompt...");
      nextPromptTables = await applyRules(nextPromptTables, textractConfig.id)
      const currentPrompt = await getPromptFunction(nextPromptTables, promptText, promptOptions);
      console.log(currentPrompt);
      console.log("Sending prompt to...", textractConfig.ai_model)
      const lineItemsResponse = await getChatCompletion(currentPrompt, textractConfig.ai_model);
      responseBuilder = buildResponse(responseBuilder, lineItemsResponse);
    }

    console.log("About to return response:", responseBuilder);
    return responseBuilder;
  } catch(e) {
    console.log("error in parseTables:", e)
  }
}


async function processHtml(textractBill, options={}) {
  try {

    const textractConfig = await getTextractConfig(textractBill)

    console.log('Found textractConfig:', textractConfig);

    const promptOptions = {
      ...textractConfig, 
      textract_configuration_id: textractConfig.id,
      gptBill: options.gptBill
    }

    const promptText = await applyTemplateData(
      await getCustomPrompts(textractBill),
      textractBill
    );

    let responseBuilder = {
      charges: [],
      usages: [],
      meters: [],
    };

    const htmlFromGpt = await db("gpt_html_bills").where({textract_bill_id: textractBill.id}).first()

    if (!htmlFromGpt) return


    console.log("Company prompt text:", promptText)
    const fullPromptText = await options.getPromptFunction(htmlFromGpt.html, promptText, promptOptions);
    console.log("Full prompt text:", fullPromptText)
    const lineItemsResponse = await getChatCompletion(fullPromptText, textractConfig.ai_model);
    responseBuilder = buildResponse(responseBuilder, lineItemsResponse);

    console.log("About to return response:", responseBuilder);
    return responseBuilder;
  } catch(e) {
    console.log("error in parseTables:", e)
  }
}

async function processRaw(textractBill, options) {
  try {
    const {
      getPromptFunction,
      getCustomPromptsArgs = [],
      initialCheck = () => true,
    } = options;

    if (!initialCheck()) return;

    const textractConfig = await getTextractConfig(textractBill)

    console.log('Found textractConfig:', textractConfig);

    const promptOptions = {
      ...textractConfig, 
      textract_configuration_id: textractConfig.id,
      gptBill: options.gptBill
    }

    const promptText = await applyTemplateData(
      await getCustomPrompts(textractBill, ...getCustomPromptsArgs),
      textractBill
    );

    let responseBuilder = {
      charges: [],
      usages: [],
      meters: [],
    };

    const currentPrompt = await getPromptFunction(options.gptBill, promptText, promptOptions);
    console.log(currentPrompt);

    const lineItemsResponse = await getChatCompletion(currentPrompt, textractConfig.ai_model );
    responseBuilder = buildResponse(responseBuilder, {...lineItemsResponse});

    console.log("About to return response:", responseBuilder);
    return responseBuilder;
  } catch(e) {
    console.log("error in parseTables:", e)
  }
}

async function processPdf(textractBill, options) {
  try {

    const textractConfig = await getTextractConfig(textractBill)

    console.log('Found textractConfig:', textractConfig);

    const promptOptions = {
      ...textractConfig, 
      textract_configuration_id: textractConfig.id,
      gptBill: options.gptBill,
      gpt_bill_data_source: "pdf"
    }

    const customPromptText = await applyTemplateData(
      await getCustomPrompts(textractBill),
      textractBill
    );






    let responseBuilder = {
      charges: [],
      usages: [],
      meters: [],
    };

    const prompt = await getGptBillJsonPrompt( textractBill.pdf_text, customPromptText, promptOptions);

    const lineItemsResponse = await getPDFChatCompletion(prompt, textractConfig.ai_model );
    responseBuilder = buildResponse(responseBuilder, {...lineItemsResponse});

    console.log("About to return response:", responseBuilder);
    return responseBuilder;
  } catch(e) {
    console.log("error in parseTables:", e)
  }
}

async function doSupplementaryPass(textractBill) {
  try {
    const gptBill = textractBill.gpt_bill;

    console.log("Here's my gpt_bill", gptBill)

    const options = {
      getPromptFunction: getSupplementaryOCRCheckPrompt,
      getCustomPromptsArgs: ["supplementary_ocr"],
      initialCheck: () => !!gptBill,
      gptBill
    };

    return await processRaw(textractBill, options);
  } catch (e) {
    console.error("Error in doSupplementaryPass:", e);
  }
}

async function doSecondPass(textractBill) {
  const gptBill = textractBill.gpt_bill;

  console.log("Here's my gpt_bill", gptBill)

  const options = {
    getPromptFunction: getSecondPassPrompt,
    getCustomPromptsArgs: ["second_pass"],
    initialCheck: () => !!gptBill,
    gptBill
  };

  return await processTables(textractBill, options);
}


async function convertRawOCRToHtml(params) {
  const promptText = parseOCRToHTMLPrompt(params)
  console.log("Doing prompt...")
  console.log(promptText)
  const htmlResponse = await getChatCompletion(promptText, DEFAULT_MODEL, 'html');
  console.log("Response after ai parsing:", htmlResponse)
  const sanitizedHtmlResponse = htmlResponse.slice(htmlResponse.indexOf('<'), htmlResponse.lastIndexOf('>') + 1);
  return sanitizedHtmlResponse;
}

async function improveExistingHTML(rawDataArrays, previousHtml, html_notes) {
  const promptText = improveHtmlPrompt({rawDataArrays, previousHtml, html_notes})
  console.log("Doing prompt...")
  console.log(promptText)
  const htmlResponse = await getChatCompletion(promptText, DEFAULT_MODEL, 'html');
  console.log("Response after ai parsing:", htmlResponse)
  const sanitizedHtmlResponse = htmlResponse.slice(htmlResponse.indexOf('<'), htmlResponse.lastIndexOf('>') + 1);
  return sanitizedHtmlResponse;
}

async function parseBill(textractBill) {
  const textractConfig = await getTextractConfig(textractBill)
  const options = {
    getPromptFunction: getGptBillJsonPrompt,
    getCustomPromptsArgs: []
  };
  if (textractConfig.gpt_bill_data_source == "html") {
    return await processHtml(textractBill, options)
  }  if (["pdf", "structured-pdf"].includes(textractConfig.gpt_bill_data_source) && textractBill.pdf_text && textractBill.pdf_text.replace(/\n|\s/ig, "")) {
    return await processPdf(textractBill, options)
  }else {

    console.log("About to processTables...")
    
    return await processTables(textractBill, options);
  }
}


async function performSupplementaryPassOnBill(textract_bill_id) {
  const tBill = await findByWithNesting({id: textract_bill_id});
  console.log("About to do_supplementary_pass on tBill:", tBill);

  const parsedLineItems = await doSupplementaryPass(tBill);
  if (!parsedLineItems) {
    throw new Error("Something went wrong during the second pass");
  }

  try {
    await save(parsedLineItems, tBill);
    const bill = await findByWithNesting({id: textract_bill_id});
    return bill;
  } catch (err) {
    console.log(err);
    throw err;
  }
}

module.exports = {
  getChatCompletion,
  parseBill,
  doSecondPass,
  createNewPromptNotes,
  listPromptNotes,
  updatePromptNotes,
  convertRawOCRToHtml,
  improveExistingHTML,
  doSupplementaryPass,
  performSupplementaryPassOnBill,
  getPDFChatCompletion,
  processPdf
}