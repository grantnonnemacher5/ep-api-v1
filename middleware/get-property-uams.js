const db = require('../data/db-config')

module.exports = async (req,res,next) => {
    const idPairs = await db("properties as p").where({"p.id": req.params.pid})
        .join("utility_meters as um", "um.property_id", "p.id")
        .join("utility_account_meters as uam", "uam.utility_meter_id", "um.id")
        .select("uam.id as uam_id", "p.id as property_id")
    var propertyUams = idPairs.filter(pair => pair.property_id === p.id).map(pair => pair.uam_id )
    req.property_uams = propertyUams
    next();
}