const sha512 = require("js-sha512").sha512;
const jwt = require("jsonwebtoken")
const {jwtSecret} = require("../config/secrets")

module.exports = {
    hashPass,
    generateToken,
    getNewSalt,
    validateToken
}

function getNewSalt() {
      let chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
      let str = '';
      for (let i = 0; i < 20; i++) {
          str += chars.charAt(Math.floor(Math.random() * chars.length));
      }
  
      return str;
}

function hashPass(str) {
  for (let i = 0; i < 20; i++) {
    str = sha512(str)
  }
  return str
}

function generateToken(user) {
    const payload = {
      company_id: user.company_id,
      company_uuid: user.company_uuid,
      person_id: user.person_id,
      user_id: user.id,
      email: user.email,
      name: user.name,
      os: user.os,
      admin: /ep_(admin|super_admin)/.test( (user.roles || []).join(' ') )
  
    };
    const options = {
      expiresIn: "10000d"
    };
    return jwt.sign(payload, jwtSecret, options);
}


async function validateToken(token) {
  try {
    await jwt.verify(token, jwtSecret);
  } catch(e) {
    return false
  }

  return true
}