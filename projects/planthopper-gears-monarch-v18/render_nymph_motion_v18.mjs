import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const req = createRequire('/tmp/v18_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const ROOT = '/home/user/Top1';
const OUT_DIR = path.join(ROOT, 'exports/planthopper-gears-monarch-v18/nymph');
const FR_DIR = '/tmp/v18_nymph_motion_frames';
fs.rmSync(FR_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(FR_DIR, { recursive: true });

const W = Number(process.env.V18_W || 1080);
const H = Number(process.env.V18_H || 1920);
const N = Number(process.env.V18_N || 60);

const vite = await createServer({
  configFile: false,
  root: ROOT,
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { three: '/tmp/v18_runtime/node_modules/three' } },
  server: { host: '127.0.0.1', port: 5202, strictPort: false, fs: { allow: [ROOT, '/tmp/v18_runtime'] } },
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
await page.goto(`http://127.0.0.1:${port}/projects/planthopper-gears-monarch-v18/nymph_proof.html?w=${W}&h=${H}`);
await page.waitForFunction(() => window.__V18_READY__ === true, null, { timeout: 180000 });

// 9:16 vertical hero composition: nymph diagonal across frame, head + wax plume both inside, tarsi on leaf
const VERTICAL_OVERRIDES = {
  look: [-0.22, 0.10, 0.60],
  off: [3.4, 5.6, 2.5],
  fovDeg: 62.0, // 9:16 horizontal FOV ~ 39.5 deg -> ~4.7 mm horizontal coverage at 6.6 mm
  dutch: -0.30,
  focusPoint: [0.35, 0.42, 0.85],
  na: 0.042,
  exposure: 1.26,
};

const t0 = Date.now();
for (let f = 0; f < N; f++) {
  const ph = (2 * Math.PI * f) / N;
  // Elastic load & recoil cycle: C1 periodic, asymmetric power ~1.6 (slow cock, quicker recoil), exact seam f=N-1 -> f=0
  const crouch = Math.pow(0.5 + 0.5 * Math.cos(ph), 1.6);
  const res = await page.evaluate(({ o, crouch, t }) => window.__V18_NYMPH.renderPreset('nymph_portrait', { ...o, crouch, timeSec: t }), {
    o: VERTICAL_OVERRIDES, crouch, t: f / 30.0,
  });
  const b64 = res.dataUrl.split(',')[1];
  fs.writeFileSync(path.join(FR_DIR, `f${String(f).padStart(4, '0')}.png`), Buffer.from(b64, 'base64'));
  if (f % 5 === 0 || f === N - 1) {
    const el = (Date.now() - t0) / 1000;
    console.log(`[NYMPH-MOTION] frame ${f + 1}/${N} crouch=${crouch.toFixed(3)} roll=${res.info.rollDeg.toFixed(2)}° elapsed=${el.toFixed(1)}s eta=${((el / (f + 1)) * (N - f - 1)).toFixed(0)}s`);
  }
}

await browser.close();
await vite.close();

const FFMPEG = '/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2';
const outMp4 = path.join(OUT_DIR, 'V18_Pillar2_LivingNymph_ElasticCrouch_9x16_1080p.mp4');
execFileSync(FFMPEG, [
  '-y', '-stream_loop', '1', '-framerate', '30', '-i', path.join(FR_DIR, 'f%04d.png'),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', outMp4,
], { stdio: 'inherit' });
console.log(`[NYMPH-MOTION] Wrote ${outMp4} (${(fs.statSync(outMp4).size / 1e6).toFixed(2)} MB)`);
