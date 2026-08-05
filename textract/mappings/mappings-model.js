const db = require("../../data/db-config")

const {UNPROCESSED_STATUSES} = require("../textract-constants")

const sortUnprocessedToFront = (a,b) => {
  return a.unprocessedCount > 0 && b.unprocessedCount === 0
    ? -1
    : a.unprocessedCount === 0 && b.unprocessedCount > 0 
      ? 1
      : 0
}

async function listLineItemsForCompany(cid, token, company_id) {
  if (!token.admin || !company_id) {
    company_id = token.company_id;
  }

  const chargeMappings = await db("textract_bill_charge_mappings").where({utility_company_id: cid, company_id }).orderBy("ack", "asc")
  const usageMappings = await db("textract_bill_usage_mappings").where({utility_company_id: cid, company_id }).orderBy("ack", "asc")
  return {chargeMappings, usageMappings}
}

async function listUtilities(token) {
  try {
    const utilityIds = await db("textract_bill_charge_mappings").where({company_id: token.company_id}).distinct("utility_company_id").pluck("utility_company_id")

    const companies = await db("utility_companies")
    .leftJoin(
      db("textract_bills")
        .select("id", "utility_company_id")
        .whereIn("status", UNPROCESSED_STATUSES)
        .where({company_id: token.company_id})
        .as("filtered_bills"),
      "utility_companies.id",
      "filtered_bills.utility_company_id"
    )
    .whereIn("utility_companies.id", utilityIds)
   
    .select("utility_companies.*")
    .count("filtered_bills.id as unprocessedCount")
    .groupBy("utility_companies.id")
    .orderBy("utility_companies.name", "asc");

    const unmappedUtilityIds = await utilityIdsWithUnmapped(token)

    companies.forEach( c => c.has_unmapped = unmappedUtilityIds.includes(c.id) )

    return companies.sort(sortUnprocessedToFront)
  } catch(e) { 
    console.log(e) 
  }
}

async function utilityIdsWithUnmapped(token) {
  const chargeUtilityIds = await db("textract_bill_charge_mappings").where({ ack: false, company_id: token.company_id }).distinct("utility_company_id").pluck("utility_company_id")
  const usageUtilityIds = await db("textract_bill_usage_mappings").where({ ack: false, company_id: token.company_id }).distinct("utility_company_id").pluck("utility_company_id")
  return [ ...new Set([...chargeUtilityIds, ...usageUtilityIds])]
}

/**
 * Updates a mapping record in the specified role's textract bill mappings table.
 * For admin users (company_id === 11), the update is filtered only by id.
 * For non-admin users, the update is filtered by both id and company_id.
 *
 * @param {number} id - The ID of the mapping record to update.
 * @param {string} role - The role determining the table name (e.g., 'user', 'admin').
 * @param {Object} [changes={}] - The changes to apply to the mapping record.
 * @param {Object} token - The decoded JWT containing company_id.
 * @returns {Promise} A promise resolving to the database update result.
 */
function updateMapping(id, role, changes = {}, token) {
  // Ensure changes.ack is set to true
  changes.ack = true;

  // Determine if the user is an admin based on company_id
  const isAdmin = token.company_id === 11;

  // Build the query for the specified role's table
  const query = db(`textract_bill_${role}_mappings`).where({ id });

  // Add company_id filter for non-admin users
  if (!isAdmin) {
    query.where({ company_id: token.company_id });
  }

  // Execute the update query with the provided changes
  return query.update(changes);
}

module.exports = {
  listLineItemsForCompany,
  listUtilities,
  updateMapping,
  utilityIdsWithUnmapped
}