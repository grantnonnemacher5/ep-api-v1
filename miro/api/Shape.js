const {sendRequest} = require("./auth")

// Utility function to create a shape
const create = async (board_id, params = {}) => {
  const response = await sendRequest('POST', `/boards/${board_id}/shapes`, {
    ...params,
  });
  return response.data;
};

module.exports = {
  create
}