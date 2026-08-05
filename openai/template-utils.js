const db = require("../data/db-config")
const {DateTime} = require("luxon");
const { getCurrentYear } = require("../helpers/dateHelpers");
const UrjanetFields = require("./prompts/schema/urjanet-fields")

async function applyTemplateData(prompt, textractBill) {
  try {
    const promptData = {}
    const {utility_account_id, s3_key} = textractBill
    if (utility_account_id) {
      const utilityAccount = await db("utility_accounts").where({id: utility_account_id}).first()
      if (utilityAccount.latest_invoice_date) {
        promptData.latest_invoice_date = DateTime.fromJSDate(utilityAccount.latest_invoice_date).toLocaleString(DateTime.DATE_FULL)
      }
      promptData.acct_num = utilityAccount.acct_num
      const meters = await db("utility_account_meters as uam")
      .join("utility_meters as um", "um.id", "uam.utility_meter_id")
      .join("energy_types as et", "et.id", "um.energy_type_id")
      .join("energy_type_measurement_units as etmu", "etmu.id", "uam.expected_measurement_unit_id")
      .where({utility_account_id: utility_account_id})
      .whereNotIn("uam.status", ["Inactive", "Delete"])
      .select("uam.meter_num as uam_meter_num", "um.meter_num", "et.name as energy_type_name", "etmu.display_name as measurement_unit_display_name", "uam.latest_usage_date", "uam.status", "uam.association_type")
      promptData.meterInventory = meters.filter(m => m.status != "Inactive");
      promptData.energy_types = [...new Set(meters.map(uam => uam.energy_type_name)) ]
      promptData.meter_numbers = [...new Set(meters.map(uam => [uam.uam_meter_num, uam.meter_num]).flat()) ]
      const uamNoteContents = await db("utility_account_meter_notes as uamn").join("utility_account_meters as uam", "uam.id", "uamn.utility_account_meter_id").where({"uamn.issue": false, "uam.utility_account_id": utility_account_id}).pluck("uamn.content")
      promptData.uam_notes = uamNoteContents;
      promptData.processing_notes = uamNoteContents.filter(note => /\[AI-PROCESSING\]/ig.test(note))
    } 
    const { meter_numbers, acct_num, uam_notes, latest_invoice_date, energy_types, meterInventory, processing_notes } = promptData;

    function getMeterInventory(meters, options = {}) {
      return meters
        .filter(meter => ["Active", "Onboarding"].includes(meter.status))
        .map(meter => {
          const meterNumber = meter.uam_meter_num || meter.meter_num || "No meter number";
          const energyType = meter.energy_type_name || "Unknown type";
          const unit = meter.measurement_unit_display_name || "unknown unit";
    
          let line = `${meterNumber} - ${energyType} - Measures usage in ${unit}`;
    
          if (options.include_latest_usage && meter.latest_usage_date) {
            const dateStr = DateTime.fromJSDate(meter.latest_usage_date).toFormat('yyyy-MM-dd');
            line += ` - Latest Usage: ${dateStr}`;
          }
    
          if (options.include_association_type && meter.association_type) {
            line += ` - ${meter.association_type}`;
          }
    
          return line;
        })
        .join("\n");
    }

    if (processing_notes && processing_notes.length) {
      prompt = prompt.replace(/{{PROCESSING_NOTES}}/ig, `Consider and apply these important, account-specific processing notes:\n${processing_notes.join("\n")}`);
    } 

    if ( meterInventory && meterInventory.length) {

      prompt = prompt.replace(/{{METER_INVENTORY}}/ig, getMeterInventory(promptData.meterInventory))
      prompt = prompt.replace(/{{METER_INVENTORY}}/ig, getMeterInventory(promptData.meterInventory))
      prompt = prompt.replace(/{{METER_INVENTORY_WITH_LATEST_USAGE_DATE}}/ig, getMeterInventory(promptData.meterInventory, {include_latest_usage: true}))
      prompt = prompt.replace(/{{METER_INVENTORY_WITH_SUPPLY_DISTRIBUTION}}/ig, getMeterInventory(promptData.meterInventory, {include_association_type: true}))
      prompt = prompt.replace(/{{METER_INVENTORY_WITH_ACTUAL_ETMU_NAME}}/ig, getMeterInventory(promptData.meterInventory, {actual_name: true}))
      prompt = prompt.replace(/{{LATEST_USAGE_DATE}}/ig, promptData.meterInventory.reduce((latest, meter) => {
        const meterDate = DateTime.fromJSDate(meter.latest_usage_date)
        return latest > meterDate ? latest : meterDate
      }, new Date(0)).toFormat('yyyy-MM-dd'))
    }
    if (s3_key) {
      prompt = prompt.replace(/{{S3_KEY}}/ig, s3_key)
    }
    if (meter_numbers) {
      prompt = prompt.replace(/{{METER_NUMBERS}}/ig, meter_numbers.join(","));
    }
    if (acct_num) {
      prompt = prompt.replace(/{{ACCT_NUM}}/ig, acct_num);
    }
    if (uam_notes && uam_notes.length) {
      prompt = prompt.replace(/{{UTILITY_ACCOUNT_METER_NOTES}}/ig, uam_notes.join("\n"));
    }

    if (latest_invoice_date) {
      prompt = prompt.replace(/{{LATEST_INVOICE_DATE}}/ig, latest_invoice_date);
    }

    prompt = prompt.replace(/{{CURRENT_YEAR}}/ig, getCurrentYear())
    prompt = prompt.replace(/{{TODAYS_DATE}}/ig, DateTime.now().toFormat('yyyy-MM-dd'))
    if (energy_types) {
      prompt = prompt.replace(/{{ENERGY_TYPES}}/ig, energy_types.join(", "))
    }

    prompt = prompt.replace(/{{INVOICE_DATE}}/ig, textractBill.invoice_date ? DateTime.fromJSDate(textractBill.invoice_date).toFormat('MM/dd/yyyy') : "< invoice_date_not_found >")
    
    prompt = prompt.replace(/{{URJANET_BILL_FIELDS}}/ig, UrjanetFields.getBillFieldsString())
    prompt = prompt.replace(/{{URJANET_CHARGE_FIELDS}}/ig, UrjanetFields.getChargeFieldsString())
    prompt = prompt.replace(/{{URJANET_USAGE_FIELDS}}/ig, UrjanetFields.getUsageFieldsString())

    if (prompt.includes("{{QUERIED_DATE_RANGE}}") && textractBill.start_date && textractBill.end_date) {
        const startDateFormatted = DateTime.fromJSDate(textractBill.start_date).toFormat('yyyy-MM-dd');
        const endDateFormatted = DateTime.fromJSDate(textractBill.end_date).toFormat('yyyy-MM-dd');
        prompt = prompt.replace(/{{QUERIED_DATE_RANGE}}/ig, `${startDateFormatted} to ${endDateFormatted}`);
    }

    const totalCharges = textractBill.queries && [ ...new Set(textractBill.queries.filter(q => q.name == "total_charges").sort((a,b) => (b.confidence || 0) - (a.confidence || 0)).map(q => q.response)) ][0] // .join(",")
    if (totalCharges) {
      prompt = prompt.replace(/{{TOTAL_CHARGES}}/ig, totalCharges)
    }

    return prompt
  } catch (error) {
    console.error("Error applying template data:", error);
    throw error;
  }
}

module.exports = {
  applyTemplateData
}