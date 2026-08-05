const {sendRequest} = require("./auth")

// Utility function to create a frame
const create = async (board_id, params = {}) => {
  
  const response = await sendRequest('POST', `/boards/${board_id}/frames`, {
    ...params,
  });
  return response.data;
};


module.exports = {
  create
}
