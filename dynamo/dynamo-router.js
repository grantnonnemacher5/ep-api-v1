const router = require("express").Router()
const getDynamoData = require("./demo-co2")

router.get('/co2', (req,res) => {
    getDynamoData().then(r => {
        console.log(r)
        res.status(200).json({dynamoData: r})
    })
    .catch(e => {
        console.log(e)
        res.status(500).json({e})
    })
})

module.exports = router