const db = require("../../data/db-config")
const _ = require('lodash');

const {getUamMeterHistory} = require("../../reports/uam-reports");
const { getCompanyUams } = require("../../utility-account-meters/utility-account-meter-model");
const {uams} = require("../../admin/utility-companies/utility-companies-model");
const { urlshortener } = require("googleapis/build/src/apis/urlshortener");

async function getUamData(utility_account_meter_id, company_id) {

  console.log("getting UAM data for UAM ", utility_account_meter_id)

  if (company_id && company_id != 11) {
    console.log("company_id", company_id)
    const companyUams = await getCompanyUams(company_id)
    const companyUamIds = companyUams.map(uam => +uam.uam_id)
    console.log("company_uams", companyUamIds)
    console.log("uam id", utility_account_meter_id)
    if (!companyUamIds.includes(+utility_account_meter_id)) return
  }
  
  try {
    const twentySixMonthsAgo = new Date();
    twentySixMonthsAgo.setMonth(twentySixMonthsAgo.getMonth() - 26);
    // const billData = await db("raw_bill_daily")
    //   .where({utility_account_meter_id})
    //   .andWhere('end_date', '>=', twentySixMonthsAgo)
    //   .andWhere("bill_archived_status", "0")
    //   .orderBy("end_date", "asc");

    const billData = await getUamMeterHistory(utility_account_meter_id, {newer_than: twentySixMonthsAgo})

    const uam = await db("utility_account_meters as uam") // get supply or distribution options
    .join("utility_meters as um", "um.id", "uam.utility_meter_id")
    .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
    .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
    .join("energy_types as et", "et.id", "um.energy_type_id")
    .join("properties as p", "p.id", "um.property_id")
    .join("energy_type_measurement_units as etmu", "etmu.id", "uam.expected_measurement_unit_id")
    .where("uam.id", utility_account_meter_id)
    .whereNot({"uam.status": "Delete"})
    .orderBy("et.id")
    .select("uam.*", "um.meter_num as um_meter_num", 
    "um.premise_num", "um.id as utility_meter_id", 
    "ua.id as utility_account_id", "ua.acct_num", "ua.delivery_method", "ua.delivery_name", "ua.delivery_email", "ua.third_party_eligible",
    "ua.online_access_username", "ua.online_access_password", "ua.online_access_url", 
    "et.display_name", "et.id as energy_type_id",
    "p.name as property_name", "p.id as property_id", 
    "uc.name as utility_company_name", "uc.id as utility_company_id", "etmu.display_name as measurement_unit_name")
    .first()


    const accountUams = (
      await uams(
        uam.utility_account_id, 
        {
          include_bills: true, 
          start_date: twentySixMonthsAgo, 
          end_date: new Date(),
          utility_account_meter_id
        }
      )
    ).uams

    console.log("I see these accountUams:", accountUams)

    const uamWithCalendarData = accountUams.find(uamWithCalendar => uamWithCalendar.id == uam.id)

    return {
      billData: billData, 
      uam: {...uamWithCalendarData, ...uam}
    }
  } catch (error) {
    console.debug(`Error fetching UAM data for ID ${utility_account_meter_id}:`, error);
    throw error; // Rethrow after logging
  }
}

async function getMeterData(utility_account_meter_id, company_id) {

  try {
    if (company_id && company_id != 11) {
      // Confirm ownership of UAM for non-admin users
      const companyUams = await getCompanyUams(company_id)
      const companyUamIds = companyUams.map(uam => +uam.uam_id)
      if (!companyUamIds.includes(+utility_account_meter_id)) return
    }
  
    const [utility_meter_id] = await db("utility_account_meters").where({id: utility_account_meter_id}).pluck("utility_meter_id")
    const twentySixMonthsAgo = new Date();
    twentySixMonthsAgo.setMonth(twentySixMonthsAgo.getMonth() - 26);

    const uams = await db("utility_account_meters")
      .where({utility_meter_id})
      .whereNot("status", "=", "Delete")

    const billData = []
    
    for (let uam of uams) {
      const uamData = await getUamMeterHistory(uam.id, {newer_than: twentySixMonthsAgo})
      billData.push(...uamData)
      console.log(uamData[0])
    }

    return {
      billData: groupBySupplyAndComputeFields(billData), 
      uam: uams[0]
    }
  } catch (error) {
    console.debug(`Error fetching UAM data for ID ${utility_account_meter_id}:`, error);
    throw error; // Rethrow after logging
  }
}

function groupBySupplyAndComputeFields(billData) {

  const groupedData = {};

  // Group by start_date and end_date
  for (const entry of billData) {
    const key = `${entry.start_date.toISOString()}_${entry.end_date.toISOString()}`;
    if (!groupedData[key]) {
      groupedData[key] = [];
    }
    groupedData[key].push(entry);
  }
  
  // Process each group into the result array
  const result = [];
  
  for (const key in groupedData) {
    const group = groupedData[key];

    const start_date = group[0].start_date;
    const end_date = group[0].end_date;
  
    // Initialize sums for numerical fields
    const periodData = {
      start_date,
      end_date,
      measurement_unit: group[0]['Measurement Unit'], // Assuming consistent within group
      ['Measurement Unit']: group[0]['Measurement Unit'], // Assuming consistent within group
      invoice_date: group[0]['invoice_date'],
      utility_bill_id: group[0]['utility_bill_id'],
      utility_account_id: group[0]['utility_account_id'],
      usage_amount: 0,
      demand_amount: 0,
      kbtus: 0,
      usage_cost: 0,
      demand_cost: 0,
      tax_cost: 0,
      other_applied_cost: 0,
      other_unapplied_cost: 0,
      interim_rate_cost: 0,
      service_cost: 0,
      total_invoice_cost: 0
    };
  
    // Sum numerical fields
    const hasSupply = group.some(entry => entry.supply_charge || entry.supply_usage);
    const hasNonSupply = group.some(entry => !(entry.supply_charge || entry.supply_usage));
    const hasBothSupplyAndDistribution = hasSupply && hasNonSupply

    for (const entry of group) {
      periodData.usage_amount += (hasBothSupplyAndDistribution && entry.supply_usage) ? 0 : (entry.usage_amount || 0);
      periodData.demand_amount += entry.demand_amount || 0;
      periodData.kbtus += entry.kbtus || 0;
      periodData.usage_cost += entry.usage_cost || 0;
      periodData.demand_cost += entry.demand_cost || 0;
      periodData.tax_cost += entry.tax_cost || 0;
      periodData.other_applied_cost += entry.other_applied_cost || 0;
      periodData.other_unapplied_cost += entry.other_unapplied_cost || 0;
      periodData.interim_rate_cost += entry.interim_rate_cost || 0;
      periodData.service_cost += entry.service_cost || 0;
      periodData.total_invoice_cost += entry.total_invoice_cost || 0;
    }
  
    // Check for both supply and non-supply entries

    console.log("group", group)
    console.log("hasSupply", hasSupply)
    console.log("hasNonSupply", hasNonSupply)
    // Compute supply and distribution costs only if both types are present
    if (hasSupply && hasNonSupply) {
      periodData.total_supply_cost = group
        .filter(entry => entry.supply_charge || entry.supply_usage)
        .reduce((sum, entry) => sum + entry.total_invoice_cost, 0);
      periodData.total_distribution_cost = group
        .filter(entry => !(entry.supply_charge || entry.supply_usage))
        .reduce((sum, entry) => sum + entry.total_invoice_cost, 0);
    }
  
    result.push(periodData);
  }
  
  // Sort result array by start_date
  result.sort((a, b) => a.start_date - b.start_date);

  return result;

}

async function listUams(requestBody) {
  const {date, createdBy, source, client, company_id} = requestBody

  
  try {
    const query = db("utility_account_meters as uam")
      .join("utility_meters as um", "um.id", "uam.utility_meter_id")
      .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
      .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
      .join("energy_types as et", "et.id", "um.energy_type_id")
      .join("properties as p", "p.id", "um.property_id")
      .join("energy_type_measurement_units as etmu", "etmu.id", "uam.expected_measurement_unit_id")
      .leftJoin("utility_bills as ub", "uam.utility_account_id", "ub.utility_account_id")
      .where("ub.archived",  "=", false)
      .whereNotIn("uam.status", ["Inactive", "Delete", "Static"])
      .whereNot("uam.self_entered", "=", true)
      .orderBy(["uc.name", "ua.acct_num", "um.meter_num"]);

    if (source) {
      query.where({original_creation_source: source})
    }

    if (company_id && +company_id != 11) {
      console.log("Hi in conditional 1")
      const companyUams = await getCompanyUams(company_id)
      const companyUamIds = companyUams.map(uam => uam.uam_id)
      console.log(companyUamIds)
      query.whereIn("uam.id", companyUamIds)
    } else if (client && client != "all" && +client != 11) {
      console.log("Hi in conditional 2. This is the company id,", company_id)
      query.leftJoin("textract_bills as tb", "tb.id", "ub.textract_bill_id")
          .where("tb.company_id", "=", client)
    } else if (+client == 11) {
      console.log("Hi in conditional 3. This is the company id,", company_id)
      query.leftJoin("textract_bills as tb", "tb.id", "ub.textract_bill_id")
      .where(function () {
        this.where("tb.company_id", "=", client)
          .orWhereNull("tb.id");
      });
    }
    

    if (createdBy == "Auto") {
      query.where({created_by_user_id: 0})
    }
    else if (createdBy == "Manual") {
      query.whereNot({created_by_user_id: 0})
    }
    else if (/\d+/.test(`${createdBy}`)) {
      query.where({created_by_user_id: createdBy})
    }

    if (date !== "all") {
      const startDate = new Date(date);
      const endDate = new Date(date);
      endDate.setDate(endDate.getDate() + 1);

      query.whereBetween("ub.created_at", [startDate, endDate])
           
    } else {
      query.orderBy(["uc.name", "ua.acct_num", "um.meter_num"]);
    }

    console.log("Executing UAM list query:", query.groupBy("uam.id").toSQL())

    const rows = await query
      .groupBy("uam.id")
      .select(
        "uam.*",
        "um.meter_num as um_meter_num",
        "um.premise_num",
        "um.id as utility_meter_id",
        "ua.id as utility_account_id",
        "ua.acct_num",
        "ua.delivery_method",
        "ua.delivery_name",
        "ua.delivery_email",
        "ua.third_party_eligible",
        "ua.online_access_username",
        "ua.online_access_password",
        "ua.online_access_url",
        "et.display_name",
        "et.id as energy_type_id",
        "p.name as property_name",
        "p.id as property_id",
        "uc.name as utility_company_name",
        "uc.id as utility_company_id",
        "etmu.display_name as measurement_unit_name"
      );
      console.log("Returning ", rows.length, " uam rows")

    return rows;
  } catch (e) {
    console.log(e);
    return [];
  }
}

async function listMeters(requestBody) {
  try {
    const uams = await listUams(requestBody)
    const meters = _.uniqBy(uams, uam => uam.utility_meter_id)
    console.log("Returning ", meters.length, " Meters")
    return meters
  } catch (e) {
    console.log(e);
    return [];
  }
}



module.exports = {
  getUamData,
  listUams,
  listMeters,
  getMeterData
}