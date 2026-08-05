require("dotenv").config()
const fetch = require("node-fetch")
const db = require("../data/db-config")
const { xaiConfig } = require("../openai/ai-configurations")
const { uploadReasoningForGPTBill } = require("../textract/s3-helpers")

if (!globalThis.fetch) {
  globalThis.fetch = fetch
  globalThis.Request = fetch.Request
  globalThis.Response = fetch.Response
  globalThis.Headers = fetch.Headers
}

const DEFAULT_MODEL = "grok-4.3"

/**
 * getGrokChatCompletion
 * -------------------------------------------------
 * Unified chat entry point for the new xAI Responses API
 * (https://docs.x.ai/developers/model-capabilities/text/comparison).
 *
 * Unlike the legacy `chat.completions.create` endpoint used in
 * `openai/openai-model.js#getChatCompletion`, grok-4.3 and newer reasoning
 * models are exposed through `POST /v1/responses` with a different request
 * shape (`input` instead of `messages`, `reasoning.effort` instead of
 * `reasoning_effort`, `text.format` instead of `response_format`, etc.).
 *
 * Drop-in compatible signature with the legacy helper so callers can swap
 * `getChatCompletion` for `getGrokChatCompletion` without changing call sites.
 *
 * @param {string|Array<{role:string,content:string}>} prompt
 *        Either a raw prompt string (becomes a single user message) or an
 *        array of message objects (`{role, content}`) passed straight through
 *        as the Responses API `input`.
 * @param {string}  [model="grok-4.3"]
 *        Any xAI model that speaks the Responses API.
 * @param {("json"|"text"|"json_schema")} [format="json"]
 *        Output format. `"json"` (the default) sets `text.format` to
 *        `json_object` and parses the result. `"json_schema"` requires
 *        `options.schema`.
 * @param {object} [options]
 * @param {boolean} [options.skip_reasoning_upload=false]
 *        Skip uploading encrypted reasoning content to S3.
 * @param {("low"|"medium"|"high")} [options.reasoning_effort]
 *        Maps to `reasoning.effort`. Defaults to model default ("medium").
 * @param {string}  [options.system]
 *        Convenience system prompt, prepended to the input when `prompt`
 *        is a string.
 * @param {object}  [options.schema]
 *        JSON schema, used when `format === "json_schema"`.
 * @param {string}  [options.schema_name="response_schema"]
 * @param {boolean} [options.schema_strict=true]
 * @param {object}  [options.extra]
 *        Arbitrary extra fields merged into the request body
 *        (e.g. `tools`, `previous_response_id`, `search_parameters`).
 * @returns {Promise<object|string>}
 */
async function getGrokChatCompletion(prompt, model = DEFAULT_MODEL, format = "json", options = {}) {
  model = model || DEFAULT_MODEL

  // -------------------------------------------------
  // 1. Build `input` array (Responses API replaces `messages`)
  // -------------------------------------------------
  let input
  if (Array.isArray(prompt)) {
    input = prompt
  } else {
    input = []
    if (options.system) input.push({ role: "system", content: options.system })
    input.push({ role: "user", content: prompt })
  }

  // -------------------------------------------------
  // 2. Build request body
  // -------------------------------------------------
  const body = { model, input }

  if (options.reasoning_effort) {
    body.reasoning = { effort: options.reasoning_effort }
  }

  if (format === "json") {
    body.text = { format: { type: "json_object" } }
  } else if (format === "json_schema") {
    if (!options.schema) throw new Error("getGrokChatCompletion: format='json_schema' requires options.schema")
    body.text = {
      format: {
        type: "json_schema",
        name: options.schema_name || "response_schema",
        schema: options.schema,
        strict: options.schema_strict !== false,
      },
    }
  }
  // For format === "text" we leave `text` unset so the model returns plain text.

  // Ask the API to include encrypted reasoning so we can persist it.
  if (!options.skip_reasoning_upload) {
    body.include = Array.from(new Set([...(body.include || []), "reasoning.encrypted_content"]))
  }

  if (options.extra && typeof options.extra === "object") {
    Object.assign(body, options.extra)
  }

  // -------------------------------------------------
  // 3. Fire the request
  // -------------------------------------------------
  const baseURL = (xaiConfig.baseURL || "https://api.x.ai/v1").replace(/\/+$/, "")
  const url = `${baseURL}/responses`

  console.log(`Getting Grok Responses-API completion with ${model}...`)

  let res
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${xaiConfig.apiKey}`,
      },
      body: JSON.stringify(body),
      timeout: 1800000,
    })
  } catch (e) {
    console.error("Network error calling xAI Responses API:", e)
    throw e
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "")
    const err = new Error(`xAI Responses API error ${res.status} ${res.statusText}: ${errText}`)
    err.status = res.status
    throw err
  }

  const data = await res.json()

  // -------------------------------------------------
  // 4. Pull text + reasoning out of the Responses API shape
  // -------------------------------------------------
  const { responseText, reasoningText } = extractResponseParts(data)

  // Persist encrypted reasoning so we have an audit trail (mirrors openai-model.js)
  if (reasoningText && !options.skip_reasoning_upload) {
    try {
      const [maxRow] = await db("gpt_bills").max("id")
      const nextId = (Object.values(maxRow || {})[0] || 0) + 1
      console.log("Uploading reasoning for Grok bill", nextId)
      await uploadReasoningForGPTBill(nextId, reasoningText)
    } catch (e) {
      console.log("Failed to upload Grok reasoning:", e)
    }
  }

  // -------------------------------------------------
  // 5. Format the return value
  // -------------------------------------------------
  if (format === "text") return responseText

  // Strip ```json fences if the model wrapped the JSON
  let cleaned = responseText
  if (/```json/.test(cleaned)) {
    cleaned = cleaned.split(/```json/)[1].split(/```/)[0].trim()
  }

  // Walk through nested JSON strings (some prompts return a JSON-encoded JSON string)
  let parsed = cleaned
  while (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed)
    } catch {
      break
    }
  }

  // Append citations to prompt_response when both exist (parity with openai-model.js)
  if (data.citations && parsed && typeof parsed === "object" && parsed.prompt_response != null) {
    parsed.prompt_response +=
      "\nThe following resources provided information for this response: \n" +
      JSON.stringify(data.citations)
  }

  return parsed
}

/**
 * Pulls the assistant text and any reasoning content out of a Responses API
 * payload. Handles both the convenience `output_text` string and the canonical
 * `output[]` array (which is what the raw HTTP API returns).
 */
function extractResponseParts(data) {
  let responseText = ""
  let reasoningText = ""

  if (typeof data.output_text === "string" && data.output_text.length) {
    responseText = data.output_text
  }

  if (Array.isArray(data.output)) {
    for (const item of data.output) {
      if (!item || typeof item !== "object") continue

      if (item.type === "message") {
        if (Array.isArray(item.content)) {
          for (const c of item.content) {
            if (c?.type === "output_text" && typeof c.text === "string") {
              if (!responseText) responseText = c.text
            }
          }
        }
      } else if (item.type === "reasoning") {
        const summaryText = Array.isArray(item.summary)
          ? item.summary
              .map(s => (typeof s === "string" ? s : s?.text || ""))
              .filter(Boolean)
              .join("\n")
          : ""
        const enc = item.encrypted_content || ""
        const combined = [summaryText, enc].filter(Boolean).join("\n")
        if (combined) reasoningText += (reasoningText ? "\n" : "") + combined
      }
    }
  }

  if (data.citations) {
    reasoningText += (reasoningText ? "\n" : "") + JSON.stringify(data.citations)
  }

  return { responseText, reasoningText }
}

module.exports = {
  getGrokChatCompletion,
  extractResponseParts,
  DEFAULT_MODEL,
}
