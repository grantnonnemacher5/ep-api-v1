
const router = require("express").Router()
const { initializeConversation, continueConversation } = require('./chat/conversation-helpers');

// Route to initialize conversation
router.post('/initialize', async (req, res) => {
  try {
    const { utilityType, property_id } = req.body;
    const messages = [];

    const {tokenUsage, perTokenPrice} = await initializeConversation(property_id, utilityType, messages);

    res.json({ messages, tokenUsage, perTokenPrice });
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ error: error.message });
  }
});

// Route to continue conversation
router.post('/continue', async (req, res) => {
  try {
    const { userMessage, messages, tokenUsage } = req.body;
    const continuation = await continueConversation(userMessage, messages);

    res.json({ messages, tokenUsage: tokenUsage + continuation.tokenUsage });
  } catch (error) {
    console.error("Error:", error);
    console.log(error.response.data.error)
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;