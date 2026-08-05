const db = require("../data/db-config");
const Properties = require("../properties/properties-model")
module.exports = {
    associateGroups,
    getProperties
}

async function associateGroups(id1, id2) {
    await db("property_group_associated_groups").insert({
        property_group_id: id1,
        associated_property_group_id: id2
    })
}

async function getProperties(property_group_id) {
    const propertyIds = await db("properties_property_groups").where({property_group_id}).pluck("property_id")
    console.log("propertyIds", propertyIds)
    return Properties.findFromIds(propertyIds)
}