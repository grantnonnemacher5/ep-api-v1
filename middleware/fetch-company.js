const Company = require("../companies/companies-model")

module.exports = async (req,res,next) => {
    const submittedKey = req.headers.authorization;
    if (!submittedKey) {
        res.status(401).json({message: "Please provide your api key as an 'Authorization' header."})
    } else {
        const company = await Company.findBy({api_key: submittedKey})
        if (!company) {
            res.status(401).json({message: "Couldn't find your company. Is your API key valid?"})
        } else {
            req.companyId = company.id;
            next();
        }
    }
}