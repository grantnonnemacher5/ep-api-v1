const OAuthClient = require("intuit-oauth")
require('dotenv').config()
const router = require("express").Router()
const fs = require("fs")
const {initializeOauthClient, setEnvUrl} = require("../../helpers/quickbooksHelpers")
var oauthClient = null


var fileString = fs.readFileSync('./qb_token.json')
var qbToken = JSON.parse(fileString)

oauthClient = new OAuthClient({
    clientId: process.env.QB_CLIENT_ID,
    clientSecret: process.env.QB_CLIENT_SECRET,
    environment: process.env.QB_ENV,
    redirectUri: process.env.QB_REDIRECT_URI,
    token: qbToken
});

var oauthClient =  initializeOauthClient()

var companyId = oauthClient.getToken().realmId;

router.get('/customerReadAll', function(req,res){
    var oauthClient =  initializeOauthClient()
    var url = oauthClient.environment == 'sandbox' ? OAuthClient.environment.sandbox : OAuthClient.environment.production ;
    let query = `select * from Customer`
    oauthClient
    .makeApiCall({url: `${url}/v3/company/${companyId}/query?query=${query}`})
    .then(function(authResponse){
        console.log(authResponse.json) 
        //take this response and render it in the interface
    })

    .catch(function(e){
        console.error(e)
    })
})

module.exports = router