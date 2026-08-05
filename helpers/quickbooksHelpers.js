const OAuthClient = require('intuit-oauth')
const fs = require("fs")
require("dotenv").config()


const initializeOauthClient = function() {
    var fileString = fs.readFileSync('./qb_token.json')
    var qbToken = JSON.parse(fileString)
    var oauthClient = null
    if (!oauthClient) {
        console.log('New Client Initialized')
        oauthClient = new OAuthClient({
            clientId: process.env.QB_CLIENT_ID,
            clientSecret: process.env.QB_CLIENT_SECRET,
            environment: process.env.QB_ENV,
            redirectUri: process.env.QB_REDIRECT_URI,
            token: qbToken
        });
        console.log(oauthClient)
        oauthClient.refresh().then(console.log).catch(console.error)
        return oauthClient
    } else {
        console.log('I have a client already')
        console.log(oauthClient)
        return oauthClient
    }
}

const setEnvUrl = function() {
    return oauthClient.environment == 'sandbox' ? OAuthClient.environment.sandbox : OAuthClient.environment.production ;
}


module.exports = {
    initializeOauthClient,
    setEnvUrl
}