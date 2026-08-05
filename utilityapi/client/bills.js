const UtilityAPI = require("../../config/utilityapi");

async function allForMeter(meterId) {
    try {
        const { data } = await UtilityAPI.axiosAuth().get(`/bills?meters=${meterId}`)
        return data;
    } catch (e) {
        console.log(e)
    }
}

async function allForMeters(meterIds) {
    try {
        const { data } = await UtilityAPI.axiosAuth().get(`/bills?meters=${meterIds.join(",")}`)
        return data;
    } catch (e) {
        console.log(e)
    }
}

async function find(id) {
    try {
        const { data } = await UtilityAPI.axiosAuth().get(`/bills/${id}`)
        return data;
    } catch (e) {
        console.log(e)
    }
}

module.exports = {
    allForMeter,
    allForMeters,
    find
}