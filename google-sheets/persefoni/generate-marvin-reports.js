require("dotenv").config();

const {buildMarvinGasCSV, buildMarvinElectricCSV} = require("./persefoni-model")

async function main() {
  buildMarvinGasCSV();
  buildMarvinElectricCSV();
}

main();