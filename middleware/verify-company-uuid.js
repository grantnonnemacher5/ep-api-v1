const db = require("../data/db-config")

module.exports = async (req, res, next) => {
  console.log(req.params)
  const {uuid} = req.params;

  if (!uuid) {
    return res.status(401).json({message: "Please provide a valid Company uuid"})
  }

  console.log("This is my uuid:", uuid)
  
  const foundCompany = await db("companies").where({uuid}).first();
  
  console.log("foundCompany", foundCompany)
  if (foundCompany) {
    req.company_id = foundCompany.id
    next();
  } else {
    return res.status(401).json({message: "Please provide a valid Company uuid"})
  }
}