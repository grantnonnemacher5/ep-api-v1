const router = require("express").Router()

const TextractHelpers = require("./textract-helpers")
const {uploadTextractBill, uploadCustomerPublicBill} = require("../file_upload/s3-upload")
const {getDateYYYYMMDD} = require("../helpers/dateHelpers")

const uploadMulter = require("../middleware/upload-multer")
const verifyCompanyUuid = require("../middleware/verify-company-uuid")

router.post("/upload/:uuid", verifyCompanyUuid, uploadMulter.any('fileData[]'), (req,res) => {
  console.log("req", req) 
  console.log("req.body", req.body) 
  console.log("req.Files", req.files)
  const params = {
    utility_account_id: ["null", "undefined"].includes(req.body.utility_account_id) ? null : req.body.utility_account_id,
    utility_company_id: req.body.utility_company_id == "null" ? null : req.body.utility_company_id,
    inferAcctNum: req.body.inferAccountNum == 'true' ? true : false,
    company_id: 11
  }
  console.log("About to up load bills...")
  uploadCustomerPublicBill(req.files, {request_id: req.requestId || req.body.requestId, company_id: req.company_id})
  .then(r => res.status(201).json({message: "Files uploaded successfully", success: true}))
  .catch(r => res.status(500).json({message: "Error uploading files", success: false}))
  // const currentDateString = getDateYYYYMMDD()
  // const directory = `ml/${currentDateString}/`
  
  // uploadTextractBill(req.files, params)
  // .then(r => {
  //   res.status(201).json({message: `Upload complete. Now processing ${req.files.length} files... ETA ${Math.ceil(req.files.length / 10) * 2} minutes...`})
  //   console.log("Done uploading. About to process s3 directory")
  //     params.fileNames = r
  //     TextractHelpers.processS3Directory(directory, null, params)
  //   })
  //   .catch(e => {
  //     console.log(e)
  //     console.log("Catching error in /upload")
  //     res.status(500).json({e})
  //   })
})

module.exports = router;