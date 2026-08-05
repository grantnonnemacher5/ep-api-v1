require("dotenv").config()
const db = require("../data/db-config")
const nodemailer = require("nodemailer");
const previewEmail = require("preview-email");
const emailConfig = require("../config/email-config")
const {emailRegex} = require("../helpers/regexHelpers")
const {getTimestamps} = require("../helpers/timeHelpers")
const EmailBuilder = require("./helpers/builder")
module.exports = {
    preview,
    send
}


async function send(email, request, email_type="Request") {
    try {

        let attachments = await EmailBuilder.getAttachments(request, {download: true})
        await db("automated_email_logs").insert({
            email_type,
            to: email.to,
            subject: email.subject,
            body: email.body,
            utility_account_id: request.utility_account_id,
            has_attachments: (!!attachments && attachments.length),
            ...getTimestamps()
        })

        let transporter = nodemailer.createTransport(emailConfig)
        if (process.env.NODE_ENV != "production") {
            email.to = process.env.REQUEST_EMAILS || "michael.harms@energyprint.com"
        }

        

        const message = {
            from: `EnergyPrint" <utilities@energyprint.com>`,
            to: email.to,
            subject: email.subject,
            text: email.body,
            attachments: attachments
        }
        if (process.env.NODE_ENV != "production") { // stamp environments outside of prod
            message.from = `[${(process.env.NODE_ENV || "dev").toUpperCase()}] ${message.from}`
        }
        console.log("About to send:", message)
        const info = await transporter.sendMail(message)
        console.log("Message sent: ", info)
        
        
        return {success: true}
    } catch (e) {
        console.log(e)
        return {success: false}
    }
}




async function preview(email) {
    try {

        const message = {
            from: '"Hello World" <marcia.eichmann15@ethereal.email>',
            to: email.to.match(emailRegex)[0] || "Elon@mars.com",
            subject: email.subject,
            text: email.body,
            // html: "<b>HEY THERE</b>"
        }
        
        const previewOptions = {
            id: `${email.subject}`,
            dir:`/home/vagrant/energyprint/ep-api-v1/utility-requests/email-previews` || process.env.EMAIL_PREVIEW_DIRECTORY
        }
    
        console.log("sending", message, previewOptions)

        
        const preview = await previewEmail(message, previewOptions)
        
        console.log(preview)
        // console.log("Message sent: ", message.messageId)
        
        // console.log("Preview URL: ", nodemailer.getTestMessageUrl(info))
        return {success: true, preview}
    }
    catch (e) { console.log(e); return {success: false}}
}
