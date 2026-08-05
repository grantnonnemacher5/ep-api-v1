const getTimestamps = () => {
    const now = new Date();
    return {created_at: now, updated_at: now}

}
module.exports = {
    getTimestamps
}
