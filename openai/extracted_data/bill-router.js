const router = require("express").Router()
const GPTBill = require("./bill-model")

router.get("/:id", (req,res) => {
  GPTBill.find(req.params.id)
  .then(r => {
    res.status("200").json({success: true})
  })
  .catch(err => 
    res.status(500).json({err, success: false})
  )
})

router.put("/:id", (req,res) => {
  console.log(req.body)
  GPTBill.update(req.body)
  .then(savedBill => {
    res.status("203").json({success: true, savedBill})
  })
  .catch(err => 
    res.status(500).json({err, success: false})
  )
})

module.exports = router;