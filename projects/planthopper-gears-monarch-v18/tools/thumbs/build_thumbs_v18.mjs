#!/usr/bin/env node
/**
 * MONARCH CAM V18 — Thumbnail A/B/C Builder (1920x1080 PNG + 1080p clean plates).
 * Stage 1: renders 3 caption-free 1080x1920 plates from page_plant_v18.html (SwiftShader, ~25 s).
 * Stage 2: pure 2D CSS/Font composite (--disable-gpu, ~2 s) — zero copyrighted reference imagery.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v18_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const ROOT = '/home/user/Top1';
const EXP = path.join(ROOT, 'exports/planthopper-gears-monarch-v18/master');
const PLATES = path.join(EXP, 'thumb_plates');
const HTML_DIR = '/tmp/v18_thumbs';
fs.mkdirSync(PLATES, { recursive: true });
fs.mkdirSync(HTML_DIR, { recursive: true });

const ENV = {
  ...process.env,
  LD_LIBRARY_PATH: '/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader',
  VK_ICD_FILENAMES: '/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json',
  FONTCONFIG_PATH: '/tmp/sparticuz_libs/fonts',
};
const GL_ARGS = ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

const SPECS = [
  { key: 'a', frame: 42, name: 'Thumb_A_Glinting_Gears' },
  { key: 'b', frame: 2005, name: 'Thumb_B_Nature_vs_Machine' },
  { key: 'c', frame: 1288, name: 'Thumb_C_The_Throwaway' },
];

// Optional: skip stage 1 if plates already rendered
if (!process.argv.includes('--composite-only')) {
  const vite = await createServer({
    configFile: false, root: ROOT,
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { three: '/tmp/v18_runtime/node_modules/three' } },
    server: { host: '127.0.0.1', port: 5203, strictPort: false, fs: { allow: [ROOT, '/tmp/v18_runtime', '/tmp/v6_runtime', '/tmp/sparticuz_libs'] } },
    logLevel: 'error',
  });
  await vite.listen();
  const port = vite.httpServer.address().port;
  const browser = await chromium.launch({ executablePath: '/tmp/chromium', headless: true, env: ENV, args: GL_ARGS });
  try {
    const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
    page.on('pageerror', (e) => console.error('[PAGEERR]', e.message));
    await page.goto(`http://127.0.0.1:${port}/projects/planthopper-gears-monarch-v18/page_plant_v18.html?w=1080&h=1920`);
    await page.waitForFunction(() => window.__IMAX_READY__ === true, null, { timeout: 180000 });
    for (const sp of SPECS) {
      const dataUrl = await page.evaluate((f) => window.renderFramePNG(f, { showCaptions: false }), sp.frame);
      const out = path.join(PLATES, `plate_${sp.key}.png`);
      fs.writeFileSync(out, Buffer.from(dataUrl.split(',')[1], 'base64'));
      console.log(`[THUMB PLATE] ${sp.key} f=${sp.frame} -> ${out}`);
    }
  } finally {
    await browser.close();
    await vite.close();
  }
}

const b64 = (p) => fs.readFileSync(p).toString('base64');
const bebas = b64('/tmp/v18_runtime/node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2');
const mont = b64('/tmp/v18_runtime/node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2');
const montIt = b64('/tmp/v18_runtime/node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-italic.woff2');

const CALLOUT = { a: { x: 1218, y: 428, r: 200 }, b: null, c: null };

function buildHtml(sp, img) {
  const isA = sp.key === 'a', isB = sp.key === 'b', isC = sp.key === 'c';
  const accent = isC ? '#ff6a52' : '#5be8d7';
  const pill = isA ? 'MICRO-CT · REAL BIOLOGY' : isB ? 'CHITIN vs MACHINED STEEL' : 'PLOT TWIST · FINAL MOULT';
  const lines = isA
    ? `<div class="l1">THIS BUG HAS</div><div class="l2">REAL GEARS</div><div class="l3">IN ITS <em>LEGS!</em></div><div class="sub">Shark-fin chitin teeth · <b>synced within 30 µs</b></div>`
    : isB
      ? `<div class="l1b">NATURE</div><div class="l2b">BEAT US</div><div class="l3b">TO <em>GEARS?!</em></div><div class="sub">FEA flank stress 190–570 MPa · <b>curved root fillets stop shear</b></div>`
      : `<div class="l1b">IT THROWS</div><div class="l2c">THEM</div><div class="l2c">AWAY?!</div><div class="sub">Adults <b>lose their gears</b> at the final moult — and jump at <b>700 g</b></div>`;
  const heroTop = isA ? -470 : isB ? -390 : -230;
  const heroScale = isA ? 1.10 : isB ? 1.08 : 1.04;
  const co = CALLOUT[sp.key];
  const calloutHtml = co ? `<div id="callout" style="left:${co.x}px;top:${co.y}px;width:${co.r}px;height:${co.r}px;"></div>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Bebas'; src: url(data:font/woff2;base64,${bebas}) format('woff2'); }
@font-face { font-family: 'Mont'; src: url(data:font/woff2;base64,${mont}) format('woff2'); font-weight: 100 900; }
@font-face { font-family: 'Mont'; src: url(data:font/woff2;base64,${montIt}) format('woff2'); font-weight: 100 900; font-style: italic; }
* { margin:0; padding:0; box-sizing:border-box; }
#thumb { width:1920px; height:1080px; position:relative; overflow:hidden; background:#05090d; }
#bgBlur { position:absolute; inset:-60px; background-image:url(data:image/png;base64,${img}); background-size:cover; background-position:center 52%; filter:blur(38px) brightness(0.52) saturate(1.18); }
#shade { position:absolute; inset:0; background:linear-gradient(90deg, rgba(4,9,13,0.98) 0%, rgba(4,9,13,0.93) 33%, rgba(4,9,13,0.30) 56%, rgba(4,9,13,0.0) 80%); z-index:2; }
#heroWrap { position:absolute; right:-10px; top:0; width:1180px; height:1080px; overflow:hidden; -webkit-mask-image:linear-gradient(90deg, transparent 0%, #000 20%, #000 100%); mask-image:linear-gradient(90deg, transparent 0%, #000 20%, #000 100%); z-index:1; }
#hero { position:absolute; width:1080px; height:1920px; left:50px; top:${heroTop}px; transform:scale(${heroScale}); transform-origin:50% 45%; filter:contrast(1.12) saturate(1.20) brightness(1.09); }
#callout { position:absolute; border-radius:50%; border:9px solid #ff4d3d; box-shadow:0 0 32px rgba(255,77,61,0.72), inset 0 0 22px rgba(255,77,61,0.42); z-index:4; pointer-events:none; }
#copy { position:absolute; left:86px; top:72px; width:920px; z-index:5; }
.pill { display:inline-flex; align-items:center; background:rgba(10,20,28,0.94); border:3px solid ${accent}; color:${accent}; font:800 33px 'Mont',sans-serif; letter-spacing:0.09em; padding:12px 24px; border-radius:999px; box-shadow:0 8px 30px rgba(0,0,0,0.55); }
.l1 { margin-top:34px; font:400 148px/0.92 'Bebas',sans-serif; letter-spacing:0.015em; color:#fff; text-shadow:0 10px 30px rgba(0,0,0,0.9); }
.l2 { margin-top:10px; font:400 262px/0.90 'Bebas',sans-serif; background:linear-gradient(180deg,#fff3c4 0%,#ffc95e 38%,#e07a1c 100%); -webkit-background-clip:text; background-clip:text; color:transparent; filter:drop-shadow(0 12px 0 #3a1804) drop-shadow(0 22px 34px rgba(0,0,0,0.85)); }
.l3 { margin-top:18px; font:400 156px/0.92 'Bebas',sans-serif; color:#fff; text-shadow:0 10px 30px rgba(0,0,0,0.9); }
.l1b { margin-top:34px; font:400 190px/0.90 'Bebas',sans-serif; color:#fff; text-shadow:0 10px 30px rgba(0,0,0,0.9); }
.l2b { margin-top:8px; font:400 246px/0.88 'Bebas',sans-serif; background:linear-gradient(180deg,#fff3c4 0%,#ffc95e 40%,#e07a1c 100%); -webkit-background-clip:text; background-clip:text; color:transparent; filter:drop-shadow(0 12px 0 #3a1804) drop-shadow(0 20px 32px rgba(0,0,0,0.85)); }
.l2c { margin-top:6px; font:400 238px/0.88 'Bebas',sans-serif; background:linear-gradient(180deg,#ffd9d1 0%,#ff7a63 45%,#d93824 100%); -webkit-background-clip:text; background-clip:text; color:transparent; filter:drop-shadow(0 12px 0 #3d0c06) drop-shadow(0 20px 32px rgba(0,0,0,0.85)); }
.l3b { margin-top:14px; font:400 174px/0.90 'Bebas',sans-serif; color:#fff; text-shadow:0 10px 30px rgba(0,0,0,0.9); }
.l3 em, .l3b em { font-style:normal; color:${accent}; }
.sub { margin-top:24px; width:760px; font:800 32px/1.32 'Mont',sans-serif; color:#dbe7ee; text-shadow:0 4px 14px #000; }
.sub b { color:${isC ? '#ff8c78' : '#ffc95e'}; }
</style></head><body>
<div id="thumb">
  <div id="bgBlur"></div>
  <div id="heroWrap"><img id="hero" src="data:image/png;base64,${img}"/></div>
  <div id="shade"></div>
  ${calloutHtml}
  <div id="copy"><div class="pill">${pill}</div>${lines}</div>
</div>
</body></html>`;
}

const b2d = await chromium.launch({ executablePath: '/tmp/chromium', headless: true, env: ENV, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
try {
  const page = await b2d.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const sp of SPECS) {
    const img = b64(path.join(PLATES, `plate_${sp.key}.png`));
    const htmlPath = path.join(HTML_DIR, `thumb_${sp.key}.html`);
    fs.writeFileSync(htmlPath, buildHtml(sp, img));
    await page.goto(`file://${htmlPath}`);
    await page.evaluate(() => document.fonts.ready);
    const outPng = path.join(EXP, `${sp.name}.png`);
    await page.locator('#thumb').screenshot({ path: outPng });
    console.log(`[THUMB] Saved ${outPng}`);
  }
} finally {
  await b2d.close();
}
