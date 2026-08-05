const {getCompanyProperties} = require("../properties/properties-model")
const Users = require("../auth/auth-model")
module.exports = async (req, res, next) => {
    if (req.decodedJwt) {
        const user = await Users.findById(req.decodedJwt.user_id)
        if (user.email.includes("energyprint.com")) {
            // admins get it all
            next();
        } else {
            
            const properties = await getCompanyProperties(req.decodedJwt.company_id)
            req.properties = properties
            const propIds = properties.map(p => p.id)
            if (propIds.includes(+req.params.pid)) {
                next();
            } else {
                res.status(401).json({message: "You aren't authorized to view that property."})
            }
        }
    }
    else if (req.decodedWidgetJwt) {
        if (req.decodedWidgetJwt.selectedPropertyIds.includes(+req.params.pid)) {
            next();
        } else {
            res.status(401).json({message: "You aren't authorized to view that property."})
        }
    }
}