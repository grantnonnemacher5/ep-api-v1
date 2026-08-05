const db = require("../../data/db-config")
const { getTimestamps } = require("../../helpers/timeHelpers")

async function create(usage, customUsageFields={}) {
  await db("gpt_usages").insert(usage);
  const newUsageId = await db.raw('SELECT LAST_INSERT_ID() as id').then(result => result[0][0].id);

  await Promise.all(Object.keys(customUsageFields).map(key => 
    db("gpt_usage_custom_fields").insert({
      gpt_usage_id: newUsageId,
      field_name: key,
      field_value: customUsageFields[key],
      ...getTimestamps()
    })
  ));

  return newUsageId;
}

module.exports = {
  create
}