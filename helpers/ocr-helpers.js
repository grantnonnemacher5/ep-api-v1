const isFuzzyMatch = (row, targetKeywords) => {
  const rowString = row.join(" ").toLowerCase();
  
  return targetKeywords.every(keyword => rowString.includes(keyword.toLowerCase()));
};

const truncateArrayAfterMatch = (data, targetLine) => {
  const targetKeywords = targetLine.split(/\s+/).filter(Boolean);

  const matchIndex = data.findIndex(row => isFuzzyMatch(row, targetKeywords));

  return matchIndex !== -1 ? data.slice(0, matchIndex) : data;
};

const truncateLines = {
  georgiaPowerIntervalData: "Date HOUR ACTUAL LOAD (KWH) Hourly Incremental KWH",
  consumersInterval: "CONTRACT AND TARIFF PROVISIONS",
  ripleyPower: "Electric Itemized Statement"
}

const truncate3DArray = (data, targetLine) => {
  const targetKeywords = targetLine.split(/\s+/).filter(Boolean);
  let matchFound = false;

  return data.reduce((result, table) => {
    if (matchFound) {
      // Stop processing if a match has already been found
      return result;
    }

    // Iterate over each row in the table to find the match
    const matchIndex = table.findIndex(row => isFuzzyMatch(row, targetKeywords));

    if (matchIndex !== -1) {
      // Truncate the rows and mark match as found
      matchFound = true;
      result.push(table.slice(0, matchIndex));
    } else {
      // Include the full table if no match is found
      result.push(table);
    }

    return result;
  }, []);
};

const truncateGeorgiaPowerRawText = arr => {
  return truncate3DArray(arr, "Real Time Pricing Detail")
}

const truncateTextractTables = (arr) => {
  return Object.values(truncateLines).reduce((acc, targetLine) => {
    return truncateTables(acc, targetLine);
  }, arr);
}

const truncateTables = (tables, targetLine) => {
  const targetKeywords = targetLine.split(/\s+/).filter(Boolean);
  let matchFound = false;

  return tables.reduce((result, table) => {
    if (matchFound) {
      // If a match was already found, stop processing further tables
      return result;
    }

    // Check for the matching row in the current table
    const matchIndex = table.rows.findIndex(row => isFuzzyMatch(row, targetKeywords));

    if (matchIndex !== -1) {
      // Truncate rows and set matchFound to true
      matchFound = true;
      result.push({
        ...table,
        rows: table.rows.slice(0, matchIndex)
      });
    } else {
      // Add the whole table if no match is found
      result.push(table);
    }

    return result;
  }, []);
};

module.exports = {
  truncateTextractTables,
  truncateGeorgiaPowerRawText
}