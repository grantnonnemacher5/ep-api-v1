require("dotenv").config()

const {blake3} = require("hash-wasm")

module.exports = async (req, res, next) => {
    const webhook_signing_secret = process.env.EP_WEBHOOK_SIGNING_SECRET;

    const {data, nonce, ep_webhook_signature} = req.body;
        
    const expected_signature = await blake3(`${webhook_signing_secret}.${nonce}.${JSON.stringify(data)}`)
    
    if (ep_webhook_signature === expected_signature) {
        next();
    } else {
        console.log("Invalid signature")
        res.status(500).json({success: false})
    }
}