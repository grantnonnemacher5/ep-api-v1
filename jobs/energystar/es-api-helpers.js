const xml2js = require('xml2js');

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

const ESPM_BASE_URL = "https://portfoliomanager.energystar.gov/ws"
const getESPMApiUrl = str => `${ESPM_BASE_URL}/${str}`

function createBasicAuthHeader(username, password) {
  const credentials = username + ':' + password;
  const base64Credentials = Buffer.from(credentials).toString('base64');
  const authHeader = 'Basic ' + base64Credentials;
  
  return authHeader;
}

module.exports = {
  parseXML,
  getESPMApiUrl,
  createBasicAuthHeader
}