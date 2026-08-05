const axios = require('axios')
const jwt = `eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6Im1pY2hhZWwuaGFybXNAZW5lcmd5cHJpbnQuY29tIiwiaWF0IjoxNzAyMzI2NjAzLCJ1c2VyX2lkIjo1NjkwLCJwZXJzb25faWQiOjk5OTk5OTk5OTk5LCJjb21wYW55X2lkIjoxMSwiZXhwIjoxNzI2MzI2NjAzfQ.gyxUV6otMmik3Vbuwk_GaQK8vXpSlODv-IbERO1B16w`

async function main() {
  await axios.post("https://live.energyprint.com/v1/admin/textract_bills/s3dir", 
    {
      dirName: `/bill_cache/invoyage/ongoing/${process.argv[2]}`,
      inferAcctNum: true, // Todo - get acct num rom scraped filenames
      auto: process.argv[3]
    },
    {headers: {"Authorization": jwt}}
  )
  process.exit()
}
main()