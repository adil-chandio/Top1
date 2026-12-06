import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/v6_runtime/package.json');
const { chromium } = require('playwright-core');

const b64 = (p) => fs.readFileSync(p).toString('base64');
const bebas = b64('/tmp/v6_runtime/node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2');
const mont = b64('/tmp/v6_runtime/node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2');
const montIt = b64('/tmp/v6_runtime/node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-italic.woff2');
const cover = b64('/home/user/Top1/exports/planthopper-gears-monarch-v1/Cover_Planthopper_V1.png');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Bebas'; src: url(data:font/woff2;base64,${bebas}) format('woff2'); }
@font-face { font-family: 'Mont'; src: url(data:font/woff2;base64,${mont}) format('woff2'); font-weight: 100 900; }
@font-face { font-family: 'Mont'; src: url(data:font/woff2;base64,${montIt}) format('woff2'); font-weight: 100 900; font-style: italic; }
* { margin:0; padding:0; box-sizing:border-box; }
#thumb { width:1920px; height:1080px; position:relative; overflow:hidden; background:#060d10; }
#bgBlur { position:absolute; inset:-60px; background-image:url(data:image/png;base64,${cover}); background-size:cover; background-position:center 60%; filter:blur(38px) brightness(0.55) saturate(1.2); }
#shade { position:absolute; inset:0; background:linear-gradient(90deg, rgba(4,10,13,0.97) 0%, rgba(4,10,13,0.92) 34%, rgba(4,10,13,0.35) 56%, rgba(4,10,13,0.0) 78%); }
#heroWrap { position:absolute; right:-40px; top:-20px; width:1180px; height:1120px; overflow:hidden; -webkit-mask-image:linear-gradient(90deg, transparent 0%, #000 22%, #000 100%); mask-image:linear-gradient(90deg, transparent 0%, #000 22%, #000 100%); }
#hero { position:absolute; width:1080px; height:1920px; left:20px; top:-500px; transform:scale(1.12); transform-origin:50% 42%; filter:contrast(1.12) saturate(1.22) brightness(1.08); }
#callout { position:absolute; left:1232px; top:478px; width:250px; height:250px; border-radius:50%; border:10px solid #ff4d3d; box-shadow:0 0 34px rgba(255,77,61,0.75), inset 0 0 24px rgba(255,77,61,0.45); }
#callout::after { content:''; position:absolute; left:-120px; top:150px; width:130px; height:12px; background:#ff4d3d; transform:rotate(-28deg); transform-origin:right center; box-shadow:0 0 18px rgba(255,77,61,0.8); }
#copy { position:absolute; left:86px; top:72px; width:920px; z-index:5; }
.pill { display:inline-flex; align-items:center; gap:12px; background:rgba(11,38,36,0.92); border:3px solid #5be8d7; color:#8ff8ea; font:800 34px 'Mont',sans-serif; letter-spacing:0.10em; padding:12px 24px; border-radius:999px; box-shadow:0 8px 30px rgba(0,0,0,0.5); }
.l1 { margin-top:34px; font:400 148px/0.92 'Bebas',sans-serif; letter-spacing:0.015em; color:#ffffff; text-shadow:0 10px 30px rgba(0,0,0,0.9); }
.l2 { margin-top:10px; font:400 268px/0.90 'Bebas',sans-serif; letter-spacing:0.01em; background:linear-gradient(180deg,#fff3c4 0%,#ffc95e 38%,#e07a1c 100%); -webkit-background-clip:text; background-clip:text; color:transparent; filter:drop-shadow(0 12px 0 #3a1804) drop-shadow(0 22px 34px rgba(0,0,0,0.85)); }
.l3 { margin-top:18px; font:400 156px/0.92 'Bebas',sans-serif; letter-spacing:0.02em; color:#fff; text-shadow:0 10px 30px rgba(0,0,0,0.9); }
.l3 em { font-style:normal; color:#5be8d7; }
.sub { margin-top:24px; font:800 34px/1.3 'Mont',sans-serif; color:#dbe7ee; text-shadow:0 4px 14px #000; }
.sub b { color:#ffc95e; }
</style></head><body>
<div id="thumb">
  <div id="bgBlur"></div>
  <div id="heroWrap"><img id="hero" src="data:image/png;base64,${cover}"/></div>
  <div id="shade"></div>
  <div id="callout"></div>
  <div id="copy">
    <div class="pill">NOT CGI SCI-FI · REAL BIOLOGY</div>
    <div class="l1">THIS BUG HAS</div>
    <div class="l2">REAL GEARS</div>
    <div class="l3">IN ITS <em>LEGS!</em></div>
    <div class="sub">10–12 interlocking chitin teeth · <b>synced to 30 µs</b></div>
  </div>
</div>
</body></html>`;

fs.writeFileSync('/tmp/v17_thumbs/thumb_a.html', html);
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('file:///tmp/v17_thumbs/thumb_a.html');
await page.evaluate(() => document.fonts.ready);
await page.locator('#thumb').screenshot({ path: '/home/user/Top1/exports/planthopper-gears-monarch-v1/Thumb_A_Glinting_Gears.png' });
await browser.close();
console.log('Saved Thumb_A_Glinting_Gears.png');
