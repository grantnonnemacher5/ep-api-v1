const fields = [
  // UtilityBill (Statement.SummaryData)
  // {
  //   "name": "account_access_code",
  //   "class": "String",
  //   "description": "A code used to access the account online or through other systems.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "accountAccessCode"
  // },
  // {
  //   "name": "additional_provider_account_number",
  //   "class": "String",
  //   "description": "An account number associated with an additional provider.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "additionalProviderAccountNumber"
  // },
  // {
  //   "name": "additional_provider_name",
  //   "class": "String",
  //   "description": "The name of an additional provider associated with the statement.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "additionalProviderName"
  // },
  // {
  //   "name": "all_taxes",
  //   "class": "Number",
  //   "description": "The total amount of taxes applied to this statement.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "allTaxes"
  // },
  // {
  //   "name": "contact_phone_1",
  //   "class": "String",
  //   "description": "The primary contact phone number provided on the statement.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "contactPhone1"
  // },
  {
    "name": "customer_number",
    "class": "String",
    "description": "The customer's number with the utility provider. This will be listed near the account number, but will be different from it. This will not always be available. Return null if it not available.",
    "parent": "UtilityBill",
    "urjanet_field_name": "customerNumber"
  },
  // {
  //   "name": "discount",
  //   "class": "Number",
  //   "description": "The amount of any discount applied to the statement.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "discount"
  // },
  // {
  //   "name": "draft_credit",
  //   "class": "Number",
  //   "description": "The amount credited to the account via draft payment.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "draftCredit"
  // },
  // {
  //   "name": "facility_name",
  //   "class": "String",
  //   "description": "The name of the facility associated with the service.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "facilityName"
  // },
  // {
  //   "name": "facility_number",
  //   "class": "String",
  //   "description": "The identifier for the facility associated with the service.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "facilityNumber"
  // },
  // {
  //   "name": "invoice_barcode",
  //   "class": "String",
  //   "description": "The barcode associated with the invoice.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "invoiceBarcode"
  // },
  {
    "name": "invoice_number",
    "class": "String",
    "description": "The unique identifier for this invoice or statement.",
    "parent": "UtilityBill",
    "urjanet_field_name": "invoiceNumber"
  },
  // {
  //   "name": "invoice_processing_code",
  //   "class": "String",
  //   "description": "A code used for processing the invoice.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "invoiceProcessingCode"
  // },
  // {
  //   "name": "map_number",
  //   "class": "String",
  //   "description": "A number associated with a map or location reference.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "mapNumber"
  // },
  {
    "name": "previous_balance",
    "class": "Number",
    "description": "Important. The balance from the previous statement.  This number + new_charges should give the outstanding_balance. If this math seems wrong, check if the previous_balance or outstanding_balance needs to be made negative.",
    "parent": "UtilityBill",
    "urjanet_field_name": "previousBalance"
  },
  {
    "name": "new_charges",
    "class": "Number",
    "description": "Important. The total new charges for the current statement period.",
    "parent": "UtilityBill",
    "urjanet_field_name": "newCharges"
  },
  {
    "name": "outstanding_balance",
    "class": "Number",
    "description": "Important. The total outstanding balance on the account.",
    "parent": "UtilityBill",
    "urjanet_field_name": "outstandingBalance"
  },
  {
    "name": "amount_due_on_bill",
    "class": "Number",
    "description": "Alias for outstanding_balance",
    "parent": "UtilityBill",
    "urjanet_field_name": "amountDue"
  },
  {
    "name": "amount_due_by_date",
    "class": "Date",
    "description": "The date by which the amount due must be paid. Formatted YYYY-MM-DD.",
    "parent": "UtilityBill",
    "urjanet_field_name": "amountDueByDate"
  },
  {
    "name": "amount_due_after_due_date",
    "class": "Number",
    "description": "The amount due if payment is made after the due date.",
    "parent": "UtilityBill",
    "urjanet_field_name": "amountDueAfterDueDate"
  },
  // {
  //   "name": "disconnect_date",
  //   "class": "Date",
  //   "description": "The date when service may be disconnected if payment is not received.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "disconnectDate"
  // },
  {
    "name": "budget_fixed_amount_due",
    "class": "Number",
    "description": "If total labelled 'budget billing', The fixed amount due under a budget billing plan.",
    "parent": "UtilityBill",
    "urjanet_field_name": "budgetFixedAmountDue"
  },
  {
    "name": "budget_fixed_variance",
    "class": "Number",
    "description": "If budget_fixed_amount_due is present, the variance between actual and budgeted amounts in a budget billing plan.",
    "parent": "UtilityBill",
    "urjanet_field_name": "budgetFixedVariance"
  },
  {
    "name": "previous_statement_date",
    "class": "Date",
    "description": "The date of the previous statement.",
    "parent": "UtilityBill",
    "urjanet_field_name": "previousStatementDate"
  },
  {
    "name": "rate_or_tariff_actual_name",
    "class": "String",
    "description": "The actual name of the rate or tariff applied to the statement.",
    "parent": "UtilityBill",
    "urjanet_field_name": "rateOrTariffActualName"
  },
  {
    "name": "recent_payments",
    "class": "Number",
    "description": "The amount of the most recent payment.",
    "parent": "UtilityBill",
    "urjanet_field_name": "recentPayments"
  },
  {
    "name": "service_description",
    "class": "String",
    "description": "A description of the service provided.",
    "parent": "UtilityBill",
    "urjanet_field_name": "serviceDescription"
  },
  // {
  //   "name": "number_of_days_in_period",
  //   "class": "Number",
  //   "description": "The number of days in the statement period.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "numberOfDaysInPeriod"
  // },
  {
    "name": "total_bill_amount",
    "class": "Number",
    "description": "The total amount billed for this statement period.",
    "parent": "UtilityBill",
    "urjanet_field_name": "totalBillAmount"
  },
  // {
  //   "name": "total_usage_only_charge",
  //   "class": "Number",
  //   "description": "The total charge attributed solely to usage.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "totalUsageOnlyCharge"
  // },
  {
    "name": "statement_messages",
    "class": "String",
    "description": "Account updates or important notes from the statement.",
    "parent": "UtilityBill",
    "urjanet_field_name": "statementMessages"
  },
  // {
  //   "name": "line_loss",
  //   "class": "Number",
  //   "description": "The amount of utility lost in transmission or distribution.",
  //   "parent": "UtilityBill",
  //   "urjanet_field_name": "lineLoss"
  // },
  // {
  //   "name": "average_unit_cost",
  //   "class": "Number",
  //   "description": "The average cost per unit for this charge.",
  //   "parent": "UtilityCharge",
  //   "urjanet_field_name": "averageUnitCost"
  // },
  // {
  //   "name": "charge_actual_name",
  //   "class": "String",
  //   "description": "The name of the charge as it appears on the bill.",
  //   "parent": "UtilityCharge",
  //   "urjanet_field_name": "chargeActualName"
  // },
  // {
  //   "name": "charge_amount",
  //   "class": "Number",
  //   "description": "The monetary amount of this charge.",
  //   "parent": "UtilityCharge",
  //   "urjanet_field_name": "chargeAmount"
  // },
  // {
  //   "name": "charge_amount_currency",
  //   "class": "String",
  //   "description": "The currency in which the charge amount is denominated.",
  //   "parent": "UtilityCharge",
  //   "urjanet_field_name": "chargeAmountCurrency"
  // },
  // {
  //   "name": "charge_rate_adder",
  //   "class": "Number",
  //   "description": "An additional rate component applied to the charge.",
  //   "parent": "UtilityCharge",
  //   "urjanet_field_name": "chargeRateAdder"
  // },
  // {
  //   "name": "charge_rate_base",
  //   "class": "Number",
  //   "description": "The base rate applied to compute the charge.",
  //   "parent": "UtilityCharge",
  //   "urjanet_field_name": "chargeRateBase"
  // },
  // {
  //   "name": "charge_rate_currency",
  //   "class": "String",
  //   "description": "The currency of the charge rate.",
  //   "parent": "UtilityCharge",
  //   "urjanet_field_name": "chargeRateCurrency"
  // },
  {
    "name": "charge_rate_per_unit",
    "class": "Number",
    "description": "The rate per unit applied to compute the charge amount.",
    "parent": "UtilityCharge",
    "urjanet_field_name": "chargeRatePerUnit"
  },
  {
    "name": "charge_rate_per_unit_multiplier",
    "class": "Number",
    "description": "A multiplier applied to the charge rate per unit.",
    "parent": "UtilityCharge",
    "urjanet_field_name": "chargeRatePerUnitMultiplier"
  },
  {
    "name": "charge_units_used",
    "class": "Number",
    "description": "The number of units used for this charge.",
    "parent": "UtilityCharge",
    "urjanet_field_name": "chargeUnitsUsed"
  },
  { 
    "name": "charge_energy_unit",
    "class": "String Picklist: ['therms', 'ccf', 'MMBTU', 'kW', 'kWh', 'gallons', 'CGAL', 'KGAL', 'giga_joules'] ",
    "description": "The unit of measurement for the charge units used.",
    "parent": "UtilityCharge",
    "urjanet_field_name": "energyUnit"
  },
  {
    "name": "charge_rate_component",
    "class": "String Picklist: ['base', 'total', 'on_peak', 'off_peak']",
    "description": "The rate component for the charge. Leave blank if not specified.",
    "parent": "UtilityCharge",
    "urjanet_field_name": "rateComponents"
  },
  {
    "name": "billed_usage",
    "class": "Number",
    "description": "The usage amount billed for this period.",
    "parent": "UtilityUsage",
    "urjanet_field_name": "billedUsage"
  },
  // {
  //   "name": "contract_usage",
  //   "class": "Number",
  //   "description": "The usage amount specified in the contract.",
  //   "parent": "UtilityUsage",
  //   "urjanet_field_name": "contractUsage"
  // },
  // {
  //   "name": "hours_of_use",
  //   "class": "String",
  //   "description": "The total hours of use during the measurement period.",
  //   "parent": "UtilityUsage",
  //   "urjanet_field_name": "hoursOfUse"
  // },
  // {
  //   "name": "load_factor",
  //   "class": "Number",
  //   "description": "The ratio of average load to peak load.",
  //   "parent": "UtilityUsage",
  //   "urjanet_field_name": "loadFactor"
  // },
  // {
  //   "name": "load_type",
  //   "class": "String",
  //   "description": "The type of load measured, e.g., residential, commercial.",
  //   "parent": "UtilityUsage",
  //   "urjanet_field_name": "loadType"
  // },
  {
    "name": "meter_read_current",
    "class": "Number",
    "description": "Important. The current meter reading at the end of the measurement period.",
    "parent": "UtilityUsage",
    "urjanet_field_name": "meterReadCurrent"
  },
  {
    "name": "meter_read_previous",
    "class": "Number",
    "description": "The meter reading at the start of the measurement period.",
    "parent": "UtilityUsage",
    "urjanet_field_name": "meterReadPrevious"
  },
  {
    "name": "meter_read_delta",
    "class": "Number",
    "description": "The difference between current and previous meter readings.",
    "parent": "UtilityUsage",
    "urjanet_field_name": "meterReadDelta"
  },
]

function formatFields(fields) {
  return fields
    .map(field => `${field.name}: ${field.class}, // ${field.description}`)
    .join('\n');
}

const billFields = fields.filter(f => f.parent == "UtilityBill")
const usageFields = fields.filter(f => f.parent == "UtilityUsage")
const chargeFields = fields.filter(f => f.parent == "UtilityCharge")

const getFieldsString = _ => formatFields(fields)
const getBillFieldsString = _ => formatFields(billFields)
const getUsageFieldsString = _ => formatFields(usageFields)
const getChargeFieldsString = _ => formatFields(chargeFields)

module.exports = {
  fields,
  billFields,
  usageFields,
  chargeFields,
  formatFields,
  getFieldsString,
  getBillFieldsString,
  getUsageFieldsString,
  getChargeFieldsString
}