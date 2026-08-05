const router = require("express").Router();
const Validations = require("./invoiage-validations-model")

router.post("/", (req,res) => {
  Validations.list(req.body, req.decodedJwt)
    .then(validations => res.status(200).json({validations}))
    .catch(err => {
      console.log(err)
      res.status(500).json({err})
    })
})

router.put("/:id", (req,res) => {
  Validations.update(req.params.id, req.body)
    .then(validations => res.status(200).json({validations}))
    .catch(err => {
      console.log(err)
      res.status(500).json({err})
    })
})

module.exports = router;