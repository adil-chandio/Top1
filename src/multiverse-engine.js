// Stickman Multiverse Odyssey — Ultimate `huashu-art-motion` All-Skills Hybrid Engine!
// Combines ALL 7 Motion/Art Pillars + Signature Transitions in ONE 1920x1080 Film:
//   1. `y5_kinetic_type` (0.00 -> 4.25s)  : Spring-Slam Typography + Color Ribbon Wipe
//   2. `y4_storytime`    (4.25 -> 12.15s) : Marshmallow Bean Host + Urdu VO Lip-Sync + Time-Portal Button
//      ──[ TRANSITIONS.vox_slap  (12.15 -> 12.85s): 12fps Stepped Paper-Card Slap ]──
//   3. `y2_vox`          (12.85 -> 22.15s): Halftone Archival Paper Desk + Polaroids + Red Yarn + Highlighter
//      ──[ TRANSITIONS.kzBloom   (22.15 -> 22.90s): Golden Core Radial Light Bloom ]──
//   4. `y1_kurzgesagt`   (22.90 -> 33.00s): Two-Tone Glowing Cambrian Ocean + Anomalocaris & Stickman Diver
//      ──[ TRANSITIONS.cardFlip  (33.00 -> 33.80s): 120-Slice 3D Perspective Card Flip ]──
//   5. `t1_3b1b`         (33.80 -> 42.20s): Pure Black Manim Coordinate Grid + Live Curve Morph + Equation + IK Stickman
//      ──[ Pixel-Grid Quantize   (42.20 -> 42.85s): Progressive Mosaic Warp ]──
//   6. `14_8bit`         (42.85 -> 47.60s): True 240x135 Low-Res NES Pixel Engine (8x Nearest-Neighbor) + Coin Jump
//      ──[ Sunburst Flare Dissolve (47.60 -> 48.35s) ]──
//   7. `35_shinkai`      (48.35 -> 56.00s): Towering Cumulonimbus Sky + Cel-Shaded Rim-Lit Stickman + Tyndall Rays & Anamorphic Lens Flare!

import { drawAnomalocaris, KMO } from './anomalocaris-engine.js';
import { MULTI_VO_ENV } from './multiverse-vo-env.js';
import { RIG } from './stickman-engine.js';
import { drawStoryBean } from './storytime-engine.js';

export const MULTI_W = 1920;
export const MULTI_H = 1080;
export const MULTI_DURATION = 56.0;
export const MULTI_FPS = 30;

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const step = (t, fps) => Math.floor(t * fps) / fps;

function rng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

const quartOut = (p) => { p = clamp(p); return 1 - Math.pow(1 - p, 4); };
const expoOut = (p) => { p = clamp(p); return p >= 1 ? 1 : 1 - Math.pow(2, -10 * p); };

export const MULTI_CHAPTERS = [
  { id: 1, at: 0.0, title: 'Y5 Kinetic Type Hook', label: '0:00 · Kinetic Type' },
  { id: 2, at: 4.3, title: 'Y4 Storytime Portal Desk', label: '0:04 · Storytime' },
  { id: 3, at: 12.8, title: 'Y2 Vox Paper Collage', label: '0:13 · Vox Slap' },
  { id: 4, at: 22.9, title: 'Y1 Kurzgesagt Neon Sea', label: '0:23 · kzBloom' },
  { id: 5, at: 33.8, title: 'T1 3Blue1Brown Math', label: '0:34 · 3D CardFlip' },
  { id: 6, at: 42.9, title: '14_8bit NES Pixel World', label: '0:43 · 8-Bit Warp' },
  { id: 7, at: 48.4, title: '35_shinkai Sunset Finale', label: '0:48 · Shinkai Sky' },
];

export const MULTI_CAPTIONS = [
  [0.45, 4.10, 'Kya ho agar hamara Stickman ek hi video mein SAARI animation duniyaon ka safar kare?'],
  [4.35, 8.60, 'Abhi to yeh apni Storytime desk par baitha tha...'],
  [8.70, 12.05, '...aur achanak TIME-PORTAL ka laal button daba baitha!'],
  [12.85, 17.20, 'Seedha gira VOX-style ki kaghazi maiz par!'],
  [17.30, 22.05, 'Jahan puranay naqshay, laal dhaagay aur highlighters har raaz jor detay hain!'],
  [22.90, 27.60, 'Aur phir roshni ke dhamakay se khula KURZGESAGT ka neon samandar...'],
  [27.70, 32.85, '...jahan lakhon saal puranay jaandaar andheray mein chamaktay hain!'],
  [33.80, 38.00, 'Aglay hi pal kainaat badal gayi KHALIS RIYAZI (3Blue1Brown) ke graph mein...'],
  [38.10, 42.10, '...jahan Stickman ki har harkat ek khoobsurat formula hai!'],
  [42.90, 47.45, 'Phir 8-BIT PIXEL GAME mein chhalaang lagatay hue...'],
  [48.35, 51.35, '...aakhir mein SHINKAI ke sunehri aasman...'],
  [51.45, 54.80, '...aur chamaktay badalon ke neechay kya shandar ikhtitaam hua!'],
];

// Scratch offscreen canvas pool (works identically in Browser HTMLCanvasElement & Node @napi-rs/canvas!)
let scratchMap = new Map();
function getScratch(key, createLike, w = MULTI_W, h = MULTI_H) {
  let entry = scratchMap.get(key);
  if (!entry || entry.w !== w || entry.h !== h) {
    let cv;
    if (typeof document !== 'undefined' && document.createElement) {
      cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
    } else {
      // Clone constructor from active @napi-rs/canvas instance!
      cv = new createLike.constructor(w, h);
    }
    entry = { cv, ctx: cv.getContext('2d'), w, h };
    scratchMap.set(key, entry);
  }
  entry.ctx.setTransform(1, 0, 0, 1, 0, 0);
  entry.ctx.globalAlpha = 1;
  entry.ctx.clearRect(0, 0, w, h);
  return entry;
}

// ============================================================================
// SIGNATURE HUASHU TRANSITIONS (Ported verbatim from `spacex/transitions/*.js`)
// ============================================================================

// 1. `TRANSITIONS.vox_slap`: Next scene slaps onto desk like tilted cardstock at 12fps!
export function transitionVoxSlap(c, canvasA, canvasB, p) {
  const n = 9; // ~0.75s * 12fps
  const q = Math.floor(clamp(p) * n + 1e-6) / n;
  const e = quartOut(q);
  c.drawImage(canvasA, 0, 0);
  c.save();
  c.fillStyle = `rgba(30, 20, 10, ${(0.22 * e).toFixed(3)})`;
  c.fillRect(0, 0, MULTI_W, MULTI_H);
  c.restore();

  c.save();
  c.translate(MULTI_W / 2 + (1 - e) * MULTI_W * 1.08, MULTI_H / 2 + (1 - e) * 120);
  c.rotate((1 - e) * 0.16);
  const s = 1 + 0.03 * (1 - e);
  c.scale(s, s);
  c.shadowColor = 'rgba(40, 30, 20, 0.45)';
  c.shadowBlur = 40 * (1 - e) + 6;
  c.shadowOffsetX = 10;
  c.shadowOffsetY = 18;
  c.drawImage(canvasB, -MULTI_W / 2, -MULTI_H / 2);
  c.restore();
}

// 2. `TRANSITIONS.kzBloom`: Warm golden core (#F9EF93) expands to radial light field, settles 1.1x -> 1.0x!
export function transitionKzBloom(c, canvasA, canvasB, p, cx = MULTI_W / 2, cy = MULTI_H / 2) {
  const k = 0.48;
  const veil = (a) => {
    if (a <= 0) return;
    c.save();
    c.globalAlpha = Math.min(1, a);
    c.fillStyle = '#FFF8DC';
    c.fillRect(0, 0, MULTI_W, MULTI_H);
    c.restore();
  };
  if (p < k) {
    const q = p / k;
    const s = 1 + 0.06 * q * q;
    c.save();
    c.translate(cx, cy);
    c.scale(s, s);
    c.translate(-cx, -cy);
    c.drawImage(canvasA, 0, 0);
    c.restore();

    const r = 40 + Math.pow(q, 2.1) * 2500;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255, 253, 240, 0.90)');
    g.addColorStop(0.3, 'rgba(249, 239, 147, 0.74)');
    g.addColorStop(0.62, 'rgba(250, 204, 18, 0.56)');
    g.addColorStop(1, 'rgba(244, 131, 1, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, MULTI_W, MULTI_H);
    veil(KMO.smooth(Math.max(0, (q - 0.55) / 0.45)) * 0.55);
  } else {
    const q = (p - k) / (1 - k);
    const e = KMO.k75(q);
    const s = 1.1 - 0.1 * e;
    c.save();
    c.translate(cx, cy);
    c.scale(s, s);
    c.translate(-cx, -cy);
    c.drawImage(canvasB, 0, 0);
    c.restore();

    const r = 2600 * (1 - e) + 60;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255, 253, 240, ${(0.9 * (1 - e)).toFixed(3)})`);
    g.addColorStop(0.5, `rgba(249, 239, 147, ${(0.6 * (1 - e)).toFixed(3)})`);
    g.addColorStop(1, 'rgba(250, 204, 18, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, MULTI_W, MULTI_H);
    veil(Math.pow(1 - q, 2.2) * 0.55);
  }
}

// 3. `TRANSITIONS.cardFlip`: 120-slice 3D perspective vertical-axis card flip!
export function transitionCardFlip(c, canvasA, canvasB, p, bg = '#0B1520') {
  const e = KMO.cubicInOut(clamp(p));
  const ang = e * Math.PI;
  const s = 1 - 0.24 * Math.sin(Math.PI * e);
  const front = ang < Math.PI / 2;
  const img = front ? canvasA : canvasB;
  const a = front ? ang : ang - Math.PI;
  const cs = Math.cos(a);
  const sn = Math.sin(a);
  const d = 2600;
  const N = 120;
  const sw = MULTI_W / N;

  c.fillStyle = bg;
  c.fillRect(0, 0, MULTI_W, MULTI_H);

  const proj = (u) => {
    const f = d / (d + u * sn);
    return [MULTI_W / 2 + u * cs * f * s, f];
  };
  const [xl, fl] = proj(-MULTI_W / 2);
  const [xr, fr] = proj(MULTI_W / 2);
  const k = Math.sin(Math.PI * e);
  if (k < 0.002) {
    c.drawImage(img, 0, 0);
    return;
  }

  c.save();
  c.globalAlpha = 0.35 * k;
  c.fillStyle = '#000000';
  c.beginPath();
  c.moveTo(xl + 18, MULTI_H / 2 - (MULTI_H * fl * s) / 2 + 24);
  c.lineTo(xr + 18, MULTI_H / 2 - (MULTI_H * fr * s) / 2 + 24);
  c.lineTo(xr + 18, MULTI_H / 2 + (MULTI_H * fr * s) / 2 + 24);
  c.lineTo(xl + 18, MULTI_H / 2 + (MULTI_H * fl * s) / 2 + 24);
  c.closePath();
  c.fill();
  c.restore();

  for (let i = 0; i < N; i++) {
    const [x0, f0] = proj(-MULTI_W / 2 + i * sw);
    const [x1, f1] = proj(-MULTI_W / 2 + (i + 1) * sw);
    const h = ((MULTI_H * (f0 + f1)) / 2) * s;
    const lo = Math.min(x0, x1);
    const w = Math.abs(x1 - x0) + 0.9;
    if (w < 0.85) continue;
    c.drawImage(img, i * sw, 0, sw, MULTI_H, lo, MULTI_H / 2 - h / 2, w, h);
  }

  c.save();
  c.globalAlpha = k;
  c.strokeStyle = '#38BDF8';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(xl, MULTI_H / 2 - (MULTI_H * fl * s) / 2);
  c.lineTo(xr, MULTI_H / 2 - (MULTI_H * fr * s) / 2);
  c.lineTo(xr, MULTI_H / 2 + (MULTI_H * fr * s) / 2);
  c.lineTo(xl, MULTI_H / 2 + (MULTI_H * fl * s) / 2);
  c.closePath();
  c.stroke();
  c.restore();
}

// Top-left Era Style HUD Pill (auto-measures exact text width so zero overflow!)
function drawStyleIndicator(c, code, name, accent) {
  c.save();
  c.font = '800 21px monospace';
  const wCode = c.measureText(code).width;
  c.font = '700 21px sans-serif';
  const subText = `  ·  ${name}`;
  const wSub = c.measureText(subText).width;
  const pillW = 68 + wCode + wSub + 34;

  c.fillStyle = 'rgba(10, 14, 23, 0.88)';
  c.beginPath();
  c.roundRect(44, 38, pillW, 56, 28);
  c.fill();
  c.strokeStyle = accent;
  c.lineWidth = 2.5;
  c.stroke();

  c.fillStyle = accent;
  c.beginPath();
  c.arc(74, 66, 8.5, 0, TAU);
  c.fill();

  c.fillStyle = accent;
  c.font = '800 21px monospace';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillText(code, 94, 67);

  c.fillStyle = '#F8FAFC';
  c.font = '700 21px sans-serif';
  c.fillText(subText, 94 + wCode, 67);
  c.restore();
}

// ============================================================================
// SCENE 1 (0.00 -> 4.25s): `y5_kinetic_type` — Kinetic Typography + Ribbon Wipe!
// ============================================================================
function renderSceneKinetic(c, t) {
  // Page 1 (0.00 -> 2.15s): #FFD23F Yellow bg + #111111 Ink ("7 HUASHU SKILLS")
  // Page 2 (2.15 -> 4.25s): #FF5A36 Coral-Orange bg + #FFFFFF Ink ("1 STICKMAN ODYSSEY")
  const isPage2 = t >= 2.15;
  const bg = isPage2 ? '#FF5A36' : '#FFD23F';
  const fg = isPage2 ? '#FFFFFF' : '#111111';
  const acc = isPage2 ? '#FFD23F' : '#FF5A36';

  c.fillStyle = bg;
  c.fillRect(0, 0, MULTI_W, MULTI_H);

  // Giant low-contrast drifting background index ("01" / "02") per `y5_kinetic_type.js`!
  c.save();
  c.fillStyle = isPage2 ? 'rgba(255,255,255,0.11)' : 'rgba(17,17,17,0.08)';
  c.font = '900 540px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(isPage2 ? '02' : '01', MULTI_W * 0.76 - t * 28, MULTI_H * 0.54);
  c.restore();

  // Progress rail top-right (01 / 02)
  c.fillStyle = fg;
  c.font = '800 28px monospace';
  c.textAlign = 'right';
  c.fillText(isPage2 ? '02 / 07  MULTIVERSE' : '01 / 07  HUASHU HYBRID', MULTI_W - 68, 72);

  // Main Headline slams in with 108% spring overshoot (`backOut`)!
  const localT = isPage2 ? t - 2.15 : t - 0.15;
  const slam = KMO.backOut(clamp(localT / 0.38), 1.45);
  const mainWord = isPage2 ? '1 STICKMAN ODYSSEY' : 'ALL 7 HUASHU SKILLS';
  const subWord = isPage2
    ? 'Y5 KINETIC  ->  Y4 STORY  ->  Y2 VOX  ->  Y1 KURZGESAGT  ->  T1 MATH  ->  8-BIT  ->  SHINKAI'
    : 'PURE DETERMINISTIC CODE  ·  ZERO AI VIDEO SLOP';

  c.save();
  c.translate(MULTI_W / 2, MULTI_H / 2 - 28);
  c.scale(Math.max(0.01, slam), Math.max(0.01, slam));

  // Highlighter brush sweep behind keyword!
  const hiP = clamp((localT - 0.32) / 0.35);
  if (hiP > 0) {
    c.fillStyle = acc;
    c.beginPath();
    c.roundRect(-640, -78, 1280 * quartOut(hiP), 148, 22);
    c.fill();
  }

  c.fillStyle = hiP > 0.3 ? (isPage2 ? '#111111' : '#FFFFFF') : fg;
  c.font = '900 112px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(mainWord, 0, 0);
  c.restore();

  // Sub-line rises smoothly out of slot!
  const subP = quartOut(clamp((localT - 0.22) / 0.42));
  c.save();
  c.beginPath();
  c.rect(120, MULTI_H / 2 + 75, MULTI_W - 240, 70);
  c.clip();
  c.fillStyle = fg;
  c.font = '800 28px sans-serif';
  c.textAlign = 'center';
  c.fillText(subWord, MULTI_W / 2, MULTI_H / 2 + 118 + (1 - subP) * 58);
  c.restore();

  // Color-ribbon wipe right before page switch (1.90 -> 2.22s) and before Scene 2 (4.00 -> 4.32s)
  for (const [wt, col1, col2] of [[1.92, '#14213D', '#FF5A36'], [4.02, '#14213D', '#FAF7F0']]) {
    if (t >= wt && t <= wt + 0.34) {
      const wp = (t - wt) / 0.34;
      const x0 = lerp(-MULTI_W, MULTI_W, quartOut(clamp(wp * 1.25)));
      const x1 = lerp(-MULTI_W, MULTI_W, quartOut(clamp((wp - 0.16) * 1.25)));
      c.fillStyle = col1;
      c.fillRect(x0, 0, MULTI_W, MULTI_H);
      c.fillStyle = col2;
      c.fillRect(x1, 0, MULTI_W, MULTI_H);
    }
  }

  drawStyleIndicator(c, 'y5_kinetic_type', 'Kinetic Typography', '#111111');
}

// ============================================================================
// SCENE 2 (4.25 -> 12.60s): `y4_storytime` — Bean Host + Time-Portal Red Button!
// ============================================================================
function renderSceneStorytime(c, t) {
  const ts = step(t, 24);
  c.fillStyle = '#FAF7F0';
  c.fillRect(0, 0, MULTI_W, MULTI_H);

  // Minimalist warm room frame & wall clock
  c.strokeStyle = '#E6DFD1';
  c.lineWidth = 4;
  c.strokeRect(130, 120, 420, 250);
  c.fillStyle = '#EFE9DC';
  c.fillRect(148, 138, 384, 214);
  c.fillStyle = '#18181B';
  c.font = '800 28px sans-serif';
  c.textAlign = 'center';
  c.fillText('DO NOT PRESS!', 340, 252);

  // Mouth lip-sync from MULTI_VO_ENV on twos (12fps)
  const f12 = Math.floor(t * 12) * 2;
  const env = MULTI_VO_ENV[Math.min(MULTI_VO_ENV.length - 1, Math.max(0, f12))] || 0;
  const mouth = env > 0.46 ? 2 : env > 0.15 ? 1 : 0;

  // Pose switches at 8.7s (notices shiny red button) and 10.45s (SLAMS button -> portal vortex opens!)
  const pressing = t >= 10.45;
  const curious = t >= 8.65 && !pressing;
  const snapP = pressing ? clamp((ts - 10.45) / 0.14) : curious ? clamp((ts - 8.65) / 0.14) : 1;
  const squash = 1 + 0.08 * Math.sin(snapP * Math.PI) * (1 - snapP);

  // Swirling Multiverse Portal behind host once button is pressed at 10.45s!
  if (pressing) {
    const pp = KMO.backOut(clamp((t - 10.45) / 0.65), 1.3);
    const pr = 390 * pp;
    const g = c.createRadialGradient(MULTI_W / 2, 470, 20, MULTI_W / 2, 470, pr);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.35, '#38BDF8');
    g.addColorStop(0.72, '#6366F1');
    g.addColorStop(1, 'rgba(99, 102, 241, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(MULTI_W / 2, 470, pr, 0, TAU);
    c.fill();
  }

  drawStoryBean(c, {
    x: MULTI_W / 2 - 70,
    y: 785,
    s: 145,
    pose: {
      l: pressing ? [-1.35, -0.75] : curious ? [-1.0, 0.55] : [-0.92, 1.05],
      r: pressing ? [2.15, 0.85] : curious ? [1.75, 0.15] : [1.12, 0.45],
    },
    expr: pressing ? 'shock' : curious ? 'happy' : 'talk',
    look: pressing || curious ? [0.8, 0.2] : [0, 0],
    squash,
    mouth: pressing && t > 11.4 ? 2 : mouth,
    blink: Math.abs((ts % 3.4) - 1.9) < 0.06,
  });

  // Desk Foreground
  c.fillStyle = '#D9CBB5';
  c.fillRect(0, 745, MULTI_W, 335);
  c.strokeStyle = '#18181B';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(0, 745);
  c.lineTo(MULTI_W, 745);
  c.stroke();

  // Giant Shiny Red "MULTIVERSE PORTAL" Button on Desk (x = 1155, y = 745)!
  const btnDepress = pressing ? 16 : 0;
  c.fillStyle = '#3F3F46';
  c.strokeStyle = '#18181B';
  c.lineWidth = 6;
  c.beginPath();
  c.roundRect(1065, 715, 190, 36, 12);
  c.fill();
  c.stroke();

  c.fillStyle = pressing ? '#EF4444' : '#DC2626';
  c.beginPath();
  c.roundRect(1090, 672 + btnDepress, 140, 48 - btnDepress * 0.6, 22);
  c.fill();
  c.stroke();

  c.fillStyle = '#18181B';
  c.font = '800 22px sans-serif';
  c.textAlign = 'center';
  c.fillText('TIME PORTAL', 1160, 785);

  drawStyleIndicator(c, 'y4_storytime', 'Bean Avatar + 12fps Lip-Sync', '#F59E0B');
}

// ============================================================================
// SCENE 3 (12.15 -> 22.85s): `y2_vox` — Archival Paper Desk, Halftone Prints, Red Yarn & Highlighter!
// ============================================================================
const VOX_FIBERS = (() => {
  const r = rng(202);
  return Array.from({ length: 220 }, () => ({
    x: r() * MULTI_W,
    y: r() * MULTI_H,
    len: 6 + r() * 16,
    ang: r() * TAU,
    a: 0.06 + r() * 0.10,
  }));
})();

function renderSceneVox(c, t) {
  const lt = Math.max(0, t - 12.15);
  const ts12 = step(lt, 12); // Stepped 12fps stop-motion paper feel per `y2_vox.js`!

  // Warm archival kraft-cream paper tabletop (`#E4DDCF`) + subtle paper fibers & 45-deg halftone dots
  c.fillStyle = '#E4DDCF';
  c.fillRect(0, 0, MULTI_W, MULTI_H);

  // Subtle architectural grid lines
  c.strokeStyle = 'rgba(80, 110, 140, 0.14)';
  c.lineWidth = 1.5;
  for (let x = 80; x < MULTI_W; x += 80) {
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, MULTI_H); c.stroke();
  }
  for (let y = 80; y < MULTI_H; y += 80) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(MULTI_W, y); c.stroke();
  }

  for (const f of VOX_FIBERS) {
    c.strokeStyle = `rgba(110, 95, 70, ${f.a.toFixed(3)})`;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(f.x, f.y);
    c.lineTo(f.x + Math.cos(f.ang) * f.len, f.y + Math.sin(f.ang) * f.len);
    c.stroke();
  }

  // Smooth 60fps Vox camera push-in onto the Polaroid & Index Card!
  const zoomP = KMO.smooth(clamp((lt - 4.2) / 2.2));
  const camZ = lerp(1.0, 1.14, zoomP);
  const camX = lerp(MULTI_W / 2, 1120, zoomP);
  const camY = lerp(MULTI_H / 2, 515, zoomP);

  c.save();
  c.translate(MULTI_W / 2, MULTI_H / 2);
  c.scale(camZ, camZ);
  c.translate(-camX, -camY);

  // Card 1 (Left): Vintage Polaroid Print with masking tape + Halftone Stickman Explorer!
  c.save();
  c.translate(545, 515);
  c.rotate(-0.055);
  c.fillStyle = 'rgba(30, 22, 14, 0.22)';
  c.fillRect(-290 + 10, -250 + 14, 580, 490);
  c.fillStyle = '#F6F4EE';
  c.fillRect(-290, -250, 580, 490);

  // Inner halftone archival photo frame
  c.fillStyle = '#C9C2B2';
  c.fillRect(-258, -218, 516, 365);
  // Halftone dot matrix inside photo
  c.fillStyle = 'rgba(23, 23, 22, 0.16)';
  for (let py = -205; py < 135; py += 14) {
    for (let px = -245; px < 245; px += 14) {
      c.beginPath();
      c.arc(px, py, 2.6, 0, TAU);
      c.fill();
    }
  }

  // Cutout Newspaper Stickman Detective inside Polaroid (stepped at 12fps!)
  const detBob = Math.sin(ts12 * 5) * 6;
  c.strokeStyle = '#171716';
  c.lineWidth = 14;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(0, -85 + detBob, 38, 0, TAU);
  c.moveTo(0, -47 + detBob);
  c.lineTo(0, 68 + detBob);
  c.moveTo(0, -18 + detBob);
  c.lineTo(78, -52 + detBob); // holding magnifying glass!
  c.moveTo(0, -18 + detBob);
  c.lineTo(-64, 24 + detBob);
  c.moveTo(0, 68 + detBob);
  c.lineTo(-45, 138);
  c.moveTo(0, 68 + detBob);
  c.lineTo(48, 138);
  c.stroke();

  // Magnifying glass
  c.fillStyle = 'rgba(255, 230, 100, 0.45)';
  c.beginPath();
  c.arc(102, -72 + detBob, 30, 0, TAU);
  c.fill();
  c.stroke();

  // Torn-edge black label strip at bottom of Polaroid (`MD.print`)
  c.fillStyle = '#171716';
  c.fillRect(-258, 168, 395, 48);
  c.fillStyle = '#F6F4EE';
  c.font = '800 24px monospace';
  c.textAlign = 'left';
  c.fillText('EXHIBIT A: STICKMAN #01', -240, 199);

  // Translucent masking tape at top
  c.fillStyle = 'rgba(238, 224, 185, 0.78)';
  c.fillRect(-85, -272, 170, 38);
  c.restore();

  // Card 2 (Right): Ruled Vox Index Card sliding in at lt=1.2s (12fps stepped!)
  const slideP = quartOut(clamp((ts12 - 0.8) / 0.65));
  if (slideP > 0) {
    c.save();
    c.translate(lerp(MULTI_W + 360, 1305, slideP), 505);
    c.rotate(0.035);
    c.fillStyle = 'rgba(30, 22, 14, 0.20)';
    c.fillRect(-330 + 10, -230 + 14, 660, 450);
    c.fillStyle = '#FAF8F3';
    c.fillRect(-330, -230, 660, 450);

    // Red top margin + blue ruled index lines (`y2_vox.js`)
    c.strokeStyle = 'rgba(184, 67, 63, 0.55)';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(-330, -145); c.lineTo(330, -145); c.stroke();
    c.strokeStyle = 'rgba(80, 140, 200, 0.28)';
    c.lineWidth = 2;
    for (let ry = -85; ry <= 165; ry += 55) {
      c.beginPath(); c.moveTo(-330, ry); c.lineTo(330, ry); c.stroke();
    }

    // Yellow Highlighter Sweep at lt = 4.2s!
    const hiSweep = quartOut(clamp((ts12 - 4.1) / 0.55));
    if (hiSweep > 0) {
      c.fillStyle = 'rgba(255, 226, 70, 0.78)';
      c.fillRect(-290, -78, 560 * hiSweep, 52);
    }

    c.fillStyle = '#171716';
    c.font = '800 32px monospace';
    c.textAlign = 'left';
    c.fillText('CLASSIFIED: MULTIVERSE MAP', -285, -175);
    c.font = '800 34px sans-serif';
    c.fillText('NEXT JUMP -> CAMBRIAN SEA', -280, -42);
    c.font = '700 26px monospace';
    c.fillStyle = '#4B5563';
    c.fillText('DEPTH: -508,000,000 YEARS', -280, 25);
    c.fillText('STATUS: PORTAL LOCKED [OK]', -280, 82);

    // Hand-drawn Red Marker Circle around "CAMBRIAN SEA" at lt = 5.1s!
    const circP = quartOut(clamp((ts12 - 5.0) / 0.6));
    if (circP > 0) {
      c.strokeStyle = '#B8433F';
      c.lineWidth = 6;
      c.beginPath();
      c.ellipse(125, -48, 175, 44, -0.04, 0, TAU * circP);
      c.stroke();
    }
    c.restore();
  }

  // Red Investigation Pushpins & Connecting String (`#B8433F`)!
  const yarnP = clamp((ts12 - 1.8) / 0.75);
  if (yarnP > 0) {
    const xA = 560;
    const yA = 278;
    const xB = lerp(xA, 1295, yarnP);
    const yB = lerp(yA, 290, yarnP);

    c.strokeStyle = '#B8433F';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(xA, yA);
    c.quadraticCurveTo((xA + xB) / 2, 345, xB, yB);
    c.stroke();

    for (const [px, py] of [[xA, yA], ...(yarnP > 0.95 ? [[1295, 290]] : [])]) {
      c.fillStyle = '#B8433F';
      c.beginPath();
      c.arc(px, py, 14, 0, TAU);
      c.fill();
      c.fillStyle = '#FCA5A5';
      c.beginPath();
      c.arc(px - 4, py - 4, 4, 0, TAU);
      c.fill();
    }
  }

  c.restore();
  drawStyleIndicator(c, 'y2_vox', 'Halftone Collage + 12fps Yarn', '#B8433F');
}

// ============================================================================
// SCENE 4 (22.15 -> 33.75s): `y1_kurzgesagt` — Neon Bioluminescent Sea + Diver!
// ============================================================================
function renderSceneKurzgesagt(c, t) {
  const sky = c.createLinearGradient(0, 0, 0, MULTI_H);
  sky.addColorStop(0, '#06131C');
  sky.addColorStop(0.6, '#0A1E2B');
  sky.addColorStop(1, '#0F2B3C');
  c.fillStyle = sky;
  c.fillRect(0, 0, MULTI_W, MULTI_H);

  // Volumetric cyan rays
  for (let i = 0; i < 5; i++) {
    const rx = 260 + i * 360 + Math.sin(t * 0.6 + i) * 24;
    const g = c.createLinearGradient(rx, 0, rx + 130, MULTI_H * 0.85);
    g.addColorStop(0, 'rgba(50, 186, 238, 0.11)');
    g.addColorStop(1, 'rgba(50, 186, 238, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(rx - 65, 0);
    c.lineTo(rx + 85, 0);
    c.lineTo(rx + 250, MULTI_H * 0.88);
    c.lineTo(rx - 15, MULTI_H * 0.88);
    c.closePath();
    c.fill();
  }

  // Flat parallax ridges
  c.fillStyle = '#123449';
  c.beginPath();
  c.moveTo(0, MULTI_H);
  for (let x = 0; x <= MULTI_W; x += 50) {
    c.lineTo(x, MULTI_H - 135 - Math.sin(x * 0.005 + t * 0.6) * 32);
  }
  c.lineTo(MULTI_W, MULTI_H);
  c.closePath();
  c.fill();

  // Glowing Plankton orbs
  const r = rng(99);
  for (let i = 0; i < 65; i++) {
    const px = (r() * MULTI_W + t * (15 + i % 20)) % MULTI_W;
    const py = r() * (MULTI_H - 140);
    c.fillStyle = i % 3 === 0 ? '#FEF08A' : '#A5F3FC';
    c.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(t * 2 + i));
    c.beginPath();
    c.arc(px, py, 2 + (i % 4), 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;

  // Two-tone Glowing Anomalocaris + Stickman Scuba Diver riding/swimming alongside!
  drawAnomalocaris(c, {
    x: MULTI_W * 0.54,
    y: 430 + Math.sin(t * 2.3) * 12,
    scale: 1.45,
    t,
    silhouette: 0,
    highlightEye: 0.4,
    curlArms: 0.3,
  });

  // Stickman Scuba Diver waving in Kurzgesagt flat style!
  c.save();
  c.translate(MULTI_W * 0.46, 715 + Math.sin(t * 2.6) * 10);
  c.scale(1.45, 1.45);
  c.fillStyle = '#FACC12';
  c.beginPath(); c.roundRect(-48, -36, 92, 28, 14); c.fill();
  c.strokeStyle = '#F8FAFC';
  c.lineCap = 'round';
  c.lineWidth = 22;
  const kick = Math.sin(t * 6) * 14;
  c.beginPath();
  c.moveTo(-85, 0); c.lineTo(-195, -12 - kick);
  c.moveTo(-85, 0); c.lineTo(45, -2);
  c.moveTo(32, -6); c.quadraticCurveTo(75, -45, 102, -82);
  c.stroke();
  c.fillStyle = '#32BAEE';
  c.beginPath(); c.ellipse(-225, -14 - kick, 34, 11, 0.1, 0, TAU); c.fill();
  c.fillStyle = '#F8FAFC';
  c.beginPath(); c.arc(92, -4, 34, 0, TAU); c.fill();
  c.fillStyle = '#091E2C';
  c.beginPath(); c.roundRect(90, -22, 34, 28, 10); c.fill();
  c.fillStyle = '#32BAEE';
  c.beginPath(); c.roundRect(94, -18, 26, 20, 7); c.fill();
  c.restore();

  // Kurzgesagt Floating Info Pill (`backOut` pop!)
  const pillP = KMO.backOut(clamp((t - 23.4) / 0.48), 1.35);
  c.save();
  c.translate(MULTI_W - 380, 95);
  c.scale(pillP, pillP);
  c.fillStyle = '#0D2535';
  c.beginPath(); c.roundRect(-270, -40, 540, 80, 40); c.fill();
  c.fillStyle = '#FACC12';
  c.beginPath(); c.arc(-235, 0, 10, 0, TAU); c.fill();
  c.fillStyle = '#F8FAFC';
  c.font = '800 25px sans-serif';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText('KURZGESAGT FLAT-GLOW WORLD', -210, -10);
  c.fillStyle = '#32BAEE';
  c.font = '700 18px sans-serif';
  c.fillText('ZERO OUTLINES · TWO-TONE SHADING', -210, 18);
  c.restore();

  drawStyleIndicator(c, 'y1_kurzgesagt', 'Two-Tone Flat Glow + Scale', '#32BAEE');
}

// ============================================================================
// SCENE 5 (33.00 -> 42.80s): `t1_3b1b` — Manim Black Space, Live Morphing Wave & IK Stickman!
// ============================================================================
function renderScene3b1b(c, t) {
  const lt = Math.max(0, t - 33.4);
  // Pure Manim Black `#000000`
  c.fillStyle = '#000000';
  c.fillRect(0, 0, MULTI_W, MULTI_H);

  // Manim Coordinate Plane (`BLUE_E` subtle grid + white axes) on right 60% of stage!
  const gx0 = 760;
  const gx1 = 1810;
  const gyMid = 530;
  const gridAppear = KMO.smooth(clamp(lt / 0.9));

  c.save();
  c.globalAlpha = gridAppear;
  c.strokeStyle = 'rgba(28, 117, 138, 0.34)'; // Manim TEAL_E / BLUE_E grid
  c.lineWidth = 1.5;
  for (let x = gx0; x <= gx1; x += 75) {
    c.beginPath(); c.moveTo(x, 170); c.lineTo(x, 890); c.stroke();
  }
  for (let y = 170; y <= 890; y += 72) {
    c.beginPath(); c.moveTo(gx0, y); c.lineTo(gx1, y); c.stroke();
  }

  // Coordinate Axes
  c.strokeStyle = '#ECECEC';
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(gx0, gyMid);
  c.lineTo(gx0 + (gx1 - gx0) * gridAppear, gyMid);
  c.moveTo(gx0 + 75, 890);
  c.lineTo(gx0 + 75, 890 - 720 * gridAppear);
  c.stroke();
  c.restore();

  // Signature 3b1b Curve Create -> Transform!
  // At lt = 4.2s (t = 37.6s), pure Sine Wave smoothly morphs into Fourier Harmonic Wave (`YELLOW` -> `BLUE_C`)!
  const drawP = KMO.smooth(clamp((lt - 0.5) / 1.4));
  const morphP = KMO.smooth(clamp((lt - 4.2) / 1.5));

  const waveYAt = (xNorm) => {
    const ph = xNorm * TAU * 2.0 - t * 2.8;
    const ySin = Math.sin(ph) * 145;
    const yFourier = (Math.sin(ph) + 0.42 * Math.sin(3 * ph) + 0.22 * Math.cos(5 * ph)) * 125;
    return gyMid - lerp(ySin, yFourier, morphP);
  };

  if (drawP > 0) {
    c.save();
    c.strokeStyle = morphP > 0.5 ? '#58C4DD' : '#FFFF00'; // Manim BLUE_C / YELLOW
    c.lineWidth = 6;
    c.shadowColor = morphP > 0.5 ? '#58C4DD' : '#FFFF00';
    c.shadowBlur = 16;
    c.beginPath();
    const maxX = gx0 + (gx1 - gx0) * drawP;
    for (let x = gx0; x <= maxX; x += 6) {
      const xn = (x - gx0) / (gx1 - gx0);
      const y = waveYAt(xn);
      if (x === gx0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.restore();

    // Glowing `RIG.ik2` Vector Stickman surfing LIVE on the Manim Curve + Tangent Vector Arrow!
    const surfXn = 0.48 + 0.22 * Math.sin(t * 1.4);
    const sx = gx0 + surfXn * (gx1 - gx0);
    const sy = waveYAt(surfXn);
    const slope = (waveYAt(surfXn + 0.01) - sy) / (0.01 * (gx1 - gx0));
    const tangAng = Math.atan(slope);

    // Yellow Manim Indicate Box & Tangent Vector!
    c.save();
    c.translate(sx, sy);
    c.strokeStyle = '#83C167'; // Manim GREEN_C tangent vector!
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(-85 * Math.cos(tangAng), -85 * Math.sin(tangAng));
    c.lineTo(95 * Math.cos(tangAng), 95 * Math.sin(tangAng));
    c.stroke();

    // Glowing wireframe IK Stickman surfing!
    const hip = [0, -52];
    const sh = [6, -108];
    const footL = RIG.ik2(hip, [-26, 0], 34, 34, 1);
    const footR = RIG.ik2(hip, [28, 0], 34, 34, 1);
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(8, -130, 17, 0, TAU);
    c.moveTo(hip[0], hip[1]); c.lineTo(sh[0], sh[1]);
    c.moveTo(hip[0], hip[1]); c.lineTo(footL.E[0], footL.E[1]); c.lineTo(footL.H[0], footL.H[1]);
    c.moveTo(hip[0], hip[1]); c.lineTo(footR.E[0], footR.E[1]); c.lineTo(footR.H[0], footR.H[1]);
    c.moveTo(sh[0], sh[1]); c.lineTo(-38, -88);
    c.moveTo(sh[0], sh[1]); c.lineTo(44, -122);
    c.stroke();
    c.restore();
  }

  // Left Column: 3Blue1Brown Serif Equations + Yellow Indicate Box (`t1_3b1b.js`)!
  c.save();
  c.fillStyle = '#ECECEC';
  c.font = 'italic 44px Georgia, serif';
  c.textAlign = 'left';
  c.fillText('Motion as Pure Mathematics', 68, 235);

  // Equation 1 -> Transforms to Equation 2 at lt = 4.2s
  c.font = 'italic 42px Georgia, serif';
  if (morphP < 0.5) {
    c.fillStyle = '#FFFF00';
    c.fillText('y(x, t) = A · sin(kx − ωt)', 68, 375);
  } else {
    c.fillStyle = '#58C4DD';
    const eqText = 'y(x, t) = ∑ aₙ · sin(n·kx − ωt)';
    c.fillText(eqText, 68, 375);
    const eqW = c.measureText(eqText).width;
    // Manim Yellow Indicate Highlight Frame!
    const indP = KMO.smooth(clamp((lt - 4.5) / 0.5));
    c.strokeStyle = '#FFFF00';
    c.lineWidth = 3.5;
    c.strokeRect(52, 326, (eqW + 34) * indP, 72);
  }

  // Key Takeaways (`point` cues in `t1_3b1b`)
  c.font = '600 25px sans-serif';
  c.fillStyle = lt > 4.2 ? '#888888' : '#ECECEC';
  c.fillText('•  2-Bone IK:  L₁² + L₂² − 2L₁L₂cos(θ)', 68, 515);
  if (lt > 2.2) {
    c.fillStyle = '#83C167';
    c.fillText('•  Tangent:  dy/dx = Stickman Surf Angle', 68, 585);
  }
  if (lt > 4.4) {
    c.fillStyle = '#FFFF00';
    c.fillText('•  Transform:  Harmonic Superposition', 68, 655);
  }
  c.restore();

  drawStyleIndicator(c, 't1_3b1b', 'Manim Math + Transform Curve', '#58C4DD');
}

// ============================================================================
// SCENE 6 (42.20 -> 48.20s): `14_8bit` — True 240x135 Low-Res NES Pixel Engine!
// ============================================================================
function renderScene8Bit(c, t) {
  const LW = 240;
  const LH = 135;
  const low = getScratch('nes_low', c.canvas, LW, LH);
  const g = low.ctx;

  const lt = Math.max(0, t - 42.2);
  const ts15 = step(lt, 15); // Stepped 15fps retro sprite cadence per `14_8bit.js`!
  const scrollX = Math.floor(ts15 * 42);

  // 1. NES Sky Gradient Bands (stepped bands, zero smooth gradient!)
  g.fillStyle = '#0856EF'; g.fillRect(0, 0, LW, 48);
  g.fillStyle = '#47C4F8'; g.fillRect(0, 48, LW, 44);
  g.fillStyle = '#AAE9FB'; g.fillRect(0, 92, LW, 43);

  // Pixel Sun & Stepped Hills
  g.fillStyle = '#F1BC08';
  g.fillRect(195, 18, 16, 16);
  g.fillStyle = '#FEF08A';
  g.fillRect(198, 21, 10, 10);

  // Parallax Pixel Clouds
  g.fillStyle = '#FCFCFC';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 75 - Math.floor(scrollX * 0.3)) % 280 + 280) % 280 - 30;
    const cy = 22 + (i % 2) * 14;
    g.fillRect(cx, cy, 24, 6);
    g.fillRect(cx + 4, cy - 4, 16, 4);
  }

  // Green NES Hills
  for (let i = 0; i < 4; i++) {
    const hx = ((i * 90 - Math.floor(scrollX * 0.5)) % 320 + 320) % 320 - 40;
    g.fillStyle = '#0DC405';
    g.fillRect(hx, 94, 42, 18);
    g.fillRect(hx + 6, 86, 30, 8);
    g.fillRect(hx + 12, 80, 18, 6);
    g.fillStyle = '#62EE58';
    g.fillRect(hx + 6, 88, 8, 6);
  }

  // Brick Ground Tiles (`#D85214` + `#FBE2A6` mortar + `#000000` 1px outline!)
  g.fillStyle = '#000000';
  g.fillRect(0, 111, LW, 24);
  for (let tx = -16; tx < LW + 16; tx += 16) {
    const bx = tx - (scrollX % 16);
    g.fillStyle = '#D85214';
    g.fillRect(bx + 1, 112, 14, 10);
    g.fillRect(bx + 1, 123, 14, 11);
    g.fillStyle = '#FBE2A6';
    g.fillRect(bx + 1, 112, 14, 2);
  }

  // Warp Green Pipe on left!
  const pipeX = Math.max(-30, 38 - Math.floor(Math.max(0, lt - 1.2) * 28));
  g.fillStyle = '#000000';
  g.fillRect(pipeX - 1, 87, 26, 25);
  g.fillStyle = '#0DC405';
  g.fillRect(pipeX + 2, 93, 20, 18);
  g.fillRect(pipeX, 88, 24, 6);
  g.fillStyle = '#62EE58';
  g.fillRect(pipeX + 3, 89, 5, 22);

  // Floating Golden Question-Block `?` at center (`x = 122, y = 64`) — Stickman jumps at t = 45.2s (lt = 3.0s)!
  const hitDt = t - 45.20;
  const blockBump = hitDt >= 0 && hitDt < 0.28 ? Math.round(-Math.sin((hitDt / 0.28) * Math.PI) * 6) : 0;
  const bx = 115;
  const by = 45 + blockBump;
  g.fillStyle = '#000000';
  g.fillRect(bx - 1, by - 1, 18, 18);
  g.fillStyle = hitDt > 0.1 ? '#A77F06' : '#EEBA18';
  g.fillRect(bx, by, 16, 16);
  g.fillStyle = '#FCFCFC';
  g.fillRect(bx + 6, by + 3, 5, 2);
  g.fillRect(bx + 9, by + 5, 2, 3);
  g.fillRect(bx + 7, by + 8, 2, 2);
  g.fillRect(bx + 7, by + 12, 2, 2);

  // Spinning Pixel Coin popping out of `?` block!
  if (hitDt >= 0 && hitDt < 1.1) {
    const cy = Math.round(by - 12 - Math.sin((hitDt / 1.1) * Math.PI) * 24);
    const cw = Math.max(2, Math.round(Math.abs(Math.cos(hitDt * 18)) * 8));
    g.fillStyle = '#000000';
    g.fillRect(bx + 8 - Math.floor(cw / 2) - 1, cy - 1, cw + 2, 14);
    g.fillStyle = '#F8D038';
    g.fillRect(bx + 8 - Math.floor(cw / 2), cy, cw, 12);
  }

  // Pixel Stickman Hero (with red Mario cap & flowing scarf!) running & jumping cleanly up to y=62!
  const jumpArc = hitDt >= -0.22 && hitDt < 0.42 ? Math.sin(((hitDt + 0.22) / 0.64) * Math.PI) : 0;
  const sx = 120;
  const sy = Math.round(111 - jumpArc * 20);
  const runStep = Math.floor(ts15 * 10) % 2;

  // Draw 1px black-outlined Pixel Stickman Sprite!
  const pxDot = (dx, dy, w, h, col) => {
    g.fillStyle = '#000000';
    g.fillRect(sx + dx - 1, sy + dy - 1, w + 2, h + 2);
    g.fillStyle = col;
    g.fillRect(sx + dx, sy + dy, w, h);
  };
  // Flowing red pixel scarf
  pxDot(-11, -18 + runStep, 8, 3, '#E82704');
  // Legs
  if (jumpArc > 0.1) {
    pxDot(-5, -8, 4, 7, '#FCFCFC');
    pxDot(3, -10, 4, 7, '#FCFCFC');
  } else if (runStep === 0) {
    pxDot(-5, -8, 3, 8, '#FCFCFC');
    pxDot(3, -7, 3, 7, '#FCFCFC');
  } else {
    pxDot(-2, -8, 3, 8, '#FCFCFC');
    pxDot(1, -8, 3, 8, '#FCFCFC');
  }
  // Torso
  pxDot(-2, -18, 5, 10, '#FCFCFC');
  // Raised jump arm!
  pxDot(3, jumpArc > 0.1 ? -25 : -16, 4, 6, '#FCFCFC');
  // Head + Red 8-Bit Cap!
  pxDot(-4, -27, 9, 8, '#FCFCFC');
  pxDot(-5, -30, 12, 4, '#E82704');

  // Blit 240x135 -> 1920x1080 with CRISP Nearest-Neighbor (`imageSmoothingEnabled = false`)!
  c.save();
  c.imageSmoothingEnabled = false;
  c.drawImage(low.cv, 0, 0, LW, LH, 0, 0, MULTI_W, MULTI_H);
  c.restore();

  // Crisp 8-Bit Arcade Score HUD at top-right!
  const score = hitDt > 0 ? '007500' : '005000';
  const coins = hitDt > 0 ? 'x99' : 'x98';
  c.save();
  c.fillStyle = '#000000';
  c.font = '900 34px monospace';
  c.textAlign = 'right';
  c.fillText(`STICKMAN ${score}   COIN ${coins}   WORLD 8-BIT`, MULTI_W - 56 + 4, 78 + 4);
  c.fillStyle = '#FCFCFC';
  c.fillText(`STICKMAN ${score}   COIN ${coins}   WORLD 8-BIT`, MULTI_W - 56, 78);
  c.restore();

  drawStyleIndicator(c, '14_8bit', '240×135 Nearest-Neighbor Sprite', '#62EE58');
}

// ============================================================================
// SCENE 7 (47.60 -> 56.00s): `35_shinkai` — Makoto Shinkai Sky, Cumulonimbus, Tyndall Rays & Cel Rim-Light!
// ============================================================================
const SHINKAI_CLOUDS = (() => {
  const r = rng(808);
  const blobs = [];
  for (let i = 0; i < 68; i++) {
    const h = Math.pow(r(), 0.82);
    const y = 690 - h * 460;
    const w = h > 0.82 ? 420 : lerp(360, 145, h);
    blobs.push({
      x: 1120 + (r() - 0.5) * w * 1.55 + h * 65,
      y: y + (r() - 0.5) * 38,
      r: lerp(96, 46, h) * (0.72 + r() * 0.55),
      ph: r() * TAU,
    });
  }
  return blobs.sort((a, b) => b.y - a.y);
})();

function renderSceneShinkai(c, t) {
  const lt = Math.max(0, t - 47.6);
  const sunX = 1040;
  const sunY = 265;

  // 1. Ultra-clean Makoto Shinkai Twilight-to-Golden-Hour Sky Gradient (`35_shinkai.js`)!
  const sky = c.createLinearGradient(0, 0, 0, MULTI_H);
  sky.addColorStop(0.00, '#0E3F91');
  sky.addColorStop(0.32, '#2B7DE0');
  sky.addColorStop(0.64, '#7EC8FF');
  sky.addColorStop(0.84, '#FFD6A5');
  sky.addColorStop(1.00, '#FFF1D6');
  c.fillStyle = sky;
  c.fillRect(0, 0, MULTI_W, MULTI_H);

  // High-altitude airplane contrail streaking diagonally across deep azure upper sky!
  c.save();
  const contrailG = c.createLinearGradient(280, 290, 790, 95);
  contrailG.addColorStop(0, 'rgba(255, 240, 220, 0)');
  contrailG.addColorStop(0.85, 'rgba(255, 248, 235, 0.72)');
  contrailG.addColorStop(1, '#FFFFFF');
  c.strokeStyle = contrailG;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(280, 290);
  c.lineTo(760 + lt * 12, 105 - lt * 4);
  c.stroke();
  c.restore();

  // 2. Towering Cumulonimbus Cloud Anvil: Shadow Base Pass -> Warm Sunlit Rim Pass!
  const drift = lt * 9;
  for (const b of SHINKAI_CLOUDS) {
    const bx = b.x + drift;
    const by = b.y + Math.sin(t * 0.7 + b.ph) * 3;
    const g = c.createLinearGradient(0, by - b.r, 0, by + b.r);
    g.addColorStop(0, '#9FB8E3');
    g.addColorStop(1, '#687FB2');
    c.fillStyle = g;
    c.beginPath();
    c.arc(bx, by, b.r, 0, TAU);
    c.fill();
  }
  for (const b of SHINKAI_CLOUDS) {
    const bx = b.x + drift;
    const by = b.y + Math.sin(t * 0.7 + b.ph) * 3;
    // Offset toward sun for volumetric golden-white sunlit rim!
    const dirX = Math.sign(sunX - bx) * -0.22;
    const ox = bx + b.r * dirX;
    const oy = by - b.r * 0.28;
    const rr = b.r * 0.84;
    const g = c.createRadialGradient(ox, oy, rr * 0.08, ox, oy, rr);
    g.addColorStop(0, '#FFFDF7');
    g.addColorStop(0.65, '#FFE8C8');
    g.addColorStop(1, 'rgba(255, 224, 185, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(ox, oy, rr, 0, TAU);
    c.fill();
  }

  // 3. Tyndall Crepuscular God-Rays radiating from Sun!
  c.save();
  for (let i = -3; i <= 3; i++) {
    const ang = Math.PI * 0.56 + i * 0.14;
    const g = c.createLinearGradient(sunX, sunY, sunX + Math.cos(ang) * 1100, sunY + Math.sin(ang) * 1100);
    g.addColorStop(0, 'rgba(255, 248, 220, 0.22)');
    g.addColorStop(1, 'rgba(255, 220, 170, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(sunX, sunY);
    c.lineTo(sunX + Math.cos(ang - 0.045) * 1300, sunY + Math.sin(ang - 0.045) * 1300);
    c.lineTo(sunX + Math.cos(ang + 0.045) * 1300, sunY + Math.sin(ang + 0.045) * 1300);
    c.closePath();
    c.fill();
  }
  c.restore();

  // 4. Distant City Horizon + Utility Pole & Power Lines + Rooftop Railing!
  c.fillStyle = '#1D2944';
  for (let x = 0; x < MULTI_W; x += 55) {
    const bh = 45 + ((x * 37) % 85);
    c.fillRect(x, 825 - bh, 48, bh + 60);
  }

  // Foreground Rooftop Floor & Anime Chain-Link / Iron Railing
  c.fillStyle = '#131C31';
  c.fillRect(0, 825, MULTI_W, 255);
  c.strokeStyle = '#2A3B5E';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(0, 710);
  c.lineTo(MULTI_W, 710);
  for (let rx = 40; rx < MULTI_W; rx += 95) {
    c.moveTo(rx, 710);
    c.lineTo(rx, 825);
  }
  c.stroke();

  // Japanese Utility Pole & Catmull-sagging Power Wires on left!
  c.fillStyle = '#141D30';
  c.fillRect(250, 210, 20, 620);
  c.fillRect(210, 255, 100, 10);
  c.fillRect(218, 305, 84, 8);
  c.strokeStyle = 'rgba(20, 29, 48, 0.72)';
  c.lineWidth = 2.5;
  for (const wy of [258, 308]) {
    c.beginPath();
    c.moveTo(0, wy + 45);
    c.quadraticCurveTo(130, wy + 68, 255, wy);
    c.quadraticCurveTo(680, wy + 115, MULTI_W, wy + 55);
    c.stroke();
  }

  // 5. Cel-Shaded Backlit Stickman Hero + Wind-Blown Scarf standing on Rooftop Looking at the Horizon!
  const hx = 640;
  const hy = 825;
  c.save();
  // Warm golden rim-light aura behind Stickman (`P.cel` backlit silhouette + bright sunlit edge!)
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Flowing golden-lit crimson scarf in evening breeze!
  c.strokeStyle = '#FFD166';
  c.lineWidth = 22;
  c.beginPath();
  c.moveTo(hx + 6, hy - 182);
  c.bezierCurveTo(hx - 75, hy - 195 + Math.sin(t * 4) * 14, hx - 145, hy - 155 - Math.cos(t * 4) * 16, hx - 215, hy - 172 + Math.sin(t * 5) * 18);
  c.stroke();
  c.strokeStyle = '#E11D48';
  c.lineWidth = 16;
  c.stroke();

  // Golden Sunlit Rim-Light Offset (+5px right toward Sun!)
  const traceHero = (ox) => {
    c.beginPath();
    c.arc(hx + 4 + ox, hy - 216, 28, 0, TAU);
    c.moveTo(hx + ox, hy - 186); c.lineTo(hx + ox, hy - 95);
    c.moveTo(hx + ox, hy - 95); c.lineTo(hx - 28 + ox, hy);
    c.moveTo(hx + ox, hy - 95); c.lineTo(hx + 32 + ox, hy);
    c.moveTo(hx + ox, hy - 168); c.lineTo(hx - 36 + ox, hy - 102);
    c.moveTo(hx + ox, hy - 168); c.lineTo(hx + 58 + ox, hy - 208); // raising hand toward sunset!
  };
  c.strokeStyle = '#FFF3B0';
  c.lineWidth = 24;
  traceHero(5);
  c.stroke();

  // Deep Twilight Backlit Core (`#1E293B`)
  c.strokeStyle = '#1E293B';
  c.lineWidth = 20;
  traceHero(0);
  c.stroke();
  c.fillStyle = '#1E293B';
  c.beginPath();
  c.arc(hx + 4, hy - 216, 26, 0, TAU);
  c.fill();
  c.restore();

  // 6. Floating Sunlit Dust Motes & Signature Shinkai Anamorphic Horizontal Lens Flare!
  const mr = rng(35);
  for (let i = 0; i < 45; i++) {
    const mx = (mr() * MULTI_W + lt * 18) % MULTI_W;
    const my = mr() * 820;
    c.fillStyle = '#FFFBEB';
    c.globalAlpha = 0.28 + 0.45 * Math.abs(Math.sin(t * 1.8 + i));
    c.beginPath();
    c.arc(mx, my, 2 + (i % 4), 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;

  // Sun core + Horizontal cyan/amber anamorphic streak + Chromatic lens orbs along Sun-to-Center axis!
  const sunGlow = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, 340);
  sunGlow.addColorStop(0, 'rgba(255, 255, 250, 0.95)');
  sunGlow.addColorStop(0.25, 'rgba(255, 236, 179, 0.65)');
  sunGlow.addColorStop(1, 'rgba(255, 180, 100, 0)');
  c.fillStyle = sunGlow;
  c.fillRect(sunX - 340, sunY - 340, 680, 680);

  // Horizontal anamorphic flare streak
  const streak = c.createLinearGradient(sunX - 620, sunY, sunX + 620, sunY);
  streak.addColorStop(0, 'rgba(125, 211, 252, 0)');
  streak.addColorStop(0.5, 'rgba(186, 230, 253, 0.65)');
  streak.addColorStop(1, 'rgba(125, 211, 252, 0)');
  c.fillStyle = streak;
  c.fillRect(sunX - 620, sunY - 4, 1240, 8);

  // Chromatic lens bokeh orbs along diagonal axis
  for (const [k, rad, col] of [[0.45, 28, '134, 239, 172'], [0.85, 52, '253, 186, 116'], [1.35, 76, '147, 197, 253']]) {
    const fx = lerp(sunX, MULTI_W / 2, k);
    const fy = lerp(sunY, MULTI_H / 2, k);
    c.fillStyle = `rgba(${col}, 0.18)`;
    c.beginPath();
    c.arc(fx, fy, rad, 0, TAU);
    c.fill();
  }

  // Grand Finale Badge (t >= 51.8s)
  if (t >= 51.8) {
    const bp = KMO.backOut(clamp((t - 51.8) / 0.55), 1.3);
    c.save();
    c.translate(MULTI_W / 2, 138);
    c.scale(bp, bp);
    c.fillStyle = 'rgba(15, 23, 42, 0.88)';
    c.beginPath(); c.roundRect(-490, -44, 980, 88, 44); c.fill();
    c.strokeStyle = '#FDE68A'; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#FEF3C7';
    c.font = '800 30px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('7 HUASHU GRAMMARS · 1 PURE-CODE ENGINE', 0, -10);
    c.fillStyle = '#7DD3FC';
    c.font = '700 18px monospace';
    c.fillText('Y5 KINETIC · Y4 STORY · Y2 VOX · Y1 KURZGESAGT · T1 3B1B · 8-BIT · SHINKAI', 0, 21);
    c.restore();
  }

  drawStyleIndicator(c, '35_shinkai', 'Cumulonimbus + Cel Rim-Light', '#FDE68A');
}

// Subtitle Caption Overlay
function drawMultiverseCaption(c, t) {
  const cap = MULTI_CAPTIONS.find(([s, e]) => t >= s && t <= e);
  if (!cap) return;
  const [, , line] = cap;

  c.save();
  c.font = '700 35px sans-serif';
  const tw = c.measureText(line).width;
  const bw = tw + 72;
  const bh = 66;
  const bx = (MULTI_W - bw) / 2;
  const by = MULTI_H - 96;

  c.fillStyle = 'rgba(8, 13, 23, 0.88)';
  c.beginPath();
  c.roundRect(bx, by, bw, bh, 33);
  c.fill();
  c.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  c.lineWidth = 2;
  c.stroke();

  c.fillStyle = '#F8FAFC';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(line, MULTI_W / 2, by + bh / 2 + 2);
  c.restore();
}

// ============================================================================
// MASTER COMPOSITOR: Evaluates Active Scene(s) + Signature Huashu Transitions!
// ============================================================================
export function renderMultiverseFrame(c, tRaw) {
  const t = clamp(tRaw, 0, MULTI_DURATION);
  c.save();

  let activeEra = 'y5_kinetic_type';
  let activeTransition = null;

  // Transition 1: Y4 Storytime -> Y2 Vox via `TRANSITIONS.vox_slap` (12.15 -> 12.85s)
  if (t >= 12.15 && t < 12.85) {
    const sA = getScratch('trA', c.canvas);
    const sB = getScratch('trB', c.canvas);
    renderSceneStorytime(sA.ctx, t);
    renderSceneVox(sB.ctx, t);
    transitionVoxSlap(c, sA.cv, sB.cv, (t - 12.15) / 0.70);
    activeEra = 'y2_vox';
    activeTransition = 'vox_slap';
  }
  // Transition 2: Y2 Vox -> Y1 Kurzgesagt via `TRANSITIONS.kzBloom` (22.15 -> 22.90s)
  else if (t >= 22.15 && t < 22.90) {
    const sA = getScratch('trA', c.canvas);
    const sB = getScratch('trB', c.canvas);
    renderSceneVox(sA.ctx, t);
    renderSceneKurzgesagt(sB.ctx, t);
    transitionKzBloom(c, sA.cv, sB.cv, (t - 22.15) / 0.75, 1300, 480);
    activeEra = 'y1_kurzgesagt';
    activeTransition = 'kzBloom';
  }
  // Transition 3: Y1 Kurzgesagt -> T1 3Blue1Brown via `TRANSITIONS.cardFlip` (33.00 -> 33.80s)
  else if (t >= 33.00 && t < 33.80) {
    const sA = getScratch('trA', c.canvas);
    const sB = getScratch('trB', c.canvas);
    renderSceneKurzgesagt(sA.ctx, t);
    renderScene3b1b(sB.ctx, t);
    transitionCardFlip(c, sA.cv, sB.cv, (t - 33.00) / 0.80, '#07131E');
    activeEra = 't1_3b1b';
    activeTransition = 'cardFlip';
  }
  // Transition 4: T1 3Blue1Brown -> 14_8bit via Progressive Pixel-Mosaic Quantize (42.20 -> 42.85s)
  else if (t >= 42.20 && t < 42.85) {
    const p = (t - 42.20) / 0.65;
    const src = getScratch('trA', c.canvas);
    if (p < 0.5) renderScene3b1b(src.ctx, t);
    else renderScene8Bit(src.ctx, t);

    const block = Math.max(4, Math.round(Math.sin(p * Math.PI) * 48));
    const pw = Math.max(24, Math.round(MULTI_W / block));
    const ph = Math.max(14, Math.round(MULTI_H / block));
    const pix = getScratch('trPix', c.canvas, pw, ph);
    pix.ctx.imageSmoothingEnabled = false;
    pix.ctx.drawImage(src.cv, 0, 0, MULTI_W, MULTI_H, 0, 0, pw, ph);
    c.imageSmoothingEnabled = false;
    c.drawImage(pix.cv, 0, 0, pw, ph, 0, 0, MULTI_W, MULTI_H);
    c.imageSmoothingEnabled = true;
    activeEra = '14_8bit';
    activeTransition = 'pixel_mosaic';
  }
  // Transition 5: 14_8bit -> 35_shinkai via Golden Sunburst Bloom (47.60 -> 48.35s)
  else if (t >= 47.60 && t < 48.35) {
    const sA = getScratch('trA', c.canvas);
    const sB = getScratch('trB', c.canvas);
    renderScene8Bit(sA.ctx, t);
    renderSceneShinkai(sB.ctx, t);
    transitionKzBloom(c, sA.cv, sB.cv, (t - 47.60) / 0.75, 1040, 265);
    activeEra = '35_shinkai';
    activeTransition = 'shinkai_bloom';
  }
  // Direct Active Scenes
  else if (t < 4.25) {
    renderSceneKinetic(c, t);
    activeEra = 'y5_kinetic_type';
  } else if (t < 12.15) {
    renderSceneStorytime(c, t);
    activeEra = 'y4_storytime';
  } else if (t < 22.15) {
    renderSceneVox(c, t);
    activeEra = 'y2_vox';
  } else if (t < 33.00) {
    renderSceneKurzgesagt(c, t);
    activeEra = 'y1_kurzgesagt';
  } else if (t < 42.20) {
    renderScene3b1b(c, t);
    activeEra = 't1_3b1b';
  } else if (t < 47.60) {
    renderScene8Bit(c, t);
    activeEra = '14_8bit';
  } else {
    renderSceneShinkai(c, t);
    activeEra = '35_shinkai';
  }

  drawMultiverseCaption(c, t);
  c.restore();

  return { era: activeEra, transition: activeTransition };
}
