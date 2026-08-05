const SiB = require("./sendinblue")

// 16 = web signup
// 18 = live demo


async function main() {
    try {
        let email = "test@email.com"

        newContact = {
            email,
            listIds: [16],
            attributes: {
                "FIRSTNAME": "Test",
                "LASTNAME": "User",
                "COMPANY_NAME": "Test User's Company"
            }
        }

        const contacts = await SiB.createContact(newContact)

        const existingContact = (await SiB.getContact(email)).data
        if (existingContact) {
            await SiB.updateContact(email, {listIds: [...existingContact.listIds, 18]})
        }
        console.log(existingContact)
    } catch(e) { console.log(e) }
    
}

main()