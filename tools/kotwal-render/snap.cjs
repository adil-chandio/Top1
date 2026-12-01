const puppeteer = require('/home/user/Top1/node_modules/puppeteer');
const fs = require('fs');
const OUT = process.argv[2] || '/tmp/kotwal_v14/snaps';
const FRAMES = (process.argv[3] || '0,45,92,200,458,552,874,1060').split(',').map(Number);
const W = +(process.argv[4] || 540), H = +(process.argv[5] || 960);
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await puppeteer.launch({
    executablePath: '/tmp/chromium', headless: true,
    args: ['--no-sandbox','--disable-setuid-sandbox','--use-gl=angle','--use-angle=swiftshader',
      '--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-zygote','--max-old-space-size=2048'],
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('[ERR]', e.message.slice(0,300)));
  p.on('console', m => { const t=m.text(); if(t.includes('ERR')||t.includes('fail')) console.log('[page]', t.slice(0,200)); });
  await p.setViewport({ width: W, height: H });
  await p.goto(`http://127.0.0.1:8099/projects/kotwal-danda-v14-singularity/page_kotwal.html?w=${W}&h=${H}`,
    { waitUntil: 'networkidle2', timeout: 120000 });
  await p.waitForFunction('window.__ready === true', { timeout: 90000 });
  for (const f of FRAMES) {
    const r = await p.evaluate((fr) => window.renderFramePNG(fr), f);
    const b64 = r.png.split(',')[1];
    fs.writeFileSync(`${OUT}/f${String(f).padStart(4,'0')}.png`, Buffer.from(b64, 'base64'));
    console.log('wrote', f, r.state.shot, 'seam', r.state.seam);
  }
  await b.close();
})();
