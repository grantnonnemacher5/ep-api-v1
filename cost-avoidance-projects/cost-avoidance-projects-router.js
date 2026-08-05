const router = require("express").Router()
const {findById, getChartData} = require("./cost-avoidance-projects-model")

router.get("/:id", (req, res) => {
  findById(req.params.id, req.query).then(r => {
    res.json(r)
  }).catch(err => res.status(500).json({err}))
})

router.get("/:id/chart", (req,res) => {
  getChartData(req.params.id).then(r => {
    res.json(r)
  }).catch(err => res.status(500).json({err}))
})

module.exports = router;