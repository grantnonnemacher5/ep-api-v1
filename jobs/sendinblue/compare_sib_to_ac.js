require("dotenv").config()
const fs = require("fs")
const db = require("../../data/db-config")
const SiB = require("./sendinblue")
const { getTimestamps } = require("../../helpers/timeHelpers")
function openFile(fn) {
    return JSON.parse(fs.readFileSync(fn))
}

async function createNotes() {
    const notes = await db("sib_migration_records").whereNotNull("sib_id").where({created: false})

    for (let i in notes) {
        if (i > 0) return
        const note = notes[i]
        const newNote = {
            text: note.content,
        }
        if (note.record_type = "contact") {
            newNote.contactIds = [note.sib_id]
        }  else if (note.record_type = "deal") {
            newNote.dealIds = [note.sib_id]
        }  else if (note.record_type = "account") {
            newNote.companyIds = [note.sib_id]
        }
        if (i == 0) {
            try {
                console.log("creating", note.id)
                await SiB.createNote(newNote)
                await db("sib_migration_records").where({id: note.id}).update({created: true})
            } catch (e) {
                console.log(e)
            }
        }
    }
}

async function mapSibData() {
    const sib_companies = openFile("./sendinblue/companies.json")
    const sib_deals = openFile("./sendinblue/deals.json")
    const sib_contacts = openFile("./sendinblue/contacts.json")

    const ac_deals = openFile("./ac-deals.json")
    const ac_contacts = openFile("./ac-contacts.json")
    const ac_accounts = openFile("./all-accounts-unscoped.json")
    const ac_notes = openFile("./ac-notes-with-ids.json")
    
    for (let i in ac_notes) {
        let n = ac_notes[i]
        if (n.deal) {
           const deal_name = n.deal.title
           const sibDeal = sib_deals.find(sib_d => sib_d.attributes.deal_name == deal_name)
           if (sibDeal) {
               console.log(sibDeal)
               await db("sib_migration_records").where({record_type: "deal", ac_id: n.id}).update({sib_id: sibDeal.id})
           }
        }
        else if (n.contact) {
            const contactEmail = n.contact.email
            const sibContact = sib_contacts.find(sib_c => sib_c.email == contactEmail)
            if (sibContact) {
                console.log(sibContact)
                await db("sib_migration_records").where({record_type: "contact", ac_id: n.id}).update({sib_id: sibContact.id})
            }
        }
        if (n.account_id) {
            // console.log(n)
            const account = ac_accounts.find(a => a.id == n.account_id)
            const accountName = account.name
            console.log(accountName)
            console.log(sib_companies[0])
            const sibCompany = sib_companies.find(sib_c => [sib_c.attributes.name, sib_c.attributes.dashboard_name].includes(accountName))
            if (sibCompany) {
                // console.log(sibCompany)
                await db("sib_migration_records").where({record_type: "account", ac_id: n.id}).update({sib_id: sibCompany.id})
            }

        }
    }
    console.log("----- DONE ------")
    
    // INSERT cached notes
    // for (let i in ac_notes) {
    //     const note = ac_notes[i]
    //     await db("sib_migration_records").insert({
    //         ac_id: note.id,
    //         content: note.note,
    //         record_type: note.deal ? "deal" : note.contact ? "contact" : note.account ? "account" : "unknown",
    //         ...getTimestamps()
    //     })
    // }


}

mapSibData()
// createNotes()