const {getTimestamps} = require("../helpers/timeHelpers")
const db = require("../data/db-config")

const cleanObject = obj => Object.fromEntries(Object.entries(obj).filter(([k, v]) => v !== undefined));

const parseExpenseFromResponse = (response) => {

  if (response && response.ExpenseDocuments && response.ExpenseDocuments.length) {
    const output = {
      line_item_groups: [],
      summary_fields: []
    }

    response.ExpenseDocuments.forEach(expense => {
      // Extracting line items
      if (expense.LineItemGroups && expense.LineItemGroups.length) {
        expense.LineItemGroups.forEach((group, index) => {
          console.log(`Line Group ${index + 1}:`);
          const newGroup = []
          group.LineItems.forEach(li => {
            const newLineItem = []
            li.LineItemExpenseFields.forEach(field => {
            
              newLineItem.push({
                type: field.Type.Text,
                type_confidence: field.Type.Confidence,
                label: field.LabelDetection && field.LabelDetection.Text,
                label_confidence: field.LabelDetection && field.LabelDetection.Confidence,
                value: field.ValueDetection && field.ValueDetection.Text,
                value_confidence: field.ValueDetection && field.ValueDetection.Confidence,
              })

            })
            newGroup.push(newLineItem)
          });
          output.line_item_groups.push(newGroup)
        });
      }
      

      // Extracting summary fields
      if (expense.SummaryFields && expense.SummaryFields.length) {
        const summaryFields = []
        console.log("Summary:");
        expense.SummaryFields.forEach(field => {
          output.summary_fields.push({
            type: field.Type.Text,
            type_confidence: field.Type.Confidence,
            label: field.LabelDetection && field.LabelDetection.Text,
            label_confidence: field.LabelDetection && field.LabelDetection.Confidence,
            value: field.ValueDetection && field.ValueDetection.Text,
            value_confidence: field.ValueDetection && field.ValueDetection.Confidence,
          })
        });
      }
    })

    console.log(output);
    return output
  } else {
    console.log("No expenses found in the document.");
    return null
  }
};

  async function saveTextractExpense(options={}) {
  
    const {s3Key, params, expense} = options
    if ((!params && !s3Key) || !expense) return
    console.log("Beginning expense extraction...")
    const newBill = {
      s3_key: s3Key || params.Document.S3Object.Name,
    }
    let savedBill = await db("textract_bills").where(newBill).first()
    if (!savedBill) {
      await db("textract_bills").insert({...newBill, ...getTimestamps()})
      savedBill = await db("textract_bills").where(newBill).first()
    }
    const textract_bill_id = savedBill.id
    const summaryFields = expense.summary_fields
    for (let i in summaryFields) {
      const summaryField = summaryFields[i]
      const newFieldParams = {
        textract_bill_id,
        ...summaryField        
      } 
      let savedSummary = await db("textract_bill_expense_summaries").where(cleanObject(newFieldParams)).first()
      if (!savedSummary) {
        await db("textract_bill_expense_summaries").insert({
          ...newFieldParams,
          ...getTimestamps()
        })
      }
    }

    const lineItemGroups = expense.line_item_groups

    for (let i in lineItemGroups) {
      const lineItemGroup = lineItemGroups[i]
      const newGroup = {textract_bill_id, ord: i}
      let savedGroup = await db("textract_line_item_groups").where(newGroup).first()
      if (!savedGroup) {
        await db("textract_line_item_groups").insert({...newGroup, ...getTimestamps()})
        savedGroup = await db("textract_line_item_groups").where(newGroup).first()
      }
      for (let j in lineItemGroup) {
        const lineItem = lineItemGroup[j]
        const newLineItem = {
          textract_line_item_group_id: savedGroup.id,
          ord: j
        }
        let savedLineItem = await db("textract_line_items").where(newLineItem).first()
        if (!savedLineItem) {
          await db("textract_line_items").insert({...newLineItem, ...getTimestamps()})
          savedLineItem = await db("textract_line_items").where(newLineItem).first()
        }
        for (let k in lineItem) {
          const value = lineItem[k]
          const newCell = {
            textract_line_item_id: savedLineItem.id,
            ord: k,
            ...value
          }
          let savedCell = await db("textract_line_item_cells").where(cleanObject(newCell)).first()
          if (!savedCell) {
            await db("textract_line_item_cells").insert({...newCell, ...getTimestamps()})
          }
        }
      }


    }

  }

module.exports = {
  parseExpenseFromResponse,
  saveTextractExpense
}