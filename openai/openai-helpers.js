const { encoding_for_model } = require("tiktoken");

function getTokenLength(str, model="gpt-4-turbo-preview") {
  if (!str) return 0
	const encoding = encoding_for_model(model);
	const tokens = encoding.encode(str);
	return tokens.length
}

const convertDbDataToGptReturnData = gptBill => {
	console.log("About to convert gptBill from DB:", gptBill)
	const simplifiedCharges = gptBill.charges.map((charge) => ({
		meter_num: charge.meter_num,
		start: charge.start_date ? charge.start_date.toISOString().slice(0, 10) : null,
		end: charge.end_date ? charge.end_date.toISOString().slice(0, 10) : null,
		description: charge.description,
		amount: charge.amount,
	}));

	const simplifiedUsages = gptBill.usages.map((usage) => ({
		meter_num: usage.meter_num,
		start: usage.start_date ? usage.start_date.toISOString().slice(0, 10) : null,
		end: usage.end_date ? usage.end_date.toISOString().slice(0, 10) : null,
		description: usage.description,
		amount: usage.amount,
		estimated: usage.estimated,
		measurement_unit: usage.measurement_unit,
	}));

	const simplifiedResponse = {
		meters: gptBill.meters || [],
		total_cost: gptBill.total_cost,
		start_date: gptBill.start_date ? gptBill.start_date.toISOString().slice(0, 10) : null,
		end_date: gptBill.end_date ? gptBill.end_date.toISOString().slice(0, 10) : null,
		prompt_response: gptBill.response,
		charges: simplifiedCharges,
		usages: simplifiedUsages,
	};

	console.log("Simplified GPT Bill", simplifiedResponse)

	return simplifiedResponse
}

module.exports = {
  getTokenLength,
	convertDbDataToGptReturnData
}