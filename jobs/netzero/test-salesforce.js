require("dotenv").config();

const db = require("../../data/db-config")
const {convertUsageToStnryAssetEnrgyUse} = require("../../helpers/netzero-helpers")

const {
    syncProperty,
    getPropertyUsages,
    destroyExistingUsages,
    uploadStationaryUsages,
    getUsage,
    createTestUsage,
    testAllNetzeroUsages,
    syncProperties
} = require("../../netzero/netzero-model")

const nzp_ids = ["0ph6T000000000LQAQ", "0ph6T000000000WQAQ", "0ph6T000000000fQAA"]

// syncProperty("0ph8F000000000FQAQ")
// syncProperties(nzp_ids)
// getPropertyUsages("0ph8F000000000FQAQ")
// getUsage("7LK8F0000000001WAA")
// createTestUsage()
testAllNetzeroUsages()
// uploadStationaryUsages("0ph8F000000000FQAQ")
// destroyExistingUsages("0ph8F000000000FQAQ")



// 0ph8F000000000FQAQ - Enfield Office 1
// 0ph8F000000000ZQAQ - Warroad Corporate Office
// 0ph8F000000000QQAQ - Grafton Manufacturing Plant
