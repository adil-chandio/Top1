// Flat-vector explainer style layer.
// One palette, one set of primitives, no outlines, rounded everything.
// Every scene imports from here so the film looks like one world.

import { GlobalFonts } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

export const PALETTE = {
  ink: '#050b1c',
  deep: '#0c1a3f',
  teal: '#3ddcd1',
  cyan: '#7fe9ff',
  violet: '#8a6cf0',
  pink: '#ff77bf',
  coral: '#ff8a5c',
  sun: '#ffd166',
  white: '#f4f8ff',
  mist: '#c9d8ff',
};

const DEFAULT_FONT_DIR = fileURLToPath(new URL('../cloud/assets/fonts/', import.meta.url));

/**
 * Register the OFL Nunito faces once. Rounded terminals, close to the flat-explainer look.
 * Episodes share one font set so a series keeps a single voice.
 */
export function registerFonts(fontDir = DEFAULT_FONT_DIR) {
  const faces = [
    ['Nunito_400Regular.ttf', 'Nunito'],
    ['Nunito_600SemiBold.ttf', 'NunitoSemi'],
    ['Nunito_800ExtraBold.ttf', 'NunitoHeavy'],
    ['Nunito_900Black.ttf', 'NunitoBlack'],
  ];
  for (const [file, alias] of faces) {
    const path = fontDir + file;
    if (!existsSync(path)) throw new Error(`Missing font ${path}`);
    GlobalFonts.registerFromPath(path, alias);
  }
}

// ---------------------------------------------------------------- math / easing

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOutCubic = (t) => 1 - (1 - t) ** 3;
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutQuint = (t) => 1 - (1 - t) ** 5;
export const easeOutBack = (t, s = 1.7) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
export const smoothstep = (t) => t * t * (3 - 2 * t);
/** 0 → 1 → 0 envelope, fully on between `a` and `b`, eased. */
export function envelope(t, a, b, fade = 0.35) {
  if (t <= a || t >= b) return 0;
  const rise = clamp((t - a) / fade);
  const fall = clamp((b - t) / fade);
  return Math.min(easeOutCubic(rise), easeOutCubic(fall));
}

/** Deterministic RNG so any frame can be rendered in isolation. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sum of sines with irrational-ish ratios: drifting, never repeats on screen. */
export function wobble(t, seed = 0) {
  return (
    Math.sin(t * 0.7 + seed * 1.7) * 0.55 +
    Math.sin(t * 1.31 + seed * 3.1) * 0.3 +
    Math.sin(t * 2.53 + seed * 5.7) * 0.15
  );
}

// ---------------------------------------------------------------- primitives

/**
 * Rounded rectangle, built by hand.
 *
 * The canvas `roundRect()` on this Skia build draws NOTHING when the transform has a
 * negative determinant (i.e. inside a y-flipped world frame). That silently erased
 * every rounded prop in the film while arcs and text kept working, so this builds the
 * path from lineTo/arcTo, which behave correctly under any transform.
 */
export function rr(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  const x0 = Math.min(x, x + w);
  const y0 = Math.min(y, y + h);
  const x1 = x0 + Math.abs(w);
  const y1 = y0 + Math.abs(h);
  ctx.beginPath();
  ctx.moveTo(x0 + rad, y0);
  ctx.lineTo(x1 - rad, y0);
  ctx.arcTo(x1, y0, x1, y0 + rad, rad);
  ctx.lineTo(x1, y1 - rad);
  ctx.arcTo(x1, y1, x1 - rad, y1, rad);
  ctx.lineTo(x0 + rad, y1);
  ctx.arcTo(x0, y1, x0, y1 - rad, rad);
  ctx.lineTo(x0, y0 + rad);
  ctx.arcTo(x0, y0, x0 + rad, y0, rad);
  ctx.closePath();
  return ctx;
}

export function circle(ctx, cx, cy, r) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  return ctx;
}

export function capsule(ctx, x1, y1, x2, y2, r) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const mid = Math.hypot(x2 - x1, y2 - y1) / 2;
  ctx.save();
  ctx.translate((x1 + x2) / 2, (y1 + y2) / 2);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.roundRect(-mid, -r, mid * 2, r * 2, r);
  ctx.restore();
  // roundRect path was built in the rotated space; rebuild untransformed
  ctx.beginPath();
  ctx.ellipse(x1, y1, r, r, 0, 0, Math.PI * 2);
  ctx.ellipse(x2, y2, r, r, 0, 0, Math.PI * 2);
  return ctx;
}

/** Rounded tapered bar, used for arrows, rulers, air currents and limbs. */
export function bar(ctx, x, y, w, h, r = h / 2) {
  return rr(ctx, x - w / 2, y - h / 2, w, h, r);
}

export function withGlow(ctx, color, blur, fn) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  fn();
  ctx.restore();
}

/**
 * A cumulus silhouette: a row of circles whose radii follow a bell curve, each one
 * resting ON the same baseline, so the union has a genuinely flat base and a
 * cauliflower top with no artificial rectangle and no outline anywhere.
 * `x,y` is the top-left of the bounding box; `h` is the puff height above the base.
 */
export function cloudShape(ctx, opts) {
  const {
    x, y, w, h, seed = 7, puffs = 9, squash = 1, drift = 0,
    top = '#ffffff', mid = '#dbe9ff', bottom = '#8fb6f5',
    glow = 0, glowColor = '#7fe9ff',
  } = opts;
  const rnd = mulberry32(seed);
  const baseY = y + h * squash;
  const circles = [];
  for (let i = 0; i < puffs; i += 1) {
    const u = (i + 0.5) / puffs;
    const bell = Math.sin(u * Math.PI) ** 0.85;
    const r = h * (0.2 + bell * 0.45) * (0.86 + rnd() * 0.26);
    const cx = x + w * (0.1 + u * 0.8) + (rnd() - 0.5) * w * 0.03 + drift * (0.45 + u * 0.55);
    circles.push([cx, baseY - r * 0.98, Math.min(r, w * 0.3)]);
  }
  // central mass so the middle never pinches between puffs
  circles.push([x + w * 0.5 + drift * 0.75, baseY - h * 0.34, Math.min(h * 0.46, w * 0.26)]);
  circles.push([x + w * 0.3 + drift * 0.6, baseY - h * 0.2, Math.min(h * 0.3, w * 0.18)]);
  circles.push([x + w * 0.7 + drift * 0.9, baseY - h * 0.22, Math.min(h * 0.32, w * 0.19)]);

  const path = () => {
    ctx.beginPath();
    for (const [cx, cy, rad] of circles) {
      ctx.moveTo(cx + rad, cy);
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    }
  };
  // Cumulus has a flat, well-defined base. Clipping the union at the baseline is what
  // turns a row of circles into a cloud instead of a string of sausages.
  const clipBase = () => {
    ctx.beginPath();
    ctx.rect(x - w, baseY - h * 6, w * 3, h * 6);
    ctx.clip();
  };
  return {
    path,
    baseY,
    fill(ctx2 = ctx) {
      ctx2.save();
      if (glow) {
        ctx2.shadowColor = glowColor;
        ctx2.shadowBlur = glow;
      }
      const g = ctx2.createLinearGradient(x, baseY - h, x, baseY);
      g.addColorStop(0, top);
      g.addColorStop(0.55, mid);
      g.addColorStop(1, bottom);
      ctx2.fillStyle = g;
      ctx2.save();
      clipBase();
      path();
      ctx2.fill('nonzero');
      ctx2.restore();
      ctx2.restore();
      return g;
    },
    /** Clipped inner light: gives the flat shape volume without an outline. */
    shade(ctx2 = ctx, strength = 0.5) {
      ctx2.save();
      clipBase();
      path();
      ctx2.clip('nonzero');
      const g = ctx2.createRadialGradient(
        x + w * 0.38, baseY - h * 0.82, h * 0.05,
        x + w * 0.38, baseY - h * 0.82, w * 0.6,
      );
      g.addColorStop(0, `rgba(255,255,255,${0.6 * strength})`);
      g.addColorStop(0.4, `rgba(226,240,255,${0.14 * strength})`);
      g.addColorStop(1, 'rgba(120,160,230,0)');
      ctx2.fillStyle = g;
      ctx2.fillRect(x - w, baseY - h * 3, w * 3, h * 4);
      const s = ctx2.createLinearGradient(x, baseY - h * 0.62, x, baseY);
      s.addColorStop(0, 'rgba(70,110,190,0)');
      s.addColorStop(1, `rgba(52,86,165,${0.32 * strength})`);
      ctx2.fillStyle = s;
      ctx2.fillRect(x - w, baseY - h * 0.6, w * 3, h * 1.2);
      ctx2.restore();
    },
  };
}

/**
 * Vertical sky gradient + slow nebula blooms + stars. Drawn under every scene.
 * `palette` lets an episode own its sky while the rest of the style stays shared.
 */
export function sky(ctx, W, H, t, rand, palette) {
  const pal = palette ?? {};
  const g = ctx.createLinearGradient(0, 0, W * 0.35, H);
  g.addColorStop(0, pal.top ?? '#0a1533');
  g.addColorStop(0.55, pal.mid ?? '#101c46');
  g.addColorStop(1, pal.bottom ?? '#070e24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const blooms = pal.blooms ?? [
    [0.18, 0.22, 0.55, 'rgba(80,90,220,0.30)'],
    [0.82, 0.16, 0.42, 'rgba(150,70,190,0.22)'],
    [0.62, 0.86, 0.5, 'rgba(40,140,190,0.16)'],
  ];
  for (const [bx, by, br, color] of blooms) {
    const cx = W * (bx + 0.012 * Math.sin(t * 0.09 + bx * 9));
    const cy = H * (by + 0.01 * Math.cos(t * 0.07 + by * 7));
    const r = Math.max(W, H) * br;
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  }
  // stars
  const rnd = rand ?? mulberry32(11);
  for (let i = 0; i < 130; i += 1) {
    const sx = rnd() * W;
    const sy = rnd() * H * 0.78;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.25 + rnd() * 0.5) + i));
    const r = 0.8 + rnd() * 1.7;
    ctx.fillStyle = `rgba(200,225,255,${0.08 + tw * 0.3})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Rounded hill silhouettes; `y` is the skyline in canvas px. */
export function hills(ctx, W, H, y, opts = {}) {
  const { color = '#060c1e', seed = 3, alpha = 1, amp = 1 } = opts;
  const rnd = mulberry32(seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-40, H + 40);
  let px = -40;
  const step = W * 0.16;
  let py = y;
  ctx.lineTo(px, py);
  while (px < W + step) {
    const nx = px + step;
    const ny = y + (rnd() - 0.5) * H * 0.05 * amp;
    ctx.quadraticCurveTo(px + step * 0.5, Math.min(py, ny) - H * 0.05 * amp, nx, ny);
    px = nx;
    py = ny;
  }
  ctx.lineTo(W + 40, H + 40);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Vignette + faint grain overlay, prebuilt once per size. */
export function makeGrainOverlay(W, H, seed = 5) {
  return { W, H, seed };
}

export function drawVignette(ctx, W, H, strength = 0.55) {
  const g = ctx.createRadialGradient(W * 0.5, H * 0.48, H * 0.32, W * 0.5, H * 0.5, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(2,5,16,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Text with weight, optional glow, and an explicit font alias. */
export function text(ctx, str, x, y, opts = {}) {
  const {
    size = 64, font = 'NunitoHeavy', color = PALETTE.white,
    align = 'center', baseline = 'middle', glow = 0, glowColor = 'rgba(120,240,255,0.75)',
    alpha = 1, letter = 0, maxWidth = 0,
  } = opts;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillStyle = color;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${letter}px`;
  if (glow) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glow;
  }
  if (maxWidth) ctx.fillText(str, x, y, maxWidth);
  else ctx.fillText(str, x, y);
  ctx.restore();
}

export function measure(ctx, str, size, font = 'NunitoHeavy', letter = 0) {
  ctx.save();
  ctx.font = `${size}px ${font}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${letter}px`;
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

/** Rounded label chip — the only "UI" allowed, in the style guide. */
export function chip(ctx, str, x, y, opts = {}) {
  const {
    size = 40, font = 'NunitoSemi', fg = PALETTE.mist, bg = 'rgba(12,26,63,0.72)',
    border = 'rgba(127,233,255,0.35)', padX = 26, padY = 13, alpha = 1, align = 'center',
  } = opts;
  const w = measure(ctx, str, size, font) + padX * 2;
  const h = size + padY * 2;
  const left = align === 'center' ? x - w / 2 : x;
  ctx.save();
  ctx.globalAlpha = alpha;
  rr(ctx, left, y - h / 2, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, str, left + w / 2, y + 1, { size, font, color: fg });
  ctx.restore();
  return { w, h, left };
}

/** Scale bar for the micro/metre scenes so a claim has a ruler next to it. */
export function scaleBar(ctx, x, y, pxPerUnit, unitPx, label, opts = {}) {
  const { color = PALETTE.cyan, alpha = 0.95, size = 32 } = opts;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y - 14);
  ctx.lineTo(x, y);
  ctx.lineTo(x + unitPx, y);
  ctx.lineTo(x + unitPx, y - 14);
  ctx.stroke();
  text(ctx, label, x + unitPx / 2, y + 30, { size, font: 'NunitoSemi', color });
  ctx.restore();
}
