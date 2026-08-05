const db = require("../../data/db-config")

// Expects objects to have an espm_id matching the ENERGY STAR Portfolio Manager id, this is used to update other fields
// This is an example using the EnergyPrint database.
const FIELD_MAPPINGS = {
  // ES_FIELD_NAME: your_field_name
  energyStarCertificationNextEligibleDate: {
    field_name: "es_certification_next_eligible_date",
    formatter: function(v) { return new Date(v)}
  }
}

const buildUpdateObject = property => Object.entries(property).reduce((acc, [key, value]) => {
  const mapping = FIELD_MAPPINGS[key]
  if (mapping) acc[mapping.field_name] = mapping.formatter(value)
  return acc 
},{})

const ESPM_ID_LOCAL_NAME = "energystar_property_id"

async function updatePropertyDataFromESPM(propertiesToUpdate) { 
  for (let prop of propertiesToUpdate) {
    const foundProperty = await db("properties").where({energystar_property_id: prop.espm_id}).first()
    if (foundProperty) {
      const updateObject = buildUpdateObject(prop)

      if (Object.keys(updateObject).length) { 
        await db("properties").where({[ESPM_ID_LOCAL_NAME]: prop.espm_id}).update(updateObject)
      }
    }
  }
}

module.exports = {
  updatePropertyDataFromESPM
}