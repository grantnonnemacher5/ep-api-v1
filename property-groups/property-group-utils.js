const db = require("../data/db-config");
module.exports = {
    associateGroups,
}

async function associateGroups(id1, id2) {
    await db("property_group_associated_groups").insert({
        property_group_id: id1,
        associated_property_group_id: id2
    })
}