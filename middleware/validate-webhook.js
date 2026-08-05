const SUPPORTED_WEBHOOK_EVENT_TYPES = [
    "bill.created",
    "property.created",
    "property.updated",
    "utility_meter.created",
    "utility_meter.updated",
    "utility_account.updated",
    "all"
]

module.exports = (req, res, next) => {
    if (!SUPPORTED_WEBHOOK_EVENT_TYPES.includes(req.body.event_type)) {
        res.status(400).json({message: "That event type isn't supported. Please choose a supported event type.", event_types: SUPPORTED_WEBHOOK_EVENT_TYPES})
        return
    }
    next();
}