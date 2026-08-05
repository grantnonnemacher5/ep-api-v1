const db = require("../data/db-config")
const s3Download = require("../file_upload/s3-download")
const axios = require("axios")
const fs = require("fs")
const moment = require("moment")
const knex = require("knex")
const {blake3} = require("hash-wasm") 



    

var crypto = require('crypto');
// make dir
// download all files
// zip files
// return zip
// get file ids


async function writeFiles(utility_bill_ids, jobTime) {
    let wroteFile = false
    try {
        const bills = await db("utility_bills as ub")
        .whereIn("ub.id", utility_bill_ids)
        .join("utility_accounts as ua", "ua.id", "ub.utility_account_id")
        .join("utility_companies as uc", "uc.id", "ua.utility_company_id")
        .leftJoin("source_bill_files as sbf", function() {
            this.on("sbf.source_bill_id", "=", "ub.id")
            .on("sbf.source", "=", knex.raw("?", ['Manual']))
            .on("sbf.archived", "=", knex.raw("?", [false]))
        })
        .leftJoin("source_bill_files as ardem_sbf", function() {
            this.on("ardem_sbf.source_bill_id", "=", "ub.ardem_bill_id")
            .on("ardem_sbf.source", "=", knex.raw("?", ['ARDEM']))
            .on("ardem_sbf.archived", "=", knex.raw("?", [false]))
        })
        .leftJoin("source_bill_files as uj_sbf", function() {
            this.on("uj_sbf.source_bill_id", "=", "ub.urjanet_bill_id")
            .on("uj_sbf.source", "=", knex.raw("?", ['Urjanet']))
            .on("uj_sbf.archived", "=", knex.raw("?", [false]))
        })
        .leftJoin("source_bill_files as textract_sbf", function() {
            this.on("textract_sbf.source_bill_id", "=", "ub.textract_bill_id")
            .on("textract_sbf.source", "=", knex.raw("?", ['Textract']))
            .on("textract_sbf.archived", "=", knex.raw("?", [false]))
        })
        .select("ub.*", "textract_sbf.s3_key as textract_s3_key", "sbf.s3_key as manual_s3_key", "uj_sbf.s3_key as uj_s3_key", "uj_sbf.source_bill_id as uj_id", "ardem_sbf.s3_key as ardem_s3_key", "ardem_sbf.filename as ardem_filename", "sbf.source", "sbf.source_bill_id", "sbf.filename", "sbf.archived", "ua.acct_num", "sbf.s3_key", "uc.name as utility_company_name")
        
        const keys = {} // track keys we downloaded in a hashtable so we don't download them again
        for (let i in bills) {
            try {
                const bill = bills[i]
                // console.log(bill)
                let filename, key;
                if (bill.manual_s3_key) {
                    console.log("Manual bill")
                    key= bill.manual_s3_key
                    filename = bill.filename
                } else if (bill.textract_s3_key) {
                    console.log("Textract bill")
                    filename = bill.textract_s3_key.split("/").pop()
                    key = bill.textract_s3_key
                } else if (bill.ardem_s3_key) {
                    console.log("ARDEM bill")
                    filename = bill.ardem_filename
                    key = bill.ardem_s3_key
                } else if (bill.uj_s3_key) {
                    console.log("Urjanet bill")
                    filename = `${bill.uj_id}.pdf`
                    key = bill.uj_s3_key
                }
                if (key && !keys[key]) {
                    const url = await s3Download(key)
                    keys[key] = 1 
                    const extension = filename.split('.').pop()
                    const res = await axios.get(url, {responseType: 'arraybuffer'})
                    const hash = await blake3(res.data)
                    if (true || !keys[hash]) { 
                        keys[hash] = 1
                        console.log("Wrote file")
                        fs.writeFileSync(`${process.env.NODE_ROOT}/temp/${jobTime}/${bill.utility_company_name.replace(/[^A-Za-z0-9]/ig, "")}-${bill.acct_num.replace(/[^A-Za-z0-9_\-\s]/g, "")}-${moment(bill.invoice_date).format("YYYYMMDD")}-${bill.id}.${extension || 'pdf'}`, res.data)
                        wroteFile = true
                    }
                }
            } catch(e) {
                console.log(e)
            }
        }
        return wroteFile
    } catch(e) { console.log(e) }
}

module.exports = {
    writeFiles
}