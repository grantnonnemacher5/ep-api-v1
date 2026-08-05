require("dotenv").config()
const db = require("../data/db-config")
const UtilityBill = require("../utility-bills/utility-bills-model")
const Uam = require("../utility-account-meters/utility-account-meter-model")
const { formatForApi } = require("../helpers/api-json-formatter")

async function find(acc_id) {
    try {
        const account = await db("utility_accounts as ua").where('ua.id', '=', acc_id)    
        .join('utility_companies as uc', 'uc.id', 'ua.utility_company_id')
        .select('ua.*', 'uc.name as utility_company_name')
        .first()

        const uams = await db("utility_account_meters as uam")
                        .where("utility_account_id", '=', acc_id)
        
        account.ep_object_type = "UtilityAccount"
        account.utility_meters = await Uam.find(uams.map(uam => uam.id))
        account.utility_meters.forEach(m => delete m.utility_account)
        account.metadata = JSON.parse(account.metadata)
        
        return formatForApi(account)
    } catch(e) {
        console.log(e)
    }
}

async function list(ids) {
    try {

        const accounts =    await db("utility_accounts as ua").whereIn('ua.id', ids)
                                .join('utility_companies as uc', 'uc.id', 'ua.utility_company_id')
                                .select('ua.*', 'uc.name as utility_company_name')

        return accounts.map((a => formatForApi({ep_object_type: "UtilityAccount", ...a, metadata: JSON.parse(a.metadata)})));
    } catch (e) {
        console.log(e)
    }
}



async function updateMetadata(accountId, newMetadata) {
    try {
        const newMetadataString = JSON.stringify(newMetadata)
        await db("utility_accounts").where({id: accountId}).update({metadata: newMetadataString})
        return find(accountId) 
    } catch (e) {
        console.log(e)
    }
}

async function getBills(accId, options={}) {
    
        // Make sure metadata ids are meaningfully interpreted
        try {
    
        let account = await find(accId)

        let billIdsQuery = db("utility_bills as ub")
                            .where("ub.utility_account_id", '=', accId)
                            .select('ub.id as bill_id')
                            
        let bill_ids = await billIdsQuery;
        console.log(`Found ${bill_ids.length} bill ids:`, bill_ids)
        bill_ids = bill_ids.map(b => b.bill_id)

        const uams = await db("utility_account_meters as uam")
                        .where("utility_account_id", '=', accId)

        account.bills = await UtilityBill.find(bill_ids, {token: options.token})
        account.utility_meters = await Uam.find(uams.map(uam => uam.id))
        account.utility_meters.forEach(m => delete m.utility_account)
        account.ep_object_type = "UtilityAccount"

        return formatForApi(account)
    } catch(e) {
        console.log(e)
    }
    
}




module.exports = {
    find,
    updateMetadata,
    list,
    getBills
}