const AC = require("./activecampaign")
const fs = require("fs")
const db = require("../../data/db-config")

async function sleep(ms) {
   return new Promise(r => setTimeout(r, ms));
}

// AC.getAllAccounts()
//     .then(r => {
//         console.log(r)
//         fs.writeFile("ac-accounts.json", JSON.stringify(r), (err) => {
//             console.log("wrote file")
//         });
//     })
//     .catch(console.log)

async function main() {

    const accounts = JSON.parse(fs.readFileSync('./ac-accounts-with-ucids.json'))
    const pairedAccounts = accounts.filter(acc => acc.utility_company_id).slice(0,100)
    const accountData = []
    for (let i in pairedAccounts) {
        const acc = pairedAccounts[i]
        const accWithDetails = await AC.attachAccountDetails(acc)
        await sleep(1000)
        const accWithContacts = await AC.getAccountContacts(accWithDetails)
        await sleep(1000)
        console.log(accWithContacts)
        accountData.push(accWithContacts)
    }

    fs.writeFile("ac-accounts-with-metadata.json", JSON.stringify(accountData), (err) => {
        console.log("wrote file")
    });
    // const accounts = JSON.parse(fs.readFileSync('./ac-accounts.json'))

    
    // const utility_companies = await db("utility_companies")
    
    // accounts.forEach(acc => {
    //     const matchingCompany = utility_companies.find(uc => uc.name == acc.name)
    //     if (matchingCompany) {
    //         acc["utility_company_id"] = matchingCompany.id
    //     } else {
    //         acc["utility_company_id"] = ""
    //     }
    // })
    
    // fs.writeFile("ac-accounts-with-ucids.json", JSON.stringify(accounts), (err) => {
    //     console.log("wrote file")
    // });
}
main()