const fs = require('fs');
const readline = require('readline');
const {google} = require('googleapis');
const { oauth2 } = require('googleapis/build/src/apis/oauth2');

const TOKEN_PATH = 'sheets-token.json';

fs.readFile('credentials.json', (err, content) => {
  if (err) return console.log('Error loading client secret file:', err);
  refreshToken(JSON.parse(content), confirmTokenRefresh);
});

function refreshToken(credentials, callback) {
  const {client_secret, client_id, redirect_uris} = credentials.installed;
  const oAuth2Client = new google.auth.OAuth2(
      client_id, client_secret, redirect_uris[0]);

  // Check if we have previously stored a token.
  fs.readFile(TOKEN_PATH, (err, token) => {
    oAuth2Client.setCredentials(JSON.parse(token));
    oAuth2Client.refreshAccessToken((err, token) => {
        if (err) {
            console.log(err)
        } else {
            fs.writeFile(TOKEN_PATH, JSON.stringify(token), (err) => {
                if (err) return console.error(err);
                console.log('Token stored to', TOKEN_PATH);
            });
        }

    });
    callback(oAuth2Client);
  });
}


function confirmTokenRefresh(auth, ...rest) {
    console.log("done")
}
