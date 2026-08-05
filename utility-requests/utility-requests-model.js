const db = require("../data/db-config");
const {olderThanDays} = require("../helpers/dateHelpers");
const {getTimestamps} = require("../helpers/timeHelpers");
const moment = require("moment")
const {removeInvalidChars, invalidClassnameCharsRegex} = require("../helpers/regexHelpers")
const {arrayUniq} = require("../helpers/arrayHelpers")

const deliveryMethodsClause = `ua.delivery_method LIKE '%Request%'`

const excludeOnboardingString = `AND ua.status != 'Onboarding'
                                  AND um.status != 'Onboarding'
                                  AND uam.status != 'Onboarding'`

const latestInvoiceCoalesce = `GREATEST(
                                    COALESCE(
                                      (
                                        SELECT MAX(tb.invoice_date)
                                        FROM textract_bills tb
                                        WHERE tb.utility_account_id = ua.id AND tb.invoice_date < CURDATE()
                                      ),
                                      '1900-01-01'
                                    ),
                                    COALESCE(ua.latest_invoice_date, '1900-01-01')
                                  )`

const requestListSelectParams = `SELECT ua.acct_num 'acct_num', 
                                  p.name 'property_name',
                                  p.id 'property_id',
                                  p.tax_id 'tax_id',
                                  p.on_issue_contact 'property_issue_contact',
                                  c.on_issue_contact 'company_issue_contact',
                                  uc.on_issue_contact 'utility_company_issue_contact',
                                  c1.on_issue_contact 'c1_issue_contact',
                                  c1.name 'c1_name',
                                  c1.id "c1_id",
                                  c.id "c2_id",
                                  c.name 'c2_name',
                                  uc.name 'utility_company_name',
                                  uc.loa_required 'loa_required',
                                  uc.tax_id_required 'tax_id_required',
                                  uc.id 'utility_company_id',
                                  ua.id 'utility_account_id',
                                  ua.delivery_method 'delivery_method',
                                  ua.do_not_email 'do_not_email',
                                  latest_invoice_date AS 'latest_invoice_date',
                                  uam.meter_num 'uam_meter_num',
                                  um.meter_num 'um_meter_num',
                                  um.premise_num 'premise_num',
                                  ua.delivery_name 'delivery_name',
                                  ua.delivery_email 'delivery_email',
                                  ua.online_access_username 'online_access_username',
                                  ua.online_access_password 'online_access_password',
                                  ua.online_access_url 'online_access_url',
                                  ua.last_support_sent 'last_support_sent',
                                  ua.master_acct_num 'master_acct_num',
                                  ua.missing_invoice_contact 'missing_invoice_contact',
                                  ua.email_template_id 'email_template_id',
                                  ua.exclude_from_automated_requests 'exclude_from_automated_requests',
                                  ua.exclude_from_automated_issues 'exclude_from_automated_issues',
                                  uam.eligibility_end_month 'eligibility_end_month',
                                  uam.billing_status 'billing_status',
                                  uam.service_name 'service_name',
                                  uam.service_address 'service_address',
                                  uam.last_sent_date 'last_sent_date',
                                  uam.last_issue_sent_date 'last_issue_sent_date',
                                  uam.last_received_date 'last_received_date',
                                  uam.follow_up_date 'follow_up_date',
                                  uam.loa_signed_date 'loa_signed_date',
                                  uam.loa_expiry_date 'loa_expiry_date',
                                  uam.id 'utility_account_meter_id',
                                  uam.request_on_week 'request_on_week',
                                  uam.non_invoice_request 'non_invoice_request',
                                  um.id 'utility_meter_id',
                                  uam.association_type 'association_type',
                                  hia.hive_action_real_id as 'hive_action_id',
                                  hia.hive_action_simple_id as 'hive_action_simple_id',
                                  et.display_name as 'energy_type_name',
                                  uamn.content 'notes',
                                  iuamn.content 'issue_note'`


const requestListJoinParams = `INNER JOIN utility_account_meters uam ON ua.id = uam.utility_account_id
LEFT JOIN hive_issue_actions hia ON hia.utility_account_meter_id = uam.id and hia.closed_at is null
INNER JOIN utility_meters um ON uam.utility_meter_id = um.id
INNER JOIN energy_types et ON et.id = um.energy_type_id
LEFT JOIN utility_account_meter_notes uamn ON uam.id = uamn.utility_account_meter_id and uamn.issue = 0
LEFT JOIN utility_account_meter_notes iuamn ON uam.id = iuamn.utility_account_meter_id and iuamn.issue = 1 and iuamn.resolved_at is NULL
INNER JOIN properties p ON um.property_id = p.id
INNER JOIN utility_companies uc ON ua.utility_company_id = uc.id
INNER JOIN companies c ON p.company_id = c.id
LEFT JOIN companies c1 ON c.c1_company_id = c1.id`

const ongoingEligibleStatuses = `'${['Enter Me!','Late Invoice','Missing Invoice','Short History', 'Delayed Invoice', 'Non-Responsive'].join("','")}'`

function updateAutomationSetting(acc_id, setting, issue) {
  if (issue) {
    console.log("I see an issue, updating to", setting)
    return db("utility_accounts").where({id: acc_id}).update({exclude_from_automated_issues: setting || false})
  } else {
    console.log("I see no issue, updating to", setting)
    return db("utility_accounts").where({id: acc_id}).update({exclude_from_automated_requests: setting || false})
  }
}

async function getModifiedByValues(decodedToken) {
  try {
    const {user_id} = decodedToken;
    const user = await db("users").where({id: user_id}).first()
    const admin_name = `${user.admin_first_name} ${user.admin_last_name}` 
    return  {
              last_modified_by_id: user_id, 
              last_modified_by: admin_name
            }
  } catch(e) {
    console.log(e)
  }
  
}

function setTemplateId(params) {
  const {email_template_id, utility_account_id} = params;

  return db("utility_accounts")
  .where({id: utility_account_id})
  .update({email_template_id})
}

function setRequestOnWeek(params) {
  const {request, request_on_week} = params;

  return db("utility_account_meters")
  .where({utility_account_id: request.utility_account_id})
  .update({request_on_week})
}

async function setFollowUpDate(req, follow_up_date, jwt) {
    const timestamps = getTimestamps();
    const tableId = req.id
    req.updated_at = timestamps.updated_at;
    delete req.completed
    delete req.id
    try {
        const fieldsToUpdate = {follow_up_date, updated_at: req.updated_at}
        req.created_at = timestamps.created_at;
        req.follow_up_date = follow_up_date;
        await db("utility_account_meters").where({status: "Active", utility_account_id: req.utility_account_id}).update({...fieldsToUpdate, 
                                                                                              ...await getModifiedByValues(jwt)
                                                                                            })
      } catch(e) {
        console.log(e)
      }
      req.follow_up_date = follow_up_date
      return {...req, id: tableId}
    }
    
    
    async function addSentRequest(sentRequest, jwt, complete, issue) {
      const timestamps = getTimestamps();
      delete sentRequest.completed
      const tableId = sentRequest.id;
      delete sentRequest.id
      try {
        const last_sent_date = complete ? new Date() : null
        const fieldsToUpdate = {[issue ? 'last_issue_sent_date' : 'last_sent_date']: last_sent_date, updated_at: timestamps.updated_at}

        Object.assign(sentRequest, fieldsToUpdate)

        Object.assign(fieldsToUpdate, await getModifiedByValues(jwt))
        await db("utility_account_meters").where({status: "Active", utility_account_id: sentRequest.utility_account_id}).update(fieldsToUpdate)
        
      } catch (err) {
        console.log(err)
    }
    sentRequest.completed = true;
    return {...sentRequest, id: tableId}
}

async function addReceivedRequest(receivedRequest, jwt, complete) {
  const timestamps = getTimestamps();
  const tableId = receivedRequest.id
  delete receivedRequest.completed
  delete receivedRequest.id
    try {
      const last_received_date = complete ? new Date() : null
      receivedRequest.last_received_date = last_received_date
      const fieldsToUpdate = {last_received_date, updated_at: timestamps.updated_at}

      Object.assign(fieldsToUpdate, await getModifiedByValues(jwt))
      await db("utility_account_meters").where({status: "Active", utility_account_id: receivedRequest.utility_account_id}).update(fieldsToUpdate)
        
    } catch (err) {
        console.log(err)
    }
    return {...receivedRequest, id: tableId}
}

async function getAllTab() {
  try {
    const requestListData = await db.raw(`    
    ${requestListSelectParams}
    
    FROM utility_accounts ua
    ${requestListJoinParams}
    WHERE ${deliveryMethodsClause}
    ${excludeOnboardingString}
    AND uam.status = 'Active'
    AND p.status IN ('Onboarding', 'Active')
    AND uam.billing_status IN (${ongoingEligibleStatuses})
    GROUP BY ua.id, ua.acct_num`)
    
    const requestList = requestListData[0]
    for (let i = 0 ; i < requestList.length; i++) {
      const request = requestList[i]
      const {acct_num, latest_invoice_date, utility_company_id} = request
      request.id = removeInvalidChars(`3-${acct_num}-${latest_invoice_date}-${utility_company_id}`, invalidClassnameCharsRegex)
      
    }
    return requestList
  } catch (e) {
    console.log(e)
  }
}


async function noLoaNoDeliveryName() {
    var today = new Date()
    var requestDate = new Date(new Date().setDate(today.getDate()-35))
    
    const requestListData = await db.raw(`
          ${requestListSelectParams}
            
            
            FROM utility_accounts ua
            ${requestListJoinParams}
            WHERE ${deliveryMethodsClause}
            ${excludeOnboardingString}
            AND ${latestInvoiceCoalesce} <= '${requestDate.toISOString().split("T")[0]}'
            AND uam.status IN ('Active', 'Onboarding')
            AND uam.billing_status IN (${ongoingEligibleStatuses})
            AND p.status IN ('Onboarding', 'Active')
            AND uc.loa_required = 0
            AND ua.delivery_name = ''
            GROUP BY ua.id, ua.acct_num
            
            UNION
            
            ${requestListSelectParams}
            
            FROM utility_accounts ua
            ${requestListJoinParams}
            WHERE ${deliveryMethodsClause}
            ${excludeOnboardingString}
            AND ${latestInvoiceCoalesce} <= '${requestDate.toISOString().split("T")[0]}'
            AND uam.status IN ('Active', 'Onboarding')
            AND uam.billing_status IN (${ongoingEligibleStatuses})
            AND p.status IN ('Onboarding', 'Active')
            AND uc.loa_required = 1
            AND ua.delivery_name = ''
        GROUP BY ua.id, ua.acct_num`)

    const requestList = requestListData[0]

    for (let i = 0 ; i < requestList.length; i++) {
        const request = requestList[i]
        const {acct_num, latest_invoice_date, utility_company_id} = request
        request.id = removeInvalidChars(`3-${acct_num}-${latest_invoice_date}-${utility_company_id}`, invalidClassnameCharsRegex)
        
    }
    return requestList
}


async function requireLoas() {

    var today = new Date()
    var requestDate = new Date(new Date().setDate(today.getDate()-35))
    
    const requestListData = await db.raw(`
    ${requestListSelectParams}
      
      FROM utility_accounts ua
      ${requestListJoinParams}
      WHERE ${deliveryMethodsClause}
      ${excludeOnboardingString}
      AND ${latestInvoiceCoalesce} <= '${requestDate.toISOString().split("T")[0]}'
      AND uam.status IN ('Active', 'Onboarding')
      AND uam.billing_status IN (${ongoingEligibleStatuses})
      AND p.status IN ('Onboarding', 'Active')
      AND uc.loa_required = 1
    GROUP BY ua.id, ua.acct_num`)

    const requestList = requestListData[0]
    
    for (let i = 0 ; i < requestList.length; i++) {
      try {

        const request = requestList[i]
        const {acct_num, latest_invoice_date, utility_company_id} = request
        request.id = removeInvalidChars(`${acct_num}-${latest_invoice_date}-${utility_company_id}`, invalidClassnameCharsRegex)

        } catch(e) {console.log(e)}
      }
      return requestList
    }
    
async function hasDeliveryName() {

    var today = new Date()
    var requestDate = new Date(new Date().setDate(today.getDate()-35))
    
    const requestListData = await db.raw(`
    ${requestListSelectParams}
      
      
      FROM utility_accounts ua
      ${requestListJoinParams}
      WHERE ${deliveryMethodsClause}
      ${excludeOnboardingString}
      AND ${latestInvoiceCoalesce} <= '${requestDate.toISOString().split("T")[0]}'
      AND uam.status IN ('Active', 'Onboarding')
      AND uam.billing_status IN (${ongoingEligibleStatuses})
      AND p.status IN ('Onboarding', 'Active')
      AND uc.loa_required = 0
      AND ua.delivery_name <> ''
      GROUP BY ua.id, ua.acct_num
      
      UNION
      
      ${requestListSelectParams}
      
      FROM utility_accounts ua
      ${requestListJoinParams}
      WHERE ${deliveryMethodsClause}
      ${excludeOnboardingString}
      AND ${latestInvoiceCoalesce} <= '${requestDate.toISOString().split("T")[0]}'
      AND uam.status IN ('Active', 'Onboarding')
      AND uam.billing_status IN (${ongoingEligibleStatuses})
      AND p.status = 'Active'
      AND uc.loa_required = 1
      AND ua.delivery_name <> ''
    GROUP BY ua.id, ua.acct_num`)

    const requestList = requestListData[0]
    
    for (let i = 0 ; i < requestList.length; i++) {
      try {

        const request = requestList[i]
        const {acct_num, latest_invoice_date, utility_company_id} = request
        
        request.id = removeInvalidChars(`3-${acct_num}-${latest_invoice_date}-${utility_company_id}`, invalidClassnameCharsRegex)

        } catch(e) {console.log(e)}
      }
      return requestList
    }

    function getUniqueAccounts(requests) {
      return Object.values(requests.reduce((r, o) => {
          const keyName = `${o.utility_account_id}`
          r[keyName] = r[keyName] || o;
          return r;
      },{}));
  }

    async function getAllRequests() {
      try {
        const deliveryNameRequests = await hasDeliveryName()
        const loaRequests = await requireLoas();
        const otherRequests = await noLoaNoDeliveryName();
        const allRequests = otherRequests.concat(loaRequests, deliveryNameRequests)
        return getUniqueAccounts(allRequests)
      } catch(e) { 
        console.log(e) 
        return []
      }
    }

    async function getOpenRequests() {
      try {
        const allRequests = await getAllRequests()

        const automated_template_ids = (await db("utility_email_templates").where({automated: true}))
                                        .map(t => t.id)
        console.log(allRequests.length)

        return allRequests.filter(r => 
          automated_template_ids.includes(r.email_template_id) &&
          ((!r.follow_up_date || moment(r.follow_up_date) < moment()) && 
          (!r.last_sent_date || moment(r.last_sent_date).add(14,"days") < moment()) &&
          (!r.last_received_date || moment(r.last_received_date).add(14,"days") < moment()) &&
          (moment(r.latest_invoice_date).add(35,"days") < moment())) &&
          !r.do_not_email && 
          !r.delivery_method.includes("Emailed")
        )

      } catch(e) { 
        console.log(e) 
        return []
      }
    }
    
   async function getIssues() {
      
      const requestListData = await db.raw(`
      ${requestListSelectParams}
        
        FROM utility_accounts ua
        ${requestListJoinParams}
        WHERE uam.billing_status IN ('Data Repair', 'Website Issue', 'Login Issue', 'Account Update', 'Contact Info Needed', 'Authorization Update','Missing Invoice','Delayed Invoice', 'Non-Responsive')
        AND uam.status != 'Onboarding'
        AND uam.status != 'Inactive'
        AND uam.status != 'Static'
        AND uam.self_entered != TRUE
        AND p.status IN ('Onboarding', 'Active')
        AND ua.status IN ('Onboarding', 'Active')
      GROUP BY ua.id, ua.acct_num`)
  
      const onboardingUams = await db.raw(`
        ${requestListSelectParams}
        FROM utility_accounts ua
        ${requestListJoinParams}
        WHERE uam.status = "Onboarding"
        GROUP BY ua.id, ua.acct_num
      `)

      

      // const requestList = arrayUniq([...requestListData[0], ...onboardingUams[0]], ["utility_account_id"])
      const issues = requestListData[0]
      const onboardings = onboardingUams[0]
      for (let i = 0 ; i < issues.length; i++) {
        try {
  
          const request = issues[i]
          const {acct_num, latest_invoice_date, utility_company_id} = request
          request.id = removeInvalidChars(`${acct_num}-${latest_invoice_date}-${utility_company_id}`, invalidClassnameCharsRegex)
  
          } catch(e) {console.log(e)}
        }
      for (let i = 0 ; i < onboardings.length; i++) {
        try {
  
          const request = onboardings[i]
          const {acct_num, latest_invoice_date, utility_company_id} = request
          request.id = removeInvalidChars(`${acct_num}-${latest_invoice_date}-${utility_company_id}`, invalidClassnameCharsRegex)
  
          } catch(e) {console.log(e)}
        }
        return {issues, onboardings}
      }
   
    
      module.exports = {
        addSentRequest,
        noLoaNoDeliveryName,
        setFollowUpDate,
        addReceivedRequest,
        requireLoas,
        hasDeliveryName,
        getAllRequests,
        getModifiedByValues,
        getAllTab,
        getIssues,
        setTemplateId,
        getOpenRequests,
        updateAutomationSetting,
        setRequestOnWeek
    }