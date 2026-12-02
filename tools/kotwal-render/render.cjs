const puppeteer = require('/home/user/Top1/node_modules/puppeteer');
const fs = require('fs');
const path = require('path');
const W = +(process.env.W || 1080), H = +(process.env.H || 1920);
const OUT = process.env.OUT || '/tmp/kotwal_v14/frames';
const PAGE = process.env.PAGE || 'kotwal-danda-v14-singularity';
const F0 = +(process.env.F0 || 0), F1 = +(process.env.F1 || 1200);
const PROG = process.env.PROG || '/tmp/kotwal_v14/progress.txt';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const b = await puppeteer.launch({
    executablePath: '/tmp/chromium', headless: true,
    protocolTimeout: 600000,
    args: ['--no-sandbox','--disable-setuid-sandbox','--use-gl=angle','--use-angle=swiftshader',
      '--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-zygote',
      '--max-old-space-size=2048','--js-flags=--max-old-space-size=2048'],
  });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('[PAGEERR]', e.message.slice(0, 300)));
  await p.goto(`http://127.0.0.1:8099/projects/${PAGE}/page_kotwal.html?w=${W}&h=${H}`,
    { waitUntil: 'networkidle2', timeout: 180000 });
  await p.waitForFunction('window.__ready === true', { timeout: 180000 });

  const t0 = Date.now();
  for (let f = F0; f < F1; f++) {
    const out = path.join(OUT, `f${String(f).padStart(5,'0')}.png`);
    if (fs.existsSync(out)) continue;
    const r = await p.evaluate((fr) => window.renderFramePNG(fr), f);
    fs.writeFileSync(out, Buffer.from(r.png.split(',')[1], 'base64'));
    if (f % 10 === 0) {
      const el = (Date.now() - t0) / 1000;
      const done = f - F0 + 1;
      const eta = (el / done) * (F1 - f - 1) / 60;
      const line = `${f}/${F1} ${r.state.shot} ${(el/done).toFixed(2)}s/f ETA ${eta.toFixed(0)}min`;
      fs.writeFileSync(PROG, line);
      console.log(line);
    }
  }
  console.log('RENDER_DONE', F1 - F0, 'frames in', ((Date.now()-t0)/1000/60).toFixed(1), 'min');
  await b.close();
})().catch(e => { console.log('FATAL', e.message); process.exit(1); });
