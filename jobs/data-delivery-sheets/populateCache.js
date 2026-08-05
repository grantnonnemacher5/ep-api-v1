const {populateCache} = require("../../companies/companies-model")

async function main() {
  const cachedDeliveryIds = [2139, 2234, 183, 1995, 1942, 246, 375]

  await populateCache(cachedDeliveryIds);
}

main();
