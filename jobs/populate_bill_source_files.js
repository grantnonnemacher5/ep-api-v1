require("dotenv").config();
const s3 = require("../config/s3");
const db = require("../data/db-config");
const timestamps = {created_at: new Date(), updated_at: new Date()}
const clargs = process.argv.slice(2);
let marker;
if (clargs.length) {
    marker = `bill_cache/urjanet/${clargs[0]}.pdf`
}
const bucketParams = {
    Bucket: process.env.S3_BUCKET_NAME,
}
const getS3Filenames = (prefix, marker) => {
    if (marker) {
        bucketParams.Marker = marker;
    } if (prefix) {
        bucketParams.Prefix = prefix;
    }
    s3.listObjects(bucketParams, async (err, data) => {
        if (err) {
            console.log(err);
        } else {
            const {Contents} = data;

            for (let i in Contents) { 
                const filename = Contents[i].Key.replace(prefix, "")
                const PK = filename.replace(/\.pdf/ig, "")
                const fileRecordParams = {source: "Urjanet", source_bill_id: PK};
                const existingObject = await db("source_bill_files").where(fileRecordParams).first();
                if (!existingObject) {
                    await db("source_bill_files").insert({...timestamps, ...fileRecordParams})
                    console.log(PK, "saved")
                } else {
                    console.log(PK, "exists")
                }
            }

            if (data.IsTruncated) {
                const {length} =  Contents
                const marker = data.Contents[length-1].Key;
                console.log(marker)
                getS3Filenames(prefix, marker)
            } else {
                console.log("someting is up")
            }
        }
      });
}

getS3Filenames("bill_cache/urjanet/", marker)
