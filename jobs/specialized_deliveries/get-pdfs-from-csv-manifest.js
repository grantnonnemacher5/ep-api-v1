require("dotenv").config()

const fs = require('fs'); 
const csv = require('csv-parser');
const downloadFile = require("../../helpers/downloadFile")
const epochSeconds = Math.floor(Date.now() / 1000)

const urls = []
const basicAuthCreds = { 
  auth: {
    username: process.env.URJANET_AUTH_USERNAME,
    password: process.env.URJANET_AUTH_PASSWORD
  } 
}

const exportDirectory = `./downloads/bills/${epochSeconds}`

fs.mkdir(exportDirectory, err => {
  if (err) {
    console.log(err)
    return
  } 
  
  fs.createReadStream("./jobs/specialized_deliveries/example_manifest.csv")
  .pipe(csv())
  .on('data', async row => {
    const { source_url, expected_filename } = row;
    if (!source_url) return 
    try {
      if (!urls.includes(source_url)) {
        urls.push(source_url)
        await downloadFile(source_url, `${exportDirectory}/${expected_filename}`, basicAuthCreds)
      }
      console.log("success: ", row);
    }
    catch(err) {
      console.log(err)
    }
  })
  .on('end',function(){

  });  
});
    
    