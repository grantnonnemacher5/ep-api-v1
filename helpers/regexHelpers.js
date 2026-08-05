const invalidClassnameCharsRegex =  /[,'\.]/ig

const removeInvalidChars = (str, regex) => str.replace(regex, "")

const emailWithCommaSepRegex = /^[\W]*([\w+\-.%]+@[\w\-.]+\.[A-Za-z]{2,4}[\W]*[,;&]{1}[\W]*)*([\w+\-.%]+@[\w\-.]+\.[A-Za-z]{2,6})[\W]*$/

const emailRegex = /(?:[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*|"(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21\x23-\x5b\x5d-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])*")@(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?|\[(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?|[a-z0-9-]*[a-z0-9]:(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21-\x5a\x53-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])+)\])/
const descriptionRegex = /[@\.\-\$\,\<\"\(\)]|\d+|\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,4}\b|\b\d{1,2}\/\d{2,4}\b|\b\d{4}\/\d{1,2}\/\d{1,2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/ig
const cleanDescriptionString = str => str.replace(descriptionRegex, "")
                                        .replace(/\s+/g, " ")
                                        .trim()      
function ensureNumeric(str) {
    str = str.replace(/[^-\d\.]/g, "")
    str = str.replace(/\.$/, "");
    const match = str.match(/^-?\d*(\.\d+)?$/);
    return match ? match[0] : null;
}

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

module.exports = {
    emailRegex,
    invalidClassnameCharsRegex,
    removeInvalidChars,
    emailWithCommaSepRegex,
    cleanDescriptionString,
    ensureNumeric,
    uuidRegex
}