const db = require("../data/db-config")
const PropertyGroups = require("../property-groups/property-group-model")
const { getPropertyUams } = require("../properties/properties-model")
const { groupBy } = require("../helpers/arrayHelpers")
const { usageFields } = require("../openai/prompts/schema/urjanet-fields")

// Define the usage types
const USAGE_TYPES = {
  CONSUMPTION: 1,
  DEMAND: 2
}

// Define the energy types to include
const VALID_ENERGY_TYPES = ["Electric", "Gas", "Solar", "Propane", "Lighting"]
const ELLIGIBLE_STATUSES = ["Active", "Onboarding"]

const getMostRecentBillWithPortfolioJS = async (propertyGroupIds, options = { aggregation: 'account' }) => {
  const aggregation = options.aggregation || 'account';
  const validAggregations = ['account', 'property', 'portfolio'];
  if (!validAggregations.includes(aggregation)) {
    throw new Error(`Invalid aggregation level: ${aggregation}. Must be one of ${validAggregations.join(', ')}.`);
  }

  const csvBuilder = []

  for (let propertyGroupId of propertyGroupIds) {
    // Get property group
    const propertyGroups = await db("property_groups").where({ id: propertyGroupId })
    if (propertyGroups.length === 0) continue
    
    const propertyGroup = propertyGroups[0]

    if (aggregation === 'portfolio') {
      // Collect all UAMs across all properties in the portfolio
      const properties = await PropertyGroups.getProperties(propertyGroupId)
      const allUams = []
      for (let property of properties) {
        console.log("Doing property", property)
        const uams = await getPropertyUams(property.id)
        const filteredUams = uams.filter(uam => VALID_ENERGY_TYPES.includes(uam.energy_type_display_name))
        allUams.push(...filteredUams)
      }

      if (allUams.length === 0) continue

      // Initialize row for portfolio level (omit Property, Utility, Account Number)
      const row = initializeRow(propertyGroup, null, null)

      // Process energy types
      await processEnergyType(allUams, "Electric", row)
      await processEnergyType(allUams, "Lighting", row)
      await processEnergyType(allUams, "Gas", row)
      await processEnergyType(allUams, "Solar", row)
      await processEnergyType(allUams, "Propane", row)

      // Push cleaned row to csvBuilder
      csvBuilder.push(cleanRow(row))
    } else {
      // Get properties for this property group
      const properties = await PropertyGroups.getProperties(propertyGroupId)
      
      for (let property of properties) {
        console.log("Doing property", property)
        // Get UAMs for this property
        const uams = await getPropertyUams(property.id)
        
        // Group UAMs by utility account ID
        const uamsGroupedByAccountId = groupBy(uams, uam => uam.utility_account_id)

        if (aggregation === 'property') {
          // Collect all filtered UAMs for the property
          const allUams = []
          for (let accountId in uamsGroupedByAccountId) {
            const accountUams = uamsGroupedByAccountId[accountId]
            const filteredUams = accountUams.filter(uam => ELLIGIBLE_STATUSES.includes(uam.status) && VALID_ENERGY_TYPES.includes(uam.energy_type_display_name))
            allUams.push(...filteredUams)
          }

          if (allUams.length === 0) continue

          // Initialize row for property level (omit Utility, Account Number)
          const row = initializeRow(propertyGroup, property, null)

          // Process energy types
          await processEnergyType(allUams, "Electric", row)
          await processEnergyType(allUams, "Lighting", row)
          await processEnergyType(allUams, "Gas", row)
          await processEnergyType(allUams, "Solar", row)
          await processEnergyType(allUams, "Propane", row)

          // Push cleaned row to csvBuilder
          csvBuilder.push(cleanRow(row))
        } else { // 'account'
          for (let accountId in uamsGroupedByAccountId) {
            const accountUams = uamsGroupedByAccountId[accountId]
            
            // Filter to only include valid energy types (Electric, Gas, Solar)
            const filteredUams = accountUams.filter(uam => 
              VALID_ENERGY_TYPES.includes(uam.energy_type_display_name)
            )
            
            if (filteredUams.length === 0) continue
            
            // Initialize row with dynamic property information
            const row = initializeRow(propertyGroup, property, filteredUams[0])
            
            // Process each energy type
            await processEnergyType(filteredUams, "Electric", row)
            await processEnergyType(filteredUams, "Lighting", row)
            await processEnergyType(filteredUams, "Gas", row)
            await processEnergyType(filteredUams, "Solar", row)
            await processEnergyType(filteredUams, "Propane", row)
            
            // Push cleaned row to csvBuilder
            csvBuilder.push(cleanRow(row))
          }
        }
      }
    }
  }

  console.log("csvBuilder", csvBuilder.filter(row => row.Portfolio == 'Cumberland Health'))
  
  return csvBuilder
}

// Initialize a new row with dynamic property information based on aggregation level
const initializeRow = (propertyGroup, property, uam) => {
  const row = {
    Portfolio: propertyGroup.name,
    "Bill Start Date": null,
    "Bill End Date": null,
    "Electric Usage (kWh)": 0,
    "Electric Cost": 0,
    "Gas Usage (Therms)": 0,
    "Gas Cost": 0,
    "Solar kWh": 0,
    "Solar Cost": 0,
    "Propane Usage (Gallons)": 0,
    "Propane Cost": 0,
    processedChargeIds: new Set() // Track processed charge IDs to prevent double-counting
  }

  if (property) {
    row.Property = property.name
  }

  if (uam) {
    row.Utility = uam.utility_company_name
    row["Account Number"] = uam.acct_num
  }

  return row
}

// Clean row by removing internal fields before adding to csvBuilder
const cleanRow = (row) => {
  const { processedChargeIds, ...cleanedRow } = row
  return cleanedRow
}

// Process a specific energy type and update the row
const processEnergyType = async (uams, energyType, row) => {
  console.log("Processing ", energyType)
  const typeUams = uams.filter(uam => uam.energy_type_display_name === energyType)
  
  for (let uam of typeUams) {
    console.log("looking at UAM:", uam)
    const usages = await getMostRecentUsages(uam.id)
    
    if (usages.length === 0) continue
    
    // Update date range if this is the first usage or extends the range
    const latestUsage = usages[usages.length - 1]
    console.log("found latest usage", latestUsage)
    if (!row["Bill End Date"] || latestUsage.end_date > row["Bill End Date"]) {
      row["Bill End Date"] = latestUsage.end_date
    }
    
    if (!row["Bill Start Date"] || latestUsage.start_date < row["Bill Start Date"]) {
      row["Bill Start Date"] = latestUsage.start_date
    }
    
    // Process based on energy type
    switch (energyType) {
      case "Electric":
        await processElectricData(usages, row)
        break
      case "Lighting":
        await processElectricData(usages, row)
        break
      case "Gas":
        await processGasData(usages, row)
        break
      case "Solar":
        await processSolarData(usages, row)
        break
      case "Propane":
        await processPropaneData(usages, row)
        break
        
    }
  }
}

// Get the most recent usages for a UAM (filter to latest end_date)
const getMostRecentUsages = async (utilityAccountMeterId) => {
  // First, find the most recent end_date
  console.log("Getting most recent usage for UAM #", utilityAccountMeterId)
  const latestEndDateResult = await db("utility_usages")
    .select('end_date')
    .where({
      utility_usage_type_id: USAGE_TYPES.CONSUMPTION,
      archived: false,
      utility_account_meter_id: utilityAccountMeterId
    })
    .orderBy('end_date', 'desc')
    .limit(1)

  console.log("latestEndDateResult", latestEndDateResult)
  
  if (latestEndDateResult.length === 0) return []
  
  const latestEndDate = latestEndDateResult[0].end_date
  
  // Get all usages that share this latest end_date
  return await db("utility_usages")
    .where({
      utility_usage_type_id: USAGE_TYPES.CONSUMPTION,
      archived: false,
      utility_account_meter_id: utilityAccountMeterId,
      end_date: latestEndDate
    })
    .orderBy('start_date')
}

// Process electric usage and cost data
const processElectricData = async (usages, row) => {
  console.log("PROCESSING ELECTRIC DATA")
  console.log("Usages:", usages)
  console.log("Row:", row)
  const isTesting = row.Portfolio == 'Cumberland Health'
  // Sum usage amounts
  const totalUsage = usages.reduce((acc, usage) => acc + ((!usage.supply && usage.amount) || 0), 0)
  row["Electric Usage (kWh)"] += totalUsage
  
  // Get corresponding charges for these bill groups
  const billGroupIds = usages.map(u => u.line_item_group_id).filter(Boolean)
  if (billGroupIds.length > 0) {
    const charges = await db("utility_charges")
      .where({archived: false})
      .whereIn("line_item_group_id", billGroupIds)
      .whereIn("utility_account_meter_id", usages.map(u => u.utility_account_meter_id))

    if (isTesting) {
      console.log("ABOUT TO SUM CHARGES")
      console.log(charges)
      console.log("ProcessedChartgeIds...", row.processedChargeIds)
    }
    
    const totalCost = charges.reduce((acc, charge) => {
      if (!row.processedChargeIds.has(charge.id)) {
        row.processedChargeIds.add(charge.id)
        return acc + (charge.amount || 0)
      }
      return acc
    }, 0)
    row["Electric Cost"] += totalCost
  }
}

// Process gas usage and cost data
const processGasData = async (usages, row) => {
  // Convert kBTU to therms (1 therm = 100 kBTU)
  const totalTherms = usages.reduce((acc, usage) => acc + (((!usage.supply && usage.kbtus) || 0) / 100), 0)
  row["Gas Usage (Therms)"] += totalTherms
  
  // Get corresponding charges for these bill groups
  const billGroupIds = usages.map(u => u.line_item_group_id).filter(Boolean)
  if (billGroupIds.length > 0) {
    const charges = await db("utility_charges")
      .where({archived: false})
      .whereIn("line_item_group_id", billGroupIds)
      .whereIn("utility_account_meter_id", usages.map(u => u.utility_account_meter_id))
    
    const totalCost = charges.reduce((acc, charge) => {
      if (!row.processedChargeIds.has(charge.id)) {
        row.processedChargeIds.add(charge.id)
        return acc + (charge.amount || 0)
      }
      return acc
    }, 0)
    row["Gas Cost"] += totalCost
  }
}

// Process solar usage and cost data
const processSolarData = async (usages, row) => {
  // Sum usage amounts for solar generation
  const totalUsage = usages.reduce((acc, usage) => acc + (usage.amount || 0), 0)
  row["Solar kWh"] += totalUsage
  
  // Get corresponding charges/credits for these bill groups
  const billGroupIds = usages.map(u => u.line_item_group_id).filter(Boolean)
  if (billGroupIds.length > 0) {
    const charges = await db("utility_charges")
      .where({archived: false})
      .whereIn("line_item_group_id", billGroupIds)
      .whereIn("utility_account_meter_id", usages.map(u => u.utility_account_meter_id))
    
    const totalCost = charges.reduce((acc, charge) => {
      if (!row.processedChargeIds.has(charge.id)) {
        row.processedChargeIds.add(charge.id)
        return acc + (charge.amount || 0)
      }
      return acc
    }, 0)
    row["Solar Cost"] += totalCost
  }
}

const processPropaneData = async (usages, row) => {
  // Convert kBTU to therms (1 therm = 100 kBTU)
  const totalTherms = usages.reduce((acc, usage) => acc + (((!usage.supply && usage.kbtus) || 0) / 91.500), 0)
  row["Propane Usage (Gallons)"] += totalTherms
  
  // Get corresponding charges for these bill groups
  const billGroupIds = usages.map(u => u.line_item_group_id).filter(Boolean)
  if (billGroupIds.length > 0) {
    const charges = await db("utility_charges")
      .where({archived: false})
      .whereIn("line_item_group_id", billGroupIds)
      .whereIn("utility_account_meter_id", usages.map(u => u.utility_account_meter_id))
    
    const totalCost = charges.reduce((acc, charge) => {
      if (!row.processedChargeIds.has(charge.id)) {
        row.processedChargeIds.add(charge.id)
        return acc + (charge.amount || 0)
      }
      return acc
    }, 0)
    row["Propane Cost"] += totalCost
  }
}


module.exports = {
  getMostRecentBillWithPortfolioJS
}