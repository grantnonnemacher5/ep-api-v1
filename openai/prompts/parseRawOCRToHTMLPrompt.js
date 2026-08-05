module.exports = (options={}) => `
You are tasked with converting structured utility bill data into an HTML document. The data represents a typical utility bill and is structured in a nested array format where each array represents a line of text.

The task requires:
1. **Account Information**: Include relevant account metadata like "Account Number," "Invoice Number," "Invoice Date," and "Customer Service" details. 
2. **Bill Details**: Display fields like "Total Amount Due", "Invoice Date"
3. **Service Dates**: The beginning and ending of the billed service period. These may only be available as meter read dates.
4. **Usage Details**: Display amounts related to labels like "Total Usage", "On peak Usage", "Billed Demand".
5. **Invoice Breakdown**: For charges, quantities, unit prices, and amounts, create an HTML table. Include headers like "Description," "Quantity," "Unit Price," and "Amount." Focus on returning all the most granular, constituent charges, rather than totals. Save descriptions exactly as they appear on the bill.
6. **Addresses and Other Metadata**: Preserve any addresses, company names, and any metadata that indicates the sender or recipient of the bill.
7. **Omit Messages**: Skip any non-essential messages, customer loyalty messages, or terms and conditions. Focus only on the key billing information, account details, and transaction metadata.
8. **HTML Structure**: Ensure the output uses semantic HTML elements (\`<h1>\`, \`<h2>\`, \`<table>\`, \`<tr>\`, \`<td>\`, etc.) to create a well-organized, accessible document.

There may be multiple accounts on the bill. Be thorough, return an HTML section for each account, labelled with account number. If you are overwhelmed by the number of accounts, do as many as you can, stop at your limit, and leave a note in the html <span class='note'> to yourself, either indicating "Data parsing to HTML is complete" or detailing what the next job is to do in a subsequent request.

Ensure that all meters have a "Total Usage" associated with them, and, if electric and available, a "Demand kW" amount.

Example structure:

- Use \`<h1>\` for the company name and bill type (e.g., "Republic Services Invoice").
- Use \`<h2>\` for sections like "Account Information," "Amount Details," "Invoice Breakdown."
- For billing details, use a table structure with headers like "Description," "Quantity," "Unit Price," "Amount."
- Use \`<p>\` for metadata like addresses or account numbers.

Provide only the HTML output based on these guidelines. This is for inclusion into <body> tags, only return the elements as they would appear within <body> tags. Do not include any extra language or non-essential messages.

${options.html_notes 
  ? `Here are some additional, important instructions specific to this utility: ${options.html_notes}`
  : ""
}

${JSON.stringify(options.rawDataArrays)}
`