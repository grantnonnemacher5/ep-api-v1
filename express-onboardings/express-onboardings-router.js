const router = require("express").Router();
const ExpressOnboardings = require("./express-onboardings-model")

// router.get("/", (req, res) => {
//   ExpressOnboardings.list(req.decodedJwt.user_id)
//     .then(r => res.status(200).json(r))
//     .catch(err => res.status(500).json({err}))
// })

router.post("/", (req, res) => {
  const { online_access_username, online_access_password, online_access_url } = req.body;
  const onlineAccessDetails = {
    online_access_username,
    online_access_password,
    online_access_url,
    user_id: req.decodedJwt.user_id
  };

  ExpressOnboardings.create({ onlineAccessDetails })
    .then(r => res.status(200).json({
      message: "Credential transfer was successful.",
      success: true
    }))
    .catch(err => res.status(500).json({err}))
})

module.exports = router;