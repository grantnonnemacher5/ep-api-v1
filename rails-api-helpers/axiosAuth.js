require("dotenv").config()

const axios = require("axios");

const baseUrl = process.env.RAILS_URL;

const axiosAuth = () => {
    const token = process.env.RAILS_JWT;
    return axios.create({
        baseURL: baseUrl || "",
        timeout: 300000,
        headers: {
            'Accept': 'application/json',
            Authorization: token,
        }
    })
}

module.exports = axiosAuth;