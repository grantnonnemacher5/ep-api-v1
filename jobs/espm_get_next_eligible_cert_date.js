var axios = require("axios").default;
const xml2js = require('xml2js');
const db = require("../data/db-config")

function createBasicAuthHeader(username, password) {
  // Step 1: Concatenate username and password with a colon
  const credentials = username + ':' + password;
  
  // Step 2: Base64 encode the credentials
  const base64Credentials = Buffer.from(credentials).toString('base64');
  
  // Step 3: Prepend with 'Basic ' to form the full header value
  const authHeader = 'Basic ' + base64Credentials;
  
  return authHeader;
}

// Example usage
const username = process.env.ENERGYSTAR_USERNAME 
const password = process.env.ENERGYSTAR_PASSWORD
const Authorization = createBasicAuthHeader(username, password);

const ESPM_BASE_URL = "https://portfoliomanager.energystar.gov/ws"
var propertyListOptions = {
  method: 'GET',
  url: `${ESPM_BASE_URL}/account/62213/property/list`,
  headers: {
    Authorization
  }
};

var getMetricsOptions = (pid) => ({
  method: 'GET',
  url:  `${ESPM_BASE_URL}/property/${pid}/metrics`,
  params: {year: '2023', month: '12', measurementSystem: 'EPA'},
  headers: {
    'PM-Metrics': 'energyCurrentDate,energyStarCertificationNextEligibleDate,score',
    Authorization
  }
});

const parseXML = xml => new Promise((resolve, reject) => {
  xml2js.parseString(xml, (err, result) => {
    if (err) {
      console.error('Error parsing XML:', err);
      reject(err)
    } else {
      resolve(result)
    }
  });
})


async function main() {
  const propertiesToUpdate= []
  const propertyListXMLResponse = await axios.request(propertyListOptions)
  const propertyListJS = await parseXML(propertyListXMLResponse.data)
  const propertyList = propertyListJS.response.links.flatMap(link => link.link).map(prop => prop["$"])
  console.log(propertyList[0])

  for (let property of propertyList) {
    try {
      const metricsResponseXML = await axios.request(getMetricsOptions(property.id))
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
      console.log(`Failed with status:`, e.response.status)
      console.log("error getting property", property)

    }
  }
  console.log(propertiesToUpdate)

  console.log("espm_id,energyCurrentDate,Score,energyStarCertificationNextEligibleDate")
  for (let prop of propertiesToUpdate) {
    const foundProperty = await db("properties").where({energystar_property_id: prop.espm_id}).first()
    if (foundProperty && prop.energyStarCertificationNextEligibleDate) {
      await db("properties").where({energystar_property_id: prop.espm_id}).update({es_certification_next_eligible_date: new Date(prop.energyStarCertificationNextEligibleDate)})
    }
    console.log([prop.espm_id, prop.energyCurrentDate, prop.score, prop.energyStarCertificationNextEligibleDate].join(","))
  }
  process.exit()
}

main()