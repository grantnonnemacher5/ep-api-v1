const s3Client = require("../s3/client")
const s3 = require("../config/s3");

async function getAllContents(prefix) {
  const params = {prefix}
  let allContents = []
  let data = await s3Client.getObjects(params)
  allContents.push(...data.Contents)
  while (data.IsTruncated) {
    params.token = data.NextContinuationToken
    data = await s3Client.getObjects(params)
    allContents.push(...data.Contents)
  }
  return allContents.filter(f => f.Size)
}

function cleanS3Directory(directory) {
  // Ensure directory doesn't start with "/"
  if (directory.startsWith('/')) {
      directory = directory.substring(1);
  }

  // Ensure directory ends with "/"
  if (!directory.endsWith('/') && !directory.includes(".")) {
      directory += '/';
  }

  return directory;
}

async function getTextractRawData(textractBillId) {
  const params = {
    Bucket: process.env.S3_BUCKET_NAME,
    Key: `raw_ocr_data/textract/${textractBillId}.json`,
  };

  try {
    const data = await s3.getObject(params).promise();
    const jsonString = data.Body.toString("utf-8");
    return JSON.parse(jsonString);
  } catch (err) {
    return null;
  }
}

async function uploadTextractRawData(savedBill, analyzeResponse) {
  // We turn that analyzeResponse into a JSON string
  const jsonString = JSON.stringify(analyzeResponse);

  // This be the object we gon put in S3
  const params = {
    Bucket: process.env.S3_BUCKET_NAME,
    Key: `raw_ocr_data/textract/${savedBill.id}.json`, // or savedBill.PK, whichever field you prefer
    Body: jsonString,
    ContentType: "application/json",
    CacheControl: "max-age=172800", // or adjust as needed
  };

  return new Promise((resolve, reject) => {
    s3.upload(params, async (err, data) => {
      if (err) {
        console.error("Error uploading Textract data:", err);
        return reject(err);
      }
      console.log("Textract data upload success:", data.Location);

      resolve(data);
    });
  });
}

async function getReasoningForGPTBill(gptBillId) {
  const params = {
    Bucket: process.env.S3_BUCKET_NAME,
    Key: `reasonings/parsings/${gptBillId}.txt`,
  };

  try {
    const data = await s3.getObject(params).promise();
    console.log("Got data", data)
    return data.Body.toString("utf-8");
  } catch (err) {
    console.log(err)
    return null;
  }
}

async function uploadReasoningForGPTBill(gptBillId, reasoning) {

  const params = {
    Bucket: process.env.S3_BUCKET_NAME,
    Key: `reasonings/parsings/${gptBillId}.txt`,
    Body: `${reasoning}`,
    ContentType: "application/json",
    CacheControl: "max-age=172800",
  };

  return new Promise((resolve, reject) => {
    s3.upload(params, async (err, data) => {
      if (err) {
        console.error("Error uploading reasoning data:", err);
        return reject(err);
      }
      console.log("Reasoning data upload success:", data.Location);

      resolve(data);
    });
  });
}


module.exports = {
  getAllContents,
  cleanS3Directory,
  getTextractRawData,
  uploadTextractRawData,
  uploadReasoningForGPTBill,
  getReasoningForGPTBill
};