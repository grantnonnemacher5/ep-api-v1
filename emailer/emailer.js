require("dotenv").config()
const nodemailer = require("nodemailer");
const emailConfig = require("../config/email-config")
module.exports = {
    send
}

async function send(email) {
    try {

        let transporter = nodemailer.createTransport(emailConfig)
        if (process.env.NODE_ENV != "production") {
            email.to = "michael.harms@energyprint.com"
        }

        const message = {
            from: `EnergyPrint <utilities@energyprint.com>`,
            to: email.to,
            subject: email.subject,
            text: email.body,
            html: email.html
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

