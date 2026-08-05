require("dotenv").config()
const emailer = require("./utility-requests/emailer")
const EmailBuilder = require("./utility-requests/helpers/builder")
const Request = require("./utility-requests/utility-requests-model")
const db = require('./data/db-config')
const moment = require("moment")
const {getTimestamps} = require("./helpers/timeHelpers")
const {getWednesdaysThisMonth} = require("./helpers/dateHelpers")
const {emailWithCommaSepRegex} = require("./helpers/regexHelpers")
const emailRegex = /^[\W]*([\w+\-.%]+@[\w\-.]+\.[A-Za-z]{2,4}[\W]*,{1}[\W]*)*([\w+\-.%]+@[\w\-.]+\.[A-Za-z]{2,4})[\W]*$/

async function main() {
    try {

    
        const invalidEmailRegex = /\{\{|\}\}/g
        let requests = await Request.getOpenRequests()
        console.log("All due requests", requests.length)


        const day = moment().date()
        const dayOfWeek = moment().weekday()
        const lastFourWednesdaysOfMonth = getWednesdaysThisMonth()
        requests = requests.sort((a,b) => a.latest_invoice_date < b.latest_invoice_date ? 1 : -1)

        console.log(requests)
        requests = requests.filter(r => {
            if (r.exclude_from_automated_requests) return false

            if (!r.latest_invoice_date) return true

            if (r.last_support_sent && r.last_support_sent > moment().subtract(1, 'days')) {
                return false
            }

            if (!r.delivery_email || !r.delivery_email.match(emailWithCommaSepRegex)) {
                console.log("Invalid email", r.delivery_email)
                return false
            }

            if (r.follow_up_date && (moment() < moment(r.follow_up_date))) {
                return false
            }

            if (/quarterly/i.test(r.delivery_method)) {
                if (moment().subtract(100, "days") < moment(r.latest_invoice_date)) {
                    return false
                }
            } else if (/bi\-monthly/i.test(r.delivery_method)) {
                if (moment().subtract(70, "days") < moment(r.latest_invoice_date)) {
                    return false
                }
            }


            if (r.request_on_week && day != lastFourWednesdaysOfMonth[r.request_on_week - 1]) {
                return false
            } 

            return true
        })

        

        console.log(requests.length, "total requests after filter")

        requests = requests.slice(0,1)
        // console.log(requests[0])

        
        if (!requests.length) {
            console.log("NO requests")
            process.exit()
        }

        for (let i in requests) {
            const utilityRequest = requests[i]
            

            const {utility_account_id} = utilityRequest
            const newRequestEmail = await EmailBuilder.request(utilityRequest)
            console.log(newRequestEmail)
            if (/Account Number.*Property.*Last/ig.test(newRequestEmail.body) || /Varies/ig.test(newRequestEmail.body)) {
                utilityRequest.multiple = true 
            }

            if (!invalidEmailRegex.test(newRequestEmail.body)) {
                const emailRes = await emailer.send(newRequestEmail, utilityRequest)
                if (!emailRes.success) return
                const dateStamp = { last_sent_date: new Date(), updated_at: getTimestamps().updated_at }
                if (utilityRequest.multiple) {
                    
                    const accIds = (await (EmailBuilder.companyUamsFromRequest(utilityRequest, true))).filter(uam => uam.email_template_id == utilityRequest.email_template_id).map(r => r.utility_account_id)
                    if ( accIds.length > 100 ) {

                        console.log("this looks like too many accounts.", accIds.length, "accounts:", accIds)
                    } else {

                        await db("utility_account_meters")
                        .whereIn('utility_account_id', accIds)
                        .update(dateStamp)
                    }
                }  else if (newRequestEmail.isMasterAccount && utilityRequest.master_acct_num) {
                    const accIds = (await db("utility_accounts").where({master_acct_num: utilityRequest.master_acct_num })).map(r => r.id)
                    console.log("Updating", accIds.length, "accounts:", accIds)
                    if (accIds.length) {
                        await db("utility_account_meters as uam")
                        .whereIn("utility_account_id", accIds )
                        .update(dateStamp)
                    }
                }
                else {
                    
                    await db("utility_account_meters")
                    .where({ utility_account_id })
                    .update(dateStamp)
                }
            } else {
                if (utilityRequest.multiple) {
                    console.log("invalid email", newRequestEmail)
                    const accIds = (await db("utility_accounts").where({master_acct_num: utilityRequest.master_acct_num })).map(r => r.id)
                    if (accIds.length) {
                        await db("utility_accounts")
                        .whereIn("id", accIds )
                        .update({last_support_sent: new Date()})
                    }

                }
                else if (newRequestEmail.isMasterAccount) {

                    const accIds = utilityRequest.master_acct_num ? (await db("utility_accounts").where({master_acct_num: utilityRequest.master_acct_num })).map(r => r.id) : [utilityRequest.utility_account_id]
                    if (accIds.length) {
                        await db("utility_accounts")
                        .whereIn("id", accIds )
                        .update({last_support_sent: new Date()})
                    }
                }
                // Notify of needed action to configure
                else {

                    console.log("invalid email", newRequestEmail)
                    await emailer.send(await EmailBuilder.needsSupport(utilityRequest, newRequestEmail.body), utilityRequest, "NEEDS_SUPPORT")
                    await db("utility_accounts")
                        .where({ id: utility_account_id })
                        .update({last_support_sent: new Date()})
                }
            }
        }
    } catch(e) {
        console.log(e)
    }
    process.exit()
}

main()
