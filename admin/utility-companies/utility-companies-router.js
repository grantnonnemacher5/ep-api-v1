const router = require("express").Router();
const {all, accounts, uams} = require("./utility-companies-model")

router.get("/", (req, res) => {
    all()
        .then(companies => res.status(200).json(companies))
        .catch(err => res.status(500).json({ message: 'Failed to get companies' }));
});

router.get("/:utility_company_id/accounts", (req, res) => {
    const {os} = req.decodedJwt
    const { utility_company_id } = req.params;
    accounts(utility_company_id, {os})
        .then(accounts => res.status(200).json(accounts))
        .catch(err => {console.log(err); res.status(500).json({ message: 'Failed to get accounts' })});
});

router.post("/:utility_company_id/accounts/:account_id/uams", (req, res) => {
    const {os} = req.decodedJwt
    const { utility_company_id, account_id } = req.params;
    uams(account_id, {include_bills: true, ...req.body, os})
        .then(accounts => res.status(200).json(accounts))
        .catch(err => {console.log(err); res.status(500).json({ message: 'Failed to get accounts' })});
});

module.exports = router; 