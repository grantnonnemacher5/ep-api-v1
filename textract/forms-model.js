const {getTimestamps} = require("../helpers/timeHelpers")
const db = require("../data/db-config")

function parseFromResponse(analyzeResponse) {

    const keyValues = {};

    if (analyzeResponse && analyzeResponse.AnalyzeDocumentModelVersion && analyzeResponse.Blocks) {
        analyzeResponse.Blocks.forEach(block => {
            
            if (block.BlockType === 'KEY_VALUE_SET') {
                if (block.EntityTypes && block.EntityTypes.includes('KEY')) {
                    // Key
                    let valueChild, keyChild;
                    console.log(block)
                    const key = block.Text;
                    keyChild = analyzeResponse.Blocks.find(b => b.Id === (block.Relationships[1] ? block.Relationships[1].Ids[0] : null));
                    const valueBlock = analyzeResponse.Blocks.find(b => b.Id === block.Relationships[0].Ids[0]);
                    if (valueBlock.Relationships) {
                      valueChild = analyzeResponse.Blocks.find(b => b.Id === valueBlock.Relationships[0].Ids[0]);
                      
                    }
                    const value = valueBlock ? valueBlock.Text : '';
                    console.log("keyChild", keyChild)
                    console.log("valueChild", valueChild)
                    if (keyChild && valueChild && keyChild.Text && valueChild.Text) {
                      console.log("hi")
                      const keyText = keyChild.Text
                      const valText = valueChild.Text
                      keyValues[keyText] = valText;
                    }
                }
            }
        });
    }

    console.log(keyValues);
    return keyValues
}


async function saveTextractForms(options={}) {
  const {s3Key, params, forms} = options
  if ((!params && !s3Key) || !forms) return
  const newBill = {
    s3_key: s3Key || params.Document.S3Object.Name,
  }
  let savedBill = await db("textract_bills").where(newBill).first()
  if (!savedBill) {
    await db("textract_bills").insert({...newBill, ...getTimestamps()})
    savedBill = await db("textract_bills").where(newBill).first()
  }
  const textract_bill_id = savedBill.id
  const formKeys = Object.keys(forms)
  for (let i in formKeys) {
    const formKey = formKeys[i]
    const newPairParams = {key_name: formKey, value: forms[formKey], textract_bill_id} 
    let savedPair = await db("textract_bill_forms").where(newPairParams).first()
    if (!savedPair) {
      await db("textract_bill_forms").insert({
        ...newPairParams,
        ...getTimestamps()
      })
    }
  }
}

module.exports = {
  parseFromResponse,
  saveTextractForms
}