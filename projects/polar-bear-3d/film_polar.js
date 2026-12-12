import VOICE_LOCK from './voice-lock-polar-bear.json' with { type: 'json' };

// MONARCH CAM — "Could a Polar Bear Beat Every Ice Age Predator?" — 5-shot pilot director.
export const SHOTS = VOICE_LOCK.shots;
export const CAPTIONS = VOICE_LOCK.captions;
export const VL = VOICE_LOCK;

// Cinematic camera table (from -> to, eased) — bear at origin, wolf at ~(5.35,0.55,0.85)
const CAM_TABLE = {
  S01: { from: { pos: [2.55, 2.85, 1.45], look: [1.02, 2.62, 0.0], fov: 40 }, to: { pos: [2.28, 2.68, 1.12], look: [1.02, 2.60, 0.0], fov: 35 } },
  S02: { from: { pos: [6.8, 1.62, 6.2], look: [0.2, 1.9, 0.4], fov: 52 }, to: { pos: [4.7, 1.98, 7.5], look: [0.2, 1.85, 0.4], fov: 46 } },
  S03: { from: { pos: [-6.2, 3.15, 3.6], look: [-7.0, 3.5, -6.7], fov: 48 }, to: { pos: [6.2, 3.15, 3.6], look: [7.0, 3.3, -6.5], fov: 48 } },
  S04: { from: { pos: [2.65, 3.5, 10.4], look: [2.4, 1.75, 0.2], fov: 46 }, to: { pos: [2.65, 3.15, 8.7], look: [2.4, 1.7, 0.2], fov: 42 } },
  S05: { from: { pos: [2.8, 1.38, 5.0], look: [2.62, 1.55, 0.3], fov: 44 }, to: { pos: [2.58, 1.20, 3.15], look: [2.62, 1.48, 0.3], fov: 37 } },
};

function lerpV(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
export function clamp01(x) { return Math.min(1, Math.max(0, x)); }

export function createPolarBearDirector(world, camera) {
  function evaluateFrame(frame) {
    const t = frame / VOICE_LOCK.fps;
    world.update(t);
    const shot = SHOTS.find((s) => frame >= s.f0 && frame < s.f1) || SHOTS[SHOTS.length - 1];
    const cam = CAM_TABLE[shot.id];
    const k = ease(clamp01((frame - shot.f0) / Math.max(shot.f1 - shot.f0, 1)));
    const pos = lerpV(cam.from.pos, cam.to.pos, k);
    const look = lerpV(cam.from.look, cam.to.look, k);
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(look[0], look[1], look[2]);
    camera.fov = cam.from.fov + (cam.to.fov - cam.from.fov) * k;
    camera.updateProjectionMatrix();
    return { t, shot };
  }
  return { evaluateFrame };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// GOD-STYLE 2D HUD: captions + stat cards + VS card + corner bug.
export function drawPolarHUD(ctx, state, vl, opts = {}) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const t = state.t;
  ctx.clearRect(0, 0, W, H);
  const S = W / 1920;

  // ---- corner bug ----
  if (!opts.clean) {
    ctx.font = `800 ${Math.round(22 * S)}px Montserrat, sans-serif`;
    ctx.fillStyle = 'rgba(255,212,0,0.92)';
    ctx.beginPath();
    ctx.arc(52 * S, 51 * S, 9 * S, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText('MONARCH CAM', 72 * S, 58 * S);
    ctx.font = `700 ${Math.round(20 * S)}px Montserrat, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.textAlign = 'right';
    ctx.fillText(`ROUND 1 / 13  ·  PILOT 60s`, W - 46 * S, 58 * S);
    ctx.textAlign = 'left';
  }

  // ---- captions ----
  const c = vl.captions.find((cc) => t >= cc.t0 && t < cc.t1);
  if (c && opts.showCaptions !== false) {
    const fadeIn = clamp01((t - c.t0) / 0.35);
    const fadeOut = clamp01((c.t1 - t) / 0.35);
    const a = Math.min(fadeIn, fadeOut);
    const barH = 168 * S;
    const y0 = H - barH - 52 * S;
    ctx.globalAlpha = a * 0.92;
    ctx.fillStyle = 'rgba(8,12,20,0.78)';
    roundRect(ctx, W * 0.5 - 720 * S, y0, 1440 * S, barH, 18 * S);
    ctx.fill();
    ctx.fillStyle = c.accent || '#FFD400';
    roundRect(ctx, W * 0.5 - 720 * S, y0, 12 * S, barH, 6 * S);
    ctx.fill();
    ctx.globalAlpha = a;
    ctx.font = `700 ${Math.round(30 * S)}px Montserrat, sans-serif`;
    ctx.fillStyle = c.accent || '#FFD400';
    ctx.fillText(c.l1, W * 0.5 - 668 * S, y0 + 52 * S);
    ctx.font = `800 ${Math.round(62 * S)}px Montserrat, sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(c.l2, W * 0.5 - 668 * S, y0 + 122 * S);
    if (c.hi) {
      ctx.font = `600 ${Math.round(24 * S)}px Montserrat, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.textAlign = 'right';
      ctx.fillText(c.hi, W * 0.5 + 668 * S, y0 + 122 * S);
      ctx.textAlign = 'left';
    }
    ctx.globalAlpha = 1;
  }

  // ---- stat cards (right column) ----
  const sc = vl.stat_cards;
  if (t >= sc.t0 && t < sc.t1 && opts.showCaptions !== false) {
    const x = W - 560 * S;
    sc.rows.forEach((row, i) => {
      const p = clamp01((t - sc.t0 - i * 0.55) / 0.9);
      if (p <= 0) return;
      const slide = (1 - p) * 60 * S;
      const y = H * 0.20 + i * 118 * S;
      ctx.globalAlpha = p * 0.94;
      ctx.fillStyle = 'rgba(10,16,26,0.82)';
      roundRect(ctx, x + slide, y, 500 * S, 96 * S, 14 * S);
      ctx.fill();
      ctx.fillStyle = '#FFD400';
      roundRect(ctx, x + slide, y, 8 * S, 96 * S, 4 * S);
      ctx.fill();
      ctx.font = `700 ${Math.round(24 * S)}px Montserrat, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.66)';
      ctx.fillText(row.k, x + slide + 28 * S, y + 38 * S);
      ctx.font = `800 ${Math.round(36 * S)}px Montserrat, sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(row.v, x + slide + 28 * S, y + 80 * S);
      // mini bar
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + slide + 250 * S, y + 58 * S, 220 * S, 12 * S);
      ctx.fillStyle = '#FFD400';
      ctx.fillRect(x + slide + 250 * S, y + 58 * S, 220 * S * row.bar * p, 12 * S);
      ctx.globalAlpha = 1;
    });
  }

  // ---- VS card ----
  const vs = vl.vs_card;
  if (t >= vs.t0 && t < vs.t1 && opts.showCaptions !== false) {
    const p = clamp01((t - vs.t0) / 0.8);
    const pop = 1 - Math.pow(1 - p, 3);
    ctx.save();
    ctx.translate(W / 2, H * 0.42);
    ctx.scale(0.9 + pop * 0.1, 0.9 + pop * 0.1);
    ctx.globalAlpha = pop * 0.95;
    // plate
    ctx.fillStyle = 'rgba(8,12,20,0.8)';
    roundRect(ctx, -620 * S, -190 * S, 1240 * S, 380 * S, 22 * S);
    ctx.fill();
    // names
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.round(64 * S)}px Montserrat, sans-serif`;
    ctx.fillStyle = vs.left.accent;
    ctx.fillText(vs.left.name, -300 * S, -118 * S);
    ctx.fillStyle = vs.right.accent;
    ctx.fillText(vs.right.name, 300 * S, -118 * S);
    // VS diamond
    ctx.fillStyle = '#FFD400';
    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-44 * S, -158 * S, 88 * S, 88 * S);
    ctx.restore();
    ctx.font = `800 ${Math.round(40 * S)}px Montserrat, sans-serif`;
    ctx.fillStyle = '#0B0E16';
    ctx.fillText('VS', 0, -102 * S);
    // comparison bars
    vs.left.rows.forEach((row, i) => {
      const rp = clamp01((t - vs.t0 - 0.5 - i * 0.28) / 0.7);
      const y = -48 * S + i * 56 * S;
      const [label, lv] = row;
      const rv = vs.right.rows[i][1];
      // left bar grows right-to-left
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(-560 * S, y, 480 * S, 22 * S);
      ctx.fillStyle = vs.left.accent;
      ctx.fillRect(-560 * S + 480 * S * (1 - lv * rp), y, 480 * S * lv * rp, 22 * S);
      // right bar grows left-to-right
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(80 * S, y, 480 * S, 22 * S);
      ctx.fillStyle = vs.right.accent;
      ctx.fillRect(80 * S, y, 480 * S * rv * rp, 22 * S);
      // label
      ctx.font = `700 ${Math.round(21 * S)}px Montserrat, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillText(label, 0, y + 18 * S);
    });
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  // ---- final CTA punch ----
  if (t >= 53 && opts.showCaptions !== false) {
    const p = clamp01((t - 53) / 0.6);
    ctx.globalAlpha = p * 0.9;
    ctx.font = `800 ${Math.round(34 * S)}px Montserrat, sans-serif`;
    ctx.fillStyle = '#FFD400';
    ctx.textAlign = 'center';
    ctx.fillText('WATCH THE FULL BATTLE', W / 2, H * 0.24);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
}
