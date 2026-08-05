const db = require("../../data/db-config")
const {getTimestamps} = require("../../helpers/timeHelpers")
const {findByWithNesting} = require("../textract-bills-model")
const { groupBy } = require("../../helpers/arrayHelpers")
const {updateMatchingTextractBills} = require("../textract-bills-model")
const { getCompanyProperties } = require("../../utility-account-meters/utility-account-meter-model")

const PLACEHOLDER_ADDRESS = {
  street1: "1295 Bandana Blvd N",
  city: "St Paul",
  state: "MN",
  zip_code: "55108",
  addressable_type: "UtilityCompany",
  country: "US",
  longitude: -92.23372036854776000,
  latitude: 44.97288401935850000	
}

const DEFAULT_UC_VALUES = {
  premise_num_required: false,
  tax_id_required: false,
  loa_required: false,
  status: "Onboarding",
  process_automatically: false,
  url: "",
  alt_url: "",
  self_entered: false,
  website_allows_delegate_access: false,
  website_uses_billing_platform: false,
  utility_specific_authorization_required: false
}

async function createUtilityCompany(params) {
  try {

    const saveParams = {
      ...getTimestamps(),
      name: params.newCompany.name
    }

    await db("utility_companies").insert({
      ...saveParams,
      ...DEFAULT_UC_VALUES

    })



    const newCompany = await db("utility_companies").where({name: params.newCompany.name}).first()
    
    await db("addresses").insert({
      ...getTimestamps,
      addressable_id: newCompany.id,
      ...PLACEHOLDER_ADDRESS
    })
    await updateMatchingTextractBills(params.textract_bill_id, {utility_company_id: newCompany.id})

    return findByWithNesting({id: params.textract_bill_id})
  } catch(e) { console.log(e)}


}

async function createUtilityAccount(params, token={}) {
  try {
    console.log("create account params: ", params)
    const {acct_num, utility_company_id} = params.newAccount;
    const saveParams = {
      ...getTimestamps(),
      acct_num,
      utility_company_id,
      delivery_method: "",
      status: "Active",
      self_entered: token.admin ? false : true
      
    }
    
    await db("utility_accounts").insert(saveParams)
    
    const newAccount = await db("utility_accounts").where({acct_num, utility_company_id}).orderBy("id", "desc").first()
    
    await updateMatchingTextractBills(params.textract_bill_id, {utility_account_id: newAccount.id})
    
    return findByWithNesting({id: params.textract_bill_id})
  } catch (e) {
    console.log(e)
  }
}

async function createUtilityMeter(params, token={}) {
  const {
    meter_num, utility_account_id, property_id, energy_type_id, 
    energy_type_measurement_unit_id, energy_type_demand_measurement_unit_id
  } = params.newMeter;

  await db("utility_meters").insert({
    ...getTimestamps(),
    meter_num,
    status: "Active",
    property_id: property_id || 6404,
    energy_type_id: energy_type_id || 1,
    demand_measurement_unit_id: energy_type_demand_measurement_unit_id,
    self_entered: token.admin ? false : true
  })
  
  const newMeter = await db("utility_meters").where({meter_num}).orderBy("id", "desc").first()
  
  await db("utility_account_meters").insert({
    status: "Active",
    active: true,
    utility_meter_id: newMeter.id,
    utility_account_id,
    association_type: "STANDARD",
    ...getTimestamps(),
    expected_measurement_unit_id: energy_type_measurement_unit_id || 1,
    meter_num,
    self_entered: token.admin ? false : true
  })

  const metricsSetting = await db("property_metrics_settings").where({energy_type_id: energy_type_id || 1, property_id}).first()

  if (!metricsSetting) {
    await db("property_metrics_settings").insert({
      property_id,
      energy_type_id: energy_type_id || 1,
      measurement_unit_id: energy_type_measurement_unit_id,
      supply_dist_usage_type: "Distribution",
      ...getTimestamps()
    })
  }

  await updateMatchingTextractBills(params.textract_bill_id, {utility_meter_id: newMeter.id})

  return findByWithNesting({id: params.textract_bill_id})
}

async function onboardingFormData(token) {
  let properties
  if (token.admin) {
    properties = await getCompanyProperties(11)
  } else {
    properties = await getCompanyProperties(token.company_id)
  }

  const energyTypes = await db("energy_types").whereNot({name: "NOT_SURE"})
  const etmus = await db("energy_type_measurement_units")
  const dmus = await db("energy_type_demand_measurement_units")  
  const etmuMap = groupBy(etmus, etmu => etmu.energy_type_id)
  const dmuMap = groupBy(dmus, dmu => dmu.energy_type_id)

  return {properties, energyTypes, etmuMap, dmuMap}

}

module.exports = {
  createUtilityCompany,
  createUtilityAccount,
  createUtilityMeter,
  onboardingFormData
}