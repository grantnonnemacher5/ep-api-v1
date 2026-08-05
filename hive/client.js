const axios = require("axios")
const {DateTime} = require("luxon")
const db = require("../data/db-config")
const {findGapsForUAM, findGapsForAccount} = require("../utility-account-meters/utility-account-meter-model")
var userId = "37Lestn4przxCsmYj";
var workspaceId = "rBJLFzyBuurbhkXpj";
var apiKey = "2c7c58091a5efd0e9ab962b19e996b6b";
var baseUrl = "https://app.hive.com/api/v1/";

var queryBase = "?user_id=" + userId + "&api_key=" + apiKey


module.exports = {
    createAction,
    updateAction,
    newActionFromEmail,
    createComment,
    getComments,
    handleIssue,
    getLabels,
    getAction,
    createLabel
}

async function newActionFromEmail(email, billing_status) {
    var newAction = {
        projectId: "4YjZbvvbT59YnWtfE", // 360 energy test proj
        workspace: workspaceId,
        title: email.subject,
        description: email.body.split("\n").join("<br>").replace(/<br><br>/g, "<br>"),
        assigned_to: userId,
    }
    var res = await createAction(newAction)

    res = await updateAction(res.data, {status: billing_status})

    return res.data
}

function createAction(newAction) {
    return doRequest("actions/create", "POST", newAction)
}

function getAction(id) {
    return doRequest(`actions/${id}`, "GET")
}

function createComment(params) {
    if (process.env.NODE_ENV != "production") return
    const {actionId, body} = params
    const envString = process.env.NODE_ENV == "production" ? "" : `[${process.env.NODE_ENV.toUpperCase()}]`
    return doRequest(`actions/${actionId}/comments`, "POST", {body: `${envString} [SYSTEM] ${body}`})
}

function getComments(params) {
    const {actionId} = params
    return doRequest(`actions/${actionId}/comments`, "GET")
}

function getLabels() {
    return doRequest(`workspaces/rBJLFzyBuurbhkXpj/labels`, "GET")
}
function createLabel(label) {
    return doRequest(`workspaces/rBJLFzyBuurbhkXpj/labels`, "POST", label)
}

function updateAction(action, updates) {
    console.log(updates)
    return doRequest(`actions/${action.id}`, "PUT", updates)
}

async function handleIssue(issue, recipientEmail, accounts) {
    if (process.env.NODE_ENV != "production") return
    try {

        if (!issue.hive_action_id) return
        console.log("Updating hive action", issue.hive_action_id)
        let emailContacted, comment, gapString;
        if (issue.billing_status == "Missing Invoice") {
            emailContacted = recipientEmail || (issue.missing_invoice_contact || issue.delivery_email || issue.utility_company_issue_contact || issue.property_issue_contact || issue.company_issue_contact || issue.c1_issue_contact)
            let gaps = []
            gaps = await findGapsForUAM(issue.utility_account_meter_id)
            if (!gaps.length) {
                gaps = await findGapsForAccount(issue.utility_account_id)
            } else {
                gapString = `${gaps[gaps.length - 1][0].toLocaleString()} to ${gaps[gaps.length - 1][1].toLocaleString()}`
                comment = `Sent email to ${emailContacted} on ${DateTime.now().toLocaleString()} requesting data from ${gapString}`  
            }
        } else {
            emailContacted = recipientEmail || (issue.property_issue_contact || issue.company_issue_contact || issue.c1_issue_contact)
        }
        
        await createComment({actionId: issue.hive_action_id, body: comment || `Sent email to ${emailContacted} on ${DateTime.now().toLocaleString()} `})
        
        const res = await getComments({ actionId: issue.hive_action_id })
        const comments = res.data;
        const currentAttempts = !gapString 
                                    ? comments.filter(c => c.body.includes(emailContacted) && !c.body.includes(DateTime.now().toLocaleString()) && /\d+\/\d+\/\d+/.test(c.body) )
                                    : comments.filter(c => c.body.includes(emailContacted) && c.body.includes(gapString))
        // if (currentAttempts.length >= 4) {
        //     await db("utility_accounts").whereIn("id", accounts ? accounts.map(a => a.id) : [issue.utility_account_id]).update({exclude_from_automated_issues: true})
        //     await createComment({actionId: issue.hive_action_id, body: `4 or more ${issue.billing_status} emails have been sent to ${emailContacted}. This account's issue automations have been paused. Please investigate.`})
        //     await updateAction({id: issue.hive_action_id}, {status: "Attention"})
        // }
    } catch(e) {
        console.log(e)
        return
    }
}

function doRequest(endpoint, method, body, queryString="") {
    var qs = queryBase + queryString;

    var url = baseUrl + endpoint + qs;
    
    return axios({
        method,
        url,
        data: body
      });
}


