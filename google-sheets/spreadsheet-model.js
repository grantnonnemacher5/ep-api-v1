const axios = require("axios")

const baseUrl = "https://sheets.googleapis.com/v4/spreadsheets"

const keyString = `?key=${process.env.SHEETS_API_KEY}`

const title = "New Sheet 1"

const resource = {
  properties: {
    title,
  },
};

function create(sheetsApi, params) {
    sheetsApi.spreadsheets.create({
        resource,
        fields: "spreadsheetId"
    }, (err, {data}) => {
        if (err) console.log(err)
        console.log(`Spreadsheet ID: ${data.spreadsheetId}`);
        return data.spreadsheetId
    });
}

function get(sheetsApi, spreadsheetId) {
  return sheetsApi.spreadsheets.get({spreadsheetId}, (err, response) => {
    if (err) {
      console.log(err);
    } else {
      console.log(response)
      console.log(response.data.sheets)
    }
  })
}

function addSheet(sheetsApi, spreadsheetId, params={}) {
  const request = {
    "spreadsheetId": spreadsheetId,
    "resource": {
        "requests": [{
           "addSheet": {
                // Add properties for the new sheet
                "properties": {
                  "title": params.name || `${Date.now()}`
                }
            }
        }]
    }
  }
  sheetsApi.spreadsheets.batchUpdate(request, (err, response) => {
    if (err) {
      console.log(err)
    } else {
      console.log(response)
    }
  });
};

function append(sheetsApi, spreadsheetId, params={}) {
  // params = {
  //   range: "A1:C2",
  //   rows: params.rows || []
  // }
  const range = params.range
  let values = params.rows
  const resource = {
    values,
  };
  sheetsApi.spreadsheets.values.append({
    spreadsheetId,
    range,
    valueInputOption: "RAW",
    insertDataOption: "OVERWRITE",
    resource,
  }, (err, result) => {
    if (err) {
      // Handle error
      console.log(err);
    } else {
      console.log(result.data)
      console.log(result.data.updatedCells, 'cells updated.');
    }
  });
    // do ajax    
}


function updateValues(sheetsApi, spreadsheetId, params={}) {
  const range = params.range
  let values = params.rows
  const resource = {
    values,
  };
  sheetsApi.spreadsheets.values.update({
    spreadsheetId,
    range,
    valueInputOption: "RAW",
    resource,
  }, (err, result) => {
    if (err) {
      // Handle error
      console.log(err);
      process.exit();
    } else {
      console.log(result.data)
      console.log(result.data.updatedCells, 'cells updated.');
      process.exit();
    }
  });
    // do ajax    
}

const promises = {
  create: function(sheetsApi) {
    return new Promise(resolve => {
      sheetsApi.spreadsheets.create({
        resource,
        fields: "spreadsheetId"
      }, (err, {data}) => {
        if (err) console.log(err)
        console.log(`Spreadsheet ID: ${data.spreadsheetId}`);
        resolve(data.spreadsheetId)
      });
    })
  },
  get: function get(sheetsApi, spreadsheetId) {
    return new Promise(resolve => {
      sheetsApi.spreadsheets.get({spreadsheetId}, (err, response) => {
        if (err) {
          console.log(err);
        } else {
          console.log(response)
          resolve(response.data.sheets)
        }
      })
    })
  },
  updateValues: function(sheetsApi, spreadsheetId, params={}) {
    return new Promise((resolve, reject) => {

      const range = params.range
      let values = params.rows
      const resource = {
        values,
      };
      sheetsApi.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: params.valueInputOption || "RAW",
        resource,
      }, (err, result) => {
        if (err) {
          // Handle error
          console.log(err);
          return reject(err);
        } else {
          console.log(result.data)
          console.log(result.data.updatedCells, 'cells updated.');
          resolve(result.data)
        }
      });
    })
  },
  addSheet: function(sheetsApi, spreadsheetId, params = {}) {
    return new Promise(async (resolve, reject) => {
      const sheetTitle = params.name || `${Date.now()}`;
      
      const request = {
        spreadsheetId: spreadsheetId,
        resource: {
          requests: [{
            addSheet: {
              properties: {
                title: sheetTitle
              }
            }
          }]
        }
      };
  
      try {
        const response = await sheetsApi.spreadsheets.batchUpdate(request);
        console.log(`Successfully created sheet "${sheetTitle}" with response:`, response.data);
        resolve({
          success: true,
          sheetId: sheetTitle,
          response: response.data
        });
      } catch (err) {
        console.error(`Error creating sheet "${sheetTitle}":`, err);
        reject({
          success: false,
          error: err,
          sheetId: sheetTitle
        });
      }
    });
  },
  setFilter: function(sheetsApi, spreadsheetId, params={}) {
    return new Promise( async (resolve, reject) => {

      const request = {
        spreadsheetId,  
        resource: {
          requests: [{
            "setBasicFilter": {
              "filter": params.filterSettings
            }   
          }],  
        }
      }  
      
    
      try {
        const response = (await sheetsApi.spreadsheets.batchUpdate(request)).data;
        // TODO: Change code below to process the `response` object:
        resolve(response)
      } catch (err) {
        console.error(err);
        reject(err)
      }
    })
  },
  clearFilter: function(sheetsApi, spreadsheetId, params={}) {
    return new Promise( async (resolve, reject) => {

      const request = {
        spreadsheetId,  // TODO: Update placeholder value.
        resource: {
          requests: [{
            "clearBasicFilter": params.filterSettings,
          }],  
        }
      }  
      
    
      try {
        const response = (await sheetsApi.spreadsheets.batchUpdate(request)).data;
        // TODO: Change code below to process the `response` object:
        resolve(response)
      } catch (err) {
        console.error(err);
        reject(err)
      }
    })
  },
  updateBanding: function(sheetsApi, spreadsheetId, updateParams) {
    return new Promise(async (resolve, reject) => {
      if (!updateParams || !updateParams.bandedRangeId) {
        return reject(new Error("Invalid updateBanding parameters"));
      }
  
      const request = {
        spreadsheetId,
        resource: {
          requests: [{
            updateBanding: updateParams, // Accept full update parameters
          }],
        },
      };
  
      try {
        const response = (await sheetsApi.spreadsheets.batchUpdate(request)).data;
        console.log("✓ Banded range updated successfully:", response);
        resolve(response);
      } catch (err) {
        console.error("✗ Error updating banded range:", err.response?.data || err.message);
        reject(err);
      }
    });
  },
  addBanding: function(sheetsApi, spreadsheetId, bandedRange) {
    return new Promise(async (resolve, reject) => {
      if (!bandedRange || !bandedRange.range) {
        return reject(new Error("Invalid bandedRange parameter: range is required"));
      }
  
      // Ensure rowProperties exists - this is required for the request to be valid
      if (!bandedRange.rowProperties && !bandedRange.columnProperties) {
        return reject(new Error("Invalid bandedRange parameter: At least one of rowProperties or columnProperties must be specified"));
      }
  
      const request = {
        spreadsheetId,
        resource: {
          requests: [{
            addBanding: {
              bandedRange: {
                ...bandedRange, // Spread the bandedRange object
                // Ensure rowProperties is always present for row-based banding
                rowProperties: bandedRange.rowProperties || {
                  firstBandColor: {
                    red: 1.0,
                    green: 1.0,
                    blue: 1.0,
                  },
                  secondBandColor: {
                    red: 1.0,
                    green: 1.0,
                    blue: 1.0,
                  },
                },
              },
            },
          }],
        },
      };
  
      console.log("addBanding request structure:", JSON.stringify(request, null, 2));
  
      try {
        const response = (await sheetsApi.spreadsheets.batchUpdate(request)).data;
        console.log("✓ Banded range added successfully:", response);
        resolve(response);
      } catch (err) {
        console.error("✗ Error adding banded range:", err.response?.data || err.message);
        reject(err);
      }
    });
  },
  deleteBanding: function(sheetsApi, spreadsheetId, bandedRangeId) {
    return new Promise(async (resolve, reject) => {
      const request = {
        spreadsheetId,
        resource: {
          requests: [{
            deleteBanding: {
              bandedRangeId: bandedRangeId,
            },
          }],
        },
      };
  
      try {
        const response = (await sheetsApi.spreadsheets.batchUpdate(request)).data;
        console.log(`Deleted banded range ${bandedRangeId}`);
        resolve(response);
      } catch (err) {
        console.error(`Error deleting banded range ${bandedRangeId}:`, err);
        reject(err);
      }
    });
  },
  
}



module.exports = {
    create,
    updateValues,
    get,
    addSheet,
    append,
    promises
}