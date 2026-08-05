const router = require("express").Router()
const OAuthClient = require('intuit-oauth')
const bodyParser = require('body-parser')
const fs = require("fs")
const restricted = require("../../middleware/restricted-middleware");
const checkAdmin = require("../../middleware/check-admin")
require('dotenv').config()


var oauthClient = null
var fileString = fs.readFileSync('./qb_token.json')
var qbToken = JSON.parse(fileString)

oauthClient = new OAuthClient({
    clientId: process.env.QB_CLIENT_ID,
    clientSecret: process.env.QB_CLIENT_SECRET,
    environment: process.env.QB_ENV,
    redirectUri: process.env.QB_REDIRECT_URI,
    token: qbToken
});
var url = oauthClient.environment == 'sandbox' ? OAuthClient.environment.sandbox : OAuthClient.environment.production ;

const refreshOauthTokenHelper = function(){
    oauthClient
    .refresh()
    .then(function (authResponse) {
        var authToken = JSON.stringify(oauthClient.getToken().getToken())
        fs.writeFileSync("qb_token.json", authToken)
        console.log('Timed Token refreshed : ' + JSON.stringify(authResponse.getJson()));
    })
    .catch(function (e) {
        console.error(e.intuit_tid);
    });
}
setInterval(refreshOauthTokenHelper, 3500000)

const refreshOauthToken = function(req, res, next) {
    if (oauthClient.isAccessTokenValid()) {
        //console.log('The access_token is valid');
        next()
    }
    if (!oauthClient.isAccessTokenValid()) {
        oauthClient
        .refresh()
        .then(function (authResponse) {
            var authToken = JSON.stringify(oauthClient.getToken().getToken())
            fs.writeFileSync("qb_token.json", authToken)
            console.log('Tokens refreshed : ' + JSON.stringify(authResponse.getJson()));
            next()
        })
        .catch(function (e) {
            console.error(e.intuit_tid);
            res.status(403).json({message: "Could not refresh Token", success: false})
        });
    }
}
/**
 * Get the AuthorizeUri
 */

router.get('/authUri', restricted, checkAdmin, function(req, res) {
    var authUri = oauthClient.authorizeUri({scope:[OAuthClient.scopes.Accounting],state:'intuit-test'});
    res.send(authUri);
})

/**
 * Handle the callback to extract the `Auth Code` and exchange for `Bearer-tokens`
 */

router.get('/callback', function(req, res) {
    oauthClient.createToken(req.url)
    .then(function(authResponse) {
          var authToken = JSON.stringify(oauthClient.getToken().getToken())
          //console.log(authToken)
          fs.writeFileSync("qb_token.json", authToken)
          res.redirect(`${process.env.REACT_APP_URL}/quickbooks`); //redirect to react app
      })
     .catch(function(e) {
          console.error(e);
          res.status(500)
      });
      
})

router.get('/refreshAccessToken', restricted, checkAdmin, function(req,res) {
    oauthClient.refresh()
    .then(function(authResponse){
        oauth2_token_json = JSON.stringify(authResponse.getJson(), null,2);
        fs.writeFileSync("qb_token.json", oauth2_token_json)
        res.send(oauth2_token_json);
    })
    .catch(function(e) {
        console.error(e);
    });
})

router.get('/revokeAccessToken', restricted, checkAdmin, function(req,res) {
    oauthClient.revoke()
    .then(function (authResponse) {
        res.status(200)})
    .catch(function (e) {
        console.error(e);
        res.status(500)
    });
})

router.get('/getCompanyInfo', restricted, checkAdmin, refreshOauthToken, function(req,res){
    var companyId = oauthClient.getToken().realmId;
    oauthClient
    .makeApiCall({url: `${url}v3/company/${companyId}/companyinfo/${companyId}` })
    .then(function(authResponse) {
        res.status(200).json(authResponse)
        //console.log(JSON.parse(authResponse.text()))
    })
    .catch(function(e){
        console.error(e)
    })
})

router.get('/customerReadAll', restricted, checkAdmin, refreshOauthToken, async function(req,res){
    var companyId = oauthClient.getToken().realmId;
    let startPos = 1
    let fetchedCustomers = []
    let allCustomers = []
    let authResponse;
    try {
        while (startPos == 1 || fetchedCustomers ) {
            let query = `select * from Customer STARTPOSITION ${startPos} MAXRESULTS 1000`
            authResponse = await oauthClient.makeApiCall({url: `${url}/v3/company/${companyId}/query?query=${query}`})
            fetchedCustomers = authResponse.json.QueryResponse.Customer
            allCustomers = allCustomers.concat(fetchedCustomers)
            //console.log(fetchedCustomers)
            startPos = startPos + 1000
        }
        finalResponse = authResponse.json
        finalResponse.QueryResponse.Customer = allCustomers.filter(c => c)
        console.log(authResponse.json)
        res.status(200).json(authResponse.json)
    } catch(e) {
        console.error(e)
    }
})


router.get('/invoiceReadAll', restricted, checkAdmin, refreshOauthToken, async function(req,res){
    var companyId = oauthClient.getToken().realmId;
    let invoiceStartPos = 1
    let memoStartPos = 1
    let journalStartPos = 1
    let paymentStartPos = 1
    let fetchedInvoices = []
    let fetchedMemos = []
    let fetchedJournals = []
    let fetchedPayments = []
    let allInvoices = []
    let allMemos = []
    let allJournals = []
    let allPayments = []
    let authResponse;
    try {
        while (invoiceStartPos == 1 || fetchedInvoices ) {
            let query = `select * from invoice STARTPOSITION ${invoiceStartPos} MAXRESULTS 1000`
            authResponse = await oauthClient.makeApiCall({url: `${url}/v3/company/${companyId}/query?query=${query}`})
            fetchedInvoices = authResponse.json.QueryResponse.Invoice
            allInvoices = allInvoices.concat(fetchedInvoices)
            //console.log(fetchedInvoices)
            invoiceStartPos = invoiceStartPos + 1000
        }
        while (memoStartPos == 1 || fetchedMemos ) {
            let query = `select * from CreditMemo STARTPOSITION ${memoStartPos} MAXRESULTS 1000`
            authResponse = await oauthClient.makeApiCall({url: `${url}/v3/company/${companyId}/query?query=${query}`})
            fetchedMemos = authResponse.json.QueryResponse.CreditMemo
            allMemos = allMemos.concat(fetchedMemos)
            //console.log(fetchedMemos)
            memoStartPos = memoStartPos + 1000
        }
        while (journalStartPos == 1 || fetchedJournals ) {
            let query = `select * from journalentry STARTPOSITION ${journalStartPos} MAXRESULTS 1000`
            authResponse = await oauthClient.makeApiCall({url: `${url}/v3/company/${companyId}/query?query=${query}`})
            fetchedJournals = authResponse.json.QueryResponse.JournalEntry
            allJournals = allJournals.concat(fetchedJournals)
            //console.log(fetchedJournals)
            journalStartPos = journalStartPos + 1000
        }
        while (paymentStartPos == 1 || fetchedPayments ) {
            let query = `select * from payment STARTPOSITION ${paymentStartPos} MAXRESULTS 1000`
            authResponse = await oauthClient.makeApiCall({url: `${url}/v3/company/${companyId}/query?query=${query}`})
            fetchedPayments = authResponse.json.QueryResponse.Payment
            allPayments = allPayments.concat(fetchedPayments)
            //console.log(fetchedPayments)
            paymentStartPos = paymentStartPos + 1000
        }
        finalResponse = authResponse.json
        finalResponse.QueryResponse.Invoice = allInvoices.filter(i => i).map(i => {return {...i, DgId: `I-${i.Id}`, DocType: 'Invoice'}})
        finalResponse.QueryResponse.Invoice = finalResponse.QueryResponse.Invoice.concat(allMemos.filter(m => m).map(m => {return {...m, DgId: `CM-${m.Id}`, DocType: 'CreditMemo'}}))
        finalResponse.QueryResponse.Invoice = finalResponse.QueryResponse.Invoice.concat( allJournals.filter(j => j).map(j => {return {...j, DgId: `J-${j.Id}`, DocType: 'JournalEntry'}}))
        finalResponse.QueryResponse.Invoice = finalResponse.QueryResponse.Invoice.concat( allPayments.filter(p => p).map(p => {return {...p, DgId: `P-${p.Id}`, DocType: 'Payment'}}))
        delete finalResponse.QueryResponse.JournalEntry
        console.log(authResponse.json)
        res.status(200).json(authResponse.json)
    } catch(e) {
        console.error(e)
    }
})


router.get('/CustomerReadInvoice', restricted, checkAdmin, refreshOauthToken, async function(req,res){
    var companyId = oauthClient.getToken().realmId;
    var customerId = req.query.qbo_id
    console.log(customerId)
    let invoiceStartPos = 1
    let memoStartPos = 1
    let journalStartPos = 1
    let paymentStartPos = 1
    let fetchedInvoices = []
    let fetchedMemos = []
    let fetchedJournals = []
    let fetchedPayments = []
    let allInvoices = []
    let allMemos = []
    let allJournals = []
    let allPayments = []
    let authResponse;
    try {
        while (invoiceStartPos == 1 || fetchedInvoices ) {
            let query = `select * from invoice where CustomerRef = '${customerId}' STARTPOSITION ${invoiceStartPos} MAXRESULTS 1000`
            authResponse = await oauthClient.makeApiCall({url: `${url}/v3/company/${companyId}/query?query=${query}`})
            fetchedInvoices = authResponse.json.QueryResponse.Invoice
            allInvoices = allInvoices.concat(fetchedInvoices)
            //console.log(fetchedInvoices)
            invoiceStartPos = invoiceStartPos + 1000
        }
        while (memoStartPos == 1 || fetchedMemos ) {
            let query = `select * from CreditMemo where CustomerRef = '${customerId}' STARTPOSITION ${memoStartPos} MAXRESULTS 1000`
            authResponse = await oauthClient.makeApiCall({url: `${url}/v3/company/${companyId}/query?query=${query}`})
            fetchedMemos = authResponse.json.QueryResponse.CreditMemo
            allMemos = allMemos.concat(fetchedMemos)
            //console.log(fetchedMemos)
            memoStartPos = memoStartPos + 1000
        }
        while (paymentStartPos == 1 || fetchedPayments ) {
            let query = `select * from payment where CustomerRef = '${customerId}' STARTPOSITION ${paymentStartPos} MAXRESULTS 1000`
            authResponse = await oauthClient.makeApiCall({url: `${url}/v3/company/${companyId}/query?query=${query}`})
            fetchedPayments = authResponse.json.QueryResponse.Payment
            allPayments = allPayments.concat(fetchedPayments)
            //console.log(fetchedPayments)
            paymentStartPos = paymentStartPos + 1000
        }
        finalResponse = authResponse.json
        finalResponse.QueryResponse.Invoice = allInvoices.filter(i => i).map(i => {return {...i, DgId: `I-${i.Id}`, DocType: 'Invoice'}})
        finalResponse.QueryResponse.Invoice = finalResponse.QueryResponse.Invoice.concat(allMemos.filter(m => m).map(m => {return {...m, DgId: `CM-${m.Id}`, DocType: 'CreditMemo'}}))
        finalResponse.QueryResponse.Invoice = finalResponse.QueryResponse.Invoice.concat( allPayments.filter(p => p).map(p => {return {...p, DgId: `P-${p.Id}`, DocType: 'Payment'}}))
        delete finalResponse.QueryResponse.Payment
        console.log(authResponse.json)
        res.status(200).json(authResponse.json)
    } catch(e) {
        console.error(e)
        res.status(500).json({e})
    }
})


router.get('/getCustomer', restricted, checkAdmin, refreshOauthToken, function(req,res){
    var companyId = oauthClient.getToken().realmId;
    var customerId = req.params.Id
    oauthClient
    .makeApiCall({url: `${url}v3/company/${companyId}/customer/${customerId}`})
    .then(function(authResponse) {
        //console.log(authResponse.json)
        res.status(200).json(authResponse.json)
    })
    .catch(function(e) {
        console.error(e)
        res.status(500)
    })
})

router.get('/postCompanyUpdate', restricted, checkAdmin, refreshOauthToken, function(req, res){
    var companyId = oauthClient.getToken().realmId;
    var body = req.params
    oauthClient
    .makeApiCall({
        url: `${url}/v3/company/${companyId}/customer?`,
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
    })
    .then(function(authResponse) {
        //do something with the response?
        //res.status(200)
        console.log(authResponse.json)
    })
    .catch(function(e) {
        console.error(e)
    })
})

module.exports = router