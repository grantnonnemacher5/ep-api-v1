const { getCompanyUams } = require("../utility-account-meters/utility-account-meter-model");
const db = require("../data/db-config")
const {find} = require("./utility-bills-model")

async function getClientDays(token) {
  try {

    const uams = await getCompanyUams(token.company_id)
    
    const billDateTimes = await db("utility_usages as uc")
    .join("utility_bills as ub", "ub.id", "uc.utility_bill_id")
    .whereIn("utility_account_meter_id", uams.map(uam => uam.id))
    .pluck("ub.created_at")


    const daysWithBills = [...new Set(
      billDateTimes.map(date => {
        const d = new Date(date);
        if (isNaN(d)) return null; // Handle invalid dates
        return d.toISOString().split('T')[0]; // Convert to YYYY-MM-DD
      }).filter(date => date !== null) // Remove invalid dates
    )].sort(); // Sort in ascending order

  
    return daysWithBills
  } catch(e) {
    console.log(e)
  }

}


async function getDaysBills(date, token, format, options={}) {
  try {
    
    const uams = await getCompanyUams(token.company_id);
    
    const billIds = await db("utility_usages as uc")
      .join("utility_bills as ub", "ub.id", "uc.utility_bill_id")
      .whereIn("utility_account_meter_id", uams.map(uam => uam.id))
      .whereRaw("DATE(ub.created_at) = ?", [date])
      .distinct("ub.id")
      .pluck("ub.id");
      


    return find(billIds, { format, excludeArchivedBills: options.excludeArchivedBills });
  } catch(e) {
    console.log(e)
  }
}

module.exports = {
  getClientDays,
  getDaysBills
}