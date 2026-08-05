const UtilityAPI = require("../../config/utilityapi");

async function all() {
    try {
        const { data } = await UtilityAPI.axiosAuth().get("/meters")
        return data;
    } catch (e) {
        console.log(e)
    }
}

async function find(id) {
    try {
        const { data } = await UtilityAPI.axiosAuth().get(`/meters/${id}`)
        return data;
    } catch (e) {
        console.log(e)
    }
}

async function activate(uid) {
    try {
        const body = { meters: [`${uid}`], frequency: "monthly"}
        const { data } = await UtilityAPI.axiosAuth().post(`/meters/ongoing-monitoring`, body)
        return data;
    } catch (e) {
        console.log(e)
    }
}

async function activateAnnual(uid) {
    try {
        const body = { meters: [`${uid}`], frequency: "monthly", prepay: "prepay_yearly"}
        const { data } = await UtilityAPI.axiosAuth().post(`/meters/ongoing-monitoring`, body)
        return data;
    } catch (e) {
        console.log(e)
    }
}

async function fetchHistory(uid) {
    try {
        const body = { meters: [`${uid}`] }
        const { data } = await UtilityAPI.axiosAuth().post(`/meters/historical-collection`, body)
        return data;
    } catch (e) {
        console.log(e)
    }
}

async function deactivate(uid) {
    try {
        const body = { meters: [`${uid}`], frequency: "off"}
        const { data } = await UtilityAPI.axiosAuth().post(`/meters/ongoing-monitoring`, body)
        return data;
    } catch (e) {
        console.log(e)
    }
}

module.exports = {
    all,
    find,
    activate,
    deactivate,
    activateAnnual,
    fetchHistory
}