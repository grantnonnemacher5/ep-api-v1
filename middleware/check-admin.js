const Users = require("../auth/auth-model")

module.exports = async (req,res,next) => {
    const jwt = req.decodedJwt;
    if (!jwt) {
        res.status(401).json({message: "I don't see a jwt."})
    } else {
        if (jwt.admin || jwt.email.includes("@energyprint.com")) {
            next();
        } else {
            res.status(401).json({success: false, message: "This feature is only available to admins."})
        }
    }
}