const AWS = require("aws-sdk");

AWS.config.update({    
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_KEY,
    signatureVersion: 'v4',
    region: 'us-east-2'
})

var ddb = new AWS.DynamoDB({ apiVersion: "2012-08-10" });

function flattenDynamoObject(o) {
    let keys = Object.keys(o)
    
    keys.forEach(key => {
        val = o[key]
        if (val['M']) {
            o[key] = flattenDynamoObject(val['M'])
        } else if (val['N'] || +val['S']) {
            o[key] = +val['N'] || +val['S']
        } else if (val['S']) {
            o[key] = val['S']
        }
    })
    return o
}

function flattenDynamoData(items) {
    return items.map(flattenDynamoObject)
}

const co2Params = {
    TableName: "xc_aq_data",
  };

  ddb.scan(co2Params, function (err, data) {
    if (err) {
      console.log("Error", err);
    } else {
      console.log("Success", data);
      data.Items.forEach(function (element, index, array) {
        console.log(element.device_data.M.co2_ppm);
      });
      console.log(flattenDynamoData(data.Items))
    }
  });
// const thermostatParams = {
//     TableName: "xc_thermostat_data",
// };

//   ddb.scan(thermostatParams, function (err, data) {
//     if (err) {
//       console.log("Error", err);
//     } else {
//       console.log("Success", data);
//       data.Items.forEach(function (element, index, array) {
//         console.log(element);
//       });
//     }
//   });