import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const req = createRequire('/tmp/v18_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const ROOT = '/home/user/Top1';
const OUT_DIR = path.join(ROOT, 'exports/planthopper-gears-monarch-v18/nymph');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CHROMIUM_ENV = {
  ...process.env,
  LD_LIBRARY_PATH: '/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader',
  VK_ICD_FILENAMES: '/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json',
  FONTCONFIG_PATH: '/tmp/sparticuz_libs/fonts',
};

const PORT = Number(process.env.V18_PORT || 5201);
const vite = await createServer({
  configFile: false,
  root: ROOT,
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { three: '/tmp/v18_runtime/node_modules/three' } },
  server: { host: '127.0.0.1', port: PORT, strictPort: false, fs: { allow: [ROOT, '/tmp/v18_runtime'] } },
  logLevel: 'error',
});
await vite.listen();
const actualPort = vite.httpServer.address().port;

const browser = await chromium.launch({
  executablePath: '/tmp/chromium',
  headless: true,
  env: CHROMIUM_ENV,
  args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

const W = Number(process.env.V18_W || 1080);
const H = Number(process.env.V18_H || 1080);
const presets = (process.env.V18_PRESETS || 'nymph_portrait,frons_pits_ecu,wax_backlit,ventral_gears_live,crouch_rig,sem_frons').split(',');
const page = await browser.newPage({ viewport: { width: Math.min(W, 720), height: Math.min(H, 720) } });
const errors = [];
page.on('pageerror', (e) => { errors.push(e.message); console.log('[PAGEERR]', e.message); });
page.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('[V18]')) console.log('[CONSOLE]', m.text().slice(0, 1200)); });

await page.goto(`http://127.0.0.1:${actualPort}/projects/planthopper-gears-monarch-v18/nymph_proof.html?w=${W}&h=${H}`);
await page.waitForFunction(() => window.__V18_READY__ === true, null, { timeout: 180000 });

const manifest = [];
for (const preset of presets) {
  if (errors.length) break;
  const t0 = Date.now();
  const res = await page.evaluate((p) => window.__V18_NYMPH.renderPreset(p), preset);
  const b64 = res.dataUrl.split(',')[1];
  const outFile = path.join(OUT_DIR, `V18_${preset}_${W}x${H}.png`);
  fs.writeFileSync(outFile, Buffer.from(b64, 'base64'));
  manifest.push({ preset, file: outFile, ms: Date.now() - t0, ...res.info });
  console.log(`[CAPTURE] ${preset} -> ${outFile} (${Date.now() - t0} ms) viewH=${res.info.lensInfo.viewHUm.toFixed(1)}um px/um=${res.info.lensInfo.pxPerUm.toFixed(3)} DOF=${res.info.lensInfo.dofTotalUm.toFixed(1)}um`);
}

fs.writeFileSync(path.join(OUT_DIR, `capture_manifest_nymph_${W}x${H}.json`), JSON.stringify({ width: W, height: H, errors, shots: manifest }, null, 2));
await browser.close();
await vite.close();
if (errors.length) process.exit(1);
console.log('[CAPTURE] ALL DONE');
