const parseRawOCRToHTMLPrompt = require("./parseRawOCRToHTMLPrompt")

module.exports = (options={}) => `
${parseRawOCRToHTMLPrompt(options)}

You have done this task once already. Below is your previous work. Use this as a starting point. There is a <p class='note'> that will indicate the completion of your previous task. Do anything the note asks of you. If the parsing is complete, verify the usage amount & completeness of charges, as well as service dates in the JSON are returned correctly per the instructions.
${JSON.stringify(options.previousHtml)}
`

// could include specific things to look for.
