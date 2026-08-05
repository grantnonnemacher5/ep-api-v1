const axios = require("axios")

const authHeader = `Bearer ${process.env.UTILITYAPI_KEY}`

const headers = {
    "Authorization": authHeader,
    "Content-Type": "application/json"
}

function axiosAuth() {
    return axios.create({
        baseURL: "https://utilityapi.com/api/v2",
        headers
    })
}

module.exports = {
    axiosAuth,
    headers
}