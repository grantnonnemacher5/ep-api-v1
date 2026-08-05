const router = require("express").Router();
const Account = require("./utility-accounts-model");
const checkAccountAccess = require("../middleware/check-account-access");

router.get("/", checkAccountAccess, (req,res) => {
    Account.list(req.accountIds)
        .then(utility_accounts => res.status(200).json({utility_accounts}))
        .catch(err => res.status(500).json({err}))
})


router.get("/:aid/bills", checkAccountAccess, (req,res) => {
    Account.getBills(req.params.aid, {token: req.decodedJwt})
        .then(utility_account => res.status(200).json({utility_account}))
        .catch(err => res.status(500).json({err}))
})           

router.get("/:aid", checkAccountAccess, (req,res) => {
    Account.find(req.params.aid)
        .then(utility_account => res.status(200).json({utility_account}))
        .catch(err => res.status(500).json({err}))
})           

router.put("/:aid", checkAccountAccess, (req,res) => {
    Account.updateMetadata(req.params.aid, req.body)
        .then(utility_account => res.status(200).json({utility_account}))
        .catch(err => res.status(500).json({err}))
})           

module.exports = router;