const jwt = require('jsonwebtoken');
const secrets = require('../config/secrets');
const db = require("../data/db-config")
const TokenRevocation = require("../token-revocations/token-revocations-model")
const {getCurrentFormattedDate} = require("../helpers/dateHelpers")
module.exports = async (req, res, next) => {
  const token = (req.headers.authorization || "").replace("Bearer", "").trim();
  const widgetToken = req.headers.widgettoken;
  const secret = secrets.jwtSecret;

if ((widgetToken && widgetToken != 'null')) {
    try {
        const decodedToken = await jwt.verify(widgetToken, secret);
        req.decodedWidgetJwt = decodedToken;
        console.log("I see your widget token:", decodedToken);
        next();
    } catch (err) {
        res.status(401).json('Unauthorized');
    }
} else if (token && token != 'null') {
    jwt.verify(token, secret, async (err, decodedToken) => {
      if(err) {
        if (req.decodedWidgetJwt) {
          next();
          return
        }
        res.status(401).json('Unauthorized')
        return
      } 

      const {company_id, user_id} = decodedToken
      const newestRevocation = await TokenRevocation.findBy({company_id})
      const newestRevocationTime = newestRevocation ? new Date(newestRevocation.created_at).getTime() / 1000 : 1;
      const user = await db("users").where({id: user_id}).first()
      if(!user || decodedToken.iat < newestRevocationTime) {
        res.status(401).json('Unauthorized, token has been revoked')
      } else {
        req.decodedJwt = decodedToken;
        console.log(`${getCurrentFormattedDate()} | ${decodedToken.email}| ${req.method} ${req.originalUrl}`)
        next();
      }
    });
  } else {
    if (req.decodedWidgetJwt) {
      next();
      return
    }
    res.status(401).json({ message: "Please provide a token with your request. " });
  }
};