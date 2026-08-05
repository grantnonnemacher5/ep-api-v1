require ("dotenv").config()

const db = require("../data/dw-config")
const moment = require("moment")

const doRequest = require("./doRequest")
const Spreadsheet = require("./spreadsheet-model")
const sheetId = "12hVluGDXquAKKf1OW3JkEEMMBW7vRwymZmlE-ZuFPMU"
const {numToSSColumn} = require("../helpers/sheets-helper")
const { getSheetsApiAsync } = require("./sheetsApiPromise")
const {getCompanyProperties} = require("../utility-account-meters/utility-account-meter-model")
const DATE_INDICES = [7,8,11]

const company_ids = [2480]

async function main() {
    try {
        const api = await getSheetsApiAsync()
        const propertyIds = []
        for (let i in company_ids) {
        const cid = company_ids[i]
        propertyIds.push(...(await getCompanyProperties(cid)).map(p => p.id))

        }
        const results = await db.raw(`
            SELECT
            uam.id AS 'utility_account_meter_id',
            uc.name AS 'Utility',
            ua.delivery_method AS 'delivery_method',
            
            
            ua.acct_num AS 'acct_num',
            uam.meter_num AS 'meter_num',
            et.display_name AS 'Energy Type',
            uam.billing_status AS 'billing_status',
            
            uam.latest_usage_date AS 'latest_usage_date',
            ua.latest_invoice_date AS 'latest_invoice_date',

            CASE 
            WHEN INSTR(ua.delivery_method, 'Bi-monthly') > 0 THEN 60
            WHEN INSTR(ua.delivery_method, 'Quarterly') > 0 THEN 90
            WHEN INSTR(ua.delivery_method, 'Bi-annually') > 0 THEN 182
            WHEN INSTR(ua.delivery_method, 'Annually') > 0 THEN 365
            ELSE 30
            END AS 'delivery_cadence',

            DATEDIFF(DATE_ADD(ua.latest_invoice_date, INTERVAL (CASE 
            WHEN INSTR(ua.delivery_method, 'Bi-monthly') > 0 THEN 60
            WHEN INSTR(ua.delivery_method, 'Quarterly') > 0 THEN 90
            WHEN INSTR(ua.delivery_method, 'Bi-annually') > 0 THEN 182
            WHEN INSTR(ua.delivery_method, 'Annually') > 0 THEN 365
            ELSE 30 END) + 3 DAY), ua.latest_invoice_date) 'Estimated Days Forward',

            DATE_ADD(ua.latest_invoice_date, INTERVAL (CASE 
            WHEN INSTR(ua.delivery_method, 'Bi-monthly') > 0 THEN 60
            WHEN INSTR(ua.delivery_method, 'Quarterly') > 0 THEN 90
            WHEN INSTR(ua.delivery_method, 'Bi-annually') > 0 THEN 182
            WHEN INSTR(ua.delivery_method, 'Annually') > 0 THEN 365
            ELSE 30 END) + 3 DAY) AS 'Estimated Next Invoice Date'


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

            p.id IN (${propertyIds.join(",")})
            AND ua.delivery_method LIKE '%ardem%'
            and uam.status = 'Onboarding';`
        )

        const rows = results[0]
        if (!rows || !rows[0]) {
            const whiteSpace = new Array(12).fill("")
            const sheetData = [["No rows found", ...whiteSpace.slice(1)], [`Generated ${new Date().toUTCString()}`, ...whiteSpace.slice(1)] ]
            for (let i = 0 ; i < 100; i++) {
                sheetData.push(whiteSpace)
            }
            await Spreadsheet.promises.updateValues(api, sheetId, {range: `A1:${numToSSColumn(12)}${sheetData.length}`, rows: sheetData})
            process.exit()
        }
        console.log(rows)

        const sheetData = [Object.keys(rows[0])] // property names as headers
        const numberOfColumns = sheetData[0].length;
        for (let i in rows) {
            const uam = rows[i]
            const row = Object.values(uam).map(v => v === null ? "" : v)

            DATE_INDICES.forEach(idx => {
                if (row[idx]) row[idx] = moment(row[idx]).format("L") // convert isostring to date
            })
            sheetData.push(row) // property values each row
        }
        const whiteSpace = new Array(numberOfColumns).fill("")
        sheetData.push([`Generated ${new Date().toUTCString()}`, ...whiteSpace.slice(1)])
        for (let i = 0 ; i < 1500; i++) {
            sheetData.push(whiteSpace)
        }
        console.log(sheetData)
        const rowCount = sheetData.length
        await Spreadsheet.promises.updateValues(api, sheetId, {range: `A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData})
        process.exit()
    } catch (e) {
        console.log(e)
        process.exit()
    }
}

main()