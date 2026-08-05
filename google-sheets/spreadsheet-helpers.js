const { getSheetsApiAsync } = require("./sheetsApiPromise");
const Spreadsheet = require("./spreadsheet-model");

async function applyDefaultFilters(sheetId) {
  const api = await getSheetsApiAsync();
  const sheetQuery = { spreadsheetId: sheetId };
  const ss = await api.spreadsheets.get(sheetQuery);
  const { sheets } = ss.data;

  console.log(`Applying filters and styling to ${sheets.length} sheet(s)`);

  for (let sheetToUpdate of sheets) {
    const sheetIdNum = sheetToUpdate.properties.sheetId;
    const { rowCount, columnCount } = sheetToUpdate.properties.gridProperties;
    const sheetTitle = sheetToUpdate.properties.title;
    
    console.log(`\n--- Processing sheet: "${sheetTitle}" ---`);
    console.log(`Sheet ID: ${sheetIdNum}, Rows: ${rowCount}, Columns: ${columnCount}`);

    const fullRange = {
      sheetId: sheetIdNum,
      startRowIndex: 0,
      endRowIndex: rowCount,
      startColumnIndex: 0,
      endColumnIndex: columnCount,
    };

    const dataRange = {
      sheetId: sheetIdNum,
      startRowIndex: 1, // Start from row 1 (skip header)
      endRowIndex: Math.max(rowCount, 2), // Ensure at least 2 rows for banding
      startColumnIndex: 0,
      endColumnIndex: columnCount,
    };

    const filterSettings = {
      sheetId: sheetIdNum,
    };

    const setFilterSettings = {
      range: fullRange,
    };

    // Apply filters
    try {
      console.log("Applying filters...");
      await Spreadsheet.promises.clearFilter(api, sheetId, { filterSettings });
      await Spreadsheet.promises.setFilter(api, sheetId, { filterSettings: setFilterSettings });
      console.log("✓ Filters applied successfully");
    } catch (filterError) {
      console.error("✗ Error applying filters:", filterError.message);
    }

    // Handle row styling: Clear existing banding, then apply new styling
    try {
      console.log("Processing row styling...");
      
      // Check for existing banded ranges
      const existingBanding = sheetToUpdate.bandedRanges && sheetToUpdate.bandedRanges.length > 0;
      if (existingBanding) {
        console.log(`Found ${sheetToUpdate.bandedRanges.length} existing banded range(s)`);
      }

      // Step 1: Clear existing banded ranges if they exist
      if (existingBanding) {
        try {
          await clearExistingBandedRanges(api, sheetId, sheetToUpdate.bandedRanges);
          console.log("✓ Existing banded ranges cleared");
        } catch (clearError) {
          console.error("✗ Error clearing banded ranges:", clearError.message);
          // Continue anyway - we'll try to add new banding
        }
      } else {
        console.log("No existing banded ranges to clear");
      }

      // Step 2: Apply header styling (row 0)
      if (rowCount > 0) {
        try {
          await applyHeaderStyling(api, sheetId, sheetIdNum, columnCount);
          console.log("✓ Header styling applied");
        } catch (headerError) {
          console.error("✗ Error applying header styling:", headerError.message);
        }
      }

      // Step 3: Apply new banded range to data rows (row 1+)
      if (rowCount > 1) {
        try {
          console.log("Creating and applying banded range...");
          const defaultBandedRange = createDefaultBandedRange(dataRange);
          console.log("Banded range object:", JSON.stringify(defaultBandedRange, null, 2));
          
          // Pass the bandedRange object directly to addBanding
          await Spreadsheet.promises.addBanding(api, sheetId, defaultBandedRange);
          console.log("✓ New banded range applied to data rows");
        } catch (bandingError) {
          console.error("✗ Error applying banded range:", bandingError.message);
          console.error("Full banding error:", bandingError.response?.data || bandingError);
        }
      } else {
        console.log("No data rows to apply banding (only header exists)");
      }

    } catch (stylingError) {
      console.error(`✗ General error processing styling for "${sheetTitle}":`, stylingError.message);
    }

    console.log(`Completed processing sheet: "${sheetTitle}"\n`);
  }
}

function createDefaultBandedRange(dataRange) {
  return {
    range: dataRange,
    rowProperties: {
      firstBandColor: {
        red: 1.0,
        green: 1.0,
        blue: 1.0,
      }, // White (#ffffff)
      secondBandColor: {
        red: 0.90980392,  // #e8f0fe: R = 232/255 ≈ 0.9098
        green: 0.94117647, // #e8f0fe: G = 240/255 ≈ 0.9412
        blue: 0.99607843,  // #e8f0fe: B = 254/255 ≈ 0.9961
      }, // Light blue (#e8f0fe)
    },
  };
}

async function clearExistingBandedRanges(api, spreadsheetId, bandedRanges) {
  // Create batch delete requests for all existing banded ranges
  const requests = bandedRanges.map((bandedRange) => ({
    deleteBanding: {
      bandedRangeId: bandedRange.bandedRangeId,
    },
  }));

  const batchUpdateRequest = {
    spreadsheetId,
    resource: {
      requests,
    },
  };

  console.log(`Clearing ${bandedRanges.length} banded range(s)...`);
  
  try {
    const response = await api.spreadsheets.batchUpdate(batchUpdateRequest);
    console.log(`Batch delete response:`, response.data);
  } catch (error) {
    console.error("Raw API error clearing banded ranges:", error.response?.data || error.message);
    throw new Error(`Failed to clear banded ranges: ${error.message}`);
  }
}

async function applyHeaderStyling(api, spreadsheetId, sheetId, columnCount) {
  const requests = [
    {
      repeatCell: {
        range: {
          sheetId: sheetId,
          startRowIndex: 0, // Header row
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: columnCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: {
              red: 0.35686275,   // #5b95f9: R = 91/255 ≈ 0.3569
              green: 0.58431373, // #5b95f9: G = 149/255 ≈ 0.5843
              blue: 0.97647059,  // #5b95f9: B = 249/255 ≈ 0.9765
            },
            textFormat: {
              foregroundColor: {
                red: 1.0,
                green: 1.0,
                blue: 1.0,
              }, // White text
              bold: true,
              fontSize: 11,
            },
            horizontalAlignment: "CENTER",
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat)",
      },
    },
  ];

  const batchUpdateRequest = {
    spreadsheetId,
    resource: {
      requests,
    },
  };

  try {
    const response = await api.spreadsheets.batchUpdate(batchUpdateRequest);
    return response.data;
  } catch (error) {
    console.error("Header styling error details:", error.response?.data || error.message);
    throw new Error(`Failed to apply header styling: ${error.message}`);
  }
}

module.exports = {
  applyDefaultFilters,
  applyHeaderStyling,
  clearExistingBandedRanges,
  createDefaultBandedRange,
};