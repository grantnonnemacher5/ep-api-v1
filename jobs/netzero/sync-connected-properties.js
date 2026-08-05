require("dotenv").config();

const db = require("../../data/db-config")
const mo = require("moment")
const {
    syncProperties
} = require("../../netzero/netzero-model")

async function main() {
    try {
        const props = await db("netzero_properties as nzp")
                            .join("properties as p", "p.id", "nzp.property_id")
                            .whereNotNull("nzp.property_id")
                            .whereNotNull("nzp.last_synced_at")
                            .andWhere(function() {
                                this.where("p.status", "=", "Active")
                                .orWhere("p.status", "=", "Static")
                                .orWhere("p.status", "=", "Inactive")
                            })
        console.log(props)
        syncProperties(props.map(p => p.netzero_id), _ => process.exit())
    } catch(e) {
        console.log(e)
        process.exit()
    }
}

main()