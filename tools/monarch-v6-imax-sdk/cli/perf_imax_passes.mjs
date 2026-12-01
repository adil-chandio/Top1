#!/usr/bin/env node
/**
 * Monarch V6 IMAX SDK — Frame Cost Profiler (pass-level, sync-accurate)
 * =====================================================================
 * Answers "where do the seconds go?" without guessing.
 *
 * Why this tool exists (hard-won, do not re-learn the hard way):
 *   gl.finish() is a NO-OP inside Chromium. Any render-loop timing built on
 *   gl.finish() reports fantasy numbers (sub-100 ms frames that actually cost
 *   seconds) because the GL command stream is never drained. The only reliable
 *   sync is a 1-pixel readPixels() from the default framebuffer, which blocks
 *   until the whole context has completed. This tool charges every
 *   renderer.render() call its true raster cost that way.
 *
 * The target page must expose the probe surface — opt in with ?perf=1:
 *   window.__PASSES__(frames)   -> [{ f, total, hud, 'scene@WxH':ms, 'pass@...':ms }]
 *   window.__SETPERF__({post,shadows,lights})
 *   window.__FRAME_PRINT__(frame) -> { checksum, meanLuma, stdLuma, grid[] }
 *   (implemented in projects/hour-market-v17/page_hourmarket.html)
 *
 * Usage:
 *   node tools/monarch-v6-imax-sdk/cli/perf_imax_passes.mjs \
 *     --page /projects/hour-market-v17/page_hourmarket.html \
 *     --w 1080 --h 1920 \
 *     --frames 150,300,500,700,900
 *
 *   # attribute one frame: post chain vs scene vs shadows vs lights
 *   ... --matrix
 *
 *   # record frame fingerprints (regression baseline for "lossless" claims)
 *   ... --print --out /tmp/perf/hourmarket_fingerprints.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const ROOT = process.cwd();
const CHROMIUM_EXEC = '/tmp/chromium';
const CHROMIUM_ENV = {
  ...process.env,
  LD_LIBRARY_PATH: '/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader',
  VK_ICD_FILENAMES: '/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json',
  FONTCONFIG_PATH: '/tmp/sparticuz_libs/fonts',
};

function parseArgs(argv) {
  const opts = {
    page: '',
    w: 1080,
    h: 1920,
    frames: '150,300,500,700,900',
    repeats: 2,
    matrix: false,
    print: false,
    json: false,
    out: '',
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--page') opts.page = argv[++i];
    else if (a === '--w') opts.w = Number(argv[++i]);
    else if (a === '--h') opts.h = Number(argv[++i]);
    else if (a === '--frames') opts.frames = argv[++i];
    else if (a === '--repeats') opts.repeats = Number(argv[++i]);
    else if (a === '--matrix') opts.matrix = true;
    else if (a === '--print') opts.print = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--out') opts.out = argv[++i];
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (!opts.page) throw new Error('Missing required --page /projects/<film>/page.html');
  return opts;
}

const fmt = (n) => String(Math.round(n)).padStart(6);

function printTable(rows) {
  const keys = new Set();
  rows.forEach((r) => Object.keys(r).forEach((k) => { if (k !== 'f') keys.add(k); }));
  const cols = [...keys];
  const head = ['frame', ...cols].map((c) => c.padStart(18)).join('');
  console.log(head);
  for (const r of rows) {
    console.log(['f=' + r.f, ...cols.map((c) => (r[c] === undefined ? '-' : String(r[c])))].map((c) => c.padStart(18)).join(''));
  }
  const avg = {};
  for (const c of cols) {
    const vals = rows.map((r) => r[c]).filter((v) => typeof v === 'number');
    if (vals.length) avg[c] = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }
  console.log(['AVERAGE', ...cols.map((c) => (avg[c] === undefined ? '-' : String(avg[c])))].map((c) => c.padStart(18)).join(''));
  return avg;
}

async function main() {
  const opts = parseArgs(process.argv);
  const frames = opts.frames.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
  const vite = await createServer({
    configFile: false,
    root: ROOT,
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { three: '/tmp/v6_runtime/node_modules/three' } },
    server: { port: 0, host: '127.0.0.1', fs: { allow: [ROOT, '/tmp/v6_runtime'] } },
    logLevel: 'error',
  });
  await vite.listen();
  const vitePort = vite.httpServer.address().port;

  const browser = await chromium.launch({
    executablePath: CHROMIUM_EXEC,
    headless: true,
    env: CHROMIUM_ENV,
    args: [
      '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
      '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle',
      '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--js-flags=--max-old-space-size=1536',
    ],
  });

  const report = { page: opts.page, w: opts.w, h: opts.h, bootMs: 0, rows: [], matrix: [], fingerprints: [] };
  try {
    const page = await browser.newPage({ viewport: { width: opts.w, height: opts.h } });
    page.on('pageerror', (err) => console.error('[Browser PageError]', err.message));
    page.on('console', (msg) => { if (msg.type() === 'error') console.error('[Browser ConsoleError]', msg.text()); });

    const t0 = Date.now();
    await page.goto(`http://127.0.0.1:${vitePort}${opts.page}?w=${opts.w}&h=${opts.h}&perf=1`, { waitUntil: 'load', timeout: 240000 });
    await page.waitForFunction(() => window.__IMAX_READY__ === true || window.__SHORT_V6_READY__ === true, null, { timeout: 240000 });
    report.bootMs = Date.now() - t0;
    const hasProbe = await page.evaluate(() => window.__PERF_READY__ === true);
    if (!hasProbe) throw new Error('Page did not expose the perf probe. Load it with ?perf=1 and implement __PASSES__.');

    // Warm every shot so shader compilation is not charged to the first sample.
    for (const f of frames) await page.evaluate((fr) => window.__PASSES__([fr]), f);

    console.log(`[perf] boot ${report.bootMs} ms | ${opts.w}x${opts.h} | frames ${frames.join(',')}`);
    const rows = await page.evaluate(([fs, rep]) => {
      const out = [];
      for (let r = 0; r < rep; r++) for (const f of fs) out.push(window.__PASSES__([f])[0]);
      return out;
    }, [frames, opts.repeats]);
    report.rows = rows;
    console.log('\n=== PER-PASS FRAME COST (ms, sync-accurate) ===');
    const avg = printTable(rows);

    if (opts.matrix) {
      const cfgs = [
        { name: 'FULL', post: true, shadows: true, lights: 99 },
        { name: 'no-shadow', post: true, shadows: false, lights: 99 },
        { name: 'scene-only', post: false, shadows: true, lights: 99 },
        { name: 'scene-only,no-shadow', post: false, shadows: false, lights: 99 },
        { name: 'scene-only,8-lights', post: false, shadows: false, lights: 8 },
        { name: 'scene-only,0-lights', post: false, shadows: false, lights: 0 },
      ];
      console.log('\n=== COST ATTRIBUTION (ms/frame) ===');
      for (const c of cfgs) {
        await page.evaluate((o) => window.__SETPERF__(o), c);
        // A light-count / shadow toggle recompiles every program, so the first
        // frame after a toggle is never representative: burn it, then sample.
        await page.evaluate((fr) => window.__PASSES__([fr]), frames[0]);
        const rs = await page.evaluate(([fs, rep]) => {
          const out = [];
          for (let r = 0; r < rep; r++) for (const f of fs) out.push(window.__PASSES__([f])[0]);
          return out;
        }, [[frames[0]], Math.max(3, opts.repeats)]);
        const per = rs.map((r) => r.total);
        const best = Math.min(...per);
        const median = [...per].sort((a, b) => a - b)[Math.floor(per.length / 2)];
        report.matrix.push({ cfg: c.name, msPerFrame: median, bestMs: best, samples: per });
        console.log(`  ${c.name.padEnd(26)} ${fmt(median)} ms  best ${fmt(best)}  (${per.join(' / ')})`);
      }
      await page.evaluate(() => window.__SETPERF__({ post: true, shadows: true, lights: 99 }));
    }

    if (opts.print) {
      console.log('\n=== FRAME FINGERPRINTS (regression baseline) ===');
      for (const f of frames) {
        const fp = await page.evaluate((fr) => window.__FRAME_PRINT__(fr), f);
        const { grid, ...rest } = fp;
        report.fingerprints.push(fp);
        console.log(`  f=${String(f).padStart(4)}  checksum ${String(rest.checksum).padStart(11)}  meanLuma ${String(rest.meanLuma).padStart(7)}  stdLuma ${String(rest.stdLuma).padStart(6)}  (grid ${grid.length})`);
      }
    }

    const totalAvg = avg.total || 0;
    if (totalAvg > 0) {
      console.log(`\n[perf] projected 1080-frame master at this config: ${(totalAvg * 1080 / 1000 / 60).toFixed(1)} min (1 worker; SwiftShader saturates all cores, so extra workers do not add throughput)`);
    }
    if (opts.out) {
      fs.mkdirSync(path.dirname(opts.out), { recursive: true });
      fs.writeFileSync(opts.out, JSON.stringify(report, null, 2));
      console.log(`[perf] wrote ${opts.out}`);
    }
    if (opts.json) console.log(JSON.stringify(report));
  } finally {
    await browser.close();
    await vite.close();
  }
}

main().catch((err) => {
  console.error('[PERF FATAL]', err.message);
  process.exit(1);
});
