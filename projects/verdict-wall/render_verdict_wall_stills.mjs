#!/usr/bin/env node
/**
 * Smoke-test frames for THE VERDICT ENGINE showcase, at full resolution.
 * The house law says a 4x4 contact sheet is not proof: look at real 1080x1920 frames.
 *
 *   node projects/verdict-wall/render_verdict_wall_stills.mjs --frame 0,80,150,215,262,299
 * Writes exports/verdict-wall/frames/<f>.png and prints the loop seam MAE.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const ROOT = '/home/user/Top1';
const OUT = path.join(ROOT, 'exports/verdict-wall/frames');
const PAGE = '/projects/verdict-wall/page_verdict_wall.html';
const ENV = {
  ...process.env,
  LD_LIBRARY_PATH: '/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader',
  VK_ICD_FILENAMES: '/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json',
  FONTCONFIG_PATH: '/tmp/sparticuz_libs/fonts',
};

function arg(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
}

async function main() {
  const W = Number(arg('w', 1080)), H = Number(arg('h', 1920));
  const frames = String(arg('frame', '0,80,150,215,262,299')).split(',').map((s) => Number(s.trim()));
  fs.mkdirSync(OUT, { recursive: true });

  const vite = await createServer({
    configFile: false, root: ROOT,
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { three: '/tmp/v6_runtime/node_modules/three' } },
    server: { port: 0, host: '127.0.0.1', fs: { allow: [ROOT, '/tmp/v6_runtime'] } },
    logLevel: 'error',
  });
  await vite.listen();
  const port = vite.httpServer.address().port;

  const browser = await chromium.launch({
    executablePath: '/tmp/chromium', headless: true, env: ENV,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--enable-webgl',
      '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--js-flags=--max-old-space-size=3072'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => console.error('[pageerror]', e.message));
    page.on('console', (m) => console.log('[page]', m.text()));
    await page.goto(`http://127.0.0.1:${port}${PAGE}?w=${W}&h=${H}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction('window.__ready === true', null, { timeout: 90000 });
    for (const f of frames) {
      const t0 = Date.now();
      const url = await page.evaluate((fr) => window.renderFramePNG(fr), f);
      fs.writeFileSync(path.join(OUT, `${String(f).padStart(4, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
      console.log(`frame ${f} -> ${OUT}/${String(f).padStart(4, '0')}.png (${Date.now() - t0} ms)`);
    }
    console.log('loop seam MAE (frame 0 vs 299):', await page.evaluate(() => window.measureLoopSeamMAE()));
    console.log('forensics', JSON.stringify(await page.evaluate(() => window.__forensics())));
  } finally {
    await browser.close();
    await vite.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
