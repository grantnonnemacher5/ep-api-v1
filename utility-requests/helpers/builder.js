const db = require("../../data/db-config")
const moment = require("moment")
const axios = require("axios")
const AuthLetter = require("../authorization-letters/authorization-letters-model")
const {getCompanyProperties} = require("../../properties/properties-model")
const { emailWithCommaSepRegex } = require("../../helpers/regexHelpers")
const {findGapsForUAM, findGapsForAccount, getCompanyUams} = require("../../utility-account-meters/utility-account-meter-model")
const {DateTime} = require("luxon")
const {getTimestamps} = require("../../helpers/timeHelpers")
const UtilityAccountMeter = require("../../utility-account-meters/utility-account-meter-model")
const Hive = require("../../hive/client")

module.exports = {
    request,
    issue,
    onboarding,
    needsSupport,
    getMultipleAccountData,
    companyUamsFromRequest,
    issue,
    hive,
    getPropertiesAndAccountsForLogin,
    getPropertiesAndAccountsForDeliveryEmail,
    updateRelevantIssueFields,
    populateDynamicFields,
    buildNew,
    getIssueTemplate,
    getRecipient,
    getAttachments,
    getTraits,
    updateRelevantUams
}

async function getPropertiesAndAccountsForDeliveryEmail(request) {
    const {delivery_email} = request;
    const whereClause = delivery_email ? {delivery_email} : {"p.id": request.property_id, "uc.id": request.utility_company_id}

    const accounts = await db("utility_account_meters as uam")
                            .join("utility_accounts as ua", "uam.utility_account_id", "ua.id")
                            .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
                            .join("utility_meters as um", "um.id", "uam.utility_meter_id")
                            .join("properties as p", "p.id", "um.property_id")
                            .where(whereClause)
                            .whereNot({"ua.status": "Delete"})
                            .whereNot({"ua.status": "Delete"})
                            .whereNot({"uam.status": "Inactive"})
                            .whereNot({"uam.status": "Inactive"})
                            .select("uc.name as utility_company_name", "p.name as property_name", "ua.id as utility_account_id", "ua.acct_num as account_number", "ua.id as utility_account_id", "p.id as property_id")
                            
                            
                            const propertyNames = [...new Set(accounts.map(a => a.property_name))].sort().join(", ")
                            const accountNumbers = [...new Set(accounts.map(a => a.account_number))].sort().join(", ")
                            const companyNames = [...new Set(accounts.map(a => a.utility_company_name))].sort().join(", ")
                            const accIds = [...new Set(accounts.map(a => a.utility_account_id))].sort()
                            console.log("propertyNames", propertyNames)
                            console.log("accountNumbers", accountNumbers)
    console.log("companyNames", companyNames)
    return  {propertyNames, accountNumbers, companyNames, accIds}    
}

async function getPropertiesAndAccountsForLogin(request) {
    const {online_access_url, online_access_username, online_access_password} = request;
    
    const accounts = await db("utility_account_meters as uam")
                            .join("utility_accounts as ua", "uam.utility_account_id", "ua.id")
                            .join("utility_meters as um", "um.id", "uam.utility_meter_id")
                            .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
                            .join("properties as p", "p.id", "um.property_id")
                            .where({online_access_url, online_access_username, online_access_password})
                            .whereNot({"ua.status": "Delete"})
                            .whereNot({"ua.status": "Delete"})
                            .whereNot({"uam.status": "Inactive"})
                            .whereNot({"uam.status": "Inactive"})
                            .select("uc.name as utility_company_name", "p.name as property_name", "ua.acct_num as account_number", "ua.id as utility_account_id", "p.id as property_id")

            
    const propertyNames = [...new Set(accounts.map(a => a.property_name))].sort().join(", ")
    const accountNumbers = [...new Set(accounts.map(a => a.account_number))].sort().join(", ")
    const companyNames = [...new Set(accounts.map(a => a.utility_company_name))].sort().join(", ")

    console.log("companyNames", companyNames)
    console.log("accountNumbers", accountNumbers)
    return  {propertyNames, accountNumbers, companyNames}    
}

async function companyUamsFromRequest(request, automated=false, c2Only=false) {
    const pids = (await getCompanyProperties(request.c2_id)).map(p => p.id)
    console.log("pids", pids)
    let query = db("utility_account_meters as uam")
            .join("utility_meters as um", "um.id", "uam.utility_meter_id")
            .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")
            .leftJoin("properties as p", "p.id", "um.property_id")
            .whereIn("uam.status", ["Active", "Onboarding"])
            
            // .whereIn("p.id", pids)
            .andWhere("ua.utility_company_id", "=", request.utility_company_id)
            
            .andWhere("ua.delivery_email", "=", request.delivery_email)
            // .andWhere("ua.delivery_method", "LIKE", "%request%")
            .andWhere("ua.latest_invoice_date", "<", moment().subtract(35, "days").toDate())
            // .andWhere({"ua.exclude_from_automated_requests": false})
            // .andWhere("uam.last_received_date", "<", moment().subtract(14, "days").toDate())
            // 
            // .andWhere("uam.billing_status", "=", "Enter Me!")
            .groupBy("ua.id")
            .orderBy(['p.name', 'ua.acct_num'])
            .select("ua.utility_company_id as utility_company_id", "ua.email_template_id as email_template_id", "ua.exclude_from_automated_requests as exclude_from_automated_requests", "ua.id as utility_account_id", "ua.acct_num as acct_num", "ua.delivery_method as delivery_method", "ua.latest_invoice_date as latest_invoice_date", "p.name as name", "p.id" )
    if (c2Only) {
        console.log("HEY ITS A C2 ONLY")
        query = query.whereIn("p.id", pids)
    }
    let requests = await query
    console.log("requests before filter", requests)
    
    requests = requests.filter(r => {
        if (automated && r.exclude_from_automated_requests) return false
        if (!r.latest_invoice_date) return true
        
        if (/quarterly/i.test(r.delivery_method)) {
            return moment().subtract(100, "days") > moment(r.latest_invoice_date)
        } else if (/bi\-monthly/i.test(r.delivery_method)) {
            return moment().subtract(70, "days") > moment(r.latest_invoice_date)
        }
        else {
            return true
        }
    })
    console.log("requests after filter", requests)
    
    return requests
}
async function getMultipleAccountData(request, automated=false, c2Only=false) {
    console.log("request", request)
    
    const uams = (await companyUamsFromRequest(request, automated, c2Only)).filter(r => r.email_template_id == request.email_template_id)

    console.log("uams", uams)

    let str = ""

    uams.forEach(uam => {
        str += `${uam.acct_num} – ${uam.name} – ${uam.latest_invoice_date ? moment(uam.latest_invoice_date).format('l') : ""}\n`
    })

    return str
}

function rewriteSignature(str) {
    return str.split(/anastasia gilday/ig)[0] + "Energy Solutions Team\n(651) 357-9100\nwww.energyprint.com"
}

async function getIssueTemplate(issue) {
    if (!issue.billing_status) return null
    try {
        let templateOptions, accountUpdates;
        let query = db("utility_email_templates")
        // .where({template_type: "Issue"})
        .andWhere("name", "LIKE", `%${issue.billing_status}%`)
        const note = await db("utility_account_meter_notes")
                .where({utility_account_meter_id: issue.utility_account_meter_id, issue: true, resolved_at: null}).first()
        if (!note) return null
        const noteContent = note.content
        console.log("noteContent", noteContent)

        if (issue.billing_status == "Login Issue") {
            console.log("Hi in Login Issue conditional")
            const issueTitleSearch = /delegate/i.test(noteContent) ? "Delegate" : "Notification"
            templateOptions = await query.andWhere("name", "LIKE", `%${issueTitleSearch}%`).andWhere({automated: true})                     
            
        } else if (issue.billing_status == "Account Update") {
            let template_id;
            accountUpdates = await UtilityAccountMeter.getAccountUpdates(issue)
            if (noteContent.includes("Replacement account")) {
                template_id = 44
            } else if (noteContent.includes("Replacement meter")) {
                template_id = 45
            } else {
                await db("utility_accounts").where({id: issue.utility_account_id}).update({last_support_sent: new Date()})
                return null
            }
            
            templateOptions = await db("utility_email_templates").where({automated: true, id: template_id})                      
        } else if (issue.billing_status == "Contact Info Needed") {
            let template_id;
            if (noteContent.includes("declines")) {
                template_id = 49 // Utility Declined
            } else if (noteContent.includes("Rep no longer responding")) {
                template_id = 48 // Delivery contact non responsive - named "Customer Info - Non-Responsive"
            } else if (noteContent.includes("Utility no longer responding")) {
                template_id = 49 //  Utility Declined
            } else if (noteContent.includes("Utility has NOT responded")) {
                template_id = 49 //  Utility Declined
            } else {
                await db("utility_accounts").where({id: issue.utility_account_id}).update({last_support_sent: new Date()})
                return null
            }
            
            templateOptions = await db("utility_email_templates").where({automated: true, id: template_id})                      
        } else if (issue.billing_status == "Authorization Update") {
            
            // todo - look at reality. If we have a special letter, we have a special letter
            if (noteContent.includes("expired")) {
                template_id = 46; // loa expired template
            // } else if (noteContent.includes("own form"))) {
                // template_id = 67  // Utility Specific template
            } else if (noteContent.includes("No Letter")) {
                template_id = 68;  // new loa requrest template
            }   else {
                await db("utility_accounts").where({id: issue.utility_account_id}).update({last_support_sent: new Date()})
                return null
            }                

            templateOptions = await db("utility_email_templates").where({automated: true, id: template_id})
        }
        
        else if (issue.billing_status = "Missing Invoice") {
            // TODO: Select the appropriate template based on request properties
            let template_id;
            if (/customer/gi.test(issue.delivery_method)) {
                template_id = 28
            } else if (issue.loa_required) {
                if (issue.service_address) {
                    if (issue.master_acct_num) {
                        template_id = 25
                    } else {
                        template_id = 26
                    }
                } else {
                    template_id = 27
                }
            } else {
                if (issue.service_address) {
                    template_id = 33
                } else {
                    if (!issue.tax_id || new Set(...issue.tax_id.replace(/[^\d]/ig, "")).length == 1) {
                        // bogus taxids get the generic
                        template_id = 66
                    } else {
                        // tax id template
                        template_id = 32
                    }
                }
            }

            templateOptions = await db("utility_email_templates").where({automated: true, id: template_id})
        }
        
        return templateOptions[0]
    } catch(e) { console.log(e)}
}

function getRecipient(r, isIssue, template) {
    console.log(r)
    if (/hive/i.test(template.template_type || "")) return "tccfurpo7axtdmct4@inbox.hive.com"
    if (template.name == "Archive Re-Send to Utilities" || template.name.includes("ARDEM")) return "ardem@energyprint.com"

    if (isIssue) {
        if (r.billing_status == "Missing Invoice") {
            return r.missing_invoice_contact 
                || r.delivery_email 
                || r.utility_company_issue_contact 
                || r.property_issue_contact 
                || r.company_issue_contact 
                || r.c1_issue_contact
                || "no_missing_invoice_contact_available"
        } else {
            return r.property_issue_contact 
                || r.company_issue_contact 
                || r.c1_issue_contact
                || "no_issue_contact_available"
        }
    } else {
        return r.delivery_email || "no_contact_available"
    } 
}

function buildNew(r, template) {
    if (r.isIssue) {
        return issue(r)
    } else {
        return request(r, template)
    }
}

async function getAttachments(request, options={}) {
    let attachments;
    if (request.billing_status == "Authorization Update") {
        // TODO: get blank LOA/s and attach
        try {
            console.log("Getting blank letters")
            const blankLetters = await AuthLetter.getBlankLetters(request)
            console.log(blankLetters)
            attachments = [];

            for (let i in blankLetters) {
                const blankLetter = blankLetters[i]
                const letterFile = options.download && (await axios.get(blankLetter.download_url, {responseType: 'arraybuffer'})).data
                
                attachments.push({
                        filename: `${blankLetter.form_file_file_name}`,
                        content: letterFile,
                        download_url: blankLetter.download_url
                })
            }
        } catch(e) {
            console.log(e)
        }
    } else if (request.loa_required) {

        const authLetters = await AuthLetter.getAuthLetters(request)

        const authLetter = authLetters[0]

        try {

            const letterFile = options.download && (await axios.get(authLetter.download_url, {responseType: 'arraybuffer'})).data
            
            attachments = authLetter ? [
                {
                    filename: `${request.c2_name.replace(/[^\w\s\-]/ig, "").trim()}-Authorization${request.last_signed_date ? `-${moment(request.last_signed_date).format("MM-DD-YYYY")}` : ""}.${authLetter.extension}`,
                    content: letterFile,
                    download_url: authLetter.download_url
                }
            ] : []
        } catch(e) {
            console.log(e)
        }

    }  
    return attachments
}

async function issue(issue) {
    console.log("HELLO IN EMAIL BUILDER ISSUE")
    try {

        const template = await getIssueTemplate(issue)
        console.log("template", template)
        if (!template) return null
        const envString = process.env.NODE_ENV == "production" ? "" : `[${process.env.NODE_ENV.toUpperCase()}] `
        const priorityContact = issue.billing_status == "Missing Invoice" ? (issue.missing_invoice_contact || issue.delivery_email || issue.utility_company_issue_contact) : ""

    const email = { 
        to: (priorityContact || issue.property_issue_contact || issue.company_issue_contact || issue.c1_issue_contact),
        subject: `${envString}${(await populateDynamicFields(template.subject, issue))} - Issue #${issue.utility_account_meter_id}-${Date.now()}`,
        body: await populateDynamicFields(template.body, issue)
    }

    if (!email.to) {
        // send attn: No issue contact available
        const supportEmail = await needsSupport(issue, email, {missingRecipient: true})
        await updateRelevantIssueFields(issue, "last_support_sent")
        console.log(supportEmail)
        if (issue.hive_action_id) {
            console.log("UPDATING HIVE ACTION", issue.hive_action_id)
            await Hive.createComment({actionId: issue.hive_action_id, body: `No issue contact available. Please provide an issue contact for the C2 or property. 
            <br>Company: 
            ${issue.c2_name}
            https://live.energyprint.com/admin/companies/${issue.c2_id}/edit

            Property: 
            ${issue.property_name}
            https://live.energyprint.com/admin/properties/${issue.property_id}/edit`})
            await Hive.updateAction({id: issue.hive_action_id}, {status: "Attention"})
        }


        await db("utility_accounts")
                .where({id: issue.utility_account_id })    
                .update({ last_support_sent: new Date() })
        process.exit();
    }

    if (issue.loa_required && issue.billing_status == "Missing Invoice") {

        const authLetters = await AuthLetter.getAuthLetters(issue)

        const authLetter = authLetters[0]

        try {

            const letterFile = (await axios.get(authLetter.download_url, {responseType: 'arraybuffer'})).data
            
            email.attachments = [
                {
                    filename: `${issue.c2_name.replace(/[^\w\s\-]/ig, "").trim()}-Authorization${issue.last_signed_date ? `-${moment(issue.last_signed_date).format("MM-DD-YYYY")}` : ""}.${authLetter.extension}`,
                    content: letterFile
                    // path: authLetter.download_url
                }
            ]
        } catch(e) {
            console.log(e)
        }
    } else if (issue.billing_status == "Authorization Update") {
        // TODO: get blank LOA/s and attach
        try {
        console.log("Getting blank letters")
        const blankLetters = await AuthLetter.getBlankLetters(issue)
        console.log(blankLetters)

            email.attachments = []
            for (let i in blankLetters) {
                const blankLetter = blankLetters[i]
                const letterFile = (await axios.get(blankLetter.download_url, {responseType: 'arraybuffer'})).data
                
                email.attachments.push({
                        filename: `${blankLetter.form_file_file_name}`,
                        content: letterFile
                })
            }
        } catch(e) {
            console.log(e)
        }
    }
    
    return email
    } catch(e) {
        console.log(e)
        return null
    }   
    
}

async function hive(request) {
    const template = await db("utility_email_templates")
        .where("name", "=", `hive - ${request.billing_status}`)
        .first()

    const email = { 
        subject: `${(await populateDynamicFields(template.subject, request))} - Issue #${request.utility_account_meter_id}-${Date.now()}`,
        body: await populateDynamicFields(template.body, request)
    }

    return email
}

function getTraits(template) {
    const traits = {template: template}
    if (/{{MASTER_ACCOUNT_NUMBER}}/ig.test(template.body)) {
        return {...traits, isMasterAccount: true}
    } else if (/Account Number.*Property.*Last/ig.test(template.body) || /Varies/ig.test(template.body)) {
        return {...traits, multiple: true}
    } else {
        return traits
    }
}

async function request(request) {
    const template = await db("utility_email_templates")
                                        .where({id: request.email_template_id})
                                        .first()
    let isMasterAccount = false
    const envString = process.env.NODE_ENV == "production" ? "" : `[${process.env.NODE_ENV.toUpperCase()}] `
    if (/{{MASTER_ACCOUNT_NUMBER}}/ig.test(template.body)) {
        isMasterAccount = true
        
    }
    const email = { 
        to: request.delivery_email.match(emailWithCommaSepRegex)[0].replace(/[^\w]$/, "").replace(/\s/g, "").replace(/[;&]/g, ","),
        subject: `${envString}${(await populateDynamicFields(template.subject, request, true))} - Request #${request.utility_account_meter_id}-${Date.now()}`,
        body: await populateDynamicFields(template.body, request, true),
        isMasterAccount
    }


    if (request.loa_required) {

        const authLetters = await AuthLetter.getAuthLetters(request)

        const authLetter = authLetters[0]

        try {

            const letterFile = (await axios.get(authLetter.download_url, {responseType: 'arraybuffer'})).data
            
            email.attachments = [
                {
                    filename: `${request.c2_name.replace(/[^\w\s\-]/ig, "").trim()}-Authorization${request.last_signed_date ? `-${moment(request.last_signed_date).format("MM-DD-YYYY")}` : ""}.${authLetter.extension}`,
                    content: letterFile
                    // path: authLetter.download_url
                }
            ]
        } catch(e) {
            console.log(e)
        }
    }


    
    return email

}

function updateRelevantUams(request, isIssue, traits, update=true) {
    if (/hive/i.test(traits.template.template_type)) return []
    if (isIssue) {
        console.log("Updating issue fields...")
        return updateRelevantIssueFields(request, "last_issue_sent_date", update)
    } else {
        return updateRelevantRequestFields(request, "last_sent_date", traits, false, update)
    }
}

async function updateRelevantRequestFields(request, fieldName, traits, automated=false, update=true) {
    try {

        let accountIds, accounts;

        if (traits.multiple) {
            const c2Only = traits.template.body.includes("{{C2_ONLY_REQUEST_ACCOUNTS}}")

            accountIds = (await (companyUamsFromRequest(request, automated, c2Only))).map(r => r.utility_account_id)
        } else if (traits.isMasterAccount && request.master_acct_num) {
            accountIds = (await db("utility_accounts").where({master_acct_num: request.master_acct_num })).map(r => r.id) 
        } else {
            accountIds = [request.utility_account_id]    
        }
        
        console.log("Updating the following accounts:", accountIds)
        accounts = await db("utility_accounts").whereIn("id", accountIds)

        if (update) {
            await db("utility_account_meters as uam")
            .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")       
            .whereIn("ua.id", accountIds)    
            .update({ [fieldName]: new Date(), "uam.updated_at": getTimestamps().updated_at })
        } 
        
        
        return accounts;
    } catch(e) {console.log(e)}
}

async function updateRelevantIssueFields(issue, fieldName, update=true) {
    const {online_access_username, online_access_password, online_access_url } = issue
    let accounts = [];
    console.log("About to update relevant issue fields...")
    console.log("issue:", issue)
    console.log("fieldName:", fieldName)
    if (issue.billing_status == "Login Issue") {
        accounts = await db("utility_accounts").where({ online_access_username, online_access_password, online_access_url })
        if (update) await db("utility_account_meters as uam")
        .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")       
        .where({ online_access_username, online_access_password, online_access_url })    
        .update({ [fieldName]: new Date(), "uam.updated_at": getTimestamps().updated_at })
    } else if (["Account Update"].includes(issue.billing_status)) {
        accountUpdates = await UtilityAccountMeter.getAccountUpdates(issue)
        accounts = await db("utility_accounts").whereIn("id", accountUpdates.map(a => a.utility_account_id))
        if (update) await db("utility_account_meters as uam")
        .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")       
        .whereIn("ua.id", accounts.map(a => a.id))    
        .update({ [fieldName]: new Date(), "uam.updated_at": getTimestamps().updated_at })
    }  else if (["Contact Info Needed"].includes(issue.billing_status)) {
        const {accIds} = (await getPropertiesAndAccountsForDeliveryEmail(issue))
        accounts = await db("utility_accounts").whereIn("id", accIds)
        if (update) await db("utility_account_meters as uam")
        .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")       
        .whereIn("ua.id", accIds)    
        .update({ [fieldName]: new Date(), "uam.updated_at": getTimestamps().updated_at })
    }  else if (["Missing Invoice"].includes(issue.billing_status)) {
        // gapAccounts = await UtilityAccountMeter.getAccountsWithSameGap(issue)
        // accounts = await db("utility_accounts").whereIn("id", gapAccounts.map(a => a.utility_account_id))
        accounts = await db("utility_accounts").where({id: issue.utility_account_id})
        if (update) await db("utility_account_meters as uam")
        .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")  
        .where({"ua.id": issue.utility_account_id})     
        // .whereIn( "ua.id", accounts.map(a => a.id) )    
        .update({ [fieldName]: new Date(), "uam.updated_at": getTimestamps().updated_at })
    } else if (["Authorization Update"].includes(issue.billing_status)) {
        const accountIds = [...new Set((await UtilityAccountMeter.getCompanyUams(issue.c2_id))
                            .filter(uam => uam.utility_company_id == issue.utility_company_id)
                            .map(uam => uam.utility_account_id))]
        console.log("Updating Accounts:", accountIds)

        accounts = await db("utility_accounts").whereIn("id", accountIds)
        
        if (update) await db("utility_account_meters as uam")
        .join("utility_accounts as ua", "ua.id", "uam.utility_account_id")       
        .whereIn("ua.id", accountIds)    
        .update({ [fieldName]: new Date(), "uam.updated_at": getTimestamps().updated_at })
    }
    if (!accounts.length) {
        accounts = await db("utility_accounts").where({id: issue.utility_account_id})
    }
    console.log("Accounts to update", accounts)
    return accounts
}

async function needsSupport(request, email, options={}) {
    let missingData = [...email.body.matchAll(/\{\{.+\}\}/g)]
    if (!missingData.length && !options.missingRecipient) return
    let body = `
    Hi team,
    
    https://live.energyprint.com/admin/utility_meters/${request.utility_meter_id}/utility_account_meters/${request.utility_account_meter_id}/edit is missing the following fields:
     
    ${options.missingRecipient ? "No issue recipient available" : ""}
    ${missingData.map(match => match[0]).join(", ")}

    Please investigate and, if possible update these fields before requesting the account.

    Property: ${request.property_name}
    Company: ${request.c2_name}
    Utility: ${request.utility_company_name}
    Account: ${request.acct_num}

    -----------------

    Subject: ${email.subject}
    Body: ${email.body}
    `
    let html = `
    Hi team,
    
    <a href="https://live.energyprint.com/admin/utility_meters/${request.utility_meter_id}/utility_account_meters/${request.utility_account_meter_id}/edit">This UAM</a> is missing the following fields:
    <ul>
    <li>
    
    ${missingData.map(match => match[0]).join("</li><li>")}
    
    </li>
    </ul>
    Please investigate and, if possible update these fields before requesting the account.
    <br><br>
    Property: ${request.property_name}<br>  
    Utility: ${request.utility_company_name}<br>
    Account: ${request.acct_num}<br>
    <br>
    -----------------<br>
    <br>
    Subject: ${email.subject}<br>
    Body: <br>
    ${email.body}

    `

    return {
        to: process.env.REQUEST_SUPPORT_EMAILS,
        from: `[${process.env.NODE_ENV}] <support@energyprint.com`,
        subject: "Support Needed: Missing Request Data",
        body,
        // html
    }
}

function getLastWorkingDayOfMonth(year = DateTime.local().year, month = DateTime.local().month) {
    // Start with the last day of the month
    let date = DateTime.local(year, month).endOf('month');
  
    // While the day is a weekend (Saturday or Sunday), go to the previous day
    while (date.weekday > 5) {
      date = date.minus({ days: 1 });
    }
  
    return date;
  }
  
  async function getCompanyUtilities(cid) {
    if (!cid) return "{{C2_UTILITIES}}"
    const uams = await getCompanyUams(cid, ["Active", "Onboarding"])
    console.log(uams)
    const company_ids = [ 
                          ...new Set( 
                            uams.map(uam => uam.utility_company_id) 
                          ) 
                        ]
    console.log(company_ids)
    const companyNames = await db("utility_companies").whereIn("id", company_ids).pluck("name")
    console.log(getLastWorkingDayOfMonth().toLocaleString())
                    
    return companyNames.join("\n")
  }

async function populateDynamicFields(body, request, automated=false) {
    let newString = ""
    let gaps = []

    if (request.billing_status == "Account Update" && body.includes("Account: {{ACCOUNT_NUMBER}}\n")) {
        const accounts = await UtilityAccountMeter.getAccountUpdates(request)
        
        if (accounts.length > 1) {
            // add text for second account if avail
            const stringToAdd = `
\nAccount: {{ACCOUNT_NUMBER_2}}
Utility: {{UTILITY_COMPANY_NAME_2}}`
            const entry = "Utility: {{UTILITY_COMPANY_NAME}}"
            const newSplitBody = body.split(entry)
            body = newSplitBody[0] + entry + stringToAdd + newSplitBody[1]


            body = body.replace(/{{ACCOUNT_NUMBER}}/g, accounts[0].acct_num || "Not available")
            body = body.replace(/{{UTILITY_COMPANY_NAME}}/g, accounts[0].utility_company_name)
            body = body.replace(/{{ACCOUNT_NUMBER_2}}/g, accounts[1].acct_num || "Not available")
            body = body.replace(/{{UTILITY_COMPANY_NAME_2}}/g, accounts[1].utility_company_name)
        }
    }

    if (/{{CSM_CONTACT_INFO}}/g.test(body)) {
        const csm = await db("companies as c")
            .join("users as u", "u.id", "c.crm_id")
            .where({"c.id": (request.c2_id || request.c1_id)})
            .select("u.email", "u.admin_first_name", "u.admin_last_name")
            .first();

        const csmContactString = csm ? `${csm.admin_first_name} ${csm.admin_last_name} at ${csm.email}` : `Solutions Team at solutions@energyprint.com`
        body = body.replace(/{{CSM_CONTACT_INFO}}/g, csmContactString)
    }
    
    if (/{{CLIENT_FILE_UPLOAD_LINK}}/g.test(body)) {
        const [companyUuid] = await db("companies as c").where({"c.id": (request.c2_id || request.c1_id)}).pluck("uuid")
        const companyLink = `${process.env.REACT_APP_URL}/file-upload/${companyUuid}?rid=${request.utility_account_id}-${moment(new Date()).format("YYYYMMDD")}`
        body = body.replace(/{{CLIENT_FILE_UPLOAD_LINK}}/g, companyLink)
    }

    if (/{{COMPANY_ACCOUNTS_WITH_SAME_GAP}}|{{COMPANY_PROPERTIES_WITH_SAME_GAP}}/g.test(body)) {
        const acctNums = await UtilityAccountMeter.getAccountNumbersWithSameGap(request)
        const propertyNames = await UtilityAccountMeter.getPropertyNamesWithSameGap(request)
        if (acctNums) body = body.replace(/{{COMPANY_ACCOUNTS_WITH_SAME_GAP}}/ig, acctNums)
        if (propertyNames) body = body.replace(/{{COMPANY_PROPERTIES_WITH_SAME_GAP}}/ig, propertyNames)
    }
    if (/{{CUSTOMER_REQUEST_ACCOUNTS}}/g.test(body)) {
        newString = await getMultipleAccountData(request, automated)

    }
    if (/{{C2_ONLY_REQUEST_ACCOUNTS}}/g.test(body)) {
        console.log("IM A C2 ONLY ACCOUNT AND TRYING TO BUILD A STRING")
        newString = await getMultipleAccountData(request, automated, true)
        console.log("newString", newString)

    }
     if (/{{GAP_START}}/g.test(body)) {
        gaps = await findGapsForUAM(request.utility_account_meter_id)
        if (!gaps.length) {
            gaps = await findGapsForAccount(request.utility_account_id)
        }
    }

    if (/{{PROPERTY_NAMES_FOR_LOGIN}}|{{ACCOUNT_NUMBERS_FOR_LOGIN}}|{{UTILITY_COMPANIES_FOR_LOGIN}}/g.test(body)) {
        const strings = await getPropertiesAndAccountsForLogin(request)
        if (strings.propertyNames) body = body.replace(/{{PROPERTY_NAMES_FOR_LOGIN}}/ig, strings.propertyNames)
        if (strings.accountNumbers) body = body.replace(/{{ACCOUNT_NUMBERS_FOR_LOGIN}}/ig, strings.accountNumbers)
        if (strings.companyNames) body = body.replace(/{{UTILITY_COMPANIES_FOR_LOGIN}}/ig, strings.companyNames)
    }
    if (/{{PROPERTY_NAMES_FOR_DELIVERY_EMAIL}}|{{ACCOUNT_NUMBERS_FOR_DELIVERY_EMAIL}}|{{UTILITY_COMPANIES_FOR_DELIVERY_EMAIL}}/g.test(body)) {
        const deliveryStrings = await getPropertiesAndAccountsForDeliveryEmail(request)
        if (deliveryStrings.propertyNames) body = body.replace(/{{PROPERTY_NAMES_FOR_DELIVERY_EMAIL}}/ig, deliveryStrings.propertyNames)
        if (deliveryStrings.accountNumbers) body = body.replace(/{{ACCOUNT_NUMBERS_FOR_DELIVERY_EMAIL}}/ig, deliveryStrings.accountNumbers)
        if (deliveryStrings.companyNames) body = body.replace(/{{UTILITY_COMPANIES_FOR_DELIVERY_EMAIL}}/ig, deliveryStrings.companyNames)
    }

    if (gaps.length) {
        body = body.replace(/{{GAP_START}}/g, gaps[gaps.length - 1][0].toLocaleString(DateTime.DATE_MED))
        body = body.replace(/{{GAP_END}}/g, gaps[gaps.length - 1][1].toLocaleString(DateTime.DATE_MED))
    }

    body = body.replace(/{{C2_UTILITIES}}/g, (await getCompanyUtilities(request.c2_id || request.c1_id)))
    body = body.replace(/{{LAST_WORKING_DAY_OF_MONTH}}/g, getLastWorkingDayOfMonth().toLocaleString())
   
    
    
    body = body.replace(/{{UTILITY_COMPANY_NAME}}/g, request.utility_company_name)
    body = body.replace(/{{UTILITY_COMPANY_NAME}}/g, request.utility_company_name)
    body = body.replace(/{{CUSTOMER_REQUEST_ACCOUNTS}}|{{C2_ONLY_REQUEST_ACCOUNTS}}/g, newString)
    body = body.replace(/{{PROPERTY_NAME}}/g, request.property_name)
    body = body.replace(/{{ACCOUNT_NUMBER}}/g, request.acct_num)
    body = body.replace(/{{C1_NAME}}/g, request.c1_name || '')
    body = body.replace(/{{C2_NAME}}/g, `${request.c2_name}`)
    body = body.replace(/{{ASSOCIATION_TYPE}}/g, `${request.association_type}`)
    body = body.replace(/{{ENERGY_TYPE}}/g, `${request.energy_type_name}`)
    body = body.replace(/{{LATEST_INVOICE_DATE}}/g, moment(request.latest_invoice_date).format("l") )
    body = body.replace(/{{ELIGIBILITY_END_MONTH}}/g, moment(request.eligibility_end_month).format("MMMM YYYY"))
    if (request.premise_num) {
        body = body.replace(/{{PREMISE_OR_ESI_NUMBER}}/g, request.premise_num)
    }
    if (request.tax_id) {
        body = body.replace(/{{TAX_ID}}/g, request.tax_id )
    } 
    if (request.online_access_username) body = body.replace(/{{ONLINE_ACCESS_USERNAME}}/g, request.online_access_username)
    if (request.online_access_password) body = body.replace(/{{ONLINE_ACCESS_PASSWORD}}/g, request.online_access_password)
    if (request.online_access_url) body = body.replace(/{{ONLINE_ACCESS_URL}}/g, request.online_access_url)
    if (request.service_address) {
        body = body.replace(/{{SERVICE_ADDRESS}}/g, request.service_address )
    } 
    if (request.master_acct_num) {
        body = body.replace(/{{MASTER_ACCOUNT_NUMBER}}/g, request.master_acct_num)
    }
    if (request.service_name) {
        body = body.replace(/{{SERVICE_NAME}}/g, request.service_name)
    }
    if (request.delivery_email) {
        const emailMatch = request.delivery_email.match(emailWithCommaSepRegex)
        var emailText = emailMatch ? emailMatch[0].replace(/[^\w]$/, "").replace(/\s/g, "").replace(/[;&]/g, ",") : request.delivery_email
        body = body.replace(/{{DELIVERY_EMAIL}}/g, emailText)
    }
    if (request.delivery_name) {
        body = body.replace(/{{DELIVERY_NAME}}/g, request.delivery_name)
    }
    if (request.non_invoice_request) {
        body = body.replace(/{{NON_INVOICE_REQUEST}}/g, request.non_invoice_request)
    }
    const meterNum = request.uam_meter_num || request.um_meter_num;
    if (meterNum) {
        body = body.replace(/{{METER_NUMBER}}/g, meterNum)
    }
    return body
}

function onboarding() {};