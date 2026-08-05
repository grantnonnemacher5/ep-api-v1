require ("dotenv").config()

const db = require("../data/dw-config")
const moment = require("moment")
const Spreadsheet = require("./spreadsheet-model")
const {numToSSColumn} = require("../helpers/sheets-helper")
const { getSheetsApiAsync } = require("./sheetsApiPromise")
const {applyDefaultFilters} = require("./spreadsheet-helpers")

const sheetId = "1YwpKW36b_yeb6X6_whgVwBdGA-wEMND2vYsRvjga0PI"

function applyRowLinks(row) {
  const ep_account_link = `https://live.energyprint.com/admin/utility_accounts/${row.utility_account_id}/edit`
  // const ep_meter_link = `https://live.energyprint.com/admin/utility_meters/${row.utility_meter_id}/edit`
  row.acct_num = `=HYPERLINK("${ep_account_link}", "${row.acct_num}")`
  row.meter_nums = row.meter_nums ? `'${row.meter_nums}` : "No Meter #"
  delete row.utility_account_id 
  delete row.utility_meter_id
}

async function main() {
    try {
        const api = await getSheetsApiAsync()

    
        const CADENCE_CASES = `CASE
        WHEN INSTR(ua.delivery_method, 'Twice-monthly') > 0 THEN 15
        WHEN INSTR(ua.delivery_method, 'Bi-monthly') > 0 THEN 60
        WHEN INSTR(ua.delivery_method, 'Quarterly') > 0 THEN 90
        WHEN INSTR(ua.delivery_method, 'Twice-annually') > 0 THEN 182
        WHEN INSTR(ua.delivery_method, 'Annually') > 0 THEN 365
        ELSE 30
        END
        `
        const results = await db.raw(`
            SELECT
            DATEDIFF(
              date(NOW()), 
              DATE_ADD(ua.latest_invoice_date, INTERVAL (${CADENCE_CASES}) + 3 DAY)
            ) AS 'Days Past Estimate',

            ua.acct_num AS 'acct_num',
            GROUP_CONCAT(DISTINCT uam.meter_num ORDER BY um.meter_num ASC SEPARATOR ', ') AS meter_nums,
            uc.name AS 'Utility',
            ua.online_access_url AS 'online_access_url',
            ua.online_access_username AS 'online_access_username',
            ua.online_access_password AS 'online_access_password',
            ua.instructions_for_2fa AS '2-Factor Notes',
            ua.locating_instructions AS 'Locating Instructions',
            ua.id AS 'utility_account_id',
            um.id AS 'utility_meter_id',
            GREATEST(
              COALESCE(

                (
                  SELECT MAX(tb.invoice_date)
                  FROM textract_bills tb
                  WHERE tb.utility_account_id = ua.id
                ),
                '1900-01-01'
              ),
              ua.latest_invoice_date
            ) as latest_invoice_date,
            ua.delivery_method AS 'delivery_method',
            
            DATE_ADD(
                ua.latest_invoice_date, 
                INTERVAL (${CADENCE_CASES}) + 3 DAY
            ) AS 'Estimated Next Invoice Date',
            

            et.display_name AS 'Energy Type'


            FROM utility_account_meters uam
            JOIN utility_meters um
            ON uam.utility_meter_id = um.id
            JOIN properties p
            ON um.property_id = p.id
            JOIN buildings b
            ON b.id = p.info_id
            JOIN addresses a
            ON p.id = a.addressable_id
            AND a.addressable_type = 'Property'
            JOIN primary_uses pu
            ON b.primary_use_id = pu.id
            JOIN primary_use_categories puc
            ON pu.primary_use_category_id = puc.id
            JOIN energy_types et
            ON um.energy_type_id = et.id
            JOIN utility_accounts ua
            ON uam.utility_account_id = ua.id
            JOIN utility_companies uc
            ON ua.utility_company_id = uc.id
            LEFT JOIN energy_types etc
            ON p.cooling_energy_type_id = etc.id
            LEFT JOIN energy_types eth
            ON p.heating_energy_type_id = eth.id
            JOIN companies c
            ON p.company_id = c.id
            LEFT JOIN companies c1
            ON c.c1_company_id = c1.id

            LEFT JOIN users c2_crm 
            ON c.crm_id = c2_crm .id

            LEFT JOIN users c1_crm 
            ON c1.crm_id = c1_crm.id

            JOIN building_story_types bst
            ON b.story_type_id = bst.id
            JOIN building_primary_construction_types bpct
            ON b.primary_constr_type_id = bpct.id
            LEFT JOIN property_dashboard_energystar_ratings pder
            ON p.id = pder.property_id
            LEFT JOIN regions_subregions_states rss
            ON CONVERT(a.state USING utf8) = rss.State
            JOIN RUN_DATES_VIEW rdv

            WHERE 

            #Amanda's Specifications for "Activating" with ARDEM:

            um.status IN ('Active', 'Onboarding')
            AND uam.status IN ('Active', 'Onboarding')

            AND ua.delivery_method LIKE '%Online%'
            AND ua.download_source = 'EP Manual'
            AND uam.billing_status IN (
            'Enter Me!',
            'Late Invoice',
            'Missing Invoice',
            'Short History'
            )
            GROUP BY ua.id

            ORDER BY \`Days Past Estimate\` DESC;`
        )

        const rows = results[0]

        console.log(rows)
        console.log(rows)

        


        const sheetData = [] // property names as headers
        
        
        for (let row of rows) {
          applyRowLinks(row)
          
          row = Object.values(row).map(v => v === null ? "" : v)
          
          for (let i in row) {
            const cell = row[i] 
            if (Object.prototype.toString.call(cell) == "[object Date]") {
              row[i] = moment(cell).format("L")
            }
          }

          sheetData.push(row)
        }

        
        sheetData.unshift(Object.keys(rows[0]))
        
        const numberOfColumns = sheetData[0].length;

        const rowCount = sheetData.length
  
        await Spreadsheet.promises.updateValues(api, sheetId, {range: `Sheet1!A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData, valueInputOption: 'USER_ENTERED',})
        await applyDefaultFilters(sheetId)

        process.exit()
    } catch (e) {
        console.log(e)
        process.exit()
    }
}

main()