require("dotenv").config()
const fs = require('fs').promises;
const path = require('path')
const {formatDateToYYYYMMDD} = require("./helpers/dateHelpers")
const axios = require("axios")
const db = require("./data/db-config")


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

    // Navigate to the login page

    // for each set of creds
    // const accounts =    await db("utility_accounts").
    //                             whereNotNull("online_access_username").
    //                             andWhere({status: 'Active', utility_company_id: 44}).
    //                             distinct('online_access_username', 'online_access_password')

    const accounts = [
        {
          online_access_username: 'StorerServices',
          online_access_password: 'Storer11'
        },
        {
          online_access_username: 'EPNatch2',
          online_access_password: 'EnergyPrint1'
        },
        {
          online_access_username: 'EPDenton',
          online_access_password: 'EnergyPrint1'
        },
        {
          online_access_username: 'EPDenton2',
          online_access_password: 'EnergyPrint1'
        },
        {
          online_access_username: 'mcourson',
          online_access_password: 'bigred2477'
        },
        // {
        //   online_access_username: 'fr5300',
        //   online_access_password: 'pobox2025'
        // },
        {
          online_access_username: 'EPGoldonna',
          online_access_password: 'EnergyPrint1'
        },
        {
          online_access_username: 'accountspayable@txwes.edu',
          online_access_password: 'TexasWes#22'
        }
      ]

    for (let i in accounts) {
        let account = accounts[i]
        let {online_access_username, online_access_password} = account
        console.log("Starting to scrape login: ", online_access_username)


        await page.goto('https://www.atmosenergy.com/accountcenter/logon/login.html');

        await page.type('#username', online_access_username); 
        await page.type('#password', online_access_password); 
        const navigationPromise = page.waitForNavigation({timeout: 300000});

        await page.click('#authenticate_button_Login'); 
        console.log("logging in")
        await navigationPromise;

        console.log("looking for accountLinks...")
        const accountLinks = await page.$$eval("a.btnCommon.btnCompact", anchors => {
            return [...new Set(anchors.map(anchor => anchor.href).filter(href => /singleAccount/.test(href)))];
        });

        console.log(accountLinks)

        if (!accountLinks.length) {
            accountLinks.push(page.url())
        }

        for (let i = 0 ; i < accountLinks.length ; i++) {
            const billLinkTitle = 'View All Bills'; 
            
            accountLink = accountLinks[i]
            const params = new URLSearchParams(new URL(accountLink).search);
            const acctNum = params.get('accountNumber');

            let accountNavigationPromise = page.waitForNavigation();
            await page.goto(accountLink)
            await accountNavigationPromise;
            let billNavigationPromise = page.waitForNavigation()
            await page.click(`a[title="${billLinkTitle}"`)
            await billNavigationPromise;
            
            const pdfLinks = await page.$$(".viewPdf a");
            
            if (pdfLinks[0]) {

                const dueDate = await page.evaluate(() => {
                    const aTag = document.querySelector('.viewPdf a');
                    if (aTag) {
                        
                        const firstTd = aTag.closest('tr').children[0];
                        return firstTd.textContent;
                    }
                });
                
                await sleep(2000)
                await pdfLinks[0].click()
                await sleep(5000)
                const newFileName = `pdfs/atmos/AtmosEnergy-${acctNum || online_access_username}-${formatDateToYYYYMMDD(dueDate)}.pdf`
                try {
                  await fs.rename("pdfs/my.pdf", newFileName)
                } catch(e) {
                  console.log("file not found for ", acctNum)
                }
            }


            
            await sleep(4000)
        }
        const logoutPromise = page.waitForNavigation();
        page.click(".logoutBtn a")
        await logoutPromise;
        sleep (5000)
    }

    // Close the browser when you're done
    console.log("closing browser... ")
    await browser.close();
}



main()
