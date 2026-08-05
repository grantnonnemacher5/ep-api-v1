require("dotenv").config();

const db = require("../data/dw-config");
const moment = require("moment");
const Spreadsheet = require("./spreadsheet-model");
const deliveries = require("../companies/deliveries");
const { numToSSColumn } = require("../helpers/sheets-helper");
const {getSheetsApiAsync} = require("./sheetsApiPromise");
const { applyDefaultFilters } = require("./spreadsheet-helpers");
const { sleep } = require("../helpers/appHelpers");

const delayAmountInMs = 60000; // be safe about rate limiting

async function processDeliveryData(api, sheetId, delivery) {
  try {
    console.log(`Generating Delivery: ${delivery.name}`);
    console.log(`Executing Query: ${delivery.name}`);

    if (delivery.sql) {
      const query = db.raw(delivery.sql)

      console.log("executing...", query.toString())
    }

    const results = delivery.sql ? await db.raw(delivery.sql).timeout(2000000, { cancel: true }) : [await delivery.cb()]
    console.log(`Query Complete for: ${delivery.name}`);
    
    if (!results || !results[0] || !results[0].length) {
      console.log(`No results found for: ${delivery.name}. Skipping update.`);
      return false; // Indicate no data was processed
    }

    const rows = results[0]
    const sheetData = [];

    // Process each row
    for (let row of rows) {
      // Convert null values to empty strings
      row = Object.values(row).map((v) => (v === null ? "" : v));
      
      // Format date values
      for (let i in row) {
        const cell = row[i];
        if (Object.prototype.toString.call(cell) == "[object Date]") {
          row[i] = moment(cell).format("L");
        }
      }
      
      sheetData.push(row);
    }

    if (sheetData.length === 0) {
      console.log(`No valid data rows after processing for: ${delivery.name}. Skipping update.`);
      return false;
    }

    // Add headers as first row
    sheetData.unshift(Object.keys(rows[0]));
    const numberOfColumns = sheetData[0].length;
    const rowCount = sheetData.length;

    // Prepare sheet options with defaults
    const sheetOptions = {
      ...delivery.sheetOptions,
      valueInputOption: "USER_ENTERED", // Default to USER_ENTERED for proper formatting
    };

    // Handle sheet creation if it doesn't exist
    const actualSheetName = delivery.name;
    const quotedSheetName = actualSheetName.includes(" ") ? `'${actualSheetName}'` : actualSheetName;
    const targetRange = `${quotedSheetName}!A1:${numToSSColumn(numberOfColumns)}${rowCount}`;

    console.log(`Target range: ${targetRange}`);

    // Check if sheet exists, create if not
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
        
        const result = await Spreadsheet.promises.addSheet(api, sheetId, { 
          name: actualSheetName 
        });
        
        console.log(`Sheet creation result:`, result);
        
        // Verify creation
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
      console.error(`Error checking/creating sheet "${actualSheetName}":`, sheetCheckError);
      throw sheetCheckError;
    }

    // Write data to sheet
    try {
      console.log(`Writing ${rowCount} rows to range: ${targetRange}`);
      await Spreadsheet.promises.updateValues(api, sheetId, {
        range: targetRange,
        rows: sheetData,
        ...sheetOptions,
      });
      console.log(`Data successfully written for: ${delivery.name}`);
      return true; // Success
    } catch (writeError) {
      console.error(`Error writing data for "${delivery.name}":`, writeError);
      throw writeError;
    }

  } catch (error) {
    console.error(`Error processing delivery "${delivery.name}":`, error);
    throw error; // Re-throw to be handled by caller
  }
}

async function applyFiltersToAllSheets(api, sheetId) {
  try {
    console.log(`Applying filters and banding to spreadsheet: ${sheetId}`);
    await applyDefaultFilters(sheetId);
    console.log("Filters and banding applied successfully to all sheets.");
  } catch (filterError) {
    console.error("Error applying filters/banding:", filterError);
    // Don't fail the entire operation - filters are secondary to data writing
  }
}

async function processCompanyDeliveries(companyId, deliveryItems, sheetId) {
  console.log(`\n=== Processing Deliveries for Company ${companyId} ===`);
  console.log(`Using Spreadsheet ID: ${sheetId}`);

  const api = await getSheetsApiAsync();
  
  let successfulDeliveries = 0;
  let totalDeliveries = deliveryItems.length;
  
  for (let i = 0; i < deliveryItems.length; i++) {
    const delivery = deliveryItems[i];
    
    try {
      delivery.sheetOptions = delivery.sheetOptions || {};
      
      const success = await processDeliveryData(api, sheetId, delivery);
      if (success) {
        successfulDeliveries++;
      }
      
      console.log(`Progress: ${i + 1}/${totalDeliveries} deliveries processed`);
      
    } catch (deliveryError) {
      console.error(`Failed to process delivery "${delivery.name}":`, deliveryError.message);
      // Continue with next delivery instead of failing entire company
    }
  }
  
  console.log(`\nCompany ${companyId} Summary:`);
  console.log(`- Total deliveries: ${totalDeliveries}`);
  console.log(`- Successful: ${successfulDeliveries}`);
  console.log(`- Failed: ${totalDeliveries - successfulDeliveries}`);
  
  return successfulDeliveries > 0; // Return true if at least one delivery succeeded
}

async function main() {
  try {
    // Configure company IDs - adjust as needed
    const companyIds = process.argv[2] ? process.argv.slice(2) : Object.keys(deliveries).filter(k => k != 513 && k != 2139 && k != 'default');
    // let companyIds = [];
    
    console.log(`Starting batch delivery processing for ${companyIds.length} company(s)`);
    console.log(`Companies: ${companyIds.join(", ")}`);
    
    const api = await getSheetsApiAsync();
    console.log("Google Sheets API initialized successfully");
    
    let successfulCompanies = 0;
    let totalCompanies = companyIds.length;
    
    for (let i = 0; i < companyIds.length; i++) {
      if (i) await sleep(delayAmountInMs)
      const companyId = companyIds[i];
      
      try {
        console.log(`\n--- Processing Company ${companyId} (${i + 1}/${totalCompanies}) ---`);
        
        const deliveryItems = deliveries[companyId];
        if (!deliveryItems || !Array.isArray(deliveryItems) || deliveryItems.length === 0) {
          console.log(`No delivery items found for company ${companyId}. Skipping.`);
          continue;
        }
        
        const sheetIdEntry = deliveryItems.find(d => d.sheetId);
        const sheetId = sheetIdEntry ? sheetIdEntry.sheetId : null;
        
        if (!sheetId) {
          console.log(`No sheetId found for company ${companyId}. Skipping.`);
          continue;
        }
        
        const companySuccess = await processCompanyDeliveries(companyId, deliveryItems, sheetId);
        if (companySuccess) {
          successfulCompanies++;
          
          // Apply filters to all sheets after successful data writes
          await applyFiltersToAllSheets(api, sheetId);
        }
        
      } catch (companyError) {
        console.error(`Fatal error processing company ${companyId}:`, companyError);
        // Continue with next company
      }
    }
    
    console.log(`\n=== BESPOKE BATCH PROCESSING COMPLETE ===`);
    console.log(`Summary:`);
    console.log(`- Total companies processed: ${totalCompanies}`);
    console.log(`- Successful companies: ${successfulCompanies}`);
    console.log(`- Failed companies: ${totalCompanies - successfulCompanies}`);

    
    let companiesWithDefaultSheets = await db("companies").whereNotNull("google_sheet_id").whereNotIn("id", [...companyIds, 513]).where({status: "Active"})
    // let companiesWithDefaultSheets = await db("companies").whereNotNull("google_sheet_id").where("id", 3219).where({status: "Active"})

    totalCompanies = totalCompanies + companiesWithDefaultSheets.length;

    for (let i = 0; i < companiesWithDefaultSheets.length; i++) {
      const company = companiesWithDefaultSheets[i];
      if (i) await sleep(delayAmountInMs)
      const companyId = company.id
      
      try {
        console.log(`\n--- Processing Company ${companyId} (${i + 1}/${totalCompanies}) ---`);
        
        const deliveryItems = deliveries.default({
          property_group_id: company.property_group_id,
          google_sheet_id: company.google_sheet_id
        });

        if (!deliveryItems || !Array.isArray(deliveryItems) || deliveryItems.length === 0) {
          console.log(`No delivery items found for company ${companyId}. Skipping.`);
          continue;
        }
        
        const sheetIdEntry = deliveryItems.find(d => d.sheetId);
        const sheetId = sheetIdEntry ? sheetIdEntry.sheetId : null;
        
        if (!sheetId) {
          console.log(`No sheetId found for company ${companyId}. Skipping.`);
          continue;
        }
        
        const companySuccess = await processCompanyDeliveries(companyId, deliveryItems, sheetId);
        if (companySuccess) {
          successfulCompanies++;
          
          // Apply filters to all sheets after successful data writes
          await applyFiltersToAllSheets(api, sheetId);
        }
        
      } catch (companyError) {
        console.error(`Fatal error processing company ${companyId}:`, companyError);
        // Continue with next company
      }
    }

    console.log(`\n=== ALL COMPANY BATCH PROCESSING COMPLETE ===`);
    console.log(`Summary:`);
    console.log(`- Total companies processed: ${totalCompanies}`);
    console.log(`- Successful companies: ${successfulCompanies}`);
    console.log(`- Failed companies: ${totalCompanies - successfulCompanies}`);
    
    if (successfulCompanies === 0) {
      console.error("No companies were processed successfully. Please check your configuration.");
      process.exit(1);
    } else {
      console.log("Batch processing completed successfully.");
      process.exit(0);
    }
    
  } catch (error) {
    console.error("Fatal error in main execution:", error);
    process.exit(1);
  }
}

// Ensure proper async execution
if (require.main === module) {
  main().catch(error => {
    console.error("Unhandled error in main:", error);
    process.exit(1);
  });
}

module.exports = { main, processDeliveryData, processCompanyDeliveries };
