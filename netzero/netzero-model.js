require ("dotenv").config()
const db = require("../data/db-config")

const userId = '0058F000000YxDrQAK'

const {getTimestamps} = require("../helpers/timeHelpers")
const moment = require('moment')
const jsforce = require("jsforce")

const StnryAssetEnrgyUseParams =  "Name, OwnerId, CreatedbyId, StartDate, EndDate, FuelConsumption, StnryAssetEnvrSrcId, Id"
const StnryAssetEnvrSrcParams =  "Id, Name"

const conn = new jsforce.Connection({
    loginUrl: "https://login.salesforce.com",
    version: '54.0'
})
const {convertUsageToStnryAssetEnrgyUse} = require("../helpers/netzero-helpers")

const sixMonthsAgo = moment().subtract(6, "months")

async function refreshPropertyList(cb) {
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
                        const existingRecords = await db("netzero_properties")
                        const { records } = result;
                        for (let i in records) {
                            record = records[i]
                            console.log(record)
                            const existingRecord = existingRecords.find(r => r.netzero_id == record.Id)
                            if (!existingRecord) {
                                const newRecord = {netzero_id: record.Id, name: record.Name, ...getTimestamps()}
                                const propertyNameMatch = await db("properties").where({name: record.Name}).first()
                                if (propertyNameMatch) {
                                    newRecord.property_id = propertyNameMatch.id
                                    console.log("le match")
                                }
                                await db("netzero_properties").insert({...newRecord, ...getTimestamps()})
                            } else {
                                if (record.Name != existingRecord.name) {
                                    await db("netzero_properties").where({id: existingRecord.id}).update({name: record.Name, updated_at: new Date()})
                                }
                            }
                        }
                        if (cb) {
                            cb()
                        }
                    } catch(e) {console.log(e)}  
                });
            }
        );
}

async function getPropertyUsages(nzp_id) {
    conn.login(process.env.NETZERO_USERNAME, process.env.NETZERO_PASSWORD, (err, res) => {
        if (err) {
            return console.error("Failed to log in to Salesforce: ", err);
        }
        conn.query(`SELECT ${StnryAssetEnrgyUseParams} FROM StnryAssetEnrgyUse where StnryAssetEnvrSrcId = '${nzp_id}'`, (err, result) => {
            if (err) {
                return console.error("Failed to run SOQL query: ", err);
            }
            // Display query results
            const { records } = result;
            const existingUsageIds = [ ...new Set(records.map(r => r.Id))]
            console.log(existingUsageIds)
            for (let i = 0; i < records.length; i++) {
                console.log(i)
                let record = records[i]
                console.log(record)
            }    
        });
    });   
}

async function destroyExistingUsages(nzp_id, cb, options={}) {
    if (process.env.NODE_ENV == 'production') {
        conn.login(process.env.NETZERO_USERNAME, process.env.NETZERO_PASSWORD, (err, res) => {
            if (err) {
                return console.error("Failed to log in to Salesforce: ", err);
            }
            // TODO: Add where clause to only update rolling monthly range
            conn.query(`SELECT ${StnryAssetEnrgyUseParams} FROM StnryAssetEnrgyUse where StnryAssetEnvrSrcId = '${nzp_id}' ${options.nuke ? "" : `AND StartDate > ${sixMonthsAgo.format("YYYY-MM-DD")}`}`, async (err, result) => {
                if (err) {
                    return console.error("Failed to run SOQL query: ", err);
                }
                let { records } = result;
                records = records.filter(r => r.CreatedById == "0056T000008histQAA") // remove ep records only
                const existingUsageIds = [ ...new Set(records.map(r => r.Id))]
                console.log("existing usages:", existingUsageIds.length)
                if (existingUsageIds.length) {
                    destroyUsages(existingUsageIds, cb)
                    await db("netzero_properties").where({netzero_id: nzp_id}).update({updated_at: new Date(), last_synced_at: options.nuke ? null : new Date()})
                } else if (cb) {
                    cb(nzp_id)
                }
            });
        });   
    } else {
        console.log(`Deleting usages for ${nzp_id}... (but not really)`)
        if (cb) cb()
    }
}

async function testAllNetzeroUsages() {
    try {
        const SAEUs = []
        const properties = await db("properties").where({company_id: 2286})
        for (let i in properties) {
            const property = properties[i]
            const meters = await db("utility_meters")
            .whereIn("energy_type_id", [1, 2, 3, 5, 6, 7, 13, 14, 15, 16, 17, 18, 19, 20, 22, 23, 25])
            .andWhere({property_id: property.id}).andWhere("utility_meters.status", "!=", "Delete")
            
            console.log(meters)
            const uams = await db("utility_account_meters")
            .whereIn("utility_meter_id", meters.map(m => m.id))
            .andWhere("utility_account_meters.status", "!=", "Delete")
            // .andWhere({status: "Active"})
            
            const usages = await db("utility_usages").whereIn("utility_account_meter_id", uams.map(uam => uam.id)).andWhere({archived: false, utility_usage_type_id: 1})
            for (let i in usages) {
                let u = usages[i]
                let SAEU = await convertUsageToStnryAssetEnrgyUse(u, "0ph8F000000000FQAQ")
                SAEUs.push(SAEU)
            }

        }
        SAEUs.forEach(saeu => console.log(saeu))
        console.log(SAEUs.length)
    }catch(e) {
        console.log(e)
    }
}


async function uploadStationaryUsages(nzp_id, cb) {
    try {
        conn.login(process.env.NETZERO_USERNAME, process.env.NETZERO_PASSWORD, async (err, res) => {
            if (err) {
                return console.error("Failed to log in to Salesforce: ", err);
            }
            const netzeroProperty = await db("netzero_properties").where({netzero_id: nzp_id}).first()
            if (!netzeroProperty) return
            const property = await db("properties").where({id: netzeroProperty.property_id}).first()
            console.log("Uploading usages for", property.name)
            const meters = await db("utility_meters")
            .whereIn("energy_type_id", [1, 2, 3, 5, 6, 7, 13, 14, 15, 16, 17, 18, 19, 20, 22, 23, 24, 25])
            .whereIn('status', ["Active", "Static", "Inactive"])
            .andWhere({property_id: property.id})
        
            const uams = await db("utility_account_meters")
            .whereIn("utility_meter_id", meters.map(m => m.id))
            .whereIn('status', ["Active", "Static", "Inactive"])

            
            const startDateCutoff = netzeroProperty.last_synced_at ? sixMonthsAgo.toDate() : new Date("2016-01-01")
            
            // TODO: Add date clause to update consistent with rolling window from SOQL WHERE clause when destroying
            const usages = await db("utility_usages").whereIn("utility_account_meter_id", uams.map(uam => uam.id)).andWhere({archived: false, utility_usage_type_id: 1}).andWhere("start_date", ">", startDateCutoff).orderBy("utility_account_meter_id", "asc").orderBy("start_date", "asc")
            // console.log(usages.map(u => u.id))
            console.log(usages)
            // console.log(usages.length)
            let SAEUs = []
            let aggregatedSAEUs = []
            for (let i in usages) {
                let u = usages[i]
                console.log(u.utility_account_meter_id)
                let SAEU = await convertUsageToStnryAssetEnrgyUse(u, nzp_id)
                console.log(SAEU)
                SAEUs.push(SAEU)
            }

            if (SAEUs.length) {
                console.log(property.name, "Number of usages to upload:",SAEUs.length)
                console.log(SAEUs.map(saeu => saeu.StartDate))
                // cb(nzp_id)
                createUsages(SAEUs, cb)
                await db("netzero_properties").where({netzero_id: nzp_id}).update({last_synced_at: new Date(), updated_at: new Date()})
            } else if (cb) {
                cb(nzp_id)
            }
        })
    } catch(e) {console.log(e)}
}

function createUsages(usages, cb) {
    const SAEUs = usages.slice(0,200)
    overflowUsages = usages.slice(200)
    conn.sobject("StnryAssetEnrgyUse").create(SAEUs,(err, rets) => {
        if (err) { return console.error(err); }
        for (var i=0; i < rets.length; i++) {
            if (rets[i].success) {
                console.log("Created record id : " + rets[i].id);
            }
            
            // mark data synced date
        }
        if (overflowUsages.length) {
            createUsages(overflowUsages, cb)
        } else if(cb) {
            cb()
        }
    })
}

function destroyUsages(usage_ids, cb) {
    const SAEUs = usage_ids.slice(0,200)
    overflowUsages = usage_ids.slice(200)
    conn.sobject("StnryAssetEnrgyUse").del(SAEUs,(err, rets) => {
        if (err) { return console.error(err); }
        console.log("Running callback")
        console.log(rets[0].errors)
        for (var i=0; i < rets.length; i++) {
            if (rets[i].success) {
                console.log("Deleted record id : " + rets[i].id);
            }
            
            // mark data synced date
        }
        if (overflowUsages.length) {
            destroyUsages(overflowUsages, cb)
        }else if (cb) {
            cb()
        }
    })
}

async function syncProperty(nzp_id, cb) {
    if (process.env.NODE_ENV == "production") {
        return destroyExistingUsages(nzp_id, _ => uploadStationaryUsages(nzp_id, cb))
    } else {
        console.log(`Syncing ${nzp_id}... (but not really)`)
        if (cb) cb()
    }
}

async function syncProperties(nzp_ids, cb) {
    if (nzp_ids.length) {
        console.log(nzp_ids[0])
        if (process.env.NODE_ENV == "production") {
            return destroyExistingUsages(nzp_ids[0], _ => uploadStationaryUsages(nzp_ids[0], _ => syncProperties(nzp_ids.slice(1))))
        } else {
            console.log(`Syncing ${nzp_ids[0]}... (but not really)`)
            syncProperties(nzp_ids.slice(1), cb)
        }
    } else {
        console.log("done syncing properties")
        if (cb) {
            cb()
        } else {
            process.exit()
        }

    }
}

async function syncAllProperties() {
    const nzps = await db("netzero_properties")
    const nzpIds = nzps.map(p => p.netzero_id)
    syncProperties(nzp_ids)
}


function createTestUsage() {
    //Northwood Trustile - Electricity - 03/08/2022 - 04/11/2022
    try {
        conn.login(process.env.NETZERO_USERNAME, process.env.NETZERO_PASSWORD, async (err, res) => {
            if (err) {
                return console.error("Failed to log in to Salesforce: ", err);
            }
            const u = {
                StartDate: '2022-03-04',
                EndDate: '2022-04-01',
                OwnerId: '0058F000000YxDrQAK', // my user - is this correct?
                FuelConsumption: 11.4,
                FuelConsumptionUnit: 'kWh',
                FuelType: 'Electricity',
                StnryAssetEnvrSrcId: '0ph8F000000000FQAQ',
                Name: 'Enfield Office 1 - Electricity - 03/04/2022 - 04/01/2022'
            }

            conn.sobject("StnryAssetEnrgyUse").create(u,(err, rets) => {
                if (err) { return console.error(err); }
                console.log("Running callback")
                console.log(rets)
                // console.log(rets[0].errors)
                
                if (overflowUsages.length) {
                    // createUsages(overflowUsages)
                }
            })
        })
    } catch (e) {console.log(e)}
}


function getUsage(nz_uid) {
    try {
        conn.login(process.env.NETZERO_USERNAME, process.env.NETZERO_PASSWORD, async (err, res) => {
            if (err) {
                return console.error("Failed to log in to Salesforce: ", err);
            }
            conn.sobject("StnryAssetEnrgyUse").retrieve(nz_uid,(err, usage) => {
                if (err) { return console.error(err); }
                console.log(usage)
            })
        })
    } catch(e) {console.log(e)}
}



module.exports = {
    syncProperty,
    syncProperties,
    getPropertyUsages,
    destroyExistingUsages,
    uploadStationaryUsages,
    getUsage,
    createTestUsage,
    destroyUsages,
    refreshPropertyList,
    testAllNetzeroUsages
}