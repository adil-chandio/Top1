// audit_frames.mjs — measure a frame the way an eye does, with numbers.
//   node projects/the-stick-v3/tools/audit_frames.mjs <img> [<img> ...]
// Decodes each JPEG through ffmpeg to raw RGB and reports: luma, saturation, hue spread,
// clipped pixels, gradient energy (detail), edge density, flat-area share, dominant palette.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const FF = '/tmp/v6_runtime/node_modules/@ffmpeg-installer/linux-x64/ffmpeg';
const W = 216, H = 384;   // analysis resolution, 5:1 downscale

function decode(file) {
  const raw = execFileSync(FF, ['-v', 'error', '-i', file, '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
  return raw;
}

function analyse(file) {
  const b = decode(file);
  const n = W * H;
  let sumY = 0, sumS = 0, clipHi = 0, clipLo = 0, nearLo = 0;
  const hueBins = new Array(24).fill(0);
  const hist = new Map();
  const lum = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 3) {
    const r = b[p], g = b[p + 1], bl = b[p + 2];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    lum[i] = y;
    sumY += y;
    const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
    const s = mx === 0 ? 0 : (mx - mn) / mx;
    sumS += s;
    if (mx >= 250 && mn >= 240) clipHi++;
    if (mx <= 6) clipLo++;
    if (mx <= 14) nearLo++;
    if (mx - mn > 12) {
      let h;
      if (mx === r) h = ((g - bl) / (mx - mn)) % 6;
      else if (mx === g) h = (bl - r) / (mx - mn) + 2;
      else h = (r - g) / (mx - mn) + 4;
      const deg = ((h * 60) + 360) % 360;
      hueBins[Math.floor(deg / 15)]++;
    }
    const key = `${r >> 5}-${g >> 5}-${bl >> 5}`;
    hist.set(key, (hist.get(key) || 0) + 1);
  }
  // gradient energy (Sobel) and flat share
  let grad = 0, flat = 0, edges = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const gx = -lum[i - W - 1] - 2 * lum[i - 1] - lum[i + W - 1] + lum[i - W + 1] + 2 * lum[i + 1] + lum[i + W + 1];
      const gy = -lum[i - W - 1] - 2 * lum[i - W] - lum[i - W + 1] + lum[i + W - 1] + 2 * lum[i + W] + lum[i + W + 1];
      const m = Math.hypot(gx, gy) / 4;
      grad += m;
      if (m < 0.6) flat++;
      if (m > 8) edges++;
    }
  }
  const inner = (W - 2) * (H - 2);
  const active = hueBins.reduce((a, b) => a + b, 0);
  let entropy = 0;
  for (const c of hueBins) { if (c > 0) { const p = c / active; entropy -= p * Math.log2(p); } }
  const palette = [...hist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([k, c]) => {
      const [r, g, bl] = k.split('-').map((v) => (Number(v) << 5) + 16);
      return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}(${Math.round((c / n) * 100)}%)`;
    });
  return {
    file: file.split('/').pop(),
    yavg: +(sumY / n).toFixed(1),
    sat: +(sumS / n * 100).toFixed(1),
    hueEntropyBits: +entropy.toFixed(2),
    huesInUse: hueBins.filter((c) => c > n * 0.01).length,
    clipHiPct: +(clipHi / n * 100).toFixed(1),
    clipLoPct: +(clipLo / n * 100).toFixed(1),
    nearBlackPct: +(nearLo / n * 100).toFixed(1),
    detail: +(grad / inner).toFixed(2),
    edgePct: +(edges / inner * 100).toFixed(1),
    flatPct: +(flat / inner * 100).toFixed(1),
    palette,
  };
}

const JSON_MODE = process.argv.includes('--json');
const files = process.argv.slice(2).filter((a) => a !== '--json');
const rows = files.map(analyse);
const keys = ['yavg', 'sat', 'hueEntropyBits', 'huesInUse', 'clipHiPct', 'clipLoPct', 'detail', 'edgePct', 'flatPct'];
const avg = (k) => +(rows.reduce((s, r) => s + r[k], 0) / rows.length).toFixed(2);
if (JSON_MODE) { console.log(JSON.stringify(rows, null, 1)); process.exit(0); }
console.log(['metric', ...rows.map((r) => r.file)].join('\t'));
for (const k of keys) console.log([k, ...rows.map((r) => r[k])].join('\t'));
console.log(['MEAN', ...keys.map((k) => avg(k))].join('\t'));
