const {getCompanyUams} = require("../utility-account-meters/utility-account-meter-model")
const Users = require("../auth/auth-model")
module.exports = async (req, res, next) => {
    const user = await Users.findById(req.decodedJwt.user_id)
    if (user.email.includes("energyprint.com")) {
        // admins get it all
        next();
    } else {
        const uams = await getCompanyUams(req.decodedJwt.company_id)
        const uamIds = uams.map(uam => uam.uam_id)
        if (uamIds.includes(+req.params.mid)) {
            next();
        } else {
            res.status(401).json({message: "You aren't authorized to access that meter."})
        }
    }
}