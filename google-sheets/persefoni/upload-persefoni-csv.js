require("dotenv").config()

// Persefoni Bulk Upload Script in Node.js

// We be usin' axios for HTTP requests
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const {sleep} = require("../../helpers/appHelpers");

// =============================
// 1. SETUP ENV VARIABLES
// =============================
// For security, these ideally come from environment variables instead of hardcoding.
// But for the example, we just define them here.
const accountId = process.env.PERSEFONI_ACCOUNT_ID;
const clientId = process.env.PERSEFONI_CLIENT_ID;
const clientSecret = process.env.PERSEFONI_CLIENT_SECRET;

// these wont change
const coreApiUrl = 'https://api-core.persefoni.com/v1/';
const tokenUrl = 'https://persefoni.us.auth0.com/oauth/token';
const grantType = 'client_credentials';

const filePaths = process.argv.slice(2);
// const filePaths = ["/var/www/ep-api-v1/persefoni_export_marvin_electric_all_properties_20250708.csv"]

// =============================
// 2. GET BEARER TOKEN
// =============================
async function getRequestToken() {
  try {
    const payload = {
      client_id: clientId,
      client_secret: clientSecret,
      audience: coreApiUrl,
      grant_type: grantType,
    };

    const tokenResponse = await axios.post(tokenUrl, payload, {
      headers: {
        'content-type': 'application/json',
      },
    });

    // Return the Bearer token
    return `Bearer ${tokenResponse.data.access_token}`;
  } catch (error) {
    console.error('Error fetching token:', (error.response && error.response.data) || error.message);
    throw error;
  }
}

// =============================
// 3. GET HEADERS w/ TOKEN
// =============================
async function createPersefoniHeaders() {
  const token = await getRequestToken();
  return {
    Authorization: token,
    'content-type': 'application/json',
  };
}

// Simple helper to create a date-based string
function formatStringDate() {
  const now = new Date();
  // format: mm_dd_yyyy_hh_mm_ss
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${mm}_${dd}_${yyyy}_${hh}_${min}_${ss}`;
}

// =============================
// 4. GET PRESIGNED URL TO S3
// =============================
async function getPresignedUrl(fileName) {
  try {
    const headers = await createPersefoniHeaders();
    const url = `${coreApiUrl}accounts/${accountId}/jobs/upload-url`;
    const payload = { file_name: fileName };

    const response = await axios.post(url, payload, { headers });
    return response.data;
  } catch (error) {
    console.error('Error fetching presigned URL:', (error.response && error.response.data) || error.message);
    throw error;
  }
}

// =============================
// 5. UPLOAD FILE TO PRESIGNED URL
// =============================
async function uploadFileToS3(presignedUrl, localFilePath) {
  try {
    const fileData = fs.readFileSync(path.resolve(localFilePath));
    const awsHeaders = {
      'Content-Type': 'text/csv',
    };
    const response = await axios.put(presignedUrl, fileData, {
      headers: awsHeaders,
    });
    return response.status;
  } catch (error) {
    console.error('Error uploading file to S3:', (error.response && error.response.data) || error.message);
    throw error;
  }
}

// =============================
// 6. TRIGGER PERSEFONI JOB
// =============================
async function addPersefoniJob(upload_file_id , fileName, energy_type_name) {
  try {
    const headers = await createPersefoniHeaders();
    const url = `${coreApiUrl}accounts/${accountId}/jobs`;

    const fileNamePatterns = {
      marvin_gas_all:           { regex: /marvin_gas_all/,           id: 'c5jfo2r2dnc07ao1hm30' }, 
      marvin_electric_all:      { regex: /marvin_electric_all/,      id: 'c1cm21ud52jkfnp2ft40' },
      marvin_electric_td:       { regex: /marvin_electric_td/,       id: 'cb1uoir88l5hldv30l40' },
      marvin_upstream_electric: { regex: /marvin_upstream_electric/, id: 'cassiubd1jv1nge5juvg' },
      marvin_market_based_electric: { regex: /marvin_market_based_electric/, id: 'c55qemr732lcc71unae0' },
      marvin_upstream_gas:      { regex: /marvin_upstream_gas/,      id: 'c9q1l5tvqc7q13d4m7e0' }
    };

    function getJobTypeIdByFileName(fileName) {
      for (const key in fileNamePatterns) {
        const { regex, id } = fileNamePatterns[key];
        if (regex.test(fileName)) {
          return id;
        }
      }
      return null;
    }

    const job_type_id = getJobTypeIdByFileName(fileName)

    if (!job_type_id) {
      console.log("Could not find job type for file: ", fileName)
      return
    }

    const payload = {
      job_type_id,
      delimiter_id: 'c0hn463rbdgdpi3cll50', // comma
      format: 'csv',
      upload_file_id,
      // file_location: fileLocation,
      file_name: fileName,
      job_name: `CSV Upload From EP ${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
      data_validated: true,
    };

    const response = await axios.post(url, payload, { headers });
    return response.data;
  } catch (error) {
    console.error('Error adding Persefoni job:', (error.response && error.response.data) || error.message);
    throw error;
  }
}

// =============================
// 7. CHECK JOB STATUS
// =============================
async function getJobDetails(jobId) {
  try {
    const headers = await createPersefoniHeaders();
    const fetchUrl = `${coreApiUrl}jobs/${jobId}`;
    const response = await axios.get(fetchUrl, { headers });
    return response.data;
  } catch (error) {
    console.error('Error fetching job details:', (error.response && error.response.data) || error.message);
    throw error;
  }
}

// =============================
// 8. GET JOB ERROR REPORT
// =============================
async function getJobErrorReport(jobId) {
  try {
    const headers = await createPersefoniHeaders();
    const jobErrorUrl = `${coreApiUrl}jobs/${jobId}/errors`;
    const response = await axios.get(jobErrorUrl, { headers });
    return response.data;
  } catch (error) {
    console.error('Error fetching job error report:', (error.response && error.response.data) || error.message);
    throw error;
  }
}

// =============================
// MAIN EXECUTION
// =============================
(async () => {
  try {

    for (let filePath of filePaths) {
      const fileName = path.basename(filePath);


      const uploadData = await getPresignedUrl(fileName);
      const presignedUrl = uploadData.data[0].upload_url;
      const fileLocation = uploadData.data[0].key;
      const uploadFileId = uploadData.data[0].file_data.id
      
      console.log(uploadData.data[0])

      console.log("presignedUrl", presignedUrl)
      console.log("fileLocation", fileLocation)

      // Step 2: upload local CSV to that presigned URL
      const localCsvFilePath = filePath;
      const uploadStatus = await uploadFileToS3(presignedUrl, localCsvFilePath);
      console.log(`File upload status code: ${uploadStatus}`);

      // Step 3: trigger Persefoni job
      await sleep(30000)
      const jobData = await addPersefoniJob(uploadFileId, fileName);
      const jobId = jobData.data[0].id;
      const jobStatus = jobData.data[0].job_status.job_status;

      console.log(`Job ID: ${jobId}`);
      console.log(`Job status: ${jobStatus}`);

      // Step 4: Poll for status or check it
      // const jobDetails = await getJobDetails(jobId); 
      // CONSOLE
      // const jobId = "d1r94qkv08c9m1p3ea80" // Gas
      // const jobId2 = "d1r94fcv08c9m1p3ea7g" // Electric

      // getJobDetails(jobId).then(r => console.log(r.data[0])) // for console only
      // getJobDetails(jobId2).then(r => console.log(r.data[0])) // for console only
      // console.log('Job details:', JSON.stringify(jobDetails, null, 2));

      // // Step 5: if job be in RESOLVE ERRORS or FAILED, fetch error
      // if (jobStatus === 'RESOLVE ERRORS' || jobStatus === 'FAILED') {
      //   const errorReport = await getJobErrorReport(jobId);
      //   console.log('Error report data:', JSON.stringify(errorReport, null, 2));
      // }
    }
    console.log('Done, fam!');
  } catch (err) {
    console.error('Script error occurred:', err);
  }
})();

// data: '{"job_type_id":"c5jfo2r2dnc07ao1hm30",
// "delimiter_id":"c0hn463rbdgdpi3cll50",
// "format":"csv",
// "file_location":"api/croup9u790egfsji5b7g/20250210175636/cul3rl729vo3fjcv8qd0.csv",
// "file_name":"persefoni_export_marvin_gas_all_properties_20250210.csv",
// "job_name":"CSV upload test",
// "data_validated":true}',