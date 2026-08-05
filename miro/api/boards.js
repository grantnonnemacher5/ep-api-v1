const axios = require('axios');
const {sendRequest} = require("./auth")

const list = async(params={}) => {
  const response = await sendRequest("GET", "/boards?limit=50")
  return response.data.data
}

const create = async (params={}) => {
  const response = await sendRequest('POST', `/boards`, { name: params.name || 'Copied by API' });
  return response.data
}
const copy = async (board_id, params={}) => {
  const response = await sendRequest('PUT', `/boards?copy_from=${board_id}`, { name: params.name || 'Copied by API' });
  return response.data
}

const update = async (board_id, params={}) => {
  const response = await sendRequest('PATCH', `/boards/${board_id}`, params);
  return response.data
}

const deleteBoard = board_id => {
  return sendRequest('DELETE', `/boards/${board_id}`);
}

module.exports= {
  copy,
  update,
  create,
  list,
  deleteBoard
}