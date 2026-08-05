const router = require("express").Router();
const s3Download = require("../file_upload/s3-download");


router.get("/roadmap", async (req,res) => {
    try {
        const redirectUrl = await s3Download('product_development/product_roadmap.html')
        res.redirect(redirectUrl)
    } catch (e) {
        res.status(500).json({success: false, error: e})
    }
})

module.exports = router;