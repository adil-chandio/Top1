import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const req = createRequire('/tmp/v18_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const ROOT = '/home/user/Top1';
const OUT_DIR = path.join(ROOT, 'exports/planthopper-gears-monarch-v18');
const FR_DIR = '/tmp/v18_motion_frames';
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(FR_DIR, { recursive: true });

const W = Number(process.env.V18_W || 1080);
const H = Number(process.env.V18_H || 1920);
const N = Number(process.env.V18_N || 60);
const PRESET = process.env.V18_PRESET || 'optical_hero_34';

const vite = await createServer({
  configFile: false,
  root: ROOT,
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { three: '/tmp/v18_runtime/node_modules/three' } },
  server: { host: '127.0.0.1', port: 5199, strictPort: false, fs: { allow: [ROOT, '/tmp/v18_runtime'] } },
  logLevel: 'error',
});
await vite.listen();
const port = vite.httpServer.address().port;

const browser = await chromium.launch({
  executablePath: '/tmp/chromium',
  headless: true,
  env: {
    ...process.env,
    LD_LIBRARY_PATH: '/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader',
    VK_ICD_FILENAMES: '/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json',
    FONTCONFIG_PATH: '/tmp/sparticuz_libs/fonts',
  },
  args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
page.on('pageerror', (e) => console.log('[PAGEERR]', e.message));
await page.goto(`http://127.0.0.1:${port}/projects/planthopper-gears-monarch-v18/hero_proof.html?w=${W}&h=${H}`);
await page.waitForFunction(() => window.__V18_READY__ === true, { timeout: 120000 });

const t0 = Date.now();
for (let f = 0; f < N; f++) {
  // Smooth periodic conjugate roll (-3.8 deg .. +3.8 deg) -> exact C1 loop at f=N-1 -> f=0!
  const ph = (2 * Math.PI * f) / N;
  const rollDeg = 3.8 * Math.sin(ph);
  const res = await page.evaluate(({ PRESET, rollDeg, t }) => window.__V18.renderPreset(PRESET, { rollDeg, timeSec: t }), {
    PRESET, rollDeg, t: f / 30.0,
  });
  const b64 = res.dataUrl.split(',')[1];
  fs.writeFileSync(path.join(FR_DIR, `f${String(f).padStart(4, '0')}.png`), Buffer.from(b64, 'base64'));
  if (f % 6 === 0 || f === N - 1) {
    const el = (Date.now() - t0) / 1000;
    console.log(`[MOTION] frame ${f + 1}/${N} roll=${rollDeg.toFixed(2)}° elapsed=${el.toFixed(1)}s eta=${((el / (f + 1)) * (N - f - 1)).toFixed(0)}s`);
  }
}

await browser.close();
await vite.close();

const FFMPEG = '/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2';
const rawMp4 = path.join(OUT_DIR, `V18_Phase1_${PRESET}_9x16_1080p.mp4`);
execFileSync(FFMPEG, [
  '-y', '-stream_loop', '1', '-framerate', '30', '-i', path.join(FR_DIR, 'f%04d.png'),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', rawMp4,
], { stdio: 'inherit' });
console.log(`[MOTION] Wrote ${rawMp4} (${(fs.statSync(rawMp4).size / 1e6).toFixed(2)} MB)`);
