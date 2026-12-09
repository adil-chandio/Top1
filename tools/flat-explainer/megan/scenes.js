import {
  PALETTE as P, rr, circle, mulberry32, clamp, lerp,
  easeOutCubic, easeOutBack, easeOutQuint, smoothstep, withGlow, text, chip, measure,
} from '../lib/style.js';
import { WORLD, project, applyCamera, resetTransform, layer } from './world.js';

// ---------------------------------------------------------------- helpers

/** Night-on-the-swamp palette; the series shares the type, not the colours. */
const S = {
  moon: '#dff3e8',
  pale: '#a9d8c6',
  teal: '#4fd6bd',
  deep: '#0b2430',
  bark: '#2b3f3a',
  barkLit: '#4a6157',
  moss: '#3f7a5e',
  leaf: '#2f8a6b',
  amber: '#ffcf7a',
  sulfur: '#ffe08a',
  ink: '#02090d',
};

function screen(ctx, cam, W, H, fn) {
  resetTransform(ctx);
  fn(W, H, W / cam.span);
  applyCamera(ctx, cam, W, H);
}

function dot(ctx, x, y, r) {
  circle(ctx, x, y, r);
  ctx.fill();
}

function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  dot(ctx, x, y, r);
}

// ---------------------------------------------------------------- the swamp

/** Canopy haze: a soft band of foliage behind everything, so the swamp has depth. */
function canopyHaze(ctx, t, cam, W, H, alpha = 1) {
  const [, hy] = project(cam, W, H, 0, 7.5);
  resetTransform(ctx);
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(0, hy - H * 0.5, 0, hy + H * 0.35);
  g.addColorStop(0, 'rgba(6,26,26,0)');
  g.addColorStop(0.55, 'rgba(14,54,48,0.55)');
  g.addColorStop(1, 'rgba(8,32,32,0.85)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // hanging frond silhouettes along the top
  const rnd = mulberry32(7);
  for (let i = 0; i < 26; i += 1) {
    const x = (i / 26) * W + rnd() * 40;
    const len = 90 + rnd() * 190;
    const sway = Math.sin(t * 0.35 + i) * 8;
    ctx.globalAlpha = alpha * (0.18 + rnd() * 0.22);
    ctx.fillStyle = '#0d3a34';
    ctx.save();
    ctx.translate(x, -20);
    ctx.rotate(Math.PI + sway * 0.004);
    rr(ctx, -14, 0, 28, len, 14);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  applyCamera(ctx, cam, W, H);
}

/** Distant tree wall: dark trunks with a moonlit edge, denser than any modern forest. */
function treeWall(ctx, t, alpha = 1, seed = 21, count = 16) {
  const rnd = mulberry32(seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i += 1) {
    const x = -19 + (i / count) * 38 + (rnd() - 0.5) * 1.2;
    const w = 0.22 + rnd() * 0.4;
    const h = 6.5 + rnd() * 6.5;
    const lean = (rnd() - 0.5) * 0.5;
    ctx.save();
    ctx.translate(x, WORLD.water);
    ctx.rotate(lean);
    // trunk, faintly lit on the moon side
    const g = ctx.createLinearGradient(-w, 0, w, 0);
    g.addColorStop(0, 'rgba(74,97,87,0.85)');
    g.addColorStop(0.35, 'rgba(43,63,58,0.9)');
    g.addColorStop(1, 'rgba(12,26,26,0.95)');
    ctx.fillStyle = g;
    rr(ctx, -w / 2, 0, w, h, w * 0.4);
    ctx.fill();
    // a lit edge on the moon side, or the trunk vanishes into the night
    ctx.strokeStyle = 'rgba(126,186,166,0.28)';
    ctx.lineWidth = Math.max(2, w * 0.11);
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, h * 0.02);
    ctx.lineTo(-w * 0.34, h * 0.98);
    ctx.stroke();
    // crown: a few flat fronds, no outlines
    ctx.globalAlpha = alpha * 0.85;
    const fronds = 4 + Math.floor(rnd() * 3);
    for (let f = 0; f < fronds; f += 1) {
      const a = -Math.PI / 2 + (f - fronds / 2) * 0.42 + Math.sin(t * 0.3 + f) * 0.02;
      const len = 1.6 + rnd() * 1.9;
      ctx.save();
      ctx.translate(0, h);
      ctx.rotate(a);
      ctx.fillStyle = f % 2 ? 'rgba(47,138,107,0.5)' : 'rgba(32,90,80,0.55)';
      rr(ctx, 0, -0.12, len, 0.24, 0.12);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

/** The five foreground calamites from the world, ribbed and jointed. */
function stems(ctx, t) {
  for (const s of WORLD.stems) {
    ctx.save();
    const g = ctx.createLinearGradient(s.x - s.r, 0, s.x + s.r, 0);
    g.addColorStop(0, 'rgba(84,110,96,0.95)');
    g.addColorStop(0.4, 'rgba(46,68,60,0.98)');
    g.addColorStop(1, 'rgba(10,24,24,1)');
    ctx.fillStyle = g;
    const sway = Math.sin(t * 0.4 + s.seed) * 0.08;
    ctx.save();
    ctx.translate(s.x, WORLD.water);
    ctx.rotate(sway);
    rr(ctx, -s.r / 2, 0, s.r, s.h, s.r * 0.45);
    ctx.fill();
    // node rings
    ctx.strokeStyle = 'rgba(160,196,178,0.16)';
    ctx.lineWidth = s.r * 0.1;
    for (let y = 0.5; y < s.h; y += s.r * 2.6) {
      ctx.beginPath();
      ctx.moveTo(-s.r / 2, y);
      ctx.lineTo(s.r / 2, y);
      ctx.stroke();
    }
    // whorls of needle leaves at every joint: horsetails are green all the way up
    for (let wy2 = s.h * 0.26; wy2 <= s.h; wy2 += s.r * 3.0) {
      const k = 0.45 + 0.55 * (wy2 / s.h);
      const lw = s.r * 3.1 * k;
      // the joint itself
      ctx.fillStyle = 'rgba(20,44,40,0.9)';
      rr(ctx, -s.r * 0.62, wy2 - s.r * 0.24, s.r * 1.24, s.r * 0.48, s.r * 0.24);
      ctx.fill();
      // needles: thin, drooping, in a whorl
      for (let k2 = 0; k2 < 13; k2 += 1) {
        const a = -Math.PI / 2 + (k2 - 6) * 0.235 + (wy2 % 2 ? 0.1 : 0);
        const droop = Math.sin((k2 - 6) * 0.4) * 0.22;
        ctx.save();
        ctx.translate(0, wy2);
        ctx.rotate(a + droop);
        ctx.fillStyle = k2 % 2 ? 'rgba(84,158,126,0.9)' : 'rgba(58,122,100,0.9)';
        rr(ctx, 0, -0.018, lw, 0.036, 0.018);
        ctx.fill();
        ctx.restore();
      }
    }
    // terminal cone
    ctx.fillStyle = 'rgba(88,164,132,0.9)';
    ctx.save();
    ctx.translate(0, s.h);
    ctx.beginPath();
    ctx.moveTo(-s.r * 0.34, 0);
    ctx.lineTo(0, s.r * 1.3);
    ctx.lineTo(s.r * 0.34, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
    ctx.restore();
  }
}

/** Lepidodendron trunks: tall, club-moss scaled, forking very late. */
function bigTrees(ctx, t) {
  for (const tr of WORLD.trees) {
    ctx.save();
    const g = ctx.createLinearGradient(tr.x - tr.r, 0, tr.x + tr.r, 0);
    g.addColorStop(0, 'rgba(70,92,80,0.9)');
    g.addColorStop(0.45, 'rgba(36,54,48,0.95)');
    g.addColorStop(1, 'rgba(8,20,20,1)');
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(tr.x, WORLD.water);
    ctx.rotate(Math.sin(t * 0.25 + tr.seed) * 0.03);
    rr(ctx, -tr.r / 2, 0, tr.r, tr.h * 0.78, tr.r * 0.4);
    ctx.fill();
    // fork: two crowns
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(0, tr.h * 0.78);
      ctx.rotate(side * 0.34);
      rr(ctx, -tr.r * 0.32, 0, tr.r * 0.64, tr.h * 0.22, tr.r * 0.3);
      ctx.fill();
      ctx.fillStyle = 'rgba(47,138,107,0.55)';
      for (let k = 0; k < 5; k += 1) {
        ctx.save();
        ctx.translate(0, tr.h * 0.22);
        ctx.rotate(-Math.PI / 2 + (k - 2) * 0.5);
        rr(ctx, 0, -0.1, 1.8 + k * 0.1, 0.2, 0.1);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
  }
}

/** Standing water: dark, with a moon path and slow rings. */
function water(ctx, t, cam, W, H, opts = {}) {
  const reflect = opts.reflect !== false;
  const [, wy] = project(cam, W, H, 0, WORLD.water);
  resetTransform(ctx);
  ctx.save();
  // the surface itself fills the lower frame
  const g = ctx.createLinearGradient(0, wy, 0, H);
  g.addColorStop(0, 'rgba(26,72,74,0)');
  g.addColorStop(0.06, 'rgba(24,66,70,0.62)');
  g.addColorStop(0.3, 'rgba(10,34,40,0.97)');
  g.addColorStop(1, '#020a0e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, Math.max(wy, -H));
  for (let x = 0; x <= W; x += 18) {
    const wx = cam.x + (x - W / 2) / (W / cam.span);
    ctx.lineTo(x, wy + Math.sin(wx * 0.6 + t * 0.4) * 3);
  }
  ctx.lineTo(W, H + 10);
  ctx.lineTo(0, H + 10);
  ctx.closePath();
  ctx.fill();
  // a low mist band at the horizon: coal swamps were humid, and it kills the seam
  const hz = ctx.createLinearGradient(0, wy - H * 0.13, 0, wy + 4);
  hz.addColorStop(0, 'rgba(96,168,158,0)');
  hz.addColorStop(0.75, 'rgba(96,168,158,0.16)');
  hz.addColorStop(1, 'rgba(120,190,175,0.26)');
  ctx.fillStyle = hz;
  ctx.fillRect(0, wy - H * 0.13, W, H * 0.13 + 4);
  // reflections: a soft, feathered smear under each trunk — still water holds a shape,
  // it does not hold an edge
  const ppu = W / cam.span;
  const columns = [
    ...WORLD.stems.map((st) => ({ x: st.x, w: st.r * 5.5, h: st.h * 0.6 })),
    ...WORLD.trees.map((tr) => ({ x: tr.x, w: tr.r * 6.0, h: tr.h * 0.55 })),
  ];
  for (const c of (reflect ? columns : [])) {
    const [sx] = project(cam, W, H, c.x, WORLD.water);
    const rw = Math.max(10, c.w * ppu);
    const rh = Math.min((H - wy) * 0.95, c.h * ppu * 0.6);
    if (rh < 6) continue;
    ctx.save();
    ctx.translate(sx + Math.sin(t * 0.8 + c.x) * 4, wy + rh * 0.32);
    ctx.scale(1, rh / rw);
    const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rw * 0.5);
    rg.addColorStop(0, 'rgba(112,186,166,0.22)');
    rg.addColorStop(0.55, 'rgba(70,136,124,0.10)');
    rg.addColorStop(1, 'rgba(30,80,80,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rw * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  applyCamera(ctx, cam, W, H);
}

/** Slow mist drifting across the water: the air in a coal swamp was never still. */
function mist(ctx, t, W, H, alpha = 1) {
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const rnd = mulberry32(17);
  for (let i = 0; i < 9; i += 1) {
    const y = H * (0.62 + rnd() * 0.3);
    const w = 420 + rnd() * 700;
    const x = ((t * (12 + rnd() * 22) + rnd() * W * 2) % (W + 900)) - 450;
    const h = 40 + rnd() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, w / 2);
    g.addColorStop(0, `rgba(126,196,182,${0.05 + rnd() * 0.05})`);
    g.addColorStop(1, 'rgba(126,196,182,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Moon, high and soft, with a halo. Screen space so it never drifts with the camera. */
function moon(ctx, t, W, H, alpha = 1, cam = null) {
  resetTransform(ctx);
  ctx.save();
  ctx.globalAlpha = alpha;
  // the moon is the far plane: it drifts a few pixels against the camera, so a pan reads as
  // a pan and not as a moving backdrop
  const mx = W * (0.76 - 0.028 * ((cam?.x ?? 0) / 10));
  const my = H * (0.17 + 0.012 * ((cam?.y ?? 5) - 5));
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, mx, my, 300, 'rgba(180,224,208,0.10)');
  glow(ctx, mx, my, 150, 'rgba(214,244,232,0.14)');
  ctx.globalCompositeOperation = 'source-over';
  const g = ctx.createRadialGradient(mx - 20, my - 20, 10, mx, my, 62);
  g.addColorStop(0, '#f4fbf7');
  g.addColorStop(1, '#c3e4d8');
  ctx.fillStyle = g;
  dot(ctx, mx, my, 58);
  ctx.restore();
}

// ---------------------------------------------------------------- the fly

/**
 * The giant griffenfly, drawn top-down from its body centre, wingspan = 0.70 m by default.
 * Four long tapered wings held in an X, a segmented abdomen, and the big eyes — this is
 * the animal, not a diagram of it.
 */
function fly(ctx, t, opts = {}) {
  const {
    x = WORLD.fly.x, y = WORLD.fly.y, span = WORLD.fly.wingspan,
    alpha = 1, shadow = 0, tilt = 0, hover = 0, wingAlpha = 1, flip = false,
  } = opts;
  const L = span;
  // Two clocks: the wings beat, the body answers a moment later. That lag — overlapping
  // action, the fifth principle — is the whole difference between a sprite moving and an
  // animal flying.
  const WING_HZ = 2.7;
  const beat = Math.sin(t * Math.PI * 2 * WING_HZ);
  const lag = Math.sin((t - 0.055) * Math.PI * 2 * WING_HZ);
  // the body rides the average lift of the last stroke, not the stroke itself
  const lift = lag * L * 0.022;
  const bank = Math.sin(t * 0.62) * 0.05 + lag * 0.012;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y + lift + Math.sin(t * 0.9) * L * 0.045 + hover);
  ctx.rotate(tilt + bank);
  // flying the other way: mirroring the whole animal keeps the wing shading pointing at the
  // moon instead of drawing a second, differently-lit insect
  if (flip) ctx.scale(-1, 1);

  // --- four wings held in a shallow X: forewings swept forward, hindwings back
  // (a meganisopteran kept its wings spread, unlike the folded rest of a modern dragonfly)
  const wings = [
    { len: 0.50, a: -0.50, c: 0.072, k: 0 },   // forewing
    { len: 0.46, a: 0.34, c: 0.066, k: 1 },    // hindwing
  ];
  for (const side of [-1, 1]) {
    for (const w of wings) {
      const flap = beat * (w.k === 0 ? 0.07 : 0.05);
      ctx.save();
      ctx.rotate(side * (w.a + flap * side));
      ctx.scale(side, 1);
      const wl = L * w.len;
      const ch = L * w.c;
      const wg = ctx.createLinearGradient(0, 0, wl, 0);
      wg.addColorStop(0, `rgba(150,232,212,${0.55 * wingAlpha})`);
      wg.addColorStop(0.35, `rgba(196,248,232,${0.72 * wingAlpha})`);
      wg.addColorStop(0.8, `rgba(168,240,220,${0.55 * wingAlpha})`);
      wg.addColorStop(1, `rgba(120,214,196,${0.3 * wingAlpha})`);
      ctx.fillStyle = wg;
      // a long tapered wing: broad at the root, drawn out to a fine tip
      ctx.beginPath();
      ctx.moveTo(0, -ch * 0.5);
      ctx.bezierCurveTo(wl * 0.32, -ch * 1.02, wl * 0.8, -ch * 0.58, wl, -ch * 0.04);
      ctx.bezierCurveTo(wl * 0.76, ch * 0.48, wl * 0.32, ch * 0.92, wl * 0.04, ch * 0.46);
      ctx.closePath();
      ctx.fill();
      // veins, fanning from the root, plus one cross-vein so it reads as an insect wing
      ctx.strokeStyle = `rgba(30,86,76,${0.35 * wingAlpha})`;
      ctx.lineWidth = Math.max(L * 0.0022, 0.0012);
      for (let v = 1; v <= 6; v += 1) {
        const u = v / 6;
        ctx.beginPath();
        ctx.moveTo(wl * 0.05, -ch * 0.2);
        ctx.quadraticCurveTo(wl * (0.34 + u * 0.18), -ch * 0.1, wl * (0.5 + u * 0.46), -ch * (0.02 + 0.3 * u));
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * wingAlpha})`;
      ctx.lineWidth = Math.max(L * 0.005, 0.0022);
      ctx.beginPath();
      ctx.moveTo(0, -ch * 0.5);
      ctx.bezierCurveTo(wl * 0.32, -ch * 1.02, wl * 0.8, -ch * 0.58, wl, -ch * 0.04);
      ctx.stroke();
      // a darker trailing shade keeps the far wing from vanishing against the night
      ctx.strokeStyle = `rgba(96,190,170,${0.4 * wingAlpha})`;
      ctx.lineWidth = Math.max(L * 0.004, 0.0018);
      ctx.beginPath();
      ctx.moveTo(wl, -ch * 0.04);
      ctx.bezierCurveTo(wl * 0.76, ch * 0.48, wl * 0.32, ch * 0.92, wl * 0.04, ch * 0.46);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- abdomen: long, segmented, tapering, nearly as thick as the thorax at the root
  const bodyL = L * 0.60;
  // the tail arrives late: rotate the abdomen about the thorax by its own small phase
  ctx.save();
  ctx.rotate(Math.sin((t - 0.19) * 1.5) * 0.035 - bank * 0.6);
  const ab = ctx.createLinearGradient(0, -L * 0.05, 0, L * 0.05);
  ab.addColorStop(0, '#79cdb2');
  ab.addColorStop(0.5, '#2d7a66');
  ab.addColorStop(1, '#0f312b');
  ctx.fillStyle = ab;
  ctx.beginPath();
  ctx.moveTo(-L * 0.02, -L * 0.055);
  ctx.quadraticCurveTo(-bodyL * 0.55, -L * 0.038, -bodyL * 0.94, -L * 0.012);
  ctx.quadraticCurveTo(-bodyL * 1.02, 0, -bodyL * 0.94, L * 0.014);
  ctx.quadraticCurveTo(-bodyL * 0.55, L * 0.04, -L * 0.02, L * 0.058);
  ctx.closePath();
  ctx.fill();
  // segment bands
  ctx.strokeStyle = 'rgba(6,24,22,0.45)';
  ctx.lineWidth = Math.max(L * 0.004, 0.0018);
  for (let i = 1; i <= 7; i += 1) {
    const u = i / 8;
    const px = -L * 0.04 - u * (bodyL * 0.96 - L * 0.04);
    const hw = L * (0.052 - u * 0.034);
    ctx.beginPath();
    ctx.moveTo(px, -hw);
    ctx.quadraticCurveTo(px + L * 0.014, 0, px, hw);
    ctx.stroke();
  }
  // thorax, slightly wider than the abdomen (it carries four wings)
  const th = ctx.createLinearGradient(0, -L * 0.08, 0, L * 0.08);
  th.addColorStop(0, '#8adcc0');
  th.addColorStop(1, '#1d5045');
  ctx.fillStyle = th;
  ctx.beginPath();
  ctx.ellipse(L * 0.02, 0, L * 0.1, L * 0.074, 0, 0, Math.PI * 2);
  ctx.fill();
  // head with the enlarged compound eyes, front-on and wide
  ctx.fillStyle = '#2a6b5c';
  ctx.beginPath();
  ctx.ellipse(L * 0.125, 0, L * 0.05, L * 0.056, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const sy of [-1, 1]) {
    const eg = ctx.createRadialGradient(L * 0.14, sy * L * 0.026, 0, L * 0.14, sy * L * 0.026, L * 0.032);
    eg.addColorStop(0, '#d6fff4');
    eg.addColorStop(1, '#4fc9ac');
    ctx.fillStyle = eg;
    dot(ctx, L * 0.14, sy * L * 0.026, L * 0.032);
  }
  ctx.restore();

  ctx.restore(); // abdomen sway

  if (shadow > 0) {
    ctx.save();
    ctx.globalAlpha = 0.3 * shadow * alpha;
    ctx.fillStyle = S.ink;
    ctx.beginPath();
    ctx.ellipse(x + 0.08, WORLD.water + 0.01, L * 0.5, L * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Foreground ferns: crisp silhouettes rooted in the bottom corners, so a night shot has
 * a near plane. They never cross the middle of the frame or the type.
 */
function fronds(ctx, t, W, H, alpha = 1, seed = 5) {
  if (alpha <= 0.001) return;
  const rnd = mulberry32(seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  for (const side of [-1, 1]) {
    const bx = side < 0 ? -W * 0.02 : W * 1.02;
    const by = H * 1.04;
    const arms = 4 + Math.floor(rnd() * 2);
    for (let a = 0; a < arms; a += 1) {
      const spread = -side * (0.55 + (a / arms) * 0.85);
      const ang = spread + Math.sin(t * 0.35 + a + seed) * 0.012;
      const len = H * (0.34 + rnd() * 0.3);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ang);
      ctx.fillStyle = a % 2 ? 'rgba(13,54,48,1)' : 'rgba(8,38,35,1)';
      // a blade: narrow root widening slightly, tapering to a point, with saw-tooth pinnae
      const w0 = H * 0.02;
      ctx.beginPath();
      ctx.moveTo(0, -w0);
      ctx.bezierCurveTo(len * 0.3, -w0 * 2.1, len * 0.72, -w0 * 1.6, len, 0);
      ctx.bezierCurveTo(len * 0.72, w0 * 1.6, len * 0.3, w0 * 2.1, 0, w0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

/** A low bank with reeds on the near edge, for the beats that happen out over the water. */
function bank(ctx, t, W, H, alpha = 1, seed = 3) {
  if (alpha <= 0.001) return;
  const rnd = mulberry32(seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  // a dark band of shore at the very bottom
  const g = ctx.createLinearGradient(0, H * 0.86, 0, H);
  g.addColorStop(0, 'rgba(4,18,20,0)');
  g.addColorStop(1, 'rgba(3,16,18,0.98)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.86, W, H * 0.14);
  // reeds, in clumps, thin and leaning the same way
  let x = -20;
  while (x < W + 20) {
    const clump = 4 + Math.floor(rnd() * 5);
    const baseH = H * (0.05 + rnd() * 0.09);
    for (let i = 0; i < clump; i += 1) {
      const px = x + (rnd() - 0.5) * 26;
      const h = baseH * (0.6 + rnd() * 0.7);
      const lean = 6 + rnd() * 22;
      const sway = Math.sin(t * 0.5 + px * 0.01) * 4;
      ctx.globalAlpha = alpha * (0.4 + rnd() * 0.4);
      ctx.strokeStyle = '#1d544c';
      ctx.lineWidth = 1.5 + rnd() * 2.5;
      ctx.beginPath();
      ctx.moveTo(px, H + 4);
      ctx.quadraticCurveTo(px + lean * 0.4 + sway * 0.4, H - h * 0.55, px + lean + sway, H - h);
      ctx.stroke();
      if (rnd() > 0.55) {
        ctx.fillStyle = 'rgba(24,72,64,0.95)';
        rr(ctx, px + lean + sway - 3, H - h - 16, 6, 20, 3);
        ctx.fill();
      }
    }
    x += 30 + rnd() * 90;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the eye

/**
 * A compound eye made of visible facets, drawn in screen space. This is the one thing
 * that makes a 300-million-year-old insect feel real rather than diagrammed, and it is
 * honest: meganisopterans had conspicuously enlarged eyes (wiki).
 */
function compoundEye(ctx, x, y, r, t, opts = {}) {
  const { alpha = 1, open = 1, cells = 54, rise = 1 } = opts;
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  // the globe
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, 'rgba(126,236,206,0.95)');
  g.addColorStop(0.55, 'rgba(38,138,116,0.95)');
  g.addColorStop(1, 'rgba(8,38,36,0.98)');
  ctx.fillStyle = g;
  dot(ctx, x, y, r);
  // specular: two highlights, one hard and small, one broad and soft — the cheap trick that
  // turns a shaded circle into a wet sphere
  ctx.save();
  circle(ctx, x, y, r);
  ctx.clip();
  const spec = ctx.createRadialGradient(x - r * 0.42, y - r * 0.46, 0, x - r * 0.42, y - r * 0.46, r * 0.5);
  spec.addColorStop(0, `rgba(232,255,248,${0.5 * alpha})`);
  spec.addColorStop(0.28, `rgba(200,255,240,${0.16 * alpha})`);
  spec.addColorStop(1, 'rgba(200,255,240,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // a rim of moonlight on the lower right, so the globe is lit from two directions
  const rim = ctx.createRadialGradient(x + r * 0.5, y + r * 0.55, r * 0.1, x + r * 0.5, y + r * 0.55, r * 1.05);
  rim.addColorStop(0, 'rgba(120,220,200,0)');
  rim.addColorStop(0.78, 'rgba(120,220,200,0)');
  rim.addColorStop(1, `rgba(150,245,220,${0.22 * alpha})`);
  ctx.fillStyle = rim;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  // facets, clipped to the globe, densest at the centre and shrinking to the rim
  ctx.save();
  circle(ctx, x, y, r * 0.99);
  ctx.clip();
  const rings = 7;
  let n = 0;
  for (let ring = 1; ring <= rings; ring += 1) {
    const rr2 = (ring / rings) * r * 0.96;
    const count = Math.max(3, Math.round(ring * 2.1));
    for (let i = 0; i < count && n < cells; i += 1) {
      const a = (i / count) * Math.PI * 2 + ring * 0.4 + t * 0.08;
      const cx = x + Math.cos(a) * rr2;
      const cy = y + Math.sin(a) * rr2 * 0.96;
      const size = r * 0.115 * (1 - ring * 0.045);
      const lit = 0.3 + 0.5 * clamp(1 - Math.hypot(Math.cos(a) * rr2 / r + 0.45, Math.sin(a) * rr2 / r + 0.4));
      ctx.globalAlpha = alpha * lit * (0.35 + 0.65 * rise);
      ctx.fillStyle = '#0b2f2c';
      ctx.beginPath();
      for (let k = 0; k < 6; k += 1) {
        const ha = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + Math.cos(ha) * size;
        const py = cy + Math.sin(ha) * size;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      // a specular pip so the eye looks wet
      if (n % 3 === 0) {
        ctx.globalAlpha = alpha * lit * 0.9 * (0.35 + 0.65 * rise);
        ctx.fillStyle = 'rgba(206,255,240,0.8)';
        dot(ctx, cx - size * 0.18, cy - size * 0.2, size * 0.28);
      }
      n += 1;
    }
  }
  // the central facet, brightest
  ctx.globalAlpha = alpha * 0.9 * (0.4 + 0.6 * rise);
  ctx.fillStyle = 'rgba(226,255,246,0.75)';
  dot(ctx, x, y, r * 0.1);
  ctx.restore();
  // a single bright rim light, no outline stroke anywhere else
  ctx.globalAlpha = alpha * 0.75;
  ctx.strokeStyle = 'rgba(215,255,244,0.45)';
  ctx.lineWidth = Math.max(2, r * 0.02);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.985, Math.PI * 1.05, Math.PI * 1.62);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- the breath

/**
 * The breathing tree: a spiracle on the body wall, a tube running inward, and the fine
 * tracheoles that end on the muscle. Drawn small and dense on purpose — the whole argument
 * is that this network did not get denser as bodies got bigger.
 */
function trachea(ctx, x, y, len, t, opts = {}) {
  const { alpha = 1, angle = 0, pulse = 1 } = opts;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  // the main tube
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, 'rgba(79,214,189,0.95)');
  g.addColorStop(1, 'rgba(223,243,232,0.4)');
  ctx.fillStyle = g;
  rr(ctx, 0, -13, len, 26, 13);
  ctx.fill();
  // branching: each branch splits twice more into tracheoles
  ctx.lineCap = 'round';
  const branch = (bx, by, ang, l, depth) => {
    const ex = bx + Math.cos(ang) * l;
    const ey = by + Math.sin(ang) * l;
    ctx.strokeStyle = depth === 1 ? 'rgba(223,243,232,0.55)' : 'rgba(223,243,232,0.32)';
    ctx.lineWidth = depth === 1 ? 4.5 : depth === 2 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + ex) / 2 + Math.cos(ang + 1.57) * l * 0.18, (by + ey) / 2 + Math.sin(ang + 1.57) * l * 0.18, ex, ey);
    ctx.stroke();
    if (depth < 3) {
      for (const d of [-0.55, 0.3]) branch(ex, ey, ang + d, l * 0.62, depth + 1);
    }
  };
  for (let i = 1; i <= 5; i += 1) {
    const px = (i / 6) * len;
    branch(px, 0, -1.15 + (i % 2) * 0.15, 46, 1);
    branch(px, 0, 1.15 - (i % 2) * 0.15, 46, 1);
  }
  // air, travelling outward in pulses
  for (let i = 0; i < 5; i += 1) {
    const u = ((t * 0.4 + i / 5) % 1);
    ctx.globalAlpha = alpha * Math.sin(u * Math.PI) * 0.85 * pulse;
    ctx.fillStyle = 'rgba(214,255,242,0.95)';
    dot(ctx, u * len, 0, 9);
  }
  ctx.restore();
}

/** A body segment: ribbed cuticle, a row of spiracles, and the tracheal tree inside it. */
function limbSegment(ctx, x, y, w, h, t, opts = {}) {
  const { alpha = 1, treeK = 0 } = opts;
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  // cuticle
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(38,96,84,1)');
  g.addColorStop(0.45, 'rgba(20,58,52,1)');
  g.addColorStop(1, 'rgba(9,32,30,1)');
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  // ribs
  ctx.save();
  rr(ctx, x, y, w, h, h / 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(6,26,24,0.5)';
  ctx.lineWidth = 5;
  for (let i = 1; i < 9; i += 1) {
    const px = x + (i / 9) * w;
    ctx.beginPath();
    ctx.moveTo(px, y + 6);
    ctx.quadraticCurveTo(px + 10, y + h / 2, px, y + h - 6);
    ctx.stroke();
  }
  // the breathing tree, inside the body
  if (treeK > 0) {
    ctx.globalAlpha = alpha * clamp(treeK);
    trachea(ctx, x + w * 0.12, y + h * 0.5, w * 0.72, t, { alpha: 1 });
    ctx.globalAlpha = alpha;
  }
  ctx.restore();
  // spiracles: the holes the air comes in through
  for (let i = 0; i < 4; i += 1) {
    const px = x + w * (0.2 + i * 0.2);
    const k = clamp((treeK - i * 0.12) * 3);
    ctx.globalAlpha = alpha * (0.5 + 0.5 * k);
    ctx.fillStyle = 'rgba(2,12,14,0.95)';
    dot(ctx, px, y + 3, 8);
    ctx.strokeStyle = 'rgba(120,236,208,0.75)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, y + 3, 8, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the two answers

/**
 * A claim card: the old answer and the new one, side by side. The point of the beat is
 * that the second is a question of what was absent, not what was present.
 */
function claimColumn(ctx, x, y, w, opts = {}) {
  const {
    head = '', body = '', tone = 'old', alpha = 1, drop = 0, struck = 0, glowK = 0,
  } = opts;
  if (alpha <= 0.001) return;
  const h = 250;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(0, drop);
  const live = tone === 'new';
  ctx.fillStyle = live ? 'rgba(12,54,50,0.92)' : 'rgba(6,22,26,0.86)';
  rr(ctx, x, y, w, h, 26);
  ctx.fill();
  if (glowK > 0) {
    ctx.globalAlpha = alpha * 0.9 * glowK;
    ctx.strokeStyle = 'rgba(79,214,189,0.85)';
    ctx.lineWidth = 3;
    rr(ctx, x, y, w, h, 26);
    ctx.stroke();
    ctx.globalAlpha = alpha;
  }
  text(ctx, head, x + 34, y + 78, {
    size: 40, font: 'NunitoHeavy', color: live ? S.teal : 'rgba(169,216,198,0.75)', align: 'left',
  });
  text(ctx, body, x + 34, y + 150, {
    size: 56, font: 'NunitoBlack', color: live ? S.moon : 'rgba(223,243,232,0.8)', align: 'left',
  });
  if (struck > 0) {
    const bw = measure(ctx, body, '56px NunitoBlack');
    ctx.strokeStyle = S.amber;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 30, y + 148);
    ctx.lineTo(x + 30 + (bw + 12) * struck, y + 148);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- scenes

export function buildScenes() {
  const scenes = {};

  // 1. HOOK — the question, over a swamp that is unmistakably not ours.
  scenes.hook = {
    draw(ctx, { t, cam, local, W, H }) {
      const intro = easeOutCubic(clamp(local / 1.1));
      // parallax: the near bank moves faster than the swamp, so the frame has depth
      moon(ctx, t, W, H, intro, cam);
      layer(ctx, cam, W, H, 0.82, () => treeWall(ctx, t, 0.34 * intro, 21, 16));
      bigTrees(ctx, t);
      canopyHaze(ctx, t, cam, W, H, 0.85 * intro);
      water(ctx, t, cam, W, H);
      stems(ctx, t);
      mist(ctx, t, W, H, 0.9);
      // the animal crosses high, above the type, silhouetted on the moon path
      const cross = easeOutCubic(clamp((local - 0.5) / 5.0));
      fly(ctx, t, {
        x: lerp(-8.5, 2.4, cross),
        y: lerp(9.4, 8.3, cross) + Math.sin(t * 0.8) * 0.1,
        alpha: clamp((local - 0.6) / 0.8),
        tilt: -0.04 + Math.sin(t * 0.7) * 0.03,
        span: WORLD.fly.wingspan * 2.1,
      });
      // a second animal cuts across the far water, lower and faster, so the last second of
      // the hook is never a static frame to rest on
      if (local > 3.1) {
        const cross2 = easeOutCubic(clamp((local - 3.1) / 2.9));
        fly(ctx, t + 3.7, {
          x: lerp(6.2, -4.2, cross2),
          y: lerp(2.6, 5.4, cross2),
          alpha: clamp((local - 3.1) / 0.5) * 0.85,
          tilt: 0.18 - Math.sin(t * 0.9) * 0.06,
          span: WORLD.fly.wingspan * 1.55,
          flip: true,
        });
      }
      screen(ctx, cam, W, H, (w, h) => bank(ctx, t, W, H, 0.95, 9));
      return { title: { text: 'Why were', sub: 'insects huge?', outAt: 4.6, y: 0.62 } };
    },
  };

  // 2. EYE — the animal itself, in close-up. Twelve facets for twelve facts.
  scenes.eye = {
    draw(ctx, { t, cam, local, W, H }) {
      moon(ctx, t, W, H, 0.55, cam);
      treeWall(ctx, t, 0.3, 33, 12);
      canopyHaze(ctx, t, cam, W, H, 0.4);
      const k = easeOutQuint(clamp(local / 1.2));
      screen(ctx, cam, W, H, (w, h) => {
        const r = lerp(120, 235, k);
        const cx = w * 0.5;
        const cy = lerp(h * 0.54, h * 0.47, k);
        // the head behind the eye, so it sits on something
        ctx.save();
        ctx.globalAlpha = 0.9 * clamp(local / 0.6);
        ctx.fillStyle = 'rgba(22,68,60,0.95)';
        ctx.beginPath();
        ctx.ellipse(cx + 40, cy + 26, r * 1.5, r * 1.28, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        compoundEye(ctx, cx, cy, r, t, {
          alpha: clamp(local / 0.7), rise: clamp((local - 0.3) / 1.6),
        });
        // the animal is named under it, once
        const cap = clamp((local - 1.8) / 0.8);
        if (cap > 0) {
          ctx.globalAlpha = cap;
          text(ctx, 'Meganeura monyi', w * 0.5, h * 0.815, {
            size: 46, font: 'NunitoHeavy', color: S.moon, glow: 20,
            glowColor: 'rgba(79,214,189,0.35)',
          });
          text(ctx, '70 cm across', w * 0.5, h * 0.875, {
            size: 32, font: 'NunitoSemi', color: 'rgba(169,216,198,0.85)',
          });
          ctx.globalAlpha = 1;
        }
      });
    },
  };

  // 3. BREATH — insects breathe through tubes. This is the fact the old answer leaned on.
  scenes.breath = {
    draw(ctx, { t, cam, local, W, H }) {
      moon(ctx, t, W, H, 0.35, cam);
      treeWall(ctx, t, 0.22, 27, 12);
      canopyHaze(ctx, t, cam, W, H, 0.32);
      water(ctx, t, cam, W, H);
      screen(ctx, cam, W, H, (w, h) => {
        const k = clamp(local / 0.8);
        const segY = h * 0.60;
        const segH = 215;
        const segX = lerp(-w * 0.4, w * 0.1, easeOutQuint(k));
        ctx.save();
        ctx.globalAlpha = clamp(k * 1.4);
        limbSegment(ctx, segX, segY, w * 0.8, segH, t, {
          alpha: 1, treeK: clamp((local - 0.6) / 1.2),
        });
        ctx.restore();
        // what the air is doing, written where it happens
        const inK = clamp((local - 1.0) / 0.8);
        if (inK > 0) {
          ctx.globalAlpha = inK;
          text(ctx, 'air in here', w * 0.24, segY - 34, {
            size: 34, font: 'NunitoSemi', color: S.teal, align: 'left',
          });
          text(ctx, 'no lungs', w * 0.76, segY + segH + 56, {
            size: 34, font: 'NunitoSemi', color: 'rgba(169,216,198,0.9)', align: 'right',
          });
          ctx.globalAlpha = 1;
        }
        // the old answer, written plainly, above the animal
        const claim = clamp((local - 1.9) / 0.9);
        if (claim > 0) {
          claimColumn(ctx, w * 0.5 - 400, h * 0.20, 800, {
            head: 'the old answer', body: 'more oxygen = bigger', tone: 'old', alpha: claim,
            drop: (1 - easeOutCubic(claim)) * 34,
          });
        }
        bank(ctx, t, W, H, 0.8, 17);
      });
    },
  };

  // 4. EVIDENCE — 1,320 micrographs: the tubes never grew. The old answer breaks.
  scenes.refute = {
    draw(ctx, { t, cam, local, W, H }) {
      moon(ctx, t, W, H, 0.28, cam);
      treeWall(ctx, t, 0.16, 39, 10);
      water(ctx, t, cam, W, H);
      screen(ctx, cam, W, H, (w, h) => {
        // a sheet of micrograph tiles, resolving into one measurement
        // a wall of evidence, not a thumbnail: bigger tiles with their own plate and a
        // bright micrograph squiggle, so the sheet reads at a glance instead of shimmering
        const cols = 10;
        const rows = 5;
        const cell = Math.min(w * 0.082, h * 0.115);
        const gx = w * 0.5 - (cols * cell) / 2;
        const gy = h * 0.52 - (rows * cell) / 2;
        // when one slice is chosen the sheet steps back, like a focus pull
        const pull = 1 - 0.72 * clamp((local - 0.45) / 0.55);
        const MW = Math.min(760, w * 0.5);
        const MH = MW * 0.62;
        const MX = w * 0.5 - MW / 2;
        const MY = h * 0.50 - MH / 2;
        const zoomK = clamp((local - 0.45) / 0.55);
        ctx.save();
        for (let i = 0; i < cols; i += 1) {
          for (let j = 0; j < rows; j += 1) {
            const k = clamp((local - (i * 0.5 + j * 0.7) * 0.045) / 0.45);
            if (k <= 0) continue;

            const rnd = mulberry32(i * 97 + j * 31);
            const x0 = gx + i * cell + 3;
            const y0 = gy + j * cell + 3;
            const cw = cell - 6;
            const chh = cell - 6;
            ctx.globalAlpha = 0.9 * k * pull;
            ctx.fillStyle = 'rgba(9,42,40,0.85)';
            rr(ctx, x0, y0, cw, chh, 9);
            ctx.fill();
            ctx.strokeStyle = `rgba(120,236,208,${0.5 * k * pull})`;
            ctx.lineWidth = 2;
            rr(ctx, x0, y0, cw, chh, 9);
            ctx.stroke();
            // the micrograph inside: a cell wall and a couple of stained fibres
            ctx.strokeStyle = `rgba(214,252,240,${0.55 * k * pull})`;
            ctx.lineWidth = 1.8;
            for (let f = 0; f < 3; f += 1) {
              const fy = y0 + chh * (0.28 + f * 0.22);
              ctx.beginPath();
              ctx.moveTo(x0 + cw * 0.12, fy);
              ctx.bezierCurveTo(
                x0 + cw * (0.32 + rnd() * 0.1), fy - chh * 0.16,
                x0 + cw * (0.58 + rnd() * 0.1), fy + chh * 0.16,
                x0 + cw * 0.88, fy - chh * 0.02,
              );
              ctx.stroke();
            }
            // a third of the slices happen to show a tube: the sample is not a story
            if ((i * 7 + j * 13) % 3 === 0) {
              ctx.fillStyle = `rgba(255,214,120,${0.75 * k * pull})`;
              dot(ctx, x0 + cw * (0.2 + (rnd() * 0.6)), y0 + chh * (0.25 + rnd() * 0.5), cw * 0.055);
            }
          }
        }
        ctx.restore();
        // a single micrograph, blown up: the muscle tissue and the few tubes in it
        const mgK = clamp((local - 0.45) / 0.55);
        if (mgK > 0) {
          const mw = MW;
          const mh = MH;
          const mx = MX;
          const my = MY;
          ctx.save();
          ctx.globalAlpha = clamp(mgK * 1.2);
          // lifted: a soft drop shadow, then an opaque plate, so the sheet behind disappears
          ctx.shadowColor = 'rgba(0,0,0,0.65)';
          ctx.shadowBlur = 46;
          ctx.shadowOffsetY = 18;
          ctx.fillStyle = '#08201e';
          rr(ctx, mx, my, mw, mh, 16);
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          ctx.strokeStyle = 'rgba(120,236,208,0.55)';
          ctx.lineWidth = 2.5;
          rr(ctx, mx, my, mw, mh, 16);
          ctx.stroke();
          ctx.save();
          rr(ctx, mx, my, mw, mh, 16);
          ctx.clip();
          // a stained section, not a keyboard: fibres run the long way in bundles, and the
          // tracheal tubes are the only bright thing on the plate
          for (let b = 0; b < 5; b += 1) {
            const by = my + 14 + b * ((mh - 28) / 5);
            const bh = (mh - 28) / 5 - 8;
            ctx.globalAlpha = mgK * (0.55 + 0.18 * (b % 2));
            ctx.fillStyle = b % 2 ? 'rgba(66,140,122,0.55)' : 'rgba(44,104,92,0.55)';
            rr(ctx, mx + 10, by, mw - 20, bh, 10);
            ctx.fill();
            ctx.strokeStyle = `rgba(150,232,210,${0.18 * mgK})`;
            ctx.lineWidth = 1.4;
            for (let f = 1; f < 5; f += 1) {
              const fy = by + (bh * f) / 5;
              ctx.beginPath();
              ctx.moveTo(mx + 12, fy);
              ctx.lineTo(mx + mw - 12, fy + Math.sin(f * 1.7 + b) * 3);
              ctx.stroke();
            }
          }
          // the tubes: thin bright filaments, sparse, each with a soft bloom
          ctx.globalAlpha = mgK;
          ctx.lineCap = 'round';
          const pts = [[0.14, 0.24], [0.33, 0.62], [0.52, 0.34], [0.71, 0.70], [0.87, 0.42]];
          for (const [px, py] of pts) {
            const tx = mx + px * mw;
            const ty = my + py * mh;
            ctx.strokeStyle = 'rgba(190,255,238,0.16)';
            ctx.lineWidth = 13;
            for (const w2 of [13, 6, 3]) {
              ctx.lineWidth = w2;
              ctx.globalAlpha = mgK * (w2 === 3 ? 0.95 : 0.18);
              ctx.beginPath();
              ctx.moveTo(tx - 58, ty + Math.sin(px * 9) * 6);
              ctx.bezierCurveTo(tx - 20, ty - 26, tx + 18, ty + 22, tx + 58, ty - 4);
              ctx.stroke();
            }
          }
          ctx.restore();
          ctx.strokeStyle = 'rgba(79,214,189,0.4)';
          ctx.lineWidth = 2;
          rr(ctx, mx, my, mw, mh, 16);
          ctx.stroke();
          text(ctx, 'flight muscle, one slice', mx + mw / 2, my + mh + 34, {
            size: 26, font: 'NunitoSemi', color: 'rgba(169,216,198,0.8)',
          });
          ctx.restore();
        }
        // the measurement
        const big = clamp((local - 2.1) / 0.8);
        if (big > 0) {
          const pop = easeOutBack(big, 1.4);
          ctx.save();
          ctx.globalAlpha = clamp(big * 1.3);
          ctx.translate(w * 0.5, h * 0.60);
          ctx.scale(pop, pop);
          text(ctx, '≈1%', 0, 0, {
            size: 150, font: 'NunitoBlack', color: S.moon, glow: 32,
            glowColor: 'rgba(79,214,189,0.5)',
          });
          text(ctx, 'of flight muscle is breathing tube', 0, 100, {
            size: 38, font: 'NunitoSemi', color: S.pale,
          });
          ctx.restore();
        }
        // and it stayed flat as bodies grew: the line that ends the argument
        const lineK = clamp((local - 4.2) / 1.1);
        if (lineK > 0) {
          const x0 = w * 0.20;
          const x1 = w * 0.80;
          const y0 = h * 0.90;
          ctx.save();
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = 'rgba(223,243,232,0.28)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x0, y0 - 70);
          ctx.lineTo(x0, y0);
          ctx.lineTo(x1, y0);
          ctx.stroke();
          ctx.strokeStyle = S.teal;
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x0, y0 - 30);
          ctx.lineTo(lerp(x0, x1, easeOutCubic(lineK)), y0 - 33);
          ctx.stroke();
          ctx.restore();
          bank(ctx, t, W, H, 0.8, 17);
          text(ctx, 'body size  →', x1, y0 + 32, {
            size: 26, font: 'NunitoSemi', color: 'rgba(169,216,198,0.8)', align: 'right',
          });
          const axK = clamp((local - 4.7) / 0.7);
          if (axK > 0) {
            ctx.globalAlpha = axK;
            text(ctx, 'never rises', x0 + 12, y0 - 52, {
              size: 28, font: 'NunitoSemi', color: 'rgba(169,216,198,0.85)', align: 'left',
            });
            ctx.globalAlpha = 1;
          }
        }
      });
    },
  };

  // 5. REWRITE — the old answer crossed out, the new one written under it.
  scenes.rewrite = {
    draw(ctx, { t, cam, local, W, H }) {
      moon(ctx, t, W, H, 0.6, cam);
      treeWall(ctx, t, 0.28, 61, 12);
      canopyHaze(ctx, t, cam, W, H, 0.34);
      water(ctx, t, cam, W, H);
      stems(ctx, t);
      // the animal the sentence is about, in the air above the argument
      fly(ctx, t, {
        x: -1.85 + Math.sin(t * 0.5) * 0.14,
        y: 2.15 + Math.sin(t * 0.9) * 0.05,
        alpha: clamp(local / 0.7),
        tilt: -0.05 + Math.sin(t * 0.5) * 0.05,
        span: WORLD.fly.wingspan * 0.95,
      });
      screen(ctx, cam, W, H, (w, h) => {
        const outK = clamp(local / 0.5);
        const strik = easeOutCubic(clamp((local - 0.4) / 0.55));
        const cw = 470;
        const gap = 44;
        const left = w * 0.5 - (cw * 2 + gap) / 2;
        const top = h * 0.30;
        // the old answer, crossed out, dimmed but still on the table
        claimColumn(ctx, left, top, cw, {
          head: 'the old answer', body: '35% oxygen', tone: 'old',
          alpha: outK * (1 - 0.3 * clamp((local - 1.6) / 1.2)),
          struck: strik, drop: (1 - outK) * 26,
        });
        // the new answer, arriving with its own weight
        const newK = clamp((local - 0.85) / 0.7);
        if (newK > 0) {
          const pop = easeOutBack(newK, 1.25);
          ctx.save();
          ctx.translate(left + cw + gap + cw / 2, top + 125);
          ctx.scale(lerp(0.94, 1, pop), lerp(0.94, 1, pop));
          ctx.translate(-(left + cw + gap + cw / 2), -(top + 125));
          claimColumn(ctx, left + cw + gap, top, cw, {
            head: 'the new answer', body: 'no hunters', tone: 'new',
            alpha: clamp(newK * 1.4), drop: (1 - pop) * 26, glowK: clamp(newK * 1.2),
          });
          // an equals-sign worth of arrow between them: the swap
          ctx.restore();
        }
        // the two things that were not there yet. Drawn as real silhouettes: a bird from
        // below with swept wings, a bat with a scalloped membrane and ears — read in a
        // glance, gone in four seconds.
        const ghostK = clamp((local - 1.5) / 0.7);
        if (ghostK > 0) {
          const items = [
            { x: w * 0.19, y: h * 0.735, label: 'birds: not yet', bird: true },
            { x: w * 0.81, y: h * 0.735, label: 'bats: not yet', bird: false },
          ];
          for (const [n, it] of items.entries()) {
            const kk = clamp((local - 1.5 - n * 0.22) / 0.55);
            if (kk <= 0) continue;
            const flapping = Math.sin(t * 2.2 + n * 1.7) * 0.14;
            const S2 = 1.0;
            ctx.save();
            ctx.globalAlpha = kk * 0.95;
            ctx.translate(it.x, it.y);
            ctx.rotate(Math.sin(t * 0.5 + n) * 0.04);
            ctx.scale(S2, S2);
            ctx.save();
            ctx.globalAlpha = kk * 0.45;
            glow(ctx, 0, 0, 190, 'rgba(79,214,189,0.12)');
            ctx.restore();
            // a ghost, not a bird in a box: on a dark sky a dark silhouette is invisible, so
            // these are lit from the front — pale fill, bright edge, faint halo
            const ink = 'rgba(150,232,212,0.30)';
            const line = 'rgba(214,252,240,0.92)';
            ctx.fillStyle = ink;
            ctx.strokeStyle = line;
            ctx.lineWidth = 2.6;
            ctx.lineJoin = 'round';
            for (const side of [-1, 1]) {
              ctx.save();
              ctx.scale(side, 1);
              ctx.rotate(flapping * (it.bird ? 1 : 0.6));
              ctx.beginPath();
              if (it.bird) {
                // one wing: a broad root, a swept leading edge, a pointed tip, a short trail
                ctx.moveTo(3, -3);
                ctx.quadraticCurveTo(52, -20, 104, -20);
                ctx.quadraticCurveTo(140, -20, 166, -13);
                // trailing edge pulled in toward the body: a swept, tapered wing, not a petal
                ctx.quadraticCurveTo(132, -2, 96, 2);
                ctx.quadraticCurveTo(52, 8, 16, 9);
                ctx.quadraticCurveTo(4, 6, 3, -3);
              } else {
                // a membrane: leading edge, then three finger points along the trailing edge
                ctx.moveTo(3, -3);
                ctx.quadraticCurveTo(50, -16, 104, -14);
                ctx.quadraticCurveTo(140, -13, 160, -6);
                // the membrane's trailing edge: three points, the fingers of a bat's wing
                ctx.quadraticCurveTo(140, 0, 128, -2);
                ctx.quadraticCurveTo(124, 8, 112, 8);
                ctx.quadraticCurveTo(104, 0, 92, 2);
                ctx.quadraticCurveTo(84, 12, 70, 11);
                ctx.quadraticCurveTo(58, 3, 44, 6);
                ctx.quadraticCurveTo(20, 7, 3, -3);
              }
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
            // body and head, small: the wings carry the read
            ctx.beginPath();
            ctx.ellipse(0, 2, 20, 8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(it.bird ? 19 : 16, it.bird ? -2 : -1, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            if (it.bird) {
              // a forked tail, the one detail that says "swallow" instead of "blob"
              ctx.beginPath();
              ctx.moveTo(-17, 1);
              ctx.lineTo(-44, -7);
              ctx.lineTo(-31, 3);
              ctx.lineTo(-44, 12);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } else {
              for (const side of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(15 + side * 2, -6);
                ctx.lineTo(17 + side * 7, -19);
                ctx.lineTo(22 + side * 2, -7);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
              }
            }
            ctx.restore();
            text(ctx, it.label, it.x, it.y + 66, {
              size: 28, font: 'NunitoSemi', color: 'rgba(196,240,226,0.86)',
            });
            // the strike goes through the label, not the animal: the drawing stays readable
            // and the sentence is the thing being cancelled
            const cx = easeOutCubic(clamp((local - 2.85 - n * 0.3) / 0.45));
            if (cx > 0) {
              const halfW = 92 * cx;
              ctx.save();
              ctx.globalAlpha = 0.95;
              ctx.strokeStyle = S.amber;
              ctx.lineWidth = 6;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(it.x - halfW, it.y + 58);
              ctx.lineTo(it.x + halfW, it.y + 58);
              ctx.stroke();
              // a small tick at each end, so the line reads as deliberate, not as a smear
              ctx.lineWidth = 4;
              for (const d of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(it.x + d * halfW, it.y + 58);
                ctx.lineTo(it.x + d * (halfW - 9), it.y + 48);
                ctx.stroke();
              }
              ctx.restore();
            }
          }
        }
        bank(ctx, t, W, H, 0.85, 31);
        fronds(ctx, t, W, H, 0.75, 29);

      });
    },
  };

  // 6. HOLD — the fly, still flying, and the line that lands it.
  scenes.hold = {
    draw(ctx, { t, cam, local, W, H }) {
      moon(ctx, t, W, H, 0.9, cam);
      // the closing shot is composed in planes: far trunks behind a haze, the animal on the
      // moon's side of it, near stems in front, ferns in the very front. That stack is what
      // makes a flat frame read as a place.
      layer(ctx, cam, W, H, 0.55, () => treeWall(ctx, t, 0.26, 61, 13));
      canopyHaze(ctx, t, cam, W, H, 0.62);
      bigTrees(ctx, t);
      // the last four seconds are not a still: a second animal arrives from the far treeline
      // while the first holds its hover, so the closing beat keeps moving under the line
      if (t > 35.6) {
        const inb = clamp((t - 35.6) / 2.6);
        fly(ctx, t + 1.9, {
          x: lerp(9.6, 3.2, easeOutCubic(inb)),
          y: lerp(7.2, 5.3, easeOutCubic(inb)),
          alpha: 0.5 * clamp(inb * 2.2),
          tilt: -0.1 + Math.sin(t * 0.7) * 0.04,
          span: WORLD.fly.wingspan * 0.85,
          flip: true,
          wingAlpha: 0.8,
        });
      }
      water(ctx, t, cam, W, H);
      stems(ctx, t);
      mist(ctx, t, W, H, 0.8);
      const drift = easeOutCubic(clamp((t - 34.5) / 5.5));
      fly(ctx, t, {
        x: lerp(-0.75, 0.45, drift) + Math.sin(t * 0.4) * 0.07,
        y: 2.05 + Math.sin(t * 0.8) * 0.04,
        alpha: 1,
        tilt: -0.05 + Math.sin(t * 0.55) * 0.05,
        shadow: 0.35,
        span: WORLD.fly.wingspan * 1.15,
        wingAlpha: 1,
      });
      screen(ctx, cam, W, H, (w, h) => {
        const k = clamp(local / 0.8);
        const pop = easeOutBack(k, 1.4);
        ctx.save();
        ctx.globalAlpha = clamp(k * 1.3);
        ctx.translate(w * 0.5, h * 0.855);
        // the title comes forward: it starts a touch small and blurred in size, and settles
        const push = 0.94 + 0.06 * easeOutCubic(k);
        ctx.scale(pop * push, pop * push);
        ctx.filter = `blur(${(1 - easeOutCubic(k)) * 6}px)`;
        const a = 'No predators.';
        const b = 'No ceiling.';
        ctx.font = '76px NunitoBlack';
        const wa = ctx.measureText(a).width;
        ctx.font = '76px NunitoSemi';
        const wb = ctx.measureText(b).width;
        const total = wa + 38 + wb;
        // a soft plate: the closing line lands over forest, so it needs its own air
        const plate = ctx.createLinearGradient(0, h * 0.74, 0, h);
        plate.addColorStop(0, 'rgba(2,10,14,0)');
        plate.addColorStop(1, 'rgba(2,10,14,0.72)');
        ctx.fillStyle = plate;
        ctx.fillRect(0, h * 0.74, w, h * 0.26);
        ctx.save();
        ctx.globalAlpha = clamp(k * 1.3) * 0.55;
        ctx.fillStyle = 'rgba(3,13,20,0.55)';
        rr(ctx, w * 0.5 - total / 2 - 46, h * 0.86 - 74, total + 92, 120, 60);
        ctx.fill();
        ctx.restore();
        text(ctx, a, -total / 2, 0, {
          size: 76, font: 'NunitoBlack', color: S.moon, align: 'left', glow: 14,
          glowColor: 'rgba(79,214,189,0.4)',
        });
        text(ctx, b, -total / 2 + wa + 38, 0, {
          size: 76, font: 'NunitoSemi', color: S.teal, align: 'left',
        });
        ctx.filter = 'none';
        ctx.restore();
        bank(ctx, t, W, H, 0.95, 43);

      });
    },
  };

  return scenes;
}
