require("dotenv").config()

const axios = require('axios');

async function sendRequest(method, endpoint, data) {
  const baseUrl = 'https://api.miro.com/v2'; // Base URL for the API
  const options = {
    method: method,
    url: `${baseUrl}${endpoint}`,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${process.env.MIRO_ACCESS_TOKEN}`
    },
    data: data
  };
  try {
    const response = await axios.request(options)
    return response
  } catch(e) {

    console.log(e)
    console.log(e.response)
    console.log(e.response.data)
    console.log(e.response.data.context)
    try {
      console.log("retrying request...")
      await new Promise(resolve => setTimeout(resolve, 10000))
      const response = await axios.request(options)
      return response
    }
    catch(e) {
      console.log("retrying request again...")
      await new Promise(resolve => setTimeout(resolve, 10000))
      const response = await axios.request(options)
      return response
    }
  }
}

async function sendFormDataRequest(method, endpoint, formData) {
  const baseUrl = 'https://api.miro.com/v2'; // Base URL for the API
  const options = {
    method: method,
    url: `${baseUrl}${endpoint}`,
    headers: {
      accept: 'application/json',
      ...formData.getHeaders(),
      authorization: `Bearer ${process.env.MIRO_ACCESS_TOKEN}`
    },
    data: formData
  };

  try {
    const response = await axios.request(options)
    return response
  } catch(e) {

    console.log(e)
    console.log(e.response)
    console.log(e.response.data)
    console.log(e.response.data.context)
  }
}

module.exports = {
  sendRequest,
  sendFormDataRequest
}