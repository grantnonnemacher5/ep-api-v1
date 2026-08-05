const db = require("../../data/db-config")
const { getTimestamps } = require("../../helpers/timeHelpers")

async function create(charge, customChargeFields={}) {
  await db("gpt_charges").insert(charge)
  const newChargeId = await db.raw('SELECT LAST_INSERT_ID() as id').then(result => result[0][0].id);

  await Promise.all(Object.keys(customChargeFields).map(key => 
    db("gpt_charge_custom_fields").insert({
      gpt_charge_id: newChargeId,
      field_name: key,
      field_value: customChargeFields[key],
      ...getTimestamps()
    })
  ));

  return newChargeId
}

module.exports = {
  create
}