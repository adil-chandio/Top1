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



// ==================== V8: PREMIUM KINETIC TYPOGRAPHY (research-built!) ====================
// Forensic rules applied: word-level timing, ONE entrance (easeOutExpo 0.32s, stagger 55ms),
// key words 1.9x + gold, active-word highlight (Hormozi style!), no chrome, size=meaning!
const EASE_EXPO = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const KEYWORDS = new Set(['30,000','YEARS','CHAMPION','13','PREDATORS','BEAT','THEM','HEAVYWEIGHT','KING','ARCTIC','700','KG','MUSCLE','FAT','FUR','ULTIMATE','ICE','BREAKER','ONE','THING','WINNING','BITE','FORCE','MEASURED','BONES','AGO','COULD','ALL?','MEET','BUILT','THE']);

// word-level timing: distribute phrase words over [t0+0.12, t1-0.45] weighted by length!
function buildWordTimings() {
  const out = [];
  const plans = [
    { t0: 0.30, t1: 4.15,  lines: ['30,000 YEARS AGO', 'THE ICE AGE HAS A CHAMPION'], accent: '#7FE7FF' },
    { t0: 4.35, t1: 8.54,  lines: ['13 PREDATORS - 1 CHAMPION', 'COULD HE BEAT THEM ALL?'], accent: '#FFD400' },
    { t0: 8.85, t1: 15.21, lines: ['MEET THE HEAVYWEIGHT', 'KING OF THE ARCTIC', '700 KG OF MUSCLE, FAT AND FUR'], accent: '#FFD400' },
    { t0: 15.40, t1: 19.97, lines: ['THE ULTIMATE ICE BREAKER', 'BUILT FOR ONE THING: WINNING', 'BITE FORCE MEASURED IN BONES'], accent: '#FFD400' },
  ];
  for (const p of plans) {
    const totalWords = p.lines.reduce((a, l) => a + l.split(' ').length, 0);
    const slot = (p.t1 - 0.45) - (p.t0 + 0.12);
    let wi = 0;
    const lines = p.lines.map((l, li) => {
      const words = l.split(' ').map((w) => {
        const wLen = Math.max(w.replace(/[^a-z0-9,]/gi, '').length, 2);
        const wDur = (wLen / 8 + 0.55) * (slot / totalWords) * 1.9;
        const wStart = p.t0 + 0.12 + (wi / totalWords) * slot * 0.92;
        wi++;
        return { w, key: KEYWORDS.has(w.replace(/[,:?]/g, '')) || KEYWORDS.has(w), t: wStart, dur: wDur };
      });
      return { words, li };
    });
    out.push({ ...p, lines, total: totalWords });
  }
  return out;
}
const WORD_TIMINGS = buildWordTimings();

export function drawKinetic8(ctx, state) {
  const { t } = state;
  const W = 1920, H = 1080;
  const CW = ctx.canvas.width, CH = ctx.canvas.height;
  ctx.save(); ctx.scale(CW / W, CH / H);   // resolution-independent!
  for (const cap of WORD_TIMINGS) {
    const fade = Math.min(clamp01((t - cap.t0) / 0.3), clamp01((cap.t1 - t) / 0.38));
    if (fade <= 0) continue;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.globalAlpha = fade;
    const nLines = cap.lines.length;
    const baseY = H - 112 - (nLines - 1) * 52;
    cap.lines.forEach((line, li) => {
      const lastW = line.words[line.words.length - 1];
      let exitAt = lastW.t + lastW.dur + 1.8;
      if (li === 0 && nLines >= 3) exitAt = Math.min(exitAt, cap.lines[2].words[0].t + 1.1);   // kicker retires when hero line lands!!!
      const exitK = clamp01((exitAt + 0.35 - t) / 0.35);
      const lineFade = fade * exitK;
      const exitDy = (1 - exitK) * -34;   // slide up on exit!
      if (lineFade <= 0) return;
      const yLine = baseY + li * 52 + exitDy;
      const isHero = li === nLines - 1 && nLines >= 2 ? false : false;
      const l1Style = li === 0 && nLines > 1;
      // layout: measure all words at their sizes first (stable — no reflow mid-anim!)
      const baseSize = l1Style ? 20 : 32;   // v9d: doc-subtitle scale!!!
      const sizes = line.words.map((wd) => baseSize * (wd.key ? 1.28 : 1));
      const widths = line.words.map((wd, i) => {
        ctx.font = `800 ${sizes[i]}px "Montserrat Variable", "Montserrat", sans-serif`;
        return ctx.measureText(wd.w).width;
      });
      const gaps = line.words.map((_, i) => (i < line.words.length - 1 ? Math.max(sizes[i], sizes[i+1]) * 0.30 : 0));   // v9c: gap AFTER word i!!!
      let totalW = widths.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
      const shiftX = (t > 8.85 && t < 15.35) ? -120 : 0;   // v9d: smaller captions!
      const fitK = Math.min(1, (W - 380 - shiftX) / totalW) * (nLines >= 3 && li === nLines - 1 ? 0.94 : 1);   // v8f: hero line extra margin!
      if (fitK < 1) { for (let i = 0; i < sizes.length; i++) { sizes[i] *= fitK; widths[i] *= fitK; gaps[i] *= fitK; } totalW *= fitK; }
      let x = (W - totalW) / 2 + shiftX;
      // thin accent underline under the kicker line (classy, not a slab!)
      if (l1Style) {
        const bk = EASE_EXPO(clamp01((t - cap.t0 - 0.1) / 0.5));
        ctx.globalAlpha = fade * lineFade * 0.85;
        const ug = ctx.createLinearGradient(x, 0, x + 240, 0);
        ug.addColorStop(0, cap.accent); ug.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ug;
        ctx.globalAlpha = lineFade * 0.55;
        ctx.fillRect(x, yLine + 26, 120 * bk, 2);   // v9d: subtle small accent!
        ctx.globalAlpha = fade;
      }
      line.words.forEach((wd, i) => {
        const k = EASE_EXPO(clamp01((t - wd.t) / 0.34));
        if (k <= 0) { x += widths[i] + gaps[i]; return; }
        const isActive = (t >= wd.t && t < wd.t + Math.max(wd.dur, 0.34));
        // entrance: fade + rise + scale 0.88->1 (research spec!) + active pop 1.13!
        const pop = isActive ? 1 + 0.07 * Math.sin(Math.min(1, (t - wd.t) / 0.14) * Math.PI) : 1;
        const sc = (0.92 + 0.08 * k) * pop;
        const dy = (1 - k) * 22;
        ctx.save();
        ctx.translate(x + widths[i] / 2, yLine + dy);
        ctx.scale(sc, sc);
        ctx.globalAlpha = fade * lineFade * (isActive ? 1 : 0.94);
        const size = sizes[i];
        ctx.font = `800 ${size}px "Montserrat Variable", "Montserrat", sans-serif`;
        ctx.textAlign = 'center';
        // premium: layered shadow + stroke + gradient fill!
        ctx.shadowColor = 'rgba(4,10,18,0.75)';
        ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
        if (wd.key) {
          ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(6,12,20,0.85)';
          ctx.strokeText(wd.w, 0, 0);
          const g = ctx.createLinearGradient(0, -size * 0.55, 0, size * 0.42);
          if (isActive) { g.addColorStop(0, '#fff7d0'); g.addColorStop(0.55, '#ffd400'); g.addColorStop(1, '#ff9d00'); }
          else { g.addColorStop(0, '#ffffff'); g.addColorStop(1, cap.accent); }
          ctx.fillStyle = g;
        } else {
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,12,20,0.8)';
          ctx.strokeText(wd.w, 0, 0);
          const g = ctx.createLinearGradient(0, -size * 0.55, 0, size * 0.42);
          g.addColorStop(0, '#ffffff'); g.addColorStop(1, isActive ? cap.accent : '#c8d6e4');
          ctx.fillStyle = g;
        }
        ctx.fillText(wd.w, 0, 0);
        ctx.restore();
        x += widths[i] + gaps[i];
      });
    });
    ctx.restore();
  }
  ctx.restore();
}

// S8 TITLE CARD — 3D perspective slam (Beat-Slam style from research!)
export function drawTitleCard8(ctx, state) {
  const { t } = state;
  const W = 1920, H = 1080;
  const t0 = 16.21, t1 = 20.0;
  if (t < t0 - 0.05 || t > t1 + 0.2) return;
  const CW = ctx.canvas.width, CH = ctx.canvas.height;
  ctx.save(); ctx.scale(CW / W, CH / H);
  const words = ['THE', 'ULTIMATE', 'ICE', 'BREAKER'];
  const sizes = [52, 52, 88, 88];   // v9d: title smaller!
  const keys = [false, false, true, true];
  const fade = Math.min(1, clamp01((t - t0) / 0.24), clamp01((t1 + 0.18 - t) / 0.3));
  ctx.save();
  ctx.globalAlpha = fade;
  // measure
  ctx.font = `900 112px "Montserrat Variable", "Montserrat", sans-serif`;
  const widths = words.map((w, i) => { ctx.font = `900 ${sizes[i]}px "Montserrat Variable", "Montserrat", sans-serif`; return ctx.measureText(w).width; });
  // (fitK applied below shrinks widths; font sizes scaled at draw time)
  let gap = 30;
  let totalW = widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
  const fitK = Math.min(1, (W - 240) / totalW);   // fit in frame!
  if (fitK < 1) { for (let i = 0; i < words.length; i++) { widths[i] *= fitK; sizes[i] *= fitK; } totalW *= fitK; gap *= fitK; }
  let x = (W - totalW) / 2;
  words.forEach((w, i) => {
    const wt = t0 + 0.07 + i * 0.11;   // 110ms stagger = research 40-70ms (slightly slower for big type!)
    const k = EASE_EXPO(clamp01((t - wt) / 0.42));
    if (k <= 0) { x += widths[i] + gap; return; }
    const sc = (0.72 + 0.28 * k);
    const rot = (1 - k) * (i % 2 ? -0.12 : 0.12);
    const dy = (1 - k) * 90;
    ctx.save();
    ctx.translate(x + widths[i] / 2, 250 + dy);
    ctx.rotate(rot);
    // 3D LAYERED SHADOW STACK (fake extrude — 14 layers!)
    for (let d = 10; d >= 1; d--) {
      ctx.fillStyle = `rgba(8,16,28,${0.32})`;
      ctx.font = `900 ${sizes[i]}px "Montserrat Variable", "Montserrat", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(w, d * 1.9, d * 1.9);
    }
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
    ctx.lineWidth = 18; ctx.strokeStyle = 'rgba(6,12,20,0.95)';
    ctx.strokeText(w, 0, 0);
    const g = ctx.createLinearGradient(0, -sizes[i] * 0.6, 0, sizes[i] * 0.5);
    if (keys[i]) { g.addColorStop(0, '#fffbe8'); g.addColorStop(0.5, '#ffd400'); g.addColorStop(1, '#ff8c00'); }
    else { g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#9fc0dd'); }
    ctx.fillStyle = g;
    ctx.font = `900 ${sizes[i]}px "Montserrat Variable", "Montserrat", sans-serif`;
    ctx.fillText(w, 0, 0);
    ctx.restore();
    x += widths[i] + gap;
  });
  // kicker underline sweep!
  const uk = EASE_EXPO(clamp01((t - t0 - 0.5) / 0.6));
  if (uk > 0) {
    ctx.globalAlpha = fade * 0.9;
    const ug = ctx.createLinearGradient((W - 760) / 2, 0, (W + 760) / 2, 0);
    ug.addColorStop(0, '#7FE7FF'); ug.addColorStop(1, '#FFD400');
    ctx.fillStyle = ug;
    ctx.fillRect((W - 560) / 2, 308 + 58, 560 * uk, 5);   // v9d3: tucked under title (was floating stray line!!!)
  }
  ctx.restore();
  ctx.restore();
}

// SPEC CARD — animated spring counters + gold bars (replaces static HUD card!)
export function drawSpecCard8(ctx, state) {
  const { t } = state;
  const W = 1920, H = 1080;
  const t0 = 8.85, t1 = 14.3;   // v9d: exits earlier (makes room!)
  const a = Math.min(clamp01((t - t0) / 0.45), clamp01((t1 - t) / 0.45));
  if (a <= 0) return;
  const rows = [
    { k: 'MASS',  v: 700, unit: ' KG', bar: 1.00 },
    { k: 'BITE',  v: 1200, unit: ' PSI', bar: 0.82 },
    { k: 'SPEED', v: 42, unit: ' KM/H', bar: 0.66 },
    { k: 'CLAWS', v: 10, unit: ' CM', bar: 0.55 },
  ];
  const x = W - 640, y = H - 440, w = 500;
  ctx.save();
  ctx.scale(ctx.canvas.width / W, ctx.canvas.height / H);
  ctx.globalAlpha = a;
  // glass panel (premium!)
  const pg = ctx.createLinearGradient(x, y, x, y + 396);
  pg.addColorStop(0, 'rgba(10,20,32,0.88)'); pg.addColorStop(1, 'rgba(8,16,26,0.72)');
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.roundRect(x, y, w, 372, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,212,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // header
  const hk = EASE_EXPO(clamp01((t - t0) / 0.4));
  ctx.font = `800 30px "IBM Plex Mono", monospace`;
  ctx.fillStyle = '#FFD400';
  ctx.globalAlpha = a * hk;
  ctx.fillText('APEX SPEC SHEET', x + 32, y + 52);
  ctx.fillStyle = 'rgba(255,212,0,0.85)';
  ctx.fillRect(x + 32, y + 64, 220 * hk, 4);
  rows.forEach((r, i) => {
    const rt = t0 + 0.22 + i * 0.14;
    const k = EASE_EXPO(clamp01((t - rt) / 0.55));
    if (k <= 0) return;
    const ry = y + 112 + i * 70;
    ctx.globalAlpha = a * k;
    ctx.font = `700 25px "IBM Plex Mono", monospace`;
    ctx.fillStyle = 'rgba(190,214,235,0.9)';
    ctx.fillText(r.k, x + 32, ry);
    // counting number (spring settle!) + unit
    const cnt = Math.round(r.v * Math.min(1, k * 1.06));
    ctx.font = `800 42px "Montserrat Variable", "Montserrat", sans-serif`;
    ctx.fillStyle = '#ffffff';
    const vs = cnt.toLocaleString() + r.unit;
    const vw = ctx.measureText(vs).width;
    ctx.fillText(vs, x + w - 40 - vw, ry + 6);
    // gold bar with tip glow!
    const bw = (w - 64) * r.bar * k;
    const bg = ctx.createLinearGradient(x + 32, 0, x + 32 + bw, 0);
    bg.addColorStop(0, '#8a6d00'); bg.addColorStop(0.75, '#FFD400'); bg.addColorStop(1, '#fff3b0');
    ctx.fillStyle = bg;
    ctx.fillRect(x + 32, ry + 22, bw, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 32, ry + 22, bw, 2.5);
  });
  ctx.restore();
}

// KEPT: soft grade extras ONLY (no chrome!)
export function drawGradeExtra7(ctx, t) {
  const W = 1920, H = 1080;
  ctx.save();
  const aur = ctx.createLinearGradient(0, 0, 0, H * 0.5);
  aur.addColorStop(0, 'rgba(64,255,170,0.045)');
  aur.addColorStop(0.45, 'rgba(64,200,255,0.022)');
  aur.addColorStop(1, 'rgba(64,200,255,0)');
  ctx.fillStyle = aur;
  ctx.fillRect(0, 0, W, H * 0.5);
  ctx.restore();
}
