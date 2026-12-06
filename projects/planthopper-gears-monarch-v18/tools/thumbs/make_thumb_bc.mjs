import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/v6_runtime/package.json');
const { chromium } = require('playwright-core');

const which = process.argv[2]; // 'b' or 'c'
const srcPath = process.argv[3];
const outBase = process.argv[4];
const b64 = (p) => fs.readFileSync(p).toString('base64');
const bebas = b64('/tmp/v6_runtime/node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2');
const mont = b64('/tmp/v6_runtime/node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2');
const img = b64(srcPath);

const isB = which === 'b';
const accent = isB ? '#5be8d7' : '#ff6a52';
const pillText = isB ? 'CHITIN vs MACHINED STEEL' : 'PLOT TWIST · FINAL MOULT';
const lines = isB
  ? `<div class="l1">NATURE</div><div class="l2">BEAT US</div><div class="l3">TO <em>GEARS?!</em></div><div class="sub">Asymmetric filleted teeth stop shear — <b>just like human gears</b></div>`
  : `<div class="l1">IT THROWS</div><div class="l2c">THEM</div><div class="l2c">AWAY?!</div><div class="sub">Adult planthoppers <b>lose their gears</b> — and get faster</div>`;
const heroTop = isB ? -430 : -180;
const heroScale = isB ? 1.15 : 1.05;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Bebas'; src: url(data:font/woff2;base64,${bebas}) format('woff2'); }
@font-face { font-family: 'Mont'; src: url(data:font/woff2;base64,${mont}) format('woff2'); font-weight: 100 900; }
* { margin:0; padding:0; box-sizing:border-box; }
#thumb { width:1920px; height:1080px; position:relative; overflow:hidden; background:#05090d; }
#bgBlur { position:absolute; inset:-60px; background-image:url(data:image/png;base64,${img}); background-size:cover; background-position:center 48%; filter:blur(36px) brightness(0.55) saturate(1.15); }
#heroWrap { position:absolute; right:-10px; top:0; width:1180px; height:1080px; overflow:hidden; -webkit-mask-image:linear-gradient(90deg, transparent 0%, #000 20%, #000 100%); mask-image:linear-gradient(90deg, transparent 0%, #000 20%, #000 100%); }
#hero { position:absolute; width:1080px; height:1920px; left:50px; top:${heroTop}px; transform:scale(${heroScale}); transform-origin:50% 45%; filter:contrast(1.14) saturate(1.18) brightness(1.10); }
#shade { position:absolute; inset:0; background:linear-gradient(90deg, rgba(4,9,13,0.98) 0%, rgba(4,9,13,0.93) 33%, rgba(4,9,13,0.30) 56%, rgba(4,9,13,0.0) 80%); }
#copy { position:absolute; left:86px; top:78px; width:920px; z-index:5; }
.pill { display:inline-flex; align-items:center; background:rgba(10,20,28,0.94); border:3px solid ${accent}; color:${accent}; font:800 34px 'Mont',sans-serif; letter-spacing:0.09em; padding:12px 24px; border-radius:999px; box-shadow:0 8px 30px rgba(0,0,0,0.55); }
.l1 { margin-top:36px; font:400 196px/0.90 'Bebas',sans-serif; letter-spacing:0.015em; color:#ffffff; text-shadow:0 10px 30px rgba(0,0,0,0.9); }
.l2 { margin-top:8px; font:400 252px/0.88 'Bebas',sans-serif; letter-spacing:0.01em; background:linear-gradient(180deg,#fff3c4 0%,#ffc95e 40%,#e07a1c 100%); -webkit-background-clip:text; background-clip:text; color:transparent; filter:drop-shadow(0 12px 0 #3a1804) drop-shadow(0 20px 32px rgba(0,0,0,0.85)); }
.l2c { margin-top:6px; font:400 244px/0.88 'Bebas',sans-serif; letter-spacing:0.01em; background:linear-gradient(180deg,#ffd9d1 0%,#ff7a63 45%,#d93824 100%); -webkit-background-clip:text; background-clip:text; color:transparent; filter:drop-shadow(0 12px 0 #3d0c06) drop-shadow(0 20px 32px rgba(0,0,0,0.85)); }
.l3 { margin-top:16px; font:400 178px/0.90 'Bebas',sans-serif; letter-spacing:0.02em; color:#fff; text-shadow:0 10px 30px rgba(0,0,0,0.9); }
.l3 em { font-style:normal; color:${accent}; }
.sub { margin-top:28px; width:720px; font:800 33px/1.32 'Mont',sans-serif; color:#dbe7ee; text-shadow:0 4px 14px #000; }
.sub b { color:${isB ? '#ffc95e' : '#ff8c78'}; }
</style></head><body>
<div id="thumb">
  <div id="bgBlur"></div>
  <div id="heroWrap"><img id="hero" src="data:image/png;base64,${img}"/></div>
  <div id="shade"></div>
  <div id="copy"><div class="pill">${pillText}</div>${lines}</div>
</div>
</body></html>`;

fs.writeFileSync(`/tmp/v17_thumbs/thumb_${which}.html`, html);
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`file:///tmp/v17_thumbs/thumb_${which}.html`);
await page.evaluate(() => document.fonts.ready);
await page.locator('#thumb').screenshot({ path: `${outBase}.png` });
await browser.close();
console.log(`Saved ${outBase}.png`);
