const SiB = require("./sendinblue")
const fs = require("fs")
async function main() {
    try {
        const deals = await SiB.getAllDeals({limit: 1000})
        console.log(deals)
        fs.writeFileSync("./sendinblue/deals.json", JSON.stringify(deals))

        const contacts = await SiB.getAllContacts({limit: 1000})
        console.log(contacts)
        fs.writeFileSync("./sendinblue/contacts.json", JSON.stringify(contacts))
        
        const companies = await SiB.getAllCompanies({limit: 10000})
        console.log(companies)
        fs.writeFileSync("./sendinblue/companies.json", JSON.stringify(companies))
    } catch(e) { console.log(e) }
    
}

main()