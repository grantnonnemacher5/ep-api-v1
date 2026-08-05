const router = require("express").Router();
const Authorizations = require("./authorizations-model")

router.get("/", (req, res) => {
  Authorizations.list(req.decodedJwt.company_id, {admin: req.decodedJwt.admin})
    .then(r => {
      console.log("Sending response...", r)
      res.status(200).json(r)
    })
    .catch(err => res.status(500).json({err}))
})

router.get("/formlink", (req,res) => {
  Authorizations.getFormLink(req.decodedJwt.company_id)
  .then(link => res.status(200).json({authorizationFormLink: link}))
  .catch(err => res.status(500).json({err}))
})

router.post("/:id/accounts", (req, res) => {
  console.log(req.body)
  const {newAccount} = req.body;
  Authorizations.addAccount(req.params.id, newAccount)
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json({err}))
})

router.put("/:id", (req, res) => {
  console.log(req.body)
  Authorizations.updateAuthorization(req.params.id, req.body)
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json({err}))
})

router.put("/:id/update_account_status", (req, res) => {
  Authorizations.updateAccount(req.body)
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json({err}))
})

router.get("/:id", (req, res) => {
  Authorizations.find(req.params.id, req.decodedJwt)
    .then(r => res.status(200).json(r))
    .catch(err => res.status(500).json({err}))
})

router.post("/", (req, res) => {
  const { online_access_username, online_access_password, online_access_url } = req.body;
  const onlineAccessDetails = {
    online_access_username,
    online_access_password,
    online_access_url,
    user_id: req.decodedJwt.user_id
  };

  Authorizations.create({ onlineAccessDetails })
    .then(r => res.status(200).json({
      message: "Credential transfer was successful.",
      success: true
    }))
    .catch(err => res.status(500).json({err}))
})

module.exports = router;