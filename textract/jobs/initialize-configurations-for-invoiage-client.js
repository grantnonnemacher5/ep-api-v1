const db = require("../../data/db-config")
const {cloneConfig} = require("../textract-config-helpers")

async function main(company_id) {
  if (!company_id) {
    console.log("You must provide a company id as a cli arg")
    return
  }

  // get EP configurations
  const defaultConfiguraitons = await db("textract_configurations").where({company_id: 11}).whereNot("name", "=", "Invoice Metadata")

  for (let configuration of defaultConfiguraitons) {
    await cloneConfig(configuration, {company_id})
  }

  process.exit();
}



main(process.argv[2]);