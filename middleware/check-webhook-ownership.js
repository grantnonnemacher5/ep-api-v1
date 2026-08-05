const Webhook = require("../webhooks/webhooks-model")

module.exports = async (req,res,next) => {
    const {wid} = req.params
    if (wid && !/[^\d]/.test(wid)) {
        const webhook = await Webhook.findBy({id: wid})
        console.log(webhook)
        if (webhook.company_id == req.decodedJwt.company_id) {
            next();
        } else {
            res.status(401).json({success: false, message: "Unauthorized"})
        }
    } else {
        next();
    }
        
}