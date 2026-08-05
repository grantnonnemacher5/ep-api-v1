require ("dotenv").config()

const db = require("../data/db-config")

const doRequest = require("./doRequest")
const Spreadsheet = require("./spreadsheet-model")
const AUTOMATION_STATS_SHEET_ID = "1rQ74Mhsgs23YUGLlT0BkcheiLPIDrUvtRvdR7AKbsH8"

const oneMonthAgo = _ => new Date(Date.now() - (32 * 24 * 60 * 60 * 1000));

async function main() {
    try {


    const ujAutoBills = await db("utility_bills").whereNotNull("urjanet_bill_id")
    .andWhere({created_by_user_id: 0, archived: false})
    .andWhere("created_at", ">=", oneMonthAgo())
    
    
    // Previously manual bills now processed manually via ardem
    const manualArdemBills = await db("ardem_bills as ab")
    .join("utility_account_meters as uam", "ab.utility_account_meter_id", "uam.id")
    .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
    .where("ab.status", "=", "PROCESSED_MANUAL")
    .andWhere("ab.created_at", ">=", oneMonthAgo())
    .andWhere("ua.delivery_method", "!=", "ARDEM Online")
    .andWhere("ua.delivery_method", "!=", "ARDEM Online Quarterly")
    .andWhere("ua.delivery_method", "!=", "ARDEM Online Bi-monthly")
    .andWhere("ua.delivery_method", "!=", "Urjanet Online")
    .andWhere("ua.delivery_method", "!=", "Urjanet Online Quarterly")
    .andWhere("ua.delivery_method", "!=", "Urjanet Online Bi-Monthly")
    .andWhere("ua.delivery_method", "!=", "Urjanet Mailed")
    
    // AUTOMATED "Online" ardem bills, that were urjanet before
    const autoArdemUJBills = await db("ardem_bills as ab").where("ab.status", "=", "PROCESSED_AUTO")
    .join("utility_account_meters as uam", "ab.utility_account_meter_id", "uam.id")
    .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
    .andWhere("ab.created_at", ">=", oneMonthAgo())
    .andWhere(function() {
        this.where("ua.delivery_method", "=", "ARDEM Online")
        this.orWhere("ua.delivery_method", "=", "ARDEM Online Bi-monthly")
        this.orWhere("ua.delivery_method", "=", "ARDEM Online Quarterly")
        this.orWhere("ua.delivery_method", "=", "Urjanet Online")
        this.orWhere("ua.delivery_method", "=", "Urjanet Online Quarterly")
        this.orWhere("ua.delivery_method", "=", "Urjanet Online Bi-Monthly")
        this.orWhere("ua.delivery_method", "=", "Urjanet Mailed")
    })
    
    // AUTOMATED ardem bills that were manual
    const autoArdemManualBills = await db("ardem_bills as ab").where("ab.status", "=", "PROCESSED_AUTO")
    .join("utility_account_meters as uam", "ab.utility_account_meter_id", "uam.id")
    .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
    .join("utility_bills as ub", "ub.ardem_bill_id", "ab.id")
    .andWhere("ub.archived", "=" , false)
    .andWhere("ua.delivery_method", "!=", "ARDEM Online")
    .andWhere("ua.delivery_method", "!=", "ARDEM Online Quarterly")
    .andWhere("ua.delivery_method", "!=", "ARDEM Online Bi-monthly")
    .andWhere("ua.delivery_method", "!=", "Urjanet Online")
    .andWhere("ua.delivery_method", "!=", "Urjanet Online Quarterly")
    .andWhere("ua.delivery_method", "!=", "Urjanet Online Bi-Monthly")
    .andWhere("ua.delivery_method", "!=", "Urjanet Mailed")
    .andWhere("ab.created_at", ">=", oneMonthAgo())

    const editedAutoBillCount = autoArdemManualBills.filter(b => {b.original_utility_bill_id}).length

    const autoArdemUJCount = autoArdemUJBills.length
    const ujAutoCount = ujAutoBills.length;
    const manualArdemBillCount = manualArdemBills.length + editedAutoBillCount
    const autoArdemManualBillCount = autoArdemManualBills.length - editedAutoBillCount

    doRequest(api => Spreadsheet.updateValues(api, AUTOMATION_STATS_SHEET_ID, {range: `I4:J7`, rows:    [[ujAutoCount, null],
                                                                                                        [null,         null], 
                                                                                                        [autoArdemUJCount, autoArdemManualBillCount],
                                                                                                        [null, manualArdemBillCount]]}))
    } catch(e) {
        console.log(e)
        process.exit()
    }
}
main();