const express = require('express');
const router = express.Router();

const {getSourceBillURLByFilter} = require("./file-model")

router.get('/', async (req, res) => {
  const { uuid } = req.query;

  try {
    const signedUrl = await getSourceBillURLByFilter({uuid});
    if (signedUrl) {
      return res.redirect(signedUrl);
    }

    return res.status(404).send('<h1>We couldn\'t find that bill.</h1>');
  } catch (error) {
    console.error('Error fetching bill:', error);
    return res.status(500).send('<h1>Internal Server Error</h1>');
  }
});

module.exports = router;