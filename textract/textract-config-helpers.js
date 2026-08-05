const db = require("../data/db-config")
const {getTimestamps} = require("../helpers/timeHelpers")

async function getTextractConfig(textractBill) {
  const { company_id, utility_company_id} = textractBill;

  if (!utility_company_id) return {}

  const configQueries = [
    {
      description: 'client-specific',
      query: { utility_company_id, company_id },
    },
    {
      description: 'EP-specific',
      query: { utility_company_id, company_id: 11 },
    },
    {
      description: 'general',
      query: { utility_company_id },
    },
  ];

  for (const { description, query } of configQueries) {
    const config = await db('textract_configurations')
      .where(query)
      .first();
      
    if (config) {
      console.log(`Found ${description} Textract configuration`);
      return config;
    }
  }

  console.log('No Textract configuration found');
  return {};
}

async function cloneConfig(configuration, { company_id, utility_company_id }) {
  if ((company_id && utility_company_id) || (!company_id && !utility_company_id)) {
    throw new Error('Exactly one of company_id or utility_company_id must be provided');
  }

  // Remove original ID
  
  
  // Create new configuration
  const newConfiguration = {
    ...configuration,
    ...(company_id ? { company_id } : { utility_company_id }),
    ...getTimestamps()
  };
  delete newConfiguration.id;

  const [id] = await db('textract_configurations').insert(newConfiguration);

  const configQueries = await db('textract_configuration_queries').where({
    textract_configuration_id: configuration.id
  });
  
  for (let configQuery of configQueries) {
    delete configQuery.id;
    const newConfigQuery = {
      ...configQuery,
      textract_configuration_id: id,
      ...getTimestamps()
    };
    await db('textract_configuration_queries').insert(newConfigQuery);
  }

  const configSplitRules = await db('textract_configuration_split_rules').where({
    textract_configuration_id: configuration.id
  });
  
  for (let configSplitRule of configSplitRules) {
    delete configSplitRule.id;
    const newConfigSplitRule = {
      ...configSplitRule,
      textract_configuration_id: id,
      ...getTimestamps()
    };
    await db('textract_configuration_split_rules').insert(newConfigSplitRule);
  }

  return id;
}

module.exports = {
  getTextractConfig,
  cloneConfig
}