const router = require("express").Router()
const UamNote = require("./utility-account-meter-notes-model")
router.get("/:uam_id", (req,res) => {
    UamNote.getByUamId(req.params.uam_id)
        .then(r => res.status(200).json({notes: r, success: true}))
        .catch(err => res.status(500).json({error: err, success: false}))
})
router.delete("/:uam_note_id", (req,res) => {
    UamNote.remove(req.params.uam_note_id)
        .then(r => res.status(200).json({notes: r, success: true}))
        .catch(err => res.status(500).json({error: err, success: false}))
})

router.put("/", (req, res) => {
    const newNote = req.body;
    UamNote.update(newNote)
    .then(r => res.status(200).json({newNote: r, success:true}))
    .catch(err => res.status(500).json({err, success: false}))
})

router.post("/", (req,res) => {
    UamNote.create(req.body, req.decodedJwt)
    .then(newNote => res.status(201).json({note: newNote, success:true}))
    .catch(err => res.status(500).json({success: false, error: err}))
})

module.exports = router;