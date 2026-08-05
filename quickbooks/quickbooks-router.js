const router = require("express").Router()
const authRouter = require("./auth/auth-router")
const customersRouter = require("./customers/customers-router")
const {refreshOauthToken} = require("../middleware/quickbooks-middleware")

router.use("/auth", authRouter)
// router.use("/customers", refreshOauthToken, customersRouter)

module.exports = router