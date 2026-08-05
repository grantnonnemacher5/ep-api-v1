const db = require("../../data/db-config");
const s3Download = require("../../file_upload/s3-download")

module.exports = {
    getAuthLetters,
    getBlankLetters
}

async function getBlankLetters(request) {
    try {
        const blankLetters = await db("onboarding_authorization_forms").where({utility_company_id: request.utility_company_id})
        if (blankLetters[0]) {
            for ( let i = 0 ; i < blankLetters.length ; i++ ) {
                let letter = blankLetters[i]
                let extensionBuilder = letter.form_file_file_name.split(".")
                let extension = extensionBuilder[extensionBuilder.length - 1]
                blankLetters[i].extension = extension
                blankLetters[i].download_url = `https://energyprint-qa.s3.amazonaws.com/onboarding/authorization_forms/${letter.id}/${letter.form_file_file_name}`
            }

            return blankLetters
        } else {
            return [{
                form_file_file_name: "EP-authorization-template.docx",
                download_url: "http://live.energyprint.com/images/LI-authorization-template.docx",
                extension: "docx"
            }]
        }
        // SELECT `onboarding_authorization_forms`.* FROM `onboarding_authorization_forms` WHERE `onboarding_authorization_forms`.`utility_company_id` = 4
    } catch(e) {

    }
}

async function getAuthLetters(request) {
    try {

        const authLetters = await db("authorization_letters")
        .where({authorizable_type: "UtilityAccount", authorizable_id: request.utility_account_id})
        .orWhere( function () {
            this.where({authorizable_type: "Company"}) 
            .whereIn("authorizable_id", [request.c2_id].filter(v => v))
            .andWhere({utility_company_id: request.utility_company_id  })
        }).orderBy("authorizable_type", "desc")
        
        for ( let i = 0 ; i < authLetters.length ; i++ ) {
            let letter = authLetters[i]
            let extensionBuilder = letter.document_file_name.split(".")
            let extension = extensionBuilder[extensionBuilder.length - 1]
            authLetters[i].extension = extension
            authLetters[i].download_url = await s3Download(`authorization_letter/${letter.id}.${extension}`)
        }
        return authLetters
    } catch(e) {
        console.log(e)
        return []
    }

}