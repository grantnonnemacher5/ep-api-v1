// THERE ARE FOUR LINES COMMENTED OUT THAT SHOULD ONLY BE UNCOMMENTED TO TEST THE LIVE ENVIRONMENT IN QA

module.exports = {
    FIVE_PERCENT_OFF : process.env.NODE_ENV === "production" 
                    // || process.env.NODE_ENV === 'qa'
        ? "E4kwat92" 
        : "3Vv4EwkK", 
    TEN_PERCENT_OFF: process.env.NODE_ENV === "production" 
                    // || process.env.NODE_ENV === 'qa'
        ? "hR33Jyff"
        : "ZvsoKF21",
    FIFTEEN_PERCENT_OFF: process.env.NODE_ENV === "production" 
                    // || process.env.NODE_ENV === 'qa'
        ? "lr6X6C19"
        : "9mZbivGy",
    CONTRACTOR_DISCOUNT: process.env.NODE_ENV === "production" 
                        // || process.env.NODE_ENV === 'qa'
        ? "RyDjAujb"
        : "JRqbRsQT",
    getDiscountFromPropertyCount: function(count) {
        if ( count < 10 ) {
            return null
        } else if ( count < 50 && count >= 10 ) {
            return this.FIVE_PERCENT_OFF
        } else if ( count < 100 && count >=50 ) {
            return this.TEN_PERCENT_OFF
        } else if ( count >= 100 ) {
            return this.FIFTEEN_PERCENT_OFF
        }
    }
}