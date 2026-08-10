require("dotenv").config();

const {buildMarvinGasCSV, buildMarvinElectricCSV} = require("./persefoni-model")

async function main() {
  await buildMarvinGasCSV();
  await buildMarvinElectricCSV();
}

main();