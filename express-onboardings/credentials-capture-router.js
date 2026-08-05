const router = require("express").Router();
const db = require("../data/db-config");
const ExpressOnboardings = require("./express-onboardings-model")

// router.get("/", (req, res) => {
//   ExpressOnboardings.list(req.decodedJwt.user_id)
//     .then(r => res.status(200).json(r))
//     .catch(err => res.status(500).json({err}))
// })

router.post("/", async (req, res) => {
  try {
    console.log("----------- Hi in the credentials Transfer Endpoint!")
    console.log(req.body)
    const { online_access_username, online_access_password, online_access_url, personalizedCode, twoFaInstructions, otherDetails } = req.body;
    
    if (!personalizedCode) {
      res.status(400).json({error: "You must include your personalized uuid code in the url."})
      return
    }
    const company = await db("companies").where({uuid: personalizedCode}).first()

    const onlineAccessDetails = {
      online_access_username,
      online_access_password,
      online_access_url,
      two_fa_instructions: twoFaInstructions,
      other_details: otherDetails,
      company_id: company && company.id
    };
    
    await ExpressOnboardings.create(onlineAccessDetails)
    res.status(200).json({
      message: "Credential transfer was successful.",
      success: true
    })
  } catch (e) {
    console.log(e)
    res.status(500).json({err})
  }
})

module.exports = router;