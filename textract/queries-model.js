const {getTimestamps} = require("../helpers/timeHelpers")
const db = require("../data/db-config")

function parseFromResponse(analyzeResponse) {
  const queries = []
  if (analyzeResponse && analyzeResponse.Blocks) {
    analyzeResponse.Blocks.forEach(block => {
      if (block.BlockType === 'QUERY') {
        const newQuery = {}
        newQuery.query = block.Query.Text
        newQuery.name = block.Query.Alias
        
        let responses = []
        if (block.Relationships) {
          block.Relationships.forEach(relationship => {
            if (relationship.Type === 'ANSWER') {
              let cellBlocks = analyzeResponse.Blocks.filter(b => relationship.Ids.includes(b.Id));
              for (let cellBlock of cellBlocks) {
                if (cellBlock.BlockType === "QUERY_RESULT") {
                  if (cellBlock.Confidence && cellBlock.Confidence > 20) {
                    responses.push({text: cellBlock.Text, confidence: cellBlock.Confidence  })
                  }
                }

              }
            }
          });
        }
        
        if (responses.length) {
          // console.log("Considering query...", block.Query.Text)
          // console.log(`sorting ${responses.length} responses...`, responses)
          responses = responses.sort((a,b) => (+b.confidence || 0) - (+a.confidence || 0) )
          newQuery.response = responses[0].text
          newQuery.confidence = responses[0].confidence
        }
  
        queries.push(newQuery)
      }
    });
  }
  return queries.sort((a,b) => (+b.confidence || 0) - (+a.confidence || 0))
}

async function getPreferredQueries(utility_company_id) {
  const queries = await db("textract_configuration_queries_utility_companies as tcquc")
  .join("textract_configuration_queries as tcq", "tcq.id", "tcquc.configuration_query_id")
  .where({utility_company_id})
  const companyQueries = await db("textract_configuration_queries as tcq")
                                .join("textract_configurations as tc", "tc.id", "tcq.textract_configuration_id")
                                .where("tc.utility_company_id", "=", utility_company_id)
  return [...queries, ...companyQueries].map(q => q.query)
}

async function saveTextractQueries(options={}) {
  const {params, queries, s3Key} = options
  if ((!params && !s3Key) || !queries) return
  const newBill = {
    s3_key: s3Key || params.Document.S3Object.Name,
  }
  let savedBill = await db("textract_bills").where(newBill).first()
  if (!savedBill) {
    await db("textract_bills").insert({...newBill, ...getTimestamps()})
    savedBill = await db("textract_bills").where(newBill).first()
  }
  const textract_bill_id = savedBill.id

  for (let i in queries) {
    const query = queries[i]
    const queryParams = {query: query.query, textract_bill_id}
    let savedQuery = await db("textract_bill_queries").where(queryParams).first()
    if (!savedQuery) {
      await db("textract_bill_queries").insert({
        textract_bill_id,
        ...query,
        ...getTimestamps()
      })
    }
  }
}

module.exports = {
  parseFromResponse,
  saveTextractQueries,
  getPreferredQueries
}