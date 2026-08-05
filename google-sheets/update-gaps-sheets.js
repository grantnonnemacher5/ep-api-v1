require("dotenv").config();

const moment = require("moment");
const Spreadsheet = require("./spreadsheet-model");
const { numToSSColumn } = require("../helpers/sheets-helper");
const { getSheetsApiAsync } = require("./sheetsApiPromise");
const { findGapsForUAM, getCompanyUamsWithMetadata } = require("../utility-account-meters/utility-account-meter-model");
const { applyDefaultFilters } = require("./spreadsheet-helpers");
const writeSqlToGoogleSheet = require("./helpers/write-sql-to-google-sheet");
const {sleep} = require("../helpers/appHelpers")

const companies = [
  {
    name: "Highland",
    companyId: 2781,
    sheetId: '1q0xzJea_5YWXbXql7YUkoHYZ2cftmpUirToG67z-hFM'
  },
  {
    name: "Ruyle",
    companyId: 2805,
    sheetId: '1ZQLDIsnbeAceTBjFyceGCUGj47u15GOplqbU5VZ6YM8'
  },
  {
    name: "Alpha",
    companyId: 2806,
    sheetId: '15WDV2Xb4u7T3CqSVFh_bB8trdEss2TIFLBEgkMNeMXA'
  }
];

async function processCompany(api, company) {
  try {
    const rows = await getCompanyUamsWithMetadata(company.companyId, ["Active", "Onboarding"]);

    for (let row of rows) {
      const gaps = await findGapsForUAM(row.uam_id);
      row["Data Gaps"] = gaps.map(g => g.map(d => d.toLocaleString()).join("-")).join(", ");
    }

    const sheetData = [Object.keys(rows[0])]; // property names as headers
    const numberOfColumns = sheetData[0].length;
    
    for (let row of rows) {
      row = Object.values(row).map(v => v === null ? "" : v);
      
      for (let i in row) {
        const cell = row[i];
        if (Object.prototype.toString.call(cell) === "[object Date]") {
          row[i] = moment(cell).format("L");
        }
      }
      sheetData.push(row); // property values each row
    }
    
    const rowCount = sheetData.length;
    await Spreadsheet.promises.updateValues(api, company.sheetId, {
      range: `'Gaps'!A1:${numToSSColumn(numberOfColumns)}${rowCount}`,
      rows: sheetData
    });
    await sleep(10000)

    const accountAccessSql = `
            SELECT DISTINCT 
        ua.id,
        uc.name, 
        ua.acct_num, 
        ua.latest_invoice_date, 
        REPLACE(ua.delivery_method, 'Invoyage', 'Invoiage') AS delivery_method,
        ua.online_access_url,
        uam.id
      FROM textract_bills AS tb
      JOIN utility_accounts AS ua ON ua.id = tb.utility_account_id
      JOIN utility_companies AS uc ON uc.id = ua.utility_company_id
      JOIN utility_account_meters AS uam on uam.utility_account_id = ua.id
      JOIN utility_meters AS um ON uam.utility_meter_id = um.id
      JOIN energy_types AS et ON et.id = um.energy_type_id
      WHERE tb.company_id = ${company.companyId}
      AND uam.status NOT IN ("Inactive", "Delete")
      AND et.id NOT IN (9,10) -- exclude potable and sewer
      GROUP BY ua.id
      
      UNION
      
      SELECT DISTINCT
       ua.id,
       uc.name,
       ua.acct_num,
       ua.latest_invoice_date,
       REPLACE(ua.delivery_method, 'Invoyage', 'Invoiage') AS delivery_method,
       ua.online_access_url,
       uam.id
      FROM utility_account_meters AS uam
      JOIN utility_accounts       AS ua  ON uam.utility_account_id = ua.id
      JOIN utility_companies      AS uc  ON uc.id = ua.utility_company_id
      JOIN utility_meters         AS um  ON uam.utility_meter_id = um.id
      JOIN energy_types           AS et  ON et.id = um.energy_type_id

      -- 1. The meter must be one that already has a textract bill for company ${company.companyId}
      WHERE um.id IN (
          SELECT DISTINCT um2.id
          FROM textract_bills tb
          JOIN utility_accounts ua2      ON ua2.id = tb.utility_account_id
          JOIN utility_account_meters uam2 ON uam2.utility_account_id = ua2.id
          JOIN utility_meters um2       ON uam2.utility_meter_id = um2.id
          WHERE tb.company_id = ${company.companyId}
      )

      -- 2. The ACCOUNT must NOT already have ANY textract bill for company ${company.companyId}
      AND NOT EXISTS (
          SELECT 1
          FROM textract_bills tb2
          WHERE tb2.utility_account_id = ua.id
            AND tb2.company_id = ${company.companyId}
      )

      -- 3. Existing filters
      AND uam.status NOT IN ('Inactive', 'Delete')
      AND et.id NOT IN (9,10);     
    `;
    
    await writeSqlToGoogleSheet(accountAccessSql, company.sheetId, "Account Access");
    await applyDefaultFilters(company.sheetId);
    
    console.log(`Successfully processed data for ${company.name}`);
  } catch (e) {
    console.error(`Error processing ${company.name}:`, e);
    throw e;
  }
}

async function main() {
  try {
    const api = await getSheetsApiAsync();
    
    for (const company of companies) {
      await processCompany(api, company);
    }
    
    console.log("All companies processed successfully");
    process.exit();
  } catch (e) {
    console.error("Fatal error:", e);
    process.exit(1);
  }
}

main();