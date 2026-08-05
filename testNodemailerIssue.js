require("dotenv").config()
const emailer = require("./utility-requests/emailer")
const EmailBuilder = require("./utility-requests/helpers/builder")
const Request = require("./utility-requests/utility-requests-model")
const db = require('./data/db-config')
const moment = require("moment")
const {getTimestamps} = require("./helpers/timeHelpers")
const {DateTime} = require("luxon")
const UtilityAccountMeter = require("./utility-account-meters/utility-account-meter-model")
const {findGapsForUAM, findGapsForAccount} = require("./utility-account-meters/utility-account-meter-model")
const Hive = require("./hive/client")

async function doIssue() {
    try {
        const invalidEmailRegex = /\{\{|\}\}/g

        let issues = (await Request.getIssues()).issues
        
        issues = issues.filter(i => !i.exclude_from_automated_issues)
        issues = issues.sort((a,b) => (a.property_issue_contact || a.company_issue_contact || a.c1_issue_contact) ? -1 : 1)
        issues = issues.filter(i => (["Missing Invoice"].includes(i.billing_status) && (!i.last_issue_sent_date || (moment(i.last_issue_sent_date) < moment().subtract(21, "days")))) || // this should be 21 days
                            (["Contact Info Needed OFF","Login Issue", "Authorization Update", "Account Update"].includes(i.billing_status) && (!i.last_issue_sent_date || (moment(i.last_issue_sent_date) < moment().subtract(21, "days"))) && DateTime.now().day >= DateTime.now().daysInMonth - 7)) //  this should be one month, last week in month
        issues = issues.filter(i => !(i.billing_status == "Missing Invoice" && !i.hive_action_id))
        issues = issues.filter(i => !(i.billing_status == "Login Issue" && !i.online_access_username))
        issues = issues.filter(i => !(i.billing_status == "Contact Info Needed" && !i.delivery_email))
        issues = issues.filter(i => !i.last_support_sent || i.last_support_sent < moment().subtract(7, 'days'))
        
        console.log("Issues remaining:", issues.length)
        issues = issues.slice(0,1)

        for (let i in issues) {
            const issue = issues[i]
            console.log(issue)
            const newIssueEmail = await EmailBuilder.issue(issue)
            if (!newIssueEmail) process.exit()
            console.log(newIssueEmail)

            if (!invalidEmailRegex.test(newIssueEmail.body)) {
                await emailer.send(newIssueEmail, issue, "Issue")
                const accounts = await EmailBuilder.updateRelevantIssueFields(issue, "last_issue_sent_date")
                await Hive.handleIssue(issue, null, accounts)

            } else {
                console.log("invalid email", newIssueEmail)
                await db("utility_accounts").where({id: issue.utility_account_id}).update({last_support_sent: new Date()})
                await emailer.send(await EmailBuilder.needsSupport(issue, newIssueEmail), issue, "NEEDS_SUPPORT")
                await EmailBuilder.updateRelevantIssueFields(issue, "last_support_sent")
            }
            process.exit()
        }
    } catch(e) {
        console.log(e)
    }   
    process.exit()
}

doIssue()