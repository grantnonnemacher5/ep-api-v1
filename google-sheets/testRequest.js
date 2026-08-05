require ("dotenv").config()

const db = require("../data/db-config")

const doRequest = require("./doRequest")
const Spreadsheet = require("./spreadsheet-model")

// doRequest(Spreadsheet.create)

let rows = [
    [1,2],
    [3,4,5]
    // Additional rows ...
  ]
// create spreadsheet / dump values
// create tab / dump values

// doRequest(api => Spreadsheet.create(api))
// doRequest(api => Spreadsheet.get(api, "1OYAmp2Hl03iRKsfVqN-HNlVqyxbFu1lAheDrMls42-E"))
console.log(rows)
doRequest(api => Spreadsheet.updateValues(api, "1OYAmp2Hl03iRKsfVqN-HNlVqyxbFu1lAheDrMls42-E", {range: "A1:C2", rows}))
// doRequest(api => Spreadsheet.addSheet(api, "1OYAmp2Hl03iRKsfVqN-HNlVqyxbFu1lAheDrMls42-E", {name: "NEW SHEET"}))
