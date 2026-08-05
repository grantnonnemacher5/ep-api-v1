function isObject (variable) {
    return Object.prototype.toString.call(variable) === '[object Object]'
  }

module.exports = (req, res, next) => {
    if (req.body.metadata) {
        if (isObject(req.body.metadata)) {
            next();
        } else {
            res.status(400).json({success: false, message: "Metadata must be a javascript object."})
        }
    }
}