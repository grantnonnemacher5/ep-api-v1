const { ApiGatewayManagementApi } = require("aws-sdk")
const db = require("../data/db-config")
const {getTimestamps} = require("../helpers/timeHelpers")

module.exports = {
    getAll,
    create,
    findBy,
    getByUamId,
    remove,
    update
}

const Table = db("utility_account_meter_notes")

async function update(newNote) {
    const {updated_at} = getTimestamps()
    await db("utility_account_meter_notes")
        .where({id: newNote.id})
        .update({content: newNote.content, updated_at })
    return db("utility_account_meter_notes")
    .where({id: newNote.id})
    .first()
}

function remove(id) {
    return db("utility_account_meter_notes").where({id}).del()
}

function getAll() {
    return Table
}

function getByUamId(utility_account_meter_id) {
    return db("utility_account_meter_notes as uamn").where({utility_account_meter_id})
    .andWhere(function() {
      this.where('uamn.issue', false).orWhereNull('uamn.resolved_at');
    })
}

function findBy(filter) {
    console.log(filter)
    return Table.where(filter)
}

async function create(newNote, jwt) {
    Object.assign(newNote, getTimestamps())
    console.log(newNote)
    const [newId] = await Table.insert(newNote)
    return db("utility_account_meter_notes").where({id: newId}).first()
}