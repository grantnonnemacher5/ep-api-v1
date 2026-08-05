const s3 = require("../config/s3");

const getSignedLink = async key => {
    const objectParams = {
        Bucket: process.env.S3_BUCKET_NAME, 
        Key: key,
        Expires: 604800
    }
    var url = await s3.getSignedUrl('getObject', objectParams);
    return url
}

const getObjects = options => {
  const params = {
    Bucket: process.env.S3_BUCKET_NAME || "energyprint-dev",
    Prefix: options.prefix,
    ContinuationToken: options.token 
  };
  return new Promise( (resolve, reject) => {
    s3.listObjectsV2(params, (err, data) => {
      if (err) {
        reject({err, stack: err.stack})
      } else {
        resolve(data);
      }
    });
  })
}

const deleteObject = async key => {
  const params = {
    Bucket: process.env.S3_BUCKET_NAME || "energyprint-dev",
    Key: key
  };

  console.log("About to delete", params)
  
  return new Promise((resolve, reject) => {
    s3.deleteObject(params, (err, data) => {
      if (err) {
        reject({err, stack: err.stack});
      } else {
        resolve(data);
      }
    });
  });
}



module.exports = {
  getSignedLink,
  getObjects,
  deleteObject
}