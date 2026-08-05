require("dotenv").config()
const buildDataPage = require("./miro/reports/cost-avoidance/build-data-page")
const buildCostAvoidanceReport = require("./miro/jobs/build-cost-avoidance")
const fs = require("fs")
const db = require("./data/db-config")

async function main() {
    try {
      console.log('starting...')
      const options = {
        brandColor: "#008286",
        logoUrl: "https://harvard.ca/res/img/logos/harvard-developments-logo.svg",

      }

      const properties = await db("properties").whereIn("id", [1365, 1366, 1368, 1369, 2184, 2185, 2186, 2196, 4135, 3799, 3719])
      console.log(properties)
      for (let property of properties.slice(1)) {
        const project = await db("cost_avoidance_projects").where({property_id: property.id}).orderBy("created_at", "desc").first()
        await buildCostAvoidanceReport(project.id, options)
        console.log("done with project:", property.name, "-", project.name)
      }

      console.log("Done")
    } catch(e) {
        console.log(e)
    }
    process.exit()
}


main()
