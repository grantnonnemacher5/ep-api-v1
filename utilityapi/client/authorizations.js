const UtilityAPI = require("../../config/utilityapi");

async function all() {
    try {
        const { data } = await UtilityAPI.axiosAuth().get("/authorizations")
        return data;
    } catch (e) {
        console.log(e)
    }
}

async function find(id) {
    try {
        const { data } = await UtilityAPI.axiosAuth().get(`/authorizations/${id}`)
        return data;
    } catch (e) {
        console.log(e)
    }
}

module.exports = {
    all,
    find
}