const db = require("../data/db-config")
const { getTimestamps } = require("../helpers/timeHelpers")

const MASKED_PASSWORD = "*********"

async function list(company_id, options={}) {
  console.log("Getting authorizations for ", company_id)
  const authorizations = options.admin 
    ?  await db("express_onboardings").orderBy("id", "desc") 
    : await db("express_onboardings").where({company_id}).orderBy("id", "desc")
  const companyUuid = (await db("companies").where({id: company_id}).pluck("uuid"))[0]
  console.log({authorizations, companyUuid})
  authorizations.forEach(auth => auth.online_access_password = MASKED_PASSWORD)
  return {authorizations, companyUuid}
}

async function getFormLink(company_id) {
  const companyUuid = (await db("companies").where({id: company_id}).pluck("uuid"))[0]
  return `${process.env.REACT_APP_URL}/credentials-transfer/${companyUuid}`
}

async function addAccount(auth_id, account) {
  try {
    console.log("account:", account)
    const {account_number, utility_company_id, online_access_password, online_access_url, online_access_username} = account
    let existingAccount = await db("utility_accounts").where({utility_company_id, acct_num: account_number}).first();

    if (!existingAccount) {
      const [newAccountId] = await db("utility_accounts").insert({
        delivery_method: "Invoyage Online",
        status: "Inactive",
        acct_num: account_number,
        utility_company_id,
        online_access_password, 
        online_access_url, 
        online_access_username,
        ...getTimestamps()
      });

      existingAccount = await db("utility_accounts").where({id: newAccountId}).first();
    }

    await db("express_onboardings_utility_accounts").insert({
      utility_account_id: existingAccount.id,
      express_onboarding_id: auth_id,
      data_start_date: account.data_start_date || null,
      ...getTimestamps()
    });

    return existingAccount;
  } catch (err) {
    console.error("Error adding account:", err);
    throw err; 
  }
}

async function updateAccount(params) {
  try {
    const { utility_account_id, status, data_start_date } = params;

    // Validate input
    if (!utility_account_id) {
      throw new Error('Utility account ID is required');
    }

    // Prepare update object with only provided fields
    const updateData = {};
    if (status) {
      // Optionally validate status against allowed values
      const validStatuses = ['Active', 'Inactive'];
      if (!validStatuses.includes(status)) {
        throw new Error(`Invalid status value: ${status}. Must be one of ${validStatuses.join(', ')}`);
      }
      updateData.status = status;
    }
    if (data_start_date) {
      // Validate date format (assuming ISO date string, e.g., '2023-01-01')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data_start_date)) {
        throw new Error('Invalid data_start_date format. Must be YYYY-MM-DD');
      }
      updateData.data_start_date = data_start_date;
    }

    // Check if there's anything to update
    if (Object.keys(updateData).length === 0) {
      throw new Error('No valid fields provided for update');
    }

    // Update the utility account
    const updatedCount = await db('utility_accounts')
      .where({ id: utility_account_id })
      .update({
        ...updateData,
        updated_at: db.fn.now(), // Optional: track when the record was updated
      });

    if (updatedCount === 0) {
      throw new Error(`Utility account with ID ${utility_account_id} not found`);
    }

    // Fetch and return the updated account
    const updatedAccount = await db('utility_accounts')
      .where({ id: utility_account_id })
      .first();

    return updatedAccount;
  } catch (error) {
    console.error('Error updating utility account:', error.message);
    throw error; // Re-throw to let the caller (e.g., API route) handle the error
  }
}

async function updateAuthorization(id, params) {
  try {
    console.log(params)
    const { status, online_access_url, online_access_username, online_access_password, errors } = params;

    const paramsToUpdate = { status,  online_access_url, online_access_username, online_access_password, errors }

    await db("express_onboardings")
      .where({ id })
      .update(paramsToUpdate);

  return db("express_onboardings")
    .where({ id })
    .first();
  } catch(e) {
    console.log(e)
  }
}

async function find(id, token={}) {
  const authorization = await db("express_onboardings").where({id}).first()
  const onboardedAccountIds = await db("express_onboardings_utility_accounts")
    .where("express_onboarding_id", "=", id)
    .pluck("utility_account_id")
  const accounts = onboardedAccountIds.length 
    ? await db("utility_accounts").whereIn("id", onboardedAccountIds) 
    : []
  const utilityCompanies = accounts.length 
    ? await db("utility_companies").whereIn("id", accounts.map(acc => acc.utility_company_id)) 
    : []

  // index utility companies in a hash table
  const utilityCompanyMap = {}
  for (let company of utilityCompanies) {
    utilityCompanyMap[company.id] = company
  }

  // assign utility company to each account
  for (let account of accounts) {
    account.utility_company = utilityCompanyMap[account.utility_company_id]
  }

  if (!token.admin) {
    authorization.online_access_password = MASKED_PASSWORD
  }
  
  authorization.accounts = accounts
  return authorization
}

async function create(creds) {
  const [newId] = await  db("express_onboardings").insert(creds)

  return db("express_onboardings").where({id: newId})
}




module.exports = {
  list,
  create,
  find,
  addAccount,
  updateAccount,
  updateAuthorization,
  getFormLink
}