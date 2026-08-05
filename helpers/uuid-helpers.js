const { v5: uuidv5 } = require('uuid');

const MY_NAMESPACE = '50518e97-9be1-4290-8a48-aa7cf9cd6978'

function generateDeterministicUUID(seed) {
  return uuidv5(seed.toString(), MY_NAMESPACE);
}

module.exports = {
  generateDeterministicUUID
}