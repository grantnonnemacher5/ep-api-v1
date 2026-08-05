require("dotenv").config()
const {fetchESPMMetrics} = require("./get_espm_metrics")
const epUpdater = require("./ep_updater")
async function main() {
  const metricsResponse = await fetchESPMMetrics()
  await epUpdater.updatePropertyDataFromESPM(metricsResponse)
  process.exit()

}
main()