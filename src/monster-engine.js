// "THE CONTROLLED MONSTER" — Cinematic Cut Engine v3 (`src/monster-engine.js`)
// Painted keyframes driven by a virtual camera: per-shot push/drift/Dutch roll, handheld float,
// depth haze, rain / ember / dust FX, lightning, per-act grade, lens vignette + grain, and
// kinetic typography set in Anton (display) + Bebas Neue (subtitles).
import { clamp, smooth, rng } from './cinema-utils.js';

export const MONSTER_W = 1920;
export const MONSTER_H = 1080;
export const MONSTER_FPS = 30;
export const MONSTER_DURATION = 36.0;

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

export const MONSTER_PALETTE = {
  abyss: '#04060b',
  charcoal: '#0f131b',
  blood: '#ff3a2f',
  bloodDeep: '#c1121f',
  ember: '#ff8a1f',
  bone: '#f4ece4',
  steel: '#63c8ff',
};

export const MONSTER_CHAPTERS = [
  { id: 1, at: 0.0, title: 'The Harmless Man', label: '0:00 · Act I — Harmless' },
  { id: 2, at: 11.6, title: 'Rabbit vs Wolf', label: '0:12 · Act II — Weak' },
  { id: 3, at: 18.9, title: 'The Controlled Monster', label: '0:19 · Act III — Control' },
  { id: 4, at: 26.6, title: 'Dangerous or Nothing', label: '0:27 · Act IV — Dangerous' },
  { id: 5, at: 31.9, title: 'The Verdict', label: '0:32 · Act V — Useless' },
];

export const MONSTER_CAPTIONS = [
  [0.55, 3.9, "YOU THINK YOU'RE A \"GOOD MAN\""],
  [4.0, 7.3, "BECAUSE YOU'RE HARMLESS?"],
  [7.5, 9.9, 'BECAUSE YOU NEVER FIGHT?'],
  [10.0, 11.6, 'BECAUSE YOU NEVER GET ANGRY?'],
  [12.15, 14.4, 'A RABBIT IS HARMLESS.'],
  [15.3, 18.4, "WE DON'T CALL IT GOOD."],
  [19.65, 22.6, 'A TRUE "GOOD MAN"'],
  [22.7, 25.9, 'IS A MONSTER WHO LEARNED'],
  [26.85, 28.6, 'TO CONTROL HIS POWER.'],
  [29.0, 31.3, 'IF YOU CANNOT BE DANGEROUS...'],
  [32.05, 33.2, 'YOU CANNOT BE GOOD.'],
  [33.5, 35.6, "YOU'RE JUST USELESS."],
];

export const SHOTS = [
  { key: 'rain', file: 'shot01-rain', from: 0.0, to: 4.4,
    cam: { z0: 1.05, z1: 1.17, x0: 0, x1: -30, y0: 0, y1: -8, roll: 0 },
    grade: { warm: 0.30 }, grain: 0.05 },
  { key: 'face', file: 'shot02-face', from: 4.4, to: 11.6,
    cam: { z0: 1.0, z1: 1.24, x0: 8, x1: -6, y0: 6, y1: -12, roll: 0.003 },
    grade: { warm: 0.44 }, grain: 0.055 },
  { key: 'rabbit', file: 'shot03-rabbit', from: 11.6, to: 15.4,
    cam: { z0: 1.32, z1: 1.10, x0: -12, x1: 2, y0: -16, y1: 0, roll: 0 },
    grade: { warm: 0.12 }, grain: 0.04 },
  { key: 'eyes', file: 'shot04-eyes-dark', from: 15.4, to: 18.9,
    cam: { z0: 1.0, z1: 1.36, x0: 0, x1: 0, y0: 0, y1: -6, roll: 0 },
    grade: { warm: 0.22 }, grain: 0.06 },
  { key: 'shadow', file: 'shot05-shadow', from: 18.9, to: 22.8,
    cam: { z0: 1.22, z1: 1.03, x0: 6, x1: -16, y0: 8, y1: 0, roll: -0.005 },
    grade: { warm: 0.40 }, grain: 0.055 },
  { key: 'monster', file: 'shot06-monster', from: 22.8, to: 28.7,
    cam: { z0: 1.02, z1: 1.22, x0: -8, x1: -2, y0: 0, y1: -18, roll: 0.006 },
    grade: { warm: 0.50 }, grain: 0.06 },
  { key: 'fangs', file: 'shot07-fangs', from: 28.7, to: 31.32,
    cam: { z0: 1.03, z1: 1.18, x0: -10, x1: 12, y0: 2, y1: -4, roll: -0.003 },
    grade: { warm: 0.46 }, grain: 0.055 },
  { key: 'verdict', file: 'shot08-verdict', from: 31.32, to: MONSTER_DURATION,
    cam: { z0: 1.17, z1: 1.01, x0: 0, x1: 0, y0: -6, y1: 0, roll: 0 },
    grade: { warm: 0.10 }, grain: 0.05 },
];

// ── Fonts ─────────────────────────────────────────────────────────────────
// Node renderers register the TTF faces with @napi-rs/canvas; the browser build loads the same
// files through the FontFace API (see stickman.js). Families resolve by name either way.
export const MONSTER_FONTS = {
  display: 'Monster Display',
  subtitle: 'Monster Subtitle',
  displayUrl: '/fonts/Anton-Regular.ttf',
  subtitleUrl: '/fonts/BebasNeue-Regular.ttf',
};

let fontsReady = false;
export function ensureMonsterFonts() { fontsReady = true; }

// ── Text primitives ───────────────────────────────────────────────────────
function setFont(c, size, family) {
  c.font = `${size}px "${family}"`;
}

function trackWidth(c, text, tracking) {
  const ch = [...text];
  let w = 0;
  for (let i = 0; i < ch.length; i++) w += c.measureText(ch[i]).width + (i < ch.length - 1 ? tracking : 0);
  return w;
}

// draw with per-character tracking; `count` limits revealed characters (typewriter)
function drawTracked(c, text, x, y, tracking, count = Infinity) {
  const ch = [...text];
  let px = x;
  for (let i = 0; i < ch.length && i < count; i++) {
    c.fillText(ch[i], px, y);
    px += c.measureText(ch[i]).width + tracking;
  }
  return px;
}

function bigWord(c, text, t, t0, t1, o = {}) {
  const {
    x = 112, y = 470, size = 152, tracking = 2, color = MONSTER_PALETTE.bone,
    align = 'left', strike = null, strikeColor = MONSTER_PALETTE.blood, glow = 26,
    slide = 26,
  } = o;
  const a = clamp((t - t0) / 0.26) * clamp((t1 - t) / 0.3);
  if (a <= 0) return 0;
  ensureMonsterFonts();
  setFont(c, size, MONSTER_FONTS.display);
  const w = trackWidth(c, text, tracking);
  const sx = align === 'center' ? x - w / 2 : x;
  const u = clamp((t - t0) / 0.34);
  const dx = (1 - u) * slide;
  c.save();
  c.globalAlpha = a;
  c.shadowColor = 'rgba(255,58,47,0.85)';
  c.shadowBlur = glow;
  c.fillStyle = color;
  drawTracked(c, text, sx + dx, y, tracking);
  c.shadowBlur = 0;
  c.restore();

  if (strike !== null) {
    const s = clamp((t - strike) / 0.28);
    if (s > 0) {
      c.save();
      c.globalAlpha = a;
      c.strokeStyle = strikeColor;
      c.lineWidth = Math.max(5, size * 0.055);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(sx - 14, y - size * 0.30);
      c.lineTo(sx - 14 + (w + 30) * s, y - size * 0.36);
      c.stroke();
      c.restore();
    }
  }
  return w;
}

function subLine(c, text, t, t0, t1, o = {}) {
  const { y = 946, size = 40, x = MONSTER_W / 2, tracking = 3.4, color = 'rgba(246,240,234,0.96)', scrim = true } = o;
  const a = clamp((t - t0) / 0.26) * clamp((t1 - t) / 0.28);
  if (a <= 0) return;
  ensureMonsterFonts();
  setFont(c, size, MONSTER_FONTS.subtitle);
  const w = trackWidth(c, text, tracking);
  const sx = x - w / 2;
  const rise = (1 - clamp((t - t0) / 0.3)) * 14;
  if (scrim) {
    const g = c.createLinearGradient(0, y - 96, 0, y + 44);
    g.addColorStop(0, 'rgba(2,4,8,0)');
    g.addColorStop(0.55, `rgba(2,4,8,${0.42 * a})`);
    g.addColorStop(1, 'rgba(2,4,8,0)');
    c.fillStyle = g;
    c.fillRect(0, y - 96, MONSTER_W, 140);
  }
  c.save();
  c.globalAlpha = a;
  c.fillStyle = color;
  c.shadowColor = 'rgba(0,0,0,0.9)';
  c.shadowBlur = 16;
  drawTracked(c, text, sx, y + rise, tracking);
  c.restore();
}

// ── FX ────────────────────────────────────────────────────────────────────
function rainFX(c, t, o = {}) {
  const { count = 200, alpha = 0.55, speed = 1, frozen = false, tint = '196,224,255' } = o;
  const r = rng(4471);
  c.save();
  c.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const seed = r();
    const bx = r() * MONSTER_W * 1.24 - MONSTER_W * 0.12;
    const len = 44 + seed * 150;
    if (frozen) {
      const bx2 = r() * MONSTER_W;
      const by2 = r() * MONSTER_H;
      c.fillStyle = `rgba(${tint},${(0.10 + seed * 0.3) * alpha})`;
      c.beginPath();
      c.ellipse(bx2, by2, 1.6 + seed * 1.6, 4 + seed * 5, 0.1, 0, TAU);
      c.fill();
      continue;
    }
    const sp = (820 + seed * 980) * speed;
    const y = ((t * sp + seed * MONSTER_H * 1.7) % (MONSTER_H + 280)) - 140;
    c.strokeStyle = `rgba(${tint},${(0.05 + seed * 0.19) * alpha})`;
    c.lineWidth = 0.9 + seed * 1.6;
    c.beginPath();
    c.moveTo(bx, y);
    c.lineTo(bx - len * 0.15, y + len);
    c.stroke();
  }
  c.restore();
}

function embers(c, t, o = {}) {
  const { count = 80, alpha = 0.85, tint = '255,124,54', area = { x: 0, y: 0, w: MONSTER_W, h: MONSTER_H } } = o;
  const r = rng(9931);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const bx = area.x + r() * area.w;
    const seed = r();
    const by = area.y + area.h - ((t * (30 + seed * 100) + seed * area.h) % (area.h + 200));
    const sw = Math.sin(t * 0.8 + i) * 26;
    const rad = 1.1 + seed * 2.6;
    const a = (0.18 + seed * 0.5) * alpha * (0.62 + 0.38 * Math.sin(t * 2.7 + i));
    const g = c.createRadialGradient(bx + sw, by, 0, bx + sw, by, rad * 6.5);
    g.addColorStop(0, `rgba(255,244,220,${a})`);
    g.addColorStop(0.3, `rgba(${tint},${a * 0.7})`);
    g.addColorStop(1, `rgba(${tint},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(bx + sw, by, rad * 6.5, 0, TAU);
    c.fill();
  }
  c.restore();
}

function dust(c, t, o = {}) {
  const { count = 70, alpha = 0.35, area = { x: 0, y: 0, w: MONSTER_W, h: MONSTER_H } } = o;
  const r = rng(31337);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const seed = r();
    const x = area.x + r() * area.w;
    const y = area.y + ((r() * area.h + t * (10 + seed * 22)) % area.h);
    c.fillStyle = `rgba(224,236,255,${(0.05 + seed * 0.15) * alpha})`;
    c.beginPath();
    c.arc(x, y, 0.7 + seed * 1.9, 0, TAU);
    c.fill();
  }
  c.restore();
}

function lightning(c, t) {
  for (const [lt, dur, x0] of [[2.05, 0.5, 1180], [9.9, 0.4, 1300], [20.5, 0.32, 1060]]) {
    const dt = t - lt;
    if (dt < 0 || dt > dur) continue;
    const k = Math.exp(-dt * 9) * (0.7 + 0.3 * Math.sin(dt * 120));
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = `rgba(172,208,255,${0.26 * k})`;
    c.fillRect(0, 0, MONSTER_W, MONSTER_H * 0.8);
    c.strokeStyle = `rgba(232,246,255,${0.85 * k})`;
    c.lineWidth = 3;
    c.beginPath();
    let bx = x0;
    let by = 96;
    c.moveTo(bx, by);
    for (let i = 0; i < 10; i++) {
      bx += (i % 2 ? -1 : 1) * (14 + i * 8);
      by += 30 + i * 6;
      c.lineTo(bx, by);
    }
    c.stroke();
    // anamorphic streak
    const g = c.createLinearGradient(x0 - 520, 0, x0 + 520, 0);
    g.addColorStop(0, 'rgba(150,200,255,0)');
    g.addColorStop(0.5, `rgba(190,226,255,${0.3 * k})`);
    g.addColorStop(1, 'rgba(150,200,255,0)');
    c.fillStyle = g;
    c.fillRect(x0 - 520, 150, 1040, 5);
    c.restore();
  }
}

function grade(c, warm = 0.4) {
  c.save();
  c.globalCompositeOperation = 'multiply';
  const g = c.createLinearGradient(0, 0, MONSTER_W, MONSTER_H);
  g.addColorStop(0, `rgba(${Math.round(148 - warm * 26)}, ${Math.round(182 - warm * 20)}, 255, 0.22)`);
  g.addColorStop(0.48, 'rgba(255,255,255,1)');
  g.addColorStop(1, `rgba(255, ${Math.round(188 - warm * 40)}, ${Math.round(208 - warm * 66)}, ${0.10 + warm * 0.16})`);
  c.fillStyle = g;
  c.fillRect(0, 0, MONSTER_W, MONSTER_H);
  c.restore();

  c.save();
  c.globalCompositeOperation = 'overlay';
  const g2 = c.createLinearGradient(0, MONSTER_H * 0.4, 0, MONSTER_H);
  g2.addColorStop(0, 'rgba(255,255,255,0)');
  g2.addColorStop(1, `rgba(255, 112, 58, ${0.03 + warm * 0.11})`);
  c.fillStyle = g2;
  c.fillRect(0, 0, MONSTER_W, MONSTER_H);
  c.restore();
}

function vignette(c, strength = 0.9) {
  const g = c.createRadialGradient(MONSTER_W * 0.5, MONSTER_H * 0.48, MONSTER_H * 0.24, MONSTER_W * 0.5, MONSTER_H * 0.5, MONSTER_W * 0.68);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.62, `rgba(0,0,0,${strength * 0.28})`);
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  c.fillStyle = g;
  c.fillRect(0, 0, MONSTER_W, MONSTER_H);
}

function grain(c, t, amount = 0.05) {
  const r = rng(Math.floor(t * MONSTER_FPS) * 977 + 11);
  c.save();
  c.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 210; i++) {
    const x = r() * MONSTER_W;
    const y = r() * MONSTER_H;
    const a = r() * amount;
    c.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.6})`;
    c.fillRect(x, y, 2 + r() * 3, 2 + r() * 3);
  }
  c.restore();
}

function letterbox(c) {
  c.fillStyle = '#000';
  c.fillRect(0, 0, MONSTER_W, 92);
  c.fillRect(0, MONSTER_H - 92, MONSTER_W, 92);
  c.fillStyle = 'rgba(255,58,47,0.5)';
  c.fillRect(0, 91, MONSTER_W, 1);
  c.fillRect(0, MONSTER_H - 92, MONSTER_W, 1);
}

function hud(c, t, act) {
  ensureMonsterFonts();
  c.save();
  setFont(c, 20, MONSTER_FONTS.subtitle);
  c.fillStyle = 'rgba(238,230,222,0.5)';
  drawTracked(c, 'THE CONTROLLED MONSTER', 96, 58, 5.2);
  const actText = `ACT ${act}`;
  const aw = trackWidth(c, actText, 5.2);
  c.fillStyle = 'rgba(255,88,50,0.75)';
  drawTracked(c, actText, MONSTER_W - 96 - aw, 58, 5.2);
  c.fillStyle = 'rgba(238,230,222,0.28)';
  const rec = `REC ${t.toFixed(2).padStart(5, '0')}s`;
  const rw = trackWidth(c, rec, 4);
  drawTracked(c, rec, MONSTER_W - 96 - rw, MONSTER_H - 36, 4);
  c.restore();
}

// progress tick along the bottom bar
function progress(c, t) {
  const x0 = 96;
  const x1 = MONSTER_W - 96;
  c.save();
  c.fillStyle = 'rgba(255,255,255,0.10)';
  c.fillRect(x0, MONSTER_H - 52, x1 - x0, 1);
  c.fillStyle = 'rgba(255,90,52,0.85)';
  c.fillRect(x0, MONSTER_H - 52, (x1 - x0) * (t / MONSTER_DURATION), 1);
  c.restore();
}

// ── Main ──────────────────────────────────────────────────────────────────
let frames = null;
export function setMonsterFrames(map) { frames = map; }
export function getMonsterFrames() { return frames; }



function shotAt(t) {
  for (let i = 0; i < SHOTS.length; i++) {
    if (t < SHOTS[i].to) return { shot: SHOTS[i], idx: i, u: clamp((t - SHOTS[i].from) / (SHOTS[i].to - SHOTS[i].from)) };
  }
  const last = SHOTS.length - 1;
  return { shot: SHOTS[last], idx: last, u: 1 };
}

export function renderMonsterFilmFrame(c, rawT, opts = {}) {
  const t = clamp(rawT, 0, MONSTER_DURATION - 1 / MONSTER_FPS);
  const { voEnvelope = null } = opts;
  ensureMonsterFonts();
  c.save();
  c.fillStyle = MONSTER_PALETTE.abyss;
  c.fillRect(0, 0, MONSTER_W, MONSTER_H);

  const { shot, u } = shotAt(t);
  const img = frames ? frames[shot.file] : null;
  const cam = shot.cam;
  const e = smooth(u);

  // camera
  const z = lerp(cam.z0, cam.z1, e);
  const px = lerp(cam.x0, cam.x1, e) + Math.sin(t * 0.87) * 5 + Math.sin(t * 2.31) * 1.6;
  const py = lerp(cam.y0, cam.y1, e) + Math.cos(t * 0.71) * 4;
  const roll = cam.roll * e + Math.sin(t * 0.53) * 0.0012;

  const beats = [4.4, 11.6, 15.4, 18.9, 22.8, 26.6, 31.32];
  let shakeX = 0;
  let shakeY = 0;
  for (const b of beats) {
    const dt = t - b;
    if (dt >= 0 && dt < 0.42) {
      const k = Math.exp(-dt * 10) * 12;
      shakeX += Math.sin(dt * 118) * k;
      shakeY += Math.cos(dt * 94) * k * 0.66;
    }
  }

  const iw = img ? img.width : MONSTER_W;
  const ih = img ? img.height : MONSTER_H;
  const base = Math.max(MONSTER_W / iw, MONSTER_H / ih) * z;
  // gentle "breathing" so even static shots never feel frozen
  const breathe = 1 + Math.sin(t * 0.6 + shot.from) * 0.004;

  if (img) {
    c.save();
    c.translate(MONSTER_W / 2 + px + shakeX, MONSTER_H / 2 + py + shakeY);
    c.rotate(roll);
    c.scale(breathe, breathe);
    c.drawImage(img, -(iw * base) / 2, -(ih * base) / 2, iw * base, ih * base);
    c.restore();
  }

  // act-specific atmospherics
  switch (shot.key) {
    case 'rain':
      rainFX(c, t, { count: 215, alpha: 0.62, speed: 1.05 });
      embers(c, t, { count: 24, alpha: 0.45, area: { x: 980, y: 0, w: 900, h: MONSTER_H } });
      lightning(c, t);
      break;
    case 'face':
      rainFX(c, t, { count: 120, alpha: 0.3 });
      dust(c, t, { count: 48, alpha: 0.5 });
      lightning(c, t);
      break;
    case 'rabbit':
      dust(c, t, { count: 95, alpha: 0.95, area: { x: 430, y: 96, w: 600, h: 620 } });
      break;
    case 'eyes':
      embers(c, t, { count: 42, alpha: 0.65 });
      dust(c, t, { count: 36, alpha: 0.45 });
      break;
    case 'shadow':
      rainFX(c, t, { count: 185, alpha: 0.46 });
      embers(c, t, { count: 95, alpha: 0.95, area: { x: 220, y: 0, w: 1500, h: MONSTER_H } });
      break;
    case 'monster':
      embers(c, t, { count: 120, alpha: 0.95, area: { x: 200, y: 0, w: 1520, h: MONSTER_H } });
      dust(c, t, { count: 46, alpha: 0.38 });
      break;
    case 'fangs': {
      const frozen = t >= 31.0;
      rainFX(c, t, { count: 145, alpha: 0.4, frozen });
      embers(c, t, { count: 55, alpha: 0.75 });
      const pulse = 0.5 + 0.5 * Math.sin(t * 8.4);
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.035 + pulse * 0.045;
      c.fillStyle = 'rgba(255,92,44,1)';
      c.fillRect(0, 0, MONSTER_W, MONSTER_H);
      c.restore();
      break;
    }
    case 'verdict': {
      embers(c, t, { count: 34, alpha: 0.45 });
      dust(c, t, { count: 55, alpha: 0.6 });
      const freeze = clamp((t - 31.34) / 0.5);
      if (freeze > 0) {
        c.save();
        c.globalAlpha = freeze * 0.34;
        c.fillStyle = '#0a1a26';
        c.fillRect(0, 0, MONSTER_W, MONSTER_H);
        c.restore();
      }
      break;
    }
    default:
      break;
  }

  // post
  grade(c, shot.grade.warm);
  vignette(c, 0.94);
  grain(c, t, shot.grain);

  // ── Typography ──────────────────────────────────────────────────────────
  // Editorial rule: big type carries the *punch* idea only; the running script lives in the
  // subtitle track. Never repeat the same sentence in both places.
  if (shot.key === 'rain') {
    bigWord(c, 'GOOD', t, 0.95, 2.35, { size: 150, x: 112, y: 402 });
    bigWord(c, 'HARMLESS?', t, 2.45, 4.35, { size: 128, x: 112, y: 402, color: '#f7efe7' });
    subLine(c, MONSTER_CAPTIONS[0][2], t, 0.6, 3.85);
  }
  if (shot.key === 'face') {
    // quiet beats: let the face and the words breathe, one small editorial tag only
    subLine(c, MONSTER_CAPTIONS[1][2], t, 4.15, 7.25);
    subLine(c, MONSTER_CAPTIONS[2][2], t, 7.55, 9.85);
    subLine(c, MONSTER_CAPTIONS[3][2], t, 10.05, 11.55);
    if (t > 10.2 && t < 11.6) {
      bigWord(c, 'NOT ANGER.', t, 10.3, 11.55, { size: 58, x: 112, y: 232, tracking: 8, color: 'rgba(255,150,80,0.92)', glow: 10 });
    }
  }

  // ACT II — the rabbit
  if (shot.key === 'rabbit') {
    bigWord(c, 'HARMLESS', t, 12.05, 15.15, { size: 84, x: 112, y: 236, tracking: 8, color: 'rgba(226,238,248,0.8)', glow: 0 });
    subLine(c, 'A RABBIT IS HARMLESS.', t, 12.2, 14.4);
    if (t > 14.85) {
      // the strike-through: harmless -> weak
      const s2 = clamp((t - 15.0) / 0.26);
      c.save();
      c.strokeStyle = 'rgba(255,58,47,0.95)';
      c.lineWidth = 9;
      c.lineCap = 'round';
      setFont(c, 84, MONSTER_FONTS.display);
      const w = trackWidth(c, 'HARMLESS', 8);
      c.beginPath();
      c.moveTo(104, 202);
      c.lineTo(104 + (w + 24) * s2, 196);
      c.stroke();
      c.restore();
      bigWord(c, 'WEAK.', t, 15.0, 15.42, { size: 96, x: 112, y: 300, color: MONSTER_PALETTE.blood, glow: 26 });
    }
  }
  if (shot.key === 'eyes') {
    subLine(c, MONSTER_CAPTIONS[5][2], t, 15.45, 18.4);
    bigWord(c, 'PREDATOR', t, 16.2, 18.7, { size: 58, x: 112, y: 236, tracking: 14, color: 'rgba(255,120,60,0.62)', glow: 0 });
  }

  // ACT III — shadow, then the cathedral
  if (shot.key === 'shadow') {
    bigWord(c, 'A MONSTER', t, 18.98, 22.55, { size: 130, x: 110, y: 300 });
    bigWord(c, 'WHO LEARNED CONTROL', t, 19.5, 22.55, {
      size: 40, x: 114, y: 372, tracking: 9, color: 'rgba(255,158,80,0.95)', glow: 8,
    });
    subLine(c, MONSTER_CAPTIONS[6][2], t, 19.7, 22.5);
  }
  if (shot.key === 'monster') {
    bigWord(c, 'IS A MONSTER', t, 22.92, 25.9, { size: 92, x: 110, y: 250 });
    bigWord(c, 'WHO LEARNED', t, 23.05, 25.9, { size: 92, x: 110, y: 344 });
    bigWord(c, 'CONTROL HIS POWER', t, 23.2, 25.9, { size: 86, x: 110, y: 438, color: MONSTER_PALETTE.ember, glow: 34 });
    subLine(c, MONSTER_CAPTIONS[7][2], t, 22.85, 25.85);
  }

  // ACT IV — his power, then the fangs
  if (shot.key === 'monster' && t > 26.3) {
    bigWord(c, 'TO CONTROL IT', t, 26.45, 28.6, { size: 72, x: 110, y: 268, color: '#f4ece4', glow: 14 });
    bigWord(c, 'IS STRENGTH.', t, 26.6, 28.6, { size: 46, x: 114, y: 338, tracking: 8, color: 'rgba(255,158,80,0.92)', glow: 6 });
  }
  if (shot.key === 'fangs') {
    bigWord(c, 'CANNOT BE', t, 28.9, 31.25, { size: 52, x: 112, y: 620, tracking: 10, color: 'rgba(238,230,222,0.6)', glow: 0 });
    bigWord(c, 'GOOD.', t, 29.0, 31.25, { size: 150, x: 110, y: 748, color: MONSTER_PALETTE.blood, glow: 38 });
    subLine(c, MONSTER_CAPTIONS[8][2], t, 28.75, 29.6);
    subLine(c, MONSTER_CAPTIONS[9][2], t, 29.6, 31.25);
  }

  // ACT V — the verdict
  if (shot.key === 'verdict') {
    bigWord(c, 'USELESS.', t, 32.95, 35.9, { size: 196, x: 104, y: 720, color: '#faf4ee', glow: 42, tracking: 0 });
    if (t > 33.35) {
      bigWord(c, 'NOT GOOD. NOT EVIL. JUST USELESS.', t, 33.4, 35.9, {
        size: 30, x: 110, y: 800, tracking: 9, color: 'rgba(238,230,222,0.5)', glow: 0,
      });
    }
    if (t > 34.2) {
      bigWord(c, 'THE CONTROLLED MONSTER', t, 34.25, 35.9, {
        size: 26, x: 110, y: 862, tracking: 12, color: 'rgba(255,110,60,0.85)', glow: 0,
      });
    }
    subLine(c, MONSTER_CAPTIONS[10][2], t, 32.1, 33.3);
    subLine(c, MONSTER_CAPTIONS[11][2], t, 33.55, 35.55);
  }

  // ── Transitions ─────────────────────────────────────────────────────────
  const cuts = [[4.4, 0.16], [11.6, 0.55], [15.4, 0.2], [18.9, 0.14], [22.8, 0.24], [26.6, 0.18], [31.32, 0.0]];
  for (const [b, k] of cuts) {
    const dt = t - b;
    if (dt < 0 || dt > 0.34) continue;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = `rgba(255,${k > 0.4 ? 245 : 118},${k > 0.4 ? 240 : 56},${Math.max(0, k - dt * 1.5)})`;
    c.fillRect(0, 0, MONSTER_W, MONSTER_H);
    c.restore();
  }

  const fin = clamp(t / 0.55);
  if (fin < 1) {
    c.fillStyle = `rgba(0,0,0,${1 - fin})`;
    c.fillRect(0, 0, MONSTER_W, MONSTER_H);
  }
  const fout = clamp((MONSTER_DURATION - t) / 0.75);
  if (fout < 1) {
    c.fillStyle = `rgba(0,0,0,${1 - fout})`;
    c.fillRect(0, 0, MONSTER_W, MONSTER_H);
  }

  letterbox(c);
  hud(c, t, t < 11.6 ? 'I' : t < 18.9 ? 'II' : t < 26.6 ? 'III' : t < 31.9 ? 'IV' : 'V');
  progress(c, t);
  c.restore();

  // performance telemetry (voEnvelope reserved for future lip-sync on painted plates)
  const jaw = voEnvelope ? (voEnvelope[Math.min(voEnvelope.length - 1, Math.round(t * MONSTER_FPS))] || 0) : 0.5 + 0.5 * Math.sin(t * 6);
  return { shot: shot.key, jaw, t };
}
