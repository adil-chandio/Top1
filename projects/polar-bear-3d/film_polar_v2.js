// MONARCH CAM - POLAR BEAR v2 - FIRST 20S LOOK TEST (VO-LOCKED!)
// HUD v2 RULES (user fix-queue): SMALL captions, cinematic grade, ZERO glitches.
// Beats follow the sped VO (atempo 1.3): vo1 0.3-4.15 / vo2 4.35-8.54 / vo3 8.85-15.21 / vo4 15.4-19.97

export const FPS24 = 24;
export const TOTAL20 = 480; // 20.0s at 24fps design

export const SHOTS20 = [
  { id: 'S01', f0: 0,   f1: 206, label: 'HOOK_BLIZZARD_FACE' },
  { id: 'S02', f0: 206, f1: 480, label: 'HERO_REVEAL_STATS' },
];

export const CAPTIONS20 = [
  { t0: 0.30,  t1: 4.15, l1: '30,000 YEARS AGO',        l2: 'THE ICE AGE HAS A CHAMPION', hi: '', accent: '#7FE7FF' },
  { t0: 4.35,  t1: 8.54, l1: '13 PREDATORS - 1 CHAMPION', l2: 'COULD HE BEAT THEM ALL?',    hi: '', accent: '#FFD400' },
  { t0: 8.85,  t1: 15.21, l1: 'MEET THE HEAVYWEIGHT',    l2: 'KING OF THE ARCTIC',         hi: '700 KG OF MUSCLE, FAT AND FUR', accent: '#FFD400' },
  { t0: 15.40, t1: 19.97, l1: 'THE ULTIMATE ICE BREAKER', l2: 'BUILT FOR ONE THING: WINNING', hi: 'BITE FORCE MEASURED IN BONES', accent: '#FFD400' },
];

export const STATS20 = {
  t0: 8.85, t1: 20.0,
  rows: [
    { k: 'MASS',  v: '700 KG',   bar: 1.00 },
    { k: 'BITE',  v: '1,200 PSI', bar: 0.82 },
    { k: 'SPEED', v: '42 KM/H',  bar: 0.66 },
    { k: 'CLAWS', v: '10 CM',    bar: 0.55 },
  ],
};

// camera table (same locked cinematic moves as pilot S01/S02)
const CAM_TABLE = {
  S01: { from: { pos: [3.35, 2.55, 2.45], look: [0.90, 1.95, 0.10], fov: 38 }, to: { pos: [2.85, 2.42, 1.85], look: [0.95, 2.02, 0.08], fov: 33 } },
  S02: { from: { pos: [6.8, 1.62, 6.2], look: [0.2, 1.9, 0.4], fov: 52 }, to: { pos: [4.7, 1.98, 7.5], look: [0.2, 1.85, 0.4], fov: 46 } },
};

function lerpV(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
function clamp01(x) { return Math.min(1, Math.max(0, x)); }

export function createPolarBearDirector20(world, camera) {
  function evaluateFrame(frame) {
    const t = frame / FPS24;
    world.update(t);
    const shot = SHOTS20.find((s) => frame >= s.f0 && frame < s.f1) || SHOTS20[SHOTS20.length - 1];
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

function fadeWindow(t, t0, t1, fade = 0.28) {
  const a = clamp01((t - t0) / fade);
  const b = clamp01((t1 - t) / fade);
  return Math.min(a, b);
}

// HUD v2 - SMALL elegant captions + compact cards + tiny bug + progress hairline.
export function drawPolarHUD20(ctx, state, opts = {}) {
  const { t } = state;
  const W = 1920, H = 1080;
  ctx.textBaseline = 'alphabetic';

  // ---- caption block (SMALL: main 36px = 3.3% of height) ----
  if (opts.showCaptions !== false) {
    const cap = CAPTIONS20.find((c) => t >= c.t0 && t < c.t1);
    if (cap) {
      const a = fadeWindow(t, cap.t0, cap.t1);
      ctx.save();
      ctx.globalAlpha = a;
      const yBase = 916;
      // subtle gradient plate
      const plateW = 1160, plateX = (W - plateW) / 2;
      const g = ctx.createLinearGradient(plateX, yBase - 128, plateX, yBase + 46);
      g.addColorStop(0, 'rgba(8,12,20,0)');
      g.addColorStop(0.35, 'rgba(8,12,20,0.55)');
      g.addColorStop(1, 'rgba(8,12,20,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(plateX, yBase - 128, plateW, 174);
      // overline
      ctx.textAlign = 'center';
      ctx.font = '600 21px Montserrat, sans-serif';
      try { ctx.letterSpacing = '5px'; } catch (e) {}
      ctx.fillStyle = cap.accent;
      ctx.fillText(cap.l1, W / 2, yBase - 44);
      try { ctx.letterSpacing = '0px'; } catch (e) {}
      // main line (small!)
      ctx.font = '700 36px Montserrat, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 14;
      ctx.fillText(cap.l2, W / 2, yBase + 2);
      ctx.shadowBlur = 0;
      // thin accent underline
      const uw = 110;
      ctx.fillStyle = cap.accent;
      ctx.fillRect(W / 2 - uw / 2, yBase + 16, uw, 3);
      // hi tag (tiny)
      if (cap.hi) {
        ctx.font = '500 17px Montserrat, sans-serif';
        try { ctx.letterSpacing = '3px'; } catch (e) {}
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.fillText(cap.hi, W / 2, yBase + 48);
        try { ctx.letterSpacing = '0px'; } catch (e) {}
      }
      ctx.restore();
    }
  }

  // ---- stat cards (compact, left) ----
  if (t >= STATS20.t0 && t < STATS20.t1) {
    const a = fadeWindow(t, STATS20.t0, STATS20.t1, 0.45);
    ctx.save();
    ctx.globalAlpha = a;
    const x = 118, y0 = 372, cw = 322, rh = 62;
    // panel
    roundRect(ctx, x - 22, y0 - 52, cw + 44, rh * STATS20.rows.length + 78, 14);
    ctx.fillStyle = 'rgba(8,12,20,0.52)';
    ctx.fill();
    ctx.fillStyle = '#FFD400';
    ctx.fillRect(x - 22, y0 - 52, 4, rh * STATS20.rows.length + 78);
    // header
    ctx.textAlign = 'left';
    ctx.font = '600 16px Montserrat, sans-serif';
    try { ctx.letterSpacing = '4px'; } catch (e) {}
    ctx.fillStyle = '#FFD400';
    ctx.fillText('APEX SPEC SHEET', x, y0 - 18);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
    // rows
    STATS20.rows.forEach((row, i) => {
      const y = y0 + i * rh + 8;
      const rowA = clamp01((t - STATS20.t0 - i * 0.32) / 0.35);
      ctx.globalAlpha = a * rowA;
      ctx.font = '500 15px Montserrat, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.fillText(row.k, x, y + 4);
      ctx.textAlign = 'right';
      ctx.font = '700 22px Montserrat, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(row.v, x + cw - 12, y + 6);
      ctx.textAlign = 'left';
      // thin bar
      const bw = cw - 12;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x, y + 18, bw, 5);
      const anim = clamp01((t - STATS20.t0 - i * 0.32) / 0.6);
      ctx.fillStyle = '#FFD400';
      ctx.fillRect(x, y + 18, bw * row.bar * anim, 5);
    });
    ctx.restore();
  }

  // ---- corner bug (tiny) ----
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFD400';
  ctx.fillRect(W - 268, 100, 12, 12);
  ctx.font = '600 15px Montserrat, sans-serif';
  try { ctx.letterSpacing = '3px'; } catch (e) {}
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText('MONARCH CAM', W - 88, 111);
  try { ctx.letterSpacing = '0px'; } catch (e) {}
  ctx.restore();

  // ---- progress hairline (bottom) ----
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(0, H - 6, W, 4);
  ctx.fillStyle = '#FFD400';
  ctx.fillRect(0, H - 6, W * clamp01(t / 20), 4);
}
