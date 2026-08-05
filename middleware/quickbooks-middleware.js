require("dotenv").config()
const OAuthClient = require('intuit-oauth')
const fs = require("fs")


const refreshOauthToken = function(req, res, next) {
    if (oauthClient.isAccessTokenValid()) {
        console.log('The access_token is valid');
        next()
    }
    if (!oauthClient.isAccessTokenValid()) {
        oauthClient
        .refresh()
        .then(function (authResponse) {
            console.log('Tokens refreshed : ' + JSON.stringify(authResponse.getJson()));
            next()
        })
        .catch(function (e) {
            console.error(e.intuit_tid);
            res.status(403).json({message: "Could not refresh Token", success: false})
        });
    }
}

module.exports = {
    refreshOauthToken
}