const db = require("../../data/db-config")

module.exports = {
  applyDieselSplit,
  applySubmeterSubtractions
}

function roundNumber(num, scale) {
  if(!("" + num).includes("e")) {
    return +(Math.round(num + "e+" + scale)  + "e-" + scale);
  } else {
    var arr = ("" + num).split("e");
    var sig = ""
    if(+arr[1] + scale > 0) {
      sig = "+";
    }
    return +(Math.round(+arr[0] + "e" + sig + (+arr[1] + scale)) + "e-" + scale);
  }
}

async function applySubmeterSubtractions(report) {
  try {
    const amountsToAdjust = ["sum_distribution_kbtus",
    "sum_demand_consumption",
    "sum_usage_cost",
    "sum_tax_cost",
    "sum_total_cost"]

    const newReport = []
    let newSubtractionRows = []
    let currentPid;
    let submeterReadings = [];

    for (let i in report[0]) {
      row = report[0][i]

      if (row.property_id != currentPid || (newSubtractionRows[0] && newSubtractionRows[0]["Energy Type"] != row["Energy Type"])) {
        currentPid = row.property_id
        if (submeterReadings.length && !submeterReadings[0].exclude_from_delivery) {
          newReport.push(...newSubtractionRows)
        }
        
        submeterReadings = await db("atlantis_submeter_reads").where({property_id: currentPid})
        newSubtractionRows = []
        
      }
      const submeterRow = submeterReadings.find(
                            smr => (smr.effective_month.toString() == row.effective_month.toString() && smr.energy_type == row["Energy Type"])
                          )
      if (submeterRow) {
        let newRow = {...row, Property: `${row.Property} (Retail)`, sum_tax_cost: 0}

        amountsToAdjust.forEach(a => {
          let round;
          if (/distribution/i.test(a)) {
            round = 4
            row[a] = roundNumber(row[a] - submeterRow.usage_kbtus, round)
            newRow[a] = submeterRow.usage_kbtus
          } else if (/total_cost/i.test(a)) {
            round = 3
            row[a] = roundNumber(row[a] - submeterRow.cost, round)
            newRow[a] = submeterRow.cost
          } else if (/usage_cost/i.test(a)) {
            round = 2
            row[a] = roundNumber(row[a] - submeterRow.cost, round)
            newRow[a] = submeterRow.cost
          } else if (/tax/i.test(a)) {
            // possibly could calculate tax rate but I doubt it's important

          }
          
          
        })
        newSubtractionRows.push(newRow)
      }
      
      newReport.push(row)
    }
    report[0] = newReport
  } catch(e) { console.log(e)}
}

function applyDieselSplit(report) {
  const highSpeedSplit = 0.03;
  const stationarySplit = 0.97;

  const amountsToAdjust = ["sum_distribution_kbtus",
  "sum_demand_consumption",
  "sum_usage_cost",
  "sum_tax_cost",
  "sum_total_cost"]

  const newReport = []
  let newMeterSplitRows = []
  let currentPid;
  for (let i in report[0]) {
    row = report[0][i]
    if (row.property_id != currentPid || row["Energy Type"] != "Diesel (Stationary)") {
      currentPid = row.property_id
      if (newMeterSplitRows.length) {
        // console.log(newMeterSplitRows)
      }
      newReport.push(...newMeterSplitRows)
      newMeterSplitRows = []
    }
    if (row["Energy Type"] == "Diesel (Stationary)") {
      const newRow = {...row}
      newRow["Energy Type"] = "Diesel (Highspeed)"
      amountsToAdjust.forEach(a => {
        let round;
        if (/consumption|distribution/i.test(a)) {
          round = 4
        } else if (/total_cost/i.test(a)) {
          round = 3
        } else {
          round = 2
        }
        newRow[a] = roundNumber(row[a] * highSpeedSplit, round)
        row[a] = roundNumber(row[a] * stationarySplit, round)
      })
      newMeterSplitRows.push(newRow)
    }

    newReport.push(row)
  }
  report[0] = newReport 
}