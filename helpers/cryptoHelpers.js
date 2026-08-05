const crypto = require("crypto")
const { createMD5 } = require('hash-wasm');

function sha256(str) {
    return crypto
      .createHash('sha256')
      .update(Buffer.from(str, 'utf-8').toString())
      .digest('hex');
}
async function calculateChecksumFromBuffer(buffer) {
    const hash = await createMD5();
    hash.update(buffer);
    return hash.digest('hex');
}

module.exports = {
    sha256,
    calculateChecksumFromBuffer
}