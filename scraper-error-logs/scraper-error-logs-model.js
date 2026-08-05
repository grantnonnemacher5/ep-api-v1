const db = require("../data/db-config")
const S3Upload = require("../file_upload/s3-upload")
const { getTimestamps } = require("../helpers/timeHelpers")
const {getSignedLink}= require("../s3/client")

const TABLE_NAME = "scraper_error_logs as sel"

const table = _ => db(TABLE_NAME)

const tableWithNesting = _ => table()
                      .join("utility_company_scrapers as ucs", "ucs.id", "sel.utility_company_scraper_id")
                      .join("utility_companies as uc", "uc.id", "ucs.utility_company_id")
                      .select("sel.*", "uc.name as utility_company_name", "uc.id as utility_company_id")

function list() {
  return tableWithNesting()
  .orderBy("id", "desc").limit(100)
}

async function findBy(filter) {
  try {

    const error = await tableWithNesting().where(filter).first()
    error.screenshots = await db("scraper_error_log_screenshots").where({scraper_error_log_id: error.id}).orderBy("idx", "asc")
    for (let screenshot of error.screenshots) {
      screenshot.url = await getSignedLink(screenshot.s3_key)
    }
    return error
  } catch(e) {
    console.log(e)
  }
}

async function create(error) {
  console.log("Beginnign to create error", error)
  const {screenshots} = error;
  delete error.screenshots
  await db("scraper_error_logs").insert({
    ...error,
    ...getTimestamps()
  })

  const newErrorLog = await table().orderBy("id", "desc").first()

  if (screenshots) {
    for (let i in screenshots) {
      const buffer = screenshots[i]
      console.log("buffer",buffer)
      const screenshot = {}
      screenshot.buffer = buffer
      screenshot.idx = i
      screenshot.scraper_error_log_id = newErrorLog.id
      await saveScreenshot(screenshot)
    }
  }

  return newErrorLog
}

async function saveScreenshot(screenshot) {
  try {
    console.log("Beginning screnshot upload", screenshot)
    const {scraper_error_log_id, buffer, idx} = screenshot
    const s3_key = `logs/${scraper_error_log_id}/${idx}.png`
    const rawBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer.data);
    const s3UploadParams = {
      Bucket: process.env.S3_BUCKET_NAME,
      Key: s3_key,
      Body: rawBuffer,
      ContentType: "image/png",
      CacheControl: 'max-age=172800'
    }
    console.log("Uploading file:", s3UploadParams)
    await S3Upload.uploadPromise(s3UploadParams)

    await db("scraper_error_log_screenshots").insert({
      s3_key,
      scraper_error_log_id,
      idx,
      ...getTimestamps(),
    })
  } catch(e) {
    console.log(e)
  }
}



module.exports = {
  list,
  create,
  findBy
}