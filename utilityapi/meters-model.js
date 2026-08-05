const { getTimestamps } = require("../helpers/timeHelpers")
const db = require("../data/db-config")

function all() {
    return db("uapi_meters")
}

function create(meter) {
    const newMeter = buildMeterFromResponse(meter)
    return db("uapi_meters").insert(newMeter)
}

async function updateOrCreate(meter) {
    try {
        if (isRevoked(meter)) {
            meter.dismissed = true;
        }
        const newMeter = buildMeterFromResponse(meter)
        const existingMeter = await db("uapi_meters").where({uapi_meter_uid: meter.uid}).first();
        if (existingMeter) {
            delete newMeter.created_at
            delete newMeter.dismissed
            await db("uapi_meters").where({uapi_meter_uid: meter.uid}).update(newMeter)
        } else {
            if (newMeter.service_identifier && newMeter.service_identifier != "revoked") {
                const matchingServiceId = await db("uapi_meters").where({service_identifier: newMeter.service_identifier}).first()
                if (matchingServiceId) {
                    newMeter.dismissed = true;
                }
            }
            await db("uapi_meters").insert(newMeter)
        }
        return {success: true}
    } catch(e) {
        console.log(e)
    }
}

function isRevoked(meter) {
    return meter.base.service_identifier == 'revoked'
}

function buildMeterFromResponse(meter) {

    const { service_identifier, service_tariff, service_class, 
        service_address, billing_contact, billing_address, 
        billing_account } = meter.base

    const meter_numbers = meter.base.meter_numbers.join(",")

    return { 
        dismissed: !!meter.dismissed,
        uapi_meter_uid: meter.uid,
        uapi_auth_uid: meter.authorization_uid,
        utility: meter.utility,
        uapi_status: meter.status,
        uapi_status_message: meter.status_message,
        ongoing_monitoring: meter.ongoing_monitoring.frequency,
        prepay: meter.ongoing_monitoring.prepay,
        next_refresh: meter.ongoing_monitoring.next_refresh,
        next_prepay: meter.ongoing_monitoring.next_prepay,
        bill_count: meter.bill_count,
        service_identifier,
        service_tariff,
        service_class,
        service_address,
        meter_numbers,
        billing_contact,
        billing_address,
        billing_account,
        ...getTimestamps()
    }
}

module.exports = {
    all,
    create,
    updateOrCreate
}

// db logic goes here
