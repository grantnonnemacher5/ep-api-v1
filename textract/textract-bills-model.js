
const db = require("../data/db-config")
const getSignedURL = require("../file_upload/s3-download")
const {saveTextractQueries} = require("./queries-model")
const {cleanNumber} = require("../helpers/stringHelpers")
const {getTimestamps} = require("../helpers/timeHelpers")
const {DateTime} = require("luxon")
const {parseDMYString} = require("../helpers/dateHelpers")
const Queries = require("./queries-model")
const Forms = require("./forms-model")
const Tables = require("./tables-model")
const Expenses = require("./expense-model")
const GPTBill = require("../openai/extracted_data/bill-model")
const LineItemMappings = require("./line-item-mappings-model")
const UtilityDataTemplates = require("../utility-data-templates/utility-data-templates-model")
const {EXCLUDED_UTILITY_COMPANY_IDS} = require("./textract-constants")
const s3Helpers = require("./s3-helpers")
const s3 = require("../config/s3")
const pdfParse = require('pdf-parse');
const {parsePdfBuffer} = require("../pdf-parser/pdf-parser")
const {getTextractConfig} = require("./textract-config-helpers")
const DMY_UTILITIES = [1086, 1398, 1392, 1393, 1807, 1421, 1419, 1397] // dubai and ENSA - todo: Put this in the db


function list() {
  return db("textract_bills")
}

function listUnprocessedWhere(params) {
  return db("textract_bills").where(params).whereIn('status', ["METADATA_APPLIED", "GPT_PARSED", "ERROR"])
}

function getLink(tb) {
  return getSignedURL(tb.s3_key)
}

function findBy(filter) {  
  return db("textract_bills").where(filter).first()
}

async function buildTables(billParams) {
  try {

    const tablesRow = await db("textract_tables_json").where(billParams).first()

    if (!tablesRow) return null

    const tables = JSON.parse(tablesRow.table_data_json)

    return tables
  } catch(e) { console.log(e) }
}

async function buildTablesFromMysqlCells(billParams) {
    const tableValues = await db("textract_bill_tables as tbt")
      .join("textract_bill_table_rows AS tbtr", "tbtr.table_id", "tbt.id")
      .join("textract_bill_table_cells AS tbtc", "tbtc.row_id", "tbtr.id")
      .where(billParams)

    if (!tableValues.length) return null
    const output = [{
      page: tableValues[0].page,
      title: tableValues[0].title,
      rows: [[]]
    }]
    let currentTableId = tableValues[0].table_id
    let currentRowId = tableValues[0].row_id
    for (let i in tableValues) {
      const tableValue = tableValues[i]
      if (tableValue.table_id != currentTableId) {
        output.push({
          page: tableValue.page,
          title: tableValue.title,
          rows: [[tableValue.content]]
        })
        currentTableId = tableValue.table_id,
        currentRowId = tableValue.row_id
      } else if (tableValue.row_id != currentRowId) {
        output[output.length - 1].rows.push([tableValue.content])
        currentRowId = tableValue.row_id
      } else {
        output[output.length-1].rows[output[output.length-1].rows.length - 1].push(tableValue.content)
      }
      
    }
    return output
}

async function buildExpenses(billParams) {
  try {
    const tableValues = await db("textract_line_item_groups as tlig")
    .join("textract_line_items AS tli", "tli.textract_line_item_group_id", "tlig.id")
    .join("textract_line_item_cells AS tlic", "tlic.textract_line_item_id", "tli.id")
    .where(billParams)
    let tables = null;
    if (tableValues.length) {

      tables = [[[]]]
      let currentTableId = tableValues[0].textract_line_item_group_id
      let currentRowId = tableValues[0].textract_line_item_id
      for (let i in tableValues) {
        const tableValue = tableValues[i]
        if (tableValue.textract_line_item_group_id != currentTableId) {
          tables.push([[tableValue]])
          currentTableId = tableValue.textract_line_item_group_id,
          currentRowId = tableValue.textract_line_item_id
        } else if (tableValue.textract_line_item_id != currentRowId) {
          tables[tables.length - 1].push([tableValue])
          currentRowId = tableValue.textract_line_item_id
        } else {
          tables[tables.length-1][tables[tables.length-1].length - 1].push(tableValue)
        }
        
      }
    }

    const summaries = await db("textract_bill_expense_summaries").where(billParams)
    if (!summaries.length && !tableValues.length) return null
    const output = {tables, summaries}

    return output
  } catch(e) { console.log(e) }
}

function getQueueStatuses(str) {
  if (/ERROR|UNPROCESSED|METADATA_APPLIED|GPT_PARSED/ig.test(str)) {
    return ["ERROR", "UNPROCESSED", "METADATA_APPLIED", "GPT_PARSED"]
  } else if(/PROCESSED_FORCE|PROCESSED_AUTO|PROCESSED_MANUAL/ig.test(str)) {
    return ["PROCESSED_FORCE","PROCESSED_AUTO","PROCESSED_MANUAL", "PROCESSED_FORCE_AUTO"]
  } else {
    return [str]
  }
}

async function getQueue(bill) {
  const queueStatuses = getQueueStatuses(bill.status)
  let prevBill, nextBill;
  if (bill.utility_company_id == 1790 && bill.gpt_bill) { // special handling for hanna concrete
    prevBill = await db("textract_bills as tb").leftJoin("gpt_bills as gptb", "gptb.textract_bill_id", "tb.id").where("gptb.end_date", "<", new Date(bill.gpt_bill.end_date)).andWhere({utility_company_id: bill.utility_company_id}).whereIn('status', queueStatuses).orderBy("gptb.end_date", "desc").select("tb.id").first()
    nextBill = await db("textract_bills as tb").leftJoin("gpt_bills as gptb", "gptb.textract_bill_id", "tb.id").where("gptb.end_date", ">", new Date(bill.gpt_bill.end_date)).andWhere({utility_company_id: bill.utility_company_id}).whereIn('status', queueStatuses).orderBy("gptb.end_date", "asc").select("tb.id").first()
  } else {

     prevBill = await db("textract_bills").where("id", "<", bill.id).andWhere({utility_company_id: bill.utility_company_id}).whereIn('status', queueStatuses).orderBy("id", "desc").first()
     nextBill = await db("textract_bills").where("id", ">", bill.id).andWhere({utility_company_id: bill.utility_company_id}).whereIn('status', queueStatuses).orderBy("id", "asc").first()
  }
  return {
    next: nextBill && nextBill.id,
    prev: prevBill && prevBill.id,
  }

}

async function getEPBill(textractBill) {
  const utilityBill = await db("utility_bills").where({textract_bill_id: textractBill.id, archived: false}).first()
  if (!utilityBill) return null
  utilityBill.charges = await db("utility_charges").where({utility_bill_id: utilityBill.id})
  utilityBill.usages = await db("utility_usages").where({utility_bill_id: utilityBill.id})
  
  const allDatesSet = new Set([
    ...utilityBill.charges.map(charge => new Date(charge.start_date).getTime()),
    ...utilityBill.usages.map(usage => new Date(usage.start_date).getTime()),
    ...utilityBill.charges.map(charge => new Date(charge.end_date).getTime()),
    ...utilityBill.usages.map(usage => new Date(usage.end_date).getTime())
  ]);

  utilityBill.start_date = new Date(Math.min(...allDatesSet));
  utilityBill.end_date = new Date(Math.max(...allDatesSet));
  return utilityBill
}

function attachQueryLineItems(bill, queries) {
  if (!bill || !queries || !queries.length) return
  const usageQuery = queries.find(q => q.name == "usage_amount" && +q.response)
  if (usageQuery) {
    if (!bill.usages.find(u => u.amount == +usageQuery.response)) {
      const uam = [...bill.usages, ...bill.charges].find(u => u.utility_account_meter_id)
      bill.usages.push({
          "description": "Usage from Textract Query",
          "amount": +usageQuery.response,
          "start_date": bill.start_date,
          "end_date": bill.end_date,
          "measurement_unit": "",
          "meter_num": "",
          "estimated": false,
          "applicable": true,
          "utility_usage_type_id": 1,
          "utility_account_meter_id": uam ? uam.utility_account_meter_id : null
      })
    }
  }
}

function printTimeDifference(timeInMs, label="action") {
  console.log(`Performed ${label}: Elapsed time: ${Date.now() - timeInMs}ms`)
}


async function getPdfText(textractBill, options={rawDecode: true}) {
  const s3Params = {
    Bucket: process.env.S3_BUCKET_NAME,
    Key: textractBill.s3_key
  };

  const textractConfig = await getTextractConfig(textractBill)

  const s3Object = await s3.getObject(s3Params).promise();
  const fileBuffer = s3Object.Body;
  console.log("about to parse PDF buffer...")
  let decodedPdfText;
  if (textractConfig.gpt_bill_data_source !=  'structured-pdf') {
    
    const pdfData = await pdfParse(fileBuffer, {layout: 'layout'}); // pdf parsing raw (v1)
    decodedPdfText = pdfData.text;
      

  } else {
    try {
      decodedPdfText = await parsePdfBuffer(fileBuffer) // PDF parsing with spaces
      
    } catch (e) {
      console.log("Error parsing with pdfreader",e)
    }
    if (!decodedPdfText) {
      const pdfData = await pdfParse(fileBuffer, {layout: 'layout'}); // pdf parsing raw (v1)
      decodedPdfText = pdfData.text;
    }
  }
  // console.log("Decoded PDF...", decodedPdfText)

  return decodedPdfText;

}

async function findByWithNesting(filter, options={}) {
  try {
    const startTime = Date.now()
    console.log("filter", filter)
    const textractBill = await findBy(filter)
    printTimeDifference(startTime, "findBill")
    console.log("textractBill", textractBill)
    const billParams = {textract_bill_id: textractBill.id}
    
    textractBill.tables = await buildTables(billParams)

    printTimeDifference(startTime, "Get tables")
    textractBill.queries = await db("textract_bill_queries").where(billParams)
    printTimeDifference(startTime, "Get queries")
    
    textractBill.forms = await db("textract_bill_forms").where(billParams)
    printTimeDifference(startTime, "Get forms")
    textractBill.download_url = await getSignedURL(textractBill.s3_key)
    printTimeDifference(startTime, "Get download url")
    textractBill.expenses = await buildExpenses(billParams)
    printTimeDifference(startTime, "Get expenses")
    textractBill.gpt_bill = await GPTBill.find(textractBill.id)
    
    textractBill.parsing = textractBill.gpt_bill
    // if (textractBill.gpt_bill) {
    //   try {
    //     textractBill.reasoning = await s3Helpers.getReasoningForGPTBill(textractBill.gpt_bill.id)

    //   } catch(e) {
    //     console.log("Could not find reasonging for textract bill where ", filter)
    //     textractBill.reasoning = ""
    //   }
    // }
    
    try {
      textractBill.pdf_text = await getPdfText(textractBill);
    } catch (error) {
      console.error("Error parsing PDF text:", error);
      textractBill.pdf_text = null;
    }
    // textractBill.raw_data = await s3Helpers.getTextractRawData(textract_bill_id)
    if (textractBill.gpt_bill) {
      textractBill.gpt_bill.invoice_date = textractBill.invoice_date || textractBill.gpt_bill.invoice_date
      if (!options.noAssertion) {
        textractBill.gpt_bill = await GPTBill.assertStartDate(textractBill.gpt_bill)
        printTimeDifference(startTime, "Assert start date")
      }
    }

    textractBill.gpt_html = await db("gpt_html_bills").where(billParams).first()
    
    if (textractBill.utility_company_id) {
      textractBill.templates = await UtilityDataTemplates.findWhere({utility_company_id: textractBill.utility_company_id})
      printTimeDifference(startTime, "Get templates")
    }
    textractBill.templates = textractBill.templates || []
    textractBill.queue = await getQueue(textractBill)
    printTimeDifference(startTime, "Get queue bills")
    attachQueryLineItems(textractBill.gpt_bill, textractBill.queries)
    printTimeDifference(startTime, "attach query line items")
    
    
    if (textractBill.status.includes("PROCESSED_")) {
      textractBill.ep_bill = await getEPBill(textractBill)
      printTimeDifference(startTime, "Get EP Bill")
      textractBill.processed = true
    }
    if (textractBill.gpt_bill) {
      if (!textractBill.gpt_bill.invoice_date) {
        textractBill.gpt_bill.invoice_date = textractBill.invoice_date
      }

      const totalChargeQuery = textractBill.queries.find(q => q.name == "total_charges" && q.response)
      if (totalChargeQuery) textractBill.total_cost = +totalChargeQuery.response || 0

      await LineItemMappings.applyMappingsToBill(textractBill.gpt_bill, textractBill.utility_company_id)
      printTimeDifference(startTime, "Apply line item mappings")
    }
    return textractBill
  } catch(e) { console.log(e) ; return null}
}

async function parseMetadata(metadataResponse, preferredQueries=[]) {
  let result = {};
  let confidences = {}
  for (const query of metadataResponse) {
    if (query.name && query.response) {
      let foundAccount, legitCharges;
      if (query.name == "acct_num") {
        foundAccount = await db("utility_accounts").whereIn("status", ["Active", "Onboarding"]).where({acct_num: query.response}).first();
      }
      if (query.name == "total_charges" && query.response.includes(".")) {
        legitCharges = query.response
      }
      if (!result[query.name] || foundAccount || (legitCharges && !result[query.name].includes("."))) { // TODO  - consider preferred queries & confidence here as well
        result[query.name] = query.response;
        confidences[query.name] = query.confidence || 0
      }
      if (preferredQueries.includes(query.query) && (!confidences[`preferred-${query.name}`] || confidences[`preferred-${query.name}`] < query.confidence)) {
        result[query.name] = query.response;
        confidences[`preferred-${query.name}`] = query.confidence || 0
      }
    }
  }
  return result;
}

function getCurrentDeliveryId() {
  let now = DateTime.utc();

  if (now.hour >= 14) now = now.plus({ days: 1 });
  
  return now.toFormat('yyyyMMdd');
}

async function saveNewBill(s3Key, params) {
  const newBill = {
    s3_key: s3Key,
    uploaded_by_user_id: params.user_id || 0,
    utility_company_name: params.utility_company_name || null,
    utility_company_id: params.utility_company_id || null,
    original_utility_company_id: params.utility_company_id || null,
    utility_account_id: params.utility_account_id || null,
    original_utility_account_id: params.utility_account_id || null,
    acct_num: params.acct_num || null,
    delivery_id: getCurrentDeliveryId(),
    company_id: params.company_id || 11
  }
  let savedBill = await db("textract_bills").where(newBill).first()
  if (!savedBill) {
    await db("textract_bills").insert({...newBill, ...getTimestamps()})

    savedBill = await db("textract_bills").where(newBill).first()
    await db("source_bill_files").insert({
      source: "Textract",
      source_bill_id: savedBill.id,
      s3_key: s3Key
    })
  }
  return savedBill
}

async function applyMetadata(textractBillId, metadataResponse) {
  const textractBill = await findBy({id: textractBillId})
  const preferredQueries = await Queries.getPreferredQueries(textractBill.utility_company_id)
  const metadataJson = await parseMetadata(metadataResponse, preferredQueries)
  const keys = Object.keys(metadataJson).sort()
  const newParams = {}
  for (let i in keys) {
    let key = keys[i]
    if (key == "utility_company_name") {
      const companyName = metadataJson[key]
      const uc = await db("utility_companies").where("name", "like", `%${companyName}%`).first()
      if (uc && !textractBill.utility_company_id) {
        newParams.utility_company_id = uc.id
        newParams.original_utility_company_id = uc.id
        newParams.utility_company_name = companyName
      } else if(!textractBill.utility_company_name) {
        newParams.utility_company_name = companyName
      }
    } else if (key == "acct_num") {
      const acctNum = metadataJson[key]
      const ua = await db("utility_accounts")
                  .whereRaw("REPLACE(REPLACE(REPLACE(acct_num, ' ', ''), '-', ''), '.', '') = ?", acctNum.replace(/[ \-\.]/g, ''))
                  .whereIn("status", ["Active", "Onboarding"])
                  .where("utility_company_id", "not in", EXCLUDED_UTILITY_COMPANY_IDS)
                  .first();
      if (ua && !textractBill.utility_account_id &&  (!textractBill.utility_company_id || textractBill.utility_company_id == ua.utility_company_id)) {
        newParams.utility_account_id = ua.id
        newParams.original_utility_account_id = ua.utility_account_id

        newParams.utility_company_id = ua.utility_company_id
        newParams.original_utility_company_id = ua.utility_company_id
        newParams.acct_num = acctNum.trim()
        
      } else if (!textractBill.acct_num) {
        newParams.acct_num = acctNum.trim()
      }
    }  else if (key == "energy_type") {
      const etName = metadataJson[key]
      const et = await db("energy_types").where("name", "like", `%${etName}%`).first()
      if (et) newParams.energy_type_id = et.id
      newParams.energy_type_name = etName
    } else if (key.includes("association_type")) {
      newParams.association_type = metadataJson[key]
    } else if (key == "meter_num") {
      const meterNum = metadataJson[key]
      const um = await db("utility_meters").where("meter_num", "like", `%${meterNum}%`).whereIn("status", ["Active", "Onboarding"]).first()
      if (um) { 
        newParams.utility_meter_id = um.id
        newParams.original_utility_meter_id = um.id
        newParams.energy_type_id = um.energy_type_id 
        // const uams = await db("utility_account_meters").where({utility_meter_id: um.id})
        // if (uams.length && [...new Set(uams.map(uam => uam.association_type))].length == 1) {
        //   newParams.association_type = um.uams[0].association_type
        // }
      }
      newParams.meter_num = meterNum
    }
    else if (key.includes("energy_type_measurement_unit") && newParams.energy_type_id) {
      const etmuName = metadataJson[key]
      const etmu = await db("energy_type_measurement_units").where("name", "like", `%${etmuName}%`).andWhere({energy_type_id: newParams.energy_type_id}).first()
      if (etmu) {
        newParams.energy_type_measurement_unit_id = etmu.id
      }
      newParams.energy_type_measurement_unit_name = etmuName
    }
    else if (key.includes("energy_type_demand_measurement_unit" && newParams.energy_type_id)) {
      const dmuName = metadataJson[key]
      const dmu = await db("energy_types").where("name", "like", `%${dmuName}%`).andWhere({energy_type_id: newParams.energy_type_id}).first()
      if (dmu) newParams.energy_type_demand_measurement_unit_id = dmu.id
      newParams.energy_type_demand_measurement_unit_name = dmuName
    }
    else if (key.includes("association_type")) {
      newParams.association_type = metadataJson[key]
    }
  
    else if (['start_date', 'end_date', 'invoice_date'].includes(key)) {
      const dateString = metadataJson[key]
      if (dateString) {
        let parsedDate;
        if (DMY_UTILITIES.includes(newParams.utility_company_id) || DMY_UTILITIES.includes(textractBill.utility_company_id)) {
          parsedDate = parseDMYString(dateString)
        }
        parsedDate = parsedDate || new Date(dateString);
        if (parsedDate.getFullYear() < 100) {
            parsedDate.setFullYear(parsedDate.getFullYear() + 2000);
        }
        if (parsedDate.getFullYear() < 2010) {
            parsedDate.setFullYear(new Date().getFullYear());
        }

        newParams[key] = parsedDate;
      }
      if (newParams.start_date && newParams.end_date && newParams.start_date > newParams.end_date) {
        [newParams.start_date, newParams.end_date] = [newParams.end_date, newParams.start_date]; // switch if out of order
      }
    }
    else if (key == "amount_paid") {
      newParams.amount_paid = cleanNumber(metadataJson[key]);
    }
    else if (key == "amount_due") {
      newParams.amount_due = cleanNumber(metadataJson[key]);
    }
    else if (key == "previous_balance") {
      newParams.previous_balance = cleanNumber(metadataJson[key]);
    }
    else if (key == "account_holder_name") {
      newParams.account_holder_name = `${metadataJson[key]}`
    }
  }
  if (textractBill.status == "UNPROCESSED") {
    newParams.status = "METADATA_APPLIED"
  }
  if (Object.keys(newParams).length) {
    await db("textract_bills").where({id: textractBillId}).update(newParams)
  }
  const newBill = db("textract_bills").where({id: textractBillId}).first()
  return newBill
}

async function parseAndSaveResponse(analyzeResponse, s3Key) {
  const tb = await findBy({s3_key: s3Key})
  const queries = Queries.parseFromResponse(analyzeResponse)
  await Queries.saveTextractQueries({queries, s3Key})
  // await applyMetadata(tb.id, queries) // Should we apply metadata again?
  const tables = Tables.parseFromResponse(analyzeResponse)
  await Tables.saveTextractTables({tables, s3Key})
  const forms = Forms.parseFromResponse(analyzeResponse)
  await Forms.saveTextractForms({forms, s3Key})
  const expenses = Expenses.parseExpenseFromResponse(analyzeResponse)
  await Expenses.saveTextractExpense({expenses, s3Key})
}


async function search(searchParams, options={}) {
  try {

    let queryBuilder = db("textract_bills as tb")
                          .leftJoin("utility_accounts as ua", "ua.id", "tb.utility_account_id")
                          .leftJoin("utility_meters as um", "um.id", "tb.utility_meter_id")
                          .leftJoin("utility_companies as uc", "uc.id", "tb.utility_company_id")
                          .leftJoin("gpt_bills as gptb", function() {
                            this.on("gptb.textract_bill_id", "=", "tb.id")
                                .andOn(db.raw("gptb.archived = false"))
                          })
                          .leftJoin("energy_types as et", "um.energy_type_id", "et.id")
                          .select(
                            "tb.*",
                            "uc.name as ep_utility_company_name",
                            "um.meter_num as ep_meter_num",
                            "ua.acct_num as ep_acct_num",
                            "ua.auto_process_in_invoyage",
                            "gptb.id as gpt_bill_id",
                            "gptb.start_date as gpt_start_date",
                            "gptb.end_date as gpt_end_date",
                            "uc.os_can_process",
                            "ua.exclude_from_t1_processing",
                            "et.bulk_delivery",
                            db.raw('COALESCE(ua.acct_num, tb.acct_num) as combined_acct_num'),
                                                        db.raw('COALESCE(um.meter_num, tb.meter_num) as combined_meter_num'),
                            db.raw('COALESCE(uc.name, tb.utility_company_name) as combined_utility_company_name'),
                            db.raw(`CASE
                                  WHEN tb.status IN ("PROCESSED_AUTO", "PROCESSED_MANUAL", "PROCESSED_FORCE") THEN true
                                  ELSE false
                              END AS processed`),
                            db.raw(`CASE
                                  WHEN tb.status IN ("PROCESSED_AUTO", "PROCESSED_MANUAL", "PROCESSED_FORCE") THEN tb.updated_at
                                  ELSE NULL
                              END AS processed_at`)
                          )

      if (options.os) {
        queryBuilder = queryBuilder
          .where({"uc.os_can_process": true })
          .where({"ua.exclude_from_t1_processing": false})
      }
      

      const {sort, order, utility_company_id, page, rowsPerPage, status, query, delivery_id, processed_by_user_id, company_id} = searchParams
      if (company_id) {
        queryBuilder = queryBuilder.where({company_id})
      }
      if (sort) {
        if (sort == "tb.processed_at") {
          queryBuilder = queryBuilder.orderByRaw(`CASE
              WHEN tb.status IN ("PROCESSED_AUTO", "PROCESSED_MANUAL", "PROCESSED_FORCE") THEN tb.updated_at
              ELSE NULL
          END ${order}`) 
        } else {
          queryBuilder = queryBuilder.orderBy(sort, order)
        }
      }

      if (query) {
        const columnsToSearch = [
          db.raw('COALESCE(ua.acct_num, tb.acct_num)'),
          db.raw('COALESCE(um.meter_num, tb.meter_num)'),
          db.raw('COALESCE(uc.name, tb.utility_company_name)'),
          'tb.s3_key', 'um.meter_num', 'ua.acct_num', 'uc.name', 'tb.id'];
        queryBuilder = queryBuilder.where(function () {
          for (const column of columnsToSearch) {
            this.orWhere(column, 'like', `%${query}%`);
          }
        });
      }
      if (delivery_id && delivery_id != "All") {
        queryBuilder = queryBuilder.where({delivery_id})
      }

      if (processed_by_user_id && processed_by_user_id != 'all') {
        queryBuilder = queryBuilder.where({"tb.processed_by_user_id": processed_by_user_id})
      }

      if (status != "ALL") {
        if (status == "ALL_PROCESSED") {
          queryBuilder = queryBuilder.whereIn("tb.status", ["PROCESSED_FORCE", "PROCESSED_AUTO", "PROCESSED_MANUAL", "PROCESSED_FORCE_AUTO"])
        } else if (status == "UNPROCESSED") {
          queryBuilder = queryBuilder.whereIn("tb.status", ["UNPROCESSED", "METADATA_APPLIED", "GPT_PARSED", "ERROR"])
        } else if (status == "PROCESSED_FORCE") {
          queryBuilder = queryBuilder.whereIn("tb.status", ["PROCESSED_FORCE", "PROCESSED_FORCE_AUTO"])
        } else {
          queryBuilder = queryBuilder.where({"tb.status": status})
        }
      }
      if (utility_company_id != "all") {
        if (utility_company_id != 'unmapped') {
          queryBuilder = queryBuilder.where({"tb.utility_company_id": utility_company_id})
        } else {
          queryBuilder = queryBuilder.whereNull("tb.utility_company_id")
        }
      }

      const countQueryBuilder = queryBuilder.clone();
      const delivery_ids = await db("textract_bills").whereNotNull("delivery_id").orderBy("id", "desc").distinct("delivery_id").pluck("delivery_id")

      const countRes = await countQueryBuilder.count("* as totalCount")
      const {totalCount} = countRes[0]

      queryBuilder = queryBuilder.offset(page * rowsPerPage)
      queryBuilder = queryBuilder.limit(rowsPerPage || 10)
      const textractBills = await queryBuilder

      return {textractBills, totalCount, delivery_ids}
  } catch(e) { console.log(e)}
}

async function update(id, changes) {
  return await db("textract_bills").where({ id }).update(changes)
}

async function updateMatchingTextractBills(id, changes) {
   try {

   
  const tb = await db("textract_bills").where({ id }).first();

  if (!tb) {
    console.error("No matching textract bill found");
    return;
  }

  const { utility_company_name, acct_num } = tb;
  let idsToChange = [];

  if (utility_company_name) {
    const idsWithName = await db("textract_bills")
      .where({ utility_company_name, utility_company_id: null })
      .pluck("id");
    idsToChange.push(...idsWithName);
  }

  if (acct_num) {
    const idsWithAcct = await db("textract_bills")
      .where({ acct_num, utility_account_id: null })
      .pluck("id");
    idsToChange.push(...idsWithAcct);
  }

  idsToChange.push(tb.id);

  if (changes.utility_company_id) {
    await buildMappingsFromBillIds(idsToChange, changes.utility_company_id)
    // await applyPreferredQueries(idsToChange, changes.utility_company_id)
  }
  
  await db("textract_bills")
    .whereIn("id", idsToChange)
    .update(changes);
  const billWithNesting = await findByWithNesting({id})

  return billWithNesting
  } catch(e) { console.log(e) }
}

async function applyPreferredQueries(tb_ids, utility_company_id) {

}

async function buildMappingsFromBillIds(ids, utility_company_id) {
  const gptCharges = await db("gpt_charges as gc")
    .join("gpt_bills as gb", "gc.gpt_bill_id", "gb.id")
    .join("textract_bills as tb", "gb.textract_bill_id", "tb.id")
    .where({"gb.archived": false})
    .whereIn("gb.textract_bill_id", ids)
  
  const gptUsages = await db("gpt_usages as gu")
    .join("gpt_bills as gb", "gu.gpt_bill_id", "gb.id")
    .join("textract_bills as tb", "gb.textract_bill_id", "tb.id")
    .where({"gb.archived": false})
    .whereIn("gb.textract_bill_id", ids)
  for (charge of gptCharges) {
    if (utility_company_id || charge.utility_company_id) {
      await LineItemMappings.create("charge", charge, utility_company_id || charge.utility_company_id)
    }
  }
  for (usage of gptUsages) {
    if (utility_company_id || charge.utility_company_id) {
      await LineItemMappings.create("usage", usage, utility_company_id || charge.utility_company_id)
    }
  }
}



module.exports = {
  list,
  findBy,
  parseMetadata,
  applyMetadata,
  findByWithNesting,
  saveNewBill,
  buildTables,
  buildExpenses,
  parseAndSaveResponse,
  search,
  getLink,
  update,
  updateMatchingTextractBills,
  listUnprocessedWhere,
  buildMappingsFromBillIds,
  buildTablesFromMysqlCells
}