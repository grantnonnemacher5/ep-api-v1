require("dotenv").config()
const axios = require("axios")
const db = require("../../data/db-config")

const SiB = require("./sendinblue")

const intervalInMs = (60 * 60 * 1000 * 24 * 30)

async function main() {
    const usersToUpdate = await db("demo_user_info")
        .leftJoin("users", "users.id", "demo_user_info.user_id")
        .leftJoin("people", "people.user_id", "users.id")
        .leftJoin("companies", "companies.id", "people.company_id")
        .where("demo_user_info.created_at", ">", new Date(Date.now() - intervalInMs))
        .where("sent_to_sib", "=", false)
        .select("demo_user_info.id as dui_id", "users.email", "people.first_name", "people.phone", "people.last_name", "companies.name as company_name")

    for (let i in usersToUpdate) {
        const user = usersToUpdate[i]
        
        newContact = {
            email: user.email,
            listIds: [18],
            attributes: {
                "FIRSTNAME": user.first_name,
                "LASTNAME": user.last_name,
                "COMPANY_NAME": user.company_name
                
            }
        }

        if (user.phone) {
            newContact.attributes.PHONE_1 = `${user.phone}`
        }

        try {

            await SiB.createContact(newContact)
            // update db
            await db("demo_user_info").where({id: user.dui_id}).update({sent_to_sib: true})
        } catch (e) {
            console.log(e)
            try {
                let existingContact = (await SiB.getContact(user.email)).data
                if (existingContact) {
                    await SiB.updateContact(user.email, {listIds: [...existingContact.listIds, 18]})
                    await db("demo_user_info").where({id: user.dui_id}).update({sent_to_sib: true})
                }
                
            } catch (e) {
                console.log(e)
            }
            console.log(e)
        }
    }
    

    process.exit()
}

main()