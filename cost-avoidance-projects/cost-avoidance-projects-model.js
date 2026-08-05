const axiosAuth = require("../rails-api-helpers/axiosAuth")
const db = require("../data/db-config")
const querystring = require('querystring');
const _ = require('lodash');

const findById = async (id, params={}) => {
  const queryString = querystring.stringify(params);
  const response = await axiosAuth().get(`/cost_avoidance_projects/${id}?${queryString}`);
  return response.data;
}

const getChartData = async (projectId, params={}) => {
  console.log("Getting chart data for project", projectId, params)
  const project = await db("cost_avoidance_projects").where({id: projectId}).first()
  const property = await db("properties").where({id: project.property_id}).first()
  const caResponse = await findById(projectId, params)

  const energyUnit = caResponse.cost_avoidance.energy_unit
  const savingsRangeMonths = caResponse.cost_avoidance.savings_range_months

  const labels = savingsRangeMonths.map(entry => {
    const date = new Date(entry.month);
    return `${date.getMonth() + 1}/${date.getFullYear()}`;
  });

  const baselineUsageData = savingsRangeMonths.map(entry => params.wn ? entry.wn_baseline_usage : entry.baseline_usage);
  const actualUsageData = savingsRangeMonths.map(entry => entry.actual_usage);
  const targetUsageData = savingsRangeMonths.map(entry => params.wn ? entry.wn_target_usage : entry.target_usage);

  const datasets = [
    {
      label: 'Baseline',
      data: baselineUsageData,
      fill: 'origin',
      backgroundColor: "rgba(128, 128, 128, 0.2)",
      borderColor: 'rgb(128, 128, 128)',
      tension: 0
    },
    {
      label: 'Actual',
      data: actualUsageData,
      fill: 'origin',
      backgroundColor: "rgba(173, 216, 230, 0.4)",
      borderColor: 'rgb(173, 216, 230)',
      tension: 0
    },
    {
      label: 'Target',
      data: targetUsageData,
      fill: false,
      borderColor: 'rgb(255, 22, 22)',
      tension: 0
    }
  ];

  const targetIsEqualToBaseline = _.isEqual(
    datasets[0].data.map(n => n.toFixed(0)), 
    datasets[2].data.map(n => n.toFixed(0))
  );
  if (targetIsEqualToBaseline) {
    datasets.pop()
  } else {
    console.log("Datasets do not match")
    console.log("Baseline", datasets[0].data)
    console.log("Target", datasets[2].data)
  }

  const options = {
    scales: {
      x: {
        title: {
          display: false,
          text: 'Month',
          font: {
            size: 18 // Increased font size for x-axis ticks
          }
        },
        ticks: {
          font: {
            size: 18 // Increased font size for x-axis ticks
          },
          maxTicksLimit: 12
        }
      },
      y: {
        title: {
          display: true,
          text: `Usage (${energyUnit})`,
          font: {
            size: 18 // Increased font size for x-axis ticks
          }
        }
      }
    },
    plugins: {
      legend: {
        position: 'bottom',
        align: 'start',
        labels: {
          font: {
            size: 18 // Increased font size for legend
          }
        }
      }
    }
  };

  return {
    datasets,
    labels,
    type: 'line',
    options,
  };
}

module.exports = {
  findById,
  getChartData
}