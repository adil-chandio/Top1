// sheet_build.mjs — lay the master out as a labelled contact sheet, one page.
//   node projects/the-stick-v3/tools/sheet_build.mjs
// Reads the frames master_probe --sheet wrote plus their measurements, prints a full-page PNG
// where every tile carries its timecode, shot, lens, luma, saturation, edge density and a
// verdict border. The sheet is the index; the frames stay full size on disk.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ensureRuntime } from './boot.mjs';

const ROOT = '/home/user/Top1';
const DIR = path.join(ROOT, 'projects/the-stick-v3/probe_out/sheet');
const { req } = ensureRuntime();
const { chromium } = req('playwright-core');
const chromiumMod = req('@sparticuz/chromium').default || req('@sparticuz/chromium');

const rows = JSON.parse(fs.readFileSync(path.join(DIR, 'measured.json'), 'utf8'));
const YB = [44, 61], SB = 13.9;

const verdict = (r) => {
  const v = [];
  if (r.yavg < YB[0]) v.push(['DARK', '#c9822b']);
  if (r.yavg > YB[1]) v.push(['BLOWN', '#b3261e']);
  if (r.sat > SB) v.push(['SAT', '#8a6d1f']);
  if (r.edge < 0.55) v.push(['EMPTY', '#7a1f9b']);
  return v.length ? v : [['OK', '#2f7d4f']];
};

const tiles = rows.map((r) => {
  const b64 = fs.readFileSync(r.file).toString('base64');
  const v = verdict(r);
  const border = v[0][1];
  return `<figure style="border-color:${border}">
    <img src="data:image/jpeg;base64,${b64}" />
    <figcaption>
      <b>${r.t.toFixed(1)}s</b> <span class="s">S${String(r.shot + 1).padStart(2, '0')}</span>
      <span class="m">${r.mm}mm</span>
      <span class="n">Y ${r.yavg} · S ${r.sat} · E ${r.edge}</span>
      <span class="v" style="color:${border}">${v.map((x) => x[0]).join('+')}</span>
      <span class="b">${(r.beat || '').slice(0, 30)}</span>
    </figcaption>
  </figure>`;
}).join('');

const bad = rows.filter((r) => verdict(r)[0][0] !== 'OK').length;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: Mono; src: url(file://${ROOT}/projects/the-stick-v3/fonts/roboto-mono-latin-500-normal.woff2); }
  @font-face { font-family: Cond; src: url(file://${ROOT}/projects/the-stick-v3/fonts/barlow-condensed-latin-700-normal.woff2); }
  body { margin: 0; background: #07080b; color: #e6ebf2; font-family: Mono, monospace; }
  header { padding: 26px 30px 12px; }
  h1 { font-family: Cond, sans-serif; font-size: 44px; letter-spacing: .06em; margin: 0 0 6px; text-transform: uppercase; }
  .sub { font-size: 15px; color: #93a0b0; letter-spacing: .04em; }
  .legend { margin-top: 12px; font-size: 13px; color: #93a0b0; }
  .legend b { color: #e6ebf2; }
  main { display: grid; grid-template-columns: repeat(6, 300px); gap: 14px; padding: 8px 30px 34px; }
  figure { margin: 0; border: 2px solid; border-radius: 3px; background: #0b0d11; overflow: hidden; }
  img { display: block; width: 300px; height: 533px; object-fit: cover; }
  figcaption { font-size: 11px; line-height: 1.5; padding: 6px 7px 8px; display: flex; flex-wrap: wrap; gap: 0 7px; }
  figcaption b { font-size: 13px; }
  .s { color: #e0b072; } .m { color: #93a0b0; } .n { color: #6f7b8a; width: 100%; }
  .v { font-size: 10px; letter-spacing: .08em; } .b { color: #aab6c4; width: 100%; font-size: 10px; }
</style></head><body>
<header>
  <h1>The Stick — master contact sheet</h1>
  <div class="sub">42 frames · 1 fps · 1080×1920 each · composite master (laws + cinema post + type + set dressing + plan camera)</div>
  <div class="legend">band <b>YAVG 44–61</b> · cap <b>SAT 13.9</b> · structure <b>EDGE ≥ 0.55</b> — <b>${bad}</b> of ${rows.length} tiles outside the benchmark</div>
</header>
<main>${tiles}</main>
</body></html>`;

const htmlPath = path.join(ROOT, 'projects/the-stick-v3/probe_out/sheet.html');
fs.writeFileSync(htmlPath, html);

const browser = await chromium.launch({
  executablePath: await chromiumMod.executablePath(), headless: true,
  args: [...(chromiumMod.args || []), '--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });
await page.goto('file://' + htmlPath, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);
const out = path.join(ROOT, 'projects/the-stick-v3/contact_sheet_master.png');
await page.screenshot({ path: out, fullPage: true });
await browser.close();
const size = fs.statSync(out).size;
console.log(`[sheet] ${rows.length} tiles, ${bad} outside band -> ${out} (${(size / 1024).toFixed(0)} KB)`);
