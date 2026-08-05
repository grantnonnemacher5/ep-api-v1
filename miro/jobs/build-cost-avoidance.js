const {Board} = require("../api/client")
const MiroCostAvoidanceBuilder = require("../reports/cost-avoidance/builder")
const {findById} = require("../../cost-avoidance-projects/cost-avoidance-projects-model")
const { getSignedLink } = require("../../s3/client")
const db = require("../../data/db-config")

const main = async (projectId, options={}) => {
  try {
    let frames = []
    const avoidance_reports = []
    const brandColor = options.brandColor || "#fb8c00"

    let {project, property, cost_avoidance}  = await findById(projectId)
    property = property.property
    property.address = property.address.address
    property.weather_station = property.weather_station.weather_station

    avoidance_reports.push({
      energy_type_id: null,
      cost_avoidance
    })
    const company = await db("companies").where({id: property.company_id}).whereNotNull("logo_file_name").first()

    const c1Company = await db("companies").where({c1_company_id: property.company_id}).whereNotNull("logo_file_name").first()
    let logoS3Key;
    let logoFileName;

    if (c1Company) {
      const extension = `.${c1Company.logo_file_name.split(".").pop()}`
      logoS3Key = `/company_logos/${c1Company.id}${extension}`
    }
    else if (company) {
      const extension = `.${company.logo_file_name.split(".").pop()}`
      logoS3Key = `/company_logos/${company.id}${extension}`
    }

    const logoUrl = options.logoUrl || (logoS3Key ? await getSignedLink(logoS3Key) : "https://d2t73b64o83fzh.cloudfront.net/images/logo.png")

    const energy_type_ids = [...new Set([property.heating_energy_type_id, property.cooling_energy_type_id])]
    console.log(energy_type_ids)
    for (let energy_type_id of energy_type_ids) {
      const {cost_avoidance, property, project, energy_type} = await findById(projectId, { energy_type_id })
      avoidance_reports.push({
        energy_type_id,
        cost_avoidance,
        property,
        project,
        energy_type
      })
    }

    avoidance_reports[0].cost_avoidance.wn_co2_avoidance = avoidance_reports.slice(1).reduce((acc, avoidanceReport) => acc + (avoidanceReport.cost_avoidance.wn_co2_avoidance || 0), 0)
    for (savingsRangeMonth of avoidance_reports[0].cost_avoidance.savings_range_months) {
      savingsRangeMonth.wn_co2_avoidance = avoidance_reports.slice(1).reduce((acc, avoidanceReport) => {
        const foundSrm = avoidanceReport.cost_avoidance.savings_range_months.find(srm => srm.month == savingsRangeMonth.month)

        return foundSrm.wn_co2_avoidance + acc
      }, 0)
    }

    const currentDate = new Date().toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' });
    const board = await Board.create({name: `${property.name.slice(0,30)} -  Cost Avoidance ${currentDate}`, policy: {sharingPolicy: {organizationAccess: "edit"}}})

    const builderParams = {
      board, 
      project, 
      property,
      avoidance_reports,
      frames,
      brandColor,
      logoUrl
    }

    const fs = require('fs');
    fs.writeFileSync('builderParams.json', JSON.stringify(builderParams, null, 2));
    await MiroCostAvoidanceBuilder.buildTitlePage(builderParams)
    await MiroCostAvoidanceBuilder.buildMethodologyPage(builderParams)

    for (let avoidance_report of avoidance_reports) {
      await MiroCostAvoidanceBuilder.buildChartPage({...builderParams, avoidance_report}) // billed
      await MiroCostAvoidanceBuilder.buildDataPages({...builderParams, avoidance_report}) // billed
    }
    // await MiroCostAvoidanceBuilder.buildWnExplainer({...builderParams})
    // for (let avoidance_report of avoidance_reports) {
    //   await MiroCostAvoidanceBuilder.buildChartPage({...builderParams, avoidance_report, wn:true}) // WN
    //   await MiroCostAvoidanceBuilder.buildDataPages({...builderParams, avoidance_report, wn:true}) // WN
    // }

  } catch (error) {
    console.error('Error creating board content:', error);
  }
}

module.exports = main;