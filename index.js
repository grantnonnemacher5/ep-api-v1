require("dotenv").config()
const {populateCache} = require("./companies/companies-model")

const server = require("./server.js")
const port = process.env.PORT || 5000;

server.listen(port, 
    _ => console.log(`\nListening on port ${port}\n`)
)
if (process.env.NODE_ENV == "production") {
    const cachedDeliveryIds = [2139, 2234, 183, 1995, 1942, 246, 375]

    populateCache(cachedDeliveryIds);
    
    setInterval(_ => populateCache(cachedDeliveryIds), 1000 * 60 * 60 * 24)
    
}

if (process.env.NODE_ENV == "development") {
    populateCache([513]);

}