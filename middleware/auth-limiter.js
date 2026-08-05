require("dotenv").config()
const rateLimit = require("express-rate-limit")

function getRealIp(req) {
    return req.headers['x-real-ip']
}

const LIMITER_PARAMS = {
    windowMs: 60 * 60 * 1000, // 1 hour
    keyGenerator: getRealIp
}

const DEV_LIMITER = rateLimit({
    ...LIMITER_PARAMS,
    windowMs: 15 * 60 * 1000,
    max: 500,
    message: "Limit Reached in Dev - Are you looping requests? Restart the server to reset rate limiting.",
});

const API_LIMITER = rateLimit({
    ...LIMITER_PARAMS,
    max: 2000,
    windowMs: 5 * 60 * 1000,
    message: "Rate limit exceeded. You are likely looping."
})

const LOGIN_LIMITER = rateLimit({
    ...LIMITER_PARAMS,
    max: 60,
    message: "Too many login attempts."
})

const SIGNUP_LIMITER = rateLimit({
    ...LIMITER_PARAMS,
    max: 10,
    message: "Too many accounts created, please try again in an hour."
})

const invoyageLimiter = rateLimit({
    ...LIMITER_PARAMS,
    windowMs: 800, // 1 hour
    max: 1,
    message: "Too many textract requests"
})

module.exports = {
    apiLimiter: API_LIMITER,
    signupLimiter: !["development"].includes(process.env.NODE_ENV) 
        ? SIGNUP_LIMITER
        : DEV_LIMITER,
    loginLimiter: !["development"].includes(process.env.NODE_ENV)
        ? LOGIN_LIMITER 
        : DEV_LIMITER,
    invoyageLimiter
}