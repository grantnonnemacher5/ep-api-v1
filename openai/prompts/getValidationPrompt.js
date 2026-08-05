function getValidationPrompt(params) {
  // Ensure the bill data and history are in string form
  var newBill = typeof params.NEW_BILL_JSON === 'string'
    ? params.NEW_BILL_JSON
    : JSON.stringify(params.NEW_BILL_JSON, null, 2);
  var history = typeof params.BILL_HISTORY_JSON === 'string'
    ? params.BILL_HISTORY_JSON
    : JSON.stringify(params.BILL_HISTORY_JSON, null, 2);
  var rawExtract = typeof params.RAW_BILL_EXTRACT === 'string'
    ? params.RAW_BILL_EXTRACT
    : JSON.stringify(params.RAW_BILL_EXTRACT, null, 2);

    var previousNotes = typeof params.RAW_BILL_EXTRACT === 'string'
    ? params.previousValidationPromptNotes
    : JSON.stringify(params.previousValidationPromptNotes, null, 2);

  // Build the prompt
  var prompt = ''
    + 'You are a detail-oriented energy data specialist.\n'
    + 'You are validating utility bill data entry. This is the new bill being validated:\n'
    + newBill + '\n\n'
    + 'Here are the previous bills in JSON:\n'
    + history + '\n\n'
    + 'Validate the amounts, service dates, and invoice date of the new bill. '
    + 'Consider the history and see if it aligns with trends. '
    + 'Do not worry about a start_date that is ahead by one day, or if the billing days are off by one - this is intentional for our exclusively-tracked date ranges, and not an error. '
    + 'Another common case that is not an issue is a `rebill` - in this case, we update an existing bill from a new bill file. You do not currently have access to the new file, so simply ensure that the bill amounts and invoice dates make sense. A rebill should reduce confidence by 20% by default.  Mention in your next_steps when you think youre looking att a rebill.' 
    + 'Ignore any case where a kW demand is labelled kva in the bill data. This is no problem.'
    + 'Do not worry about small variances in cost, or rounding errors. Most important is the usage amounts and the service period are correct. Also highly important is that the information entered is attributed to the correct account, acct # {{ACCT_NUM}}. if the bill is associated with a different account. Demand amount variance will be high, only flag it if it seems incorrect relative to the bill data.'
    + `${previousNotes ? `Ignore these problems you have reported previously for this account - they were not actually problems: ${previousNotes}` : `` }`
    + `{{PROCESSING_NOTES}}\n`
    + 'Identify any points of ambiguity or doubt, then check them against the extracted bill data provided here:\n'
    + rawExtract + '\n\n'
    + 'Return data in the following structure:\n'
    + '{\n'
    + "  response: <String>, // A markdown-formatted response (max 1000 words) explaining your general take on the new bill. Outline doubts, ambiguities, and the bill's consistency with historical data. \n"
    + '  summary: <String>, // A short-form response of the problems found. Keep this short while still being descriptive, 50-100 words maximum. If your confidence is high, leave this blank.\n'
    + '  next_steps: <String>, // A brief summary of actions required from human validators, including items to specifically check and any suggested corrections. If your confidence is high, leave this blank.\n'
    + '  confidence: <Integer>, // A numeric confidence, 1-100, reflecting your confidence in the bill data given the provided history and extracted data.\n'
    + '  status: <String> // One of the following ["VALID", "WARN", "NEEDS VALIDATION"].\n'
    + '}';

  return prompt;
}

module.exports = getValidationPrompt;