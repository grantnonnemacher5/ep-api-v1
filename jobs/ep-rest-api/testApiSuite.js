var axios = require("axios").default;

const baseUrl = 'https://live.energyprint.com/v1/'
// const baseUrl = 'https://sandbox.energyprint.com/v1/'

var headers = {
  /* prod */ Authorization: 'eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6ImVyaWsuc3RldmVuc29uMkBlbmVyZ3lwcmludC5jb20iLCJpYXQiOjE3MTg5MTc4MjEsInVzZXJfaWQiOjY2OTYsInBlcnNvbl9pZCI6NjU1MCwiY29tcGFueV9pZCI6MjcyMywiZXhwIjoyMzE4OTE3ODIxLCJvcyI6ZmFsc2UsImFkbWluIjpmYWxzZX0.m6WcDJxlrGWZO0xVrH4vygd0RhVA4dnIaD5pQZA-Oa4'
  // /* sandbox */ Authorization: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJjb21wYW55X2lkIjoyNzIwLCJwZXJzb25faWQiOjY1NDYsInVzZXJfaWQiOjY2OTEsImVtYWlsIjoic2FuZGJveGRlbW9AYXBpLmVuZXJneXByaW50LmNvbSIsIm5hbWUiOiJTYW5kYm94IEFQSSBVc2VyIEpyIiwib3MiOmZhbHNlLCJhZG1pbiI6ZmFsc2UsImlhdCI6MTcxNjkxMDgwNywiZXhwIjoyNTgwOTEwODA3fQ.8XUnsxAvqGRA7RgijS1LGuvh3Z9geuXtODOudmvG-BA'
}

function get(endpoint) {
  return axios.get(`${baseUrl}/${endpoint}`, {headers})
}

function post(endpoint, body={}) {
  return axios.post(`${baseUrl}/${endpoint}`, body, {headers})
}

function put(endpoint, body={}) {
  return axios.post(`${baseUrl}/${endpoint}`, body, {headers})
}

const apiClientMap = {
  get,
  post,
  put
}

const propertyEndpoints = [
  {name: "List Properties", method: "get", endpoint: "/properties"},
  {name: "List Property", method: "get", endpoint: "/properties/:id"},
  {name: "Get Property Degree Days", method: "get", endpoint: "/properties/:id/degreedays"},
  {name: "Get Property Monthlies (Property Aggegated)", method: "get", endpoint: "/properties/:id/monthly"},
  {name: "Get Property Monthly (Energy Type)", method: "get", endpoint: "/properties/:id/monthly/energytype"},
  {name: "Get Property Monthly (Meters)", method: "get", endpoint: "/properties/:id/monthly/meters"},
  {name: "Get Property Bills", method: "get", endpoint: "/properties/:id/bills"},
  {name: "Get Property Snapshots", method: "get", endpoint: "/properties/:id/snapshots"},
  // {name: "Edit Property Metadata", method: "put", endpoint: "/properties/:id"},
  

]
const meterEndpoints = [
  {name: "List Meters", method: "get", endpoint: "/meters"},
  {name: "Get Meter", method: "get", endpoint: "/meters/:id"},
  {name: "Get Meter Bills", method: "get", endpoint: "/meters/:id/bills"},
  {name: "Get Meter Monthlies", method: "get", endpoint: "/meters/:id/monthly"},
  // {name: "Edit Meter Metadata", method: "put", endpoint: "/meters/:id"},
  

]
const accountEndpoints = [
  {name: "List Accounts", method: "get", endpoint: "/utility_accounts"},
  {name: "Get Account", method: "get", endpoint: "/utility_accounts/:id"},
  {name: "Get Account Bills", method: "get", endpoint: "/utility_accounts/:id/bills"},
  // {name: "Edit Account Metadata", method: "put", endpoint: "/utility_accounts/:id"},
]


async function getResources() {
  const propertiesResponse = await apiClientMap.get("/properties")
  const {properties} = propertiesResponse.data
  const metersResponse = await apiClientMap.get("/meters")
  const {utility_meters} = metersResponse.data
  const accountsResponse = await apiClientMap.get("/utility_accounts")
  const {utility_accounts} = accountsResponse.data
  return {properties, utility_meters, utility_accounts}
}

function reportErrorsIfPresent(response, name, endpoint) {
  if (![200,201].includes(response.status)) {
    console.log("Error running", name, " ", endpoint)
  } 
}

async function testRequest(endpointConfig, dbObject) {
  let {method, endpoint, name} = endpointConfig
      endpoint = endpoint.replace(/:id/, dbObject.id)
      const response = await apiClientMap[method](endpoint)
      reportErrorsIfPresent(response,name,endpoint)
}

async function main() {
  const {properties, utility_meters, utility_accounts} = await getResources()
  console.log("Testing property endpoints...")
  for (let property of properties) {
    for (let endpointConfig of propertyEndpoints) {
      await testRequest(endpointConfig, property)
    }
  }
  console.log("Testing meter endpoints...")
  for (let meter of utility_meters) {
    for (let endpointConfig of meterEndpoints) {
      await testRequest(endpointConfig, meter)
    }
  }
  console.log("Testing account endpoints...")
  for (let account of utility_accounts) {
    for (let endpointConfig of accountEndpoints) {
      await testRequest(endpointConfig, account)
    }
  }
  process.exit()
 }

main()