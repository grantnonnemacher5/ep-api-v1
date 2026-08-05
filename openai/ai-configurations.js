require("dotenv").config()


const openaiConfig = {
  organization: "org-0zWSNx5DNq5rbo2uppfNJSsq",
  apiKey: process.env.OPENAI_API_KEY,
  timeout: 1800000
}

const xaiConfig = {
  apiKey: process.env.XAI_API_KEY,
  baseURL: "https://api.x.ai/v1", // Ensure this is correct for xAI
}

const geminiConfig = {
  apiKey: process.env.GOOGLE_GEMINI_API_KEY,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
}

module.exports = {
  xaiConfig,
  openaiConfig,
  geminiConfig
}