const OpenAI = require("./openai-model")
const getTablePrompt = require("./prompts/getTablePrompt")
const fs = require("fs")
const GPTMeter = require("./extracted_data/meter-model")
const GPTBill = require('./extracted_data/bill-model')
const GPTUsage = require("./extracted_data/usage-model")
const GPTCharge = require("./extracted_data/charge-model")
const TextractBill = require("../textract/textract-bills-model")

const {getTimestamps} = require("../helpers/timeHelpers")


    


const tables = [
    [
        [
            "Bill Summary"
        ],
        [
            "Previous Balance",
            "$37,310.62"
        ],
        [
            "Total Payments - Thank You",
            "$37,310.62"
        ],
        [
            "Amount Due on August 21, 2023",
            "$47,061.97"
        ]
    ],
    [
        [
            "Read Dates",
            "Meter Number",
            "Load Type",
            "Reading Type",
            "Previous",
            "Meter Reading Present",
            "Difference",
            "Multiplier X",
            "Usage"
        ],
        [
            "6/30- 8/4",
            "230134636",
            "Check Mtr",
            "Total kWh",
            "Actual",
            "Estimate",
            null,
            null,
            "1747"
        ],
        [
            "6/30- 8/4",
            "230134636",
            "Check Mtr",
            "On Pk kW",
            "Actual",
            "Estimate",
            null,
            null,
            "1403.52"
        ],
        [
            "6/30- 8/4",
            "230138028",
            "Check Mtr",
            "Total kWh",
            "Actual",
            "Actual",
            null,
            null,
            "12"
        ],
        [
            "6/30- 8/4",
            "230138028",
            "Check Mtr",
            "On Pk kW",
            "Actual",
            "Actual",
            null,
            null,
            "10.08"
        ],
        [
            "6/30- 8/4",
            "230214213",
            "Primary Voltage",
            "Total kWh",
            "Actual",
            "Actual",
            null,
            null,
            "1043044"
        ],
        [
            "6/30- 8/4",
            "230214213",
            "Primary Voltage",
            "On Pk kW",
            "Actual",
            "Actual",
            null,
            null,
            "1826.88"
        ],
        [
            "6/30- 8/4",
            "230214213",
            "Primary Voltage",
            "Total kWh",
            "Actual",
            "Actual",
            null,
            null,
            "0"
        ]
    ],
    [
        [
            "Month",
            "kWh"
        ],
        [
            "Aug-22",
            "1005811"
        ],
        [
            "Sep-22",
            "913509"
        ],
        [
            "Oct-22",
            "845343"
        ],
        [
            "Nov-22",
            "699744"
        ],
        [
            "Dec-22",
            "773733"
        ],
        [
            "Jan-23",
            "672232"
        ],
        [
            "Feb-23",
            "640349"
        ],
        [
            "Mar-23",
            "630050"
        ],
        [
            "Apr-23",
            "655438"
        ],
        [
            "May-23",
            "642365"
        ],
        [
            "Jun-23",
            "691603"
        ],
        [
            "Jul-23",
            "767534"
        ],
        [
            "Aug-23",
            "1043044"
        ]
    ],
    [
        [
            "Customer Charge",
            null,
            null,
            "694.02"
        ],
        [
            "Standard Metering Charge",
            null,
            null,
            "11.60"
        ],
        [
            "Primary Voltage Distr Facilities Chg",
            "1,826.88 kW",
            "X 6.99000",
            "12,769.89"
        ],
        [
            "IL Electricity Distribution Charge",
            "1,043,044 kWh",
            "X 0.00131",
            "1,366.39"
        ],
        [
            "Meter Lease",
            null,
            null,
            "106.46"
        ],
        [
            "Nonstandard Facilities Charge",
            null,
            null,
            "616.65"
        ]
    ],
    [
        [
            "Environmental Cost Recovery Adj",
            "1,043,044 kWh",
            "X",
            "0.00052",
            "542.38"
        ],
        [
            "Renewable Portfolio Standard",
            "1,043,044 kWh",
            null,
            "0.00502",
            "5,236.08"
        ],
        [
            "Zero Emission Standard",
            "1,043,044 kWh",
            "X",
            "0.00195",
            "2,033.94"
        ]
    ],
    [
        [
            null,
            "Average",
            "Daily"
        ],
        [
            "Month Billed",
            "kWh",
            "Temp"
        ],
        [
            "Last Year",
            "31431.6",
            "75"
        ],
        [
            "Last Month",
            "26466.7",
            "70"
        ],
        [
            "Current Month",
            "29801.3",
            "74"
        ]
    ]
]

async function main() {
    const textractBill = await TextractBill.findBy({id: 1})
    // const tablePrompt = getTablePrompt(JSON.stringify(tables))
    // console.log(tablePrompt)
    // const response = await OpenAI.getChatCompletion(tablePrompt)
    // fs.writeFileSync(`./responseLineItems-${textractBill.id}.json`, response)
    const response = JSON.parse(fs.readFileSync("./responseLineItems.json"))
    console.log(response)

    const {start_date, end_date, invoice_date, account_number, utility_company_name, charges, usages, meters} = response

    const newBill = {
        textract_bill_id: textractBill.id,
        invoice_date: textractBill.invoice_date, 
        acct_num: textractBill.acct_num || account_number,
        start_date: convertDate(start_date),
        end_date: convertDate(end_date),
        ...getTimestamps()
    }
    console.log("newBill", newBill)
    const gptBill = await GPTBill.create(newBill)
    console.log("gptBill", gptBill)
    for (let i = 0; i < meters.length; i++) {
        const {meter_num, energy_type} = meters[i]
        const newMeter = {
            meter_num,        
            energy_type,
            gpt_bill_id: gptBill.id,
            ...getTimestamps()
        }
        await GPTMeter.create(newMeter)
    }   
    for (let i = 0; i < charges.length; i++) {
        const c = charges[i]

        const newCharge = {
            meter_num: c.meter_num,        
            start_date: convertDate(c.start) || convertDate(gptBill.start_date),
            end_date: convertDate(c.end) || convertDate(gptBill.end_date),
            description: c.description,
            amount: c.amount,
            gpt_bill_id: gptBill.id,
            ...getTimestamps()
        }
        await GPTCharge.create(newCharge)
    }
    for (let i = 0; i < usages.length; i++) {
        const u = usages[i]

        const newUsage = {
            meter_num: u.meter_num,        
            start_date: convertDate(u.start) || convertDate(gptBill.start_date),
            end_date: convertDate(u.end) || convertDate(gptBill.end_date),
            description: u.description,
            amount: u.amount,
            measurement_unit: u.measurement_unit,
            gpt_bill_id: gptBill.id,
            ...getTimestamps()
        }
        await GPTUsage.create(newUsage)
    }
}

main()

