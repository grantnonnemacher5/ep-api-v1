const processBatch = async (batch, process, params={}) => {
  const promises = batch.map(async (item, idx) => {
    await new Promise(resolve => setTimeout(resolve, 250 * idx));
    return process(item, params);
  });
  return Promise.all(promises);
};

const chunkArray = (arr, chunkSize) => {
  const results = [];
  while (arr.length) {
    results.push(arr.splice(0, chunkSize));
  }
  return results;
};

const processItemsInBatches = async (items, batchSize, process, params={}) => {
  const chunks = chunkArray([...items], batchSize);
  
  for (const chunk of chunks) {
    await processBatch(chunk, process, params);
  }
};


module.exports = {
  processItemsInBatches
}