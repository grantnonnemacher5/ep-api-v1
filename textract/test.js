// Import required AWS SDK clients and commands for Node.js
require("dotenv").config()
const { saveTextractTables, saveTextractQueries } = require("./textract-helpers")
const Tables = require("./tables-model")
const Queries = require("./queries-model")
const {writeFileSync, readFileSync} = require("fs")
const {analyze, asyncAnalyze, analyzeExpense} = require("./textract-helpers")
const TextractBill = require("./textract-bills-model")
const Configurations = require("./configurations-model")
const Forms = require("./forms-model")
const AWS = require("aws-sdk")
const db = require("../data/db-config")
const s3Helpers = require("./s3-helpers")
const { parseExpenseFromResponse, saveTextractExpense } = require("./expense-model")

const textract  = new AWS.Textract({
  accessKeyId: process.env.S3_ACCESS_KEY_ID,
  secretAccessKey: process.env.S3_SECRET_KEY,
  signatureVersion: 'v4',
  region: 'us-east-2'
})

const queries =  [ 
  {
    Text: 'What is the invoice date?', 
    Alias: 'invoice_date',
    Pages: [
      '1'
    ]
  },
  {
    Text: 'What is the date range for Pickup Service provided?', 
    Alias: 'date_range',
    Pages: [
      '1'
    ]
  },
  {
    Text: 'Who is the utility provider issuing this bill?', 
    Alias: 'utility',
    Pages: [
      '1'
    ]
  }
]

const key = 'ml/out.pdf'

const S3Object = {
  Bucket: process.env.S3_BUCKET_NAME,
  Name: key
}

// Set params
const params = {
  Document: {
    S3Object,
  },
  FeatureTypes: ['QUERIES'],
  QueriesConfig: {
    Queries: queries
  }
}


// textract.analyzeDocument(params, function (err, data) {
//   if (err) console.log(err, err.stack); // an error occurred
//   else {
//     writeFileSync( "./analysis.json", JSON.stringify(data) )
//   }     
// });

Configurations.findBy({name: "Invoice Metadata"}).then(r => {
  const params = {
    Document: {
      S3Object,
    },
    FeatureTypes: ['QUERIES'],
    QueriesConfig: {
      Queries: r.queryParams
    }
  }
  
  // asyncAnalyze(params).then(r => {
  //   writeFileSync("./metadataResults.json", JSON.stringify(r))
  //   const queries = Queries.parseFromResponse(r)
  //   // Write function to apply metadata to db
  //   console.log(queries)
  // }).catch(e => console.log(e))
  
  // analyzeExpense(params).then(r => {
    //   writeFileSync("./expenseResults.json", JSON.stringify(r))
    //   const queries = Queries.parseFromResponse(r)
    //   // Write function to apply metadata to db
    //   console.log(queries)
    // }).catch(e => console.log(e))
  })
  

  
// const expenseResponse = JSON.parse(readFileSync("./expenseResults.json"))
// const expense = parseExpenseFromResponse(expenseResponse)
// console.log({expense, params})
// saveTextractExpense({expense, params})



async function buildExpenses(billParams) {
  try {
    const tableValues = await db("textract_line_item_groups as tlig")
    .join("textract_line_items AS tli", "tli.textract_line_item_group_id", "tlig.id")
    .join("textract_line_item_cells AS tlic", "tlic.textract_line_item_id", "tli.id")
    .where(billParams)
    
    const tables = [[[]]]
    console.log(tableValues[0])
    let currentTableId = tableValues[0].textract_line_item_group_id
    let currentRowId = tableValues[0].textract_line_item_id
    for (let i in tableValues) {
      const tableValue = tableValues[i]
      console.log(currentRowId)
      if (tableValue.textract_line_item_group_id != currentTableId) {
        tables.push([[tableValue.content]])
        currentTableId = tableValue.textract_line_item_group_id,
        currentRowId = tableValue.textract_line_item_id
      } else if (tableValue.textract_line_item_id != currentRowId) {
        tables[tables.length - 1].push([tableValue.content])
        currentRowId = tableValue.textract_line_item_id
      } else {
        tables[tables.length-1][tables[tables.length-1].length - 1].push(tableValue)
      }
      
    }

    const summaries = await db("textract_bill_expense_summaries").where(billParams)
    const output = {tables, summaries}

    return output
  } catch(e) { console.log(e) }
}
buildExpenses({textract_bill_id: 1}).then(console.log).catch(console.log)

// parseAnalyzeExpenseResponse(expenseResponse)
  

// SAVING TABLES from cached response
// const analyzeResponse = JSON.parse(readFileSync("./analyzewithforms.json"))

// const forms = Forms.parseFromResponse(analyzeResponse)
// const tables = Tables.parseFromResponse(analyzeResponse)
// Forms.saveTextractForms({forms, params})
// console.log(forms)

// const queries = Queries.parseFromResponse(analyzeResponse)
// console.log(tables)
// console.log(queries)

// saveTextractTables({tables, params})
// console.log("queries", queries)
// saveTextractQueries({queries, params})

// s3Helpers.getAllContents("ml/")