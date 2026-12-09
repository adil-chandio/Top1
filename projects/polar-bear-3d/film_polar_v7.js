// MONARCH CAM - POLAR BEAR v3 - BENCHMARK PASS (8 shots in 20s, kinetic captions, VFX, deep grade)
// VO-locked: vo1 0.3-4.15 / vo2 4.35-8.54 / vo3 8.85-15.21 / vo4 15.4-19.97

export const FPS24 = 24;
export const TOTAL20 = 480;

export const SHOTS8 = [
  { id: 'S1', f0: 0,   f1: 52,  label: 'WIDE_APPROACH' },
  { id: 'S2', f0: 52,  f1: 101, label: 'FACE_CLOSE' },
  { id: 'S3', f0: 101, f1: 150, label: 'LOW_ANGLE_HERO' },
  { id: 'S4', f0: 150, f1: 206, label: 'GAUNTLET_TEASE' },
  { id: 'S5', f0: 206, f1: 269, label: 'HERO_STATS' },
  { id: 'S6', f0: 269, f1: 326, label: 'SHOULDER_ORBIT' },
  { id: 'S7', f0: 326, f1: 389, label: 'WOLF_TEASE' },
  { id: 'S8', f0: 389, f1: 480, label: 'TITLE_PUNCH' },
];
export const CUT_T = SHOTS8.slice(1).map((s) => s.f0 / FPS24); // 7 cut moments

export const CAPTIONS8 = [
  { t0: 0.30,  t1: 4.15,  l1: '30,000 YEARS AGO',         l2: 'THE ICE AGE HAS A CHAMPION',   hi: '', accent: '#7FE7FF' },
  { t0: 4.35,  t1: 8.54,  l1: '13 PREDATORS - 1 CHAMPION', l2: 'COULD HE BEAT THEM ALL?',      hi: '', accent: '#FFD400' },
  { t0: 8.85,  t1: 15.21, l1: 'MEET THE HEAVYWEIGHT',     l2: 'KING OF THE ARCTIC',           hi: '700 KG OF MUSCLE, FAT AND FUR', accent: '#FFD400' },
  { t0: 15.40, t1: 19.97, l1: 'THE ULTIMATE ICE BREAKER', l2: 'BUILT FOR ONE THING: WINNING', hi: 'BITE FORCE MEASURED IN BONES', accent: '#FFD400' },
];

export const STATS8 = {
  t0: 8.85, t1: 20.0,
  rows: [
    { k: 'MASS',  v: '700 KG',    bar: 1.00 },
    { k: 'BITE',  v: '1,200 PSI', bar: 0.82 },
    { k: 'SPEED', v: '42 KM/H',   bar: 0.66 },
    { k: 'CLAWS', v: '10 CM',     bar: 0.55 },
  ],
};

const CAM8 = {
  S1: { from: { pos: [7.4, 1.42, 6.1], look: [0.55, 1.60, 0.2], fov: 46 }, to: { pos: [5.7, 1.62, 4.6], look: [0.65, 1.70, 0.15], fov: 41 } },
  S2: { from: { pos: [4.55, 2.28, 3.35], look: [1.16, 1.56, 0.05], fov: 33 }, to: { pos: [3.85, 2.05, 2.70], look: [1.16, 1.58, 0.05], fov: 29 } },
  S3: { from: { pos: [2.95, 0.68, 3.35], look: [0.80, 1.42, 0.10], fov: 48 }, to: { pos: [2.35, 1.05, 2.75], look: [0.92, 1.50, 0.08], fov: 41 } },
  S4: { from: { pos: [-2.6, 1.75, 5.6], look: [-1.6, 1.15, -3.6], fov: 51 }, to: { pos: [-1.1, 1.95, 5.9], look: [1.9, 1.25, -3.0], fov: 47 } },
  S5: { from: { pos: [6.1, 1.95, 5.9], look: [0.4, 1.75, 0.2], fov: 48 }, to: { pos: [4.8, 2.10, 5.0], look: [0.5, 1.80, 0.15], fov: 43 } },
  S6: { from: { pos: [3.30, 1.95, 3.70], look: [1.10, 1.54, 0.02], fov: 35 }, to: { pos: [3.95, 1.78, 2.95], look: [1.16, 1.56, 0.02], fov: 32 } },
  S7: { from: { pos: [8.6, 1.78, 5.2], look: [7.15, 1.52, 2.55], fov: 41 }, to: { pos: [7.9, 1.55, 4.2], look: [7.15, 1.50, 2.55], fov: 36 } },
  S8: { from: { pos: [5.35, 1.30, 5.15], look: [1.00, 1.60, 0.10], fov: 44 }, to: { pos: [4.05, 1.58, 3.95], look: [1.10, 1.62, 0.08], fov: 34 } },
};

function lerpV(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
function clamp01(x) { return Math.min(1, Math.max(0, x)); }
export { clamp01 };

export function createDirector8(world, camera) {
  function evaluateFrame(frame) {
    const t = frame / FPS24;
    world.update(t);
    const shot = SHOTS8.find((s) => frame >= s.f0 && frame < s.f1) || SHOTS8[SHOTS8.length - 1];
    const cam = CAM8[shot.id];
    const k = ease(clamp01((frame - shot.f0) / Math.max(shot.f1 - shot.f0, 1)));
    const pos = lerpV(cam.from.pos, cam.to.pos, k);
    const look = lerpV(cam.from.look, cam.to.look, k);
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(look[0], look[1], look[2]);
    let fov = cam.from.fov + (cam.to.fov - cam.from.fov) * k;
    // impact punch on title shot
    if (shot.id === 'S8') {
      const pk = clamp01((t - 16.21) / 0.30);
      fov += 4.5 * (1 - pk) * Math.exp(-3.2 * Math.max(0, t - 16.21));
    }
    camera.fov = fov;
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

function fadeWindow(t, t0, t1, fade = 0.26) {
  return Math.min(clamp01((t - t0) / fade), clamp01((t1 - t) / fade));
}

// spring-ish entrance: k>1 overshoot then settle (over 0.5s)
function springK(t, t0) {
  const x = clamp01((t - t0) / 0.5);
  return 1 - Math.pow(1 - x, 3) * Math.cos(x * 4.2) * (1 - x);
}

// ================= HUD v3: kinetic captions + compact cards + bug =================
export function drawHUD8(ctx, state, opts = {}) {
  const { t } = state;
  const W = 1920, H = 1080;
  ctx.textBaseline = 'alphabetic';

  if (opts.showCaptions !== false) {
    const cap = CAPTIONS8.find((c) => t >= c.t0 && t < c.t1);
    if (cap) {
      const a = fadeWindow(t, cap.t0, cap.t1);
      const sp = springK(t, cap.t0);
      const slide = (1 - sp) * 22;
      const sc = 0.965 + 0.035 * sp;
      ctx.save();
      ctx.globalAlpha = a;
      const yBase = 916;
      const plateW = 1160, plateX = (W - plateW) / 2;
      const g = ctx.createLinearGradient(plateX, yBase - 128, plateX, yBase + 46);
      g.addColorStop(0, 'rgba(8,12,20,0)');
      g.addColorStop(0.35, 'rgba(8,12,20,0.55)');
      g.addColorStop(1, 'rgba(8,12,20,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(plateX, yBase - 128, plateW, 174);
      ctx.translate(W / 2, yBase);
      ctx.scale(sc, sc);
      ctx.textAlign = 'center';
      // overline slides from left
      ctx.font = '600 21px Montserrat, sans-serif';
      try { ctx.letterSpacing = '5px'; } catch (e) {}
      ctx.fillStyle = cap.accent;
      ctx.fillText(cap.l1, 0, -44 + slide);
      try { ctx.letterSpacing = '0px'; } catch (e) {}
      // main line
      ctx.font = '700 36px Montserrat, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 14;
      ctx.fillText(cap.l2, 0, 2 + slide * 0.6);
      ctx.shadowBlur = 0;
      // underline grows with spring
      const uw = 110 * sp;
      ctx.fillStyle = cap.accent;
      ctx.fillRect(-uw / 2, 16, uw, 3);
      if (cap.hi) {
        const hiA = clamp01((t - cap.t0 - 0.35) / 0.4);
        ctx.globalAlpha = a * hiA;
        ctx.font = '500 17px Montserrat, sans-serif';
        try { ctx.letterSpacing = '3px'; } catch (e) {}
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.fillText(cap.hi, 0, 48);
        try { ctx.letterSpacing = '0px'; } catch (e) {}
      }
      ctx.restore();
    }
  }

  // stat cards (compact left)
  if (t >= STATS8.t0 && t < STATS8.t1) {
    const a = fadeWindow(t, STATS8.t0, STATS8.t1, 0.45);
    ctx.save();
    ctx.globalAlpha = a;
    const x = 118, y0 = 372, cw = 322, rh = 62;
    roundRect(ctx, x - 22, y0 - 52, cw + 44, rh * STATS8.rows.length + 78, 14);
    ctx.fillStyle = 'rgba(8,12,20,0.52)';
    ctx.fill();
    ctx.fillStyle = '#FFD400';
    ctx.fillRect(x - 22, y0 - 52, 4, rh * STATS8.rows.length + 78);
    ctx.textAlign = 'left';
    ctx.font = '600 16px Montserrat, sans-serif';
    try { ctx.letterSpacing = '4px'; } catch (e) {}
    ctx.fillStyle = '#FFD400';
    ctx.fillText('APEX SPEC SHEET', x, y0 - 18);
    try { ctx.letterSpacing = '0px'; } catch (e) {}
    STATS8.rows.forEach((row, i) => {
      const y = y0 + i * rh + 8;
      const rowA = clamp01((t - STATS8.t0 - i * 0.32) / 0.35);
      ctx.globalAlpha = a * rowA;
      ctx.font = '500 15px Montserrat, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.fillText(row.k, x, y + 4);
      ctx.textAlign = 'right';
      ctx.font = '700 22px Montserrat, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(row.v, x + cw - 12, y + 6);
      ctx.textAlign = 'left';
      const bw = cw - 12;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x, y + 18, bw, 5);
      const anim = clamp01((t - STATS8.t0 - i * 0.32) / 0.6);
      ctx.fillStyle = '#FFD400';
      ctx.fillRect(x, y + 18, bw * row.bar * anim, 5);
    });
    ctx.restore();
  }

  // corner bug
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

  // progress hairline
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(0, H - 6, W, 4);
  ctx.fillStyle = '#FFD400';
  ctx.fillRect(0, H - 6, W * clamp01(t / 20), 4);
}

// ================= VFX layer (deterministic from t — worker-safe!) =================
export function drawVFX8(ctx, state, opts = {}) {
  const { t, shot } = state;
  const W = 1920, H = 1080;

  // 1) warm light rays top-right (constant, subtle)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 3; i++) {
    const x0 = W * (0.72 + i * 0.11), sway = 26 * Math.sin(t * 0.5 + i * 1.7);
    const g = ctx.createLinearGradient(x0 + sway, 0, x0 - 210 + sway, H * 0.85);
    g.addColorStop(0, 'rgba(255,214,168,0.05)');
    g.addColorStop(1, 'rgba(255,214,168,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0 + sway - 42, 0);
    ctx.lineTo(x0 + sway + 42, 0);
    ctx.lineTo(x0 - 170 + sway, H * 0.85);
    ctx.lineTo(x0 - 320 + sway, H * 0.85);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 2) impact flash at each cut (deterministic)
  for (const ct of CUT_T) {
    const dt = t - ct;
    if (dt >= 0 && dt < 0.14) {
      const a = 0.32 * (1 - dt / 0.14);
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // 3) snow gusts in the 0.6s after each cut (deterministic streaks)
  for (const ct of CUT_T) {
    const dt = t - ct;
    if (dt >= 0 && dt < 0.6) {
      const fade = 1 - dt / 0.6;
      ctx.save();
      ctx.globalAlpha = 0.34 * fade;
      ctx.strokeStyle = 'rgba(226,240,255,0.9)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 16; i++) {
        const seed = i * 137.5 + Math.floor(ct * 10) * 17.3;
        const sx = ((seed * 71.7) % 1920) + dt * 2600;
        const sy = ((seed * 37.3) % 1080) + dt * 420;
        const x = sx % (W + 300) - 150, y = sy % (H + 200) - 100;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 92, y - 34);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 4) breath vapor at projected head (opts.breathAt = [x,y,alpha])
  if (opts.breathAt) {
    const [bx, by, ba] = opts.breathAt;
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.75 + i * 0.33) % 1.0;
      const r = 34 + ph * 92;
      const x = bx + ph * 118 + i * 12;
      const y = by - ph * 66 - i * 9;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(220,236,250,${(0.15 * ba * (1 - ph)).toFixed(3)})`);
      g.addColorStop(1, 'rgba(220,236,250,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5) vignette breath on S8 title (deepen with punch)
  if (shot.id === 'S8') {
    const pk = clamp01((t - 16.21) / 0.6);
    ctx.fillStyle = `rgba(4,7,12,${(0.14 * pk).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

// ================= DEEP CINEMATIC GRADE v3 (rich contrast, not washed!) =================
export function drawGrade8(ctx, t) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  // 1) warm key glow top-right (screen)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const key = ctx.createRadialGradient(W * 0.80, H * 0.16, 0, W * 0.80, H * 0.16, W * 0.62);
  key.addColorStop(0, 'rgba(255,188,112,0.16)');
  key.addColorStop(1, 'rgba(255,188,112,0)');
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  // 2) deep teal-navy multiply wash (top lighter -> bottom deeper)
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const deep = ctx.createLinearGradient(0, 0, 0, H);
  deep.addColorStop(0, 'rgb(234,240,248)');
  deep.addColorStop(0.55, 'rgb(186,199,219)');
  deep.addColorStop(1, 'rgb(118,137,172)');
  ctx.fillStyle = deep;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  // 3) soft-light split tone: cool shadows / warm highs
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const split = ctx.createLinearGradient(0, H, W, 0);
  split.addColorStop(0, 'rgba(16,54,104,0.62)');
  split.addColorStop(1, 'rgba(255,164,84,0.36)');
  ctx.fillStyle = split;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  // 4) S-curve contrast approx: slight black lift removal
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const curve = ctx.createRadialGradient(W * 0.5, H * 0.46, Math.min(W, H) * 0.32, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
  curve.addColorStop(0, 'rgba(255,255,255,1)');
  curve.addColorStop(1, 'rgba(188,200,220,1)');
  ctx.fillStyle = curve;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  // 5) vignette (stronger, cinematic)
  const vg = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.26, W * 0.5, H * 0.5, Math.max(W, H) * 0.70);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.62, 'rgba(3,6,12,0.22)');
  vg.addColorStop(1, 'rgba(2,4,10,0.72)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  // 6) film grain (deterministic)
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.06;
  const gx = -Math.floor((t * 24) % 256);
  const gy = -Math.floor((t * 37) % 256);
  let flip = 0;
  for (let y = gy; y < H; y += 256) {
    for (let x = gx; x < W; x += 256) {
      ctx.fillStyle = (flip++ % 2 === 0) ? 'rgba(146,146,156,0.5)' : 'rgba(88,88,102,0.5)';
      ctx.fillRect(x, y, 256, 256);
    }
  }
  ctx.restore();
}


// ================= MOTION GRAPHICS v7 (TABAHI!) =================
export function drawMG7(ctx, state, opts = {}) {
  const { t, shot } = state;
  const W = 1920, H = 1080;
  const cutT = (typeof shot !== 'undefined' && shot) ? (t - shot.f0 / FPS24) : t;
  ctx.save();
  // 1) CUT FLASH + frame punch at every cut moment
  for (const ct of CUT_T) {
    const dt = t - ct;
    if (dt >= 0 && dt < 0.22) {
      const a = (1 - dt / 0.22);
      ctx.globalAlpha = a * 0.22;
      ctx.fillStyle = '#9fe8ff';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = '#7fe7ff';
      ctx.lineWidth = 7;
      ctx.strokeRect(14 + (1 - a) * 26, 14 + (1 - a) * 26, W - 28 - (1 - a) * 52, H - 28 - (1 - a) * 52);
    }
  }
  // 2) animated corner brackets (breathing!)
  const br = 0.55 + 0.20 * Math.sin(t * 2.2);
  ctx.globalAlpha = br * 0.85;
  ctx.strokeStyle = '#ffd400';
  ctx.lineWidth = 5;
  const B = 46, L = 120;
  const corners = [[B, B, 1, 1], [W - B, B, -1, 1], [B, H - B, 1, -1], [W - B, H - B, -1, -1]];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * L, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * L);
    ctx.stroke();
  }
  // 3) SCAN SWEEP over the subject zone (S2/S5/S6/S8) — clinical white line + grid!
  const scanShots = ['S2', 'S5', 'S6', 'S8'];
  if (opts.showCaptions !== false && typeof shot !== 'undefined' && shot && scanShots.includes(shot.id)) {
    const sx0 = 470, sx1 = 1500, sy0 = 120, sy1 = 940;
    const k = (t * 0.42) % 1;
    const y = sy0 + (sy1 - sy0) * k;
    const g = ctx.createLinearGradient(0, y - 90, 0, y + 12);
    g.addColorStop(0, 'rgba(127,231,255,0)');
    g.addColorStop(1, 'rgba(127,231,255,0.13)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(sx0, y - 90, sx1 - sx0, 102);
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = 'rgba(180,240,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(sx0, y); ctx.lineTo(sx1, y); ctx.stroke();
    // side ticks
    for (let i = 0; i < 6; i++) {
      const ty = y - 60 + i * 24;
      ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.moveTo(sx0, ty); ctx.lineTo(sx0 + 22, ty); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx1 - 22, ty); ctx.lineTo(sx1, ty); ctx.stroke();
    }
    ctx.globalAlpha = 0.85;
    ctx.font = '600 19px monospace';
    ctx.fillStyle = '#7fe7ff';
    ctx.fillText('SPEC SCAN', sx0 + 6, y - 16);
  }
  // 4) beat bar bottom (progress of the 20s + VO segment ticks)
  const bbY = H - 40, bbX0 = 320, bbX1 = W - 320;
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = 'rgba(15,26,38,0.72)';
  ctx.fillRect(bbX0, bbY - 6, bbX1 - bbX0, 12);
  const fill = clamp01(t / 20);
  const bg = ctx.createLinearGradient(bbX0, 0, bbX1, 0);
  bg.addColorStop(0, '#7fe7ff'); bg.addColorStop(1, '#ffd400');
  ctx.fillStyle = bg;
  ctx.fillRect(bbX0, bbY - 6, (bbX1 - bbX0) * fill, 12);
  for (const seg of [[0.30, 4.15], [4.35, 8.54], [8.85, 15.21], [15.40, 19.97]]) {
    const x = bbX0 + (bbX1 - bbX0) * (seg[0] / 20);
    ctx.fillStyle = 'rgba(10,18,26,0.95)';
    ctx.fillRect(x, bbY - 12, 3, 24);
  }
  ctx.restore();
}

// v7 grade extra: aurora tint band + light-leak streak at cuts
export function drawGradeExtra7(ctx, t) {
  const W = 1920, H = 1080;
  ctx.save();
  const aur = ctx.createLinearGradient(0, 0, 0, H * 0.5);
  aur.addColorStop(0, 'rgba(64,255,170,0.055)');
  aur.addColorStop(0.45, 'rgba(64,200,255,0.03)');
  aur.addColorStop(1, 'rgba(64,200,255,0)');
  ctx.fillStyle = aur;
  ctx.fillRect(0, 0, W, H * 0.5);
  for (const ct of CUT_T) {
    const dt = t - ct;
    if (dt >= 0 && dt < 0.38) {
      const a = 1 - dt / 0.38;
      const lg = ctx.createLinearGradient(0, 0, W, H * 0.7);
      lg.addColorStop(0, `rgba(255,214,120,${0.10 * a})`);
      lg.addColorStop(0.5, `rgba(255,180,90,0)`);
      lg.addColorStop(1, `rgba(120,200,255,${0.08 * a})`);
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.restore();
}
