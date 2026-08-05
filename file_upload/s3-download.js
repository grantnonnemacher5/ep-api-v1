const s3 = require("../config/s3");

module.exports = async (file) => {

    const objectParams = {
        Bucket: process.env.S3_BUCKET_NAME, 
        Key: file,
        Expires: 604800
    }
    var url = await s3.getSignedUrl('getObject', objectParams);
    return url
}