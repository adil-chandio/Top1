// ==================== FILM V10 — "POLAR BEAR vs THE ICE AGE" (8-min viral!) FIRST 4 MINUTES ====================
// V9E caption rules (proven!): word-build + gold keys + em gaps + lifecycle + doc sizes + scale-aware!
export const FPS24 = 24;
export const TOTAL = 240;   // first 4 minutes!

export const clamp01 = (x) => Math.max(0, Math.min(1, x));
const EASE = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));

const KEYWORDS = new Set(['ONE','WEAKNESS','POLAR','BEAR','EVERY','PREDATOR','SLOTHS','TANKS','SPEARS','ANSWER','1,100','POUNDS','TEN','FEET','400-MILE','SMILODON','11-INCH','SABERS','HOLD','STILL','TWELVE','HYENAS','INTERESTING','KINGS','FALL','MEGATHERIUM','EIGHT','TIMES','WEIGHT','SLOTH','DESTROYS','STREAK-ENDER','MONSTER','WIN','COSTS','HIM','HUNTERS','BEAT','SWIMMER','CLAWS','INCH']);

// ==================== CAPTION BLOCKS (word-timed = VO-locked!) ====================
function buildBlocks() {
  const out = [];
  const plans = [
    // COLD OPEN (0-16!)
    { t0: 0.8, t1: 6.4, lines: ['THERE IS ONE ANIMAL', 'WITH NO WEAKNESS'], accent: '#7FE7FF' },
    { t0: 7.4, t1: 13.8, lines: ['COULD A POLAR BEAR BEAT', 'EVERY ICE AGE PREDATOR?'], accent: '#FFD400' },
    { t0: 14.8, t1: 20.2, lines: ['12-FOOT SLOTHS. 4,000-LB TANKS.', 'SIX HUNTERS WITH SPEARS.'], accent: '#FF5A3C' },
    { t0: 21.2, t1: 26.2, lines: ['THE ANSWER IS NOT', 'WHAT YOU THINK.'], accent: '#FFD400' },
    // HERO STATS (17-36!)
    { t0: 31, t1: 37.4, lines: ['THE RÉSUMÉ', '1,100 POUNDS · TEN FEET TALL'], accent: '#FFD400', hi: 'PAWS A FOOT WIDE · CLAWS OVER 2 INCHES' },
    { t0: 38.4, t1: 45.6, lines: ['HE SWIMS 400 MILES', 'WITHOUT REST'], accent: '#7FE7FF' },
    { t0: 46.6, t1: 53.8, lines: ['HE DRAGS 500-LB WHALES', 'ONTO THE ICE'], accent: '#7FE7FF' },
    { t0: 55, t1: 60.4, lines: ['HE IS THE BIGGEST LAND PREDATOR', 'ALIVE.'], accent: '#FFD400', hi: "ALIVE IS THE PROBLEM." },
    // R1 SMILODON (37-58!)
    { t0: 66, t1: 73, lines: ['ROUND ONE', 'SMILODON'], accent: '#FFD400', hi: 'THE BIGGEST SABER-TOOTH THAT EVER LIVED' },
    { t0: 74, t1: 81.6, lines: ['700 POUNDS · 11-INCH SABERS', 'BUILT TO PIN AND KILL'], accent: '#FF5A3C' },
    { t0: 83, t1: 92, lines: ['BUT THE BEAR IS 400 POUNDS HEAVIER', 'AND THOSE SABERS CAN SNAP'], accent: '#FFD400' },
    { t0: 105, t1: 111, lines: ['VERDICT', 'WIN — BUT IT COSTS HIM.'], accent: '#FFD400' },
    // R2 HYENAS (59-88!)
    { t0: 116, t1: 121.6, lines: ['ROUND TWO', 'CAVE HYENA'], accent: '#FF5A3C', hi: 'JAWS MADE TO CRACK BONE' },
    { t0: 122.6, t1: 129.6, lines: ['ONE ON ONE?', "LET'S MAKE THIS INTERESTING"], accent: '#FFD400' },
    { t0: 131, t1: 139, lines: ['TWELVE HYENAS', 'ATTACKING FROM EVERY ANGLE'], accent: '#FF5A3C' },
    { t0: 140.5, t1: 149, lines: ['HE KILLS ONE WITH EVERY SWIPE', 'BUT HE FACES ONE WAY AT A TIME'], accent: '#FFD400' },
    { t0: 158, t1: 166.5, lines: ['VERDICT', 'TWELVE IS THE NUMBER', 'WHERE KINGS FALL.'], accent: '#FF5A3C' },
    // R3 MEGATHERIUM (89-118!)
    { t0: 171, t1: 178, lines: ['ROUND THREE', 'MEGATHERIUM'], accent: '#FFD400', hi: 'THE 12-FOOT GROUND SLOTH' },
    { t0: 179.5, t1: 187, lines: ['8,500 POUNDS', "EIGHT TIMES THE BEAR'S WEIGHT"], accent: '#FF5A3C' },
    { t0: 188.5, t1: 195, lines: ['YES. A SLOTH.', 'NO. THAT DOES NOT HELP HIM.'], accent: '#FFD400' },
    { t0: 197, t1: 205, lines: ['ONE SWING OF THOSE CLAWS', 'ENDS EVERYTHING'], accent: '#FF5A3C' },
    { t0: 210, t1: 218, lines: ['VERDICT', 'THE SLOTH DESTROYS THE POLAR BEAR.'], accent: '#FF5A3C' },
    // MYSTERY TEASE (118-124!)
    { t0: 221, t1: 228.5, lines: ['THE STREAK-ENDER IS COMING', "HE'S NOT EVEN A MONSTER."], accent: '#7FE7FF' },
    { t0: 234.5, t1: 239.5, lines: ['ROUND FOUR', 'MEGALANIA'], accent: '#FF5A3C', hi: 'THE STREAK CONTINUES... OR DOES IT?' },
    // (R4+ = next 4 minutes!)
    // TITLE-STYLE LATER BLOCKS = empty for now (rows will fade out!)
  ];
  for (const p of plans) {
    const nWords = p.lines.reduce((a, l) => a + l.split(' ').length, 0);
    const slot = (p.t1 - 0.5) - (p.t0 + 0.1);
    let wi = 0;
    const rows = p.lines.map((l, li) => {
      const words = l.split(' ').map((w) => {
        const wStart = p.t0 + 0.1 + (wi / nWords) * slot * 0.92;
        wi++;
        return { w, key: KEYWORDS.has(w.replace(/[,.?—:]/g, '')) || KEYWORDS.has(w), t: wStart, dur: (slot / nWords) * 1.35 };
      });
      return { words, hi: !!(p.hi && li === p.lines.length - 1 && p.hi) };
    });
    if (p.hi) {
      // hi = extra line after main rows!
      const words = p.hi.split(' ').map((w, i2) => {
        const wStart = p.t1 - 1.6 + i2 * 0.18;
        return { w, key: KEYWORDS.has(w.replace(/[,.?—:]/g, '')) || KEYWORDS.has(w), t: wStart, dur: 0.7 };
      });
      rows.push({ words, hi: true });
    }
    out.push({ ...p, rows });
  }
  return out;
}
const BLOCKS = buildBlocks();

// ==================== KINETIC CAPTIONS (V9E rules!) ====================
export function drawKinetic10(ctx, state) {
  const { t } = state;
  const W = 1920, H = 1080;
  const CW = ctx.canvas.width, CH = ctx.canvas.height;
  if (t > 241) return;   // full 4-min timeline!
  ctx.save();
  ctx.scale(CW / W, CH / H);
  for (const cap of BLOCKS) {
    const fade = Math.min(clamp01((t - cap.t0) / 0.3), clamp01((cap.t1 - t) / 0.4));
    if (fade <= 0) continue;
    const nRows = cap.rows.length;
    const baseY = H - 112 - (nRows - 1) * 52;
    cap.rows.forEach((row, li) => {
      const lastW = row.words[row.words.length - 1];
      let exitAt = lastW.t + lastW.dur + 1.9;
      if (li === 0 && nRows >= 3) exitAt = Math.min(exitAt, cap.rows[2].words[0].t + 1.1);
      const exitK = clamp01((exitAt + 0.35 - t) / 0.35);
      const lineFade = fade * exitK;
      const exitDy = (1 - exitK) * -30;
      if (lineFade <= 0) return;
      const yLine = baseY + li * 52 + exitDy;
      const l1Style = li === 0 && nRows > 1;
      const baseSize = row.hi ? 28 : l1Style ? 22 : 36;
      const sizes = row.words.map((wd) => baseSize * (wd.key ? 1.26 : 1));
      const widths = row.words.map((wd, i) => {
        ctx.font = `800 ${sizes[i]}px "Montserrat Variable", "Montserrat", sans-serif`;
        return ctx.measureText(wd.w).width;
      });
      const gaps = row.words.map((_, i) => (i < row.words.length - 1 ? Math.max(sizes[i], sizes[i + 1]) * 0.30 : 0));
      let totalW = widths.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
      const fitK = Math.min(1, (W - 200) / totalW);
      if (fitK < 1) { for (let i = 0; i < sizes.length; i++) { sizes[i] *= fitK; widths[i] *= fitK; gaps[i] *= fitK; } totalW *= fitK; }
      let x = (W - totalW) / 2;
      if (l1Style) {
        const bk = EASE(clamp01((t - cap.t0 - 0.1) / 0.5));
        ctx.globalAlpha = fade * exitK * 0.55;
        ctx.fillStyle = cap.accent;
        ctx.fillRect(x, yLine + 26, 120 * bk, 2);
      }
      row.words.forEach((wd, i) => {
        const k = EASE(clamp01((t - wd.t) / 0.32));
        if (k <= 0) { x += widths[i] + gaps[i]; return; }
        const isActive = (t >= wd.t && t < wd.t + Math.max(wd.dur, 0.32));
        const pop = isActive ? 1 + 0.07 * Math.sin(Math.min(1, (t - wd.t) / 0.14) * Math.PI) : 1;
        const sc = (0.92 + 0.08 * k) * pop;
        const dy = (1 - k) * 22;
        ctx.save();
        ctx.translate(x + widths[i] / 2, yLine + dy);
        ctx.scale(sc, sc);
        ctx.globalAlpha = fade * exitK * (isActive ? 1 : 0.94);
        const size = sizes[i];
        ctx.font = `800 ${size}px "Montserrat Variable", "Montserrat", sans-serif`;
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(4,10,18,0.75)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
        if (wd.key) {
          ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(6,12,20,0.85)'; ctx.strokeText(wd.w, 0, 0);
          const g = ctx.createLinearGradient(0, -size * 0.55, 0, size * 0.42);
          if (isActive) { g.addColorStop(0, '#fff7d0'); g.addColorStop(0.55, '#ffd400'); g.addColorStop(1, '#ff9d00'); }
          else { g.addColorStop(0, '#ffffff'); g.addColorStop(1, cap.accent); }
          ctx.fillStyle = g;
        } else {
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,12,20,0.8)'; ctx.strokeText(wd.w, 0, 0);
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
    ctx.save();
    ctx.scale(CW / W, CH / H);
  }
  ctx.restore();
}

// ==================== TITLE SLAM (5-9s + 12s hold!) ====================
export function drawTitle10(ctx, state) {
  const { t } = state;
  if (t < 8 || t > 16.5) return;
  const W = 1920, H = 1080;
  const CW = ctx.canvas.width, CH = ctx.canvas.height;
  ctx.save();
  ctx.scale(CW / W, CH / H);
  const k = EASE(clamp01((t - 8) / 0.5));
  const a = clamp01((16.5 - t) / 0.5);
  const dy = (1 - k) * 40;
  ctx.globalAlpha = a;
  ctx.textAlign = 'center';
  const size = 104;
  ctx.font = `900 ${size}px "Montserrat Variable", "Montserrat", sans-serif`;
  for (let i = 10; i >= 1; i--) {
    ctx.fillStyle = `rgba(8,16,28,${0.32})`;
    ctx.fillText('POLAR BEAR vs THE ICE AGE', 960 + i * 0.6, 300 + dy + i * 2);
  }
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(6,12,20,0.9)';
  ctx.strokeText('POLAR BEAR vs THE ICE AGE', 960, 300 + dy);
  const g = ctx.createLinearGradient(0, 210, 0, 330);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c8d6e4');
  ctx.fillStyle = g;
  ctx.fillText('POLAR BEAR vs THE ICE AGE', 960, 300 + dy);
  const uk = EASE(clamp01((t - 8.5) / 0.5));
  const ug = ctx.createLinearGradient(680, 0, 1240, 0);
  ug.addColorStop(0, '#7FE7FF'); ug.addColorStop(1, '#FFD400');
  ctx.fillStyle = ug;
  ctx.fillRect(680, 360 + dy, 560 * uk, 5);
  ctx.restore();
}

// ==================== HERO STAT SLAMS (17-36s!) ====================
export function drawStatSlams(ctx, state) {
  const { t } = state;
  if (t < 30 || t > 62) return;
  const W = 1920, H = 1080;
  const CW = ctx.canvas.width, CH = ctx.canvas.height;
  ctx.save();
  ctx.scale(CW / W, CH / H);
  const slams = [
    { t0: 32.5, num: '1,100', unit: 'POUNDS', x: 420, y: 460 },
    { t0: 35, num: '10', unit: 'FEET TALL', x: 420, y: 620 },
    { t0: 40, num: '400', unit: 'MILE SWIM', x: 1500, y: 460 },
    { t0: 48, num: '500', unit: 'LB WHALES', x: 1500, y: 620 },
    { t0: 57, num: '1,200', unit: 'PSI BITE', x: 960, y: 720 },
  ];
  for (const s of slams) {
    const a = clamp01((t - s.t0) / 0.35) * clamp01((s.t0 + 3.2 - t) / 0.5);
    if (a <= 0) continue;
    const k = EASE(clamp01((t - s.t0) / 0.45));
    const sc = 0.82 + 0.18 * k;
    ctx.save();
    ctx.translate(s.x, s.y + (1 - k) * 26);
    ctx.scale(sc, sc);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    // count-up number!
    const target = parseFloat(s.num.replace(',', ''));
    const shown = Math.round(target * Math.min(1, (t - s.t0) / 1.2));
    ctx.font = `900 110px "Montserrat Variable", "Montserrat", sans-serif`;
    ctx.shadowColor = 'rgba(4,10,18,0.8)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
    const g = ctx.createLinearGradient(0, -70, 0, 40);
    g.addColorStop(0, '#fff7d0'); g.addColorStop(0.6, '#ffd400'); g.addColorStop(1, '#ff9d00');
    ctx.fillStyle = g;
    const numStr = shown >= 1000 ? shown.toLocaleString('en-US') : String(shown);
    ctx.fillText(numStr, 0, 0);
    ctx.shadowBlur = 0;
    ctx.font = `800 34px "Montserrat Variable", "Montserrat", sans-serif`;
    ctx.fillStyle = '#e8eef6';
    ctx.fillText(s.unit, 0, 52);
    ctx.restore();
  }
  ctx.restore();
}

// ==================== VERDICT SLAMS (impact!!!) ====================
export function drawVerdict10(ctx, state) {
  const { t } = state;
  const W = 1920, H = 1080;
  const CW = ctx.canvas.width, CH = ctx.canvas.height;
  const verdicts = [
    { t0: 107, text: 'WIN — BUT IT COSTS HIM.', accent: '#FFD400' },
    { t0: 161, text: 'TWELVE IS THE NUMBER WHERE KINGS FALL.', accent: '#FF5A3C' },
    { t0: 212, text: 'THE SLOTH DESTROYS THE POLAR BEAR.', accent: '#FF5A3C' },
  ];
  for (const v of verdicts) {
    const a = clamp01((t - v.t0) / 0.25) * clamp01((v.t0 + 2.8 - t) / 0.6);
    if (a <= 0) continue;
    const k = EASE(clamp01((t - v.t0) / 0.4));
    const shake = Math.max(0, 1 - (t - v.t0) / 0.35);
    const shX = Math.sin((t - v.t0) * 70) * 16 * shake * shake;
    ctx.save();
    ctx.scale(CW / W, CH / H);
    ctx.translate(shX, 0);
    ctx.globalAlpha = a * 0.22;
    const g = ctx.createRadialGradient(960, 540, 100, 960, 540, 1100);
    g.addColorStop(0, v.accent); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    const sc = 0.88 + 0.12 * k;
    ctx.translate(960, 420 + (1 - k) * 30);
    ctx.scale(sc, sc);
    ctx.font = `900 76px "Montserrat Variable", "Montserrat", sans-serif`;
    ctx.shadowColor = 'rgba(4,10,18,0.85)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 10;
    ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(6,12,20,0.9)';
    ctx.strokeText(v.text, 0, 0);
    const gg = ctx.createLinearGradient(0, -50, 0, 30);
    gg.addColorStop(0, '#ffffff'); gg.addColorStop(1, v.accent);
    ctx.fillStyle = gg;
    ctx.fillText(v.text, 0, 0);
    ctx.restore();
  }
}

// ==================== MYSTERY TEASE FX (118-124!) ====================
export function drawTease10(ctx, state) {
  const { t } = state;
  if (t < 220 || t > 229.5) return;
  const W = 1920, H = 1080;
  const CW = ctx.canvas.width, CH = ctx.canvas.height;
  ctx.save();
  ctx.scale(CW / W, CH / H);
  // dark vignette pulse!
  const a = clamp01((t - 220) / 0.5) * clamp01((229.5 - t) / 0.5);
  ctx.globalAlpha = a * 0.55;
  const vg = ctx.createRadialGradient(960, 540, 200, 960, 540, 1150);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.9)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ==================== SHOT-CUT STREAK (energy!) ====================
export function drawCutFX10(ctx, state) {
  const { t } = state;
  const cuts = [8, 30, 65, 115, 170, 220, 235];
  const W = 1920, H = 1080;
  const CW = ctx.canvas.width, CH = ctx.canvas.height;
  for (const c of cuts) {
    const d = t - c;
    if (d < 0 || d > 0.28) continue;
    const k = 1 - d / 0.28;
    ctx.save();
    ctx.scale(CW / W, CH / H);
    ctx.globalAlpha = 0.35 * k;
    const y = H * (0.35 + 0.16 * ((c * 7) % 1));
    const g = ctx.createLinearGradient(0, y - 30, 0, y + 30);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - 30, W, 60);
    ctx.restore();
  }
}


// ==================== DIRECTOR 10 (4-minute timeline!) ====================
export function createDirector10(world, camera) {
  const SH = [
    { id: 'A', f0: 0, f1: 360, from: { pos: [8.5, 3.2, 9.5], look: [1.2, 1.5, 0.5], fov: 42 }, to: { pos: [7.2, 2.8, 8.2], look: [1.2, 1.5, 0.5], fov: 42 } },
    { id: 'B', f0: 360, f1: 720, from: { pos: [6.2, 2.4, 7.2], look: [1.16, 1.5, 0.3], fov: 44 }, to: { pos: [5.0, 2.1, 6.0], look: [1.16, 1.56, 0.05], fov: 46 } },
    { id: 'C', f0: 720, f1: 1020, from: { pos: [3.2, 1.2, 3.6], look: [1.16, 1.56, 0.05], fov: 46 }, to: { pos: [2.7, 1.35, 3.1], look: [1.16, 1.56, 0.05], fov: 44 } },
    { id: 'D', f0: 1020, f1: 1320, from: { pos: [0.2, 1.7, 4.4], look: [1.16, 1.56, 0.05], fov: 44 }, to: { pos: [-1.2, 1.9, 3.9], look: [1.16, 1.56, 0.05], fov: 44 } },
    { id: 'E', f0: 1320, f1: 1560, from: { pos: [2.2, 1.15, 5.2], look: [1.2, 1.4, 0.4], fov: 42 }, to: { pos: [3.1, 1.25, 4.8], look: [1.2, 1.4, 0.4], fov: 42 } },
    { id: 'F', f0: 1560, f1: 1980, from: { pos: [7.6, 2.3, 8.8], look: [3.8, 1.3, 1.8], fov: 44 }, to: { pos: [8.2, 2.1, 8.0], look: [3.8, 1.3, 1.8], fov: 44 } },
    { id: 'G', f0: 1980, f1: 2340, from: { pos: [8.8, 1.8, 5.8], look: [3.6, 1.3, 1.6], fov: 46 }, to: { pos: [8.0, 2.0, 5.2], look: [3.6, 1.3, 1.6], fov: 46 } },
    { id: 'H', f0: 2340, f1: 2760, from: { pos: [3.4, 1.1, 4.8], look: [1.4, 1.4, 1.0], fov: 44 }, to: { pos: [4.0, 1.35, 4.4], look: [1.4, 1.4, 1.0], fov: 44 } },
    { id: 'I', f0: 2760, f1: 3240, from: { pos: [10.5, 7.5, 10.5], look: [1.0, 0.6, 0.8], fov: 46 }, to: { pos: [9.2, 6.8, 9.2], look: [1.0, 0.6, 0.8], fov: 46 } },
    { id: 'J', f0: 3240, f1: 3660, from: { pos: [5.8, 1.5, 6.2], look: [1.2, 1.0, 1.0], fov: 46 }, to: { pos: [5.0, 1.7, 5.6], look: [1.2, 1.0, 1.0], fov: 46 } },
    { id: 'K', f0: 3660, f1: 4080, from: { pos: [2.4, 1.6, 3.2], look: [1.16, 1.56, 0.05], fov: 46 }, to: { pos: [2.9, 1.45, 3.8], look: [1.16, 1.56, 0.05], fov: 46 } },
    { id: 'L', f0: 4080, f1: 4680, from: { pos: [4.2, 2.2, 9.8], look: [7.5, 2.2, 4.5], fov: 50 }, to: { pos: [3.4, 2.0, 8.8], look: [7.5, 2.2, 4.5], fov: 50 } },
    { id: 'M', f0: 4680, f1: 5160, from: { pos: [1.8, 1.2, 3.6], look: [8.5, 3.0, 5.6], fov: 52 }, to: { pos: [2.4, 1.4, 4.2], look: [8.5, 3.0, 5.6], fov: 52 } },
    { id: 'N', f0: 5160, f1: 5280, from: { pos: [8.2, 3.0, 9.0], look: [4, 1.5, 3], fov: 44 }, to: { pos: [7.0, 2.7, 8.0], look: [4, 1.5, 3], fov: 44 } },
    { id: 'O', f0: 5280, f1: 5640, from: { pos: [4.2, 1.6, 3.2], look: [5.4, 1.5, -1.5], fov: 46 }, to: { pos: [3.6, 1.75, 2.8], look: [5.4, 1.5, -1.5], fov: 46 } },
    { id: 'P', f0: 5640, f1: 5760, from: { pos: [0.2, 1.5, 5.6], look: [3.8, 1.7, 0.4], fov: 48 }, to: { pos: [1.6, 1.35, 4.2], look: [3.8, 1.7, 0.4], fov: 50 } },
  ];
  const ease = (x) => 1 - Math.pow(1 - x, 2.2);
  function evaluateFrame(frame) {
    const t = frame / FPS24;
    world.update(t);
    const shot = SH.find((s) => frame >= s.f0 && frame < s.f1) || SH[SH.length - 1];
    const k = ease(clamp01((frame - shot.f0) / Math.max(shot.f1 - shot.f0, 1)));
    const lp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    const pos = lp(shot.from.pos, shot.to.pos, k);
    const look = lp(shot.from.look, shot.to.look, k);
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(look[0], look[1], look[2]);
    camera.fov = shot.from.fov + (shot.to.fov - shot.from.fov) * k;
    camera.updateProjectionMatrix();
    return { t, shot };
  }
  return { evaluateFrame };
}
