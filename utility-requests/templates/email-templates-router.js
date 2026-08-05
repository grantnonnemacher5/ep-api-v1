const router = require("express").Router();
const Templates = require("./email-templates-model.js")
router.get("/", (req, res) => {
    Templates.getAll()
        .then(templates => res.status(200).json({success: true, templates}))
        .catch(error => res.status(500).json({success: false, error}))
})
router.post("/new", (req, res) => {
    Templates.create(req.body)
        .then(template => res.status(200).json({success: true, template}))
        .catch(error => res.status(500).json({success: false, error}))
})
router.put("/:id", (req, res) => {
    console.log(req.body)
    Templates.update(req.params.id, req.body)
        .then(templates => res.status(200).json({success: true, templates}))
        .catch(error => res.status(500).json({success: false, error}))
})
router.delete("/:id", (req, res) => {
    Templates.archive(req.params.id)
        .then(template => res.status(200).json({success: true, template}))
        .catch(error => res.status(500).json({success: false, error}))
})

module.exports = router;