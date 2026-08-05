const router = require("express").Router();
const stripe = require("../config/stripe-config");
const db = require("../data/db-config");
const prices = require("../config/prices")
const coupons = require("../config/coupons")
const axios = require("axios")
const Property = require("../properties/properties-model")


// this should be moved to  companies-model.js

async function getPropertyInfos(properties) {
  return db('onboarding_new_properties as onp')
      .join('onboarding_property_infos as opi', 'opi.new_property_id', "onp.id")
      .join("property_tiers as pt","opi.id", "pt.property_id")
      .whereIn('onp.id', [...properties.economy_properties, ...properties.standard_properties, ...properties.deluxe_properties])
      .andWhere({property_type: "Onboarding::PropertyInfo"})
      .select("onp.id as new_property_id", "opi.*")
}


async function setPropertiesAsPaid(properties) {
    const propertyInfos = await getPropertyInfos(properties)
      
    propertyInfos.forEach(async pi => {
        let serviceTierId; 
        if (properties.economy_properties.includes(pi.new_property_id)) {
          serviceTierId = 2
        } else if (properties.standard_properties.includes(pi.new_property_id)) {
          serviceTierId = 3
        } else {
          serviceTierId = 4
        }
        await db("property_tiers").where({property_type: "Onboarding::PropertyInfo", property_id: pi.id}).update({service_tier_id: serviceTierId})
    })
}
async function getCoupons() {
  const fivePercentCoupon = await stripe.coupons.retrieve(coupons.FIVE_PERCENT_OFF);
  const tenPercentCoupon = await stripe.coupons.retrieve(coupons.TEN_PERCENT_OFF);
  const fifteenPercentCoupon = await stripe.coupons.retrieve(coupons.FIFTEEN_PERCENT_OFF);
  return [fivePercentCoupon, tenPercentCoupon, fifteenPercentCoupon].map(c => {
      return {name: c.name, percent_off: c.percent_off}
  })
}


router.get("/coupons", async (req, res) => {
  try {
    const coupons = await getCoupons();
    res.status(200).json(coupons)
  } catch(err) {
    res.status(500).json(err)
  }
})

router.post("/pay", async (req, res) => {
  const timestamps = {created_at: new Date(), updated_at: new Date()}
  const {company_id, user_id} = req.decodedJwt;
  const {payment_method_id, 
    properties, 
    formData, 
    additionalMeterCount, 
    totalMeterCount,
    receiptData } = req.body; 
  try {
    const currentMonth = new Date().getMonth()
    const trialEnd = Math.round(new Date().setMonth(currentMonth + 1) / 1000)
    const {economy_properties, standard_properties, deluxe_properties} = properties
    const company = await db("companies").where({id: company_id}).first();
    const existingSubscription = await db("stripe_subscriptions").where({company_id}).first()
    let customer;
    if (existingSubscription && existingSubscription.customer_id) {
      await stripe.paymentMethods.attach( payment_method_id, { customer: existingSubscription.customer_id } )
          customer = await stripe.customers.update( existingSubscription.customer_id, 
            { invoice_settings: { default_payment_method: payment_method_id } } )
        } else {
          customer = await stripe.customers.create({
            payment_method: payment_method_id,
            description: company.name || "Self-onboarding Customer",
            email: req.decodedJwt.email,
          });
          await stripe.paymentMethods.attach(
            payment_method_id, {customer: customer.id}
            )
            customer = await stripe.customers.update( customer.id, { invoice_settings: { default_payment_method: payment_method_id } } )
          }
          
          const itemTabulation = []
          // TODO: Move to helper
          if (economy_properties.length) {
            itemTabulation.push({
              quantity: economy_properties.length,  
              price: prices.ECONOMY_MONTHLY
            })
          }
          if (standard_properties.length) {
            itemTabulation.push({
              quantity: standard_properties.length,  
              price: prices.STANDARD_MONTHLY
            })
          }
          if (deluxe_properties.length) {
            itemTabulation.push({
                  quantity: deluxe_properties.length,  
                  price: prices.DELUXE_MONTHLY
                })
            }  

          if (additionalMeterCount > 0) {
            itemTabulation.push({
              quantity: additionalMeterCount,  
              price: prices.ADDITIONAL_METER
            })
          }   
          if (totalMeterCount > 0) {
            itemTabulation.push({
              quantity: totalMeterCount,  
              price: prices.PER_METER_ONBOARDING_FEE
            })
          }                     
          //  build metadata for stripe subscription
        const propertyInfos = await getPropertyInfos(properties)

        const metadata = {}

        for (let i = 0 ; i < propertyInfos.length ; i++) {
          let tier;
          let pi = propertyInfos[i];
          if (economy_properties.includes(pi.new_property_id)) {
            tier = "Economy"
          } else if (standard_properties.includes(pi.new_property_id)) {
            tier = "Standard"
          } else {
            tier = "Deluxe"
          }
          const meters = await db("onboarding_utility_meters").where({new_property_id: pi.new_property_id})
          metadata[`${pi.new_property_id}`] = `${pi.name}, ${meters.length} Meters - ${tier}`
        }
        
        const subscription = await stripe.subscriptions.create({
          customer: customer.id,
          default_payment_method: payment_method_id,
          // TODO: IMPROVE STRIPE METADATA (NAMES NOT IDS)
          metadata,
          items: itemTabulation,
          trial_end: trialEnd,
        });

        formData.subscription_id = subscription.id;
        formData.created_at = timestamps.created_at;
        formData.updated_at = timestamps.updated_at;
        formData.user_id = req.decodedJwt.user_id;
        formData.customer_id = customer.id;
        formData.company_id = company_id;


        await db("stripe_subscriptions").insert(formData)
        
        await setPropertiesAsPaid(properties)

        const billablePropertyCount = await Property.getBillablePropertyCount(company_id)

        const couponCode = coupons.getDiscountFromPropertyCount(billablePropertyCount);


        if (couponCode) {
          await stripe.customers.update( customer.id,
            { coupon: couponCode} )
        } 
        // else {
        //   stripe.customers.deleteDiscount(
        //     customer.id,
        //     function(err, confirmation) {
        //       // callback for notification here?
        //     }
        //   );
        // }
        
        try {
          await axios.post(`${process.env.RAILS_URL}/onboarding/send_stripe_receipt`, {user_id, properties, receiptData})
        } catch (e) {
          console.log("\n------- Failed Sending Receipt Email ------- \n")
        }
          
        res.status(201).json({Message: "Subscription(s) successfully Created", success: true})


    } catch(err) {
        console.log(err)
        res.status(500).json({message: "Nodejs encountered an error processing this payment.", success: false})
    }
})




module.exports = router;