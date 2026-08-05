const db = require("../data/db-config")
const s3Download = require("../file_upload/s3-download")
const { create } = require('xmlbuilder2');
const {generateDeterministicUUID} = require("../helpers/uuid-helpers")
const {
  serviceTypeMap,
  energyUnitMap
} = require("./urjanet-schema-mappings")

const {setOrUpdateElement} = require("../helpers/xml-helpers")

const UrjanetFields = require("../openai/prompts/schema/urjanet-fields")

const { formatForApi } = require("../helpers/api-json-formatter");
const { getSourceBills } = require("../file/file-model");
const {updateChargeTextToClientMapping} = require("../textract/shared/clientLineItems")

async function find(bill_ids, options={}) {
    
        let source_bills = []
        if (!options.ignore_source_bills) {
          console.log("Getting source bills for:", bill_ids)

          source_bills = await getSourceBills(bill_ids)
        }
        
        let chargesQuery = db("utility_bills as ub")
        .whereIn("ub.id", bill_ids)
        .leftJoin("utility_charges as uc", 'uc.utility_bill_id', 'ub.id') // Changed to LEFT JOIN
        .join('utility_charge_types AS uct', 'uct.id', 'uc.utility_charge_type_id')
        .join("utility_accounts as ua", "ua.id", "ub.utility_account_id")
        .leftJoin("textract_bills as tb", "tb.id", "ub.textract_bill_id")
        .leftJoin("gpt_charges as gptc", "gptc.id", "uc.gpt_charge_id")
        .leftJoin("gpt_bills as gptb", function () {
          this.on("gptb.textract_bill_id", "=", "tb.id").andOn("gptb.archived", "=", db.raw("FALSE"));
         })
        .select(
            "ub.invoice_date", "ub.archived", "ub.archive_reason", "ub.id as utility_bill_id", "ua.acct_num", "ub.uuid",
            "ub.metadata as bill_metadata", "ub.utility_account_id as utility_account_id", 
            "ub.created_at as bill_created_at", "uc.utility_bill_id", "utility_account_meter_id as utility_meter_id", 
            "uc.id as id", "uc.amount", "uc.start_date", "uc.end_date", "uc.estimated", 
            "uc.line_item_group_id", "uc.archived", "uc.archive_reason", "uct.name as utility_charge_type",
            "gptc.id as gpt_charge_id", "gptc.description", "tb.account_holder_name", "tb.amount_due", "tb.amount_paid", "tb.previous_balance", "gptb.id as gpt_bill_id"
        )

        
        let usagesQuery = db("utility_usages as uu")
            .join("utility_bills as ub", 'uu.utility_bill_id', 'ub.id')
            .join("utility_accounts as ua", "ua.id", "ub.utility_account_id")
            .leftJoin("textract_bills as tb", "tb.id", "ub.textract_bill_id")
            .leftJoin('utility_usage_types AS uut', 'uut.id', 'uu.utility_usage_type_id')
            .leftJoin("energy_type_measurement_units as etmu", "etmu.id", 'uu.energy_type_measurement_unit_id')
            .leftJoin("energy_type_demand_measurement_units as etdmu", "etdmu.id", 'uu.energy_type_demand_measurement_unit_id')
            .leftJoin("gpt_usages as gptu", "gptu.id", "uu.gpt_usage_id")
            .leftJoin("gpt_bills as gptb", function () {
              this.on("gptb.textract_bill_id", "=", "tb.id").andOn("gptb.archived", "=", db.raw("FALSE"));
            })
            .whereIn("ub.id", bill_ids)
            .select(
              "ub.invoice_date", "ub.original_utility_bill_id", "ub.estimated", "ub.archived", "ub.archive_reason", "ub.id as utility_bill_id", "ub.metadata as bill_metadata", "ub.utility_account_id as utility_account_id", "utility_account_meter_id as utility_meter_id", "uu.amount", 
              "uu.id as id", "uu.start_date", "uu.end_date", "uu.estimated", "ub.created_at as bill_created_at", "ua.acct_num", "ub.uuid",
              "uut.name as utility_usage_type", "uu.kbtus", "uu.lbs_co2", db.raw("IFNULL(uu.gallons, 0) as gallons"), "uu.supply", "uu.line_item_group_id", "tb.account_holder_name", "tb.amount_due", "tb.amount_paid", "tb.previous_balance",
              "uu.supply", "etmu.display_name as energy_type_measurement_unit", "etdmu.name as demand_measurement_unit", "gptu.id as gpt_usage_id", "gptu.description", "gptu.estimated as estimated_meter_read", "gptb.id as gpt_bill_id"
            )
        
        if (options.excludeArchivedBills) {
            chargesQuery.where({"ub.archived": false})
            usagesQuery.where({"ub.archived": false})
        }


        let charges = await chargesQuery;
        let usages = await usagesQuery;

        const chargesAndUsages = [...charges, ...usages]

        async function fetchCustomFields(table, idField, idValues) {
            const filteredIds = idValues.filter(Boolean);
            if (filteredIds.length === 0) {
                return {};
            }

            const rows = await db
                .from(table)
                .whereIn(idField, filteredIds)
                .select("field_name", "field_value", idField);
        
            return rows.reduce((acc, row) => {
                const id = row[idField];
                if (!acc[id]) {
                    acc[id] = {};
                }
                acc[id][row.field_name] = row.field_value;
                return acc;
            }, {});
        }

        const usageCustomFields = await fetchCustomFields(
            "gpt_usage_custom_fields as gucf",
            "gpt_usage_id",
            usages.map(u => u.gpt_usage_id).filter(Boolean)
        );

        const chargeCustomFields = await fetchCustomFields(
            "gpt_charge_custom_fields as gccf",
            "gpt_charge_id",
            charges.map(c => c.gpt_charge_id).filter(Boolean)
        );

        const billCustomFields = await fetchCustomFields(
          "gpt_bill_custom_fields as gbcf",
          "gpt_bill_id",
          [...new Set([...charges, ...usages].map(c => c.gpt_bill_id).filter(Boolean))]
        );

        const bills = {}

        for (let i in chargesAndUsages) {
            c_or_u = chargesAndUsages[i]
            
            const bill_id = c_or_u.utility_bill_id

            if (!bills[bill_id]) {
                const totalBillCharges = parseFloat(chargesAndUsages
                  .filter(c_or_u => c_or_u.utility_charge_type && c_or_u.utility_bill_id == bill_id)
                  .reduce((acc, charge) => acc + charge.amount, 0)
                  .toFixed(2)
                );
                const billJson = {
                    id: bill_id,
                    metadata: JSON.parse(c_or_u.bill_metadata),
                    created_at: c_or_u.bill_created_at,
                    master_acct_num: c_or_u.acct_num,
                    ep_object_type: "UtilityBill",
                    utility_account_id: c_or_u.utility_account_id,
                    original_utility_bill_id: c_or_u.original_utility_bill_id,
                    invoice_date: c_or_u.invoice_date,
                    account_holder_name: c_or_u.account_holder_name,
                    total_cost: totalBillCharges,
                    amount_paid: c_or_u.amount_paid,
                    previous_balance: c_or_u.previous_balance,
                    archived: !!c_or_u.archived,
                    archive_reason: c_or_u.archive_reason,
                    estimated: !!c_or_u.estimated,
                    uuid: c_or_u.uuid,
                    charges: [],
                    usages: [],
                    custom_fields: billCustomFields[c_or_u.gpt_bill_id] || {}
                }
                
                const usageProps = ["prior_read", "current_read", "prior_read_type", "current_read_type", "multiplier"];
                usageProps.forEach(prop => {
                    if (c_or_u[prop] !== null && c_or_u[prop] !== undefined) {
                        billJson[prop] = c_or_u[prop];
                    }
                });


                bills[bill_id] = formatForApi(billJson)
                const sourceBill = source_bills.find(sbf => sbf.utility_bill_id == bill_id)
                if (sourceBill) {
                    bills[bill_id].source = {
                        expiring_link: `${process.env.BASE_URL}/file?uuid=${bills[bill_id].uuid}`,
                        permalink: `${process.env.BASE_URL}/file?uuid=${bills[bill_id].uuid}`,
                    }
                }
            }
            
            if (c_or_u.utility_charge_type) {
                if (options.token) {
                    try {
                        updateChargeTextToClientMapping(c_or_u, options.token.company_id)
                    } catch(e) {
                        console.log(e)
                    }
                }

                c_or_u.custom_fields = chargeCustomFields[c_or_u.gpt_charge_id] || {}
                bills[bill_id].charges.push(formatForApi({ep_object_type: "UtilityCharge", ...c_or_u }))
            } else {
                c_or_u.custom_fields = usageCustomFields[c_or_u.gpt_usage_id] || {}
                bills[bill_id].usages.push(formatForApi({ep_object_type: "UtilityUsage", ...c_or_u, measurement_unit: c_or_u.utility_usage_type == "usage_amount" ? c_or_u.energy_type_measurement_unit : c_or_u.demand_measurement_unit }))
            }
        }
        for (let bill_id in bills) {
            let bill = bills[bill_id]
            bill.meter_ids = [ ...new Set([...bill.charges, ...bill.usages].filter(c_or_u => c_or_u.utility_bill_id == bill_id).map(c_or_u => c_or_u.utility_meter_id)) ].sort()
            bill.meters = await findMeters(bill.meter_ids)
            
            bill.start_date = [...bill.charges, ...bill.usages]
            .filter(li => options.utility_account_meter_id ? li.utility_meter_id == options.utility_account_meter_id : true)
            .reduce((min, current) => {
                return current.start_date < min.start_date ? current : min;
            }).start_date;
            bill.end_date = [...bill.charges, ...bill.usages]
            .filter(li => options.utility_account_meter_id ? li.utility_meter_id == options.utility_account_meter_id : true)
            .reduce((max, current) => {
                return current.end_date > max.end_date ? current : max;
            }).end_date;
        }

        if (options.format == "xml") {
          const xmlString = await convertUtilityBillsJsonToUrjanetXML( Object.values(bills) )
          return xmlString
        }
        return Object.values(bills)
}

async function updateMetadata(billId, newMetadata) {
    try {
        const newMetadataString = JSON.stringify(newMetadata)
        await db("utility_bills").where({id: billId}).update({metadata: newMetadataString})
        return find([billId]) 
    } catch (e) {
        console.log(e)
    }
}

async function convertUtilityBillsJsonToUrjanetXML(bills, options = {}) { // converts a 
  try {

  
    const {
      deliveryId = generateDeterministicUUID(`Invoiage-export-${Date.now()}`),
      currency = 'currency_dollars'
    } = options;


  
    // Create the root XML element with specified attributes
    const root = create({ version: '1.0', encoding: 'UTF-8' })
      .ele('gmx-rcc', { deliveryId });
  
    // Process each bill in the input array
    console.log("Entering bill loop")
    for (let bill of bills) {
      console.log("About to process bill:", bill)
      const statement = root.ele('statement', {
        oid: generateDeterministicUUID(bill.id),
        uid: bill.uuid,
        lastModified: new Date(bill.created_at).toISOString()
      });

      const totalBillUsageCharges = bill.charges.filter(c => c.charge_type == "usage_cost").reduce((acc, val) => acc + val.amount, 0)
  
      const acctNum = bill.master_acct_num || bill.charges[0]?.acct_num || bill.usages[0]?.acct_num || 'Unknown';
      const [providerName] = await db("utility_accounts as ua")
                                  .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
                                  .where({"ua.id": bill.utility_account_id})
                                  .pluck("name")
      statement.ele('summaryAccountNumber').txt(acctNum);

      // TODO - INFER ROLE as "full_service" "supply" or "delivery" based on the billed meters
      
      const uamAssocTypes = await db("utility_account_meters as uam").whereIn("id", bill.usages.map(u => u.utility_meter_id)).pluck("association_type")
      const role = uamAssocTypes.every(type => type == "DISTRIBUTION") ? "delivery" : uamAssocTypes.every(type => type == "SUPPLY") ? "supply" : "full_service"

      // Add customer provider information
      const customerProvider = statement.ele('customerProvider', {
        oid: generateDeterministicUUID(providerName),
        role: role,
        lastModified: new Date().toISOString()
      });
      customerProvider.ele('providerName').txt(providerName);
  
      // Add account details
      const accounts = statement.ele('accounts');
      const account = accounts.ele('account', {
        oid: generateDeterministicUUID(bill.id),
        uid: generateDeterministicUUID(bill.id),
        lastModified: new Date().toISOString()
      });
      account.ele('utilityAccountNumber').txt(acctNum);
      account.ele("cleanUtilityAccountNumber").txt(acctNum.replace(/[\-\_\s\.\,]/ig, ""))

      const accountSummaryData = account.ele("summaryData")

      accountSummaryData.ele('totalUsageOnlyCharge').txt(totalBillUsageCharges.toFixed(2));

      if (bill.invoice_date) {
        accountSummaryData.ele('statementDate').txt(new Date(bill.invoice_date).toISOString().split('T')[0]);
      }
      if (bill.total_cost || bill.total_cost == 0) {
        accountSummaryData.ele('totalBillAmount').txt((bill.total_cost || 0).toString());
      }
      if (bill.previous_balance || bill.previous_balance == 0) {
        accountSummaryData.ele('previousBalance').txt(bill.previous_balance.toString());
      }
  
      // Identify unique meter IDs from usages and charges
      const meterIds = new Set([
        ...bill.usages.map(u => u.utility_meter_id),
        ...bill.charges.map(c => c.utility_meter_id)
      ]);
      
  
      const meters = account.ele('meters');
      console.log("Entering meter loop")
      let propertyId;
      for (let meterId of meterIds) {

        const meterFromDb = await db("utility_account_meters as uam")
        .join("utility_meters as um", "um.id", "uam.utility_meter_id")
        .join("energy_types as et", "et.id", "um.energy_type_id")
        .join("properties as p", "um.property_id", "p.id")
        .where({"uam.id": meterId}).select("um.meter_num as um_meter_num", "uam.meter_num as meter_num", "et.name as energy_type_name", "p.id as property_id", "uam.association_type").first();

        propertyId = meterFromDb.property_id;

        const meter = meters.ele('meter', {
          oid:  generateDeterministicUUID(meterId),
          uid:  generateDeterministicUUID(meterId),
          lastModified: new Date().toISOString()
        });
        meter.ele('utilityMeterNumber').txt(meterFromDb.meter_num || meterFromDb.um_meter_num || "No meter #");
        meter.ele('cleanUtilityMeterNumber').txt(meterFromDb.meter_num || meterFromDb.um_meter_num || "None");
        meter.ele('meterConstantMultiplier').txt("0");
        meter.ele('meterConversionMultiplier').txt("0");


        meter.ele("deRegulationStatus").txt(
          meterFromDb.association_type == "DISTRIBUTION"
            ? "delivery"
            : meterFromDb.association_type == "SUPPLY"
              ? "supply"
              : "full_service"
        )
        await generateServiceLocation(propertyId, meter)

        const meterSummaryData = meter.ele('summaryData');

        const totalMeterCharges = bill.charges.filter(c => c.utility_meter_id == meterId).reduce((acc, c) => acc + c.amount, 0).toFixed(2)
        if (bill.invoice_date) {
          meterSummaryData.ele('statementDate').txt(new Date(bill.invoice_date).toISOString().split('T')[0]);
        }

        const totalMeterUsageCharges = bill.charges.filter(c => c.utility_meter_id == meterId && c.charge_type == "usage_cost").reduce((acc, c) => acc + c.amount, 0)

        meterSummaryData.ele('amountDue').txt(totalMeterCharges.toString());
        meterSummaryData.ele('totalUsageOnlyCharge').txt(totalMeterUsageCharges.toFixed(2));
        meterSummaryData.ele('totalBillAmount').txt(totalMeterCharges.toString());

        const meterMeasurementPeriod = meter.ele('measurementPeriod');

        console.log("bill.charges", bill.charges)
        console.log("meterId", meterId)

        const allMeterItems = [...bill.charges.filter(c => c.utility_meter_id == meterId), ...bill.usages.filter(c => c.utility_meter_id == meterId)];

        // Find earliest start_date and latest end_date
        const meterStartDates = allMeterItems.map(item => new Date(item.start_date));
        const meterEndDates = allMeterItems.map(item => new Date(item.end_date));

        console.log("meterStartDates", meterStartDates)
        console.log("meterEndDates", meterEndDates)
  
        const meterEarliestStartDate = new Date(Math.min(...meterStartDates));
        const meterLatestEndDate = new Date(Math.max(...meterEndDates));
  
  
        meterMeasurementPeriod.ele('startDate').txt(meterEarliestStartDate.toISOString().split('T')[0]);
        meterMeasurementPeriod.ele('endDate').txt(meterLatestEndDate.toISOString().split('T')[0]);

        const serviceType = serviceTypeMap[meterFromDb.energy_type_name] || 'other_service_type';

        meter.ele('serviceType').txt(serviceType);
  
        // Add usages for this meter
        const usagesEle = meter.ele('usages');
        console.log("meterId", meterId)
        console.log("Bill usages:", bill.usages)
        bill.usages.filter(u => u.utility_meter_id === meterId).forEach(usage => {
          console.log("building usage")
          const usageEle = usagesEle.ele('usage', {
            oid: generateDeterministicUUID(usage.id),
            lastModified: new Date(bill.created_at).toISOString()
          });

          for (let usageField of UrjanetFields.usageFields) {
            const value = usage[usageField.name]
            const urjanetMeterRegex = /meter\./i;
            if (value) {
              if (urjanetMeterRegex.test(usageField.urjanet_field_name)) {
                setOrUpdateElement(meter, 'tariffName', value);
              } else {
                setOrUpdateElement(usageEle, usageField.urjanet_field_name.replace(urjanetMeterRegex, ""), value);
              }
            }
          }


          setOrUpdateElement(usageEle, 'actualUsage', usage.amount.toString());
          setOrUpdateElement(usageEle, 'energyUnit', energyUnitMap[usage.measurement_unit] || usage.measurement_unit);
          setOrUpdateElement(usageEle, 'meterConstantMultiplier', '0');
          setOrUpdateElement(usageEle, 'meterConversionMultiplier', '0');
          setOrUpdateElement(usageEle, 'meterReadType', usage.estimated_meter_read ? 'estimated' : 'actual');
          setOrUpdateElement(usageEle, 'previousMeterReadType', usage.estimated_meter_read ? 'estimated' : 'actual'); // todo: make this logic good
          setOrUpdateElement(usageEle, 'meterReadDate', new Date(usage.end_date).toISOString().split('T')[0]);
          
          const measurementTypeMap = {
              'usage_amount': 'general_consumption',
              'demand_consumption': 'demand'
          };
          const measurementType = measurementTypeMap[usage.utility_usage_type];
          setOrUpdateElement(usageEle, 'measurementType', measurementType);

          const measurementPeriod = usageEle.ele('measurementPeriod');
          measurementPeriod.ele('startDate').txt(new Date(usage.start_date).toISOString().split('T')[0]);
          measurementPeriod.ele('endDate').txt(new Date(usage.end_date).toISOString().split('T')[0]);
        });

        if (!meter.ele('tariffName').txt()) {
          meter.ele('tariffName').txt("unknown_tariff");
        }
        const podId = meter.ele("meterPodNumber").txt();
        console.log("podId:", podId, "Type:", typeof podId);
        if (typeof podId === 'string' && podId) {
          meter.ele('cleanMeterPodNumber').txt(podId.replace(/[^\w]/ig, ""));
        }

        
  
        // Add charges for this meter
        const chargesEle = meter.ele('charges');
        console.log("meterId", meterId)
        console.log("Bill charges:", bill.charges)
        bill.charges.filter(c => c.utility_meter_id === meterId).forEach(charge => {
          console.log("building charge")
          const chargeEle = chargesEle.ele('charge', {
            oid: generateDeterministicUUID(charge.id),
            lastModified: new Date(bill.created_at).toISOString()
          });

          const CHARGE_ID_MAPPINGS = {
            "usage_cost": "usage_charge",
            "demand_cost": "demand_charge",
            "other_applied_cost": "other_charges",
            "other_unapplied_cost": "misc_charge",
            "interim_rate_adjustment": "rate_adjustment",
            "tax_cost": "tax_charge",
            "service_cost": "customer_charge"
          }

          for (let chargeField of UrjanetFields.chargeFields) {
            if (chargeField.urjanet_field_name === 'rateComponents') {
              const value = charge[chargeField.name];
              if (value) {
                chargeEle.ele(chargeField.urjanet_field_name).att('value', value);
              }
            } else {
              const value = charge[chargeField.name];
              if (value) {
                chargeEle.ele(chargeField.urjanet_field_name).txt(value);
              }
            }
          }

          // Process charge fields using setOrUpdateElement
          setOrUpdateElement(chargeEle, 'chargeId', CHARGE_ID_MAPPINGS[charge.utility_charge_type]);
          setOrUpdateElement(chargeEle, 'chargeAmount', charge.amount.toString());
          setOrUpdateElement(chargeEle, 'chargeAmountCurrency', currency);
          setOrUpdateElement(chargeEle, 'chargeActualName', charge.description || "No Name Available");
          setOrUpdateElement(chargeEle, 'chargeType', charge.utility_charge_type);

          
          const measurementPeriod = chargeEle.ele('measurementPeriod');
          measurementPeriod.ele('startDate').txt(new Date(charge.start_date).toISOString().split('T')[0]);
          measurementPeriod.ele('endDate').txt(new Date(charge.end_date).toISOString().split('T')[0]);
        });
      };

      const statementMeasurementPeriod = statement.ele('measurementPeriod')
      const accountMeasurementPeriod = account.ele('measurementPeriod')

      // Combine charges and usages into a single array
      const allItems = [...bill.charges, ...bill.usages];

      // Find earliest start_date and latest end_date
      const startDates = allItems.map(item => new Date(item.start_date));
      const endDates = allItems.map(item => new Date(item.end_date));

      const earliestStartDate = new Date(Math.min(...startDates));
      const latestEndDate = new Date(Math.max(...endDates));


      statementMeasurementPeriod.ele('startDate').txt(earliestStartDate.toISOString().split('T')[0]);
      statementMeasurementPeriod.ele('endDate').txt(latestEndDate.toISOString().split('T')[0]);



      accountMeasurementPeriod.ele('startDate').txt(earliestStartDate.toISOString().split('T')[0]);
      accountMeasurementPeriod.ele('endDate').txt(latestEndDate.toISOString().split('T')[0]);
  
      // Add summary data if available
      console.log("Doing summary data")
      const summaryData = statement.ele('summaryData');

      summaryData.ele('numberOfDaysInPeriod').txt(
        Math.ceil(
          (latestEndDate - earliestStartDate) / (1000 * 60 * 60 * 24)
        ).toString()
      )

      
      summaryData.ele('totalUsageOnlyCharge').txt(
        totalBillUsageCharges.toFixed(2)
      );

      if (bill.source) {
        account.ele('sourceURL').txt(`https://api.invoiage.ai/file?uuid=${bill.uuid}`);
      }

      for (let billField of UrjanetFields.billFields) {
        const value = bill[billField.name]
        if (bill[billField.name]) {
          summaryData.ele(billField.urjanet_field_name).txt(value)
        }
      }

      if (bill.invoice_date) {
        summaryData.ele('statementDate').txt(new Date(bill.invoice_date).toISOString().split('T')[0]);
      }

      // if (bill.amount_due != null) {
      //   summaryData.ele('amountDue').txt((bill.amount_due || bill.total_cost || 0).toString());
      // }
      if (bill.total_cost != null) {
        summaryData.ele('totalBillAmount').txt((bill.total_cost || 0).toString());
      }
      // if (bill.previous_balance !== null) {
      //   summaryData.ele('previousBalance').txt(bill.previous_balance.toString());
      // }
      // if (bill.amount_paid !== null) {
      //   summaryData.ele('recentPayments').txt(bill.amount_paid.toString());
      // }

      // Add serviceAddress based on the Property object
      if (propertyId) {
        const property = await getResponseProperty(propertyId)
        const address = summaryData.ele('serviceAddress');
        address.att('oid', generateDeterministicUUID(property.id));
        address.att('lastModified', new Date(property.updated_at).toISOString());
        
        if (property.street1) {
          address.ele('streetBldgLine1').txt(property.street1);
        }
        if (property.street2) { // Only add if non-empty
          address.ele('streetBldgLine2').txt(property.street2);
        }
        if (property.city) {
          address.ele('city').txt(property.city);
        }
        if (property.state) {
          address.ele('state').txt(property.state);
        }
        if (property.country) {
          address.ele('country').txt(property.country);
        }
        if (property.zip_code) {
          address.ele('postalCode').txt(property.zip_code);
        }
      }
    };
  
    // Generate and return the formatted XML string
    console.log("about to run root.end")
    return root.end({ prettyPrint: true });
  } catch(err) {
    console.log("Error building XML:", err)
  }
}

async function getResponseProperty(pid) {
  const prop = await db("properties as p")
  .join("buildings", function() {
      this.on("p.info_id", "=", "buildings.id").andOn('p.info_type', '=', db.raw('?', ['Building']) )
  })
  .join("addresses", function() {
      this.on("p.id", "=", "addresses.addressable_id").andOn('addresses.addressable_type', '=', db.raw('?', ['Property']) )
  })
  .join("building_primary_construction_types as bpct", "bpct.id", "buildings.primary_constr_type_id")
  .join("primary_uses as pu", "buildings.primary_use_id", "pu.id")
  .join("building_story_types as bst", "bst.id", "buildings.story_type_id")
  .join("energy_types as het", "het.id", "p.heating_energy_type_id")
  .join("energy_types as cet", "cet.id", "p.cooling_energy_type_id")
  .join("companies as c", 'c.id', 'p.company_id')
  .leftJoin("weather_stations as ws", "ws.id", "p.weather_station_id")
  .where("p.id", "=", pid)
  .select("p.id as id", "p.metadata", "p.name",  "c.name as company_name", "p.sq_ft", "p.cutoff_date as data_current_through", "p.status", "p.created_at", "p.updated_at", "ws.alpha_id as weather_station_alpha_id", "addresses.street1", "addresses.street2", "addresses.city", "addresses.state", "addresses.country", "addresses.zip_code", "addresses.longitude", "addresses.latitude", "cet.name as cooling_energy_type", "het.name as heating_energy_type", "buildings.year_built", "buildings.energystar_certified", "bpct.name AS construction_type", "pu.name as primary_use", "bst.name as story_type")
  .first()
  
  prop.metadata = JSON.parse(prop.metadata)
  prop.ep_object_type = "Property"
  const formattedProp = formatForApi(prop, "property")

  return formattedProp
}

async function generateServiceLocation(propertyId, meter) {
  if (!propertyId) {
    console.warn('No propertyId provided');
    return;
  }

  try {
    const property = await getResponseProperty(propertyId);
    if (!property) {
      console.warn(`No property found for propertyId: ${propertyId}`);
      return;
    }

    const serviceLocation = meter.ele('serviceLocation');
    serviceLocation.att('oid', generateDeterministicUUID(property.id));
    serviceLocation.att('lastModified', new Date(property.updated_at).toISOString());

    // Add address element if any address fields are present
    if (property.street1 || property.street2 || property.city || property.state || property.country || property.zip_code) {
      const address = serviceLocation.ele('address');
      address.att('oid', generateDeterministicUUID(property.street1));
      address.att('lastModified', new Date(property.updated_at).toISOString());
      if (property.street1) {
        address.ele('streetBldgLine1').txt(property.street1);
      }
      if (property.street2) {
        address.ele('streetBldgLine2').txt(property.street2);
      }
      if (property.city) {
        address.ele('city').txt(property.city);
      }
      if (property.state) {
        address.ele('state').txt(property.state);
      }
      if (property.country) {
        address.ele('country').txt(property.country);
      }
      if (property.zip_code) {
        address.ele('postalCode').txt(property.zip_code);
      }
    }

    // Add facilityNumber if available
    if (property.facilityNumber) {
      serviceLocation.ele('facilityNumber').txt(property.facilityNumber || 0);
    }

    // Add description if available
    if (property.name) {
      serviceLocation.ele('description').txt(property.name);
    }

    // Add additionalAddresses if available
    if (property.additionalAddresses && Array.isArray(property.additionalAddresses)) {
      const additionalAddresses = serviceLocation.ele('additionalAddresses');
      property.additionalAddresses.forEach(addr => {
        const address = additionalAddresses.ele('address');
        if (addr.street1) {
          address.ele('streetBldgLine1').txt(addr.street1);
        }
        if (addr.street2) {
          address.ele('streetBldgLine2').txt(addr.street2);
        }
        if (addr.city) {
          address.ele('city').txt(addr.city);
        }
        if (addr.state) {
          address.ele('state').txt(addr.state);
        }
        if (addr.country) {
          address.ele('country').txt(addr.country);
        }
        if (addr.zip_code) {
          address.ele('postalCode').txt(addr.zip_code);
        }
      });
    }

    return serviceLocation;
  } catch (error) {
    console.error(`Error generating serviceLocation for propertyId ${propertyId}:`, error);
    throw error;
  }
}

const findMeters = async (ids) => {
  try {
  if (["number", "string"].includes(typeof ids)) {
      ids = [ids]
  }
  const uams = await db("utility_account_meters as uam")
  .join("energy_type_measurement_units as etmu", 'etmu.id', 'uam.expected_measurement_unit_id')
  .join("utility_meters as um", "um.id", "uam.utility_meter_id")
  .join("properties as p", "p.id", "um.property_id")
  .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
  .join("energy_types as et", "et.id", "um.energy_type_id")
  .join('utility_companies as uc', 'uc.id', 'ua.utility_company_id')
  .leftJoin("energy_type_demand_measurement_units as etdmu", 'etdmu.id', 'um.demand_measurement_unit_id')
  .whereIn('uam.id', ids)
  .select( "ua.id as account_id", "ua.status as account_status", "ua.created_at as account_created_at", "ua.updated_at as account_updated_at", 
  "ua.latest_invoice_date", "ua.delivery_method", "ua.delivery_name", "ua.delivery_email", "ua.master_acct_num", "ua.online_access_url", 
  "uam.id as meter_id", "uam.customer_meter_id", "ua.acct_num", "ua.metadata as account_metadata", "uam.*", "uc.name as utility_company_name", 
  "etmu.display_name as measurement_unit",'um.*', 'p.name as property_name', 
  'et.name as energy_type', 'etdmu.name as demand_measurement_unit', 'uam.utility_meter_id as meter_wrapper_id')
  

    const meters = uams.map(
      uam => formatForApi({
          ...uam,
          id: uam.meter_id,
          ep_object_type: "UtilityMeter",
          metadata: JSON.parse(uam.metadata),
          utility_account: formatForApi({
          ep_object_type: "UtilityAccount", 
          ...uam,
          id: uam.account_id,
          created_at: uam.account_created_at,
          updated_at: uam.account_updated_at,
          status: uam.account_status,
          metadata: JSON.parse(uam.account_metadata)
        }),
      })
    )


  
  
  return meters
  } catch(err) {
      console.log(err)
  }

}



module.exports = {
    find,
    updateMetadata,
    convertUtilityBillsJsonToUrjanetXML,
    findMeters
}