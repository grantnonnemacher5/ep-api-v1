require ("dotenv").config()
const db = require("../../data/db-config")
const jsforce = require("jsforce")
const {getTimestamps} =  require("../../helpers/timeHelpers")
const StnryAssetEnrgyUseParams =  "CreatedbyId, StartDate, EndDate, FuelConsumption, Id"
const StnryAssetEnvrSrcParams =  "Id, Name"

const conn = new jsforce.Connection({
    loginUrl: "https://login.salesforce.com",
    version: '54.0'
})



conn.login(
process.env.NETZERO_USERNAME,   
process.env.NETZERO_PASSWORD,   
    (err, res) => {
        if (err) {
        return console.error("Failed to log in to Salesforce: ", err);
        }
        console.log("Successfully logged in!");
        // Run a SOQL query
        // conn.query(`SELECT ${StnryAssetEnrgyUseParams} FROM StnryAssetEnrgyUse LIMIT 5`, (err, result) => {
        conn.query(`SELECT ${StnryAssetEnvrSrcParams} FROM StnryAssetEnvrSrc`, async (err, result) => {
            try {

                if (err) {
                    return console.error("Failed to run SOQL query: ", err);
                }
                // Display query results
                const { records } = result;
                for (let i in records) {
                    record = records[i]
                    console.log(record)
                    const existingRecord = await db("netzero_properties").where({netzero_id: record.Id}).first()
                    if (!existingRecord) {
                        const newRecord = {netzero_id: record.Id, name: record.Name, ...getTimestamps()}
                        const propertyNameMatch = await db("properties").where({name: record.Name}).first()
                        if (propertyNameMatch) {
                            newRecord.property_id = propertyNameMatch.id
                            console.log("le match")
                        }
                        await db("netzero_properties").insert({...newRecord, ...getTimestamps()})
                    } else {
                        // maybe update here
                    }
                }
                process.exit()
            } catch(e) {console.log(e); process.exit()}  
        });
    }
);
// Enfield Office
// 0ph8F000000000FQAQ 
