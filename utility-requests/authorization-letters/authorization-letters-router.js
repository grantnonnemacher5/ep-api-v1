const router = require("express").Router();
const AuthorizationLetter = require("./authorization-letters-model")

router.post("/", (req,res) => {
    if (!req.body.utility_company_id) {
        res.status(200).json({success: true, letters: []})
    } else {
        AuthorizationLetter.getAuthLetters(req.body)
        .then(letters => res.status(200).json({success: true, letters}))
        .catch(err => {console.log(err) ; res.status(500).json({success: false, error: err}) })
    }

})

module.exports = router;