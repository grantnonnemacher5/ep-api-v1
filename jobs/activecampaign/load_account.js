const AC = require("./activecampaign")
const fs = require("fs")
const db = require("../../data/db-config")


async function main() {
    try {

        // const savedAccounts = JSON.parse(fs.readFileSync("./ac-accounts-with-metadata.json"))
        const savedAccounts = JSON.parse(fs.readFileSync("./all-accounts.json"))
                                
        for (let i in savedAccounts) {
            await AC.insertEpData(savedAccounts[i])
        }
        console.log('done')
    } catch(e) {
        console.log(e)
    }
}

main() 