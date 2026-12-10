// =============================================================================
// ONE SECOND — multiverse_odyssey grammar, rebuilt for a new film.
// 7 worlds, 6 signature transitions, 54.0s @ 30fps, 1920x1080, pure code.
//   W1 kinetic type · W2 storm · W3 anatomy · W4 macro-nature · W5 light-physics
//   W6 orbital math · W7 sky finale
// Every world is drawn by its own grammar; the film is the cuts between them.
// =============================================================================
export const SECOND_W = 1920;
export const SECOND_H = 1080;
export const SECOND_FPS = 30;
export const SECOND_DURATION = 54.0;

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (p) => 1 - Math.pow(1 - clamp(p), 3);
const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const backOut = (p, s = 1.5) => {
  const u = clamp(p) - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};

function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ── Chapters (world index, start, label) ─────────────────────────────────────
export const SECOND_CHAPTERS = [
  { id: 1, at: 0.0, code: 'W1', name: 'KINETIC TYPE', label: '0:00 · One Second' },
  { id: 2, at: 4.3, code: 'W2', name: 'STORM', label: '0:04 · Storm' },
  { id: 3, at: 12.0, code: 'W3', name: 'ANATOMY', label: '0:12 · Heart' },
  { id: 4, at: 19.7, code: 'W4', name: 'MACRO NATURE', label: '0:20 · Hummingbird' },
  { id: 5, at: 27.4, code: 'W5', name: 'LIGHT', label: '0:27 · Light' },
  { id: 6, at: 35.2, code: 'W6', name: 'ORBITAL MATH', label: '0:35 · Orbit' },
  { id: 7, at: 43.0, code: 'W7', name: 'SKY FINALE', label: '0:43 · Sky' },
];

export const SECOND_CAPTIONS = [
  [0.55, 4.05, 'In one second, more happens than you think.'],
  [4.75, 8.60, 'Right now, a hundred lightning bolts are hitting the Earth.'],
  [8.70, 11.85, 'One of them is five times hotter than the surface of the sun.'],
  [12.45, 16.30, 'Your heart just beat — and it will do that sixty times a minute.'],
  [16.40, 19.55, 'Every minute. For your entire life.'],
  [20.15, 24.20, 'A hummingbird beat its wings fifty times.'],
  [24.30, 27.25, 'Not in a minute — in that single second.'],
  [27.90, 31.90, 'Light travelled three hundred thousand kilometres.'],
  [32.00, 35.05, 'Seven and a half times around the planet.'],
  [35.75, 39.80, 'And the Earth moved thirty kilometres around the sun.'],
  [39.90, 42.90, 'You never felt a single millimetre of it.'],
  [43.60, 47.90, 'One second of this universe is never small.'],
  [48.00, 52.60, 'You are standing inside it.'],
];

// ── Shared film furniture ───────────────────────────────────────────────────
function grain(ctx, t) {
  const g = ctx._grainTile;
  if (!g) return;
  ctx.save();
  ctx.globalAlpha = 0.032;
  ctx.globalCompositeOperation = 'overlay';
  const ox = Math.floor((t * 137) % 256);
  const oy = Math.floor((t * 91) % 256);
  for (let y = -oy; y < SECOND_H; y += 256) {
    for (let x = -ox; x < SECOND_W; x += 256) ctx.drawImage(g, x, y);
  }
  ctx.restore();
}

function vignette(ctx, strength = 0.55) {
  const g = ctx.createRadialGradient(SECOND_W / 2, SECOND_H / 2, SECOND_H * 0.28, SECOND_W / 2, SECOND_H / 2, SECOND_H * 1.02);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.62, `rgba(0,0,0,${strength * 0.28})`);
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SECOND_W, SECOND_H);
}

function chip(ctx, code, name, accent) {
  ctx.save();
  ctx.font = '700 20px monospace';
  const label = `${code}  ${name}`;
  const w = ctx.measureText(label).width + 46;
  ctx.fillStyle = 'rgba(6,10,16,0.72)';
  ctx.beginPath();
  ctx.roundRect(56, 52, w, 44, 22);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 78, 75);
  ctx.restore();
}

function counter(ctx, t) {
  // the film's spine: one second, always running
  const s = clamp(t / SECOND_DURATION);
  ctx.save();
  ctx.translate(SECOND_W - 96, 74);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = '700 22px monospace';
  ctx.fillStyle = 'rgba(226,236,248,0.72)';
  ctx.fillText(`T+ ${t.toFixed(2)}s`, 0, 0);
  ctx.strokeStyle = 'rgba(226,236,248,0.20)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-158, 22);
  ctx.lineTo(-158 + 158 * s, 22);
  ctx.stroke();
  ctx.restore();
}

function captions(ctx, t) {
  const cap = SECOND_CAPTIONS.find(([a, b]) => t >= a && t <= b);
  if (!cap) return;
  const [a, b, line] = cap;
  const inP = easeOut(seg(t, a, a + 0.22));
  const outP = 1 - easeOut(seg(t, b - 0.24, b));
  const alpha = Math.min(inP, outP);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 37px sans-serif';
  const tw = ctx.measureText(line).width;
  const bw = Math.min(SECOND_W - 220, tw + 84);
  const bh = 74;
  const bx = (SECOND_W - bw) / 2;
  const by = SECOND_H - 116 + (1 - inP) * 16;

  const g = ctx.createLinearGradient(0, by, 0, by + bh);
  g.addColorStop(0, 'rgba(8,12,20,0.90)');
  g.addColorStop(1, 'rgba(4,7,12,0.94)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 37);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#F6FAFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line, SECOND_W / 2, by + bh / 2 + 2, bw - 60);
  ctx.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
// W1 — KINETIC TYPE
// ═══════════════════════════════════════════════════════════════════════════
function sceneType(c, t) {
  const bg = c.createLinearGradient(0, 0, 0, SECOND_H);
  bg.addColorStop(0, '#0A1220');
  bg.addColorStop(0.55, '#070C16');
  bg.addColorStop(1, '#04070C');
  c.fillStyle = bg;
  c.fillRect(0, 0, SECOND_W, SECOND_H);

  // cold key light behind the numeral
  c.save();
  c.globalCompositeOperation = 'screen';
  const key = c.createRadialGradient(SECOND_W * 0.5, SECOND_H * 0.46, 20, SECOND_W * 0.5, SECOND_H * 0.46, SECOND_W * 0.52);
  key.addColorStop(0, `rgba(90,150,220,${0.16 + 0.06 * Math.sin(t * 2)})`);
  key.addColorStop(0.45, 'rgba(40,90,150,0.06)');
  key.addColorStop(1, 'rgba(20,50,90,0)');
  c.fillStyle = key;
  c.fillRect(0, 0, SECOND_W, SECOND_H);
  c.restore();

  // perspective floor grid: the second is being measured in space
  c.save();
  c.strokeStyle = 'rgba(125,211,252,0.10)';
  c.lineWidth = 1;
  const hz = SECOND_H * 0.70;
  for (let i = -12; i <= 12; i++) {
    c.beginPath();
    c.moveTo(SECOND_W / 2 + i * 40, hz);
    c.lineTo(SECOND_W / 2 + i * 300, SECOND_H + 20);
    c.stroke();
  }
  for (let k = 0; k < 10; k++) {
    const yy = hz + Math.pow(k / 10, 2.2) * (SECOND_H - hz);
    c.globalAlpha = 0.35 + k * 0.06;
    c.beginPath(); c.moveTo(0, yy); c.lineTo(SECOND_W, yy); c.stroke();
  }
  c.globalAlpha = 1;
  c.restore();

  // ── the countdown ring: a full second being drawn ─────────────────────
  const ringP = clamp(t / 4.05);
  const rcx = SECOND_W * 0.5;
  const rcy = SECOND_H * 0.455;
  const rr = 300;
  c.save();
  c.strokeStyle = 'rgba(125,211,252,0.12)';
  c.lineWidth = 2;
  c.beginPath(); c.arc(rcx, rcy, rr, 0, TAU); c.stroke();
  // 60 tick marks around the ring
  for (let i = 0; i < 60; i++) {
    const a = -Math.PI / 2 + (i / 60) * TAU;
    const lit = i / 60 <= ringP;
    const inner = rr - (i % 5 === 0 ? 26 : 14);
    c.strokeStyle = lit ? 'rgba(160,225,255,0.85)' : 'rgba(125,211,252,0.16)';
    c.lineWidth = lit ? 2.4 : 1.4;
    c.beginPath();
    c.moveTo(rcx + Math.cos(a) * inner, rcy + Math.sin(a) * inner);
    c.lineTo(rcx + Math.cos(a) * rr, rcy + Math.sin(a) * rr);
    c.stroke();
  }
  // sweep arc + hand
  c.save();
  c.strokeStyle = 'rgba(186,230,253,0.9)';
  c.lineWidth = 4;
  c.shadowColor = '#7DD3FC';
  c.shadowBlur = 22;
  c.beginPath();
  c.arc(rcx, rcy, rr, -Math.PI / 2, -Math.PI / 2 + ringP * TAU);
  c.stroke();
  const ha = -Math.PI / 2 + ringP * TAU;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(rcx, rcy);
  c.lineTo(rcx + Math.cos(ha) * (rr - 10), rcy + Math.sin(ha) * (rr - 10));
  c.stroke();
  c.restore();
  c.restore();

  // ── giant numeral: slam in, breathe, settle ───────────────────────────
  const p1 = clamp((t - 0.10) / 0.42);
  const settle = easeOut(p1);
  const breathe = 1 + Math.sin(t * 2.4) * 0.008;
  c.save();
  c.translate(rcx, rcy);
  c.scale(lerp(1.30, 1, settle) * breathe, lerp(1.30, 1, settle) * breathe);
  c.globalAlpha = clamp((t - 0.10) / 0.16);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '900 420px sans-serif';
  const gg = c.createLinearGradient(0, -220, 0, 230);
  gg.addColorStop(0, '#FFFFFF');
  gg.addColorStop(0.5, '#E6F2FF');
  gg.addColorStop(0.86, '#8FD6FF');
  gg.addColorStop(1, 'rgba(125,211,252,0.65)');
  c.fillStyle = gg;
  c.shadowColor = 'rgba(125,211,252,0.55)';
  c.shadowBlur = 60 + Math.sin(t * 3) * 20;
  c.fillText('1', 0, 4);
  c.restore();

  // ── word: letters rise into place ─────────────────────────────────────
  const letters = 'SECOND'.split('');
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '800 92px sans-serif';
  const track = 30;
  const widths = letters.map((l) => c.measureText(l).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + track * (letters.length - 1);
  let lx = SECOND_W / 2 - totalW / 2;
  letters.forEach((l, i) => {
    const lp = clamp((t - 0.55 - i * 0.055) / 0.34);
    const e = easeOut(lp);
    c.globalAlpha = e;
    c.fillStyle = '#EAF2FF';
    c.fillText(l, lx + widths[i] / 2, SECOND_H * 0.845 + (1 - e) * 44);
    lx += widths[i] + track;
  });
  c.restore();

  // sweep highlight across the numeral
  const sw = seg(t, 1.05, 1.85);
  if (sw > 0 && sw < 1) {
    c.save();
    c.globalCompositeOperation = 'screen';
    const x = lerp(-500, SECOND_W + 500, easeInOut(sw));
    const sg = c.createLinearGradient(x - 340, 0, x + 340, 0);
    sg.addColorStop(0, 'rgba(125,211,252,0)');
    sg.addColorStop(0.5, 'rgba(200,238,255,0.36)');
    sg.addColorStop(1, 'rgba(125,211,252,0)');
    c.fillStyle = sg;
    c.fillRect(0, 0, SECOND_W, SECOND_H);
    c.restore();
  }

  // the assertion, typed on
  const p3 = seg(t, 1.95, 2.75);
  if (p3 > 0) {
    const full = 'MORE HAPPENS THAN YOU THINK';
    const cut = full.slice(0, Math.ceil(full.length * p3));
    c.save();
    c.globalAlpha = 0.9;
    c.textAlign = 'center';
    c.font = '700 26px monospace';
    c.fillStyle = '#7FB4DC';
    c.fillText(cut, SECOND_W / 2, SECOND_H * 0.145);
    if (Math.floor(t * 8) % 2 === 0 && p3 < 1) {
      const w = c.measureText(cut).width;
      c.fillRect(SECOND_W / 2 + w / 2 + 6, SECOND_H * 0.145 - 14, 12, 28);
    }
    c.restore();
  }

  // corner telemetry
  c.save();
  c.textAlign = 'left';
  c.font = '700 20px monospace';
  c.fillStyle = 'rgba(160,205,240,0.55)';
  c.fillText('t = 0.000 s', 96, SECOND_H * 0.115);
  c.fillStyle = 'rgba(160,205,240,0.32)';
  c.fillText('ref frame: observer', 96, SECOND_H * 0.115 + 30);
  c.textAlign = 'right';
  c.fillStyle = 'rgba(160,205,240,0.55)';
  c.fillText('1 / 31,536,000', SECOND_W - 96, SECOND_H * 0.115);
  c.fillStyle = 'rgba(160,205,240,0.32)';
  c.fillText('seconds in a year', SECOND_W - 96, SECOND_H * 0.115 + 30);
  c.restore();

  chip(c, 'W1', 'KINETIC TYPE', '#7DD3FC');
}

// ═══════════════════════════════════════════════════════════════════════════
// W2 — STORM
// ═══════════════════════════════════════════════════════════════════════════
function sceneStorm(c, tLocal, tGlobal) {
  // night sky, lit from below by a distant city and from inside by the storm
  const sky = c.createLinearGradient(0, 0, 0, SECOND_H);
  sky.addColorStop(0, '#04070F');
  sky.addColorStop(0.42, '#081625');
  sky.addColorStop(0.74, '#0D2438');
  sky.addColorStop(1, '#16324A');
  c.fillStyle = sky;
  c.fillRect(0, 0, SECOND_W, SECOND_H);

  const strikeAt = 1.05;
  const dt = tLocal - strikeAt;
  const flash = dt >= 0 ? Math.exp(-dt * 3.2) : 0;
  const build = clamp((tLocal - 0.30) / 0.72);

  // ── storm cells: big soft masses, lit from within before the strike ────
  const r = rng(99);
  for (let layer = 0; layer < 4; layer++) {
    const y0 = -220 + layer * 170;
    c.save();
    c.globalAlpha = 0.22 + layer * 0.10;
    const base = layer < 2 ? '#16304A' : '#1B3852';
    c.fillStyle = base;
    for (let i = 0; i < 40; i++) {
      const bx = ((i * 151 + layer * 97 + tLocal * (9 + layer * 7)) % (SECOND_W + 520)) - 260;
      const by = y0 + r() * 130;
      const br = 100 + r() * 160;
      c.beginPath();
      c.arc(bx, by, br, 0, TAU);
      c.fill();
    }
    c.restore();
  }
  // cloud belly lit by the bolt
  if (flash > 0.02) {
    c.save();
    c.globalCompositeOperation = 'screen';
    const cl = c.createRadialGradient(SECOND_W * 0.52, SECOND_H * 0.06, 40, SECOND_W * 0.52, SECOND_H * 0.16, SECOND_W * 0.62);
    cl.addColorStop(0, `rgba(190,220,255,${0.42 * flash})`);
    cl.addColorStop(0.45, `rgba(120,170,240,${0.16 * flash})`);
    cl.addColorStop(1, 'rgba(80,130,210,0)');
    c.fillStyle = cl;
    c.fillRect(0, 0, SECOND_W, SECOND_H * 0.62);
    c.restore();
  }

  // ── distant secondary bolts: the storm is everywhere ──────────────────
  const distant = (seed, x0, scale, life, delay) => {
    const d = tLocal - delay;
    if (d < 0 || d > life) return;
    const R = rng(seed);
    const env = d < 0.06 ? d / 0.06 : Math.exp(-(d - 0.06) * 5.5);
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = env * 0.55 * scale;
    c.strokeStyle = '#CFE4FF';
    c.lineWidth = 1.6 * scale;
    c.shadowColor = '#9CC8FF';
    c.shadowBlur = 12;
    let x = x0;
    let y = 0;
    c.beginPath();
    c.moveTo(x, y);
    while (y < SECOND_H * 0.62) {
      x += (R() - 0.5) * 46 * scale;
      y += 26 + R() * 26;
      c.lineTo(x, y);
    }
    c.stroke();
    c.restore();
  };
  distant(31, SECOND_W * 0.14, 0.9, 1.6, 0.35);
  distant(57, SECOND_W * 0.86, 0.75, 1.4, 1.9);
  distant(93, SECOND_W * 0.72, 0.6, 1.2, 3.4);

  // ── pre-strike charge in the air ─────────────────────────────────────
  if (build > 0 && dt < 0) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = build * 0.42;
    const cg = c.createRadialGradient(SECOND_W * 0.52, SECOND_H * 0.34, 20, SECOND_W * 0.52, SECOND_H * 0.34, 560);
    cg.addColorStop(0, 'rgba(150,200,255,0.34)');
    cg.addColorStop(1, 'rgba(90,140,220,0)');
    c.fillStyle = cg;
    c.fillRect(0, 0, SECOND_W, SECOND_H);
    c.restore();
  }

  // ── the main channel: drawn once, jittered in time, never re-seeded ───
  {
    const R = rng(7);
    const pts = [];
    let x = SECOND_W * 0.525;
    let y = -30;
    pts.push([x, y]);
    while (y < SECOND_H * 0.80) {
      x += (R() - 0.5) * 120 + (SECOND_W * 0.525 - x) * 0.05;
      y += 40 + R() * 40;
      pts.push([x, y]);
    }
    const branches = [];
    for (let b = 0; b < 7; b++) {
      const si = 3 + Math.floor(R() * (pts.length - 8));
      let bx = pts[si][0];
      let by = pts[si][1];
      const dir = R() > 0.5 ? 1 : -1;
      const bp = [[bx, by]];
      for (let k = 0; k < 5; k++) {
        bx += dir * (24 + R() * 44);
        by += 30 + R() * 34;
        bp.push([bx, by]);
      }
      branches.push(bp);
    }

    const jitter = dt < 0.5 ? 1 : 0;
    const Rj = rng(1000 + Math.floor(Math.max(0, tLocal) * 60));
    const jx = () => (jitter ? (Rj() - 0.5) * 9 : 0);

    // ground impact flare first, so the channel has somewhere to land
    const gx = pts[pts.length - 1][0];
    const gy = SECOND_H * 0.80;

    if (dt > -0.06) {
      c.save();
      c.globalCompositeOperation = 'screen';
      // wide bloom
      const bloom = c.createLinearGradient(SECOND_W * 0.525, 0, SECOND_W * 0.525, gy);
      bloom.addColorStop(0, 'rgba(120,180,255,0.10)');
      bloom.addColorStop(1, 'rgba(180,215,255,0.05)');
      c.fillStyle = bloom;
      c.fillRect(SECOND_W * 0.525 - 260, 0, 520, gy);
      c.restore();

      const draw = (list, lw, alpha, col, blur) => {
        c.save();
        c.strokeStyle = col;
        c.globalAlpha = alpha;
        c.lineWidth = lw;
        c.lineJoin = 'round';
        c.lineCap = 'round';
        c.shadowColor = col;
        c.shadowBlur = blur;
        c.beginPath();
        c.moveTo(list[0][0] + jx(), list[0][1]);
        for (let i = 1; i < list.length; i++) c.lineTo(list[i][0] + jx(), list[i][1]);
        c.stroke();
        c.restore();
      };
      draw(pts, 18, 0.20, '#7FB6FF', 60);
      draw(pts, 7, 0.95, '#DCEBFF', 30);
      draw(pts, 2.6, 1.0, '#FFFFFF', 12);
      for (const bp of branches) {
        draw(bp, 4, 0.30, '#9CCBFF', 26);
        draw(bp, 1.8, 0.65, '#E8F3FF', 10);
      }
      // impact glow on the horizon
      c.save();
      c.globalCompositeOperation = 'screen';
      const ig = c.createRadialGradient(gx, gy, 4, gx, gy, 260);
      ig.addColorStop(0, 'rgba(210,235,255,0.55)');
      ig.addColorStop(0.4, 'rgba(130,180,255,0.18)');
      ig.addColorStop(1, 'rgba(90,150,240,0)');
      c.fillStyle = ig;
      c.beginPath(); c.arc(gx, gy, 260, 0, TAU); c.fill();
      c.restore();
    }
  }

  // ── horizon: a low city under the storm, wet streets reflecting ────────
  const hz = SECOND_H * 0.80;
  c.save();
  const ground = c.createLinearGradient(0, hz, 0, SECOND_H);
  ground.addColorStop(0, 'rgba(6,12,20,0.94)');
  ground.addColorStop(1, 'rgba(2,5,9,0.99)');
  c.fillStyle = ground;
  c.beginPath();
  c.moveTo(0, SECOND_H);
  c.lineTo(0, hz + 14);
  for (let x = 0; x <= SECOND_W; x += 24) {
    c.lineTo(x, hz + 10 - Math.sin(x * 0.007) * 9 - Math.sin(x * 0.021) * 4);
  }
  c.lineTo(SECOND_W, SECOND_H);
  c.closePath();
  c.fill();
  c.restore();

  // skyline: blocks with lit windows, silhouetted against the storm
  c.save();
  const SR = rng(4242);
  for (let i = 0; i < 26; i++) {
    const bw = 40 + SR() * 96;
    const bx = (i / 26) * (SECOND_W + 200) - 100 + SR() * 30;
    const bh = 40 + Math.pow(SR(), 1.6) * 190;
    const by = hz + 10 - bh;
    c.fillStyle = `rgba(${8 + SR() * 6 | 0},${14 + SR() * 8 | 0},${22 + SR() * 10 | 0},0.98)`;
    c.fillRect(bx, by, bw, bh + 40);
    // windows
    for (let wy = by + 10; wy < hz + 30; wy += 16) {
      for (let wx = bx + 8; wx < bx + bw - 10; wx += 14) {
        const on = SR();
        if (on > 0.72) {
          const warm = on > 0.90;
          c.fillStyle = warm ? `rgba(255,196,110,${0.55 + flash * 0.4})` : `rgba(150,200,235,${0.22 + flash * 0.4})`;
          c.fillRect(wx, wy, 6, 8);
        }
      }
    }
  }
  c.restore();

  // wet reflection of the bolt on the ground band
  c.save();
  c.globalCompositeOperation = 'screen';
  const reflX = SECOND_W * 0.525;
  const refl = c.createRadialGradient(reflX, hz + 6, 4, reflX, hz + 6, 320);
  refl.addColorStop(0, `rgba(170,208,255,${0.22 + flash * 0.55})`);
  refl.addColorStop(0.45, `rgba(110,165,235,${0.07 + flash * 0.20})`);
  refl.addColorStop(1, 'rgba(60,110,190,0)');
  c.fillStyle = refl;
  c.fillRect(0, hz + 2, SECOND_W, SECOND_H - hz - 2);
  c.restore();

  // full-frame flash
  if (flash > 0.01) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = flash * 0.55;
    c.fillStyle = '#BBD8FF';
    c.fillRect(0, 0, SECOND_W, SECOND_H);
    c.restore();
  }

  // ── rain: three depth layers, nearest fastest and brightest ────────────
  c.save();
  c.lineCap = 'round';
  for (let layer = 0; layer < 3; layer++) {
    const speed = 900 + layer * 900;
    const len = 18 + layer * 26;
    const alpha = 0.10 + layer * 0.09;
    c.strokeStyle = `rgba(178,214,245,${alpha})`;
    c.lineWidth = 1 + layer * 0.7;
    c.beginPath();
    const count = 170 - layer * 30;
    for (let i = 0; i < count; i++) {
      const rx = ((i * 977 + layer * 311) % (SECOND_W + 200)) - 100;
      const ry = ((i * 613 + layer * 197 + tLocal * speed) % (SECOND_H + 300)) - 150;
      c.moveTo(rx, ry);
      c.lineTo(rx - len * 0.30, ry + len);
    }
    c.stroke();
  }
  c.restore();

  // ── read-out: 30,000 K vs the Sun ─────────────────────────────────────
  const hp = seg(tLocal, 1.6, 2.4);
  if (hp > 0) {
    c.save();
    c.globalAlpha = easeOut(hp);
    c.textAlign = 'left';
    c.font = '700 23px monospace';
    c.fillStyle = '#8FD3E8';
    c.fillText('BOLT CHANNEL TEMPERATURE', 96, SECOND_H * 0.175);
    c.font = '900 124px sans-serif';
    const hg2 = c.createLinearGradient(0, SECOND_H * 0.175 + 24, 0, SECOND_H * 0.175 + 128);
    hg2.addColorStop(0, '#FFFFFF');
    hg2.addColorStop(0.6, '#FFF3E2');
    hg2.addColorStop(1, '#FFC79A');
    c.fillStyle = hg2;
    c.fillText('30,000 K', 92, SECOND_H * 0.175 + 126);
    c.font = '600 28px sans-serif';
    c.fillStyle = 'rgba(226,238,250,0.78)';
    c.fillText('five times the surface of the Sun', 96, SECOND_H * 0.175 + 174);

    // comparison: Sun vs bolt, as stacked bars
    const bx = 96;
    const by = SECOND_H * 0.175 + 214;
    const bw = 430;
    c.font = '700 16px monospace';
    c.fillStyle = 'rgba(200,225,245,0.55)';
    c.fillText('SUN SURFACE', bx, by - 8);
    c.fillStyle = 'rgba(255,196,110,0.30)';
    c.fillRect(bx, by, bw * 0.2, 10);
    c.fillStyle = 'rgba(255,214,140,0.9)';
    c.fillRect(bx, by, bw * 0.2 * easeOut(hp), 10);
    c.fillStyle = '#FF7A3C';
    c.fillText('BOLT CHANNEL', bx, by + 44);
    c.fillStyle = 'rgba(255,122,60,0.28)';
    c.fillRect(bx, by + 52, bw, 10);
    c.fillStyle = '#FF7A3C';
    c.fillRect(bx, by + 52, bw * easeOut(hp), 10);
    c.restore();
  }

  // ── the 100-per-second counter, ticking ──────────────────────────────
  const cp = seg(tLocal, 2.9, 3.5);
  if (cp > 0) {
    const n = Math.round(100 * easeOut(cp) * (0.6 + 0.4 * clamp(tLocal / 3.5)));
    c.save();
    c.globalAlpha = easeOut(cp);
    c.textAlign = 'right';
    c.font = '700 23px monospace';
    c.fillStyle = '#8FD3E8';
    c.fillText('STRIKES / SECOND ON EARTH', SECOND_W - 96, SECOND_H * 0.175);
    c.font = '900 156px sans-serif';
    c.fillStyle = '#FFFFFF';
    c.shadowColor = 'rgba(143,211,232,0.55)';
    c.shadowBlur = 30;
    c.fillText(String(n).padStart(3, '0'), SECOND_W - 96, SECOND_H * 0.175 + 138);
    c.shadowBlur = 0;
    c.font = '600 20px monospace';
    c.fillStyle = 'rgba(143,211,232,0.55)';
    c.fillText('≈ 8 million every day', SECOND_W - 96, SECOND_H * 0.175 + 178);
    c.restore();
  }

  chip(c, 'W2', 'STORM', '#8FD3E8');
}
const easp = (p) => clamp(p);

// ═══════════════════════════════════════════════════════════════════════════
// W3 — ANATOMY (heart)
// ═══════════════════════════════════════════════════════════════════════════
function sceneHeart(c, tLocal) {
  const bg = c.createRadialGradient(SECOND_W * 0.46, SECOND_H * 0.44, 80, SECOND_W * 0.5, SECOND_H * 0.5, SECOND_W * 0.76);
  bg.addColorStop(0, '#1B0A11');
  bg.addColorStop(0.55, '#100609');
  bg.addColorStop(1, '#060307');
  c.fillStyle = bg;
  c.fillRect(0, 0, SECOND_W, SECOND_H);

  // clinical grid
  c.save();
  c.strokeStyle = 'rgba(255,180,180,0.05)';
  c.lineWidth = 1;
  for (let x = 0; x < SECOND_W; x += 80) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, SECOND_H); c.stroke(); }
  for (let y = 0; y < SECOND_H; y += 80) { c.beginPath(); c.moveTo(0, y); c.lineTo(SECOND_W, y); c.stroke(); }
  // crosshair axes
  c.strokeStyle = 'rgba(255,150,140,0.10)';
  c.beginPath(); c.moveTo(0, SECOND_H * 0.46); c.lineTo(SECOND_W, SECOND_H * 0.46); c.stroke();
  c.beginPath(); c.moveTo(SECOND_W * 0.36, 0); c.lineTo(SECOND_W * 0.36, SECOND_H); c.stroke();
  c.restore();

  const beatPhase = tLocal % 1.0;
  const kick = Math.exp(-beatPhase * 8.0);

  const cx = SECOND_W * 0.36;
  const cy = SECOND_H * 0.46;
  const cxScale = 0.92 * (1 + kick * 0.030);

  // ── anatomical heart ────────────────────────────────────────────────────
  c.save();
  c.translate(cx, cy);
  c.scale(cxScale, cxScale);
  c.rotate(-0.10);

  // ambient occlusion under the organ
  const ao = c.createRadialGradient(0, 40, 60, 0, 40, 400);
  ao.addColorStop(0, 'rgba(0,0,0,0.55)');
  ao.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = ao;
  c.beginPath(); c.ellipse(0, 40, 400, 400, 0, 0, TAU); c.fill();

  // great vessels behind the muscle
  c.save();
  c.lineCap = 'round';
  // aortic arch
  const aortaGrad = c.createLinearGradient(-180, -420, 180, -180);
  aortaGrad.addColorStop(0, '#8E2032');
  aortaGrad.addColorStop(0.45, '#B8404C');
  aortaGrad.addColorStop(1, '#6B1626');
  c.strokeStyle = aortaGrad;
  c.lineWidth = 62;
  c.beginPath();
  c.moveTo(-34, -196);
  c.bezierCurveTo(-40, -330, -170, -392, -196, -300);
  c.stroke();
  // branches off the arch
  c.lineWidth = 20;
  c.strokeStyle = '#7E1B2C';
  for (const [dx, dy] of [[-58, -420], [-104, -430], [-150, -412]]) {
    c.beginPath();
    c.moveTo(dx + 40, -352);
    c.quadraticCurveTo(dx + 10, dy, dx - 6, dy - 26);
    c.stroke();
  }
  // pulmonary trunk
  c.strokeStyle = '#8A3444';
  c.lineWidth = 48;
  c.beginPath();
  c.moveTo(52, -170);
  c.bezierCurveTo(96, -286, 40, -348, 62, -400);
  c.stroke();
  // vena cava
  c.strokeStyle = '#5E2A48';
  c.lineWidth = 44;
  c.beginPath();
  c.moveTo(-140, -150);
  c.bezierCurveTo(-176, -270, -150, -330, -128, -372);
  c.stroke();
  c.restore();

  // ventricular mass — two lobes, right larger, with form shading
  const mass = c.createRadialGradient(-70, -140, 40, 10, -20, 420);
  mass.addColorStop(0, '#C4535C');
  mass.addColorStop(0.30, '#A02B3A');
  mass.addColorStop(0.66, '#6E1524');
  mass.addColorStop(1, '#3A0812');
  c.fillStyle = mass;
  c.beginPath();
  c.moveTo(-18, -206);
  c.bezierCurveTo(96, -262, 214, -170, 208, -26);
  c.bezierCurveTo(202, 132, 126, 250, 12, 300);
  c.bezierCurveTo(-64, 250, -152, 168, -186, 44);
  c.bezierCurveTo(-222, -92, -150, -186, -18, -206);
  c.closePath();
  c.fill();

  // the interventricular groove — this is the read that makes it anatomical
  c.save();
  c.strokeStyle = 'rgba(60,4,12,0.55)';
  c.lineWidth = 16;
  c.beginPath();
  c.moveTo(6, -196);
  c.bezierCurveTo(46, -96, 40, 96, 12, 298);
  c.stroke();
  c.strokeStyle = 'rgba(255,180,170,0.14)';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-2, -196);
  c.bezierCurveTo(36, -96, 30, 96, 2, 296);
  c.stroke();
  c.restore();

  // atrial cap / auricle
  c.save();
  const aur = c.createLinearGradient(-200, -250, 60, -150);
  aur.addColorStop(0, '#B04150');
  aur.addColorStop(1, '#7A1B2B');
  c.fillStyle = aur;
  c.beginPath();
  c.moveTo(-168, -170);
  c.bezierCurveTo(-190, -268, -70, -300, 10, -252);
  c.bezierCurveTo(-40, -196, -110, -166, -168, -170);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(255,170,160,0.22)';
  c.lineWidth = 2.5;
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.moveTo(-160 + i * 34, -196 - i * 6);
    c.quadraticCurveTo(-146 + i * 34, -230 - i * 6, -120 + i * 34, -238 - i * 6);
    c.stroke();
  }
  c.restore();

  // coronary arteries crawling over the surface
  const coronary = (path, w, seed) => {
    const Rr = rng(seed);
    c.save();
    c.lineWidth = w;
    c.lineCap = 'round';
    const g = c.createLinearGradient(-180, -200, 180, 280);
    g.addColorStop(0, 'rgba(255,206,140,0.85)');
    g.addColorStop(0.5, 'rgba(224,120,86,0.75)');
    g.addColorStop(1, 'rgba(180,60,60,0.5)');
    c.strokeStyle = g;
    c.beginPath();
    path(c);
    c.stroke();
    // little branches
    c.lineWidth = Math.max(1.6, w * 0.42);
    for (let i = 0; i < 9; i++) {
      const bx = -150 + Rr() * 300;
      const by = -150 + Rr() * 380;
      c.beginPath();
      c.moveTo(bx, by);
      c.quadraticCurveTo(bx + 24 + Rr() * 30, by + 20 + Rr() * 30, bx + 40 + Rr() * 40, by + 46 + Rr() * 40);
      c.stroke();
    }
    c.restore();
  };
  coronary((cc) => {
    cc.moveTo(-6, -204);
    cc.bezierCurveTo(-70, -150, -120, -40, -104, 96);
    cc.bezierCurveTo(-96, 176, -50, 232, -8, 268);
  }, 9, 77);
  coronary((cc) => {
    cc.moveTo(24, -196);
    cc.bezierCurveTo(96, -150, 168, -60, 158, 52);
    cc.bezierCurveTo(150, 142, 96, 206, 40, 250);
  }, 8, 88);
  coronary((cc) => {
    cc.moveTo(-130, -60);
    cc.bezierCurveTo(-186, 6, -196, 96, -150, 168);
  }, 6, 99);

  // fat / serous sheen on the upper right
  c.save();
  c.globalCompositeOperation = 'screen';
  const sheen = c.createRadialGradient(60, -150, 10, 60, -150, 220);
  sheen.addColorStop(0, 'rgba(255,214,200,0.22)');
  sheen.addColorStop(1, 'rgba(255,200,190,0)');
  c.fillStyle = sheen;
  c.beginPath();
  c.ellipse(30, -140, 200, 150, 0.3, 0, TAU);
  c.fill();
  c.restore();

  // systolic pulse ring
  const ringR = lerp(230, 620, clamp(beatPhase));
  c.save();
  c.globalAlpha = 0.30 * (1 - clamp(beatPhase));
  c.strokeStyle = '#FF6A5A';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(0, 20, ringR, 0, TAU);
  c.stroke();
  c.globalAlpha = 0.16 * (1 - clamp(beatPhase));
  c.lineWidth = 22;
  c.beginPath();
  c.arc(0, 20, ringR + 16, 0, TAU);
  c.stroke();
  c.restore();

  c.restore();

  // ── ECG trace ──────────────────────────────────────────────────────────
  c.save();
  const baseY = SECOND_H * 0.845;
  // graticule under the trace
  c.strokeStyle = 'rgba(255,110,120,0.10)';
  c.lineWidth = 1;
  for (let x = 0; x < SECOND_W; x += 40) { c.beginPath(); c.moveTo(x, baseY - 90); c.lineTo(x, baseY + 60); c.stroke(); }
  for (let y = baseY - 90; y < baseY + 60; y += 30) { c.beginPath(); c.moveTo(0, y); c.lineTo(SECOND_W, y); c.stroke(); }

  c.strokeStyle = '#FF5E6E';
  c.lineWidth = 3.4;
  c.shadowColor = '#FF5E6E';
  c.shadowBlur = 14;
  c.beginPath();
  for (let x = 0; x < SECOND_W; x += 2) {
    const tt = tLocal + (x / SECOND_W) * 2.6;
    const ph = ((tt % 1.0) + 1) % 1.0;
    let y = 0;
    if (ph > 0.20 && ph < 0.25) y = -16;
    else if (ph > 0.25 && ph < 0.28) y = -8;
    else if (ph > 0.28 && ph < 0.305) y = 22 * Math.sin((ph - 0.28) / 0.025 * Math.PI);
    else if (ph > 0.305 && ph < 0.335) y = -168 * Math.sin((ph - 0.305) / 0.03 * Math.PI);
    else if (ph > 0.335 && ph < 0.365) y = 46 * Math.sin((ph - 0.335) / 0.03 * Math.PI);
    else if (ph > 0.52 && ph < 0.70) y = -30 * Math.sin((ph - 0.52) / 0.18 * Math.PI);
    if (x === 0) c.moveTo(x, baseY + y);
    else c.lineTo(x, baseY + y);
  }
  c.stroke();
  // sweeping scan head
  const headX = ((tLocal * 0.38) % 1) * SECOND_W;
  c.shadowBlur = 26;
  c.strokeStyle = 'rgba(255,190,180,0.95)';
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(headX, baseY - 100); c.lineTo(headX, baseY + 70); c.stroke();
  c.restore();

  // ── read-out ───────────────────────────────────────────────────────────
  const p = seg(tLocal, 0.5, 1.3);
  if (p > 0) {
    c.save();
    c.globalAlpha = easeOut(p);
    c.textAlign = 'left';
    c.font = '700 24px monospace';
    c.fillStyle = '#FF9A8E';
    c.fillText('STROKE VOLUME', SECOND_W * 0.68, SECOND_H * 0.235);
    c.font = '900 100px sans-serif';
    c.fillStyle = '#FFF0EC';
    c.fillText('70 ml', SECOND_W * 0.68 - 6, SECOND_H * 0.235 + 96);
    c.font = '700 22px monospace';
    c.fillStyle = 'rgba(255,154,142,0.85)';
    c.fillText('PER BEAT', SECOND_W * 0.68, SECOND_H * 0.235 + 138);

    // heartbeat counter: beats elapsed on screen
    const beats = Math.max(1, Math.floor(tLocal));
    c.font = '700 24px monospace';
    c.fillStyle = '#FF9A8E';
    c.fillText('BEATS / MINUTE', SECOND_W * 0.68, SECOND_H * 0.235 + 208);
    c.font = '900 132px sans-serif';
    c.fillStyle = '#FFFFFF';
    c.fillText('60', SECOND_W * 0.68 - 6, SECOND_H * 0.235 + 340);
    c.font = '700 22px monospace';
    c.fillStyle = 'rgba(255,154,142,0.85)';
    c.fillText(`${beats} BEAT${beats > 1 ? 'S' : ''} SINCE CUT`, SECOND_W * 0.68, SECOND_H * 0.235 + 382);
    c.restore();
  }

  chip(c, 'W3', 'ANATOMY', '#FF7A6A');
}

// ═══════════════════════════════════════════════════════════════════════════
// W4 — MACRO NATURE (hummingbird)
// ═══════════════════════════════════════════════════════════════════════════
function sceneHummingbird(c, tLocal) {
  const bg = c.createLinearGradient(0, 0, SECOND_W, SECOND_H);
  bg.addColorStop(0, '#0E2A1B');
  bg.addColorStop(0.45, '#0A1F14');
  bg.addColorStop(1, '#050D09');
  c.fillStyle = bg;
  c.fillRect(0, 0, SECOND_W, SECOND_H);

  // macro backlight: a hot spot behind the bird, everything else falls off
  c.save();
  c.globalCompositeOperation = 'screen';
  const bl = c.createRadialGradient(SECOND_W * 0.58, SECOND_H * 0.30, 30, SECOND_W * 0.58, SECOND_H * 0.30, SECOND_W * 0.55);
  bl.addColorStop(0, 'rgba(255,226,150,0.16)');
  bl.addColorStop(0.4, 'rgba(120,200,150,0.07)');
  bl.addColorStop(1, 'rgba(40,90,70,0)');
  c.fillStyle = bl;
  c.fillRect(0, 0, SECOND_W, SECOND_H);
  c.restore();

  // out-of-focus bokeh discs (shallow DOF)
  const R = rng(31);
  for (let i = 0; i < 34; i++) {
    const bx = R() * SECOND_W;
    const by = R() * SECOND_H * 0.9;
    const br = 24 + Math.pow(R(), 2) * 150;
    const warm = R() > 0.45;
    const grd = c.createRadialGradient(bx, by, br * 0.55, bx, by, br);
    const col = warm ? '255,206,120' : '120,235,175';
    grd.addColorStop(0, `rgba(${col},0.028)`);
    grd.addColorStop(0.72, `rgba(${col},0.085)`);
    grd.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = grd;
    c.beginPath(); c.arc(bx, by, br, 0, TAU); c.fill();
  }

  // ── flower: tubular corolla, in focus, right of frame ──────────────────
  const fx = SECOND_W * 0.705;
  const fy = SECOND_H * 0.455;
  c.save();
  // stem
  const stemG = c.createLinearGradient(fx, fy, fx - 60, SECOND_H);
  stemG.addColorStop(0, '#2C7A4B');
  stemG.addColorStop(1, '#0E3524');
  c.strokeStyle = stemG;
  c.lineWidth = 15;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(fx + 30, fy + 10);
  c.bezierCurveTo(fx + 40, SECOND_H * 0.66, fx + 10, SECOND_H * 0.8, fx - 40, SECOND_H + 40);
  c.stroke();
  // corolla tube
  const tube = c.createLinearGradient(fx, fy - 60, fx, fy + 80);
  tube.addColorStop(0, '#E2563C');
  tube.addColorStop(0.5, '#B02F26');
  tube.addColorStop(1, '#6E1717');
  c.fillStyle = tube;
  c.beginPath();
  c.moveTo(fx - 6, fy - 52);
  c.bezierCurveTo(fx + 60, fy - 40, fx + 80, fy + 46, fx + 18, fy + 66);
  c.bezierCurveTo(fx - 40, fy + 76, fx - 44, fy - 30, fx - 6, fy - 52);
  c.closePath();
  c.fill();
  // corolla mouth + throat shadow
  c.fillStyle = '#5A0F12';
  c.beginPath();
  c.ellipse(fx - 2, fy - 52, 26, 14, -0.22, 0, TAU);
  c.fill();
  // petals flaring back
  for (const [ang, len] of [[-2.5, 86], [-1.9, 74], [-3.1, 66]]) {
    c.save();
    c.translate(fx - 4, fy - 50);
    c.rotate(ang);
    const pg = c.createLinearGradient(0, 0, len, 0);
    pg.addColorStop(0, 'rgba(226,86,60,0.95)');
    pg.addColorStop(1, 'rgba(150,36,32,0.15)');
    c.fillStyle = pg;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(len * 0.55, -22, len, 4);
    c.quadraticCurveTo(len * 0.5, 22, 0, 0);
    c.fill();
    c.restore();
  }
  // anthers + pollen
  for (let i = 0; i < 5; i++) {
    const a = -2.9 + i * 0.28;
    c.strokeStyle = 'rgba(255,236,190,0.75)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(fx - 4, fy - 50);
    c.lineTo(fx - 4 + Math.cos(a) * 62, fy - 50 + Math.sin(a) * 62);
    c.stroke();
    c.fillStyle = '#FFD86A';
    c.beginPath();
    c.arc(fx - 4 + Math.cos(a) * 62, fy - 50 + Math.sin(a) * 62, 4.2, 0, TAU);
    c.fill();
  }
  c.restore();

  // ── the bird: hovering, facing the flower ─────────────────────────────
  const bx = SECOND_W * 0.415;
  const by = SECOND_H * 0.435 + Math.sin(tLocal * TAU * 0.85) * 10;
  const tilt = Math.sin(tLocal * TAU * 0.42) * 0.045;

  c.save();
  c.translate(bx, by);
  c.rotate(tilt);

  // wing beat: 50 Hz, so at 30 fps we see a strobing smear, never a still wing
  // → a translucent figure-8 envelope + 3 phase-shifted ghosts
  c.save();
  c.globalCompositeOperation = 'screen';
  const ghost = (phase, alpha, scale) => {
    const sw = Math.sin(phase * TAU) * 1.15;
    c.save();
    c.globalAlpha = alpha;
    c.scale(scale, scale);
    c.rotate(sw * 0.42);
    const wg = c.createLinearGradient(0, 0, 0, -230);
    wg.addColorStop(0, 'rgba(190,255,232,0.30)');
    wg.addColorStop(0.55, 'rgba(150,240,210,0.16)');
    wg.addColorStop(1, 'rgba(140,235,205,0.02)');
    c.fillStyle = wg;
    c.beginPath();
    c.moveTo(-26, -18);
    c.bezierCurveTo(-84, -120, -66, -222, -18, -244);
    c.bezierCurveTo(36, -232, 64, -150, 34, -60);
    c.bezierCurveTo(22, -34, 0, -22, -26, -18);
    c.closePath();
    c.fill();
    // leading-edge vein
    c.strokeStyle = 'rgba(220,255,245,0.22)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-24, -20);
    c.bezierCurveTo(-70, -120, -58, -210, -16, -240);
    c.stroke();
    c.restore();
  };
  ghost(0.00, 0.55, 1.0);
  ghost(0.33, 0.40, 0.94);
  ghost(0.66, 0.32, 1.06);
  ghost(0.15, 0.22, 1.14);
  // outer blur envelope
  const env = c.createRadialGradient(-6, -140, 20, -6, -140, 190);
  env.addColorStop(0, 'rgba(170,250,220,0.10)');
  env.addColorStop(1, 'rgba(150,240,210,0)');
  c.fillStyle = env;
  c.beginPath(); c.ellipse(-6, -140, 190, 210, 0, 0, TAU); c.fill();
  c.restore();

  // tail
  c.save();
  const tailG = c.createLinearGradient(-60, 30, -250, 120);
  tailG.addColorStop(0, '#175A3C');
  tailG.addColorStop(1, '#0A2A1D');
  c.fillStyle = tailG;
  c.beginPath();
  c.moveTo(-58, 18);
  c.bezierCurveTo(-150, 34, -230, 74, -252, 116);
  c.bezierCurveTo(-176, 116, -96, 96, -30, 62);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(150,235,200,0.18)';
  c.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-52, 26 + i * 8);
    c.lineTo(-236 + i * 10, 100 + i * 6);
    c.stroke();
  }
  c.restore();

  // body — breast lit, belly in shadow
  const bodyG = c.createRadialGradient(30, -30, 10, 4, 6, 130);
  bodyG.addColorStop(0, '#4FBE85');
  bodyG.addColorStop(0.45, '#2B8A5C');
  bodyG.addColorStop(0.8, '#14563A');
  bodyG.addColorStop(1, '#092A1C');
  c.fillStyle = bodyG;
  c.beginPath();
  c.ellipse(0, 6, 104, 80, -0.20, 0, TAU);
  c.fill();

  // dorsal feather barbs
  c.save();
  c.globalAlpha = 0.22;
  c.strokeStyle = '#BFF7DC';
  c.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) {
    c.beginPath();
    c.moveTo(-70 + i * 12, -46 + i * 6);
    c.quadraticCurveTo(-40 + i * 12, -12 + i * 6, -10 + i * 12, 6 + i * 4);
    c.stroke();
  }
  c.restore();

  // gorget — iridescent throat, magenta→gold→green depending on angle
  const gc = Math.sin(tLocal * 1.9) * 0.5 + 0.5;
  c.save();
  const gor = c.createRadialGradient(66, -34, 6, 66, -34, 92);
  gor.addColorStop(0, `rgba(${255},${120 + gc * 80},${190 - gc * 60},0.98)`);
  gor.addColorStop(0.35, `rgba(${200 + gc * 40},${50 + gc * 90},${140 - gc * 40},0.92)`);
  gor.addColorStop(0.75, 'rgba(60,20,70,0.55)');
  gor.addColorStop(1, 'rgba(40,10,50,0)');
  c.fillStyle = gor;
  c.beginPath();
  c.ellipse(64, -30, 78, 62, -0.28, 0, TAU);
  c.fill();
  // feather scale texture on the gorget
  c.globalAlpha = 0.20;
  c.strokeStyle = '#FFE6F6';
  c.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 4; j++) {
      c.beginPath();
      c.arc(34 + i * 15, -56 + j * 16 + i * 2, 7, 0, Math.PI);
      c.stroke();
    }
  }
  c.restore();

  // head
  const headG = c.createRadialGradient(96, -92, 6, 96, -80, 66);
  headG.addColorStop(0, '#57C68D');
  headG.addColorStop(0.6, '#2A7E55');
  headG.addColorStop(1, '#123B28');
  c.fillStyle = headG;
  c.beginPath();
  c.ellipse(92, -78, 60, 52, -0.16, 0, TAU);
  c.fill();

  // bill — long, needle-thin, slightly decurved
  c.save();
  c.strokeStyle = '#0A0F0D';
  c.lineWidth = 9;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(140, -74);
  c.quadraticCurveTo(210, -66, 268, -46);
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.16)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(146, -78);
  c.quadraticCurveTo(212, -71, 266, -52);
  c.stroke();
  c.restore();

  // eye — with catchlight and a bare skin ring
  c.fillStyle = 'rgba(240,240,235,0.22)';
  c.beginPath(); c.arc(112, -94, 15, 0, TAU); c.fill();
  c.fillStyle = '#050807';
  c.beginPath(); c.arc(114, -95, 10, 0, TAU); c.fill();
  c.fillStyle = '#FFFFFF';
  c.beginPath(); c.arc(117, -99, 3.6, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.beginPath(); c.arc(110, -90, 1.8, 0, TAU); c.fill();

  // feet tucked
  c.strokeStyle = '#0D1B14';
  c.lineWidth = 4;
  c.beginPath(); c.moveTo(-16, 74); c.quadraticCurveTo(-6, 96, 14, 100); c.stroke();

  c.restore();

  // foreground blurred leaf: sells the macro lens
  c.save();
  c.filter = 'blur(14px)';
  c.fillStyle = 'rgba(10,40,26,0.92)';
  c.beginPath();
  c.moveTo(-120, SECOND_H + 120);
  c.bezierCurveTo(120, SECOND_H * 0.80, 380, SECOND_H * 0.86, 520, SECOND_H + 140);
  c.closePath();
  c.fill();
  c.restore();

  // drifting pollen mote
  const pt = (tLocal * 0.16) % 1;
  c.save();
  c.globalAlpha = Math.sin(pt * Math.PI) * 0.7;
  c.globalCompositeOperation = 'screen';
  c.fillStyle = '#FFE9A8';
  c.beginPath();
  c.arc(SECOND_W * 0.28 + pt * 380, SECOND_H * 0.62 - pt * 240, 3.4, 0, TAU);
  c.fill();
  c.restore();

  // ── read-out + wingbeat ticker ────────────────────────────────────────
  const tp = seg(tLocal, 0.5, 1.3);
  if (tp > 0) {
    c.save();
    c.globalAlpha = easeOut(tp);
    c.textAlign = 'left';
    c.font = '700 24px monospace';
    c.fillStyle = '#8FE9C8';
    c.fillText('WINGBEATS / SECOND', 96, 128);
    c.font = '900 112px sans-serif';
    c.fillStyle = '#EFFFF7';
    c.fillText('50', 90, 232);
    c.font = '600 26px sans-serif';
    c.fillStyle = 'rgba(180,255,230,0.72)';
    c.fillText('faster than the eye can resolve', 96, 272);

    const lit = Math.round(clamp((tLocal - 1.2) / 1.4) * 50);
    for (let i = 0; i < 50; i++) {
      const on = i < lit;
      c.fillStyle = on ? '#8FE9C8' : 'rgba(143,233,200,0.18)';
      c.fillRect(96 + i * 9.4, 300, 5.4, on ? 40 : 18);
    }

    // beat clock
    c.font = '700 22px monospace';
    c.fillStyle = 'rgba(143,233,200,0.75)';
    const beatNo = Math.floor(tLocal * 50);
    c.fillText(`BEAT ${String(beatNo).padStart(5, '0')} · 20 ms EACH`, 96, 372);
    c.restore();
  }

  chip(c, 'W4', 'MACRO NATURE', '#8FE9C8');
}

// ═══════════════════════════════════════════════════════════════════════════
// W5 — LIGHT (physics)
// ═══════════════════════════════════════════════════════════════════════════
function sceneLight(c, tLocal) {
  // deep space backdrop
  const bg = c.createLinearGradient(0, 0, 0, SECOND_H);
  bg.addColorStop(0, '#02040A');
  bg.addColorStop(0.55, '#04070E');
  bg.addColorStop(1, '#010306');
  c.fillStyle = bg;
  c.fillRect(0, 0, SECOND_W, SECOND_H);

  const R = rng(1234);
  for (let i = 0; i < 260; i++) {
    const sx = R() * SECOND_W;
    const sy = R() * SECOND_H * 0.72;
    const a = 0.12 + Math.pow(R(), 2) * 0.7;
    const sz = R() > 0.94 ? 2.6 : 1.6;
    c.fillStyle = `rgba(220,235,255,${a.toFixed(2)})`;
    c.fillRect(sx, sy, sz, sz);
  }

  // ── Earth, large, low in frame ─────────────────────────────────────────
  const ex = SECOND_W * 0.54;
  const ey = SECOND_H * 1.30;
  const er = SECOND_H * 0.94;

  const earth = c.createRadialGradient(ex - er * 0.34, ey - er * 0.66, er * 0.10, ex, ey, er);
  earth.addColorStop(0, '#12476B');
  earth.addColorStop(0.26, '#0B2E46');
  earth.addColorStop(0.56, '#061A2A');
  earth.addColorStop(0.82, '#030C14');
  earth.addColorStop(1, '#01060B');
  c.fillStyle = earth;
  c.beginPath(); c.arc(ex, ey, er, 0, TAU); c.fill();

  // continents: soft dark landmasses so the globe reads as Earth
  c.save();
  c.beginPath(); c.arc(ex, ey, er, 0, TAU); c.clip();
  const landR = rng(555);
  for (let i = 0; i < 16; i++) {
    const bx = ex - er + landR() * er * 2;
    const by = ey - er + landR() * er * 1.05;
    const rr = 50 + landR() * 120;
    c.fillStyle = `rgba(${20 + landR() * 12 | 0},${46 + landR() * 20 | 0},${36 + landR() * 14 | 0},0.42)`;
    for (let j = 0; j < 5; j++) {
      c.beginPath();
      c.ellipse(
        bx + (landR() - 0.5) * rr * 1.6,
        by + (landR() - 0.5) * rr * 0.9,
        rr * (0.45 + landR() * 0.5),
        rr * (0.22 + landR() * 0.4),
        landR() * TAU, 0, TAU
      );
      c.fill();
    }
  }
  // cloud bands: thin horizontal streaks, following the latitude curve
  for (let band = 0; band < 11; band++) {
    const by = ey - er * 0.94 + (band / 10) * er * 0.90 + (landR() - 0.5) * 26;
    for (let i = 0; i < 22; i++) {
      const bx = ex - er * 1.1 + landR() * er * 2.2;
      const w = 50 + landR() * 170;
      c.fillStyle = `rgba(220,238,255,${(0.022 + landR() * 0.038).toFixed(3)})`;
      c.beginPath();
      c.ellipse(bx, by + (landR() - 0.5) * 34, w * 0.55, 4 + landR() * 7, 0, 0, TAU);
      c.fill();
    }
  }
  c.restore();

  // atmosphere: a thick, saturated limb
  c.save();
  c.globalCompositeOperation = 'screen';
  // ring only — filling the disc with the rim gradient washes the globe out
  const atmo = c.createRadialGradient(ex, ey, er * 0.99, ex, ey, er + 130);
  atmo.addColorStop(0, 'rgba(150,215,255,0.62)');
  atmo.addColorStop(0.16, 'rgba(90,170,255,0.26)');
  atmo.addColorStop(0.55, 'rgba(70,150,255,0.07)');
  atmo.addColorStop(1, 'rgba(60,140,255,0)');
  c.fillStyle = atmo;
  c.beginPath();
  c.arc(ex, ey, er + 130, 0, TAU);
  c.arc(ex, ey, er * 0.995, 0, TAU, true);
  c.fill('evenodd');
  c.strokeStyle = 'rgba(190,235,255,0.75)';
  c.lineWidth = 2.4;
  c.beginPath(); c.arc(ex, ey, er, 0, TAU); c.stroke();
  c.restore();

  // sunlit crescent on the upper-left limb
  c.save();
  c.beginPath(); c.arc(ex, ey, er, 0, TAU); c.clip();
  c.globalCompositeOperation = 'screen';
  const lit = c.createRadialGradient(ex - er * 0.75, ey - er * 0.95, er * 0.2, ex - er * 0.55, ey - er * 0.85, er * 1.15);
  lit.addColorStop(0, 'rgba(190,235,255,0.11)');
  lit.addColorStop(0.55, 'rgba(110,190,255,0.035)');
  lit.addColorStop(1, 'rgba(80,160,255,0)');
  c.fillStyle = lit;
  c.fillRect(ex - er, ey - er, er * 2, er * 2);
  c.restore();

  // ── the beam: 7.5 wraps, each on its own radius so the count reads ─────
  const travel = clamp(tLocal / 5.0);
  const wraps = 7.5;
  const baseA = -Math.PI * 0.92;
  const span = TAU * 1.0;

  c.save();
  c.globalCompositeOperation = 'screen';
  // drawn as short segments so the ramp in brightness is unambiguous
  for (let k = 0; k < Math.ceil(wraps); k++) {
    const prog = clamp(travel * wraps - k);
    if (prog <= 0) continue;
    const radius = er + 18 + k * 38;
    const a0 = baseA + k * 0.05;
    const full = k === Math.floor(wraps) ? (wraps % 1 || 1) : 1;
    const sweep = span * full * prog;
    const steps = 96;
    for (let i = 0; i < steps; i++) {
      const u0 = (i / steps) * sweep;
      const u1 = ((i + 1) / steps) * sweep;
      const fade = 0.18 + 0.82 * Math.pow(i / steps, 2.2);
      c.strokeStyle = `rgba(255,${Math.round(214 + 30 * (i / steps))},${Math.round(140 + 90 * (i / steps))},${(0.10 + 0.52 * fade).toFixed(3)})`;
      c.lineWidth = 3.2 + 2.4 * (i / steps);
      c.lineCap = 'butt';
      c.beginPath();
      c.arc(ex, ey, radius, a0 + u0, a0 + u1 + 0.004, false);
      c.stroke();
    }
    // the pass's own halo
    c.globalAlpha = 0.16;
    c.strokeStyle = 'rgba(255,214,150,1)';
    c.lineWidth = 11;
    c.beginPath();
    c.arc(ex, ey, radius, a0, a0 + sweep, false);
    c.stroke();
    c.globalAlpha = 1;
    // pass number, parked at the arc's apex where there is always room
    const la = a0 + span * 0.5;
    const lxp = ex + Math.cos(la) * radius;
    const lyp = ey + Math.sin(la) * radius;
    if (lxp > 40 && lxp < SECOND_W - 40 && lyp > 30) {
      c.save();
      c.globalAlpha = clamp(prog * 1.4) * 0.75;
      c.fillStyle = 'rgba(255,236,196,0.9)';
      c.font = '700 17px monospace';
      c.textAlign = 'center';
      c.fillText(String(k + 1), lxp, lyp - 12);
      c.restore();
    }
  }
  c.restore();

  // leading photon: travelling on the outermost lit radius, comet-shaped
  const totalProg = travel * wraps;
  const headK = Math.min(Math.floor(wraps) - (totalProg % 1 < 0.001 ? 1 : 0), Math.floor(totalProg));
  const headRadius = er + 18 + Math.max(0, headK) * 38;
  const headA = baseA + Math.floor(headK) * 0.05 + span * clamp(totalProg - Math.floor(totalProg));
  const hx = ex + Math.cos(headA) * headRadius;
  const hy = ey + Math.sin(headA) * headRadius;
  c.save();
  c.globalCompositeOperation = 'screen';
  const hg = c.createRadialGradient(hx, hy, 0, hx, hy, 96);
  hg.addColorStop(0, 'rgba(255,255,252,1)');
  hg.addColorStop(0.14, 'rgba(255,246,208,0.9)');
  hg.addColorStop(0.42, 'rgba(255,214,120,0.32)');
  hg.addColorStop(1, 'rgba(255,190,90,0)');
  c.fillStyle = hg;
  c.beginPath(); c.arc(hx, hy, 96, 0, TAU); c.fill();
  // streak behind the photon, tangent to the arc
  c.strokeStyle = 'rgba(255,248,220,0.85)';
  c.lineWidth = 3.2;
  c.shadowColor = '#FFE9A8';
  c.shadowBlur = 22;
  c.beginPath();
  c.arc(ex, ey, headRadius, headA - 0.16, headA);
  c.stroke();
  c.restore();

  // ── spectrum strip: the same second, decomposed ───────────────────────
  const sp = seg(tLocal, 2.2, 3.2);
  if (sp > 0) {
    c.save();
    const e = easeOut(sp);
    c.globalAlpha = e;
    const y = 96;
    const x0 = 110;
    const wmax = SECOND_W - 220;
    const stops = ['#FF3B30', '#FF9F0A', '#FFD60A', '#32D74B', '#64D2FF', '#0A84FF', '#BF5AF2'];
    const g = c.createLinearGradient(x0, 0, x0 + wmax, 0);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    c.fillStyle = g;
    c.fillRect(x0, y, wmax * e, 4);
    // tick marks at each band boundary
    for (let i = 0; i <= 7; i++) {
      const tx = x0 + (wmax / 7) * i;
      c.fillStyle = 'rgba(220,235,250,0.35)';
      c.fillRect(tx, y - 6, 1, 16);
    }
    c.font = '600 15px monospace';
    c.fillStyle = 'rgba(200,225,245,0.5)';
    c.fillText('SAME SECOND · VISIBLE SPECTRUM', x0, y - 18);
    c.restore();
  }

  // ── read-out ─────────────────────────────────────────────────────────
  const p = seg(tLocal, 1.1, 2.0);
  if (p > 0) {
    c.save();
    c.globalAlpha = easeOut(p);
    c.textAlign = 'left';
    c.font = '700 22px monospace';
    c.fillStyle = '#FFDE9A';
    c.fillText('DISTANCE TRAVELLED / SECOND', 110, 190);
    c.font = '900 104px sans-serif';
    const numGrad = c.createLinearGradient(0, 210, 0, 300);
    numGrad.addColorStop(0, '#FFFFFF');
    numGrad.addColorStop(1, '#FFE7B4');
    c.fillStyle = numGrad;
    c.fillText('299,792 km', 106, 300);
    c.font = '600 25px sans-serif';
    c.fillStyle = 'rgba(255,240,205,0.68)';
    c.fillText('7.5 × around the Earth', 110, 340);
    c.restore();
  }

  // wipe counter: which pass we are on
  const pass = Math.min(7, Math.max(1, Math.ceil(travel * wraps)));
  c.save();
  c.textAlign = 'right';
  c.font = '700 20px monospace';
  c.fillStyle = 'rgba(255,225,170,0.55)';
  c.fillText(`PASS ${pass} / 7.5`, SECOND_W - 110, 190);
  c.font = '600 17px monospace';
  c.fillStyle = 'rgba(255,225,170,0.32)';
  c.fillText('c = 299,792,458 m/s', SECOND_W - 110, 218);
  c.restore();

  chip(c, 'W5', 'LIGHT', '#FFE08A');
}

// ═══════════════════════════════════════════════════════════════════════════
// W6 — ORBITAL MATH
// ═══════════════════════════════════════════════════════════════════════════
function sceneOrbit(c, tLocal) {
  const bg = c.createRadialGradient(SECOND_W * 0.42, SECOND_H * 0.5, 60, SECOND_W * 0.42, SECOND_H * 0.5, SECOND_W * 0.8);
  bg.addColorStop(0, '#0A1620');
  bg.addColorStop(0.6, '#060E15');
  bg.addColorStop(1, '#03060A');
  c.fillStyle = bg;
  c.fillRect(0, 0, SECOND_W, SECOND_H);

  // engineering paper: two diagonal lattice families
  c.save();
  c.strokeStyle = 'rgba(120,230,200,0.045)';
  c.lineWidth = 1;
  for (let x = -SECOND_H; x < SECOND_W; x += 64) {
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x + SECOND_H, SECOND_H); c.stroke();
  }
  for (let x = 0; x < SECOND_W + SECOND_H; x += 64) {
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x - SECOND_H, SECOND_H); c.stroke();
  }
  c.restore();

  const cx = SECOND_W * 0.395;
  const cy = SECOND_H * 0.505;
  const rx = 520;
  const ry = 232;
  const rot = -0.16;

  // orbital plane: a soft ellipse wash to give the diagram depth
  c.save();
  c.translate(cx, cy);
  c.rotate(rot);
  const plane = c.createRadialGradient(0, 0, 40, 0, 0, rx);
  plane.addColorStop(0, 'rgba(120,230,200,0.10)');
  plane.addColorStop(0.7, 'rgba(80,180,190,0.035)');
  plane.addColorStop(1, 'rgba(40,120,140,0)');
  c.fillStyle = plane;
  c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.fill();
  c.restore();

  // sun at the focus, not the centre
  const sunX = cx + Math.cos(rot) * rx * 0.16 - Math.sin(rot) * 0;
  const sunY = cy + Math.sin(rot) * rx * 0.16;
  c.save();
  c.globalCompositeOperation = 'screen';
  const flare = c.createRadialGradient(sunX, sunY, 4, sunX, sunY, 210);
  flare.addColorStop(0, 'rgba(255,250,228,1)');
  flare.addColorStop(0.10, 'rgba(255,214,120,0.85)');
  flare.addColorStop(0.32, 'rgba(255,168,60,0.24)');
  flare.addColorStop(1, 'rgba(255,150,40,0)');
  c.fillStyle = flare;
  c.beginPath(); c.arc(sunX, sunY, 210, 0, TAU); c.fill();
  // rays
  c.globalAlpha = 0.16;
  c.strokeStyle = '#FFD98A';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + tLocal * 0.1;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(sunX + Math.cos(a) * 55, sunY + Math.sin(a) * 55);
    c.lineTo(sunX + Math.cos(a) * (110 + 40 * ((i % 2) ? 1 : 0.5)), sunY + Math.sin(a) * (110 + 40 * ((i % 2) ? 1 : 0.5)));
    c.stroke();
  }
  c.restore();

  // orbit path
  c.save();
  c.translate(cx, cy);
  c.rotate(rot);
  c.strokeStyle = 'rgba(150,245,215,0.62)';
  c.lineWidth = 2.4;
  c.setLineDash([10, 12]);
  c.lineDashOffset = -tLocal * 26;
  c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.stroke();
  c.setLineDash([]);
  c.restore();

  // motion: one second of the orbit, greatly slowed
  const u = 0.16 + clamp(tLocal / 5.6) * 0.4;
  const ang = u * TAU;
  const px = cx + Math.cos(rot) * Math.cos(ang) * rx - Math.sin(rot) * Math.sin(ang) * ry;
  const py = cy + Math.sin(rot) * Math.cos(ang) * rx + Math.cos(rot) * Math.sin(ang) * ry;

  // trail: the chord swept this second
  c.save();
  c.lineCap = 'round';
  for (let k = 0; k < 40; k++) {
    const uu = u - k * 0.0022;
    const aa = uu * TAU;
    const tx = cx + Math.cos(rot) * Math.cos(aa) * rx - Math.sin(rot) * Math.sin(aa) * ry;
    const ty = cy + Math.sin(rot) * Math.cos(aa) * rx + Math.cos(rot) * Math.sin(aa) * ry;
    c.globalAlpha = (1 - k / 40) * 0.7;
    c.strokeStyle = 'rgba(140,255,216,0.9)';
    c.lineWidth = 4.5 * (1 - k / 48);
    c.beginPath();
    c.moveTo(tx, ty);
    const ab = aa - 0.0022 * TAU;
    c.lineTo(
      cx + Math.cos(rot) * Math.cos(ab) * rx - Math.sin(rot) * Math.sin(ab) * ry,
      cy + Math.sin(rot) * Math.cos(ab) * rx + Math.cos(rot) * Math.sin(ab) * ry
    );
    c.stroke();
  }
  c.restore();

  // planet — terminator lit from the sun
  const dxs = sunX - px;
  const dys = sunY - py;
  const dl = Math.hypot(dxs, dys) || 1;
  c.save();
  const pg = c.createRadialGradient(px + (dxs / dl) * 16, py + (dys / dl) * 16, 3, px, py, 42);
  pg.addColorStop(0, '#8FE4FF');
  pg.addColorStop(0.42, '#2E8FC8');
  pg.addColorStop(0.78, '#123E63');
  pg.addColorStop(1, '#05121F');
  c.fillStyle = pg;
  c.beginPath(); c.arc(px, py, 40, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(150,230,255,0.35)';
  c.lineWidth = 1.4;
  c.beginPath(); c.arc(px, py, 40, 0, TAU); c.stroke();
  // atmosphere lip
  c.globalCompositeOperation = 'screen';
  c.strokeStyle = 'rgba(120,210,255,0.28)';
  c.lineWidth = 7;
  c.beginPath(); c.arc(px, py, 44, 0, TAU); c.stroke();
  c.restore();

  // velocity vector, tangent to the arc and annotated
  const vp = easeOut(seg(tLocal, 0.55, 1.45));
  if (vp > 0) {
    const tx = -Math.sin(ang) * rx;
    const ty = Math.cos(ang) * ry;
    const tl = Math.hypot(tx, ty) || 1;
    const vx = (Math.cos(rot) * (tx / tl) - Math.sin(rot) * (ty / tl)) * 210 * vp;
    const vy = (Math.sin(rot) * (tx / tl) + Math.cos(rot) * (ty / tl)) * 210 * vp;
    c.save();
    c.strokeStyle = '#8CFFD8';
    c.lineWidth = 3;
    c.shadowColor = '#8CFFD8';
    c.shadowBlur = 14;
    c.beginPath(); c.moveTo(px, py); c.lineTo(px + vx, py + vy); c.stroke();
    const nrm = Math.hypot(vx, vy) || 1;
    const ux = vx / nrm;
    const uy = vy / nrm;
    c.beginPath();
    c.moveTo(px + vx, py + vy);
    c.lineTo(px + vx - ux * 22 - uy * 11, py + vy - uy * 22 + ux * 11);
    c.lineTo(px + vx - ux * 22 + uy * 11, py + vy - uy * 22 - ux * 11);
    c.closePath();
    c.fillStyle = '#8CFFD8';
    c.fill();
    c.restore();

    if (vp > 0.8) {
      c.save();
      c.globalAlpha = (vp - 0.8) / 0.2;
      c.font = '700 24px monospace';
      c.fillStyle = '#8CFFD8';
      c.fillText('v', px + vx * 0.62 + 14, py + vy * 0.62 - 14);
      c.restore();
    }
  }

  // ── the derivation panel, right side ─────────────────────────────────
  const fp = seg(tLocal, 1.5, 2.5);
  if (fp > 0) {
    const x0 = SECOND_W * 0.635;
    const y0 = SECOND_H * 0.185;
    c.save();
    c.globalAlpha = easeOut(fp);
    // rule line
    c.strokeStyle = 'rgba(140,255,216,0.35)';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(x0, y0 - 26); c.lineTo(x0 + 520 * easeOut(fp), y0 - 26); c.stroke();

    c.textAlign = 'left';
    c.font = '700 22px monospace';
    c.fillStyle = '#8CFFD8';
    c.fillText('ORBITAL VELOCITY', x0, y0);

    const typed = 'v = 29.78 km/s';
    const shown = typed.slice(0, Math.floor(typed.length * clamp((tLocal - 1.8) / 1.2)));
    c.font = '600 66px monospace';
    c.fillStyle = '#EAFBF4';
    c.fillText(shown, x0 - 4, y0 + 74);

    c.font = '600 26px sans-serif';
    c.fillStyle = 'rgba(210,250,238,0.72)';
    c.fillText('Earth around the sun', x0, y0 + 120);

    // per-second arithmetic
    const ap = seg(tLocal, 3.0, 4.0);
    if (ap > 0) {
      c.globalAlpha = easeOut(ap);
      c.font = '700 20px monospace';
      c.fillStyle = 'rgba(140,255,216,0.75)';
      c.fillText('ONE SECOND →', x0, y0 + 195);
      c.font = '700 74px sans-serif';
      c.fillStyle = '#FFFFFF';
      c.fillText('29.78 km', x0 - 4, y0 + 268);
      c.font = '600 22px monospace';
      c.fillStyle = 'rgba(210,250,238,0.6)';
      c.fillText('≈ 30 km · every second · no felt motion', x0, y0 + 308);
    }
    c.restore();
  }

  // scale bar: 30 km against the orbit
  const sp = seg(tLocal, 4.4, 5.2);
  if (sp > 0) {
    c.save();
    c.globalAlpha = easeOut(sp) * 0.9;
    const sx = 120;
    const sy = SECOND_H * 0.84;
    c.strokeStyle = 'rgba(140,255,216,0.6)';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 180, sy); c.stroke();
    c.beginPath(); c.moveTo(sx, sy - 8); c.lineTo(sx, sy + 8); c.stroke();
    c.beginPath(); c.moveTo(sx + 180, sy - 8); c.lineTo(sx + 180, sy + 8); c.stroke();
    c.font = '600 20px monospace';
    c.fillStyle = 'rgba(200,250,240,0.7)';
    c.fillText('30 km', sx + 62, sy - 18);
    c.fillStyle = 'rgba(200,250,240,0.42)';
    c.fillText('orbit = 940,000,000 km', sx, sy + 34);
    c.restore();
  }

  chip(c, 'W6', 'ORBITAL MATH', '#8CFFD8');
}

// ═══════════════════════════════════════════════════════════════════════════
// W7 — SKY FINALE
// ═══════════════════════════════════════════════════════════════════════════
function sceneSky(c, tLocal) {
  const sunX = SECOND_W * 0.575;
  const sunY = SECOND_H * 0.735;

  // ── sky: deep zenith → hot horizon ────────────────────────────────────
  const sky = c.createLinearGradient(0, 0, 0, SECOND_H);
  sky.addColorStop(0.00, '#0A1533');
  sky.addColorStop(0.24, '#1B2C58');
  sky.addColorStop(0.44, '#40406F');
  sky.addColorStop(0.60, '#7C5570');
  sky.addColorStop(0.72, '#C77A63');
  sky.addColorStop(0.82, '#F0A163');
  sky.addColorStop(0.92, '#FFCF8A');
  sky.addColorStop(1.00, '#FFE3B0');
  c.fillStyle = sky;
  c.fillRect(0, 0, SECOND_W, SECOND_H);

  // zenith stars fading into the light
  const SR = rng(808);
  c.save();
  for (let i = 0; i < 150; i++) {
    const sx = SR() * SECOND_W;
    const sy = Math.pow(SR(), 1.7) * SECOND_H * 0.40;
    const a = (0.5 - sy / (SECOND_H * 0.9)) * (0.3 + SR() * 0.7);
    if (a <= 0) continue;
    c.fillStyle = `rgba(210,225,255,${a.toFixed(3)})`;
    c.fillRect(sx, sy, 1.7, 1.7);
  }
  c.restore();

  // sun disc + layered bloom
  c.save();
  c.globalCompositeOperation = 'screen';
  const bloom = c.createRadialGradient(sunX, sunY, 6, sunX, sunY, SECOND_W * 0.62);
  bloom.addColorStop(0, 'rgba(255,250,224,0.98)');
  bloom.addColorStop(0.06, 'rgba(255,232,178,0.72)');
  bloom.addColorStop(0.20, 'rgba(255,186,120,0.30)');
  bloom.addColorStop(0.55, 'rgba(255,150,96,0.10)');
  bloom.addColorStop(1, 'rgba(255,130,90,0)');
  c.fillStyle = bloom;
  c.fillRect(0, 0, SECOND_W, SECOND_H);
  // sun disc
  const disc = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, 62);
  disc.addColorStop(0, 'rgba(255,255,246,1)');
  disc.addColorStop(0.55, 'rgba(255,242,206,0.96)');
  disc.addColorStop(1, 'rgba(255,214,150,0)');
  c.fillStyle = disc;
  c.beginPath(); c.arc(sunX, sunY, 62, 0, TAU); c.fill();
  c.restore();

  // ── cumulonimbus towers: three depths, underlit by the sun ────────────
  const tower = (baseY, count, spread, scale, alpha, warm, drift) => {
    const R = rng(Math.round(baseY * 13 + count));
    for (let i = 0; i < count; i++) {
      const bx = ((i * (SECOND_W / count) + R() * spread + tLocal * drift) % (SECOND_W + 600)) - 300;
      const by = baseY - R() * 90 * scale;
      const bw = (140 + R() * 210) * scale;
      const bh = (70 + R() * 120) * scale;
      // lit edge (sun side) and shadow core
      const g = c.createLinearGradient(bx - bw * 0.4, by - bh, bx + bw * 0.6, by + bh);
      g.addColorStop(0, warm ? `rgba(255,222,182,${alpha * 0.95})` : `rgba(150,146,180,${alpha * 0.8})`);
      g.addColorStop(0.45, warm ? `rgba(244,176,132,${alpha * 0.6})` : `rgba(112,110,150,${alpha * 0.5})`);
      g.addColorStop(1, warm ? `rgba(186,120,116,${alpha * 0.12})` : `rgba(78,76,116,${alpha * 0.16})`);
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(bx, by, bw, bh, 0, 0, TAU);
      c.fill();
      // puffy crown, with a hot rim on the sun side of each lobe
      const lobes = [
        [bx - bw * 0.28, by - bh * 0.42, bw * 0.46, bh * 0.62],
        [bx + bw * 0.34, by - bh * 0.30, bw * 0.40, bh * 0.55],
      ];
      for (const [lx, ly, lw, lh] of lobes) {
        c.beginPath();
        c.ellipse(lx, ly, lw, lh, 0, 0, TAU);
        c.fill();
      }
      if (warm) {
        c.save();
        c.globalAlpha = alpha * 0.55;
        c.strokeStyle = 'rgba(255,240,208,0.9)';
        c.lineWidth = 2.2 * scale;
        c.beginPath();
        c.ellipse(bx - bw * 0.28, by - bh * 0.42, bw * 0.46, bh * 0.62, 0, -2.4, -0.5);
        c.stroke();
        c.restore();
      }
    }
  };
  c.save();
  tower(SECOND_H * 0.70, 9, 260, 1.55, 0.52, false, 5);
  tower(SECOND_H * 0.765, 11, 220, 1.15, 0.66, true, 9);
  tower(SECOND_H * 0.815, 13, 180, 0.85, 0.82, true, 14);
  c.restore();

  // godrays fanning out of the sun
  c.save();
  c.globalCompositeOperation = 'screen';
  const rays = 15;
  c.filter = 'blur(6px)';
  for (let i = 0; i < rays; i++) {
    const a = -Math.PI * 0.97 + (i / (rays - 1)) * Math.PI * 0.94;
    const len = 1200;
    const spread = 0.010 + ((i % 3) === 0 ? 0.012 : 0.004);
    const g = c.createLinearGradient(sunX, sunY, sunX + Math.cos(a) * len, sunY + Math.sin(a) * len);
    g.addColorStop(0, 'rgba(255,236,192,0.16)');
    g.addColorStop(0.30, 'rgba(255,212,156,0.05)');
    g.addColorStop(1, 'rgba(255,190,140,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(sunX, sunY);
    c.lineTo(sunX + Math.cos(a - spread) * len, sunY + Math.sin(a - spread) * len);
    c.lineTo(sunX + Math.cos(a + spread) * len, sunY + Math.sin(a + spread) * len);
    c.closePath();
    c.fill();
  }
  c.restore();

  // anamorphic streak + ghosts
  c.save();
  c.globalCompositeOperation = 'screen';
  const streak = c.createLinearGradient(sunX - 780, 0, sunX + 780, 0);
  streak.addColorStop(0, 'rgba(150,205,255,0)');
  streak.addColorStop(0.34, 'rgba(186,220,255,0.22)');
  streak.addColorStop(0.5, 'rgba(226,240,255,0.60)');
  streak.addColorStop(0.66, 'rgba(186,220,255,0.22)');
  streak.addColorStop(1, 'rgba(150,205,255,0)');
  c.fillStyle = streak;
  c.fillRect(sunX - 780, sunY - 2.5, 1560, 5);
  for (const [k, rad, col] of [[0.36, 22, '134,239,172'], [0.68, 44, '253,186,116'], [1.12, 62, '147,197,253'], [1.5, 34, '196,181,253']]) {
    c.fillStyle = `rgba(${col},0.07)`;
    c.beginPath();
    c.arc(lerp(sunX, SECOND_W * 0.30, k), lerp(sunY, SECOND_H * 0.42, k), rad, 0, TAU);
    c.fill();
  }
  c.restore();

  // ── ground: a rise, dark, with a thin sun-catching rim ────────────────
  const ridge = (x) => SECOND_H * 0.874 - Math.sin(x * 0.0026) * 26 - Math.sin(x * 0.0087 + 1.1) * 11;
  c.save();
  const gr = c.createLinearGradient(0, SECOND_H * 0.84, 0, SECOND_H);
  gr.addColorStop(0, 'rgba(24,20,34,0.97)');
  gr.addColorStop(1, 'rgba(8,7,14,1)');
  c.fillStyle = gr;
  c.beginPath();
  c.moveTo(0, SECOND_H);
  c.lineTo(0, ridge(0));
  for (let x = 0; x <= SECOND_W; x += 12) c.lineTo(x, ridge(x));
  c.lineTo(SECOND_W, SECOND_H);
  c.closePath();
  c.fill();
  // rim light along the crest
  c.globalCompositeOperation = 'screen';
  c.strokeStyle = 'rgba(255,206,150,0.42)';
  c.lineWidth = 2;
  c.beginPath();
  for (let x = 0; x <= SECOND_W; x += 12) {
    if (x === 0) c.moveTo(x, ridge(x));
    else c.lineTo(x, ridge(x));
  }
  c.stroke();
  c.restore();

  // ── the figure: small, turned slightly to the light ──────────────────
  const fx = SECOND_W * 0.272;
  const fy = ridge(fx);
  const bob = Math.sin(tLocal * 0.85) * 1.8;
  c.save();
  c.translate(fx, fy + bob);
  c.scale(0.86, 0.86);
  c.filter = 'blur(0.6px)'; // aerial perspective: nothing is perfectly sharp here

  const ink = '#0A0912';
  c.fillStyle = ink;
  c.strokeStyle = ink;
  c.lineCap = 'round';

  // legs: slight contrapposto, one knee soft
  c.lineWidth = 13;
  c.beginPath();
  c.moveTo(-9, -66);
  c.quadraticCurveTo(-11, -34, -12, -2);
  c.stroke();
  c.beginPath();
  c.moveTo(8, -66);
  c.quadraticCurveTo(12, -36, 15, -2);
  c.stroke();
  // boots
  c.lineWidth = 8;
  c.beginPath(); c.moveTo(-16, -3); c.lineTo(-4, -3); c.stroke();
  c.beginPath(); c.moveTo(11, -3); c.lineTo(22, -3); c.stroke();

  // coat: tapered hem, wider shoulders, gently leaning back
  c.beginPath();
  c.moveTo(-23, -132);
  c.quadraticCurveTo(-15, -128, -2, -127);
  c.quadraticCurveTo(12, -128, 22, -133);
  c.bezierCurveTo(29, -120, 27, -100, 26, -84);
  c.quadraticCurveTo(30, -72, 24, -62);
  c.lineTo(-21, -64);
  c.quadraticCurveTo(-27, -74, -25, -86);
  c.bezierCurveTo(-26, -102, -29, -120, -23, -132);
  c.closePath();
  c.fill();

  // arms: left hangs, right slightly out (weight on the far leg)
  c.lineWidth = 10;
  c.beginPath();
  c.moveTo(-21, -126);
  c.quadraticCurveTo(-30, -104, -28, -78);
  c.stroke();
  c.beginPath();
  c.moveTo(20, -127);
  c.quadraticCurveTo(31, -108, 30, -84);
  c.stroke();

  // neck, jaw lifted a hair — the figure is looking up
  c.fillRect(-5, -145, 11, 16);
  c.beginPath();
  c.ellipse(2, -158, 13.5, 16, -0.12, 0, TAU);
  c.fill();
  // hair mass / silhouette break
  c.beginPath();
  c.ellipse(0, -163, 14, 12, -0.2, 0, Math.PI);
  c.fill();

  // rim light on the sun side (right) + a whisper of back-glow
  c.save();
  c.globalCompositeOperation = 'screen';
  c.filter = 'none';
  c.strokeStyle = 'rgba(255,206,150,0.95)';
  c.lineWidth = 2.2;
  c.beginPath();
  c.ellipse(2, -158, 13.5, 16, -0.12, -1.30, 0.62);
  c.stroke();
  c.beginPath();
  c.moveTo(22, -132);
  c.bezierCurveTo(29, -120, 27, -100, 26, -84);
  c.quadraticCurveTo(30, -72, 24, -62);
  c.stroke();
  c.lineWidth = 1.5;
  c.strokeStyle = 'rgba(255,198,142,0.45)';
  c.beginPath();
  c.moveTo(31, -106);
  c.quadraticCurveTo(33, -94, 30, -84);
  c.stroke();
  // faint bounce light from the ground on the hem
  c.strokeStyle = 'rgba(255,184,120,0.28)';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(-18, -64);
  c.lineTo(22, -63);
  c.stroke();
  c.restore();
  c.restore();

  // ground shadow under the figure
  // ground shadow under the figure
  c.save();
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath();
  c.ellipse(fx, fy + 3, 30, 5, 0, 0, TAU);
  c.fill();
  c.restore();

  // ── final badge ──────────────────────────────────────────────────────
  if (tLocal >= 4.6) {
    const bp = backOut(clamp((tLocal - 4.6) / 0.6), 1.3);
    c.save();
    c.globalAlpha = clamp((tLocal - 4.6) / 0.4);
    c.translate(SECOND_W / 2, SECOND_H * 0.155);
    c.scale(bp, bp);
    c.fillStyle = 'rgba(10,14,24,0.80)';
    c.beginPath();
    c.roundRect(-512, -56, 1024, 112, 56);
    c.fill();
    const bo = c.createLinearGradient(-512, 0, 512, 0);
    bo.addColorStop(0, 'rgba(255,231,180,0.15)');
    bo.addColorStop(0.5, 'rgba(255,236,196,0.9)');
    bo.addColorStop(1, 'rgba(255,231,180,0.15)');
    c.strokeStyle = bo;
    c.lineWidth = 2;
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '800 33px sans-serif';
    c.fillStyle = '#FFF7E6';
    c.letterSpacing = '2px';
    c.fillText('ONE SECOND · SEVEN WORLDS · PURE CODE', 0, -13);
    c.letterSpacing = '0px';
    c.font = '700 18px monospace';
    c.fillStyle = '#8FD3E8';
    c.fillText('STORM · HEART · WING · LIGHT · ORBIT · SKY', 0, 25);
    c.restore();
  }

  // end fade
  if (tLocal > 9.4) {
    c.save();
    c.fillStyle = `rgba(0,0,0,${clamp((tLocal - 9.4) / 0.9) * 0.9})`;
    c.fillRect(0, 0, SECOND_W, SECOND_H);
    c.restore();
  }

  chip(c, 'W7', 'SKY FINALE', '#FFD79B');
}

// ═══════════════════════════════════════════════════════════════════════════
// TRANSITIONS — six signatures, one per cut
// ═══════════════════════════════════════════════════════════════════════════

// 1. Impact shatter: frame cracks into shards, next world shows through
// Every transition is a *motion* turn: the outgoing world accelerates and
// blurs out, the incoming world pushes in. Geometry wipes alone read as cheap
// lens wipes at 1080p, so each one keeps a physical action attached to it.

// 1. Shatter: the frame cracks on a real impact and falls away in glass.
export function transitionShatter(c, a, b, p) {
  const { width: W, height: H } = c.canvas;
  const e = easeInOut(p);
  const R = rng(4242);
  const cols = 9;
  const rows = 5;
  const shards = [];
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const x = (k / cols) * W;
      const y = (r / rows) * H;
      shards.push({
        x, y,
        w: W / cols + 2, h: H / rows + 2,
        dx: (x + W / cols / 2 - W / 2) * (0.5 + R() * 0.8),
        dy: (y + H / rows / 2 - H / 2) * (0.45 + R() * 0.7) + 60 * R(),
        rot: (R() - 0.5) * 1.2,
        tint: 0.18 + R() * 0.5,
        delay: R() * 0.18,
      });
    }
  }
  // incoming world pushes in behind the glass
  const zb = 1 + e * 0.1;
  c.save();
  c.translate(W / 2, H / 2); c.scale(zb, zb); c.translate(-W / 2, -H / 2);
  c.drawImage(b, 0, 0);
  c.restore();

  // the plate itself only survives as the shards below; by 45% it is gone

  // glass panes fly toward camera
  c.save();
  for (const sh of shards) {
    const t = clamp((p - sh.delay) / (1 - sh.delay + 0.001));
    if (t <= 0) continue;
    const te = Math.pow(t, 1.5);
    const sc = 1 + te * 0.45;
    const w = sh.w * sc;
    const h = sh.h * sc;
    const cx = sh.x + sh.w / 2 + sh.dx * te * 0.85 + (R() - 0.5) * 8;
    const cy = sh.y + sh.h / 2 + sh.dy * te * 0.85 + te * te * 140;
    c.save();
    c.globalAlpha = clamp(1.35 - te);
    c.translate(cx, cy);
    c.rotate(sh.rot * (0.35 + te * 0.9));
    c.beginPath();
    c.moveTo(-w / 2, -h / 2);
    c.lineTo(w / 2 + 12 * R(), -h / 2);
    c.lineTo(w / 2, h / 2 + 8 * R());
    c.lineTo(-w / 2 - 10, h / 2);
    c.closePath();
    c.clip();
    c.drawImage(a, sh.x - sh.w / 2 - 4, sh.y - sh.h / 2 - 4);
    // tint the pane so it separates from the incoming world behind it
    c.fillStyle = `rgba(6,10,18,${(sh.tint * 0.6 + te * 0.35).toFixed(3)})`;
    c.fillRect(-w / 2 - 20, -h / 2 - 20, w + 40, h + 40);
    c.restore();
    // glass edge catch
    c.save();
    c.globalAlpha = clamp(1.15 - te) * 0.85;
    c.strokeStyle = 'rgba(226,245,255,0.95)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(cx - w * 0.34, cy - h * 0.40);
    c.lineTo(cx + w * 0.30, cy + h * 0.26);
    c.stroke();
    c.restore();
  }
  c.restore();

  // impact flash + cracked rays on the first beat
  if (p < 0.42) {
    const f = 1 - p / 0.42;
    c.save();
    c.globalCompositeOperation = 'screen';
    const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.55);
    g.addColorStop(0, `rgba(225,242,255,${0.55 * f})`);
    g.addColorStop(0.45, `rgba(150,205,255,${0.18 * f})`);
    g.addColorStop(1, 'rgba(120,190,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.restore();
  }
}

// 2. Pulse: a heartbeat kicks the frame, and the new world expands from the beat.
export function transitionPulse(c, a, b, p) {
  const { width: W, height: H } = c.canvas;
  const kick = p < 0.34 ? Math.sin((p / 0.34) * Math.PI) : 0;
  const push = easeInOut(seg(p, 0.18, 1));

  c.save();
  c.translate(W / 2, H / 2);
  const za = 1 + push * 0.9 + kick * 0.06;
  c.scale(za, za);
  c.translate(-W / 2, -H / 2);
  c.globalAlpha = 1 - push;
  c.filter = push > 0.05 ? `blur(${Math.round(push * 12)}px)` : 'none';
  c.drawImage(a, 0, 0);
  c.restore();

  // circular iris out of the systolic point
  const cx = W * 0.42;
  const cy = H * 0.46;
  const rad = (push * push * 0.6 + kick * 0.16) * W * 1.2;
  c.save();
  c.beginPath();
  c.arc(cx, cy, Math.max(1, rad), 0, TAU);
  c.clip();
  c.translate(cx, cy); c.scale(1.06, 1.06); c.translate(-cx, -cy);
  c.drawImage(b, 0, 0);
  c.restore();

  // pulse ring + ECG after-image on the expanding edge
  c.save();
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 3; i++) {
    const rr = rad * (1 - i * 0.14);
    if (rr < 2) continue;
    c.strokeStyle = `rgba(255,120,108,${(1 - push) * 0.5 * (1 - i * 0.3)})`;
    c.lineWidth = 4 - i;
    c.beginPath();
    c.arc(cx, cy, rr, 0, TAU);
    c.stroke();
  }
  if (p < 0.5) {
    c.globalAlpha = (1 - p / 0.5) * 0.8;
    c.strokeStyle = 'rgba(255,150,140,0.9)';
    c.lineWidth = 5;
    c.shadowColor = '#FF6A5A';
    c.shadowBlur = 26;
    const by = H * 0.55;
    c.beginPath();
    c.moveTo(cx - 300, by);
    c.lineTo(cx - 90, by);
    c.lineTo(cx - 50, by - 70);
    c.lineTo(cx, by - 330);
    c.lineTo(cx + 55, by + 110);
    c.lineTo(cx + 100, by);
    c.lineTo(cx + 320, by);
    c.stroke();
  }
  c.restore();
}

// 3. Feather: a wing sweeps the world aside, the new one slides in on wind.
export function transitionFeather(c, a, b, p) {
  const { width: W, height: H } = c.canvas;
  const e = easeInOut(p);
  const R = rng(9090);

  c.fillStyle = '#050E0A';
  c.fillRect(0, 0, W, H);

  // B enters from the right on a fast slide, settling
  const bx = (1 - e) * W * 1.02;
  c.save();
  c.filter = e < 0.85 ? `blur(${Math.round((1 - e) * 7)}px)` : 'none';
  c.drawImage(b, bx, 0);
  c.restore();

  // A exits left, accelerating, with a wing-shaped leading edge
  const ax = -e * W * 1.06;
  const edge = W + ax;
  c.save();
  c.beginPath();
  c.moveTo(-100, 0);
  c.lineTo(edge, 0);
  for (let y = 0; y <= H; y += 18) {
    const wob = Math.sin(y * 0.017 + p * 3.2) * 30 + Math.sin(y * 0.005 + 1) * 46;
    c.lineTo(edge + wob - 40, y);
  }
  c.lineTo(-100, H);
  c.closePath();
  c.clip();
  c.filter = p > 0.25 ? `blur(${Math.round((p - 0.25) * 9)}px)` : 'none';
  c.drawImage(a, ax, 0);
  c.restore();

  // plume: feather barbs dragged along the leading edge
  c.save();
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 26; i++) {
    const y = (i / 25) * H;
    const len = 120 + R() * 320 * (1 - Math.abs(y / H - 0.5) * 1.2);
    const g = c.createLinearGradient(edge, y, edge - len, y + 20);
    g.addColorStop(0, `rgba(190,255,232,${0.30 * (1 - e * 0.5)})`);
    g.addColorStop(1, 'rgba(150,240,215,0)');
    c.strokeStyle = g;
    c.lineWidth = 2 + R() * 4;
    c.beginPath();
    c.moveTo(edge + 10, y);
    c.quadraticCurveTo(edge - len * 0.4, y - 26 + R() * 52, edge - len, y - 10 + R() * 20);
    c.stroke();
  }
  c.restore();
}

// 4. Prism: the lens splits the outgoing world into spectra that recombine.
export function transitionPrism(c, a, b, p) {
  const { width: W, height: H } = c.canvas;
  const e = easeInOut(p);
  const bands = 9;

  c.fillStyle = '#03060C';
  c.fillRect(0, 0, W, H);

  // incoming world scales up through the split, sharpening
  const zb = 0.84 + e * 0.16;
  c.save();
  c.globalAlpha = clamp(seg(p, 0.08, 0.55));
  c.filter = `blur(${Math.round((1 - e) * 10)}px)`;
  c.translate(W / 2, H / 2); c.scale(zb, zb); c.translate(-W / 2, -H / 2);
  c.drawImage(b, 0, 0);
  c.restore();

  // outgoing world as chromatic strips converging on the axis
  const colours = ['#FF3B30', '#FF7A2F', '#FFD60A', '#32D74B', '#5AC8FA', '#0A84FF', '#BF5AF2', '#FF2D92', '#7CF6D0'];
  c.save();
  for (let i = 0; i < bands; i++) {
    const hgt = H / bands;
    const y = i * hgt;
    const spread = (i - (bands - 1) / 2) * (1 - e) * H * 0.55;
    c.save();
    c.globalAlpha = (1 - e) * 0.92;
    c.beginPath();
    c.rect(0, y + spread * 0.35, W, hgt + 1);
    c.clip();
    c.translate(0, y + spread - y);
    c.drawImage(a, 0, y - y);
    c.restore();
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = (1 - e) * 0.5;
    const g = c.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, colours[i] + '00');
    g.addColorStop(0.4 + (i / bands) * 0.2, colours[i]);
    g.addColorStop(1, colours[i] + '00');
    c.fillStyle = g;
    c.fillRect(0, y + spread * 0.35 + hgt * 0.35, W, Math.max(2, hgt * 0.3));
    c.restore();
  }
  c.restore();

  // anamorphic streak on the cut
  c.save();
  c.globalCompositeOperation = 'screen';
  c.globalAlpha = Math.sin(Math.min(1, p * 1.15) * Math.PI) * 0.85;
  const g = c.createLinearGradient(0, 0, W, 0);
  ['#FF3B30', '#FF9F0A', '#FFD60A', '#32D74B', '#64D2FF', '#0A84FF', '#BF5AF2'].forEach((s, i, arr) =>
    g.addColorStop(i / (arr.length - 1), s));
  const gh = 10 + Math.sin(p * Math.PI) * 26;
  c.fillStyle = g;
  c.fillRect(0, H * 0.5 - gh / 2, W, gh);
  c.restore();
}

// 5. Crush: gravity takes the frame, the new world drops in from the point.
export function transitionCrush(c, a, b, p) {
  const { width: W, height: H } = c.canvas;
  const inP = seg(p, 0, 0.46);
  const outP = seg(p, 0.46, 1);
  const squish = easeInOut(inP);

  c.fillStyle = '#03060A';
  c.fillRect(0, 0, W, H);

  if (p < 0.5) {
    // A implodes toward a point, with a vertical smear
    const sa = 1 - squish * 0.9;
    const sy = 1 - squish * 0.55;
    c.save();
    c.globalAlpha = 1 - squish * 0.35;
    c.filter = `blur(${Math.round(squish * 16)}px)`;
    c.translate(W / 2, H / 2);
    c.scale(sa, sy);
    c.translate(-W / 2, -H / 2);
    c.drawImage(a, 0, 0);
    c.restore();
  } else {
    // B explodes back out, slightly overshooting before it settles
    const eo = easeOut(seg(p, 0.5, 1));
    const sc = 0.1 + eo * 0.95;
    c.save();
    c.globalAlpha = clamp(outP * 2.2);
    c.filter = `blur(${Math.round((1 - outP) * 14)}px)`;
    c.translate(W / 2, H / 2);
    c.scale(sc, sc);
    c.translate(-W / 2, -H / 2);
    c.drawImage(b, 0, 0);
    c.restore();
  }

  // the singularity glow
  c.save();
  c.globalCompositeOperation = 'screen';
  const gl = Math.sin(Math.min(1, p * 1.35) * Math.PI) * 0.95;
  const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 90 + gl * 420);
  g.addColorStop(0, `rgba(235,248,255,${gl})`);
  g.addColorStop(0.35, `rgba(150,215,255,${gl * 0.45})`);
  g.addColorStop(1, 'rgba(110,190,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.restore();
}

// 6. Sunburst bloom: the last world opens like a sunrise
export function transitionSunburst(c, a, b, p) {
  const { width: W, height: H } = c.canvas;
  const e = easeInOut(p);
  c.drawImage(a, 0, 0);
  c.save();
  c.globalCompositeOperation = 'screen';
  const cx = W * 0.56;
  const cy = H * 0.70;
  const rays = 22;
  c.globalAlpha = clamp(e * 1.3);
  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * TAU + p * 0.6;
    const len = 1400 * e;
    const g = c.createLinearGradient(cx, cy, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    g.addColorStop(0, 'rgba(255,240,200,0.55)');
    g.addColorStop(1, 'rgba(255,190,120,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx + Math.cos(ang - 0.03) * len, cy + Math.sin(ang - 0.03) * len);
    c.lineTo(cx + Math.cos(ang + 0.03) * len, cy + Math.sin(ang + 0.03) * len);
    c.closePath();
    c.fill();
  }
  c.restore();

  // iris open onto the sky
  c.save();
  c.beginPath();
  c.arc(W / 2, H / 2, Math.max(2, W * 0.78 * e), 0, TAU);
  c.clip();
  c.globalAlpha = clamp(e * 1.8);
  c.drawImage(b, 0, 0);
  c.restore();
  c.save();
  c.globalCompositeOperation = 'screen';
  c.globalAlpha = (1 - e) * 0.8;
  const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, 'rgba(255,240,210,0.75)');
  g.addColorStop(1, 'rgba(255,200,150,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
// MASTER COMPOSITOR
// ═══════════════════════════════════════════════════════════════════════════
const CUTS = [
  { at: 4.10, dur: 0.62, fn: transitionShatter, a: sceneType, b: sceneStorm },
  { at: 11.75, dur: 0.55, fn: transitionPulse, a: sceneStorm, b: sceneHeart },
  { at: 19.45, dur: 0.58, fn: transitionFeather, a: sceneHeart, b: sceneHummingbird },
  { at: 27.15, dur: 0.55, fn: transitionPrism, a: sceneHummingbird, b: sceneLight },
  { at: 34.95, dur: 0.60, fn: transitionCrush, a: sceneLight, b: sceneOrbit },
  { at: 42.70, dur: 0.62, fn: transitionSunburst, a: sceneOrbit, b: sceneSky },
];

export const SECOND_CUT_TIMES = CUTS.map((c) => c.at);

// Offscreen buffers. Works in the browser (cloneNode / OffscreenCanvas) and under
// @napi-rs/canvas (where `new ctor(w, h)` is the supported path). If a buffer
// cannot be created the compositor falls back to a hard cut rather than throwing.
function scratch(ctx, key, w = SECOND_W, h = SECOND_H) {
  const map = (ctx._scratch ||= new Map());
  let s = map.get(key);
  if (!s) {
    s = { cv: null, ctx: null };
    let node = null;
    try {
      const cvs = ctx.canvas;
      if (cvs && typeof cvs.cloneNode === 'function') {
        node = cvs.cloneNode(false);
      } else if (cvs && typeof cvs.constructor === 'function') {
        node = new cvs.constructor(w, h);
      } else if (typeof OffscreenCanvas === 'function') {
        node = new OffscreenCanvas(w, h);
      }
    } catch {
      node = null;
    }
    if (node) {
      if (node.width !== w) node.width = w;
      if (node.height !== h) node.height = h;
      s.cv = node;
      s.ctx = node.getContext('2d');
    }
    map.set(key, s);
  }
  return s;
}

export function renderSecondFrame(c, tRaw) {
  const t = clamp(tRaw, 0, SECOND_DURATION);
  c.save();

  let activeWorld = 'w1_type';
  let activeTransition = null;
  let handled = false;

  for (const cut of CUTS) {
    if (t >= cut.at && t < cut.at + cut.dur) {
      const sA = scratch(c, 'trA');
      const sB = scratch(c, 'trB');
      if (sA.ctx && sB.ctx) {
        cut.a(sA.ctx, t);
        cut.b(sB.ctx, t);
        cut.fn(c, sA.cv, sB.cv, (t - cut.at) / cut.dur);
        activeTransition = cut.fn.name;
      } else {
        cut.b(c, t);
      }
      handled = true;
      break;
    }
  }

  if (!handled) {
    if (t < 4.10) { sceneType(c, t); activeWorld = 'w1_type'; }
    else if (t < 11.75) { sceneStorm(c, t - 4.72, t); activeWorld = 'w2_storm'; }
    else if (t < 19.45) { sceneHeart(c, t - 12.30); activeWorld = 'w3_heart'; }
    else if (t < 27.15) { sceneHummingbird(c, t - 20.03); activeWorld = 'w4_hummingbird'; }
    else if (t < 34.95) { sceneLight(c, t - 27.70); activeWorld = 'w5_light'; }
    else if (t < 42.70) { sceneOrbit(c, t - 35.55); activeWorld = 'w6_orbit'; }
    else { sceneSky(c, t - 43.32); activeWorld = 'w7_sky'; }
  }

  // unified film furniture
  grain(c, t);
  vignette(c, t < 43 ? 0.52 : 0.34);
  counter(c, t);
  captions(c, t);

  c.restore();
  return { world: activeWorld, transition: activeTransition };
}

export function makeGrainTile(createCanvas) {
  const tile = createCanvas(256, 256);
  const tc = tile.getContext('2d');
  const img = tc.createImageData(256, 256);
  const R = rng(777);
  for (let i = 0; i < 256 * 256; i++) {
    const v = 128 + (R() - 0.5) * 255;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  tc.putImageData(img, 0, 0);
  return tile;
}
