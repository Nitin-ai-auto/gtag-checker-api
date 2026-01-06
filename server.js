const express = require('express');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');

puppeteer.use(StealthPlugin());

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Health check endpoint
app.get('/', (req, res) => {
  res.json({ status: 'Gtag Checker API is running!' });
});

// Main endpoint to check gtag
app.post('/check-gtag', async (req, res) => {
  const { url } = req.body;
  
  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  console.log(`Checking: ${url}`);
  
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--disable-dev-shm-usage'
      ]
    });

    const page = await browser.newPage();
    
    await page.setViewport({ width: 1920, height: 1080 });
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

    await page.goto(url, { 
      waitUntil: 'networkidle2', 
      timeout: 30000 
    });
    
    // Wait for Cloudflare check
await new Promise(resolve => setTimeout(resolve, 3000));    
    // Check for gtag
    const gtagCheck = await page.evaluate(() => {
      const hasGtagFunction = typeof window.gtag === 'function';
      
      const gtagScripts = Array.from(document.scripts).filter(script => 
        script.src.includes('googletagmanager.com/gtag/js') ||
        script.innerHTML.includes('gtag(') ||
        script.innerHTML.includes('Google Tag Manager')
      );
      
      let gaIds = [];
   Array.from(document.scripts).forEach(script => {
     const matches = script.innerHTML.match(/G-[A-Z0-9]+|GTM-[A-Z0-9]+/g);
     if (matches) gaIds = [...gaIds, ...matches];
   });
      
      return {
        hasGtagFunction,
        gtagScriptCount: gtagScripts.length,
        gaIds: [...new Set(gaIds)],
        isPresent: hasGtagFunction || gtagScripts.length > 0
      };
    });
    
    await browser.close();
    
    res.json({
      url,
      gtag_present: gtagCheck.isPresent ? 'Yes' : 'No',
      ga_ids: gtagCheck.gaIds.join(', '),
      status: 'Success',
      checked_date: new Date().toISOString()
    });
    
  } catch (error) {
    if (browser) await browser.close();
    
    console.error(`Error checking ${url}:`, error.message);
    
    res.json({
      url,
      gtag_present: 'Error',
      ga_ids: '',
      status: `Error: ${error.message}`,
      checked_date: new Date().toISOString()
    });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Gtag Checker API running on http://localhost:${PORT}`);
  console.log(`Test it: curl http://localhost:${PORT}`);
});