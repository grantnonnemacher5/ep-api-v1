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

module.exports = () => {
    return new Promise(resolve => {
        ddb.scan(co2Params, function (err, data) {
        if (err) {
            console.log("Error", err);
        } else {
            console.log("Success", data);
            data.Items.forEach(function (element, index, array) {
            // console.log(element.device_data.M.co2_ppm);
            });
            const flattenedItems = flattenDynamoData(data.Items).sort((a, b) => a.sample_time - b.sample_time)
            const reducedItems = []
                flattenedItems.forEach((fi, idx) => {
                console.log('fi', fi)
                if (idx) {

                    const lastPushed = reducedItems[reducedItems.length-1]
                    console.log("lastPushed", lastPushed)
                    if (fi.sample_time - lastPushed.sample_time >= 60000) {
                        reducedItems.push(fi)
                    }
                } else {
                    reducedItems.push(fi)
                }
            })
            resolve(reducedItems)
        }
        });

    })
}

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