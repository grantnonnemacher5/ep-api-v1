const db = require("../../data/db-config")
const { getTimestamps } = require("../../helpers/timeHelpers")
const Hive = require("../client")

const getLabelName = n => {
  if (n == 0) {
    return "0 Meters"
  } else if (n < 20) {
    return "<20 Meters"
  } else if (n <= 40) {
    return "20-40 Meters"
  } else if (n <= 80) {
    return "41-80 Meters"
  } else if (n <= 150) {
    return "80-150 Meters"
  } else {
    return "150+ Meters"
  }
}

const meterCountLabelTexts = ["<20 Meters", "20-40 Meters", "41-80 Meters", "80-150 Meters", "150+ Meters"];

function generateRandomVividHexColor() {
  // Randomly decide which of the RGB components will be fixed at 255
  const maxComponent = Math.floor(Math.random() * 3);

  // Generate two random numbers between 0 and 255 for the other components
  const randomComponent1 = Math.floor(Math.random() * 256);
  const randomComponent2 = Math.floor(Math.random() * 256);

  // Construct the color
  let color = [0, 0, 0];
  color[maxComponent] = 255;
  color[(maxComponent + 1) % 3] = randomComponent1;
  color[(maxComponent + 2) % 3] = randomComponent2;

  // Convert to hexadecimal and return the color
  return '#' + color.map(c => c.toString(16).padStart(2, '0')).join('');
}

async function main() {
  try {

    
    const rows = await db.raw(`SELECT uc.id, uc.name, ua.online_access_url, COUNT(DISTINCT uam.id) AS active_uams, COUNT(DISTINCT ua.id) as active_accounts, online_access_url, ucs.hive_action_id,
    CASE 
        WHEN COUNT(DISTINCT ua.id) = 0 THEN 0
        ELSE COUNT(DISTINCT uam.id) / CAST(COUNT(DISTINCT ua.id) AS DECIMAL(10,2))
    END AS uams_per_account,
    MAX(CASE 
      WHEN online_access_username LIKE '%Energyprint%' THEN online_access_username
      ELSE NULL 
    END) as online_access_username,
    MAX(CASE 
      WHEN online_access_username LIKE '%Energyprint%' THEN online_access_password
      ELSE NULL 
    END) as online_access_password
    FROM utility_account_meters AS uam
    JOIN utility_accounts AS ua ON ua.id = uam.utility_account_id
    JOIN utility_companies AS uc on uc.id = ua.utility_company_id
    LEFT JOIN utility_company_scrapers AS ucs on ucs.utility_company_id = uc.id
    WHERE uam.status IN ("Active", "Onboarding")
    AND ua.status IN ("Active", "Onboarding")
    AND ua.delivery_method LIKE "%online%"
    GROUP BY uc.id
    ORDER BY active_uams DESC`)
    if (!rows[0]) return
    const allHiveCompanies = await db("utility_companies as uc").join("utility_company_scrapers as ucs", "ucs.utility_company_id", "uc.id").whereNotNull("ucs.hive_action_id")
    console.log(rows[0].map(r => r.hive_action_id))
    const deactivatedCompanies = allHiveCompanies.filter(c => !rows[0].map(r => r.hive_action_id).includes(c.hive_action_id))

    console.log("Deactivated", deactivatedCompanies)

    deactivatedCompanies.forEach(uc => {
      uc.active_uams = 0;
      uc.active_accounts = 0;
    })

    const utilitiesList = [...rows[0].filter(r => r.active_uams >= 20 || r.hive_action_id), ...deactivatedCompanies]
    console.log(utilitiesList.length)

    for (let utility of utilitiesList) {
      let action;
      const existingScraper = await db("utility_company_scrapers").where({utility_company_id: utility.id}).first()
      if (!existingScraper) {

        const actionTitle = `${utility.name}`
        const hiveResponse = await Hive.createAction({
          "workspace": "rBJLFzyBuurbhkXpj",
          "title": actionTitle,
          "projectId": "tDdGBxNXC7fybw7Bx",
          "description": "Hello world"
        })
        action = hiveResponse.data;

        await db("utility_company_scrapers").insert({
          utility_company_id: utility.id,
          hive_action_id: action.id,
          ...getTimestamps()
        })
      } else {
        const getActionResponse = await Hive.getAction(existingScraper.hive_action_id)
        action = getActionResponse.data;
        console.log("Found existing action", action)
      }
      const newDescription = `Utility Company ID: ${utility.id}<br>
  Active Meters: ${utility.active_uams}<br>
  Active Accounts: ${utility.active_accounts}<br>
  URL: ${utility.online_access_url}<br>
  ${utility.online_access_username && utility.online_access_password ? 
  `EP Username: ${utility.online_access_username}<br>
  EP PW: ${utility.online_access_password}`
  : "EP Creds not available - Ask Michael for creds"
  }
      `.replace(/\n/g, "")
      const labelResponse = await Hive.getLabels()
      const labels = labelResponse.data;
      const labelText = getLabelName(utility.active_uams)
      let label = labels.find(l => l.name == labelText)
      if (!label) {
        const name = labelText
        const color = generateRandomVividHexColor()
        const createLabelResponse = await Hive.createLabel({name, color})
        label = createLabelResponse.data;
      }
      await db("utility_company_scrapers").where({utility_company_id: utility.id}).update({status: action.status})
      

      const meterCountLabelIds = labels.filter(l => meterCountLabelTexts.includes(l.name) ).map(l => l._id)
      console.log(label)
      const existingLabels = action.labels.filter(lid => lid != "none" && !meterCountLabelIds.includes(lid))
      try {
        await Hive.updateAction(action, {labels: [...existingLabels, label._id], description: newDescription})
      } catch(e) {
        console.log(e)
      }
    }
  } catch(e) {
    console.log(e)
  }
  process.exit()
}

main()