const propertyToLocationMappings = {
  "*static* Enfield Fenestration Office 1": "Enfield Fenestration Office 1", // This is static & maybe doesn't match
  "Grafton Fenestration Manufacturing Plant": "Grafton Fenestration Manufacturing Plant",
  "Roanoke Fenestration Manufacturing Plant": "Roanoke Fenestration Manufacturing Plant",
  "Salem Marvin Composites Manufacturing Plant": "Salem Marvin Composites Manufacturing Plant",
  "Delray SIW R & D Ste 109": "Delray SIW R & D Ste 109 - inactive",
  "Delray SIW R & D Ste 109 (Inactive)": "Delray SIW R & D Ste 109 - inactive",
  "*static* Delray SIW R & D Ste 109": "Delray SIW R & D Ste 109 - inactive",
  "Delray SIW Warehouse Ste 116 (Inactive)": "Delray SIW Warehouse Ste 116 - inactive",
  "Delray SIW Warehouse": "Delray SIW Warehouse - inactive",
  "Delray SIW Warehouse (Inactive)": "Delray SIW Warehouse - inactive",
  "*static* Delray SIW Warehouse": "Delray SIW Warehouse - inactive",
  "*static* Enfield Enterprise Distribution Center": "Enfield Enterprise Distribution Center - inactive",
  "Warroad Logistics Truck Garage": "Warroad Logistics Truck Garage",
  "Columbus Infinity Warehouse": "Columbus Infinity Warehouse",
  "Ripley Fenestration Manufacturing Plant & Lumber Shed": "Ripley Fenestration Manufacturing Plant",
  "*static* Ripley Fenestration Warehouse (Inactive)": "Ripley Fenestration Warehouse - inactive",
  "Warroad Fenestration Manufacturing Plant": "Warroad Fenestration Manufacturing Plant",
  "West Palm Beach SIW Manufacturing Plant 1": "West Palm Beach SIW Manufacturing Plant 1",
  "West Palm Beach SIW Manufacturing Suite 113": "West Palm Beach SIW Manufacturing Suite 113",
  "*static* West Palm Beach SIW Warehouse": "West Palm Beach SIW Office Suite 115 - inactive", 
  "West Palm Beach SIW Office": "West Palm Beach SIW Office Suite 115",
  "Baker Fenestration Wood Processing Plant": "Baker Fenestration Wood Processing Plant",
  "Warroad Enterprise Corporate Office - COB": "Warroad Enterprise Corporate Office",
  "Eagan Enterprise Office": "Eagan Enterprise Office",
  "Fargo Marvin Composites East Warehouse": "Fargo Marvin Composites East Warehouse",
  "Fargo Marvin Composites Manufacturing Plant": "Fargo Marvin Composites Manufacturing Plant",
  "Warroad Enterprise Aviation Office and Hangars": "Warroad Enterprise Aviation Office and Hangars",
  "Warroad Home Center": "Warroad Home Center & Lumber Yard",
  "Denver Trustile Warehouse Center": "Denver TruStile Warehouse",
  "Denver Trustile Warehouse": "Denver TruStile Warehouse",
  "Denver TruStile Warehouse": "Denver TruStile Warehouse",
  "Warroad Marvin Visitor's Center": "Warroad Marvin Visitor's Center",
  "Denver Trustile Manufacturing Plant": "Denver TruStile Manufacturing Plant",
  "West Fargo Logistics Distribution Center": "West Fargo Logistics Distribution Center",
  "West Fargo S. Fenestration Manufacturing Plant": "West Fargo S. Fenestration Manufacturing Plant",
  "West Fargo N. Fenestration Manufacturing Plant": "West Fargo N. Fenestration Manufacturing Plant",
  "Fargo Fenestration Manufacturing Plant": "Fargo Fenestration Manufacturing Plant",
  "West Fargo R&D Center": "West Fargo R&D Center",
  "Fargo Logistics Truck Garage": "Fargo Logistics Truck Garage",
  "Northwood TruStile Manufacturing Plant": "Northwood TruStile Manufacturing Plant",
  "Fargo Fenestration Modern West Manufacturing": "Fargo Fenestration Modern West Manufacturing",
  "Austin Marvin Replacement Warehouse 2": "Austin Marvin Replacement Warehouse 2",
  "*static* Houston Marvin Replacement Retail (Inactive)": "Houston Marvin Replacement Retail - inactive",
  "Dallas/Grand Prairie Marvin Replacement Warehouse 1205": "Dallas/Grand Prairie Marvin Replacement Warehouse 1205",
  "Dallas/Grand Prairie Marvin Replacement Warehouse 1207": "Dallas/Grand Prairie Marvin Replacement Warehouse 1207",
  "Seattle/Kent Marvin Replacement Warehouse": "Seattle/Kent Marvin Replacement Warehouse",
  "Durham/Raleigh Marvin Replacement Warehouse": "Durham/Raleigh Marvin Replacement Warehouse",
  "Columbus Infinity Warehouse": "Columbus Infinity Warehouse",
  "Portland Replacement Warehouse": "Portland Marvin Replacement Warehouse",
  "Fargo Fenestration Modern East Manufacturing": "Fargo Fenestration Modern East Manufacturing",
  "Charlotte Replacement Warehouse": "Charlotte Marvin Replacement Warehouse",
  "Charlotte Marvin Replacement Warehouse": "Charlotte Marvin Replacement Warehouse",
  "Boston/Acton Marvin Replacement Warehouse": "Boston/Acton Marvin Replacement Warehouse",
  "Ronkonkoma Marvin Replacement Warehouse": "Ronkonkoma Marvin Replacement Warehouse",
  "Norristown Marvin Replacement Warehouse (Inactive)": "Norristown Marvin Replacement Warehouse - inactive",
  "Englewood Marvin Replacement Warehouse": "Englewood Marvin Replacement Warehouse",
  "Cincinnati/Sharonville Infinity Warehouse": "Cincinnati/Sharonville Infinity Warehouse", 
  "Reno Logistics Distribution Center": "Reno Logistics Distribution Center",
  "Portland Marvin Replacement Warehouse": "Portland Marvin Replacement Warehouse",
  "Toronto/Mississauga Canada Warehouse": "Toronto/Mississauga Canada Warehouse",
  "*static* Vancouver/Burnaby Canada Warehouse (Inactive)": "Vancouver/Burnaby Canada Warehouse - inactive",
  // "Willow Grove Marvin Replacement Warehouse" : "Willow Grove Marvin Replacement Warehouse",
  "Vancouver Canada Warehouse": "Vancouver Canada Warehouse",
  "Toledo Infinity Warehouse":  "Toledo Infinity Warehouse",
  // "Kansas City Fenestration Manufacturing Plant": "Kansas City Fenestration Manufacturing Plant",
  // 'Brewster Marvin Replacement Warehouse': 'Brewster Marvin Replacement Warehouse',
  // "Windsor Logistics Distribution Center": "Windsor Logistics Distribution Center"
}

const locationToFacilityMappings = {
  "Ripley Fenestration Manufacturing Plant": "Ripley Fenestration Manufacturing Plant & Lumber Shed"
}

function getEntity(inputString, usage) {
  if (inputString === "West Fargo Logistics Distribution Center" && new Date(usage.end_date) < new Date(2023, 0, 1)) {
    return "Fenestration Manufacturing";
  } else if (inputString === "West Fargo Logistics Distribution Center") {
    return "Logistics";
  }

  const entityMappings = {
    "Canadian Distribution": /canadian distribution/i,
    "Fenestration Manufacturing": /ripley manufacturing|enfield enterprise distribution|Delray SIW R & D|Delray SIW Warehouse|Fenestration|atlas manufacturing|SIW Manufacturing Plant 1|SIW Office Suite 113|manufacturing suite 115/i,
    "Logistics": /logistics/i,
    "Enterprise/Corporate": /enterprise|corporate|visitor's|warroad home center/i,
    "Marvin Composites": /Composites/i,
    "Marvin Replacement & Infinity Retail": /replacement|infinity/i,
    "TruStile": /trustile/i,
    "Marvin": /\w/i,
  };

  for (const [key, regex] of Object.entries(entityMappings)) {
    if (regex.test(inputString)) {
      return key;
    }
  }
  return null; // Return null if no match is found
}

function getUOM(inputString) {
  const UOMMappings = {
    "thm - therm": /therm/i,
    "kWh - kWh": /kwh/i,
    "CCF - centum cubic feet": /ccf/i,
    "MMBtu - mmBtu": /mmbtu/i,
    "m3 - cubic metre": /CUBIC METERS/i,
    "GJ - gigajoule": /gigajoule|gj/i
  };

  for (const [key, regex] of Object.entries(UOMMappings)) {
    if (regex.test(inputString)) {
      return key;
    }
  }
  return null; // Return null if no match is found
}
module.exports = {
  propertyToLocationMappings,
  getUOM,
  getEntity,
  locationToFacilityMappings
}