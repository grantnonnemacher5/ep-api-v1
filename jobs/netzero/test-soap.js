require ("dotenv").config()

const jsforce = require("jsforce")

const StnryAssetEnrgyUseParams =  "OwnerId, CreatedbyId, StartDate, EndDate, FuelConsumption, Id"
// const StnryAssetEnvrSrcParams =  "Id, Name"

const conn = new jsforce.Connection({
    loginUrl: "https://marvin--netzero.my.salesforce.com",
    version: '54.0'
})

conn.login(process.env.NETZERO_USERNAME, process.env.NETZERO_PASSWORD, (err, res) => {
    if (err) {
    return console.error("Failed to log in to Salesforce: ", err);
    }
    console.log("Successfully logged in!");
    // Run a SOQL query
    conn.query(`SELECT Id, Name, StnryAssetEnvrSrcId from StnryAssetEnrgyUse LIMIT 1000`, async (err, result) => {
    // conn.query(`SELECT ${StnryAssetEnvrSrcParams} FROM StnryAssetEnvrSrc`, (err, result) => {
        if (err) {
            return console.error("Failed to run SOQL query: ", err);
        }
        // Display query results
        const { records } = result;
        console.log([ ...new Set(records.map(r => r.StnryAssetEnvrSrcId))])
        for (let i = 0; i < records.length; i++) {
            console.log(i)
            let record = records[i]
            console.log(record)
        }    
    });
});
// "Columbus Infinity Retail" - PID 6829
// 0ph8F0000000007QAA
// netzero props with existing usages
//[ '0ph8F000000000RQAQ','0ph8F0000000006QAA','0ph8F000000000SQAQ','0ph8F000000000WQAQ','0ph8F000000000VQAQ','0ph8F000000000AQAQ','0ph8F000000000FQAQ','0ph8F000000000DQAQ','0ph8F0000000009QAA']