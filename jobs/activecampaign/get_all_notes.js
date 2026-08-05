const axios = require("axios")

require ("dotenv").config()

const db = require("../../data/db-config")

const doRequest = require("../../google-sheets/doRequest")
const Spreadsheet = require("../../google-sheets/spreadsheet-model")
const AC_NOTES_SHEET_ID = "1HaEpHlC_bvfDmERVxGKw77aS-xXFmV30YM8RAYsTW64"
const {numToSSColumn} = require("../../helpers/sheets-helper")
const {getAllDeals, getAllTasks, getAllActivities, getAllContacts, getContactAccount} = require("./activecampaign")
const moment = require("moment")
const DATE_INDICES = [4,5]
const fs = require("fs")

async function main() {
    const notes = []
    let newNotes = []
    let offset = 0 
    while (newNotes.length || offset === 0) {

        const AC_URL = `http://energyprint63678.api-us1.com/api/3/notes/?api_key=bd517896fee83a23ec77b65a26248c1faa32ed3a4537e33ff8ad9515e752914f638d2e05&limit=100&offset=${offset}`
        offset += 100
        newNotes = (await axios.get(AC_URL)).data.notes
        console.log('beep')
        newNotes.forEach(n => delete n.links)
        newNotes.forEach(n => {n.owner_type = n.owner.type; n.owner_id = n.owner.id; delete n.owner})
        notes.push(...newNotes)
        await new Promise(r => setTimeout(r, 2000));
    }
    // console.log(notes)
    console.log(notes.filter(n => n.owner_type === "activity"))

    const deals = JSON.parse(fs.readFileSync('./ac-deals.json'))
    // const deals = await getAllDeals()
    // fs.writeFile("ac-deals.json", JSON.stringify(deals), (err) => {
        
    // });
    console.log("got deals")
    const tasks = JSON.parse(fs.readFileSync('./ac-tasks.json'))
    // const tasks = await getAllTasks()
    // fs.writeFile("ac-tasks.json", JSON.stringify(tasks), (err) => {
        
    // });
    console.log("got Tasks")
    const activities = JSON.parse(fs.readFileSync('./ac-activities.json'))
    // const activities = await getAllActivities()
    // fs.writeFile("ac-activities.json", JSON.stringify(activities), (err) => {
        
    // });
    console.log("got activities")
    console.log(activities[0])
    const contacts = JSON.parse(fs.readFileSync('./ac-contacts.json'))
    // const contacts = await getAllContacts()
    // fs.writeFile("ac-contacts.json", JSON.stringify(contacts), (err) => {
        
    // });
    console.log("got contacts")


    for (let i in notes) {
        const note = notes[i]
        note.account_id = null
        note.contact_id = null
        note.deal_id = null
        if (note.owner_type === "account") {
            note.account_id = note.owner_id
        } else if (note.owner_type === "deal") {
            note.deal_id = note.owner_id
            const deal = deals.find(d => d.id === note.owner_id)
            console.log(deal)
            if (deal) note.account_id = deal.account
        } else if (note.owner_type === "deal-task") {
            const task = tasks.find(t => t.id === note.owner_id)
            if (task && task.owner.type === "deal") {
                console.log(task)
                note.deal_id = task.owner.id;
                const deal = deals.find(d => d.id === task.owner.id)
                if (deal) {
                    note.account_id = deal.account
                    note.deal_id = deal.id
                }
                console.log(note)
            } else if (task && task.owner.type === "contact") {
                note.contact_id = task.owner.id
                const contact = contacts.find(c => c.id === task.owner.id)
                // if (contact) note.account_id = await getContactAccount(contact.id)
            }
        } else if (note.owner_type === "contact") {
            let acc_id
            note.contact_id = note.owner_id
            const contact = contacts.find(c => c.id === note.owner_id)
            // if (contact) note.account_id = await getContactAccount(contact.id)
            // fetch contact deals, use deal to get acc id
        } else if (note.owner_type === "activity") {
            // console.log(note)
            const activity = activities.find(a => a.id === note.owner_id)
            // console.log(activity)
            if (activity && activity.contacts && activity.contacts[0]) {
                const contact = contacts.find(c => c.id === activity.contacts[0].id)
                if (contact) {
                    note.contact_id = contact.id
                    // note.account_id = await getContactAccount(contact.id)
                }
            } else if (activity && activity.subscriberid) {
                // console.log('finding subscriberid')
                note.contact_id = activity.subscriberid
                // note.account_id = await getContactAccount(activity.subscriberid)
                // console.log(note)
            }
        }
    }
    notes.forEach(n => { if (!n.account_id) n.account_id = ""})
    notes.forEach(n => { if (!n.contact_id) n.contact_id = ""})
    notes.forEach(n => { if (!n.deal_id) n.deal_id = ""})

    fs.writeFileSync("./ac-notes-with-ids.json", JSON.stringify(notes))

    const sheetData = [Object.keys(notes[0])] // property names as headers
    const numberOfColumns = sheetData[0].length;
    for (let i in notes) {
        const note = notes[i]
        const row = Object.values(note).map(v => v === null ? "" : v)

        DATE_INDICES.forEach(idx => {
            if (row[idx]) row[idx] = moment(row[idx]).format("L") // convert isostring to date
        })
        sheetData.push(row) // property values each row
    }
    const whiteSpace = new Array(numberOfColumns).fill("")
    sheetData.push([`Generated ${new Date().toUTCString()}`, ...whiteSpace.slice(1)])
    for (let i = 0 ; i < 500; i++) {
        sheetData.push(whiteSpace)
    }
    const rowCount = sheetData.length
    doRequest(api => Spreadsheet.updateValues(api, AC_NOTES_SHEET_ID, {range: `A1:${numToSSColumn(numberOfColumns)}${rowCount}`, rows: sheetData}))
    // process.exit()
}

// getAllDeals().then(console.log)
// getAllTasks().then(console.log)
// getAllContacts().then(console.log)
// getContactAccount('189').then(console.log)
main()

// if an account, use the owner_id
// if a deal, get account from deal
// if a dealtask, get deal, get account
// if a contact, get deal, get account
// if an activity, get contact, get deal, get account