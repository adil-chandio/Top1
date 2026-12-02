// boot.mjs — make a probe work in a cold sandbox.
//
// Twice now the workspace came back with /tmp wiped: no three, no vite, no chromium, no
// shared libraries. A probe that only works in a warm sandbox is a probe that lies about
// reproducibility. This bootstraps the render runtime from the npm registry (the only
// network this sandbox has besides GitHub) and hands back a ready page.
//
//   import { ensureRuntime, openLab } from './boot.mjs';
//   const { page, close } = await openLab('/projects/the-stick-v3/page_stick_lawlab.html?laws=all');

import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const RT = '/tmp/v6_runtime';
const LIBS = '/tmp/sparticuz_libs';
const ROOT = '/home/user/Top1';

function sh(cmd, args, cwd) {
  return execFileSync(cmd, args, { cwd, stdio: 'pipe', encoding: 'utf8' });
}

export function ensureRuntime({ quiet = false } = {}) {
  const log = (...a) => { if (!quiet) console.log('[boot]', ...a); };

  if (!fs.existsSync(path.join(RT, 'node_modules/three'))) {
    log('installing render runtime (three, vite, playwright-core, chromium)');
    fs.mkdirSync(RT, { recursive: true });
    if (!fs.existsSync(path.join(RT, 'package.json'))) sh('npm', ['init', '-y'], RT);
    sh('npm', ['i', '--no-audit', '--no-fund', 'three@0.160.0', 'vite@5', 'playwright-core',
      '@sparticuz/chromium', '@ffmpeg-installer/ffmpeg'], RT);
  }

  const req = createRequire(path.join(RT, 'package.json'));

  const libDir = path.join(LIBS, 'lib');
  if (!fs.existsSync(libDir)) {
    log('extracting chromium shared libraries');
    const pkg = path.join(RT, 'node_modules/@sparticuz/chromium/bin/al2023.tar.br');
    const tar = '/tmp/al2023.tar';
    fs.writeFileSync(tar, zlib.brotliDecompressSync(fs.readFileSync(pkg)));
    fs.mkdirSync(LIBS, { recursive: true });
    sh('tar', ['-xf', tar, '-C', LIBS]);
  }

  process.env.LD_LIBRARY_PATH = [libDir, path.join(LIBS, 'lib')].join(':');
  if (fs.existsSync(path.join(LIBS, 'fonts'))) process.env.FONTCONFIG_PATH = path.join(LIBS, 'fonts');

  return { req, RT, ROOT, ffmpeg: path.join(RT, 'node_modules/@ffmpeg-installer/linux-x64/ffmpeg') };
}

export async function openLab(relUrl, { width = 1080, height = 1920, readyFlag = '__TYPE_READY__', quiet = false } = {}) {
  const { req, RT, ROOT } = ensureRuntime({ quiet });
  const { createServer } = req('vite');
  const { chromium } = req('playwright-core');
  const chromiumPkg = req('@sparticuz/chromium');
  const chromiumMod = chromiumPkg.default || chromiumPkg;

  const vite = await createServer({
    configFile: false, root: ROOT, logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { three: path.join(RT, 'node_modules/three') } },
    server: { port: 0, host: '127.0.0.1', fs: { allow: [ROOT, RT] } },
  });
  await vite.listen();
  const port = vite.httpServer.address().port;

  const exePath = await chromiumMod.executablePath();
  const browser = await chromium.launch({
    executablePath: exePath, headless: true,
    args: [...(chromiumMod.args || []), '--no-sandbox', '--disable-dev-shm-usage',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('[pageerror]', String(e.message).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 200)); });

  await page.goto(`http://127.0.0.1:${port}${relUrl}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction((flag) => window[flag] === true, readyFlag, { timeout: 180000 });

  return {
    page,
    async close() { await browser.close(); await vite.close(); },
  };
}

export function saveJpeg(b64, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
  return outPath;
}
