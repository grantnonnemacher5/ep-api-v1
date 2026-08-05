const router = require("express").Router()
const templatesRouter = require("./templates/email-templates-router")
const authLettersRouter = require("./authorization-letters/authorization-letters-router")
const UtilityRequest = require("./utility-requests-model");
const Emailer = require("./emailer")
const EmailBuilder = require("./helpers/builder")
const UtilityAccountMeter = require("../utility-account-meters/utility-account-meter-model")
const {DateTime} = require("luxon")
const Hive = require("../hive/client")

router.use("/templates", templatesRouter)
router.use("/authorization_letters", authLettersRouter)

router.post("/update-automation", (req,res) => {
    const {acctId, setting, issue} = req.body;
    UtilityRequest.updateAutomationSetting(acctId, setting, issue)
    .then(str => res.status(200).json({success: true, setting}))
    .catch(e => res.status(500).json({success: false, error: e}))
})

router.post("/build_email", async (req,res) => {
    console.log(req.body)
    let {request, template, isIssue, useTemplateLogic} = req.body;
    if (isIssue && useTemplateLogic) {
        const logicalTemplate = await EmailBuilder.getIssueTemplate(request)
        if (!logicalTemplate) {
            res.status(200).json({message: `No automated "${request.billing_status}" template available for this request`})
            return
        } 
        template = logicalTemplate
    }
    const traits = EmailBuilder.getTraits(template)
    const accounts = await EmailBuilder.updateRelevantUams(request, isIssue, traits, false)
    const recipient = await EmailBuilder.getRecipient(request, isIssue, template)
    const newSubject = (await EmailBuilder.populateDynamicFields(template.subject, request, false) + ` Request #${request.utility_account_meter_id}-${Date.now()}`)
    const newBody = await EmailBuilder.populateDynamicFields(template.body, request, false)
    const attachments = await EmailBuilder.getAttachments(request, {download: false})
    console.log({recipient, newBody, newSubject, attachments, accounts})
    res.status(200).json({recipient, newBody, newSubject, attachments, isIssue, traits, accounts})
})

router.post("/get_request_data", async (req,res) => {
    const request = req.body.request;
    console.log(request)
    let gapAcctNums, gapPropertyNames;
    let gaps = await UtilityAccountMeter.findGapsForAccount(request.utility_account_id)
    gaps = gaps.map(g => g.map(d => d.toLocaleString(DateTime.DATE_MED)))
    const loginStrings = await EmailBuilder.getPropertiesAndAccountsForLogin(request)
    const deliveryStrings = await EmailBuilder.getPropertiesAndAccountsForDeliveryEmail(request)
    if (request.billing_status == "Missing Invoice") {
        gapAcctNums = await UtilityAccountMeter.getAccountNumbersWithSameGap(request)
        gapPropertyNames = await UtilityAccountMeter.getPropertyNamesWithSameGap(request)
    }
    
    EmailBuilder.getMultipleAccountData(request)
    .then(str => res.status(200).json({success: true, accountsString: str, gaps, loginStrings, deliveryStrings, gapAcctNums, gapPropertyNames}))
    .catch(e => res.status(500).json({success: false, error: e}))
})

router.post("/mark_as_sent", (req , res) => {
    UtilityRequest.addSentRequest(req.body.request, req.decodedJwt, req.body.complete, req.body.issue)
        .then( r => res.status(200).json({success:true, sent_request: r}) )
        .catch( error => {
            console.log(error)
            res.status(500).json({success: false, error})
        })
})
router.post("/mark_as_received", (req , res) => {
    
    UtilityRequest.addReceivedRequest(req.body.request, req.decodedJwt, req.body.complete)
        .then( r => res.status(200).json({success:true, request: r}) )
        .catch( error => {
            console.log(error)
            res.status(500).json({success: false, error})
        })
})
    
router.get("/alltab", (req, res) => {
    UtilityRequest.getAllTab()
        .then( requests => res.status(200).json({success:true, requests}) )
        .catch( error => res.status(500).json({success: false, error}) )
})

router.get("/no_loa_no_delivery_name", (req, res) => {
    UtilityRequest.noLoaNoDeliveryName()
        .then( requests => res.status(200).json({success:true, requests}) )
        .catch( error => res.status(500).json({success: false, error}) )
})
router.get("/loa_required", (req, res) => {
    UtilityRequest.requireLoas()
        .then( requests => res.status(200).json({success:true, requests}) )
        .catch( error => {console.log(error) ; res.status(500).json({success: false, error})} )
})
router.get("/has_delivery_name", (req, res) => {
    UtilityRequest.hasDeliveryName()
        .then( requests => res.status(200).json({success:true, requests}) )
        .catch( error => {console.log(error) ; res.status(500).json({success: false, error})} )
})
router.get("/all_requests", (req, res) => {
    UtilityRequest.getAllRequests()
        .then( requests => res.status(200).json({success:true, requests}) )
        .catch( error => {console.log(error) ; res.status(500).json({success: false, error})} )
})
router.get("/issues", (req, res) => {
    UtilityRequest.getIssues()
        .then( requests => res.status(200).json({success:true, requests}) )
        .catch( error => {console.log(error) ; res.status(500).json({success: false, error})} )
})
router.post("/set_follow_up_date", (req,res) => {
    UtilityRequest.setFollowUpDate(req.body.request, req.body.date, req.decodedJwt)
    .then(r => res.status(200).json({success: true}))
    .catch(err => res.status(500).json({err, success: false}))  
})

router.put("/settemplateid", (req,res) => {
    UtilityRequest.setTemplateId(req.body)
    .then(r => res.status(200).json({success: true}))
    .catch(err => {
        console.log(err)
        res.status(500).json({err, success: false})
    })
})

router.put("/setRequestOnWeek", (req,res) => {
    UtilityRequest.setRequestOnWeek(req.body)
    .then(r => res.status(200).json({success: true}))
    .catch(err => {
        console.log(err)
        res.status(500).json({err, success: false})
    })
    
})

router.post("/preview", (req,res) => {
    Emailer.preview(req.body)
        .then(r => res.sendFile(__dirname + `/email-previews/${r.preview.split("email-previews/")[1]}`))
        .catch(err => {console.log(err);res.status(500).json({sucess: false,err}) } )
})

router.post("/send", async (req,res) => {
    try {
        console.log("Hi from Send. Body:", req.body)
        const {email, request} = req.body
        const {isIssue, traits} = email;
        
        await Emailer.send(email, request, traits.template.template_type)
        let accounts = await EmailBuilder.updateRelevantUams(request, isIssue, traits)
        if (isIssue) {
            await Hive.handleIssue(request, email.to, accounts)
        }
        res.status(200).json({success: true})
    }
    catch (e) {
        console.log(e)
        res.status(500).json({sucess: false,e})
    }    
})


module.exports = router;