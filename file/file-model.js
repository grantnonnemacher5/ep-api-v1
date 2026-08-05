const getSignedURL = require('../file_upload/s3-download'); 
const db = require('../data/db-config'); 

const SOURCE_CONFIG = {
  urjanet: { billIdColumn: 'urjanet_bill_id', sourceName: 'Urjanet' },
  ardem: { billIdColumn: 'ardem_bill_id', sourceName: 'ardem' },
  textract: { billIdColumn: 'textract_bill_id', sourceName: 'textract' },
  manual: { billIdColumn: 'id', sourceName: 'manual' }
};

async function querySourceBills(utilityBillIds, { billIdColumn, sourceName }) {
  return db('source_bill_files as sbf')
    .join('utility_bills as ub', function () {
      this.on(`ub.${billIdColumn}`, '=', 'sbf.source_bill_id')
        .andOn('sbf.source', '=', db.raw(`'${sourceName}'`));
    })
    .whereIn('ub.id', utilityBillIds)
    .select(
      db.raw('ub.id as utility_bill_id'),
      'sbf.source_bill_id as source_bill_id',
      'sbf.s3_key as s3_key'
    );
}

async function getSourceBills(billIds) {
  const sourceBillPromises = Object.values(SOURCE_CONFIG).map(config =>
    querySourceBills(billIds, config)
  );
  
  const sourceBills = (await Promise.all(sourceBillPromises)).flat();

  return sourceBills
}

async function getSourceBillURLByFilter(filter) {
  try {
    const utilityBill = await db('utility_bills').where(filter).first();
    if (!utilityBill) {
      return null;
    }
    
    const sourceBills = await getSourceBills([utilityBill.id]);
    
    if (!sourceBills.length) {
      return null;
    }

    const signedUrl = await getSignedURL(sourceBills[0].s3_key);
    return signedUrl;
  } catch (error) {
    console.error('Error in getSourceBillURL:', error);
    throw error;
  }
}

module.exports = {
  getSourceBillURLByFilter,
  getSourceBills
}