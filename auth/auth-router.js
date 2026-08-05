
const router = require('express').Router();
const Users = require('./auth-model');
const authLimiter = require("../middleware/auth-limiter")
const restricted = require("../middleware/restricted-middleware")
const TokenRevocation = require("../token-revocations/token-revocations-model")
const {getNewSalt, hashPass, generateToken} = require("./auth-helpers")

router.post('/login', (req, res) => {
  const email = req.body.email;
  const password = req.body.password;
  Users.findByEmail(email)
  .then(user => {
    if (!user) {
      res.status(400).json({message: "Invalid email."})
      return
    }

    const cryptedGuess = hashPass(password.trim() + user.password_salt);

    if (cryptedGuess === user.crypted_password) {
      const token = generateToken(user)
      if (req.body.doRedirect) {
        let railsSessionUrl = `${process.env.RAILS_URL}/get_rails_session?jwt=${token}`
        if (req.body.redirectUrl) railsSessionUrl += `&redirectUrl=${req.body.redirectUrl}`
        console.log("Redirecting user", user, "to URL:", railsSessionUrl)
        res.redirect(railsSessionUrl)
      } else {
        res.status(200).json({message: `Welcome, ${user.email}`, token })
      }
    } else {
      res.status(401).json({message: "Invalid password."})
    }
  }).catch(err => {
    console.log(err)
    if (!email) {
      res.status(400).json({message: "Please provide an email as a key named 'email'."})
    } else {  
      res.status(400).json({message: "We couldn't find that email."})
    }
  })
});

router.post('/signup', async (req, res) => {
  const existingUser = await Users.findByEmail(req.body.email)
  // todo - check if attached users already exist and return an informative error (this is mitigated by try/catch rn)

  if (existingUser) {
    res.status(400).json({message: "That user already exists."})
    return
  }
  const newUser = req.body;
  newUser.password_salt = getNewSalt();


  newUser.crypted_password = hashPass(newUser.password.trim() + newUser.password_salt);
  Users.create(newUser)
  .then(data => {


    if (data.user) {
      const token = generateToken(data.user)
      res.status(200).json({message: `Welcome, ${data.user.email}`, token })
    } else {
      res.status(401).json({message: "Invalid password."})
    }
  }).catch(err => {
    console.log(err)
    res.status(400).json({message: "We couldn't find that email."})
  })
});

router.post("/revoke", restricted, (req,res) => {
  const {company_id} = req.decodedJwt;
  console.log(company_id)
  TokenRevocation.create(company_id)
    .then(r => res.status(201).json({message: "All access tokens revoked. Please log in again."}))
    .catch(err => res.status(500).json({err}))
})

router.get("/checkToken", restricted, (req,res) => {
  res.status(200).json({success: true})
})  



module.exports = router;
