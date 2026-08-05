require ("dotenv").config()
const db = require("../data/db-config")
const mo = require("moment")
const userId = '0058F000000YxDrQAK'


const jsforce = require("jsforce")

const StnryAssetEnrgyUseParams =  "OwnerId, CreatedbyId, StartDate, EndDate, FuelConsumption, Id"
// const StnryAssetEnvrSrcParams =  "Id, Name"

const conn = new jsforce.Connection({
    loginUrl: "https://marvin--netzero.my.salesforce.com",
    version: '54.0'
})

async function convertUsageToStnryAssetEnrgyUse(u, nzp_id) {
    if (!nzp_id) {
        console.log("You must provide a nzp id")
        return
    }
    try {

        const uam = await db("utility_account_meters as uam")
        .join("utility_meters as um", "um.id", "uam.utility_meter_id")
        .where('uam.id', u.utility_account_meter_id)
        .first()

        const nzProperty = await db("netzero_properties").where({netzero_id: nzp_id}).first()
        
        const assetEnergyUse = {
            StartDate: mo(u.start_date).format("YYYY-MM-DD"),
            EndDate: mo(u.end_date).format("YYYY-MM-DD"),
            // OwnerId: userId,
            FuelConsumption: u.amount,
            FuelConsumptionUnit: measurementUnitMap[uam.expected_measurement_unit_id],
            FuelType: energyTypeMap[uam.energy_type_id],
            StnryAssetEnvrSrcId: nzp_id,
            // IsCompanyOwnedAsset: true,
            // assetName-FuelType-StartDate-EndDate
            Name: `${nzProperty.name} - ${energyTypeMap[uam.energy_type_id]} - ${mo(u.start_date).format("MM/DD/YYYY")} - ${mo(u.end_date).format("MM/DD/YYYY")}`
            
        }
        if (uam.energy_type_id == 24) {
            assetEnergyUse.Name = `${nzProperty.name} - Solar - ${mo(u.start_date).format("MM/DD/YYYY")} - ${mo(u.end_date).format("MM/DD/YYYY")}`
            assetEnergyUse.RenewableEnergyType = "SOLAR"
            assetEnergyUse.AllocatedRenewableEnergyInKwh = u.amount
        }
        return assetEnergyUse
    } catch(e) {
        console.log(e)
    }
}
    
    const energyTypeMap = {
        1: "Electricity",
        2: "NaturalGas",
        3: "Steam", 
        6: "Diesel",
        7: "Propane",
        13: "FuelOil",
        14: "FuelOil",
        15: "FuelOil",
        16: "FuelOil",
        24: "Electricity",
        25: "Electricity"
        // CityGas—City Gas
        // Cooling
        // Heat
        // HeavyOil—Heavy Oil
        // LightOil—Light Oil
        // Kerosene
        // LiquidNaturalGasLNG—Liquid Natural Gas (LNG)
        // Refrigerant
    }
    const measurementUnitMap = {
        1: "kWh",
        88: "kWh",
        89: "kWh",
        2: "MWh",
        35: "MWh",
        3: "MMBtu",
        4: "MMBtu",
        12: "MMBtu",
        18: "MMBtu",
        20: "MMBtu",
        23: "MMBtu",
        43: "MMBtu",
        45: "MMBtu",
        47: "MMBtu",
        49: "MMBtu",
        61: "MMBtu",
        63: "MMBtu",
        65: "MMBtu",
        67: "MMBtu",
        5: "ccf",
        28: "ccf",
        31: "ccf",
        33: "ccf",
        37: "ccf",
        90: "ccf",
        6: "Therms",
        15: "Therms",
        19: "Therms",
        22: "Liters",
        27: "Liters",
        21: "UsGallons",
        26: "UsGallons",
        29: "UsGallons",
        32: "UsGallons",
        34: "UsGallons",
        38: "UsGallons",
        // 39: "UsGallons",
        // 40: "UsGallons",
        // 41: "UsGallons",
        // 42: "UsGallons", // kgallons
        44: "UsGallons",
        46: "UsGallons",
        48: "UsGallons",
        50: "UsGallons",
        // 69: "UsGallons",
        // 71: "UsGallons",
        // 73: "UsGallons", // CGallons
        // 80: "UsGallons",
        // 81: "UsGallons",
    // 82: "UsGallons",
    // 83: "UsGallons", //IGallons
    // 92: "UsGallons",
    94: "UsGallons",
    // 95: "UsGallons",
    // 97: "UsGallons",
    55: "GJ",
    56: "m3",
    57: "m3",
    58: "m3",
    59: "m3",
}
// "1000m3"
// "GJ"
// "GWh"
// "Kiloliters"
// "Liters"
// "MJ"
// "MMBtu"
// "MWh"
// "Therms"
// "Tonnes"
// "UkGallons"
// "UsGallons"
// "ccf"
// "kG—kg"
// "kWh"
// "kcal"
// "lbs"
// "longTons"
// "shortTons"

module.exports = {
    measurementUnitMap,
    energyTypeMap,
    convertUsageToStnryAssetEnrgyUse,
    userId
}

    // {
    //     StartDate: '2022-03-04',
    //     EndDate: '2022-04-01',
    //     OwnerId: '0058F000000YxDrQAK',
    //     FuelConsumption: 11.4,
    //     FuelConsumptionUnit: 'kWh',
    //     FuelType: 'Electricity',
    //     StnryAssetEnvrSrcId: '0ph8F000000000FQAQ',
    //     Name: '34830-2022-03-04-2022-04-01'
    //   }
// Complete record
// {
//     attributes: {
//       type: 'StnryAssetEnrgyUse',
//       url: '/services/data/v54.0/sobjects/StnryAssetEnrgyUse/7LK8F0000000001WAA'
//     },
//     Id: '7LK8F0000000001WAA',
//     OwnerId: '0058F000000YrijQAC',
//     IsDeleted: false,
//     Name: 'TEST Electricity 5/1/22 - 5/31/22',
//     CreatedDate: '2022-06-10T16:29:20.000+0000',
//     CreatedById: '0058F000000YrijQAC',
//     LastModifiedDate: '2022-06-10T16:29:20.000+0000',
//     LastModifiedById: '0058F000000YrijQAC',
//     SystemModstamp: '2022-06-10T16:29:20.000+0000',
//     LastViewedDate: null,
//     LastReferencedDate: null,
//     StnryAssetCrbnFtprntId: '0pf8F0000000001QAA',
//     AllocatedRenewableEnergyInKwh: null,
//     CarbonFootprintReportDate: null,
//     DataGapFillingMethodName: null,
//     ElectricityEmissionFactorsId: '0oT8F000000002GUAQ',
//     OtherEmssnFctrId: '0pR8F0000000002UAA',
//     StnryAssetEnvrSrcId: '0ph8F000000000FQAQ',
//     EndDate: '2022-05-31',
//     FinalEnergyConsumption: null,
//     FuelConsumptionInGigajoule: 5.4000000001512,
//     FuelConsumptionInKwh: 1500,
//     FuelConsumptionUnit: 'kWh',
//     FuelConsumption: 1500,
//     FuelType: 'Electricity',
//     IsCompanyOwnedAsset: true,
//     LocBasedElectrFrBiomassInKwh: 0,
//     LocBasedElectrFromCoalInKwh: 1470,
//     LocBasedElectrFromGasInKwh: 15,
//     LocBasedElectrFromHydroInKwh: 0,
//     LocBasedElectrFrNuclearInKwh: 15,
//     LocBasedElectrFromOilInKwh: 0,
//     LocBasedElectrFrOthrFuelInKwh: 0,
//     LocBasedElectrFromSolarInKwh: 0,
//     LocBasedElectrFromWindInKwh: 0,
//     LocBsdElectrFrNonRenewablesKwh: 1500,
//     LocBsdElectrOthrFossilFuelKwh: 0,
//     LocBsdElectrFrGeothermalInKwh: 0,
//     MktBasedElectrFrBiomassInKwh: 0,
//     MktBasedElectrFromCoalInKwh: 1470,
//     MktBasedElectrFromGasInKwh: 15,
//     MktBasedElectrFromHydroInKwh: 0,
//     MktBasedElectrFrNuclearInKwh: 15,
//     MktBasedElectrFromOilInKwh: 0,
//     MktBasedElectrOthrFuelInKwh: 0,
//     MktBasedElectrFromSolarInKwh: 0,
//     MktBasedElectrFromWindInKwh: 0,
//     MktBsdElectrFrNonRenewablesKwh: 1500,
//     MktBsdElectrOthrFossilFuelKwh: 0,
//     MktBsdElectrFrGeothermalInKwh: 0,
//     NormalizedMoElectrCnsmpInKwh: 1451.6129032258063,
//     OccupiedFloorAreaInSqft: 15222,
//     OccupiedFloorAreaUnit: 'sqft',
//     OccupiedFloorArea: 15222,
//     ProposedEnergyConsumption: null,
//     RefrigerantEmssnFctrId: null,
//     RenewableEnergyType: null,
//     PowerUsageEffectiveness: 1,
//     Scope1EmissionsInTco2e: 0,
//     Scope2LocBasedEmssnInTco2e: 1.203975,
//     Scope2MktBasedEmssnInTco2e: 1.203975,
//     StartDate: '2022-05-01',
//     SuplScope1Emissions: null,
//     SuplScope2LocationBasedEmssn: null,
//     SuplScope2MarketBasedEmssn: null,
//     IsSystemGeneratedRecord: false,
//     TotRnwlEnrgyExclHydroInKwh: 0,
//     TotalFloorAreaInSqft: 0,
//     TotalFloorAreaUnit: 'sqft',
//     TotalFloorArea: null,
//     TotalRenewableEnergyInKwh: 0,
//     SupplierId: null,
//     SuplScope3DnstrmEmissions: null,
//     SuplScope3UpstrmEmissions: null,
//     Scope3DnstrmEmissionsInTco2e: 0,
//     Scope3UpstrmEmissionsInTco2e: 0,
//     TotalFuelConsumptionInKwh: 1500,
//     IsRecordLocked: false,
//     IsPueMonthlyRange: false,
//     Ch4EmissionsInKg: 0,
//     Co2EmissionsInKg: 0,
//     N2oEmissionsInKg: 0
//   }