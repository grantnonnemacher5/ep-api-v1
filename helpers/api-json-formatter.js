ORDERED_RESPONSE_KEYS = {
    Property: [
        'id',       
        'ep_object_type',
        'customer_property_id',            
        'name',                 
        'sq_ft',                
        'status',               
        'company_name',
        'weather_station_alpha_id',
        'street1',
        'street2',              
        'city',
        'state',                
        'country',
        'zip_code',             
        'longitude',
        'latitude',             
        'year_built',
        'construction_type',
        'primary_use',          
        'story_type',
        'cooling_energy_type',
        'heating_energy_type',  
        'energystar_certified', 
        'data_current_through',
        'metadata',
        'utility_meters',
        'bills',
        'snapshot_data',
        'monthly_meter_data',
        'energy_type_aggregated_monthly_data',
        'property_aggregated_monthly_data',
        'notes',
        'created_at',
        'updated_at',           
    ],
    UtilityMeter: [
        'id',
        'ep_object_type',
        'customer_meter_id',
        'meter_wrapper_id',
        'property_id',
        'property_name',
        'status',
        'meter_num',
        'secondary_meter_num',
        'service_address',
        'service_name',
        'premise_num',
        'association_type',
        'latest_usage_date',
        'deactivation_date',
        'energy_type',
        'measurement_unit',
        'demand_measurement_unit',
        'billing_frequency',
        'eligibility_start_month',
        'eligibility_end_month',
        'supply_only',
        'metadata',
        'utility_account',
        'created_at',
        'updated_at',
    ],
    UtilityAccount: [
        'id',   
        'ep_object_type',              
        'utility_company_name',
        'status',                 
        'acct_num',               
        'latest_invoice_date',
        'delivery_method',
        'delivery_name',          
        'delivery_email',
        'master_acct_num', 
        'online_access_url', 
        'metadata',
        'utility_meters',
        'bills',
        'created_at',
        'updated_at'
    ],
    UtilityBill: [
        "id",
        "uuid",
        "ep_object_type",
        "master_acct_num",
        "utility_account_id",
        "original_utility_bill_id",
        "invoice_date",
        "estimated",
        "account_holder_name",
        "total_cost",
        "archived",
        "archive_reason",
        "metadata",
        "charges",
        "usages",
        "created_at",
        "updated_at"
    ],
    UtilityCharge: [
        'id',
        "ep_object_type",
        'acct_num',
        'utility_bill_id',
        'utility_account_id',
        'utility_meter_id',
        'amount',
        'description',
        'utility_usage_type',
        'utility_charge_type',
        'energy_type_measurement_unit',
        'demand_measurement_unit',
        'start_date',
        'end_date',
        'kbtus',
        'lbs_co2',
        'gallons',
        'supply',
        'line_item_group_id',
      ],
      UtilityUsage: [
        'id',
        'ep_object_type',
        'acct_num',
        'utility_bill_id',
        'utility_account_id',
        'utility_meter_id',
        'amount',
        'estimated_meter_read',
        'description',
        'utility_usage_type',
        'utility_charge_type',
        'measurement_unit',
        'start_date',
        'end_date',
        'kbtus',
        'lbs_co2',
        'gallons',
        'supply',
        'line_item_group_id',
        'prior_read',
        'current_read',
        'prior_read_type',
        'current_read_type',
        'multiplier'
      ],
      SnapshotInfo: [
        'property_id',
        'ep_object_type',
        'effective_month',
        'ENERGY_STAR_rating',
        'current_cost_per_sq_ft',
        'previous_cost_per_sq_ft',
        'yoy_percent_change_cost_per_sq_ft',
        'current_kbtus_per_sq_ft',
        'previous_kbtus_per_sq_ft',
        'yoy_percent_change_kbtus_per_sq_ft',
        'current_co2_per_sq_ft',
        'previous_co2_per_sq_ft',
        'yoy_percent_change_co2_per_sq_ft',
        'created_at',
        'updated_at',
      ], 
      MonthlyConsumptionData: [
        'id',
        'ep_object_type',
        'utility_meter_id',
        'property_id',
        'energy_type',                 
        'effective_month',
        'distribution_kbtus', 
        'distribution_lbs_co2',
        'supply_kbtus',       
        'supply_lbs_co2',   
        'gallons',            
        'demand_consumption',
        'usage_cost',         
        'demand_cost',        
        'service_cost',
        'interim_rate_cost',  
        'other_applied_cost', 
        'other_unapplied_cost',
        'tax_cost',
        'total_cost',
        'month_complete',
        'estimated',          
        'created_at',
        'updated_at',         
    ]
}


const TYPES_WITH_CUSTOM_FIELDS = ['UtilityBill', 'UtilityCharge', 'UtilityUsage'];

function formatForApi(json) {
    const cleanProperty = {};
    
    const orderedKeys = ORDERED_RESPONSE_KEYS[json.ep_object_type] || [];
    
    orderedKeys.forEach(key => {
        if (json[key] !== undefined) {
            cleanProperty[key] = json[key];
        }
    });
    
    if (TYPES_WITH_CUSTOM_FIELDS.includes(json.ep_object_type) && json.custom_fields) {
        delete json.custom_fields.gpt_usage_id
        delete json.custom_fields.gpt_bill_id
        delete json.custom_fields.gpt_charge_id
        Object.assign(cleanProperty, json.custom_fields);
    }
    
    return cleanProperty;
}

function cloneObjectExceptProperties(obj, keysToExclude) {
    return Object.keys(obj).reduce((result, key) => {
      if (!keysToExclude.includes(key)) {
        result[key] = obj[key];
      }
      return result;
    }, {});
  }



module.exports = {
    formatForApi,
    ORDERED_RESPONSE_KEYS,
    cloneObjectExceptProperties
}