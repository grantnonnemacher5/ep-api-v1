const db = require("../../data/db-config")
const GPTMeter = require("./meter-model")
const GPTUsage = require("./usage-model")
const GPTCharge = require("./charge-model")
const LineItemMappings = require("../../textract/line-item-mappings-model")
const fs = require("fs")
const {getTimestamps} = require("../../helpers/timeHelpers")
const {convertDate, normalizeDateRange} = require("../../helpers/dateHelpers")
const {DateTime} = require("luxon")
const {ensureNumeric} = require("../../helpers/regexHelpers")
const {titleizeSnakeCase} = require("../../helpers/stringHelpers")
const UtilityBill = require("../../utility-bills/utility-bills-model")

const {ORDERED_RESPONSE_KEYS, cloneObjectExceptProperties} = require("../../helpers/api-json-formatter")

async function usageIsValid(u, textractBill, uams) {
  if (textractBill.configuration.no_lighting_usage) {
    if (
      /electric|lighting/i.test(u.description) && 
      !uams.find(uam => !(/electric/i.test(uam.energy_type_name)) )
    ) {
      console.log("Detected invalid usage:", u)
      return false
    }
  }
  return true
}

const DEFAULT_CHARGE_FIELDS = ["start", "end", "description", "amount", "meter_num"]
const DEFAULT_USAGE_FIELDS = ["meter_num", "start", "end", "description", "amount", "estimated", "measurement_unit", "meter_num"]
const DEFAULT_BILL_FIELDS = ["start_date", "end_date", "invoice_date", "account_number", "utility_company_name", "charges", "usages", "meters", "total_cost", "confidence", "prompt_response"]


async function create(bill, billCustomFields={}, existingGPTBill=null) {
  console.log("Saving GPT Bill with Custom Fields:", billCustomFields)

  await db("gpt_bills").insert(bill)
  const newBillId = await db.raw('SELECT LAST_INSERT_ID() as id').then(result => result[0][0].id);
  
  await Promise.all(Object.keys(billCustomFields).map(key => 
    db("gpt_bill_custom_fields").insert({
      gpt_bill_id: newBillId,
      field_name: key,
      field_value: billCustomFields[key],
      ...getTimestamps()
    })
  ));


  // fill any missed properties from the existing gpt bill
  if (existingGPTBill) {
    console.log("Found existing bill, looking for custom fields")
    const [originalBillId] = await db("utility_bills as ub")
                          .join("textract_bills as tb", "tb.id", "ub.textract_bill_id")
                          .where({"tb.id": existingGPTBill.textract_bill_id}).pluck("ub.id")
    if (originalBillId) {
      const originalUtilityBill = (await UtilityBill.find([originalBillId]))[0]
      const previousBillCustomFields = cloneObjectExceptProperties(originalUtilityBill, [...ORDERED_RESPONSE_KEYS.UtilityBill, "source", "start_date", "end_date", "meters", "meter_ids"])

      console.log("previousBillCustomFields", previousBillCustomFields)
      for (const key of Object.keys(previousBillCustomFields)) {
        const existingField = await db("gpt_bill_custom_fields").where({
          gpt_bill_id: newBillId,
          field_name: key,
        }).first()

        if (existingField && !existingField.value) {
          await db("gpt_bill_custom_fields").where({
            gpt_bill_id: newBillId,
            field_name: key,
          }).update({field_value: previousBillCustomFields[key]})
        } else if (!existingField) {
          await db("gpt_bill_custom_fields").insert({
            gpt_bill_id: newBillId,
            field_name: key,
            field_value: previousBillCustomFields[key],
            ...getTimestamps()
          })
        }
      }    
    }

  }

  return db("gpt_bills").where({
    textract_bill_id: bill.textract_bill_id,
    acct_num: bill.acct_num || null,
    archived: false
  }).first()
}

function archive(gptBill, trx = db) {
  return trx("gpt_bills").where({ id: gptBill.id }).update({ archived: true });
}

async function assertStartDate(gptBill) {
  const tb = await db("textract_bills").where({id: gptBill.textract_bill_id}).first()
  if (tb.utility_account_id) {
    const uamId = (await db("utility_account_meters").where({utility_account_id: tb.utility_account_id}).pluck("id"))[0]
    if (uamId) {
      let lastCharge,lastUsage;
      
      if (gptBill.end_date) {
        lastCharge = await db("utility_charges").where({utility_account_meter_id: uamId}).where("end_date", "<", gptBill.end_date).orderBy("end_date", "desc").first()
        lastUsage = await db("utility_usages").where({utility_account_meter_id: uamId}).where("end_date", "<", gptBill.end_date).orderBy("end_date", "desc").first()        
      } else {
        lastCharge = await db("utility_charges").where({utility_account_meter_id: uamId}).orderBy("end_date", "desc").first()
        lastUsage = await db("utility_usages").where({utility_account_meter_id: uamId}).orderBy("end_date", "desc").first()
      }

      const endDate = lastCharge ? lastCharge.end_date : lastUsage ? lastUsage.end_date : null

      if (endDate) {
        const targetStart = DateTime.fromJSDate(endDate).plus({ days: 1 })
        for (let charge of gptBill.charges) {

          if (charge.start_date && !(charge.start_date instanceof Date)) {
            charge.start_date = targetStart.toJSDate()
          }
          if (!charge.start_date || charge.start_date.getTime() == endDate.getTime()) {
            charge.start_date = targetStart.toJSDate()
          }
          
        }
        for (let usage of gptBill.usages) {
          if (usage.start_date && !(usage.start_date instanceof Date)) {
            usage.start_date = targetStart.toJSDate()
          }
          if (!usage.start_date || usage.start_date.getTime() == endDate.getTime()) {
            usage.start_date = targetStart.toJSDate()
          }
        }
        if (gptBill.start_date && gptBill.start_date.getTime() == endDate.getTime()) {
          gptBill.start_date = targetStart.toJSDate()
        }
      }
    }
  }
  return gptBill
}

const cleanAmount = (amount) => {
  // Remove $ and any whitespace, convert to float
  return parseFloat(String(amount).replace(/[^\d.-]/g, ''));
}


async function buildQueriedCharges(textractBill, start_date, end_date, gptBill, charges) {
  const queriedCharges = []
  const map = {}
  for (let query of textractBill.queries) {
    if (( query.name.includes("_charge") || query.name.includes("_credit") ) && query.name != "total_charges" && query.response) {
      if (query.response.includes("%")) continue; // Skip if response contains "%", shouldn't be used to build a charge amount.
      const numericAmount  = cleanAmount(query.response)
      const mapKey = [`${query.name}-${numericAmount}`]
      if (!isNaN(numericAmount) && !map[mapKey] && ![...charges, ...queriedCharges].find(c => c.amount == numericAmount)) {
        map[mapKey] = 1
        const newCharge = {
          meter_num: "",        
          start_date: convertDate(start_date, textractBill.invoice_date || invoice_date),
          end_date: convertDate(end_date, textractBill.invoice_date || invoice_date),
          description: titleizeSnakeCase(query.name),
          amount: numericAmount,
          gpt_bill_id: gptBill.id,
          ...getTimestamps()
        
        }
        queriedCharges.push(newCharge)
        await GPTCharge.create(newCharge)
        await LineItemMappings.create("charge", newCharge, textractBill)
      }
      
    }
  }
  return queriedCharges
}

async function buildSewerUsageIfNeeded(uams, newUsage, textractBill, usages ) {
  if (usages.find(u => /sewer/i.test(u.description) && +u.amount === +newUsage.amount)) return // if sewer usage already exists, don't create again

  if (/water/ig.test(newUsage.description) && !/fireline/ig.test(newUsage.description) && !/irrigation/ig.test(newUsage.description) && !/storm/ig.test(newUsage.description) && uams.find(uam => uam.energy_type_name.includes("SEWER")) && ( !textractBill.configuration.provides_sewer_usage )) { // This should be a generic helper to remove any irrelevant items based on uams
    console.log("Building sewer usage...")
    const sewerUsage = {
      ...newUsage,
      description: newUsage.description.replace(/Water/i, "Sewer"),
      ...getTimestamps()
    }
    await GPTUsage.create(sewerUsage)
    await LineItemMappings.create("usage", sewerUsage, textractBill)
  }
}

function normalizeGPTBillDates(gptBill) {
  c(gptBill)
  if (gptBill.usages) gptBill.usages.forEach(u => normalizeDateRange(u))
  if (gptBill.charges) gptBill.charges.forEach(c => normalizeDateRange(c))
}

function convertUsageDescriptionIfNeeded(usage, uams) {
  if (!usage.meter_num) return;

  // Clean meter numbers by removing spaces, hyphens, and slashes
  const cleanMeterNum = (num) => (num || '').toString().replace(/[\s-\/]/g, '');
  const usageMeter = cleanMeterNum(usage.meter_num);
  const MIN_SIGNIFICANT_LENGTH = 4;

  // Find matching UAM with either exact or partial match
  const matchingUam = uams.find(uam => {
    if (!uam.meter_num) return false;

    // Try exact match first
    const exactMatch = uam.meter_num === usage.meter_num;
    if (exactMatch) return true;

    // If exact fails, try partial match
    const uamMeter = cleanMeterNum(uam.meter_num);
    return (
      uamMeter.length >= MIN_SIGNIFICANT_LENGTH && 
      usageMeter.length >= MIN_SIGNIFICANT_LENGTH && 
      uamMeter.includes(usageMeter)
    );
  });

  // Apply description modifications if we found a match
  if (matchingUam) {
    if (matchingUam.energy_type_name === "FIRELINE") {
      usage.description = "Fireline " + usage.description;
    }
    if (
      matchingUam.energy_type_name === "IRRIGATION_WATER" && 
      !/irrigation/ig.test(usage.description)
    ) {
      usage.description = "Irrigation " + usage.description;
    }
  }
}

function normalizeDateRanges(charges, usages) {
  const hasDates = [...charges,...usages].some(li => li.start || li.end)

  if ((!charges.length && !usages.length) || !hasDates) {
    return [charges, usages];
  }


  let minStartDate = new Date(Math.min(...charges.map(c => new Date(c.start)), ...usages.map(u => new Date(u.start))));
  let maxEndDate = new Date(Math.max(...charges.map(c => new Date(c.end)), ...usages.map(u => new Date(u.end))));

  const updatedCharges = charges.map(charge => ({
    ...charge,
    start: minStartDate,
    end: maxEndDate
  }));

  const updatedUsages = usages.map(usage => ({
    ...usage,
    start: minStartDate,
    end: maxEndDate
  }));


  return [updatedCharges, updatedUsages];
}


async function save(response, tBillToExtract, options={}) {

  console.log("Saving wiht options:", options)
  try {
    const existingGPTBill = await db("gpt_bills").where({textract_bill_id: tBillToExtract.id, archived: false}).first()
    if (existingGPTBill) {
      await archive(existingGPTBill)
    }

    // normalizeGPTBillDates(response)

    const textractBill = await db("textract_bills").where({id: tBillToExtract.id}).first()

    textractBill.configuration = (await db("textract_configurations").where({utility_company_id: textractBill.utility_company_id}).first()) || {}

    // get TOTAL CHARGES query responses & use them later - if multiple charges, and one matches the bill total, don't build it.

    textractBill.queries = await db("textract_bill_queries").where({textract_bill_id: tBillToExtract.id}).orderBy("confidence", "desc")

    const uams = await db("utility_account_meters as uam")
                    .join("utility_meters as um", "um.id", "uam.utility_meter_id")
                    .join("energy_types as et", "et.id", "um.energy_type_id")
                    .where({"uam.utility_account_id": textractBill.utility_account_id})
                    .whereIn("uam.status", ["Active", "Onboarding"])
                    .select("uam.id", "et.name as energy_type_name", "et.id as energy_type_id", "uam.meter_num", "um.meter_num as um_meter_num")


    let {start_date, end_date, invoice_date, account_number, utility_company_name, charges, usages, meters, total_cost, confidence, prompt_response} = response
    charges = charges.filter(u => u.description)
    usages = usages.filter(u => u.description)

    start_date = start_date || textractBill.start_date;
    end_date = end_date || textractBill.end_date;

    if (textractBill.configuration.force_single_date_range) {
      const normalizedLineItems = normalizeDateRanges(charges, usages)
      charges = normalizedLineItems[0]
      usages = normalizedLineItems[1]
    }
    if (!textractBill.configuration.get_invoice_date_from_ai) {
      invoice_date = undefined;
    } 

    const newInvoiceDate = convertDate(invoice_date, textractBill.invoice_date) || textractBill.invoice_date
    const newBill = {
      total_cost,
      confidence,
      response: prompt_response || "",
      textract_bill_id: textractBill.id,
      invoice_date: newInvoiceDate, 
      acct_num: textractBill.acct_num || account_number || null,
      start_date: convertDate(start_date,  textractBill.invoice_date || invoice_date),
      end_date: convertDate(end_date,  textractBill.invoice_date || invoice_date),
      ...getTimestamps()
    }
    if (textractBill.configuration.get_invoice_date_from_ai) {
      await db("textract_bills").where({id: textractBill.id}).update({invoice_date: newInvoiceDate})
    } 
    if (textractBill.configuration.get_total_charges_from_ai) {
      const aiChargeQueryText ="What does the AI say the total charges are?"
      const existingAIChargeQuery = await db("textract_bill_queries").where({id: textractBill.id, query: aiChargeQueryText}).first()
      
      if (existingAIChargeQuery) {
        await db("textract_bill_queries").where({id: existingAIChargeQuery.id}).update({
          response: total_cost,
          confidence: 100,
          updated_at: new Date()
        });
      } else {
        await db("textract_bill_queries").insert({
          query: aiChargeQueryText,
          name: "total_charges",
          textract_bill_id: textractBill.id,
          response: total_cost,
          confidence: 100,
          ...getTimestamps()  
        });
      }
    } 

    const billCustomFields = {}
    console.log("About to look for custom fields on response:", response)
    Object.keys(response).forEach(key => {
      console.log("I see this custom field", key)
      if (!DEFAULT_BILL_FIELDS.includes(key)) {
        billCustomFields[key] = response[key];
      }
    });

    const gptBill = await create(newBill, billCustomFields, !options.first_parsing && existingGPTBill)


    if (meters && meters.length) {

      for (let i = 0; i < meters.length; i++) {
        const {meter_num, energy_type} = meters[i]
        const newMeter = {
          meter_num,        
          energy_type,
          gpt_bill_id: gptBill.id,
          ...getTimestamps()
        }
        await GPTMeter.create(newMeter)
      }   
    }
    for (let i = 0; i < charges.length; i++) {
      const c = charges[i]
      if (true || !/wastewater|(?<!SW\s)sewer/ig.test(c.description) || uams.find(uam => uam.energy_type_name.includes("SEWER"))) {

        const chargeCustomFields = {};
        Object.keys(c).forEach(key => {
          if (!DEFAULT_CHARGE_FIELDS.includes(key)) {
            chargeCustomFields[key] = c[key];
          }
        });

        const newCharge = {
          meter_num: c.meter_num,        
          start_date: convertDate(c.start, textractBill.invoice_date || invoice_date) || convertDate(start_date, textractBill.invoice_date || invoice_date),
          end_date: convertDate(c.end, textractBill.invoice_date || invoice_date) || convertDate(end_date, textractBill.invoice_date || invoice_date),
          description: c.description,
          amount: cleanAmount(c.amount),
          gpt_bill_id: gptBill.id,
          ...getTimestamps()
        }
        await GPTCharge.create(newCharge, chargeCustomFields)
        await LineItemMappings.create("charge", newCharge, textractBill)
      }
        
    }
      await buildQueriedCharges(textractBill, start_date, end_date, gptBill, charges)

      const queriedUsages = textractBill.queries.filter(q => q.name.includes("_usage") && q.response)
      
      if (textractBill.configuration.gets_usage_from_queries) {
        for (let queriedUsage of queriedUsages) {
          const numericUsage = queriedUsage ? ensureNumeric(queriedUsage.response) : null
          if (numericUsage) {
            // maybe get dates from the unused usages returned?
            const newUsage = {
              meter_num: null,        
              start_date: convertDate(start_date,textractBill.invoice_date || invoice_date),
              end_date: convertDate(end_date,textractBill.invoice_date || invoice_date),
              description: `${titleizeSnakeCase(queriedUsage.name)} (Queried)`,
              amount: numericUsage,
              estimated: false,
              measurement_unit: null,
              gpt_bill_id: gptBill.id,
              ...getTimestamps()
            }
            await GPTUsage.create(newUsage)
            await LineItemMappings.create("usage", newUsage, textractBill)
            await buildSewerUsageIfNeeded(uams, newUsage, textractBill, usages)
          }
        
        }
      } else {
        for (let i = 0; i < usages.length; i++) {
          const u = usages[i]
          if (usageIsValid(u, textractBill, uams)) {
            
            const usageCustomFields = {};
            Object.keys(u).forEach(key => {
              if (!DEFAULT_USAGE_FIELDS.includes(key)) {
                usageCustomFields[key] = u[key];
              }
            });
            const newUsage = {
              meter_num: u.meter_num,        
              start_date: convertDate(u.start,textractBill.invoice_date || invoice_date) || convertDate(start_date,textractBill.invoice_date || invoice_date),
              end_date: convertDate(u.end,textractBill.invoice_date || invoice_date) || convertDate(end_date,textractBill.invoice_date || invoice_date),
              description: u.description,
              amount: u.amount,
              estimated: u.estimated,
              measurement_unit: u.measurement_unit,
              gpt_bill_id: gptBill.id,
              ...getTimestamps()
            }
            convertUsageDescriptionIfNeeded(newUsage, uams)
            
            await GPTUsage.create(newUsage, usageCustomFields)
            await LineItemMappings.create("usage", newUsage, textractBill)
            await buildSewerUsageIfNeeded(uams, newUsage, textractBill, usages)
          }
        }
      }

      const stormUam = uams.find(uam => uam.energy_type_name.includes("STORM"));
      
      const isEmptyObject = (obj) => {
        return Object.keys(obj).length === 0;
      };

      if ((isEmptyObject(textractBill.configuration) || textractBill.configuration.storm_water_always_one_esu) && stormUam && !usages.some(u => u.description === "Storm Water ESU")) {
        
        // Look for storm-related charge in charges array
        const stormCharge = charges?.find(charge => 
          charge.description?.match(/storm/i)
        );
        
        // Use storm charge dates if available, otherwise fall back to original dates
        let usageStartDate = start_date;
        let usageEndDate = end_date;
        
        if (stormCharge?.start && stormCharge?.end) {
          usageStartDate = stormCharge.start;
          usageEndDate = stormCharge.end;
        }
        
        const newUsage = {
          meter_num: "STORM",
          start_date: convertDate(usageStartDate, textractBill.invoice_date || invoice_date),
          end_date: convertDate(usageEndDate, textractBill.invoice_date || invoice_date),
          description: "Storm Water ESU",
          amount: 1,
          estimated: false,
          measurement_unit: null,
          gpt_bill_id: gptBill.id,
          ...getTimestamps()
        };
        
        await GPTUsage.create(newUsage);
        await LineItemMappings.create("usage", newUsage, textractBill);
      }

      await db("textract_bills").where({id: textractBill.id}).update({status: "GPT_PARSED"});
        
      } catch(e) {
        console.log(e)
      }
}

async function find(id) {
  try {

    const bill = await db("gpt_bills").where({textract_bill_id: id, archived: false}).first()
    if (!bill) return null
    const nestingParams = {gpt_bill_id: bill.id}
    bill.meters = await db("gpt_meters").where(nestingParams)
    bill.charges = await db("gpt_charges").where(nestingParams)
    bill.usages = await db("gpt_usages").where(nestingParams)
    
  return bill    
  } catch(e) { console.log(e)}
}

const GPTBill = () => db("gpt_bills")

const update = async (newBillJson) => {
  const { gptBill } = newBillJson; // Destructure the incoming JSON
  const textractBillId = gptBill.textract_bill_id;
  const textractBill = await db("textract_bills").where({id: textractBillId }).first()

  try {
    const existingBill = await GPTBill().where({ textract_bill_id: textractBillId }).first();
    if (existingBill && !existingBill.archived) {
      await GPTBill().where({ id: existingBill.id }).update(
        { archived: true, updated_at: new Date() }
      );
      console.log(`Archived existing bill with ID ${existingBill.id}`);
    }
  } catch (error) {
    console.error("Error archiving existing bill:", error);
    throw error;
  }

  // Step 2: Save the new bill
  const newBillData = {
    total_cost: gptBill.total_cost,
    confidence: gptBill.confidence || null,
    response: gptBill.response || "",
    textract_bill_id: gptBill.textract_bill_id,
    invoice_date: gptBill.invoice_date,
    acct_num: gptBill.acct_num || null,
    start_date: gptBill.start_date,
    end_date: gptBill.end_date,
    created_at: new Date(),
    updated_at: new Date(),
    archived: false,
  };

  let savedBill;
  try {
    savedBill = await create(newBillData);
    await db("textract_bills").where({id: textractBill.id}).update({invoice_date: gptBill.invoice_date})
  } catch (error) {
    console.error("Error saving new bill:", error);
    throw error;
  }

  const chargePromises = gptBill.charges.map(async (charge) => {
    const newCharge = {
      meter_num: charge.meter_num || null,
      start_date: charge.start_date || gptBill.start_date,
      end_date: charge.end_date || gptBill.end_date,
      description: charge.description || "",
      amount: charge.amount || 0,
      gpt_bill_id: savedBill.id,
      created_at: new Date(),
      updated_at: new Date(),
    };

    try {
      const savedCharge = await GPTCharge.create(newCharge);
      await LineItemMappings.create("charge", savedCharge, textractBill || {});
    } catch (error) {
      console.error("Error saving charge:", error);
      throw error;
    }
  });

  // Step 4: Save usages
  const usagePromises = gptBill.usages.map(async (usage) => {
    const newUsage = {
      meter_num: usage.meter_num || null,
      start_date: usage.start_date || gptBill.start_date,
      end_date: usage.end_date || gptBill.end_date,
      description: usage.description || "Unknown Usage (Queried)",
      amount: usage.amount || 0,
      estimated: usage.estimated || false,
      measurement_unit: usage.measurement_unit || null,
      gpt_bill_id: savedBill.id,
      created_at: new Date(),
      updated_at: new Date(),
    };

    try {
      const savedUsage = await GPTUsage.create(newUsage);
      await LineItemMappings.create("usage", savedUsage, textractBill || {});
    } catch (error) {
      console.error("Error saving usage:", error);
      throw error;
    }
  });

  // Step 5: Execute all saves concurrently
  try {
    await Promise.all([...chargePromises, ...usagePromises]);
    console.log(`Successfully updated bill ${savedBill.id} with charges and usages`);
    return savedBill;
  } catch (error) {
    console.error("Error processing charges or usages:", error);
    throw error;
  }
};


module.exports = {
  create,
  save,
  find,
  assertStartDate,
  update
}