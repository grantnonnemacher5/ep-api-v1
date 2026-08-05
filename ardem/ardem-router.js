const router = require("express").Router()
const {updateDenylist} = require("./ardem-model")
router.get("/updatedenylist", (req,res) => {
    console.log("hello from ardem-router.js")
    updateDenylist()
    .then(r => res.status(200).json({success: true}))
    .catch(err => {
        console.log(err)
        res.status(500).json({success: false})
    }) 
})

module.exports= router;