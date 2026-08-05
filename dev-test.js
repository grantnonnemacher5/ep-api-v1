require("dotenv").config()
const fs = require('fs').promises;
const path = require('path')
const {formatDateToYYYYMMDD} = require("./helpers/dateHelpers")
const axios = require("axios")
const db = require("./data/db-config")
const chokidar = require('chokidar');
const fileNames = {}
const puppeteer = require('puppeteer');
function sleep(ms) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }


async function main() {

    const browser = await puppeteer.launch({ 
        headless: false,
        defaultViewport: null,
        userDataDir: "C:\\src\\energyprint\\ep-api-v1\\chrome-data-dir",
        args: ['--profile=Default --user-agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Safari/537.36"']
     }); // headless: false will show the browser UI
    const page = await browser.newPage();

    const creds = {
      username: "dev-test@bogusemail.com",
      password: "Energy1234"
    
    }

    let {username, password} = creds
    console.log("Starting to scrape login: ", username)


    await page.goto('https://qa.energyprint.com/logout');
    await page.goto('https://qa.energyprint.com');

    await page.type('#user_session_base_email', username); 
    await page.type('#user_session_base_password', password); 
    const navigationPromise = page.waitForNavigation({timeout: 300000});

    await page.click('#user_session_submit'); 
    console.log("logging in")
    await navigationPromise;

    const downloadPath = './pdfs/dev-test-output'

    console.log("looking for accountLinks...")
    const accountLinks = await page.$$eval("td a", anchors => {
        return [...new Set(anchors.map(anchor => anchor.href))];
    });

    console.log(accountLinks)

    if (!accountLinks.length) {
        accountLinks.push(page.url())
    }
    const watcher = chokidar.watch("./pdfs", {
      persistent: true,
      ignoreInitial: true,
      depth: 0,
   });
    
    watcher.on('add', async (filePath) => {
      const fileName = path.basename(filePath)
      const newFileName = fileNames[fileName] || "NOT FOUND.pdf"
      console.log(`File downloaded: ${fileName}`);

      if (filePath.includes(".pdf")) {
        await sleep(2000)
        try {
          await fs.rename(filePath, newFileName)
        } catch(e) {
          console.log(e)
        }
      }

    });


    for (let i = 0 ; i < accountLinks.length ; i++) {
        
        accountLink = accountLinks[i]

        let accountNavigationPromise = page.waitForNavigation();
        await page.goto(accountLink)
        await accountNavigationPromise;
        
        // const pdfLinks = await page.$$("td a");
        const rows = await page.$$('tbody > tr');


        


        for (const row of rows) {
          // Extract the date from the first <td>
          const dateTd = await row.$('td:nth-child(1)');
          const dateText = await page.evaluate(td => td.textContent, dateTd);
          console.log(`Date extracted: ${dateText}`);
          const acctNum = accountLink.split("/").pop()
          const newFileName = `./pdfs/dev-test-output/EnergyPrint_${acctNum}_${formatDateToYYYYMMDD(dateText)}.pdf`
  
          // Click the link in the second <td>
          const linkInSecondTd = await row.$('td:nth-child(2) > a');
          const href = await page.evaluate(el => el.getAttribute('href'), linkInSecondTd);
          const fileName = href.split("/").pop()
          fileNames[fileName] = newFileName
          await linkInSecondTd.click();
        }

        
        await sleep(2000)
        await sleep(5000)

        


        
        await sleep(4000)
    }
    sleep (5000)


  // Close the browser when you're done
  console.log("closing browser... ")
  await browser.close();
  process.exit()
}



main()
