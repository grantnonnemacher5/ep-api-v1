const router = require("express").Router()
const UtilityCompanies = require("./utility-companies-model")
const {accounts, uams} = require("../admin/utility-companies/utility-companies-model")

router.get("/", (req, res) => {
  UtilityCompanies.getAllPublic()
  .then(r => res.status(200).json(r))
  .catch(err => res.status(500).json({err}))
})

router.get("/:utility_company_id/accounts", (req, res) => {
  const {os, company_id} = req.decodedJwt
  const { utility_company_id } = req.params;
  accounts(utility_company_id, {os, company_id})
      .then(accounts => res.status(200).json(accounts))
      .catch(err => {console.log(err); res.status(500).json({ message: 'Failed to get accounts' })});
});

router.post("/:utility_company_id/accounts/:account_id/uams", (req, res) => {
  const {os, company_id} = req.decodedJwt
  const { utility_company_id, account_id } = req.params;
  uams(account_id, {include_bills: true, ...req.body, os, company_id})
      .then(accounts => res.status(200).json(accounts))
      .catch(err => {console.log(err); res.status(500).json({ message: 'Failed to get accounts' })});
});


module.exports = router;