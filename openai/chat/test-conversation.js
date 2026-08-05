require("dotenv").config()

const { initializeConversation, continueConversation } = require('./conversation-helpers');



(async () => {
  try {

    console.log("Initializing...");
    const messages = []
    const initResponse = await initializeConversation(undefined, "ELECTRIC", messages);

    console.log("Initialization Response:", initResponse);

    // Continue the conversation
    const initReponseMessage = initResponse.choices[0].message;
    const userMessage = "What trends do you see in the most recent year of utility data?";
    
    console.log('continuing', messages)
    const continuationResponse = await continueConversation(userMessage, messages);
    console.log("Continuation Response:", continuationResponse);
  
    const nextMessage = "What changes can I make at my property, a factory, to reduce my consumption? Suggest the most impactful, respond with a checklist of things for me to investigate.";
    const continuationResponseRedux = await continueConversation(nextMessage, messages);
    console.log("Continuation Response 2:", continuationResponseRedux);

    console.log("full conversation", messages)
  } catch (error) {
    console.error("Error:", error);
    console.log(error.response.data.error)
  }
})();