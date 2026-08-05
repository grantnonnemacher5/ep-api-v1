require("dotenv").config()
const AWS = require("aws-sdk")
const db = require("../data/db-config")
const Configuration = require("./configurations-model")
const {saveNewBill} = require("./textract-bills-model")
const Queries = require("./queries-model")
const Tables = require("./tables-model")
const Expense = require("./expense-model")
const TextractBill = require("./textract-bills-model")
const OpenAI = require("../openai/openai-model")
const GPTBill = require("../openai/extracted_data/bill-model")
const s3Helpers = require("./s3-helpers")
const fs = require("fs")
const axios = require("axios")
const asyncHelpers = require("../helpers/async-helpers")
const {sleep} = require("../helpers/appHelpers")
const {arrayUniq} = require("../helpers/arrayHelpers")
const {EXCLUDED_UTILITY_COMPANY_IDS} = require("./textract-constants")
const UtilityCompany = require("../admin/utility-companies/utility-companies-model")
const {parseRawDataToHTML, improveHtml} = require("./raw-output-model")
const {applyTemplateData} = require("../openai/template-utils")
const {uploadTextractRawData} = require("../file_upload/s3-upload")
const getSignedUrl = require("../file_upload/s3-download")
const { findMatchingUam } = require('./shared/uamMatching');
const s3 = require("../s3/client")
const async = require('async');
const {getTextractConfig} = require("./textract-config-helpers")
const { getTimestamps } = require("../helpers/timeHelpers")

const textract  = new AWS.Textract({
  accessKeyId: process.env.S3_ACCESS_KEY_ID,
  secretAccessKey: process.env.S3_SECRET_KEY,
  signatureVersion: 'v4',
  region: 'us-east-2'
})

const billQueue = async.queue(async (task) => {
  const filterKey = JSON.stringify(task.filter);
  try {
    await processBill(task.filter, task.options);
  } catch (e) {
    console.log("Error in queue task:", e);
  } finally {
    // Ensure the key is deleted from the set after processing is complete
    queuedBills.delete(filterKey);
  }
}, 1);

const queuedBills = new Set();

function analyze(params) {
  return new Promise((resolve, reject) => {

    textract.analyzeDocument(params, function (err, analyzeResponse) {
      if (err) reject({err, stack: err.stack}); // an error occurred
      else resolve(analyzeResponse); 
    });
  })
}

function analyzeExpense(params) {
  return new Promise((resolve, reject) => {

    textract.analyzeExpense(params, function (err, analyzeResponse) {
      if (err) reject({err, stack: err.stack}); // an error occurred
      else resolve(analyzeResponse); 
    });
  })
}

async function startDocumentAnalysis(params) {
  return new Promise((resolve, reject) => {
      textract.startDocumentAnalysis(params, (err, data) => {
          if (err) reject(err);
          else resolve(data.JobId);
      });
  });
}
async function startExpenseAnalysis(params) {
  return new Promise((resolve, reject) => {
      textract.startExpenseAnalysis(params, (err, data) => {
          if (err) reject(err);
          else resolve(data.JobId);
      });
  });
}

async function getExpenseAnalysis(jobId) {
  const params = {
      JobId: jobId
  };

  return new Promise((resolve, reject) => {
      textract.getExpenseAnalysis(params, (err, data) => {
          if (err) reject(err);
          else resolve(data);
      });
  });
}

async function findUtilityAccount(params, S3Object) {
  if (!params.inferAcctNum) {
    return null;
  }

  const acctNum = extractAcctNumFromKey(S3Object.Name);
  
  console.log("Attempting to get details for:", acctNum);
  
  // First attempt: exact match
  let query = db("utility_accounts as ua")
    .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
    .whereIn("ua.status", ["Active"])
    .select("ua.*", "uc.name as utility_company_name");

  if (params.utility_company_id) {
    query = query.where("ua.utility_company_id", params.utility_company_id);
  } else {
    query = query.where("utility_company_id", "not in", EXCLUDED_UTILITY_COMPANY_IDS);
  }

  query = query.whereRaw(
    "REPLACE(REPLACE(REPLACE(REPLACE(acct_num, ' ', ''), '-', ''), '.', ''), '/', '') = ?",
    acctNum.replace(/\s|-|\.|\//g, '')
  );

  let foundAccount = await query.first();

  // Second attempt: partial match if no exact match found
  if (!foundAccount) {
    query = db("utility_accounts as ua")
      .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
      .whereIn("ua.status", ["Active"])
      .select("ua.*", "uc.name as utility_company_name");

    if (params.utility_company_id) {
      query = query.where("ua.utility_company_id", params.utility_company_id);
    } else {
      query = query.where("utility_company_id", "not in", EXCLUDED_UTILITY_COMPANY_IDS);
    }

    query = query.whereRaw(
      "REPLACE(REPLACE(REPLACE(REPLACE(acct_num, ' ', ''), '-', ''), '.', ''), '/', '') LIKE ?",
      `%${acctNum.replace(/\s|-|\.|\//g, '')}%`
    );

    foundAccount = await query.first();
  }

  return foundAccount;
}

async function fetchAccountDetails(S3Object, params) {
  if (params.inferAcctNum) {
    const acctNum = extractAcctNumFromKey(S3Object.Name);

    console.log("Attempting to get details for:", acctNum)
    
    let query = db("utility_accounts as ua")
      .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
      .whereIn("ua.status", ["Active"])
      .select("ua.*", "uc.name as utility_company_name");

    if (params.utility_company_id) {
      query = query.where("ua.utility_company_id", params.utility_company_id);
    } else {
      query = query.where("utility_company_id", "not in", EXCLUDED_UTILITY_COMPANY_IDS);
    }

    query = query.whereRaw("REPLACE(REPLACE(REPLACE(REPLACE(acct_num, ' ', ''), '-', ''), '.', ''), '/', '') = ?", acctNum.replace(/\s|-|\.|\//g, ''));

    let foundAccount = await query.first();

    if (!foundAccount) {
      query = db("utility_accounts as ua")
        .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
        .whereIn("ua.status", ["Active"])
        .select("ua.*", "uc.name as utility_company_name");

      if (params.utility_company_id) {
        query = query.where("ua.utility_company_id", params.utility_company_id);
      } else {
        query = query.where("utility_company_id", "not in", EXCLUDED_UTILITY_COMPANY_IDS);
      }

      query = query.whereRaw("REPLACE(REPLACE(REPLACE(REPLACE(acct_num, ' ', ''), '-', ''), '.', ''), '/', '') LIKE ?", `%${acctNum.replace(/\s|-|\.|\//g, '')}%`);

      foundAccount = await query.first();
    }
  
    
    if (foundAccount) {
      params.utility_account_id = foundAccount.id;
      params.acct_num = foundAccount.acct_num;
      params.utility_company_name = foundAccount.utility_company_name;
      params.utility_company_id = foundAccount.utility_company_id;
    }
    else if (params.utility_company_id) {
      const utilityCompany = await db("utility_companies").where({id: params.utility_company_id}).first()
      params.utility_company_name = utilityCompany.name
    }
  } else if (params.utility_account_id) {
    let account = await db("utility_accounts").where({id: params.utility_account_id}).first()
    params.acct_num = account.acct_num
  }

  await fetchInvoiageClientCompanyId(params)
}

async function fetchInvoiageClientCompanyId(params) {
  if (!params?.utility_account_id) return params;

  try {
    // Try fetching company_id from utility_account_meters
    let companyId = await db("utility_account_meters as uam")
      .join("utility_meters as um", "um.id", "uam.utility_meter_id")
      .join("properties as p", "p.id", "um.property_id")
      .where({ utility_account_id: params.utility_account_id })
      .pluck("p.company_id")
      .then(ids => ids[0]);

    // If no company_id, try express_onboardings_utility_accounts
    if (!companyId) {
      companyId = await db("express_onboardings_utility_accounts as eoua")
        .join("utility_accounts as ua", "ua.id", "eoua.utility_account_id")
        .join("express_onboardings as eo", "eo.id", "eoua.express_onboarding_id")
        .where({ "ua.id": params.utility_account_id })
        .pluck("eo.company_id")
        .then(ids => ids[0]);
    }

    // If company_id found, check if the company is an invoiage_user
    if (companyId) {
      const company = await db("companies")
        .where({ id: companyId })
        .first();
      if (company?.invoiage_user) {
        params.company_id = companyId;
      }
    }

    return params;
  } catch (error) {
    console.error("Error fetching company ID:", error);
    throw error; // Or handle based on your needs
  }
}

function excludeTextractQueryForUtility(uc_id, queryObj) {
  const newChargesQueryText = "What are the new charges on this bill?"
  const excludedQueryMap = {
    298: [newChargesQueryText]
  }
  const excludedQueries = excludedQueryMap[uc_id] || []
  return !excludedQueries.includes(queryObj.Text)
}

async function getTextractParams(S3Object, params) {
  const {utility_company_id, utility_account_id} = params;
  const config = await Configuration.metadataConfig();

  config.queryParams = config.queryParams.filter(queryObj => excludeTextractQueryForUtility(utility_company_id, queryObj))

  let companyConfig = utility_company_id
    ? await Configuration.findBy({ utility_company_id })
    : { queryParams: [] };

  companyConfig = companyConfig || { queryParams: [] }

  let allQueries = arrayUniq([...companyConfig.queryParams, ...config.queryParams], ["Text"])

    allQueries = await Promise.all(allQueries.map(async (queryObj) => {
      return {
        ...queryObj,
        Text: await applyTemplateData(queryObj.Text, {utility_account_id})
      }
    }));

    allQueries = allQueries.filter(q => !q.Text.includes("{{")) // remove failed template queries

  return {
    Document: {
      S3Object,
    },
    FeatureTypes: ['QUERIES', 'TABLES'],
    QueriesConfig: { Queries: allQueries },
  };
}

async function processTextractResponse(S3Object, textractParams, savedBill) {
  const analyzeResponse = await asyncAnalyze(textractParams);

  const existingRecord = await s3Helpers.getTextractRawData(savedBill.id)
  if (!existingRecord) {
    await s3Helpers.uploadTextractRawData(savedBill, analyzeResponse)
  }

  const dateTimeNow = new Date().toISOString().replace(/[:\-]|\.\d{3}/g, '');
  // fs.writeFileSync(`./asyncAnalyze-${dateTimeNow}.json`, JSON.stringify(analyzeResponse, null, 2))
  const parsedQueries = Queries.parseFromResponse(analyzeResponse);
  const parsedTables = Tables.parseFromResponse(analyzeResponse);
  const newBill = await TextractBill.applyMetadata(savedBill.id, parsedQueries);
  console.log("Started saving queries", Date.now())
  await Queries.saveTextractQueries({ queries: parsedQueries, s3Key: S3Object.Name });
  console.log("Finished saving queries", Date.now())
  console.log("Started saving tables", Date.now())
  await Tables.saveTextractTables({ tables: parsedTables, s3Key: S3Object.Name });
  console.log("Finished saving tables", Date.now())
  return newBill;
}

async function handleAdditionalProcessing(savedBillId) {
  const billWithNesting = await TextractBill.findByWithNesting({ id: savedBillId });
  const { tables, utility_company_id } = billWithNesting;



  if (utility_company_id) {
    const textractConfig = (await db("textract_configurations")
    .where({ utility_company_id: utility_company_id })
    .first()) || {};
    const rawOCRData = await s3Helpers.getTextractRawData(savedBillId)
    if (rawOCRData && textractConfig.gpt_bill_data_source == 'html') {
      try {
        await parseRawDataToHTML(savedBillId)
        await improveHtml(savedBillId)
      } catch(e) {
        console.log("Error during HTML parsing:", e)
      }
    }
  }
  // get raw data
  // parse to html if needed
  if (tables && utility_company_id) {
    console.log("Parsing data with GPT....")
    const parsedLineItems = await OpenAI.parseBill(billWithNesting);
    await GPTBill.save(parsedLineItems, billWithNesting, {first_parsing: true});

    const promptNotes = await db("invoyage_prompt_notes").where({
      attachable_type: "utility_company",
      attachable_id: billWithNesting.utility_company_id
    }).first()

    // if (promptNotes && promptNotes.second_pass_notes) { // if there is a second pass note, run second pass
    //   const savedBill = await TextractBill.findByWithNesting({id: savedBillId})
    //   const secondPassParsedLineItems = await OpenAI.doSecondPass(savedBill)
    //   await GPTBill.save(secondPassParsedLineItems, savedBill)
    // }

    if (promptNotes && promptNotes.supplementary_ocr_instructions) { // if there is a supplementary pass note, run second pass
      const savedBill = await TextractBill.findByWithNesting({id: savedBillId})
      const supplementaryPassLineItems = await OpenAI.doSupplementaryPass(savedBill)
      await GPTBill.save(supplementaryPassLineItems, savedBill)
    }


  }
}

async function fetchAndApplyMetadata(S3Object, params = {}) {
  await fetchAccountDetails(S3Object, params);

  const textractParams = await getTextractParams(S3Object, params);
  let savedBill = await db("textract_bills").where({ s3_key: S3Object.Name }).first();
  savedBill = savedBill || await saveNewBill(S3Object.Name, params);

  const newBill = await processTextractResponse(S3Object, textractParams, savedBill);

  await handleAdditionalProcessing(savedBill.id);

  return newBill;
}

async function rebuildMetadata(id, params = {}) {
  const savedBill = await db("textract_bills").where({ id }).first();
  if (savedBill.utility_company_id) {
    params.utility_company_id = savedBill.utility_company_id
  }
  if (!savedBill) return;
  const S3Object = { Name: savedBill.s3_key, Bucket: process.env.S3_BUCKET_NAME };
  
  console.log("Running fetchAccountDetails...")
  await fetchAccountDetails(S3Object, params);

  console.log("Getting textract params...")
  const textractParams = await getTextractParams(S3Object, params);
  
  
  console.log("Deleting previous bill data..")

  await db("gpt_html_bills").where({ textract_bill_id: id }).delete();
  await db("textract_bill_tables").where({ textract_bill_id: id }).delete();
  await db("textract_bill_queries").where({ textract_bill_id: id }).delete();

  console.log("processTextractResponse START")

  const newBill = await processTextractResponse(S3Object, textractParams, savedBill);

  await handleAdditionalProcessing(savedBill.id);

  const billWithNesting = await TextractBill.findByWithNesting({id: savedBill.id})

  return billWithNesting;
}

function billIsValid(gptBill) {
  const {charges, usages} = gptBill
  if ([...charges, ...usages].some(li => 
      !li.start_date 
      || !li.end_date
      || !(!li.applicable || li.utility_charge_type_id || li.utility_usage_type_id)
    )) {
    return false
  } else if (!gptBill.invoice_date) {
    return false
  }

  return true
}

async function getUamId(lineItem, uams, textractBill) {
  const uamId = findMatchingUam(lineItem, uams, textractBill, true);
  return uamId; // Returns the ID (active first, then inactive if no active match)
}



async function getServerValidationErrors(gptBill, options={}) {
  const textractBill = await db("textract_bills").where({ id: gptBill.textract_bill_id }).first()
  if (textractBill.utility_company_id) {
    const textractConfig = await getTextractConfigFromBill(textractBill)
    options = assignConfigPropsToAutomationRequest(textractConfig, options);
  }
  response = await axios.post(`${process.env.RAILS_URL}/get_validation_errors`, {bill: gptBill, options })
  return response
}

async function autoProcess(filter, options = {}) {
  options.auto = true;

  if (options.dryRun) options.statuses = ["PROCESSED_MANUAL"];

  if (options.sync) {
    console.log("Processing bill synchronously")
    const response = await processBill(filter, options);
    return response
  }

  // Check if this filter (or unique key) is already being processed
  const filterKey = JSON.stringify(filter);
  if (!queuedBills.has(filterKey)) {
    queuedBills.add(filterKey);

    // Add task to the queue
    console.log("Queueing:", { filter, options });
    billQueue.push({ filter, options });
  }
}

function assignConfigPropsToAutomationRequest(textractConfig = {}, options = {}) {
  const skipProps = Object.fromEntries(
    Object.entries(textractConfig)
      .filter(([key, val]) => key.startsWith("skip_") && val === true)
  );
  return { ...options, ...skipProps };
}

async function getTextractConfigFromBill(textractBill) {
    return textractBill.utility_company_id && (await db("textract_configurations")
      .where({ utility_company_id: textractBill.utility_company_id })
      .first()) || {};
}

async function processBill(filter, options) {
  try {
    const billsToProcess = await db("textract_bills")
      .whereIn("status", options.statuses || ["ERROR", "GPT_PARSED"])
      .where(filter)
      .orderBy("invoice_date", "asc");

    const endpoint = options.dryRun ? "compare_textract_bill" : "create_textract_bill";
    let response;

    for (let i in billsToProcess) {
      const tb = billsToProcess[i];
      try {
        if (tb.utility_company_id) {
          const textractConfig = await getTextractConfigFromBill(tb)
          options = assignConfigPropsToAutomationRequest(textractConfig, options);
        }
        if (tb.utility_account_id) {
          const account = await db("utility_accounts").where({ id: tb.utility_account_id }).first();
          console.log("---------------Sending bill to EP with these options:---------", options)
          if (account && (account.auto_process_in_invoyage || options.dryRun)) {
            const billWithNesting = await TextractBill.findByWithNesting({ id: tb.id });

            const { uams } = await UtilityCompany.uams(tb.utility_account_id);

            if (!uams.length) return;
            if (!billWithNesting.gpt_bill.charges.length && !billWithNesting.gpt_bill.usages.length) return;

            for (let i in billWithNesting.gpt_bill.charges) {
              billWithNesting.gpt_bill.charges[i].utility_account_meter_id = await getUamId(billWithNesting.gpt_bill.charges[i], uams, tb);
            }
            for (let i in billWithNesting.gpt_bill.usages) {
              billWithNesting.gpt_bill.usages[i].utility_account_meter_id = await getUamId(billWithNesting.gpt_bill.usages[i], uams, tb);
            }

            if (!billIsValid(billWithNesting.gpt_bill)) {
              if (!options.dryRun) {
                await db("textract_bills").where({ id: tb.id }).update({ status: "ERROR", last_error_cause: "Incomplete Data" });
              } else {
                return { data: { errors: ["Incomplete Data"] } };
              }
            } else {
              if (billWithNesting.invoice_date) {
                billWithNesting.gpt_bill.invoice_date = billWithNesting.invoice_date;
              }

              const billToProcess = await db("textract_bills").where({ id: tb.id }).first();
              if (!billToProcess) return;
              response = await axios.post(`${process.env.RAILS_URL}/${endpoint}`, { bill: billWithNesting.gpt_bill, options });
            }
          }
        } else {
          if (!options.dryRun) {
            await db("textract_bills").where({ id: tb.id }).update({ status: "ERROR", last_error_cause: "Utility Account Not Mapped" });
          }
        }
      } catch (e) {
        console.log("Error processing textract bill:", e);
        if (!options.dryRun) {
          await db("textract_bills").where({ id: tb.id }).update({ status: "ERROR", last_error_cause: "Internal processing error" });
        }
      }
    }
    console.log("ProcessBill response:", response)
    return response;
  } catch (e) {
    console.log(e);
  }
}

async function asyncExpense(params) {
  if (params.Document) {
    params.DocumentLocation = params.Document
    delete params.Document
  }
  
  return new Promise( async (resolve, reject) => {
    try {
      const jobId = await startExpenseAnalysis(params);
      console.log(`Started analysis with JobId: ${jobId}`);
      
      let analysisResult = await getExpenseAnalysis(jobId);
        while (analysisResult.JobStatus === 'IN_PROGRESS') {
          // Waiting a bit before polling for the results
          await new Promise(r => setTimeout(r, 2000));  // 5 seconds delay
            analysisResult = await getExpenseAnalysis(jobId);
          };
          
          if (analysisResult.JobStatus === 'SUCCEEDED') {
            resolve(analysisResult)
          } else {
            console.error('Analysis failed:', analysisResult.StatusMessage);
            reject(analysisResult.StatusMessage)
          }
          
        } catch (error) {
          console.log(error)
          console.log(error.Message)
          console.log(error.__type)
          console.error('Error occurred:', error);
    }
  })

}

async function getDocumentAnalysis(jobId, NextToken=null) {
  const params = {
      JobId: jobId
  };
  if (NextToken) {
    params.NextToken = NextToken
  }

  return new Promise((resolve, reject) => {
      textract.getDocumentAnalysis(params, (err, data) => {
          if (err) reject(err);
          else resolve(data);
      });
  });
}


async function asyncAnalyze(params) {
  if (params.Document) {
    params.DocumentLocation = params.Document
    delete params.Document
  }
  
  return new Promise( async (resolve, reject) => {
    try {
      console.log("Beginning job...")
      const jobId = await startDocumentAnalysis(params);
      console.log(`Started analysis with JobId: ${jobId}`);
      
      let analysisResult = await getDocumentAnalysis(jobId);
        while (analysisResult.JobStatus === 'IN_PROGRESS') {
            // Waiting a bit before polling for the results
            await new Promise(r => setTimeout(r, 2000));  // 5 seconds delay
            analysisResult = await getDocumentAnalysis(jobId);
          };
          
          if (analysisResult.JobStatus === 'SUCCEEDED') {
            const output = {...analysisResult}
            while (analysisResult.NextToken) {
              analysisResult = await getDocumentAnalysis(jobId, analysisResult.NextToken)
              output.Blocks.push(...analysisResult.Blocks)
            }
            resolve(output)
          } else {
            console.error('Analysis failed:', analysisResult.StatusMessage);
            reject(analysisResult.StatusMessage)
          }
          
        } catch (error) {
          console.log(error)
          console.log(error.Message)
          console.log(error.__type)
          console.error('Error occurred:', error);
    }
  })

}

async function convertS3KeyToGPTLineItems(s3Key, params = {}) {
  try {
    const textractBill = await TextractBill.findBy({ s3_key: s3Key });
    let textractConfig = {}
    if (params.utility_company_id && textractBill) {
      textractConfig = await getTextractConfig(textractBill)
    }
    if (!textractBill) {
      if (textractConfig.skip_ocr) {
        await db("textract_configurations").where({id: textractConfig.id}).update({get_total_charges_from_ai: true, get_invoice_date_from_ai: true})
        // upload file, return new s3 key
        const foundAccount = await findUtilityAccount(params, {Name: s3Key})
        if (foundAccount) {
          // if (!params.user_id && foundAccount.invoice_requires_manual_processing) return
          
          params.utility_account_id = foundAccount.id

        }
        await saveNewBill(s3Key, params);
        const savedBill = await TextractBill.findByWithNesting({s3_key: s3Key})
        const parsedLineItems = await OpenAI.parseBill(savedBill)
        await GPTBill.save(parsedLineItems, savedBill, {first_parsing: true} )
      } else {
        const S3Object = { Name: s3Key, Bucket: process.env.S3_BUCKET_NAME };
        await fetchAndApplyMetadata(S3Object, params);
  
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      console.log(`Finished processing key: ${s3Key}`);
    }
  } catch (e) {
    console.error(`Error processing key ${s3Key}:`, e);
    throw e; // Let the error propagate to the queue's error handler
  }
}

const processedTasks = new Set();

const textractQueue = async.queue(async (task) => {
  try {
    await convertS3KeyToGPTLineItems(task.key, task.params);
  } catch (e) {
    console.log("Error in textract queue task:", e);
  } finally {
    processedTasks.delete(task.key);
  }
}, 10);

async function extract(params) {
  try {

    // get configuration
    const {s3Key, config} = params
    const fullConfig = await Configuration.findBy({id: config.id})
    const existingBill = await TextractBill.findByWithNesting({s3_key: s3Key})
    if (!s3Key || !config) return
    const FeatureTypes = []
    if (fullConfig.use_tables) {
      if (true || !existingBill.tables || !existingBill.tables.length) {
        FeatureTypes.push("TABLES")
      }
    } if (fullConfig.use_forms) {
      if (!existingBill.forms.length) {
        FeatureTypes.push("FORMS")
      }
    } if (fullConfig.use_queries) {
      FeatureTypes.push("QUERIES")
    }
    
    if (FeatureTypes.length) {
      const textractParams = {
        Document: {
          S3Object: {
            Bucket: process.env.S3_BUCKET_NAME,
            Name: s3Key
          },
        },
        FeatureTypes,
        QueriesConfig: {
          Queries: fullConfig.queryParams
        }
      }

      if (existingBill) { // apply template strings
        textractParams.QueriesConfig.Queries = await Promise.all(textractParams.QueriesConfig.Queries.map(async (queryObj) => {
          return {
            ...queryObj,
            Text: await applyTemplateData(queryObj.Text, existingBill)
          }
        }));
      }


      if (!fullConfig.use_queries || !textractParams.QueriesConfig.Queries.length) delete textractParams.QueriesConfig
      const analyzeResponse = await asyncAnalyze(textractParams)
      await TextractBill.parseAndSaveResponse(analyzeResponse, s3Key)
    }
    
    if (config.use_expense) {
      // check if exists
      const existingExpense = await db("textract_line_item_groups").where({textract_bill_id: existingBill.id}).first()
      if (!existingExpense) {

        const textractParams = {
          Document: {
            S3Object: {
              Bucket: process.env.S3_BUCKET_NAME,
              Name: s3Key
            },
          }
        }
        // do expense stuff
        const expenseResponse = await asyncExpense(textractParams)
        const expense = Expense.parseExpenseFromResponse(expenseResponse)
        await Expense.saveTextractExpense({expense, s3Key})
      }

    }
    
    const billWithData = await TextractBill.findByWithNesting({s3_key: s3Key})
    return billWithData
  } catch(e) {
    console.log(e)
  }

}

function extractAcctNumFromKey(s3Key) {
  // Split the filename by underscores
  const fileName = s3Key.split("/").pop()

  const parts = fileName.includes("_") ? fileName.split("_") : fileName.split("-")
  if (parts.length >= 2) {
      // Return the second segment (index 1)
      return parts[1];
  } else {
      // Return a message or handle the error as needed
      return 'Invalid filename format';
  }

}

async function processS3Directory(bucket_name, res, params={}) {
  try {
    const {fileNames} = params
    bucket_name = s3Helpers.cleanS3Directory(bucket_name)
    console.log("Getting all contents for bucket: ", bucket_name)
    let allContents = await s3Helpers.getAllContents(bucket_name) 

    console.log("allContents:", allContents)

    if (res) {
      res.status(200).json({message: "Starting to process..", fileCount: allContents.length})
    }

    if (fileNames) {
      allContents = allContents.filter(
        s3Obj => fileNames.find(fn => s3Obj.Key.includes(fn))
      )
    }

    if (allContents.length > 5000) return

    const existingKeys = await db("textract_bills").whereIn("s3_key", allContents.map(file => file.Key)).pluck("s3_key")

    console.log("existingKeys:", existingKeys)
    allContents = allContents.filter(file => !existingKeys.includes(file.Key))
    
    let keysToProcess = [];
    if (params.inferAcctNum) {
      for (let file of allContents) {
        const foundAccountParams = {inferAcctNum: true}
        await fetchAccountDetails({Name: file.Key}, foundAccountParams)

        if (foundAccountParams.utility_account_id) {
          keysToProcess.push(file.Key)
        }

      }
    } else {
      keysToProcess = allContents.map(f => f.Key)
    }


    if (!keysToProcess.length) {
      console.log("No bills remain to be processed.")
    }

    const pushToQueue = (key, params) => {
      // Check if the task is already being processed
      if (!processedTasks.has(key)) {
        processedTasks.add(key);
        textractQueue.push({ key, params: { ...params } }); // Clone params to avoid race condition
      }
    };

    keysToProcess.forEach((key, index) => {
      setTimeout(() => {
        pushToQueue(key, params); // Call pushToQueue to avoid duplicates
      }, index * 500);
    });

    if (params.auto) {
      const s3Keys = allContents.map(f => f.Key)
      await autoProcessAll({s3Keys})
    }

    return {success: true}
  } catch(e) {
    console.log(e)
    if (res) {
      res.status(500).json({error: e})
    }
  }
}
async function reparseAccount(utility_account_id) {
  try {

    const billsToParse = await db("textract_bills")
    .where({ utility_account_id })
    .whereIn('status', ["METADATA_APPLIED", "GPT_PARSED", "ERROR"])
    .pluck("id")
    await asyncHelpers.processItemsInBatches(billsToParse, 10, reparseTextractBill)
  } catch(e) {
    console.log(e)
  }
  
}

async function reparseTextractBill(textract_bill_id) {
  const tBill = await TextractBill.findByWithNesting({id: textract_bill_id})
  const parsedLineItems = await OpenAI.parseBill(tBill)
  await GPTBill.save(parsedLineItems, tBill, {first_parsing: true})

  const promptNotes = await db("invoyage_prompt_notes").where({
    attachable_type: "utility_company",
    attachable_id: tBill.utility_company_id
  }).first()

  // if (promptNotes && promptNotes.second_pass_notes) { // if there is a second pass note, run second pass
  //   const savedBill = await TextractBill.findByWithNesting({id: textract_bill_id})
  //   const secondPassParsedLineItems = await OpenAI.doSecondPass(savedBill)
  //   await GPTBill.save(secondPassParsedLineItems, savedBill)
  // }
  if (promptNotes && promptNotes.supplementary_ocr_instructions) { // if there is a second pass note, run second pass
    const savedBill = await TextractBill.findByWithNesting({id: textract_bill_id})
    const supplementaryPassLineItems = await OpenAI.doSupplementaryPass(savedBill)
    await GPTBill.save(supplementaryPassLineItems, savedBill)
  }
}

async function reparseWhere(params, threshold) {
  try {

    const billsToParse = await db("textract_bills")
    .where(params)
    .whereIn('status', ["METADATA_APPLIED", "GPT_PARSED", "ERROR"])
    .pluck("id")
    for (let tb_id of billsToParse) {
      await reparseTextractBill(tb_id)     
    }
  } catch(e) {console.log(e)}
} 

async function secondPassWhere(params) {
  try {
    const billsToParse = await db("textract_bills")
    .where(params)
    .whereIn('status', ["METADATA_APPLIED", "GPT_PARSED", "ERROR"])
    .pluck("id")

    for (let tb_id of billsToParse) {
      const tBill = await TextractBill.findByWithNesting({id: tb_id})
      const parsedLineItems = await OpenAI.doSecondPass(tBill)
      await GPTBill.save(parsedLineItems, tBill)
    }
  } catch(e) {
    console.log(e)
  }

}
async function supplementalPassWhere(params) {
  try {
    const billsToParse = await db("textract_bills")
    .where(params)
    .whereIn('status', ["METADATA_APPLIED", "GPT_PARSED", "ERROR"])
    .pluck("id")

    for (let tb_id of billsToParse) {
      const tBill = await TextractBill.findByWithNesting({id: tb_id})
      const parsedLineItems = await OpenAI.doSupplementaryPass(tBill)
      await GPTBill.save(parsedLineItems, tBill)
    }
  } catch(e) {
    console.log(e)
  }

}


function getTbAutoQuery(options={}) {
  const {s3Keys, filter} = options;

  let queryBuilder = db("textract_bills as tb")
      .leftJoin("utility_accounts as ua", "ua.id", "tb.utility_account_id")
      .where({"ua.auto_process_in_invoyage": true})
      .whereIn("tb.status", ["GPT_PARSED", "ERROR"])
      .select("tb.*", "ua.auto_process_in_invoyage")

  if (s3Keys) queryBuilder = queryBuilder.whereIn("tb.s3_key", s3Keys)
      
  if (filter) queryBuilder = queryBuilder.where(filter)

  return queryBuilder
}

async function autoProcessAll(options={}) {
  const billsToAutoProcess = await getTbAutoQuery(options)
  await autoProcessBills(billsToAutoProcess)
}

async function autoProcessBills(bills) {
  for (let bill of bills) {
    await autoProcess({id: bill.id})
  }
}

async function removeBogusIds(bill) {
  if (bill.charges) {
    bill.charges.forEach(c => {
      if (c.id > 100000000) c.id = null
    })
  } if (bill.usages) {
    bill.usages.forEach(u => {
      if (u.id > 100000000) u.id = null
    })
  }
  return bill
}

async function deleteTextractBillAndFile(textract_bill_id) {
  const textractBill = await db("textract_bills").where({id: textract_bill_id}).first()

  if (!textractBill) return
  try {
    await s3.deleteObject(textractBill.s3_key)

  } catch(e) {
    console.log(`error deleting s3 object ${textractBill.s3_key} - does it exist?`)
    console.log(e)
  }
  await db("textract_bills").where({id: textract_bill_id}).delete()
}

async function verifyTextractBillOwnership(req,res,next) { // THIS ONLY WORKS ON C1S FOR NOW - TO UPDATE JUST GET ALL THE C2 IDS AND USE .WHEREiN
  const {company_id} = req.decodedJwt;
  if (req.decodedJwt.admin) {
    return next();
  }
  const c2Ids = await db("companies").where({c1_company_id: company_id}).pluck("id")

  const textractBill = await db("textract_bills")
    .where({ id: req.params.id || req.body.textract_bill_id || req.body.bill?.textract_bill_id || req.body.id })
    .whereIn("company_id", [company_id, ...c2Ids])
    .first()

  if (textractBill) {
    next();
  } else {
    res.status(401).json({message: "You don't have permission to view that bill"});
  }
}

textractQueue.error((err, task) => {
  console.error(`Error processing task ${task.key}:`, err);
});

textractQueue.drain(async () => {
  console.log('All textractQueue tasks completed!');
  await autoProcessAll();
  console.log('Finished auto-processing after queue emptied;');
});

billQueue.error((err, task) => {
  console.error(`Error auto processing ${task.key}:`, err);
});

billQueue.drain(async () => {
  console.log('All billQueue tasks completed!');
});

module.exports = {
  analyze,
  asyncAnalyze,
  analyzeExpense,
  asyncExpense,
  fetchAndApplyMetadata,
  convertS3KeyToGPTLineItems,
  extract,
  processS3Directory,
  autoProcess,
  reparseAccount,
  reparseWhere,
  rebuildMetadata,
  autoProcessAll,
  getServerValidationErrors,
  removeBogusIds,
  secondPassWhere,
  deleteTextractBillAndFile,
  supplementalPassWhere,
  verifyTextractBillOwnership
}