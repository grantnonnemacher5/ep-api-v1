const chargebee = require("../config/chargebee")

function list(params) {
  return new Promise((resolve, reject) => {
      chargebee.customer.list(params).request(function(error,result) {
          if(error){
            //handle error
            console.log(error);
            reject(error)
          }else{
            resolve(result.list)
          }
      });
  });
}

module.exports = {
  list
}