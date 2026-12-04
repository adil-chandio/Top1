#!/usr/bin/env node
/**
 * Renders 8 deterministic 100% procedural WebGL2/GLSL 3D shots from
 * `/projects/singularity-cinema-lab/index.html?headless=1` via Headless Chromium + SwiftShader,
 * and invokes Python + Pillow to assemble the editorial IMAX Director Contact Sheet!
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const ROOT = process.cwd();
const OUT_RAW_DIR = '/tmp/singularity_cinema_stills';
const EXPORT_DIR = path.join(ROOT, 'exports/singularity-cinema-lab');

fs.mkdirSync(OUT_RAW_DIR, { recursive: true });
fs.mkdirSync(EXPORT_DIR, { recursive: true });

// Exact pixel dimensions tailored to the bento director contact-sheet layout (2400px wide)
const SHOT_RENDERS = [
  { idx: 0, w: 1472, h: 836, file: 'shot_00_gargantua_hero.png' },
  { idx: 1, w: 748,  h: 410, file: 'shot_01_monoliths_wide.png' },
  { idx: 2, w: 748,  h: 410, file: 'shot_02_golden_halo.png' },
  { idx: 3, w: 734,  h: 430, file: 'shot_03_stormy_ocean.png' },
  { idx: 4, w: 734,  h: 430, file: 'shot_04_accretion_closeup.png' },
  { idx: 5, w: 736,  h: 430, file: 'shot_05_mirror_fjord.png' },
  { idx: 6, w: 2236, h: 520, file: 'shot_06_valley_panorama.png' },
  { idx: 7, w: 2236, h: 960, file: 'shot_07_colossus_strider.png' },
];

async function main() {
  const vite = await createServer({
    configFile: false,
    appType: 'mpa',
    root: ROOT,
    resolve: {
      alias: {
        three: '/tmp/v6_runtime/node_modules/three',
      },
    },
    server: { port: 0, host: '127.0.0.1', fs: { allow: [ROOT, '/tmp'] } },
    logLevel: 'error',
  });
  await vite.listen();
  const port = vite.httpServer.address().port;
  console.log(`[SingularityLab] Vite server listening at http://127.0.0.1:${port}`);

  const browser = await chromium.launch({
    executablePath: '/tmp/chromium',
    headless: true,
    env: {
      ...process.env,
      LD_LIBRARY_PATH: '/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader',
      VK_ICD_FILENAMES: '/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json',
      FONTCONFIG_PATH: '/tmp/sparticuz_libs/fonts',
    },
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
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    page.on('pageerror', (err) => console.error('[PageError]', err));
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error('[ConsoleError]', msg.text());
    });

    await page.goto(`http://127.0.0.1:${port}/projects/singularity-cinema-lab/index.html?headless=1`);
    await page.waitForFunction(() => window.__SINGULARITY_READY__ === true, null, { timeout: 30000 });

    const meta = await page.evaluate(() => window.getShotsMetadata());
    fs.writeFileSync(path.join(OUT_RAW_DIR, 'shots_meta.json'), JSON.stringify(meta, null, 2));

    for (const item of SHOT_RENDERS) {
      const t0 = Date.now();
      const dataUrl = await page.evaluate(
        ([idx, w, h]) => window.renderShotToPNG(idx, w, h),
        [item.idx, item.w, item.h]
      );
      const outPath = path.join(OUT_RAW_DIR, item.file);
      fs.writeFileSync(outPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
      console.log(`[SingularityLab] Rendered Shot 0${item.idx + 1} (${item.w}x${item.h}) -> ${item.file} in ${((Date.now() - t0) / 1000).toFixed(2)}s`);
    }
  } finally {
    await browser.close();
    await vite.close();
  }

  console.log('[SingularityLab] Assembling Editorial IMAX Contact Sheet via Python + Pillow...');
  execFileSync('python3', ['projects/singularity-cinema-lab/compose_contact_sheet.py'], { stdio: 'inherit' });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
