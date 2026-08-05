const router = require("express").Router()
const ScrapedBills = require("./scraped-bill-queue-model")

router.post("/", (req,res) => {
  const {sources} = req.body;
  console.log(sources)
  const queueFunction = req.body.filter == "history" 
    ? ScrapedBills.getHistoryQueue 
    : req.body.filter == "request"
      ? ScrapedBills.getEmailedAndRequestQueue
      : ScrapedBills.getQueue

  queueFunction(req.body)
    .then(r => res.status(200).json({results: r}))
    .catch(e => res.status(500).json({error: e}))
})
router.put("/:id/mark_as_checked", (req,res) => {
  const utility_account_id = req.params.id
  const {user_id} = req.decodedJwt
  ScrapedBills.markAccountChecked({utility_account_id, user_id})
    .then(r => res.status(200).json({results: r}))
    .catch(e =>{ console.log(e); res.status(500).json({error: e})})
})
router.put("/:id/set_follow_up", (req,res) => {
  const utility_account_id = req.params.id
  const {user_id} = req.decodedJwt
  const {follow_up_date} = req.body;
  ScrapedBills.setOnlineFollowUpDate({utility_account_id, user_id, follow_up_date})
    .then(r => res.status(200).json({results: r}))
    .catch(e => res.status(500).json({error: e}))
})

router.post("/mark_history_complete", (req,res) => {
  console.log(req.body)
  ScrapedBills.updateHistoryComplete(req.body)
    .then(r => res.status(200).json({results: r, success: true}))
    .catch(e => {console.log(e); res.status(500).json({error: e})})
})

router.get('/leaderboard', async (req, res, next) => {
  try {
    const { month, year, userId } = req.query;

    const leaderboardData = await ScrapedBills.getLeaderboard({ month, year, userId });

    return res.json({ success: true, leaderboardData });
  } catch (err) {
    return next(err);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const users = await ScrapedBills.getUsers();

    return res.json({ success: true, users });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;