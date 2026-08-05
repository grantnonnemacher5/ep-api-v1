const EXCLUDED_UTILITY_COMPANY_IDS = [
  714, // ohio schools council - same acct # as dominion east ohio
  711, // homefield (Collides with Ameren)
  // 455, // igs energy - same acct # as columbia gas ohio
]

const BASE_GPT_LINE_ITEM = {
  "description": "",
  "amount": null,
  "end_date": null,
  "meter_num": "",
  "applicable": true,
  "utility_charge_type_id": null,
  "utility_usage_type_id": null,
  "utility_account_meter_id": null
}

UNPROCESSED_STATUSES = ["Unprocessed", "METADATA_APPLIED", "GPT_PARSED", "ERROR"]

module.exports = {
  EXCLUDED_UTILITY_COMPANY_IDS,
  UNPROCESSED_STATUSES
}