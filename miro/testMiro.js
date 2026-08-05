require("dotenv").config()

const axios = require('axios');

function sendRequest(method, endpoint, data) {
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

  return axios.request(options)
}

const copyBoard = async (board_id, params={}) => {
  const response = await sendRequest('PUT', `/boards?copy_from=${board_id}`, { name: params.name || 'Copied by API' });
  return response.data
}

const updateBoard = async (board_id, params={}) => {
  const response = await sendRequest('PATCH', `/boards/${board_id}`, params);
  return response.data
}


async function main() {
  const copiedBoardData = await copyBoard("uXjVKvs-OFM=")
 
  const updatedBoardData = await updateBoard(copiedBoardData.id, {name: "A NEW NAME"})
}

main()