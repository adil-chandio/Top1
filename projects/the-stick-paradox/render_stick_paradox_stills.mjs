#!/usr/bin/env node
/**
 * Render the 16 contact-sheet stills for THE STICK PARADOX via headless Chromium + SwiftShader.
 * Usage: node projects/the-stick-paradox/render_stick_paradox_stills.mjs [--shot S01,S07] [--width 1080 --height 1920]
 * Writes exports/the-stick-paradox/stills/<SHOT>.png
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const ROOT = '/home/user/Top1';
const OUT_DIR = path.join(ROOT, 'exports/the-stick-paradox/stills');
const CHROMIUM_EXEC = '/tmp/chromium';
const PAGE = '/projects/the-stick-paradox/page_stick_paradox.html';

const CHROMIUM_ENV = {
  ...process.env,
  LD_LIBRARY_PATH: '/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader',
  VK_ICD_FILENAMES: '/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json',
  FONTCONFIG_PATH: '/tmp/sparticuz_libs/fonts',
};

function parseArgs(argv) {
  const opts = { shots: null, width: 1080, height: 1920, plain: false, suffix: '', forensics: '' };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--shot') opts.shots = argv[++i].split(',').map((s) => s.trim());
    else if (a === '--width') opts.width = Number(argv[++i]);
    else if (a === '--height') opts.height = Number(argv[++i]);
    else if (a === '--plain') opts.plain = true;
    else if (a === '--suffix') opts.suffix = argv[++i];
    else if (a === '--forensics') opts.forensics = argv[++i];
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const vite = await createServer({
    configFile: false,
    root: ROOT,
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { three: '/tmp/v6_runtime/node_modules/three' } },
    server: { port: 0, host: '127.0.0.1', fs: { allow: [ROOT, '/tmp/v6_runtime'] } },
    logLevel: 'error',
  });
  await vite.listen();
  const port = vite.httpServer.address().port;
  console.log('[vite] ready on', port);

  const browser = await chromium.launch({
    executablePath: CHROMIUM_EXEC,
    headless: true,
    env: CHROMIUM_ENV,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2048'],
  });

  try {
    const page = await browser.newPage({ viewport: { width: opts.width, height: opts.height } });
    page.on('console', (m) => console.log('[page]', m.text()));
    page.on('pageerror', (e) => console.error('[pageerror]', e.message));
    await page.goto(`http://127.0.0.1:${port}${PAGE}?w=${opts.width}&h=${opts.height}${opts.plain ? '&plain=1' : ''}`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction('window.__ready === true', null, { timeout: 60000 });

    const shots = opts.shots ?? (await page.evaluate('window.__shots'));
    console.log('[render] shots:', shots.join(','), `@ ${opts.width}x${opts.height}`);

    for (const shotId of shots) {
      const t0 = Date.now();
      const dataUrl = await page.evaluate((id) => window.renderShotPNG(id), shotId);
  const audit = await page.evaluate(() => window.__lastAudit);
  if (audit && audit.violations && audit.violations.length) {
    throw new Error(`[biomechanics] ${shotId} — ${audit.violations.length} IK violation(s):\n  ` + audit.violations.join('\n  '));
  }
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      const out = path.join(OUT_DIR, `${shotId}${opts.suffix}.png`);
      fs.writeFileSync(out, Buffer.from(base64, 'base64'));
      console.log(`[render] ${shotId} -> ${out}  (${((Date.now() - t0) / 1000).toFixed(1)}s, ${(Buffer.from(base64, 'base64').length / 1024).toFixed(0)} KiB)`);
    }
    if (opts.forensics) {
      const rep = await page.evaluate(() => (window.__forensics ? window.__forensics() : null));
      if (!rep) throw new Error('window.__forensics() missing - cannot write the forensics report');
      fs.writeFileSync(opts.forensics, JSON.stringify(rep, null, 2) + '\n');
      console.log('[forensics] ->', opts.forensics);
    }
  } finally {
    await browser.close();
    await vite.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
