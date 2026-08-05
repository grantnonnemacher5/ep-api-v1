var axios = require("axios").default;
const {createBasicAuthHeader, parseXML, getESPMApiUrl } = require("./es-api-helpers")

const username = process.env.ENERGYSTAR_USERNAME 
const password = process.env.ENERGYSTAR_PASSWORD
const Authorization = createBasicAuthHeader(username, password);

var accountOptions = {
  method: 'GET',
  url: getESPMApiUrl("/account"),
  headers: {
    Authorization
  }
}

const getPropertyListOptions = accId => ({
  ...accountOptions,
  url: getESPMApiUrl(`account/${accId}/property/list`)
});

var getMetricsOptions = (pid, metrics) => ({
  ...accountOptions,
  url:  getESPMApiUrl(`/property/${pid}/metrics`),
  params: {year: '2023', month: '12', measurementSystem: 'EPA'},
  headers: {
    'PM-Metrics': metrics.join(","),
    Authorization
  }
});

async function fetchESPMMetrics(ESPMMetrics=["energyCurrentDate","energyStarCertificationNextEligibleDate","score"]) {
  const propertiesToUpdate= []
  // get account id using creds (used in later requests)
  const acctResponse = await axios.request(accountOptions)
  const acctJS = await parseXML(acctResponse.data)
  const acctId = acctJS.account.id[0] || acctJS.account.id

  // get list of available properties
  const propertyListXMLResponse = await axios.request(getPropertyListOptions(acctId))
  const propertyListJS = await parseXML(propertyListXMLResponse.data)
  const propertyList = propertyListJS.response.links.flatMap(link => link.link).map(prop => prop["$"])

  // fetch metrics for each property, build into array
  for (let property of propertyList) {
    try {
      const metricsResponseXML = await axios.request(getMetricsOptions(property.id, ESPMMetrics))
      const metricsReponseJSON = await parseXML(metricsResponseXML.data)
      const newMetrics = metricsReponseJSON?.propertyMetrics?.metric.reduce(
        (acc, metric) => ({...acc, [metric.$.name]: metric.value.$ ? metric.value.$ : metric.value[0]}) , {}
      )
      for (let key of Object.keys(newMetrics)) {
        if (JSON.stringify(newMetrics[key]).includes("xsi:nil")) {
          delete newMetrics[key]
        }
      }
      newMetrics.espm_id = property.id
      propertiesToUpdate.push(newMetrics)
    } catch(e) {
      console.log("error getting property:", property)
      console.log(`Request failed with status:`, e.response.status)
      console.log(`ERROR:`, e.response.data)
    }
  }
  console.log(propertiesToUpdate)

  return propertiesToUpdate
}

module.exports = {
  fetchESPMMetrics,
}