const AWS = require("aws-sdk");


module.exports = new AWS.S3({
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_KEY,
    signatureVersion: 'v4',
    region: 'us-east-2'
})