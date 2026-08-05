const db = require("../data/db-config");
const prices = require("../config/prices");
const stripe = require("../config/stripe-config");

module.exports = {
    checkAmortizedOnboardingFee
}

const {PER_METER_ONBOARDING_FEE} = prices;

async function checkAmortizedOnboardingFee(subscription_id) {
    const existingPayments = await db("stripe_payments").where({subscription_id});
    if (existingPayments.length >= 12) {
        const stripeSubscription = await stripe.subscriptions.retrieve(subscription_id);
        const amortizedFeeSubscriptionItem = stripeSubscription.items.data.find(i => i.price.id === PER_METER_ONBOARDING_FEE);
        // remove amortized fee from subscription   
        if (amortizedFeeSubscriptionItem) await stripe.subscriptionItems.del(amortizedFeeSubscriptionItem.id);
    }
}