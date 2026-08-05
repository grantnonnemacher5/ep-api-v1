require('dotenv').config()
const db = require("./data/db-config")
const TextractMappings = require("./textract/mappings/mappings-model")


async function main() {
  try {
    const companies = await TextractMappings.listUtilities()
    console.log(companies)
  } catch(e) { console.log(e) }
}

main()