const express = require("express");

// Middleware Packages
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const {apiLimiter, loginLimiter} = require("./middleware/auth-limiter")

// Routes compartmentalize endpoints for specific resources
const propertiesRouter = require("./properties/properties-router");
const paymentsRouter = require("./payments/payments-router");
const webhookRouter = require("./webhooks/webhooks-router");
const authRouter = require("./auth/auth-router");
const productRouter = require("./product/product-router");
const utilityRequestsRouter = require("./utility-requests/utility-requests-router")
const restricted = require("./middleware/restricted-middleware");
const checkAdmin = require("./middleware/check-admin")
const adminRouter = require("./admin/admin-router")
const uapiRouter = require("./utilityapi/uapi-router")
const demoRouter = require("./demo/demo-router")
const uamsRouter = require("./utility-account-meters/utility-account-meter-router")
const accountsRouter = require("./utility-accounts/utility-accounts-router.js")
const utilityBillsRouter = require("./utility-bills/utility-bills-router")
const validateEpWebhook = require("./middleware/validate-ep-webhook")
const companiesRouter = require("./companies/companies-router")
const reportsRouter = require("./reports/reports-router")
const netzeroRouter = require("./netzero/netzero-router")
const dynamoRouter = require("./dynamo/dynamo-router")
const publicChargebeeRouter = require("./chargebee/chargebee-public-router.js")
const costAvoidanceProjectsRouter = require("./cost-avoidance-projects/cost-avoidance-projects-router.js")
const credentialsCaptureRouter = require("./express-onboardings/credentials-capture-router.js")
const invoiageAuthorizationsRouter = require("./invoiage/authorizations-router.js")
const utilityCompaniesRouter = require("./utility_companies/utility-companies-router.js")
const invoiageBillsRouter = require("./textract/invoiage-bills-router.js")
const fileRouter = require("./file/file-router.js")
const publicTextractBillsRouter = require("./textract/public-textract-bills-router.js")



const server = express();

// server-wide middleware
server.use(helmet());
server.use(cors());
server.use(express.json({limit: "30mb"}));
server.use(express.urlencoded({ extended: true }));
// server.use(express.bodyParser({limit: "50mb"}))
server.use(morgan(function (tokens, req, res) {
  // todo - move this to a middleware helper
  return [
    tokens.date(req,res).replace(/^\w+,\s+/ig, ""),
    tokens.method(req, res),
    tokens.url(req, res),
    tokens.status(req, res),
    req.headers['x-real-ip'],
    tokens['response-time'](req, res), 'ms'
  ].join(' ')
}));

server.use("/auth", loginLimiter, authRouter);


server.use("/public", apiLimiter, publicTextractBillsRouter);

// api endpoints
server.use("/file", apiLimiter, fileRouter);
server.use("/documents", apiLimiter, restricted, invoiageBillsRouter);
server.use("/authorizations", apiLimiter, restricted, invoiageAuthorizationsRouter);
server.use("/utility_companies", apiLimiter, restricted, utilityCompaniesRouter);
server.use("/credentials-transfer", apiLimiter, credentialsCaptureRouter);
server.use("/properties", restricted, apiLimiter, propertiesRouter);
server.use("/meters", restricted, apiLimiter, uamsRouter);
server.use("/utility_accounts", restricted, apiLimiter, accountsRouter)
server.use("/utility_bills", restricted, apiLimiter, utilityBillsRouter)
server.use("/webhooks", apiLimiter, webhookRouter)
server.use("/delivery", restricted, apiLimiter, companiesRouter)
server.use("/companies", restricted, apiLimiter, companiesRouter)
server.use("/reports", restricted, apiLimiter, reportsRouter)
server.use("/cost_avoidance_projects", restricted, apiLimiter, costAvoidanceProjectsRouter)
server.use("/dynamo", dynamoRouter)
server.use("/invoices", publicChargebeeRouter)


// app endpoints
server.use("/payments", restricted, paymentsRouter);
server.use("/demo", demoRouter);
server.use("/product", productRouter)
server.use("/utility_email_requests", restricted, checkAdmin, utilityRequestsRouter)
server.use("/admin", restricted, checkAdmin, adminRouter)
server.use("/netzero", restricted, checkAdmin, netzeroRouter)

server.use("/utilityapi", restricted, checkAdmin, uapiRouter)

server.post("/webhookendpoint", validateEpWebhook, async (req, res) => {
    console.log("Incoming webhook request body:", req.body)
    res.status(200).json({success: true})
  })

server.post("/logbody", (req,res) => {
  console.log(req.body)
  res.status(201).json({success: true})
})

server.get("/", apiLimiter, (req,res) => {
    res.json({message: "Server is up and running"})
})

module.exports = server;
