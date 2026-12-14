// Run against the fixture Vite server only. Screenshots go to a new directory.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(7000);
    fs.mkdirSync('artifacts', {recursive:true});
    process.chdir(fs.mkdtempSync('artifacts/browser-'));
    for (const name of ['policy-flow','policy-management']) {
      const file = path.join(__dirname,'../tests/browser',name+'.js');
      const run = require('node:vm').runInThisContext(fs.readFileSync(file,'utf8'),{filename:file});
      try { console.log(name,await run(page)); }
      catch (error) {
        console.error(page.__checkgo?.errors, (await page.locator('body').innerText()).slice(0,450));
        throw error;
      }
    }
  } finally { await browser.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });
