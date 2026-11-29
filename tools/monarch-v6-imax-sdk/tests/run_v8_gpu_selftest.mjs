#!/usr/bin/env node
/**
 * Monarch V8.0 Autonomous Ultra & Chaos SDK — Live WebGL2 Hardware Proof Runner.
 * Renders all 4 V8 biomes (`underwater`, `chaos_mudslide`, `chaos_pyroclastic`, `quarry_ik`)
 * in headless Chromium WebGL2, saves PNGs + a 2x2 contact sheet into `/tmp/v8_proof`,
 * and exports JSON telemetry (`ik_telemetry.json`) for Python physics gatekeeper assertions!
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const ROOT = process.cwd();
const OUT_DIR = '/tmp/v8_proof';
fs.mkdirSync(OUT_DIR, { recursive: true });

const pyDir = '/tmp/py/imageio_ffmpeg/binaries';
const FFMPEG = fs.existsSync(pyDir)
  ? path.join(pyDir, fs.readdirSync(pyDir).find((n) => n.startsWith('ffmpeg')))
  : 'ffmpeg';

const CHROMIUM_ENV = {
  ...process.env,
  LD_LIBRARY_PATH: '/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader',
  VK_ICD_FILENAMES: '/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json',
  FONTCONFIG_PATH: '/tmp/sparticuz_libs/fonts',
};

function savePng(dataUrl, filePath) {
  fs.writeFileSync(filePath, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function main() {
  const vite = await createServer({
    configFile: false,
    root: ROOT,
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: {
      alias: [
        { find: /^three\/addons\/(.*)/, replacement: '/tmp/v6_runtime/node_modules/three/examples/jsm/$1' },
        { find: 'three', replacement: '/tmp/v6_runtime/node_modules/three' },
      ],
    },
    server: { port: 0, host: '127.0.0.1', fs: { allow: [ROOT, '/tmp/v6_runtime'] } },
    logLevel: 'error',
  });
  await vite.listen();
  const port = vite.httpServer.address().port;

  const browser = await chromium.launch({
    executablePath: '/tmp/chromium',
    headless: true,
    env: CHROMIUM_ENV,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', (e) => {
      console.error('[PAGEERROR]', e);
      errors.push(String(e));
    });
    page.on('console', (msg) => {
      console.log(`[BROWSER ${msg.type()}]`, msg.text());
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('requestfailed', (reqObj) => {
      console.error('[REQ FAILED]', reqObj.url(), reqObj.failure()?.errorText);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) console.error('[HTTP >=400]', res.status(), res.url());
    });

    await page.goto(`http://127.0.0.1:${port}/tools/monarch-v6-imax-sdk/tests/v8_gpu_selftest_page.html?w=1280&h=720`);
    await page.waitForFunction(() => window.__V8_READY__ === true, null, { timeout: 15000 });

    savePng(await page.evaluate(() => window.renderV8Mode('underwater', 1.0)), path.join(OUT_DIR, '01_underwater_t1.png'));
    savePng(await page.evaluate(() => window.renderV8Mode('underwater', 1.6)), path.join(OUT_DIR, '01_underwater_t2.png'));
    savePng(await page.evaluate(() => window.renderV8Mode('chaos_mudslide', 2.4)), path.join(OUT_DIR, '02_chaos_mudslide.png'));
    savePng(await page.evaluate(() => window.renderV8Mode('chaos_pyroclastic', 3.1)), path.join(OUT_DIR, '03_chaos_pyroclastic.png'));
    savePng(await page.evaluate(() => window.renderV8Mode('quarry_ik', 1.2)), path.join(OUT_DIR, '04_quarry_ik.png'));

    const ikTelemetry = await page.evaluate(() => window.__V8_IK_TELEMETRY__);
    const report = { consoleErrors: errors, ikTelemetry };
    fs.writeFileSync(path.join(OUT_DIR, 'v8_gpu_report.json'), JSON.stringify(report, null, 2));
    console.log('[V8 GPU REPORT]', JSON.stringify(report, null, 2));

    if (errors.length > 0) {
      throw new Error(`WebGL2/Shader console errors: ${errors.join(' | ')}`);
    }

    // Assemble 2x2 Benchmark Contact Sheet for visual inspection!
    execFileSync(FFMPEG, [
      '-y',
      '-i', path.join(OUT_DIR, '01_underwater_t1.png'),
      '-i', path.join(OUT_DIR, '02_chaos_mudslide.png'),
      '-i', path.join(OUT_DIR, '03_chaos_pyroclastic.png'),
      '-i', path.join(OUT_DIR, '04_quarry_ik.png'),
      '-filter_complex', '[0:v][1:v]hstack=inputs=2[top];[2:v][3:v]hstack=inputs=2[bot];[top][bot]vstack=inputs=2,scale=1920:1080',
      '-q:v', '2',
      path.join(OUT_DIR, 'v8_4biome_grid.jpg'),
    ], { stdio: 'ignore' });
    console.log(`[V8 BENCHMARK GRID READY] -> ${path.join(OUT_DIR, 'v8_4biome_grid.jpg')}`);
  } finally {
    await browser.close();
    await vite.close();
  }
}

main().catch((err) => {
  console.error('[V8 SELFTEST FAILED]', err);
  process.exit(1);
});
