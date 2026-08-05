
const router = require("express").Router()
const ErrorLog = require("./scraper-error-logs-model")

router.post("/", (req,res) => {
  ErrorLog.create(req.body)
    .then(r => res.status(201).json({success: true}))
    .catch(err => res.status(500).json({err}))
})

router.get("/", (req,res) => {
  ErrorLog.list()
    .then(scraperErrors => res.status(200).json({scraperErrors}))
    .catch(e => res.status(500).json({e}))
})

router.get("/:id", (req,res) => {
  const {id} = req.params;
  ErrorLog.findBy({"sel.id": id})
    .then(scraperError => res.status(200).json({scraperError}))
    .catch(e => res.status(500).json({e}))
})



module.exports = router