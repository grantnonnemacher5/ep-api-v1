const router = require("express").Router()
const Property = require("./property-model.js")
router.get("/", (req, res) => {
    Property.all()
        .then(properties => res.status(200).json({properties}))
        .catch(err => res.status(500).json({err}))
})

module.exports = router