const db = require("../data/db-config")

async function applyRules(data, textract_configuration_id) {
  if (!textract_configuration_id) return data 
  const rules = await db("textract_configuration_split_rules").where({textract_configuration_id})
  console.log("Rules:", rules)
  if (!rules.length) return data 
  return extractChunks(data, rules)
}

function extractChunks(data3D, rules) {
  console.log("I'm applying split rules.", rules)
  const extractedChunks = [];

  // Helper: Convert a phrase into a regex that matches all words, case-insensitive
  const buildRegexFromWords = (phrase) => {
    const words = phrase.split(/\s+/).map(word => word.trim()).filter(Boolean);
    return new RegExp(`(?=.*${words.join(')(?=.*')})`, 'i');
  };

  for (const rule of rules) {
    const { rule_type, start_condition, end_condition, line_count } = rule;

    const startRegex = buildRegexFromWords(start_condition);
    const endRegex = end_condition ? buildRegexFromWords(end_condition) : null;

    // Flatten 3D array into [pageIndex, lineIndex, lineData]
    const flattenedData = data3D.flatMap((page, pageIndex) =>
      page.map((line, lineIndex) => ({ pageIndex, lineIndex, lineData: line }))
    );

    let capturing = false;
    const currentChunk = [];

    for (let i = 0; i < flattenedData.length; i++) {
      const { pageIndex, lineIndex, lineData } = flattenedData[i];
      const lineString = lineData.join(' ');

      if (rule_type === "start_end") {
        console.log("I'm runnign a start_end rule")
        // Start capturing when start_condition matches
        if (!capturing && startRegex.test(lineString)) {
          capturing = true;
          currentChunk.push({ pageIndex, lineIndex, lineData });
          continue;
        }

        // Stop capturing when end_condition matches
        if (capturing) {
          currentChunk.push({ pageIndex, lineIndex, lineData });

          if (endRegex && endRegex.test(lineString)) {
            capturing = false;
            extractedChunks.push([...currentChunk]);
            currentChunk.length = 0;
          }
        }
      } else if (rule_type === "n_lines_after") {
        console.log("I'm runnign a n_lines_after rule")
        // Grab current line and next `line_count` lines
        if (startRegex.test(lineString)) {
          const chunk = [];
          for (let j = 0; j <= line_count && i + j < flattenedData.length; j++) {
            const nextLine = flattenedData[i + j];
            chunk.push({
              pageIndex: nextLine.pageIndex,
              lineIndex: nextLine.lineIndex,
              lineData: nextLine.lineData,
            });
          }
          extractedChunks.push(chunk);
        }
      } else if (rule_type === "cut_after") {
              console.log("I'm runnign a cut_after rule")
              // Include all lines up to and including the first match of start_condition
        if (startRegex.test(lineString)) {
          console.log("I see the cutoff condition!")
          currentChunk.push({ pageIndex, lineIndex, lineData });
          extractedChunks.push([...currentChunk]); // Save the chunk
          break; // Truncate everything after this point
        } else {
          currentChunk.push({ pageIndex, lineIndex, lineData });
        }
      }
    }

    // Handle unfinished chunks for start_end
    if (rule_type === "start_end" && currentChunk.length > 0) {
      extractedChunks.push([...currentChunk]);
    }
  }

  console.log(extractedChunks.map(arr => arr.map(obj => obj.lineData)))

  return extractedChunks.length ? extractedChunks.map(arr => arr.map(obj => obj.lineData)) : data3D;
}

module.exports = {
  applyRules
}