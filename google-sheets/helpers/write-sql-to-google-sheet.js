require("dotenv").config();

const db = require("../../data/dw-config");
const moment = require("moment");
const Spreadsheet = require("../spreadsheet-model");
const { numToSSColumn } = require("../../helpers/sheets-helper");
const { getSheetsApiAsync } = require("../sheetsApiPromise");
const { applyDefaultFilters } = require("../spreadsheet-helpers");

async function writeSqlToGoogleSheet(sql, sheetId, sheetName = "", padding = 0) {
  try {
    const api = await getSheetsApiAsync();

    const results = await db.raw(sql);
    const rows = results[0];

    console.log(rows);

    const sheetData = [];

    for (let row of rows) {
      row = Object.values(row).map((v) => (v === null ? "" : v));

      for (let i in row) {
        const cell = row[i];
        if (Object.prototype.toString.call(cell) == "[object Date]") {
          row[i] = moment(cell).format("L");
        }
      }

      sheetData.push(row);
    }

    if (!rows[0]) return;

    sheetData.unshift(Object.keys(rows[0]));

    const numberOfColumns = sheetData[0].length;

    if (padding > 0) {
      for (let i = 0; i < padding; i++) {
        sheetData.push(new Array(numberOfColumns).fill(""));
      }
    }

    const rowCount = sheetData.length;

    // Determine the target sheet name
    const actualSheetName = sheetName || "Sheet1";
    
    // Properly quote sheet name for ranges with spaces
    const quotedSheetName = actualSheetName.includes(" ") ? `'${actualSheetName}'` : actualSheetName;
    const targetRange = `${quotedSheetName}!A1:${numToSSColumn(numberOfColumns)}${rowCount}`;

    console.log(`Target range: ${targetRange}`);

    // Check if the sheet exists; create if not
    try {
      const ss = await api.spreadsheets.get({
        spreadsheetId: sheetId,
        fields: "sheets(properties(title))",
      });
      
      const sheetExists = ss.data.sheets.some(
        (s) => s.properties.title === actualSheetName
      );

      if (!sheetExists) {
        console.log(`Sheet "${actualSheetName}" does not exist. Creating...`);
        
        // Create the sheet with proper parameter name
        const result = await Spreadsheet.promises.addSheet(api, sheetId, { 
          name: actualSheetName // Fixed: was incorrectly 'name' instead of 'name'
        });
        
        console.log(`Sheet creation result:`, result);
        
        // Verify creation by fetching sheets again
        const verifySs = await api.spreadsheets.get({
          spreadsheetId: sheetId,
          fields: "sheets(properties(title))",
        });
        
        const sheetNowExists = verifySs.data.sheets.some(
          (s) => s.properties.title === actualSheetName
        );
        
        if (!sheetNowExists) {
          throw new Error(`Failed to create sheet "${actualSheetName}"`);
        }
        
        console.log(`Sheet "${actualSheetName}" successfully created.`);
      } else {
        console.log(`Sheet "${actualSheetName}" already exists.`);
      }
    } catch (sheetCheckError) {
      console.error(`Error checking/creating sheet:`, sheetCheckError);
      throw sheetCheckError;
    }

    // Write data to the sheet
    try {
      console.log(`Writing ${sheetData.length} rows to range: ${targetRange}`);
      await Spreadsheet.promises.updateValues(api, sheetId, {
        range: targetRange,
        rows: sheetData,
        valueInputOption: "USER_ENTERED",
      });
      console.log("Data successfully written to sheet.");
    } catch (writeError) {
      console.error(`Error writing to sheet:`, writeError);
      throw writeError;
    }

    // Apply filters and banding
    try {
      await applyDefaultFilters(sheetId);
      console.log("Filters and banding applied successfully.");
    } catch (filterError) {
      console.error(`Error applying filters/banding:`, filterError);
      // Don't throw here - data write succeeded, filters are secondary
    }

  } catch (e) {
    console.error(`Fatal error in writeSqlToGoogleSheet:`, e);
    throw e; // Re-throw to allow caller to handle
  }
}

module.exports = writeSqlToGoogleSheet;