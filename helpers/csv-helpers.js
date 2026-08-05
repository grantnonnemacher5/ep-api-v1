const stringify = require('csv-stringify/lib/sync');

function MCDsToCSV(data) {
  const records = data.map(d => ({
    EnergyType: d.energy_type,
    EffectiveMonth: d.effective_month.toISOString().split('T')[0], // Just the date part
    DistributionKBTUs: d.distribution_kbtus,
    DistributionCO2: d.distribution_lbs_co2,
    DemandConsumption: d.demand_consumption,
    UsageCost: d.usage_cost,
    DemandCost: d.demand_cost,
    ServiceCost: d.service_cost,
    TaxCost: d.tax_cost,
    TotalCost: d.total_cost,
    MonthComplete: d.month_complete ? 1 : 0, // True/False to 1/0
    Estimated: d.estimated ? 1 : 0
  }));

  const csv = stringify(records, {
    header: true,
    columns: {
      EnergyType: 'EnergyType',
      EffectiveMonth: 'EffectiveMonth',
      DistributionKBTUs: 'DistributionKBTUs',
      DistributionCO2: 'DistributionCO2',
      DemandConsumption: 'DemandConsumption',
      UsageCost: 'UsageCost',
      DemandCost: 'DemandCost',
      ServiceCost: 'ServiceCost',
      TaxCost: 'TaxCost',
      TotalCost: 'TotalCost',
      MonthComplete: 'MonthComplete',
      Estimated: 'Estimated'
    }
  });

  return csv;
}

function propertyNotesToCSV(data) {
  const records = data.map(d => ({
    Description: d.description,
    EventDate: d.event_date.toISOString().split('T')[0],
    NoteType: d.note_type,
    CreatedAt: d.created_at.toISOString().split('T')[0],
    Type: d.type
  }));

  const csv = stringify(records, {
    header: true,
    columns: {
      Description: 'Description',
      EventDate: 'EventDate',
      NoteType: 'NoteType',
      CreatedAt: 'CreatedAt',
      Type: 'Type'
    }
  });

  return csv;
}

module.exports = {
  MCDsToCSV,
  propertyNotesToCSV
}