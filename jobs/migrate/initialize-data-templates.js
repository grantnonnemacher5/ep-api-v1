const db = require("../../data/db-config")
const fs = require("fs").promises
const path = require("path")
const { getTimestamps } = require("../../helpers/timeHelpers")
const { uploadPromise } = require("../../file_upload/s3-upload")

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
} 

const TEMPLATE_MAP = {
  "Ameren (Illinois and Missouri).pdf": [107,43],
  "Denton County Fresh Water Supply District 6-7.pdf": [1056],
  "Frederick County Sanitation Authority.pdf": [],
  "PSNC Energy.pdf": [285],
  "Questar Gas.pdf": [730],
  "City of Celina.pdf": [1391],
  "Cuivre River Electric Corperative.pdf": [50],
  'Progress Energy.pdf': [284],
  'Progressive Waste Solutions.pdf': [],
  'Shell Energy North America.pdf': [457,1237],
  'South Carolina Electric and Gas.pdf': [708],
  '301 Carlson Parkway Conservatory Deduct Meters.pdf': [],
  'Dayton Power and Light Company for Waibel EPC Project Meters.pdf': [],
  'Elmhurst College Meters.pdf': [],
  'Francis King Carey School of Law Meters.pdf': [],
  'Gas Utility Data for Waibel EPC Project Meters.pdf': [],
  'Kemper Lakes Distribution and Supply Meters.pdf': []
}

async function main() {
  try {
    const templateDirPath = path.join("./data_team_templates","Utility Company Templates")
    const dirs = await fs.readdir(templateDirPath)
    const utilityCompanies = await db("utility_companies").whereNull("parent_utility_company_id").select("name", "id")
    utilityCompanies.forEach(uc => uc.regex = new RegExp(escapeRegExp(uc.name), "i"))
    console.log(utilityCompanies[0])
    let allMissedTemplates= []
    for (dir of dirs) {
      const templateType = dir;
      const alphaDirs = (await fs.readdir(path.join(templateDirPath, dir), { withFileTypes: true })).filter(fn => fn.isDirectory())
      let templatesToSave = []
      for (let alphaDir of alphaDirs) {
        const alphaDirPath = path.join(templateDirPath, dir, alphaDir.name)
        if (alphaDir.isDirectory()) {
          const templates = (await fs.readdir(alphaDirPath)).filter(fn => fn != "Thumbs.db")

          templatesToSave = templates.map(t => ({filename: t}))
          templatesToSave.forEach(t => {
            const fileCompanyMap = TEMPLATE_MAP[t.filename] || []
            t.utilities = utilityCompanies.filter(uc => uc.regex.test(t.filename) || fileCompanyMap.includes(uc.id))
          })
          console.log(templatesToSave)
        } else {
          // process file as needed, if pdf or whatever
        }
        for (template of templatesToSave.filter(t => t.utilities.length)) {
          const buffer = await fs.readFile(path.join(alphaDirPath, template.filename))
          const Key = `data_templates/${templateType}/${template.filename}`
          const s3Params = {
            Bucket: process.env.S3_BUCKET_NAME,
            Key,
            Body: buffer,
            ContentType: "application/pdf",
            CacheControl: 'max-age=172800'
          }
          await uploadPromise(s3Params)
          for (let utility of template.utilities) {
            const utility_company_id = utility.id;
            const savedTemplate = await db("utility_data_templates").where({utility_company_id, s3_key: Key}).first()
            if (!savedTemplate) {
              await db("utility_data_templates").insert({
                utility_company_id,
                name: template.filename,
                s3_key: Key,
                type: templateType,
                ...getTimestamps()
              })
              
            }
          }
          
          console.log("Uploaded and saved", s3Params.Key)
          
        }
        const missedTemplates = templatesToSave.filter(t => !t.utilities.length).map(t => `data_templates/${templateType}/${t.filename}`)

        console.log("Missed templates", missedTemplates)
        allMissedTemplates.push(...missedTemplates)
      }
    }
    console.log("allMissedTempaltes", allMissedTemplates)


  } catch (error) {
    console.log(error)
  }


  process.exit()
}

main()

// Missed templates [
//   {
//     filename: '301 Carlson Parkway Conservatory Deduct Meters.pdf',
//     utility: undefined
//   },
//   {
//     filename: 'Dayton Power and Light Company for Waibel EPC Project Meters.pdf',
//     utility: undefined
//   },
//   { filename: 'Elmhurst College Meters.pdf', utility: undefined },
//   {
//     filename: 'Francis King Carey School of Law Meters.pdf',
//     utility: undefined
//   },
//   {
//     filename: 'Gas Utility Data for Waibel EPC Project Meters.pdf',
//     utility: undefined
//   },
//   {
//     filename: 'Kemper Lakes Distribution and Supply Meters.pdf',
//     utility: undefined
//   }
// ]