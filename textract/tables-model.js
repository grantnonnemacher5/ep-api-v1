const {getTimestamps} = require("../helpers/timeHelpers")
const db = require("../data/db-config")

function parseFromResponse(analyzeResponse) {
  console.log("Parsing Tables.... ", Date.now())
  const tables = []
  if (analyzeResponse && analyzeResponse.Blocks) {
    analyzeResponse.Blocks.forEach(block => {
      if (block.BlockType === 'TABLE') {
        // create table
        let title = "";
        let page = block.Page || null;
        let rows = [];
  
        // Iterate through relationships to find cells
        if (block.Relationships) {
          block.Relationships.forEach(relationship => {
            if (relationship.Type === 'TABLE_TITLE') {
              relationship.Ids.forEach(titleId => {
                let titleBlock = analyzeResponse.Blocks.find(b => b.Id === titleId);
                if (titleBlock.Relationships) {

                  titleBlock.Relationships.forEach(titleRelationship => {
                    
                    let titleText = titleRelationship.Ids.map(wordId =>
                      analyzeResponse.Blocks.find(b => b.Id === wordId)
                    ).filter(w => w.BlockType == "WORD").map(wordBlock => wordBlock.Text).join(' ');
                      
                      title = titleText;
                  });
                }
              })
            }
            if (relationship.Type === 'CHILD') {
              relationship.Ids.forEach(cellId => {
                let cellBlock = analyzeResponse.Blocks.find(b => b.Id === cellId);
                if (cellBlock && cellBlock.BlockType === 'CELL') {
                  let rowIndex = cellBlock.RowIndex - 1;
                  let colIndex = cellBlock.ColumnIndex - 1;
                  if (!rows[rowIndex]) rows[rowIndex] = [];

                  let cellText = ""
  
                  // Iterate through relationships to find words within the cell
                  if (cellBlock.Relationships) {
                    cellBlock.Relationships.forEach(cellRelationship => {
                      if (cellRelationship.Type === 'CHILD') {
                        cellText = cellRelationship.Ids.map(wordId =>
                          analyzeResponse.Blocks.find(b => b.Id === wordId)
                        ).map(wordBlock => wordBlock.Text).join(' ');
  
                      }
                    });
                  }
                  rows[rowIndex][colIndex] = cellText;
                }
              });
            }
          });
        }
  
        tables.push({rows, page, title})
      }
    });
  }
  console.log("Done parsing tables", Date.now())
  return tables
}


async function saveTextractTables(options={}) {
  try {


    const {params, tables, s3Key} = options
    if ((!params && !s3Key) || !tables) return
    const newBill = {
      s3_key: s3Key || params.Document.S3Object.Name,
    }
    let savedBill = await db("textract_bills").where(newBill).first()
    if (!savedBill) {
      await db("textract_bills").insert({...newBill, ...getTimestamps()})
      savedBill = await db("textract_bills").where(newBill).first()
    }
    const textract_bill_id = savedBill.id

    const formattedTables = []
    
    for (let tableNum in tables) {
      // save to nosql db
      
      let table = tables[tableNum];
      const tableParams = {
        textract_bill_id,
        ord: tableNum,
        page: table.page,
        title: table.title,
        rows: table.rows,
        ...getTimestamps(),
      };

      formattedTables.push(tableParams)
    }

      await db("textract_tables_json").insert({
        textract_bill_id,
        table_data_json: JSON.stringify(formattedTables),
        ...getTimestamps()
      });
    }
    catch(e) {
      console.log("error saving tables json", e)
    }

}

module.exports = {
  parseFromResponse,
  saveTextractTables
}