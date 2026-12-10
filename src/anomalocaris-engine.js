// Kurzgesagt Flat-Glow Ancient Creatures Explainer Engine — `y1_kurzgesagt` Grammar
// Subject: ANOMALOCARIS (~508 Million Years Ago, Burgess Shale Cambrian Super-Predator)
// Built on huashu-art-motion `y1_kurzgesagt.md` + `TOON.flat` (no outlines, two-tone facet shading,
// deep ink-teal ocean palette — zero purple slop — 5-layer parallax, logarithmic CAM.zlerp scale dive
// into 16,000-lens compound eye, circular radial jaw anatomy, and Stickman Scuba Diver scale companion!)

export const ANOM_W = 1920;
export const ANOM_H = 1080;
export const ANOM_DURATION = 51.0;
export const ANOM_FPS = 30;

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));

function rng(seed = 101) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

// Official Kurzgesagt Easing & Logarithmic Scale Interpolation (ported from `y1_kurzgesagt.md` §3-4 & `CAM.zlerp`)
export const KMO = {
  smooth: (p) => { p = clamp(p); return p * p * p * (10 - 15 * p + 6 * p * p); },
  cubicIn: (p) => { p = clamp(p); return p * p * p; },
  cubicOut: (p) => { p = clamp(p); return 1 - Math.pow(1 - p, 3); },
  cubicInOut: (p) => { p = clamp(p); return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; },
  // Kurzgesagt 75% influence curve approx: very soft start, fast middle, very soft settle
  k75: (p) => {
    p = clamp(p);
    return p < 0.5 ? 8 * p * p * p * p : 1 - Math.pow(-2 * p + 2, 4) / 2;
  },
  // Official Kurzgesagt pill pop: overshoots ~108-112% and settles in 0.5s
  backOut: (p, s = 1.35) => { p = clamp(p); const q = p - 1; return 1 + (s + 1) * q * q * q + s * q * q; },
  zlerp: (z0, z1, e) => z0 * Math.pow(z1 / z0, clamp(e)),
};

// Deep Ink-Teal Abyssal Palette (Strictly NO blue-purple gradient AI slop, per `y1_kurzgesagt.md` §2!)
const KPAL = {
  bgTop: '#06131C',
  bgMid: '#0A1E2B',
  bgBot: '#0F2B3C',
  ridgeFar: '#0C2535',
  ridgeMid: '#123449',
  seafloor: '#174058',
  spongeA: '#1E5670',
  spongeB: '#2A7B88',
  cyan: '#32BAEE',
  cyanHi: '#A5F3FC',
  coral: '#F46036',
  coralDark: '#BA3B1A',
  coralHi: '#FF9B7A',
  amber: '#FACC12',
  amberCore: '#FEF08A',
  mint: '#34D399',
  pillBg: '#F8FAFC',
  pillInk: '#09151E',
};

// Pre-generated 140 bioluminescent marine snow particles & bokeh
const MOTES = (() => {
  const r = rng(508);
  return Array.from({ length: 130 }, () => ({
    x: r() * ANOM_W * 1.3 - ANOM_W * 0.15,
    y: r() * ANOM_H * 1.3 - ANOM_H * 0.15,
    rad: 1.4 + r() * r() * 4.2,
    ph: r() * TAU,
    sp: 0.9 + r() * 2.1,
    col: r() > 0.3 ? KPAL.cyanHi : KPAL.amberCore,
    depth: 0.25 + r() * 0.9,
  }));
})();

const BOKEH = (() => {
  const r = rng(77);
  return Array.from({ length: 12 }, () => ({
    x: r() * ANOM_W,
    y: r() * ANOM_H,
    rad: 75 + r() * 140,
    ph: r() * TAU,
    col: r() > 0.4 ? '50, 186, 238' : '52, 211, 153',
  }));
})();

// Pre-generated Hexagonal Ommatidia Grid for Scene 3 (Micro-Scale Compound Eye Interior!)
const HEX_CELLS = (() => {
  const cells = [];
  const hexR = 44;
  const dx = hexR * Math.sqrt(3);
  const dy = hexR * 1.5;
  for (let row = -8; row <= 8; row++) {
    for (let col = -13; col <= 13; col++) {
      const x = ANOM_W / 2 + col * dx + (Math.abs(row) % 2 ? dx * 0.5 : 0);
      const y = ANOM_H / 2 + row * dy;
      const dist = Math.hypot(x - ANOM_W / 2, y - ANOM_H / 2);
      if (dist < 1180) {
        cells.push({ x, y, r: hexR - 3.5, dist, ang: Math.atan2(y - ANOM_H / 2, x - ANOM_W / 2) });
      }
    }
  }
  return cells;
})();

// Chapter Shot Guide for UI & QA
export const ANOM_CHAPTERS = [
  { id: 1, at: 0.0, title: '500M Years Ago — Cambrian Sea', label: '0:00 · Deep Time Hook' },
  { id: 2, at: 7.4, title: 'Meet Anomalocaris', label: '0:07 · Glowing Reveal' },
  { id: 3, at: 13.0, title: 'Stickman Diver Scale (~1 Meter)', label: '0:13 · Size Comparison' },
  { id: 4, at: 24.9, title: 'Scale Dive: 16,000+ Eye Lenses', label: '0:25 · Micro-Zoom' },
  { id: 5, at: 37.6, title: 'Circular Saw Jaw & Spiky Arms', label: '0:38 · Predator Anatomy' },
  { id: 6, at: 46.0, title: "Earth's First Super-Predator", label: '0:46 · Finale' },
];

// Roman Urdu Subtitle Captions synced to Urdu Voiceover!
export const ANOM_CAPTIONS = [
  [0.45, 5.20, 'Aaj se 50 crore (500M) saal pehle — Dinosaurs se bhi 250M saal pehle...'],
  [5.35, 9.55, '...zameen ke samandaron par ek ajeeb makhlooq ka raaj tha:'],
  [9.65, 12.60, 'Iska naam hai ANOMALOCARIS!'],
  [13.05, 17.35, 'Matlab "Ajeeb Jheenga"! Jab baqi jaandaar ungli jitne chotay thay...'],
  [17.45, 20.55, '...yeh shikari taqreeban 1 METER lamba tha!'],
  [20.65, 24.85, 'Ek Stickman Diver ke samne dekhiye yeh kitna bada lagta tha!'],
  [25.95, 29.85, 'Iski aankh ke andar jhaankein to hairat hoti hai...'],
  [29.95, 34.10, 'Har aankh mein 16,000 se zyada bareek hexagonal lenses thay!'],
  [34.20, 37.50, 'Jo andheray paani mein bhi shikaar ki har harkat pakar letay thay.'],
  [38.25, 42.10, 'Iska munh kisi gol aari (circular saw) jaisa tha...'],
  [42.20, 46.05, '...aur samne do kaantay-daar baazu shikaar ko daboch letay thay!'],
  [46.15, 50.25, 'Science ki duniya ka yeh PEHLA SUPER-PREDATOR waqai lajawab tha!'],
];

// Two-tone flat shading helper (`TOON.flat` ported without Path2D dependency so Node & Browser both fly!)
function fillTwoTone(c, traceFn, base, shadow, highlight, vx = 9, vy = 11, wx = 4, wy = 5) {
  c.save();
  traceFn();
  c.clip();

  c.fillStyle = shadow;
  traceFn();
  c.fill();

  c.save();
  c.translate(-vx, -vy);
  c.fillStyle = highlight;
  traceFn();
  c.fill();
  c.restore();

  c.save();
  c.translate(-vx + wx, -vy + wy);
  c.fillStyle = base;
  traceFn();
  c.fill();
  c.restore();

  c.restore();
}

// Radial bioluminescent glow helper (`TOON.glow`)
function drawGlow(c, x, y, r, rgbStr, alpha = 0.45) {
  if (alpha <= 0.005) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgbStr}, ${alpha.toFixed(3)})`);
  g.addColorStop(0.5, `rgba(${rgbStr}, ${(alpha * 0.35).toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgbStr}, 0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

// Kurzgesagt Floating Info Pill Badge (white/cyan capsule with 108% backOut pop, NO outline!)
function drawKurzPill(c, { x, y, title, sub = null, accent = KPAL.cyan, progress = 1, align = 'center' }) {
  if (progress <= 0) return;
  const sc = KMO.backOut(clamp(progress / 0.48), 1.35);
  c.save();
  c.translate(x, y);
  c.scale(sc, sc);

  c.font = '800 30px sans-serif';
  const w1 = c.measureText(title).width;
  c.font = '600 21px sans-serif';
  const w2 = sub ? c.measureText(sub).width : 0;
  const bw = Math.max(w1, w2) + 64;
  const bh = sub ? 86 : 58;
  const bx = align === 'left' ? 0 : align === 'right' ? -bw : -bw / 2;
  const by = -bh / 2;

  // Soft drop shadow
  c.fillStyle = 'rgba(3, 10, 16, 0.42)';
  c.beginPath();
  c.roundRect(bx + 4, by + 8, bw, bh, bh / 2);
  c.fill();

  // Pill surface
  c.fillStyle = '#0D2535';
  c.beginPath();
  c.roundRect(bx, by, bw, bh, bh / 2);
  c.fill();

  // Left glowing accent dot / bar
  c.fillStyle = accent;
  c.beginPath();
  c.arc(bx + 26, by + bh / 2, 9, 0, TAU);
  c.fill();

  c.fillStyle = '#F8FAFC';
  c.font = '800 28px sans-serif';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(title, bx + 46, sub ? by + 30 : by + bh / 2 + 1);

  if (sub) {
    c.fillStyle = accent;
    c.font = '700 20px sans-serif';
    c.fillText(sub, bx + 46, by + 61);
  }
  c.restore();
}

// Draw Parallax Cambrian Ocean Background (5 depth layers per `y1_kurzgesagt.md` §2)
function drawCambrianOcean(c, camX, camY, t) {
  const sky = c.createLinearGradient(0, 0, 0, ANOM_H);
  sky.addColorStop(0, KPAL.bgTop);
  sky.addColorStop(0.55, KPAL.bgMid);
  sky.addColorStop(1, KPAL.bgBot);
  c.fillStyle = sky;
  c.fillRect(0, 0, ANOM_W, ANOM_H);

  // Volumetric sun-rays filtering from Cambrian ocean surface
  c.save();
  for (let i = 0; i < 5; i++) {
    const rx = 280 + i * 360 - camX * 0.08 + Math.sin(t * 0.5 + i) * 25;
    const g = c.createLinearGradient(rx, 0, rx + 140, ANOM_H * 0.85);
    g.addColorStop(0, 'rgba(50, 186, 238, 0.09)');
    g.addColorStop(1, 'rgba(50, 186, 238, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(rx - 70, 0);
    c.lineTo(rx + 90, 0);
    c.lineTo(rx + 280, ANOM_H * 0.88);
    c.lineTo(rx - 20, ANOM_H * 0.88);
    c.closePath();
    c.fill();
  }
  c.restore();

  // Soft Bokeh Orbs (depth 0.12)
  for (const b of BOKEH) {
    const bx = ((b.x - camX * 0.12) % (ANOM_W + 300) + (ANOM_W + 300)) % (ANOM_W + 300) - 150;
    const by = b.y - camY * 0.08 + Math.sin(t * 0.8 + b.ph) * 14;
    drawGlow(c, bx, by, b.rad, b.col, 0.075);
  }

  // Far Reef Ridges (depth 0.30, flat no-outline curves)
  c.fillStyle = KPAL.ridgeFar;
  c.beginPath();
  c.moveTo(0, ANOM_H);
  for (let x = 0; x <= ANOM_W; x += 60) {
    const wx = x + camX * 0.30;
    const h = 210 + Math.sin(wx * 0.0032) * 58 + Math.cos(wx * 0.0071) * 32;
    c.lineTo(x, ANOM_H - h);
  }
  c.lineTo(ANOM_W, ANOM_H);
  c.closePath();
  c.fill();

  // Mid Burgess Shale Seafloor + Ancient Cambrian Sponges (Vauxia / Choia, depth 0.65)
  c.fillStyle = KPAL.ridgeMid;
  c.beginPath();
  c.moveTo(0, ANOM_H);
  for (let x = 0; x <= ANOM_W; x += 40) {
    const wx = x + camX * 0.65;
    const h = 125 + Math.sin(wx * 0.0055 + 1.2) * 34 + Math.cos(wx * 0.011) * 16;
    c.lineTo(x, ANOM_H - h);
  }
  c.lineTo(ANOM_W, ANOM_H);
  c.closePath();
  c.fill();

  // Flat geometric tubular Cambrian sponges swaying gently
  const sr = rng(303);
  for (let i = 0; i < 16; i++) {
    const baseWx = i * 240 + sr() * 90;
    const sx = ((baseWx - camX * 0.65) % (ANOM_W + 240) + (ANOM_W + 240)) % (ANOM_W + 240) - 120;
    const sy = ANOM_H - 108 + sr() * 26;
    const sh = 55 + sr() * 75;
    const sway = Math.sin(t * 1.8 + i) * 8;
    c.fillStyle = i % 2 === 0 ? KPAL.spongeA : KPAL.spongeB;
    c.beginPath();
    c.moveTo(sx - 12, sy);
    c.quadraticCurveTo(sx + sway * 0.5 - 14, sy - sh * 0.5, sx + sway - 9, sy - sh);
    c.arc(sx + sway, sy - sh, 9, Math.PI, 0);
    c.quadraticCurveTo(sx + sway * 0.5 + 14, sy - sh * 0.5, sx + 12, sy);
    c.closePath();
    c.fill();
  }

  // Twinkling Bioluminescent Plankton Motes
  for (const m of MOTES) {
    const mx = ((m.x - camX * m.depth) % (ANOM_W + 200) + (ANOM_W + 200)) % (ANOM_W + 200) - 100;
    const my = ((m.y - t * 12 * m.depth) % (ANOM_H + 160) + (ANOM_H + 160)) % (ANOM_H + 160) - 80;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * m.sp + m.ph));
    c.save();
    c.globalAlpha = tw * 0.78;
    c.fillStyle = m.col;
    c.beginPath();
    c.arc(mx, my, m.rad, 0, TAU);
    c.fill();
    c.restore();
  }
}

// Draw Tiny Finger-Sized Trilobite (~3 cm prey) for Cambrian contrast
function drawTinyTrilobite(c, x, y, scale, t, ph = 0) {
  c.save();
  c.translate(x, y + Math.sin(t * 3 + ph) * 4);
  c.scale(scale, scale);
  c.fillStyle = '#38A3A5';
  c.beginPath();
  c.ellipse(0, 0, 26, 15, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#80ED99';
  c.beginPath();
  c.arc(14, -4, 3.2, 0, TAU);
  c.arc(14, 4, 3.2, 0, TAU);
  c.fill();
  c.restore();
}

// Draw Kurzgesagt Two-Tone ANOMALOCARIS!
// Features: 11 undulating swimming lateral flaps, fan tail, segmented carapace,
// 2 stalked glowing compound eyes, and 2 curled spiny frontal appendages!
export function drawAnomalocaris(c, { x, y, scale = 1, t = 0, silhouette = 0, highlightEye = 0, curlArms = 0.35 }) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);

  const isSil = silhouette > 0.5;
  const bodyBase = isSil ? '#071824' : KPAL.coral;
  const bodyShadow = isSil ? '#041019' : KPAL.coralDark;
  const bodyHi = isSil ? '#12364E' : KPAL.coralHi;
  const flapBase = isSil ? '#092131' : '#E04F26';
  const flapHi = isSil ? '#16425B' : '#FF8A65';

  // Ambient creature bioluminescence when revealed
  if (silhouette < 0.8) {
    drawGlow(c, 0, 0, 340, '244, 96, 54', (1 - silhouette) * 0.24);
  }

  // 1. Tail Fan Blades (3 sleek V-shaped tail vanes at left rear, x ~ -275)
  for (const [ang, len, wid] of [[-0.42, 95, 24], [0, 115, 20], [0.42, 95, 24]]) {
    c.save();
    c.translate(-225, 0);
    c.rotate(ang + Math.sin(t * 4.5) * 0.06);
    c.fillStyle = flapBase;
    c.beginPath();
    c.ellipse(-len * 0.45, 0, len * 0.55, wid, 0, 0, TAU);
    c.fill();
    c.restore();
  }

  // 2. 11 Pairs of Undulating Swimming Flaps (traveling sine wave from front to back!)
  for (let i = 0; i < 11; i++) {
    const fx = 125 - i * 31;
    const taper = Math.sin(((i + 1.2) / 12.5) * Math.PI);
    const wave = Math.sin(t * 6.2 - i * 0.55);
    const flapLen = (58 + 48 * taper) * (0.86 + 0.14 * wave);
    const tilt = wave * 0.22;

    for (const side of [-1, 1]) {
      c.save();
      c.translate(fx, side * 26 * taper);
      c.rotate(side * (0.18 + tilt));
      c.fillStyle = i % 2 === 0 ? flapBase : bodyShadow;
      c.beginPath();
      c.ellipse(0, side * flapLen * 0.48, 17 * (0.6 + 0.4 * taper), flapLen * 0.55, 0, 0, TAU);
      c.fill();
      if (!isSil) {
        c.fillStyle = flapHi;
        c.globalAlpha = 0.45;
        c.beginPath();
        c.ellipse(4, side * flapLen * 0.42, 6, flapLen * 0.36, 0, 0, TAU);
        c.fill();
      }
      c.restore();
    }
  }

  // 3. Two Articulated Spiny Frontal Appendages (Raptorial Shrimp-like Arms at front!)
  for (const [armIdx, yOff, scArm] of [[0, 26, 0.88], [1, 34, 1.0]]) {
    c.save();
    c.translate(185, yOff);
    c.scale(scArm, scArm);
    let px = 0;
    let py = 0;
    let ang = 0.25 + curlArms * 0.35 + Math.sin(t * 4 + armIdx) * 0.08;
    for (let segIdx = 0; segIdx < 7; segIdx++) {
      const segLen = 22 - segIdx * 1.8;
      const segRad = 13 - segIdx * 1.2;
      const nx = px + Math.cos(ang) * segLen;
      const ny = py + Math.sin(ang) * segLen;

      c.fillStyle = armIdx === 0 ? bodyShadow : bodyBase;
      c.beginPath();
      c.moveTo(px, py - segRad);
      c.lineTo(nx, ny - segRad * 0.85);
      c.arc(nx, ny, segRad * 0.85, -Math.PI / 2, Math.PI / 2);
      c.lineTo(px, py + segRad);
      c.arc(px, py, segRad, Math.PI / 2, -Math.PI / 2);
      c.closePath();
      c.fill();

      // Sharp ventral raptorial spines!
      if (!isSil || silhouette < 0.9) {
        c.fillStyle = isSil ? '#12364E' : KPAL.amber;
        c.beginPath();
        c.moveTo((px + nx) * 0.5 - 4, (py + ny) * 0.5 + segRad * 0.7);
        c.lineTo((px + nx) * 0.5 - 8, (py + ny) * 0.5 + segRad * 0.7 + 16 - segIdx * 1.4);
        c.lineTo((px + nx) * 0.5 + 5, (py + ny) * 0.5 + segRad * 0.7);
        c.closePath();
        c.fill();
      }

      px = nx;
      py = ny;
      ang += 0.28 + curlArms * 0.24;
    }
    c.restore();
  }

  // 4. Segmented Streamlined Carapace Body (Two-Tone Kurzgesagt Facet Shading!)
  const traceCarapace = () => {
    c.beginPath();
    c.moveTo(228, 4);
    c.bezierCurveTo(215, -52, 85, -56, -60, -42);
    c.bezierCurveTo(-165, -32, -235, -14, -245, 0);
    c.bezierCurveTo(-235, 16, -165, 34, -60, 44);
    c.bezierCurveTo(85, 56, 215, 48, 228, 4);
    c.closePath();
  };
  fillTwoTone(c, traceCarapace, bodyBase, bodyShadow, bodyHi, 10, 12, 5, 6);

  // Clean decorative segment bands on carapace
  if (!isSil) {
    c.strokeStyle = 'rgba(120, 28, 10, 0.32)';
    c.lineWidth = 4;
    for (let sx = -180; sx <= 130; sx += 38) {
      const h = 38 * Math.sin(clamp((sx + 240) / 460) * Math.PI);
      c.beginPath();
      c.moveTo(sx, -h);
      c.quadraticCurveTo(sx - 8, 0, sx, h);
      c.stroke();
    }
  }

  // 5. Stalked Compound Eyes! (Target of the Y1 Scale-Dive at x=+168, y=-58!)
  for (const [eySign, stalkX, stalkY, eyeR] of [[-1, 152, -48, 19], [1, 174, -58, 24]]) {
    // Eye stalk
    c.strokeStyle = eySign < 0 ? bodyShadow : bodyBase;
    c.lineWidth = 12;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(155, -18);
    c.lineTo(stalkX, stalkY);
    c.stroke();

    // Glowing Eye Bulb (amber/cyan bioluminescence!)
    if (eySign > 0) {
      drawGlow(c, stalkX, stalkY, 56 + highlightEye * 45, '250, 204, 18', 0.45 + highlightEye * 0.45);
    }
    c.fillStyle = isSil ? '#32BAEE' : KPAL.amber;
    c.beginPath();
    c.arc(stalkX, stalkY, eyeR, 0, TAU);
    c.fill();

    // Specular Kurzgesagt highlight arc on top-left of eye
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(stalkX - eyeR * 0.3, stalkY - eyeR * 0.3, eyeR * 0.28, 0, TAU);
    c.fill();
  }

  c.restore();
  // Return world coordinates of the main front compound eye for exact logarithmic camera dive!
  return {
    eyeX: x + 174 * scale,
    eyeY: y - 58 * scale,
  };
}

// Draw Friendly Kurzgesagt-Styled Stickman Scuba Diver (~1.75m human scale reference!)
function drawStickmanDiver(c, { x, y, scale = 1, t = 0 }) {
  c.save();
  c.translate(x, y + Math.sin(t * 2.2) * 7);
  c.scale(scale, scale);

  // Scuba Oxygen Tank on back (yellow flat capsule)
  c.fillStyle = KPAL.amber;
  c.beginPath();
  c.roundRect(-48, -36, 92, 28, 14);
  c.fill();

  // Horizontal swimming Stickman body (white/cyan Kurzgesagt no-outline rounded tubes!)
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Back leg + flipper kicking gently
  const kickA = Math.sin(t * 5) * 14;
  c.strokeStyle = '#94A3B8';
  c.lineWidth = 20;
  c.beginPath();
  c.moveTo(-85, 4);
  c.lineTo(-195, 16 + kickA);
  c.stroke();
  c.fillStyle = KPAL.cyan;
  c.beginPath();
  c.ellipse(-225, 18 + kickA, 34, 11, -0.1, 0, TAU);
  c.fill();

  // Front leg + flipper
  c.strokeStyle = '#F8FAFC';
  c.lineWidth = 22;
  c.beginPath();
  c.moveTo(-85, 0);
  c.lineTo(-198, -10 - kickA);
  c.stroke();
  c.fillStyle = KPAL.cyan;
  c.beginPath();
  c.ellipse(-228, -12 - kickA, 34, 11, 0.1, 0, TAU);
  c.fill();

  // Torso (white scuba suit with cyan stripe)
  c.strokeStyle = '#F8FAFC';
  c.lineWidth = 34;
  c.beginPath();
  c.moveTo(-85, 0);
  c.lineTo(45, -2);
  c.stroke();

  c.strokeStyle = KPAL.cyan;
  c.lineWidth = 10;
  c.beginPath();
  c.moveTo(-55, 0);
  c.lineTo(25, -2);
  c.stroke();

  // Waving / Pointing Stickman Arm toward Anomalocaris above!
  const wave = Math.sin(t * 4.5) * 0.15;
  c.strokeStyle = '#F8FAFC';
  c.lineWidth = 19;
  c.beginPath();
  c.moveTo(32, -6);
  c.quadraticCurveTo(75, -45, 98 + Math.cos(wave) * 12, -82);
  c.stroke();

  // Round Stickman Head + Glowing Cyan Scuba Goggles!
  drawGlow(c, 102, -4, 65, '50, 186, 238', 0.32);
  c.fillStyle = '#F8FAFC';
  c.beginPath();
  c.arc(92, -4, 34, 0, TAU);
  c.fill();

  // Scuba Mask Visor
  c.fillStyle = '#091E2C';
  c.beginPath();
  c.roundRect(90, -22, 34, 28, 10);
  c.fill();
  c.fillStyle = KPAL.cyan;
  c.beginPath();
  c.roundRect(94, -18, 26, 20, 7);
  c.fill();
  c.fillStyle = '#FFFFFF';
  c.beginPath();
  c.arc(102, -12, 4, 0, TAU);
  c.fill();

  // Rising Scuba Air Bubbles!
  for (let b = 0; b < 4; b++) {
    const bp = ((t * 0.85 + b * 0.25) % 1);
    const bx = 126 + Math.sin(bp * 8 + b) * 10;
    const by = -20 - bp * 115;
    c.fillStyle = `rgba(165, 243, 252, ${(0.75 * (1 - bp)).toFixed(3)})`;
    c.beginPath();
    c.arc(bx, by, 5 + (1 - bp) * 5, 0, TAU);
    c.fill();
  }

  c.restore();
}

// Scene 3 (25.55s -> 37.90s): Inside the Compound Eye — 16,000+ Hexagonal Ommatidia Lenses!
function drawCompoundEyeInterior(c, t) {
  const lt = t - 25.55;
  // Warm amber -> deep optical teal interior backdrop
  const bg = c.createRadialGradient(ANOM_W / 2, ANOM_H / 2, 60, ANOM_W / 2, ANOM_H / 2, 1150);
  bg.addColorStop(0, '#1C3B47');
  bg.addColorStop(0.55, '#0D2230');
  bg.addColorStop(1, '#061119');
  c.fillStyle = bg;
  c.fillRect(0, 0, ANOM_W, ANOM_H);

  // Pull back smoothly from full-screen amber flash (z=2.4 -> 1.0) in first 1.1s per `y1_kurzgesagt.md` §4.1!
  const pullZ = lt < 1.15 ? KMO.zlerp(2.4, 1.0, KMO.cubicOut(lt / 1.15)) : 1.0;

  // Target radar wave scanning across the 16,000 lenses as a swimming trilobite silhouette passes!
  const scanX = ANOM_W * 0.5 + Math.cos(t * 1.35) * 440;
  const scanY = ANOM_H * 0.5 + Math.sin(t * 1.9) * 210;

  c.save();
  c.translate(ANOM_W / 2, ANOM_H / 2);
  c.scale(pullZ, pullZ);
  c.translate(-ANOM_W / 2, -ANOM_H / 2);

  for (const cell of HEX_CELLS) {
    // Staggered ripple light-up starting at 26.2s (35ms per ring, per `y1_kurzgesagt.md` §3!)
    const ringDelay = cell.dist * 0.0014;
    const appear = clamp((lt - 0.35 - ringDelay) / 0.45);
    if (appear <= 0) continue;

    const dTarget = Math.hypot(cell.x - scanX, cell.y - scanY);
    const sensorHit = clamp(1 - dTarget / 240);

    const r = cell.r * KMO.backOut(appear, 1.15);
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + (k * TAU) / 6;
      const hx = cell.x + Math.cos(a) * r;
      const hy = cell.y + Math.sin(a) * r;
      if (k === 0) c.moveTo(hx, hy);
      else c.lineTo(hx, hy);
    }
    c.closePath();

    if (sensorHit > 0.08) {
      c.fillStyle = sensorHit > 0.55 ? KPAL.amber : '#228B9E';
      c.fill();
      c.fillStyle = '#FEF9C3';
      c.globalAlpha = sensorHit * 0.85;
      c.beginPath();
      c.arc(cell.x - r * 0.22, cell.y - r * 0.22, r * 0.24, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
    } else {
      c.fillStyle = '#112E3F';
      c.fill();
      c.strokeStyle = 'rgba(50, 186, 238, 0.22)';
      c.lineWidth = 2;
      c.stroke();
    }
  }

  // Motion-tracking reticle locking onto prey movement!
  if (lt > 2.2) {
    const rp = clamp((lt - 2.2) / 0.45);
    c.save();
    c.translate(scanX, scanY);
    c.scale(KMO.backOut(rp, 1.4), KMO.backOut(rp, 1.4));
    c.strokeStyle = KPAL.cyanHi;
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, 74, 0, TAU);
    c.stroke();
    drawTinyTrilobite(c, 0, 0, 1.25, t, 0);
    c.restore();
  }

  c.restore();

  // Kurzgesagt Counter Card at top: "16,000+ HEXAGONAL LENSES"
  if (lt > 1.2) {
    const countP = clamp((lt - 1.2) / 2.2);
    const num = Math.round(KMO.cubicOut(countP) * 16000);
    drawKurzPill(c, {
      x: ANOM_W / 2,
      y: 125,
      title: `${num.toLocaleString()}+ LENSES PER EYE`,
      sub: 'COMPOUND OMMATIDIA · 360° MOTION TRACKING',
      accent: KPAL.amber,
      progress: lt - 1.2,
    });
  }
}

// Scene 4 (37.90s -> 51.0s): Ventral Anatomy Diagram — Circular "Pineapple-Ring" Oral Cone + 2 Raptorial Arms!
function drawOralConeAnatomy(c, t) {
  const lt = t - 37.90;
  drawCambrianOcean(c, 2200 + t * 18, -80, t);

  // Pull out smoothly from transition flash
  const z = lt < 0.85 ? KMO.zlerp(2.0, 1.0, KMO.cubicOut(lt / 0.85)) : 1.0;

  c.save();
  c.translate(ANOM_W / 2, ANOM_H / 2);
  c.scale(z, z);
  c.translate(-ANOM_W / 2, -ANOM_H / 2);

  const cx = ANOM_W / 2;
  const cy = 485;

  // Ventral Head Shield Backdrop (Two-tone Coral Oval)
  drawGlow(c, cx, cy, 420, '244, 96, 54', 0.28);
  fillTwoTone(
    c,
    () => {
      c.beginPath();
      c.ellipse(cx, cy, 330, 255, 0, 0, TAU);
    },
    KPAL.coral,
    KPAL.coralDark,
    KPAL.coralHi,
    12,
    14,
    5,
    6,
  );

  // Stalked glowing eyes peeking out on left & right of ventral head!
  for (const sx of [-1, 1]) {
    const ex = cx + sx * 355;
    const ey = cy - 95;
    c.strokeStyle = KPAL.coralDark;
    c.lineWidth = 22;
    c.beginPath();
    c.moveTo(cx + sx * 270, cy - 65);
    c.lineTo(ex, ey);
    c.stroke();
    drawGlow(c, ex, ey, 72, '250, 204, 18', 0.48);
    c.fillStyle = KPAL.amber;
    c.beginPath();
    c.arc(ex, ey, 36, 0, TAU);
    c.fill();
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(ex - 10, ey - 10, 10, 0, TAU);
    c.fill();
  }

  // Iconic 32-Plate Circular "Pineapple-Ring / Circular Saw" Oral Cone!
  // Snaps inward at 41.80s!
  const snapPulse = t >= 41.75 && t < 43.2 ? Math.sin(clamp((t - 41.75) / 0.55) * Math.PI) : 0;
  const outerR = 148;
  const innerR = lerp(54, 24, snapPulse);

  // Dark gullet center
  c.fillStyle = '#071018';
  c.beginPath();
  c.arc(cx, cy + 10, outerR, 0, TAU);
  c.fill();

  // 32 overlapping geometric tooth plates arranged radially (4 large cardinal plates + 28 medium plates, true Peytoia/Anomalocaris triradial/tetraradial oral cone!)
  const plates = 32;
  for (let i = 0; i < plates; i++) {
    const isMajor = i % 8 === 0;
    const a0 = (i / plates) * TAU + snapPulse * 0.08;
    const a1 = ((i + 0.88) / plates) * TAU + snapPulse * 0.08;
    const rTip = isMajor ? innerR * 0.78 : innerR;

    c.fillStyle = isMajor ? KPAL.amber : i % 2 === 0 ? '#FDE047' : '#EAB308';
    c.beginPath();
    c.moveTo(cx + Math.cos(a0) * outerR, cy + 10 + Math.sin(a0) * outerR);
    c.lineTo(cx + Math.cos(a1) * outerR, cy + 10 + Math.sin(a1) * outerR);
    c.lineTo(cx + Math.cos((a0 + a1) * 0.5) * rTip, cy + 10 + Math.sin((a0 + a1) * 0.5) * rTip);
    c.closePath();
    c.fill();
  }

  // Left & Right Spiny Raptorial Appendages curving in to grab prey at 41.8s!
  const grab = t >= 41.5 ? KMO.backOut(clamp((t - 41.5) / 0.55), 1.35) : 0.15 + 0.08 * Math.sin(t * 3);
  for (const sx of [-1, 1]) {
    c.save();
    c.translate(cx + sx * 225, cy + 135);
    let px = 0;
    let py = 0;
    let ang = sx > 0 ? Math.PI * 0.55 + grab * 0.25 : Math.PI * 0.45 - grab * 0.25;
    for (let k = 0; k < 6; k++) {
      const segLen = 46 - k * 4.5;
      const segRad = 24 - k * 2.3;
      const nx = px + Math.cos(ang) * segLen;
      const ny = py + Math.sin(ang) * segLen;

      // Connected capsule segment!
      c.strokeStyle = KPAL.coralHi;
      c.lineWidth = segRad * 2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(nx, ny);
      c.stroke();

      // Inner joint band
      c.fillStyle = KPAL.coralDark;
      c.beginPath();
      c.arc(px, py, segRad * 0.55, 0, TAU);
      c.fill();

      // Inward-pointing golden raptorial spines!
      const mx = (px + nx) * 0.5;
      const my = (py + ny) * 0.5;
      const inAng = ang + (sx > 0 ? Math.PI / 2 : -Math.PI / 2);
      c.fillStyle = KPAL.amber;
      c.beginPath();
      c.moveTo(mx + Math.cos(ang) * 7, my + Math.sin(ang) * 7);
      c.lineTo(mx + Math.cos(inAng) * (segRad + 22 - k * 2), my + Math.sin(inAng) * (segRad + 22 - k * 2));
      c.lineTo(mx - Math.cos(ang) * 7, my - Math.sin(ang) * 7);
      c.closePath();
      c.fill();

      px = nx;
      py = ny;
      ang += sx > 0 ? 0.34 + grab * 0.18 : -0.34 - grab * 0.18;
    }
    c.restore();
  }

  // Prey Trilobite getting pulled toward the Oral Cone!
  if (lt > 1.2) {
    const pryY = lerp(cy + 305, cy + 205, grab);
    drawTinyTrilobite(c, cx, pryY, 1.85, t, 1.2);
  }

  c.restore();

  // Diagram Callout Pills + Thin Kurzgesagt Leader Lines + Finale Banner
  if (lt > 0.8 && t < 46.0) {
    c.save();
    c.strokeStyle = 'rgba(250, 204, 18, 0.45)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(520, 230);
    c.lineTo(cx - 125, cy - 35);
    c.stroke();
    c.restore();
    drawKurzPill(c, {
      x: 340,
      y: 230,
      title: 'RADIAL ORAL CONE',
      sub: '32 TOOTH PLATES (CIRCULAR SAW)',
      accent: KPAL.amber,
      progress: lt - 0.8,
    });
  }
  if (t >= 42.0 && t < 46.0) {
    c.save();
    c.strokeStyle = 'rgba(50, 186, 238, 0.45)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(1350, 230);
    c.lineTo(cx + 245, cy + 165);
    c.stroke();
    c.restore();
    drawKurzPill(c, {
      x: 1560,
      y: 230,
      title: '2 SPINY APPENDAGES',
      sub: 'RAPTORIAL GRASPING ARMS',
      accent: KPAL.cyan,
      progress: t - 42.0,
    });
  }
  if (t >= 46.15) {
    drawKurzPill(c, {
      x: ANOM_W / 2,
      y: 135,
      title: 'ANOMALOCARIS · 508 MILLION YEARS AGO',
      sub: "EARTH'S FIRST APEX SUPER-PREDATOR",
      accent: KPAL.mint,
      progress: t - 46.15,
    });
  }
}

// Crisp Kurzgesagt Subtitle Bar at bottom
function drawExplainerCaption(c, t) {
  const cap = ANOM_CAPTIONS.find(([s, e]) => t >= s && t <= e);
  if (!cap) return;
  const [, , line] = cap;

  c.save();
  c.font = '700 36px sans-serif';
  const tw = c.measureText(line).width;
  const bw = tw + 72;
  const bh = 66;
  const bx = (ANOM_W - bw) / 2;
  const by = ANOM_H - 98;

  c.fillStyle = 'rgba(5, 16, 24, 0.86)';
  c.beginPath();
  c.roundRect(bx, by, bw, bh, 33);
  c.fill();

  c.strokeStyle = 'rgba(50, 186, 238, 0.35)';
  c.lineWidth = 2;
  c.stroke();

  c.fillStyle = '#F8FAFC';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(line, ANOM_W / 2, by + bh / 2 + 2);
  c.restore();
}

// Master Deterministic Frame Renderer: renderAnomalocarisFrame(ctx, t)
export function renderAnomalocarisFrame(c, tRaw) {
  const t = clamp(tRaw, 0, ANOM_DURATION);
  c.save();

  // =========================================================================
  // SCENE 3 (25.55s -> 37.90s): Micro-Scale Compound Eye Interior
  // =========================================================================
  if (t >= 25.55 && t < 37.90) {
    drawCompoundEyeInterior(c, t);
    // Smooth amber flash cross-dissolve at scale-dive entry (25.55s) and exit (37.55s)
    if (t < 25.80) {
      const a = 1 - (t - 25.55) / 0.25;
      c.fillStyle = `rgba(250, 204, 18, ${a.toFixed(3)})`;
      c.fillRect(0, 0, ANOM_W, ANOM_H);
    }
    if (t >= 37.55) {
      const a = (t - 37.55) / 0.35;
      c.fillStyle = `rgba(50, 186, 238, ${a.toFixed(3)})`;
      c.fillRect(0, 0, ANOM_W, ANOM_H);
    }
    drawExplainerCaption(c, t);
    c.restore();
    return { scene: 'compound_eye', zoom: 1 };
  }

  // =========================================================================
  // SCENE 4 (37.90s -> 51.00s): Circular Jaw & Raptorial Arms Ventral Anatomy
  // =========================================================================
  if (t >= 37.90) {
    drawOralConeAnatomy(c, t);
    if (t < 38.20) {
      const a = 1 - (t - 37.90) / 0.30;
      c.fillStyle = `rgba(50, 186, 238, ${a.toFixed(3)})`;
      c.fillRect(0, 0, ANOM_W, ANOM_H);
    }
    drawExplainerCaption(c, t);
    c.restore();
    return { scene: 'oral_anatomy', zoom: 1 };
  }

  // =========================================================================
  // SCENES 1 & 2 (0.00s -> 25.55s): Cambrian Sea Reveal + Stickman Diver Scale + Logarithmic Scale-Dive!
  // =========================================================================
  const camX = t * 42;
  drawCambrianOcean(c, camX, 0, t);

  // Pre-dive pause & highlight on the Eye (24.4s -> 24.9s), then Logarithmic Dive (24.90s -> 25.55s) per `y1_kurzgesagt.md` §0.5 & §4.1!
  const highlightEye = clamp((t - 24.30) / 0.55);
  const diveP = clamp((t - 24.90) / 0.65);
  const diveE = KMO.cubicIn(diveP);
  const diveZ = diveP > 0 ? KMO.zlerp(1.0, 42.0, diveE) : 1.0;

  // Creature world anchor
  const creatureX = ANOM_W * 0.54;
  const creatureY = t < 13.0 ? 500 : lerp(500, 395, KMO.k75(seg(t, 13.0, 14.4)));
  const creatureScale = 1.48; // ~700px long (~1.0 meter scale vs ~1.75m Stickman Diver!)
  const eyeWorldX = creatureX + 174 * creatureScale;
  const eyeWorldY = creatureY - 58 * creatureScale;

  // Camera anchors onto the glowing compound eye as diveZ climbs 1 -> 42!
  const focusX = lerp(ANOM_W / 2, eyeWorldX, KMO.smooth(diveP));
  const focusY = lerp(ANOM_H / 2, eyeWorldY, KMO.smooth(diveP));

  c.save();
  c.translate(ANOM_W / 2, ANOM_H / 2);
  c.scale(diveZ, diveZ);
  c.translate(-focusX, -focusY);

  // Small Cambrian Trilobites (~3 cm finger-sized creatures!) swimming near bottom-left
  drawTinyTrilobite(c, 310, 845, 0.9, t, 0);
  drawTinyTrilobite(c, 420, 875, 0.75, t, 2.1);
  if (t >= 14.2 && t < 24.8) {
    drawKurzPill(c, {
      x: 345,
      y: 780,
      title: 'OTHER ANIMALS: ~3 cm',
      sub: 'FINGER-SIZED TRILOBITES',
      accent: KPAL.mint,
      progress: t - 14.2,
    });
  }

  // Mystery dark silhouette from 0->7.4s, then bioluminescent coral-amber reveal at 7.4s!
  const sil = 1 - KMO.k75(seg(t, 7.35, 8.65));
  drawAnomalocaris(c, {
    x: creatureX,
    y: creatureY + Math.sin(t * 2.1) * 9,
    scale: creatureScale,
    t,
    silhouette: sil,
    highlightEye,
    curlArms: 0.32,
  });

  // 1.0 METER Precision Scale Bracket above Anomalocaris (pops in at 17.5s!)
  if (t >= 17.45 && diveP < 0.25) {
    const bp = KMO.backOut(clamp((t - 17.45) / 0.45), 1.2);
    const x0 = creatureX - 365;
    const x1 = creatureX + 345;
    const by = creatureY - 195;
    c.save();
    c.globalAlpha = clamp((t - 17.45) / 0.25);
    c.strokeStyle = KPAL.amber;
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x0, by + 16);
    c.lineTo(x0, by);
    c.lineTo(x0 + (x1 - x0) * bp, by);
    if (bp > 0.95) c.lineTo(x1, by + 16);
    c.stroke();

    c.fillStyle = KPAL.amber;
    c.font = '800 28px sans-serif';
    c.textAlign = 'center';
    c.fillText('~ 1.0 METER LONG  (GIANT OF THE CAMBRIAN)', (x0 + x1) / 2, by - 18);
    c.restore();
  }

  // Stickman Scuba Diver (~1.75m human scale comparison!) swims in at 20.5s!
  if (t >= 20.50) {
    const swimIn = KMO.k75(clamp((t - 20.50) / 1.15));
    const diverX = lerp(ANOM_W + 260, creatureX + 110, swimIn);
    const diverY = 695;
    drawStickmanDiver(c, { x: diverX, y: diverY, scale: 1.55, t });

    if (t >= 21.40 && diveP < 0.2) {
      drawKurzPill(c, {
        x: diverX + 10,
        y: diverY + 115,
        title: 'HUMAN STICKMAN DIVER (1.75 m)',
        sub: 'SIZE COMPARISON SCALE',
        accent: KPAL.cyan,
        progress: t - 21.40,
      });
    }
  }

  c.restore(); // end world camera

  // Scene 1 & 2 Screen-Space Kurzgesagt Timeline & Taxonomy Pills
  if (t >= 0.45 && t < 12.8) {
    drawKurzPill(c, {
      x: ANOM_W / 2,
      y: 120,
      title: '500 MILLION YEARS AGO · CAMBRIAN OCEAN',
      sub: '250 MILLION YEARS BEFORE DINOSAURS',
      accent: KPAL.cyan,
      progress: t - 0.45,
    });
  }
  if (t >= 9.65 && t < 17.2) {
    drawKurzPill(c, {
      x: creatureX,
      y: t < 13.0 ? 810 : 120,
      title: t < 13.1 ? 'ANOMALOCARIS' : 'ANOMALOCARIS  =  "STRANGE SHRIMP"',
      sub: 'RADIODONT · BURGESS SHALE FOSSIL',
      accent: KPAL.coralHi,
      progress: t - 9.65,
    });
  }

  // Final frames of Scale-Dive fill screen with pure glowing eye amber so cut at 25.55s is invisible!
  if (diveP > 0.72) {
    const a = seg(diveP, 0.72, 1.0);
    c.fillStyle = `rgba(250, 204, 18, ${a.toFixed(3)})`;
    c.fillRect(0, 0, ANOM_W, ANOM_H);
  }

  drawExplainerCaption(c, t);
  c.restore();

  return { scene: diveP > 0 ? 'scale_dive' : 'cambrian_sea', zoom: diveZ };
}
