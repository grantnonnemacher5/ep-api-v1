const fs = require('fs').promises;
const readline = require('readline');
const { google } = require('googleapis');

// Define OAuth2 scopes for Google Sheets and Drive APIs
const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive'
];

// Paths for credentials and token
const CREDENTIALS_PATH = 'credentials.json';
const TOKEN_PATH = 'sheets-token.json';

async function authorize() {
  try {
    // Load client credentials
    const credentials = JSON.parse(await fs.readFile(CREDENTIALS_PATH));
    const { client_secret, client_id, redirect_uris } = credentials.installed;
    const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

    // Check for existing token
    try {
      const token = await fs.readFile(TOKEN_PATH);
      oAuth2Client.setCredentials(JSON.parse(token));
      // Refresh token if expired
      if (oAuth2Client.isTokenExpiring()) {
        const refreshedToken = await oAuth2Client.refreshAccessToken();
        await fs.writeFile(TOKEN_PATH, JSON.stringify(refreshedToken.credentials));
        oAuth2Client.setCredentials(refreshedToken.credentials);
        console.log('Token refreshed and stored');
      }
      return oAuth2Client;
    } catch (error) {
      // If no token exists, get a new one interactively
      return await getNewToken(oAuth2Client);
    }
  } catch (error) {
    console.error(`Error authorizing: ${error.message}`);
    throw error;
  }
}

async function getNewToken(oAuth2Client) {
  const authUrl = oAuth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
  });
  console.log('Authorize this app by visiting this URL:', authUrl);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve, reject) => {
    rl.question('Enter the code from that page here: ', async (code) => {
      rl.close();
      try {
        const { tokens } = await oAuth2Client.getToken(code);
        oAuth2Client.setCredentials(tokens);
        // Store the token to disk
        await fs.writeFile(TOKEN_PATH, JSON.stringify(tokens));
        console.log(`Token stored to ${TOKEN_PATH}`);
        resolve(oAuth2Client);
      } catch (error) {
        console.error(`Error retrieving access token: ${error.message}`);
        reject(error);
      }
    });
  });
}

async function getApiClients() {
  try {
    const auth = await authorize();
    return {
      sheetsApi: google.sheets({ version: 'v4', auth }),
      driveApi: google.drive({ version: 'v3', auth })
    };
  } catch (error) {
    console.error(`Error getting API clients: ${error.message}`);
    throw error;
  }
}

async function getSheetsApiAsync() {
  return new Promise(async resolve => {

    const auth = await authorize();

    const sheetsApi = google.sheets({version: 'v4', auth});
    resolve(sheetsApi)
    
  })
}




module.exports = {
  authorize,
  getApiClients,
  getSheetsApiAsync
};