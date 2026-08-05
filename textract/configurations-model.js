const db = require("../data/db-config")

function list(token) {
  const listQuery = db("textract_configurations").orderBy("name", "asc")
  if (token) {
    listQuery.where({company_id: token.company_id})
  }
  return listQuery
}

function findSplitRulesBy(filter) {
  return db("textract_configuration_split_rules as tcsr").where(filter)
}

async function findBy(filter, token) {
  const configQuery = db("textract_configurations as tc").where(filter).first()

  if (token) configQuery.where({company_id: token.company_id})

  const config = await configQuery;
  if ( !config) return
  const configParams = {textract_configuration_id: config.id}
  config.queries = await db("textract_configuration_queries").where(configParams)
  // apply rules
  config.splitRules = await findSplitRulesBy(configParams)
  config.queryParams = config.queries.map(q => {
    return {
      Text: q.query, 
      Alias: q.ep_field_name,
      Pages: [
        '*'
      ]
    }
  })
  config.forms = await db("textract_configuration_forms").where(configParams)
  config.tables = await db("textract_configuration_tables").where(configParams)
  return config
}

function metadataConfig() {
  return findBy({name: "Invoice Metadata"})

}

async function save(config, token) {
  const { 
    use_forms, use_tables, use_queries, use_expense, utility_company_id,
    no_lighting_usage, storm_water_always_one_esu, provides_sewer_usage, gets_usage_from_queries,
    force_single_date_range, get_invoice_date_from_ai, name, gpt_bill_data_source, get_total_charges_from_ai,
    skip_nonzero_charge_validation, skip_usage_validation, skip_demand_validation,
    skip_demand_history_validation, skip_duplicate_usage_validation, skip_total_charge_validation,
    skip_invoice_date_validation, skip_inactive_uam_validation, skip_neighboring_bill_validation,
    skip_usage_threshold_validation, skip_demand_threshold_validation, skip_one_day_period_validation,
    skip_delivery_cadence_validation, ai_model, skip_ocr
  } = config;
  
  const configAttributes = {
    use_forms,
    use_tables,
    use_queries,
    use_expense,
    utility_company_id,
    no_lighting_usage,
    storm_water_always_one_esu,
    provides_sewer_usage,
    gets_usage_from_queries,
    force_single_date_range,
    get_invoice_date_from_ai,
    get_total_charges_from_ai,
    name,
    gpt_bill_data_source,
    skip_nonzero_charge_validation,
    skip_usage_validation,
    skip_demand_validation,
    skip_demand_history_validation,
    skip_duplicate_usage_validation,
    skip_total_charge_validation,
    skip_invoice_date_validation,
    skip_inactive_uam_validation,
    skip_neighboring_bill_validation,
    skip_usage_threshold_validation,
    skip_demand_threshold_validation,
    skip_one_day_period_validation,
    skip_delivery_cadence_validation,
    ai_model,
    skip_ocr,
    updated_at: new Date(),
  };

  await db("textract_configurations").where({id: config.id}).where({company_id: token.company_id}).update(configAttributes);

  const updatedQueries = config.queries.filter(q => q.changed);
  for (let query of updatedQueries) {
    await db("textract_configuration_queries").where({id: query.id}).update({
      query: query.query,
      ep_field_name: query.ep_field_name,
      applicable: query.applicable
    });
  }

  for (let rule of config.splitRules) {
    rule.textract_configuration_id = config.id
    if (rule.id > 100000) {
      delete rule.id;
      await db("textract_configuration_split_rules").insert(rule);
    } else {
      await db("textract_configuration_split_rules").where({id: rule.id}).update(rule);
    }
  }
}

async function buildConfiguration(baseConfig, token) {
  try {

    baseConfig.name = "New Configuration"
    if (token) {
      baseConfig.company_id = token.company_id
    }
    delete baseConfig.queries
    await db("textract_configurations").insert(baseConfig)
    return db("textract_configurations").where(baseConfig).orderBy("id", "DESC").first()
  } catch(e) {
    console.log(e)
  }
}
async function buildQuery(textract_configuration_id) {
  const newQuery = {
    textract_configuration_id,
    applicable: false,
    ep_field_name: null,
    query: ""
  }
  await db("textract_configuration_queries").insert(newQuery)
  return db("textract_configuration_queries").where(newQuery).orderBy("id", "DESC").first()
}

function deleteQuery(qid) {
  return db("textract_configuration_queries").where({id: qid}).delete()
}

function deleteSplitRule(srid) {
  return db("textract_configuration_split_rules").where({id: srid}).delete()
}

module.exports = {
  findBy,
  metadataConfig,
  list,
  save,
  buildQuery,
  buildConfiguration,
  deleteQuery,
  deleteSplitRule
}