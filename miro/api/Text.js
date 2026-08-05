const {sendRequest} = require("./auth")


const create = async (board_id, params = {}) => {
  const response = await sendRequest('POST', `/boards/${board_id}/texts`, {
    ...params,
  });
  return response.data;
};

module.exports = {
  create
}