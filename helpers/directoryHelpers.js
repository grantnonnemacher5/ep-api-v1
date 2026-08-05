const fs = require('fs');
const os = require('os');
const path = require('path');
const util = require('util');

// Promisify fs.mkdtemp to use it with async/await
const mkdtmp = util.promisify(fs.mkdtemp);

const newTempDirectory = tempDirPrefix => mkdtemp(tempDirPrefix);


module.exports = {
  newTempDirectory
}