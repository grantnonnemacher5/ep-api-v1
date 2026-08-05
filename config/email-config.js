const creds = {
    username: process.env.NODEMAILER_EMAIL_ADDRESS || "support@energyprint.com",
    password: process.env.NODEMAILER_EMAIL_PASSWORD
} 

module.exports = {
    name: "smtp.office365.com" || process.env.SMTP_HOST,
    host: "smtp.office365.com" || process.env.SMTP_HOST,
    port: process.env.SMTP_PORT || 587,
    secure: false,
    auth: {
        user: creds.username,
        pass: creds.password
    },
}

// {:address=>"smtp.office365.com",
//  :port=>587,
//  :domain=>"office365.com",
//  :authentication=>:login,
//  :user_name=>"support@energyprint.com",
//  :password=>"",
//   :enable_starttls_auto=>true}