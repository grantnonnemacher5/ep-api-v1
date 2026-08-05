module.exports = apiData => {
  function compressMCDData(data) {
    return {
      eType: data.energy_type,
      eMonth: data.effective_month.toISOString().slice(0, 10), // Extracts the date part in YYYY-MM-DD format
      distKBTUs: data.distribution_kbtus,
      distCO2: data.distribution_lbs_co2,
      demCons: data.demand_consumption,
      useCost: data.usage_cost,
      demCost: data.demand_cost,
      servCost: data.service_cost,
      taxCost: data.tax_cost,
      totCost: data.total_cost,
      uaCost: data.other_unapplied_cost,
      oaCost: data.other_applied_cost,
      est: data.estimated,
      gal: data.gallons
    };
  }

  if (apiData.ep_object_type == 'MonthlyConsumptionData') {
    return compressMCDData(apiData)
  }
}