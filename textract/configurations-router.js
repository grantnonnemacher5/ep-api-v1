const router = require("express").Router()
const TextractConfiguration = require("./configurations-model")

router.get("/", (req,res) => {
  TextractConfiguration.list(req.decodedJwt)
  .then(r => res.status(200).json({configurations: r}))
  .catch(err => res.status(500).json({err}))
})

router.post("/new", (req,res) => {
  TextractConfiguration.buildConfiguration(req.body, req.decodedJwt)
  .then(r => res.status(200).json({configuration: r}))
  .catch(err => res.status(500).json({err}))
})

router.get("/:id", (req,res) => {
  TextractConfiguration.findBy({id: req.params.id}, req.decodedJwt)
  .then(r => res.status(200).json({configuration: r}))
  .catch(err => res.status(500).json({err}))
})

router.post("/:id/save", (req,res) => {
  console.log(req.body)
  TextractConfiguration.save(req.body, req.decodedJwt)
  .then(r => res.status(200).json({message: "Saved Config"}))
  .catch(err => {
    console.log(err)
    res.status(500).json({message: "Could not save config"})
  })
})

router.post("/:id/queries/new", (req, res) => {
  TextractConfiguration.buildQuery(req.params.id)
  .then(r => res.status(200).json({query: r}))
  .catch(r => res.status(500).json({message: "Could not save config"}))

})
router.delete("/queries/:qid", (req, res) => {
  TextractConfiguration.deleteQuery(req.params.qid)
  .then(r => res.status(200).json({query: r}))
  .catch(r => res.status(500).json({message: "Could not save config"}))

})
router.delete("/split_rules/:srid", (req, res) => {
  TextractConfiguration.deleteSplitRule(req.params.srid)
  .then(r => res.status(200).json({query: r}))
  .catch(r => res.status(500).json({message: "Could not save config"}))

})

module.exports = router;