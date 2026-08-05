// THERE ARE FOUR LINES COMMENTED OUT THAT SHOULD ONLY BE UNCOMMENTED TO TEST THE LIVE ENVIRONMENT IN QA

module.exports = {
    ECONOMY_MONTHLY: process.env.NODE_ENV === "production" 
                // || process.env.NODE_ENV === 'qa'
        ? "price_1JKUjtFCmHB9Lnii8DnuO9Jw" 
        : "price_1J88Q1FCmHB9LniiCNHopHxW", 
    STANDARD_MONTHLY: process.env.NODE_ENV === "production" 
                // || process.env.NODE_ENV === 'qa'
        ? "price_1JKUjaFCmHB9LniiISuxk5WH" 
        : "price_1J2iFeFCmHB9Lnii4LwFbqnV", 
    DELUXE_MONTHLY: process.env.NODE_ENV === "production" 
                // || process.env.NODE_ENV === 'qa'
        ? "price_1JKUjDFCmHB9Lnii7D5bQBhF"
        : "price_1J2iErFCmHB9LniirufJRc6R",
    ADDITIONAL_METER: process.env.NODE_ENV === "production" 
                // || process.env.NODE_ENV === 'qa'
        ? "price_1JKUieFCmHB9LniitIYN2cxi"
        : "price_1IyeW4FCmHB9LniiPV5W2YSi",
    PER_METER_ONBOARDING_FEE: process.env.NODE_ENV === "production" 
                                // || process.env.NODE_ENV === 'qa'
        ? "price_1JKUhaFCmHB9LniiaGSDm3dN"
        : "price_1J5BtZFCmHB9LniiDFFM2ihb",
}