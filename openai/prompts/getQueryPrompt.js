module.exports = (params) => `Act as if you're a data scientist. You have a MySQL view named RAW_BILLS_DAILY with the following schema:
  
${params.schema} 

The first rows look like this: 

${params.rows_sample}

Based on this data, write a SQL query to answer the following question: ${params.query}. Return the SQL query ONLY. Do not include any additional explanation.`