const db = require("../data/db-config")
const {getTimestamps} = require("../helpers/timeHelpers")
const jwt = require("jsonwebtoken")
const {jwtSecret} = require("../config/secrets")
const { v4: uuidv4 } = require('uuid');

async function generateSharingToken(form, token) {
  const payload = form;
  const options = {
    expiresIn: "10000d"
  };
  const newSharingToken = jwt.sign(payload, jwtSecret, options);
  const code = uuidv4().replace(/-/g, '').substring(0, 7);

  await db("share_token_codes").insert({
    jwt: newSharingToken,
    ...getTimestamps(),
    user_id: token.user_id,
    code
  })

  return newSharingToken;
}

module.exports = {
  generateSharingToken
}