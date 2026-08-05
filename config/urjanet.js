require("dotenv").config()

const creds = { 
    auth: {
      username: process.env.URJANET_AUTH_USERNAME,
      password: process.env.URJANET_AUTH_PASSWORD
    } 
}

module.exports = {
    creds
}