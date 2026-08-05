const AWS = require("aws-sdk");

AWS.config.update({    
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_KEY,
    signatureVersion: 'v4',
    region: 'us-east-2'
})
const heatSetpointParams = {
    state: {
        desired: {
            hs: '72.0'
        }
    }
}

const params = {
    shadowName: "Classic Shadow",
    thingName: "D0-C5-D3-CB-55-9D",
    // payload: Buffer.from(JSON.stringify(heatSetpointParams))
    /** input parameters */
  };

  var iotdata = new AWS.IotData({endpoint: "a1hpcwg8bt2aye-ats.iot.us-east-2.amazonaws.com"});
  iotdata.getThingShadow(params, function (err, data) {
    if (err) console.log(err, err.stack); // an error occurred
    else     console.log(data);           // successful response
  });
