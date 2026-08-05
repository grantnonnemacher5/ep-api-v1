const db = require("../data/db-config")
const Company = require("../companies/companies-model")
const {getCompanyProperties, getVisibleCompanyPropertyIds} = require("../properties/properties-model")
const {getTimestamps} =  require("../helpers/timeHelpers")

async function update(id, paramsToUpdate) {
  console.log("id", id)
  console.log("paramsToUpdate", paramsToUpdate)
  const row = await db("billing_property_groups").where({id}).first()
  await db("billing_property_groups").where({id}).update(paramsToUpdate)
  return row.company_id
}

async function destroy(id) {
  const groupToDelete = await db("billing_property_groups").where({id}).first()
  const {company_id} = groupToDelete
  const defaultGroup = await db("billing_property_groups").where({company_id, default: true}).first()
  await db("billing_property_groups").where({id}).delete()
  await db("properties_billing_property_groups").where({billing_property_group_id: id}).update({billing_property_group_id: defaultGroup.id})
  return company_id
}

function create(company_id, name="New Portfolio") {
  return db("billing_property_groups").insert({
    name,
    company_id,
    default: false,
    ...getTimestamps()
  })
}


// Company.getActiveDirectCompanies()
async function getByCompany(id) {
  try {


  const company = await db("companies").where({id}).first()

  const groupRows = await db("billing_property_groups as bpg")
  .leftJoin("properties_billing_property_groups as pbpg", "bpg.id", "pbpg.billing_property_group_id")
  .leftJoin("properties as p", "p.id", "pbpg.property_id")
  .where({"bpg.company_id": id})
  .select("bpg.id as bpg_id", "bpg.name as bpg_name", "p.*")
  console.log(groupRows)
  const nestedData = groupRows.reduce((acc, row) => {
    const groupIndex = acc.findIndex(group => group.bpg_id === row.bpg_id); 
    
    groupIndex === -1
      ? acc.push({
          ...row,  
          properties: row.name ? [{...row}] : []
        })
      : acc[groupIndex].properties.push({...row})
    
    return acc;
  }, []);

  company.portfolios = []
  for ( let i in nestedData ) {
    company.portfolios.push(nestedData[i])
  }
  for (let i in company.portfolios) {
    company.portfolios[i].properties == company.portfolios[i].properties.sort((a,b) => 
    a.name < b.name
      ? -1
      : a.name > b.name
        ? 1
        : 0)
  }
  return company
  } catch(e) { console.log(e) }

}

async function moveProperty(moveParams) {
  const {property_id, portfolio_id} = moveParams
  if (!property_id || !portfolio_id) return // this shouldn't happen but just in case
  await db("properties_billing_property_groups").where({property_id}).delete() // remove from current group
  await db("properties_billing_property_groups").insert({
    ...getTimestamps(),
    property_id,
    billing_property_group_id: portfolio_id
  })
  return {message: `Attached property ${property_id} to billing portfolio ${portfolio_id}`}
}

async function resetGroups(company_id) {
  const property_ids = [ ...new Set(
      (await getVisibleCompanyPropertyIds(company_id)).map(e => e.property_id)
    ) ]
  console.log("property_ids", property_ids)
  const bpgs = await db("billing_property_groups").where({company_id})
  await db("properties_billing_property_groups").whereIn("billing_property_group_id", bpgs.map(bpg => bpg.id)).delete() // remove from current group
  let defaultBillingGroup = await db("billing_property_groups").where({default: true, company_id}).first()
  if (!defaultBillingGroup) {
    await db("billing_property_groups").insert({
      default: true,
      company_id,
      name: "Default",
      ...getTimestamps()
    })
    defaultBillingGroup = await db("billing_property_groups").where({default: true, company_id}).first()
  }
  await db("billing_property_groups").where({default: true, company_id}).update({name: "Default"})
  const portfolio_id = defaultBillingGroup.id

  for (let i in property_ids) {
    const property_id = property_ids[i]
    await db("properties_billing_property_groups").insert({
      ...getTimestamps(),
      property_id,
      billing_property_group_id: portfolio_id
    })
  }
  // await db("billing_property_groups").where({default: false, company_id}).delete()
  return getByCompany(company_id)
}

async function splitPerProperty(company_id) {
  try {

 
  await resetGroups(company_id)
  const property_ids = [ ...new Set(
    (await getVisibleCompanyPropertyIds(company_id)).map(e => e.property_id)
    ) ]
  await db("properties_billing_property_groups").whereIn("property_id", property_ids).delete()
  const properties = await db("properties").whereIn("id", property_ids)
  defaultBillingGroup = await db("billing_property_groups").where({default: true, company_id}).first()
  for (let i = 0; i < properties.length; i++) {
    const property = properties[i]
    if (i == 0) {
      await db("billing_property_groups").where({default: true, company_id}).update({name: property.name})
      await db("properties_billing_property_groups").insert({
        property_id: property.id,
        billing_property_group_id: defaultBillingGroup.id,
        ...getTimestamps()
      })
    } else {
      const newGroupParams = {
        company_id,
        name: property.name,
        invoicing_contact_email: "",
        ...getTimestamps()
      }
      await db("billing_property_groups").insert(newGroupParams)
      const newGroup = await db("billing_property_groups").where({
        company_id,
        name: property.name}
      ).first()
      console.log(newGroup)
      await db("properties_billing_property_groups").insert({
        property_id: property.id,
        billing_property_group_id: newGroup.id,
        ...getTimestamps()
      })
    }
  }
  return getByCompany(company_id)
  } catch(e) { console.log(e) }
}


module.exports = {
  moveProperty,
  resetGroups,
  splitPerProperty,
  getByCompany,
  update,
  destroy,
  create
}