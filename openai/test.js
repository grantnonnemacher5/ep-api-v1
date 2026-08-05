require("dotenv").config()

const Authorization = `Bearer ${process.env.OPENAI_API_KEY}`

const { Configuration, OpenAIApi } = require("openai");

const reports = require("../reports/reports")

const util = require('util')


const db = require("../data/db-config")

async function main() {
    try {

        const configuration = new Configuration({
            organization: "org-0zWSNx5DNq5rbo2uppfNJSsq",
            apiKey: process.env.OPENAI_API_KEY,
        });
        const openai = new OpenAIApi(configuration);

        // const response = await openai.listEngines();
        // const response = await openai.createCompletion({
        //     model: "text-davinci-003",
        //     prompt: "Tell me some charming friendly words that rhyme with the name bert.",
        //     max_tokens: 2000,
        //     temperature: 0,
        //     echo: true
        // });
        const response = await openai.createChatCompletion({
            model: "gpt-4",
            messages: [{role: "user", content: "Tell me some charming friendly words that rhyme with the name bert."}],
            max_tokens: 2000,
            temperature: 0
        });
          
        console.log(util.inspect(response, {showHidden: false, depth: null, colors: true}))

        console.log(response.data.choices[0])

        return response.data.choices[0]

    } catch(e) {console.log(e.response)}
}
    

main()