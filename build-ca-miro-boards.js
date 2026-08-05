require("dotenv").config()
const buildDataPage = require("./miro/reports/cost-avoidance/build-data-page")
const buildCostAvoidanceReport = require("./miro/jobs/build-cost-avoidance")
const fs = require("fs")
const db = require("./data/db-config")
const {sleep} = require("./helpers/appHelpers")

const ProgressBar = require('progress');

const bar = new ProgressBar(':bar :percent :etas', { total: 100, width: 40 });

async function main() {

    const property_ids = process.argv.slice(2)
    try {
      console.log('starting...')
      const options = {
        brandColor: "#E60201",
        logoUrl: "https://airmanservices.com/wp-content/uploads/2022/05/trane-logo.png",

      }

      const properties = await db("properties").whereIn("id", property_ids) //4135,3799
      for (let property of properties) {
        const project = await db("cost_avoidance_projects").where({property_id: property.id}).orderBy("created_at", "desc").first()
        await buildCostAvoidanceReport(project.id, options)
        console.log("done with project:", property.name, "-", project.name)
        bar.tick(Math.ceil(100 / properties.length));
        await sleep(60 * 1000 * 50)
      }

      console.log("Done")
    } catch(e) {
        console.log(e)
    }
    process.exit()
}


main()
