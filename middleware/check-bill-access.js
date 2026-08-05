const db = require('../data/db-config');
const { getCompanyProperties } = require('../properties/properties-model');

module.exports = async (req, res, next) => {
    const {company_id} = req.decodedJwt;
    const properties = await getCompanyProperties(company_id)
    const pids = properties.map(p => p.id)
    const utility_account_meters = await db("utility_meters as um")
        .leftJoin("utility_account_meters as uam", "um.id", "uam.utility_meter_id")
        .whereIn("um.property_id", pids)
        .select("utility_account_id")
    const accountIds = utility_account_meters.map(uam => uam.utility_account_id)
    req.accountIds = accountIds;
    const bill = await db("utility_bills").where({id: req.params.bid}).first()
    if (bill && accountIds.includes(bill.utility_account_id)) {
        next();
    } else {
        res.status(401).json({message: "You aren't authorized to view this bill."})
    }
}