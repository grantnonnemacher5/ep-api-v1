const { getSheetsApiAsync } = require("./sheetsApiPromise")


async function main() {
    const api = await getSheetsApiAsync()
    console.log(api)
}

main()