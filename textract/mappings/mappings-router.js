const router = require("express").Router()
const Mapping = require("./mappings-model")

router.get("/utilities", (req,res) => {
  Mapping.listUtilities(req.decodedJwt)
  .then(r => res.status(200).json({utilities: r}))
  .catch(err => res.status(500).json({err}))
})

router.get("/utility/:cid", (req,res) => {
  Mapping.listLineItemsForCompany(req.params.cid, req.decodedJwt, req.query.company_id)
  .then(r => res.status(200).json({line_items: r}))
  .catch(err => res.status(500).json({err}))
})

router.put("/:role/:mid", (req,res) => {
  const {mid, role} = req.params
  Mapping.updateMapping(mid, role, req.body, req.decodedJwt)
    .then(r => res.status(201).json({success: true}))
    .catch(err => res.status(500).json({err}))
})


module.exports = router;