const stringify = require('csv-stringify/lib/sync');
const db = require('../../data/db-config');
const fs = require('fs');
const {
  propertyToLocationMappings,
  getEntity,
  getUOM,
  locationToFacilityMappings
} = require('./marvin-mappings');
const {
  getCompanyProperties
} = require('../../utility-account-meters/utility-account-meter-model');
const {
  getPropertyUams
} = require('../../properties/properties-model');
const {
  getTimestamps
} = require('../../helpers/timeHelpers');

const {arrayUniq} = require("../../helpers/arrayHelpers")

const finalizationThresholdDays = 90;
const dayInMs = 24 * 60 * 60 * 1000;
const DEAFULT_SYNCED_DATE = new Date(2015, 0, 1);

function getFirstDayOfCurrentYear() {
  const currentYear = new Date().getFullYear();
  return new Date(currentYear, 0, 1); // January is 0-based in JavaScript
}

const finalizationThreshold = new Date(Date.now() - finalizationThresholdDays * dayInMs);
const generated_at = new Date();

function getMostRecentExport(uam, exportType) {
  return db('ghg_data_exports')
    .where({ export_type: exportType, utility_account_meter_id: uam.id })
    .orderBy('id', 'desc')
    .first();
}

async function getSyncedThroughDate(uam, exportType) {
  const mostRecentSync = await getMostRecentExport(uam, exportType);
  return mostRecentSync ? mostRecentSync.synced_through_date : DEAFULT_SYNCED_DATE;
}

async function logNewSync(uam, usages, exportType) {
  const synced_through_date = usages[usages.length - 1].end_date;
  await db('ghg_data_exports').insert({
    export_type: exportType,
    utility_account_meter_id: uam.id,
    synced_through_date,
    generated_at,
    ...getTimestamps()
  });
}

/**
 * Shared logic to build a CSV for a given energy type.
 * @param {Object} options - extra config
 * @param {Number} energyTypeId - 1 for electric, 2 for gas
 * @param {Function} buildRow - function that returns the row structure for CSV
 * @param {Function} getEmissionFactor - function that returns the emission factor string
 * @param {String} fileNamePrefix - prefix for the output file
 * @param {Boolean} logNotFoundProps - whether to log properties not found in marvin-mappings
 */
async function buildMarvinCSV({
  options = {},
  energyTypeId,
  buildRow,
  getEmissionFactor,
  fileNamePrefix,
  logNotFoundProps = false,
  exportType,
  cutoffDate = null 
}) {

  if (!exportType) {
    console.log("You must provide an export type")
    return
  }

  const rows = [];
  let allProps = await getCompanyProperties(2286);

  allProps.push(...(await getCompanyProperties(2793))) // canadian

  if (options.propertyIds) {
    allProps = allProps.filter(prop => options.propertyIds.includes(prop.id))
  }

  allProps = arrayUniq(allProps, ["id"])

  if (logNotFoundProps) {
    const notFoundProperties = allProps.filter(
      p => !propertyToLocationMappings[p.name] && p.cutoff_date
    );
    console.log(
      'These properties were not found in marvin-mappings.js:',
      notFoundProperties.map(prop => [prop.id, prop.name])
    );
  }

  const properties = allProps.filter(p => propertyToLocationMappings[p.name]);
  console.log(`About to export data from ${properties.length} properties for energyTypeId = ${energyTypeId}`);

  const propsWithData = {};

  for (const property of properties) {
    const uams = (await getPropertyUams(property.id)).filter(uam => uam.energy_type_id === energyTypeId).filter(uam => uam.association_type != "SUPPLY");

    for (const uam of uams) {
      const dataSyncedThroughDate = options.full_export ? DEAFULT_SYNCED_DATE : await getSyncedThroughDate(uam, exportType);
     
      console.log("exportType", exportType)
      console.log("dataSyncedThroughDate", dataSyncedThroughDate)

      const elig = new Date(uam.eligibility_end_month);
      const eligibilityEndDate = new Date(Date.UTC(
        elig.getUTCFullYear(),
        elig.getUTCMonth() + 1,
        0 // day 0 of next month = last day of this month
      ));

      console.log("Syncing data for uam", uam.id, " up to ", eligibilityEndDate)

      const usageQuery = db('utility_usages')
        .leftJoin("energy_type_measurement_units as etmu", "etmu.id", "utility_usages.energy_type_measurement_unit_id")
        .where({ utility_account_meter_id: uam.id, archived: false, utility_usage_type_id: 1 })
        .groupBy('line_item_group_id')
        .sum('amount as total_amount')
        .select('utility_usages.*', "etmu.display_name as measurement_unit_display_name")
        .where('end_date', '<', options.cutoffDate || cutoffDate || finalizationThreshold)
        .where("end_date", "<=", eligibilityEndDate)
        .orderBy('end_date', 'asc');

      if (!options.fullHistory) {
        usageQuery.where('end_date', '>', dataSyncedThroughDate);
      }

      const usages = await usageQuery;
      if (usages.length) {
        propsWithData[property.id] = true;

        for (const usage of usages) {
          rows.push(buildRow({
            usage,
            property,
            uam,
            getEmissionFactor,
          }));
        }

        if (!options.dryRun) {
          await logNewSync(uam, usages, exportType);
        }
      }
    }
  }

  console.log(
    `Processed data from ${Object.keys(propsWithData).length} properties out of ${properties.length}`
  );

  const csv = stringify(rows, { header: true });
  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const outputFilePath = `${fileNamePrefix}_${dateStamp}.csv`;

  fs.writeFileSync(outputFilePath, csv, 'utf8');
  console.log(`CSV file has been saved to ${outputFilePath}`);
}

function formatDateToMMDDYYYY(date) {
  const d = new Date(date);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${mm}-${dd}-${yyyy}`;
}


function buildGasRow({ usage, property, uam, getEmissionFactor }) {
  const persefoniLocationName = propertyToLocationMappings[property.name];
  return {
    "Entity*": getEntity(persefoniLocationName, usage),
    'Activity Start Date*': formatDateToMMDDYYYY(usage.start_date),
    'Activity End Date*': formatDateToMMDDYYYY(usage.end_date),
    'Equipment Type': '',
    "Location*": persefoniLocationName,
    'Heating Value Basis': /ccf/i.test(usage.measurement_unit_display_name) ? '' : 'Higher Heating Value/Gross Calorific Value',
    'Internal Identifier': '',
    'Equipment Name': '',
    'Equipment Serial Number': '',
    'Emission Factor Set*': getEmissionFactor(usage),
    "Facility*": locationToFacilityMappings[persefoniLocationName] || persefoniLocationName,
    "Fuel*": 'Natural Gas',
    'Fuel Quantity*': usage.total_amount,
    'Fuel Quantity UOM*': getUOM(usage.measurement_unit_display_name || uam.measurement_unit_name),
    Comments: [
      uam.meter_num ? `Meter ${uam.meter_num}` : '',
      usage.estimated ? 'Estimated Usage' : '',
      `uamid-${uam.id}`
    ].filter(Boolean).join(' | ')
  };
}

function buildUpstreamGasRow({ usage, property, uam, getEmissionFactor }) {
  const persefoniLocationName = propertyToLocationMappings[property.name];
  return {
    "Organization*": getEntity(persefoniLocationName, usage),
    'Activity Start Date*': formatDateToMMDDYYYY(usage.start_date),
    'Activity End Date*': formatDateToMMDDYYYY(usage.end_date),
    'Emission Factor Set*': getEmissionFactor(usage),
    "Location*": persefoniLocationName,
    "Facility*": locationToFacilityMappings[persefoniLocationName] || persefoniLocationName,
    "Fuel Name*": 'Natural Gas',
    'Fuel Consumed*': usage.total_amount,
    'Fuel Unit*': getUOM(usage.measurement_unit_display_name || uam.measurement_unit_name),
    'Heating Value Basis': /ccf/i.test(usage.measurement_unit_display_name) ? '' : 'Higher Heating Value/Gross Calorific Value',
    'Equipment Type': '',
    'Equipment Name': '',
    'Equipment Serial Number': '',
    'Internal Equipment Identifier': '',
    Comments: [
      uam.meter_num ? `Meter ${uam.meter_num}` : '',
      usage.estimated ? 'Estimated Usage' : '',
      `uamid-${uam.id}`
    ].filter(Boolean).join(' | ')
  };
}

function buildElectricTdLossesRow({ usage, property, uam, getEmissionFactor }) {
  const persefoniLocationName = propertyToLocationMappings[property.name];
  return {
    "Organization*": getEntity(persefoniLocationName, usage),
    'Activity Start Date*': formatDateToMMDDYYYY(usage.start_date),
    'Activity End Date*': formatDateToMMDDYYYY(usage.end_date),
    "Location*": persefoniLocationName,
    "Facility*": locationToFacilityMappings[persefoniLocationName] || persefoniLocationName,
    'Energy Used*': usage.total_amount,
    'Energy Used UOM*': getUOM(usage.measurement_unit_display_name || uam.measurement_unit_name),
    'Emission Factor Set (Upstream)*': getEmissionFactor(usage),
    'Emission Factor Set (Combustion)*': getElectricTdLossesCombustionEmissionFactorString(usage),
    Comments: [
      uam.meter_num ? `Meter ${uam.meter_num}` : '',
      usage.estimated ? 'Estimated Usage' : '',
      `uamid-${uam.id}`
    ].filter(Boolean).join(' | ')
  };
}

function buildMarketBasedElectricRow({ usage, property, uam, getEmissionFactor }) {
  const persefoniLocationName = propertyToLocationMappings[property.name];
  if (property.country == "CA") getEmissionFactor = getCanadianElectricEmissionFactorString;
  return {
    "Entity*": getEntity(persefoniLocationName, usage),
    'Activity Start Date*': formatDateToMMDDYYYY(usage.start_date),
    'Activity End Date*': formatDateToMMDDYYYY(usage.end_date),
    'Energy Used*': usage.total_amount,
    'Energy UOM*': getUOM(usage.measurement_unit_display_name || uam.measurement_unit_name),
    'Emission Factor Set': getEmissionFactor(usage),
    'Contract Details': "",
    "Facility*": locationToFacilityMappings[persefoniLocationName] || persefoniLocationName,
    Comments: [
      uam.meter_num ? `Meter ${uam.meter_num}` : '',
      usage.estimated ? 'Estimated Usage' : '',
      `uamid-${uam.id}`
    ].filter(Boolean).join(' | ')
  };
}

function buildUpstreamElectricRow({ usage, property, uam, getEmissionFactor }) {
  const persefoniLocationName = propertyToLocationMappings[property.name];
  return {
    "Organization*": getEntity(persefoniLocationName, usage),
    'Activity Start Date*': formatDateToMMDDYYYY(usage.start_date),
    'Activity End Date*': formatDateToMMDDYYYY(usage.end_date),
    "Location*": persefoniLocationName,
    "Facility*": locationToFacilityMappings[persefoniLocationName] || persefoniLocationName,
    'Energy Used*': usage.total_amount,
    'Energy Used UOM*': getUOM(usage.measurement_unit_display_name || uam.measurement_unit_name),
    'Emission Factor Set': getEmissionFactor(usage),
    Comments: [
      uam.meter_num ? `Meter ${uam.meter_num}` : '',
      usage.estimated ? 'Estimated Usage' : '',
      `uamid-${uam.id}`
    ].filter(Boolean).join(' | ')
  };
}

function buildElectricRow({ usage, property, uam, getEmissionFactor }) {
  const persefoniLocationName = propertyToLocationMappings[property.name];
  if (property.country == "CA") getEmissionFactor = getCanadianElectricEmissionFactorString
  return {
    "Entity*": getEntity(persefoniLocationName, usage),
    'Activity Start Date*': formatDateToMMDDYYYY(usage.start_date),
    'Activity End Date*': formatDateToMMDDYYYY(usage.end_date),
    'Energy Used*': usage.total_amount,
    'Energy UOM*': getUOM(uam.measurement_unit_name),
    'Contract Details': '',
    "Facility*": locationToFacilityMappings[persefoniLocationName] || persefoniLocationName,
    'Emission Factor Set*': getEmissionFactor(usage),
    Comments: [
      uam.meter_num ? `Meter ${uam.meter_num}` : '',
      usage.estimated ? 'Estimated Usage' : '',
      `uam_id-${uam.id}`
    ].filter(Boolean).join(' | ')
  };
}

function getUpstreamGasEmissionFactorString(usage) {
  let year = new Date(usage.end_date).getFullYear();
  if (year == 2026) year = 2025 // use last year's until new emissions factor determined
  if (year == 2020) year = 2021
  return `UK DEFRA - Conversion Factors ${year}`;
}

function getGasEmissionFactorString(usage) {
  let year = new Date(usage.end_date).getFullYear();
  if (year == 2026) year = 2025 // use last year's until new emissions factor determined
  if (year < 2020) year = 2020;
  return `US EPA - Emission Factor Hub ${year}`;
}

function getUpstreamElectricEmissionFactorString(usage) {
  let year = new Date(usage.end_date).getFullYear();
  if (year == 2026) year = 2025 // use last year's until new emissions factor determined
  return year >= 2022 ? `IEA ${year} / UK DEFRA ${year}` : `UK DEFRA - Conversion Factors ${year}`
}

function getElectricTdLossesEmissionFactorString(usage) {
  let year = new Date(usage.end_date).getFullYear();
  if (year == 2026) year = 2025 // use last year's until new emissions factor determined
  
  return year >= 2022 ? `IEA ${year} / UK DEFRA ${year}` : `UK DEFRA - Conversion Factors ${year}`
}

function getElectricTdLossesCombustionEmissionFactorString(usage) {
  let year = new Date(usage.end_date).getFullYear();
  if (year == 2025) year = 2024 // use last year's until new emissions factor determined
  if (year < 2020) year = 2020
  return year <= 2023 ? `IEA International Electricity Factors (${year})` : `IEA International Electricity Factors ${year} (${year-2} Grid Year)`
}

function getMarketBasedElectricEmissionFactorString(usage) {
  let year = new Date(usage.end_date).getFullYear();
  if (year == 2026) year = 2025 // use last year's until new emissions factor determined
  if (year < 2020) year = 2020
  return year <= 2023 ? `IEA International Electricity Factors (${year})` : `IEA International Electricity Factors ${year} (${year-2} Grid Year)`
}

function getElectricEmissionFactorString(usage) {
  let year = new Date(usage.end_date).getFullYear();
  if (year == 2026) year = 2025 // use last year's until new emissions factor determined
  let emissionsFactorYear = year - 2
  if (emissionsFactorYear === 2017) emissionsFactorYear = 2018;
  const emissionFactor = `US EPA - eGRID ${emissionsFactorYear} Sub Region`;
  return year >= 2024 ? `${emissionFactor} (Publication Year ${year})` : emissionFactor;
}

function getCanadianElectricEmissionFactorString(usage) {
  let year = new Date(usage.end_date).getFullYear();
  if (year == 2026) year = 2025 // use last year's until new emissions factor determined
  let emissionsFactorYear = year - 2
  if (emissionsFactorYear === 2017) emissionsFactorYear = 2018;
  const emissionFactor = `Canada ${year} NIR - Consumption Factors (${emissionsFactorYear} grid year - preliminary)`;
  return emissionFactor;
}

async function buildMarvinGasCSV(options = {}) {
  await buildMarvinCSV({
    options,
    energyTypeId: 2,
    buildRow: buildGasRow,
    getEmissionFactor: getGasEmissionFactorString,
    fileNamePrefix: 'persefoni_export_marvin_gas_all_properties', 
    logNotFoundProps: true,
    exportType: "Persefoni CSV"
  });
}

async function buildMarvinElectricCSV(options = {}) {
  await buildMarvinCSV({
    options,
    energyTypeId: 1,
    buildRow: buildElectricRow,
    getEmissionFactor: getElectricEmissionFactorString,
    fileNamePrefix: 'persefoni_export_marvin_electric_all_properties',
    exportType: "Persefoni CSV"
  });
}

async function buildMarvinElectricTdLossesCSV(options = {}) {
  await buildMarvinCSV({
    options,
    energyTypeId: 1,
    buildRow: buildElectricTdLossesRow,
    getEmissionFactor: getElectricTdLossesEmissionFactorString,
    fileNamePrefix: 'persefoni_export_marvin_electric_td_losses_all_properties',
    logNotFoundProps: true,
    exportType: "Electric TD Losses",
    cutoffDate: getFirstDayOfCurrentYear()
  });
}

async function buildMarvinUpstreamElectricCSV(options = {}) {
  await buildMarvinCSV({
    options,
    energyTypeId: 1,
    buildRow: buildUpstreamElectricRow,
    getEmissionFactor: getUpstreamElectricEmissionFactorString,
    fileNamePrefix: 'persefoni_export_marvin_upstream_electric_all_properties',
    exportType: "Upstream Electric",
    cutoffDate: getFirstDayOfCurrentYear()
  });
}

async function buildMarvinMarketBasedElectricCSV(options = {}) {
  await buildMarvinCSV({
    options,
    energyTypeId: 1,
    buildRow: buildMarketBasedElectricRow,
    getEmissionFactor: getElectricEmissionFactorString,
    fileNamePrefix: 'persefoni_export_marvin_market_based_electric_all_properties',
    logNotFoundProps: true,
    exportType: "Market Based Electric",
    cutoffDate: getFirstDayOfCurrentYear()
  });
}

async function buildMarvinUpstreamGasCSV(options = {}) {
  await buildMarvinCSV({
    options,
    energyTypeId: 2,
    buildRow: buildUpstreamGasRow,
    getEmissionFactor: getUpstreamGasEmissionFactorString,
    fileNamePrefix: 'persefoni_export_marvin_upstream_gas_all_properties',
    exportType: "Upstream Gas",
    cutoffDate: getFirstDayOfCurrentYear()
  });
}

const doAll = async (options) => {
  await buildMarvinGasCSV(options);
  await buildMarvinElectricCSV(options);
  await buildMarvinElectricTdLossesCSV(options);
  await buildMarvinMarketBasedElectricCSV(options);
  await buildMarvinUpstreamGasCSV(options);
  await buildMarvinUpstreamElectricCSV(options);
};

module.exports = {
  buildMarvinGasCSV,
  buildMarvinElectricCSV,
  doAll,
  buildMarvinElectricTdLossesCSV,
  buildMarvinMarketBasedElectricCSV,
  buildMarvinUpstreamGasCSV,
  buildMarvinUpstreamElectricCSV
};
