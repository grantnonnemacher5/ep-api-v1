const {sendRequest, sendFormDataRequest} = require("./auth")
const FormData = require('form-data');
const fs = require('fs');

// Utility function to create an image
const create = async (board_id, params = {}, options={}) => {
  console.log("Creating image", params, options)
  const response = await sendRequest('POST', `/boards/${board_id}/images`, {
    ...params,
  }, options);
  return response.data;
};

const createWithUpload = async (board_id, {resource, geometry, position, parent} = {}) => {

  const formData = new FormData();
  formData.append('title', 'Image');
  formData.append('height', geometry.height);
  formData.append('width', geometry.width);
  formData.append('data', JSON.stringify({ position: { x: position.x, y: position.y } }), { contentType: 'application/json' });
  formData.append('resource', fs.createReadStream(resource));

  const response = await sendFormDataRequest('POST', `/boards/${board_id}/images`, formData);
  return response.data;
};

const get =  async (board_id, image_id, params = {}) => {
  const response = await sendRequest('GET', `/boards/${board_id}/images/${image_id}`);
  return response.data;
};

const update =  async (board_id, image_id, params = {}) => {
  const response = await sendRequest('PATCH', `/boards/${board_id}/images/${image_id}`, {
    ...params,
  });
  return response.data;
};

module.exports = {
  create,
  get,
  update,
  createWithUpload
}