
const energyUnitMap = {
  // Electricity units
  'kWh': 'kWh',
  'KWh': 'kWh', // Normalize case
  'MWh': 'MWH',
  'kW': 'kW',

  // Gas and thermal units
  'MMBtu': 'MMBTU',
  'Therms': 'therms',
  'Kbtu': 'MBTU',
  'CCF': 'ccf',
  'KCF': 'kcf',
  'CF': 'CF',
  'MMCF': 'MCF',
  "Gigajoules": "giga_joules",

  // Water and liquid units
  'Gallons': 'gallons',
  'IGallons': 'gallons', // Imperial gallons
  'KGallons': 'KGAL',
  'CGallons': 'CGAL',
  'Liters': 'l',
  'CCM': 'cubic_meters', // Cubic centimeters, mapped to cubic meters
  'Cubic Meters': 'cubic_meters',

  // Weight units
  'Lbs': 'lbs',
  'KLbs': 'klbs',
  'MLbs': 'mlbs',
  'Tons': 'tons',

  // Cooling units
  'Ton Hours': 'ton_hour',
  'Ton-Hrs/Day': 'ton_hour', // Ignore daily rate

  // Waste and custom units
  'Cu. Yd.': 'cubic_yard',
};

const serviceTypeMap = {
  CHILLED_WATER_ABSORPTION_CHILLER: 'other_service_type',
  CHILLED_WATER_ELECTRIC_DRIVEN_CHILLER: 'other_service_type',
  CHILLED_WATER_ENGINE_DRIVEN_CHILLER: 'other_service_type',
  CHILLED_WATER_OTHER: 'other_service_type',
  DIESEL: 'other_service_type',
  ELECTRIC: 'electric',
  FIRELINE: 'water',
  FUEL_OIL_1: 'other_service_type',
  FUEL_OIL_2: 'other_service_type',
  FUEL_OIL_4: 'other_service_type',
  FUEL_OIL_5_6: 'other_service_type',
  GAS: 'natural_gas',
  GASOLINE: 'other_service_type',
  HOT_WATER: 'water',
  IRRIGATION_WATER: 'irrigation',
  LIGHTING: 'lighting',
  ORGANICS: 'sanitation',
  POTABLE_WATER: 'water',
  PROPANE: 'other_service_type',
  RECYCLING: 'sanitation',
  SEWER_WATER: 'sewer',
  SOLAR: 'electric',
  STEAM: 'steam',
  STORM_WATER: 'water',
  TOWER_WATER: 'water',
  WASTE: 'sanitation',
};

module.exports = {
  serviceTypeMap,
  energyUnitMap
}