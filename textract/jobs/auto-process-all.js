require("dotenv").config()
const { autoProcessAll } = require("../textract-helpers")


async function main() {
  try {
    await autoProcessAll()
    process.exit()
  } catch(e) {
    console.log(e)
  }
}

main()