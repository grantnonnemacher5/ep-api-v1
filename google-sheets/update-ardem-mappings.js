require ("dotenv").config()

const db = require("../data/db-config")

const doRequest = require("./doRequest")
const Spreadsheet = require("./spreadsheet-model")
const ARDEM_UAM_SHEET_ID = "1YytCbLipWK_b49mgkG6PGKct_Tv9gldbP3V4p5M6Etw"
const {numToSSColumn} = require("../helpers/sheets-helper")

async function main() {
    try {

        const uams = await db("utility_account_meters as uam")
        .join("utility_meters as um", "um.id", "uam.utility_meter_id")
        .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
        .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
        .join("energy_types as et", "et.id", "um.energy_type_id")
        .join("energy_type_measurement_units as etmu", "etmu.id", "uam.expected_measurement_unit_id")
        .where('uam.status', '!=', "Delete")
        .andWhere('uam.status', '!=' , 'Inactive')
        .select("uam.id as utility_account_meter_id", 
        "ua.id as utility_account_id", "um.id as meter_id", "et.id as energy_type_id", 
        "et.display_name as Energy Type", "etmu.id as measurement_unit_id", "etmu.display_name as Measurement Unit", 
        "uc.name as Utility", "ua.acct_num as acct_num", "uam.meter_num as meter_number",
        "ua.online_access_url", "ua.online_access_username", "ua.online_access_password",
        "um.eligibility_end_month as meter_eligibility_through_date", "uam.association_type as association_type", "ua.instructions_for_2fa", "ua.locating_instructions")
        .orderBy("utility_account_id", "asc")
        
        
        
        const sheetData = [Object.keys(uams[0])] // property names as headers
        const numberOfColumns = sheetData[0].length;
        for (let i in uams) {
            const uam = uams[i]
            const row = Object.values(uam).map(v => v === null ? "" : v)
            if (row[13]) row[13] = new Date(row[13]).toLocaleString().split(",")[0] // convert isostring to date
            sheetData.push(row) // property values each row
        }
        const whiteSpace = new Array(numberOfColumns).fill("")
        sheetData.push([`Generated ${new Date().toUTCString()}`, ...whiteSpace.slice(1)])
        for (let i = 0 ; i < 500; i++) {
            sheetData.push(whiteSpace)
        }
        console.log(sheetData)
        const rowCount = sheetData.length
        doRequest(api => Spreadsheet.updateValues(api, ARDEM_UAM_SHEET_ID, {range: `A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData}))
    } catch(e) {
        console.log(e)
        process.exit()
    }
}
main();