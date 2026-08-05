const OpenAI = require('openai');
const initializeDataChat = require("../prompts/chat/initializeDataChat")
const Property = require("../../properties/properties-model")
const {openaiConfig} = require("../ai-configurations")

const openai = new OpenAI(openaiConfig);

const model = "o3-mini-2025-01-31";
const costPerTokenMap = {
  'o3-mini-2025-01-31': .0000011,
  'gpt-4o-mini': .00000015,
  'gpt-4o': .000005,
  'gpt-4-turbo': .00001,
}

const initializeConversation = async (property_id=2383, energy_type_name, messages=[]) => {
  const propertyData = await getConversationData(property_id, energy_type_name)
  console.log(propertyData, "propertyData")
  const initialPrompt = initializeDataChat(propertyData);
  console.log(initialPrompt)
  const newMessage = { role: "user", content: initialPrompt }
  messages.push(newMessage)
  const completionParams = {
    model,
    messages,
  };
  if (!model.includes("o3")) {
    completionParams.temperature = 0.2;
  }
  const response = await openai.chat.completions.create(completionParams);
  
  if (!response.data) response.data = response
  messages.push(response.data.choices[0].message)

  // Retrieve and log the total token usage from the response
  console.log(response.data.usage)
  const tokenUsage = response.data.usage.total_tokens;
  console.log(`Total token usage: ${tokenUsage}`);

  return {data: response.data, tokenUsage, perTokenPrice: costPerTokenMap[model]};
}; 

const continueConversation = async (userMessage, messages) => {
  messages.push(userMessage)

  const completionParams = {
    model,
    messages,
  };
  if (!model.includes("o3")) {
    completionParams.temperature = 0.2;
  }
  
  const response = await openai.chat.completions.create(completionParams);

  if (!response.data) response.data = response

  messages.push(response.data.choices[0].message)
  const tokenUsage = response.data.usage.total_tokens;

  return {data: response.data, tokenUsage, perTokenPrice: costPerTokenMap[model]};
};

const getConversationData = async (property_id, energy_type_name=null) => {
  console.log("Property ID", property_id)
  const property = await Property.getResponseProperty(property_id);
  console.log("Property", property)

  let mcds, apiData;
  if (energy_type_name) {
    apiData = await Property.searchMcdByEnergyType({property_id, energy_type_name });
  } else {
    apiData = await Property.searchMcdByEnergyType({property_id })
  }

  console.log(mcds)

  mcds = apiData.energy_type_aggregated_monthly_data


  console.log("mcds", mcds)

  // const threeYearsAgo = new Date();
  // threeYearsAgo.setFullYear(threeYearsAgo.getFullYear() - 3);
  // mcds = mcds.filter(mcd => new Date(mcd.effective_month) >= threeYearsAgo);
  return {property, mcds};
}

module.exports = {
  initializeConversation,
  continueConversation,
};