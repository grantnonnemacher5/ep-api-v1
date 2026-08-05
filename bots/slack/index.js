// oauth url: https://slack.com/oauth/v2/authorize?client_id=U014M9HNTJN&scope=chat:write&user_scope=chat:write&redirect_uri=YOUR_REDIRECT_URI
const { CronJob } = require('cron');

const { App, ExpressReceiver  } = require('@slack/bolt');
require('dotenv').config();

const receiver = new ExpressReceiver({
  signingSecret: process.env.SLACK_SIGNING_SECRET
});

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  receiver
});

receiver.router.post('/slack/events', (req, res) => {
  const { type, challenge } = req.body;
  console.log("Hi in challenge")

  if (type === 'url_verification') {
    console.log('Received challenge:', challenge);
    res.status(200).send(challenge);
  } else {
    res.status(200).send('Event received');
  }
});

// Define the channel ID you want to monitor
// const TARGET_CHANNEL_ID = 'C07A894BNGZ'; // bot-testing
const TARGET_CHANNEL_ID = 'C077T4MJW3C'; // t1-data-entry

// Listen to messages in the specified channel
app.message(async ({ message, say }) => {
  console.log("Message detected:", message)
  if (message.subtype && message.subtype === 'bot_message') {
    return; // Skip bot messages
  }

  // Check if the message is in the target channel
  if (message.channel === TARGET_CHANNEL_ID) {
    const text = message.text;
    if (!message.text) return
    const numbers = text.match(/\b\d{5,6}\b/g);

    if (numbers) {
      let replyText = '';
      [...new Set(numbers)].forEach(number => {
        const url = `https://my.energyprint.com/invoyage/${number}`;
        replyText += `<${url}|Invoyage ${number}>\n`;
      });

      // Reply in-thread with the formatted links
      try {
        await app.client.chat.postMessage({
          channel: message.channel,
          thread_ts: message.ts,
          text: replyText,
          unfurl_links: false, // Prevent link previews
          parse: 'none'        // Prevent Slack from parsing and unfurling links
        });
        console.log("Reply posted successfully");
      } catch (error) {
        console.error("Error posting reply:", error.data);
      }
    }
  }
});
const dailyMessageJob = new CronJob('0 14 * * 1-5', async () => {
  try {
    await app.client.chat.postMessage({
      channel: TARGET_CHANNEL_ID,
      text: "Good morning @here! :sun_with_face: \n\n *T1 Data Entry Team:* Please react to this comment with your favorite emoji to let us know you're here, and describe any issues or questions you have had in the last day in this thread :thread:",
      link_names: true
    });
    console.log("Daily message sent successfully");
  } catch (error) {
    console.error("Error sending daily message:", error);
  }
}, null, true, 'UTC');



(async () => {
  const port = process.env.SLACK_PORT || 3000
  // await app.start(port)
  dailyMessageJob.start();
  await receiver.start(port);
  console.log(`Bolt app is running on port ${port}`);
})();

