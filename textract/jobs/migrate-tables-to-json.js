const db = require("../../data/db-config")
const {buildTablesFromMysqlCells, buildTables} = require("../textract-bills-model")
const {getTimestamps}  = require("../../helpers/timeHelpers")

async function main() {
  try {

    const textractBills = await db("textract_bills as tb")
      .join("textract_bill_tables as tbt", "tbt.textract_bill_id", "tb.id")
      .orderBy("tb.id", "desc")
      .distinct("tb.id as id")

    for (let textractBill of textractBills) {
      try {

      console.log("Processing textractBill", textractBill.id)
      const billParams = { textract_bill_id: textractBill.id }
      const savedJson = await db("textract_tables_json").where(billParams).first()
      if (savedJson) continue
      
      const tableData = await buildTablesFromMysqlCells(billParams)
      
      await db("textract_tables_json").insert({
        ...billParams,
        table_data_json: JSON.stringify(tableData),
        ...getTimestamps()
      })
      } catch(e) {
        console.log(e)
      }
      
    }
  } catch(e) { console.log(e) }
}

main()