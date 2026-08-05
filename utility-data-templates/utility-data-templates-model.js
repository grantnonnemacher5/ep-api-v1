const db = require("../data/db-config")
const getSignedURL = require("../file_upload/s3-download")

const tableName = "utility_data_templates"

async function findWhere(filter) {
  const templates = await db(tableName).where(filter)
  for (let template of templates) {
    template.link = await getSignedURL(template.s3_key)
  }
  return templates
}


module.exports = {
  findWhere
}