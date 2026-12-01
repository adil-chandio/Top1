const puppeteer = require('/home/user/Top1/node_modules/puppeteer');
const fs = require('fs');
(async () => {
  const b = await puppeteer.launch({
    executablePath: '/tmp/chromium', headless: true,
    args: ['--no-sandbox','--disable-setuid-sandbox','--use-gl=angle','--use-angle=swiftshader',
      '--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-zygote',
      '--disable-features=Vulkan','--max-old-space-size=2048'],
  });
  const p = await b.newPage();
  p.on('console', m => console.log('[page]', m.text().slice(0, 400)));
  p.on('pageerror', e => console.log('[ERR]', e.message.slice(0, 600)));
  p.on('requestfailed', r => console.log('[404]', r.url().slice(0,160), r.failure()?.errorText));
  await p.setViewport({ width: 540, height: 960 });
  await p.goto('http://127.0.0.1:8099/projects/kotwal-danda-v14-singularity/page_kotwal.html?w=540&h=960',
    { waitUntil: 'networkidle2', timeout: 120000 });
  try {
    await p.waitForFunction('window.__ready === true', { timeout: 90000 });
  } catch (e) { console.log('[FATAL] __ready never set'); await b.close(); process.exit(1); }
  const gate = await p.evaluate(() => window.preflight([0, 45, 92, 200, 458, 552, 874, 1060, 1150]));
  console.log('GATE', JSON.stringify(gate, null, 1));
  await b.close();
})();
