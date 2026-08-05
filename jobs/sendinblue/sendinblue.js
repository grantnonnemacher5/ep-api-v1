require("dotenv").config()
const axios = require("axios")
const BASE_URL = "https://api.sendinblue.com/v3/"

const axiosAuth = () => {

    const {SIB_API_KEY} = process.env;
    return axios.create({
        baseURL: BASE_URL,
        timeout: 120000,
        headers: {
            'api-key': SIB_API_KEY,
            Accept: "application/json",
            "Content-Type": "application/json"
        }
    })
}


// 16 = web signup
// 18 = live demo

module.exports = {
    getAll,
    getAllDeals,
    getAllCompanies,
    getAllContacts,
    createNote,
    createContact,
    getContact,
    updateContact
}

function createContact(newContact) {
    return axiosAuth().post("contacts", newContact)
}

function getContact(email) {
    return axiosAuth().get(`contacts/${encodeURIComponent(email)}`)
}

function updateContact(email, params) {
    return axiosAuth().put(`contacts/${encodeURIComponent(email)}`, params)
}

function createNote(newNote) {
    return axiosAuth().post("crm/notes", newNote)
}


async function getAllCompanies(options={}) {
    const allItems = []
    const newItems = []
    const pageLength = options.limit || 10000
    let offset = 0
    while (offset == 0 || newItems.length) {
        try {
            const res = await axiosAuth().get(`companies?limit=${pageLength}&offset=${offset}`)
            console.log(res.data)
            allItems.push(...res.data.items)
            offset += pageLength
        } catch(e) {
            console.log(e)
        }
    }
    return allItems
}
async function getAllDeals(options={}) {
    const allItems = []
    const newItems = []
    const pageLength = options.limit || 10000
    let offset = 0
    while (offset == 0 || newItems.length) {
        try {
            const res = await axiosAuth().get(`crm/deals?limit=${pageLength}&offset=${offset}`)
            allItems.push(...res.data.items)
            console.log(res.data)
            offset += pageLength
        } catch(e) {
            console.log(e)
        }
    }
    return allItems
}

async function getAllContacts(options={}) {
    const allItems = []
    let newItems = []
    const pageLength = options.limit || 10000
    let offset = 0
    while (offset == 0 || newItems.length) {
        try {
            const res = await axiosAuth().get(`/contacts?limit=${pageLength}&offset=${offset}`)
            console.log(res.data)
            newItems = res.data.contacts
            allItems.push(...newItems)
            offset += pageLength
        } catch(e) {
            console.log(e)
        }
    }
    return allItems
}
async function getAll(resource, options={}) {
    const allItems = []
    const newItems = []
    const pageLength = options.limit || 10000
    let offset = 0
    while (offset == 0 || newItems.length) {
        try {
            const res = await axiosAuth().get(`/${resource}?limit=${pageLength}`)
            console.log(res.data)
            
            allItems.push(...res.data.contacts)
            offset += pageLength
        } catch(e) {
            console.log(e)
        }
    }
    return allItems
}