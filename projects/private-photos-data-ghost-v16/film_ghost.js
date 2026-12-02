// Monarch V16 — "Copy Chain / Data Ghost" proof film.
//
// Screen-native cinematic explainer: the frame IS the phone the viewer holds.
// All art is drawn at 1080x1920 in one canvas, then graded through the V12
// GOD-V2 composer (ACES, bloom, grain, halation, vignette) so the proof
// carries a finished film look instead of flat UI colours.

export const FPS = 30;
export const DURATION = 61.5;
export const TOTAL_FRAMES = Math.round(DURATION * FPS);

const C = {
  ink: '#070910',
  ink2: '#0C1018',
  vellum: '#ECE6D8',
  navy: '#16324F',
  navySoft: '#254A6E',
  coral: '#F26444',
  brass: '#E5B84B',
  slate: '#8FA6BE',
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / Math.max(1e-6, b - a));
  return t * t * (3 - 2 * t);
};
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOut = (x) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const lerp = (a, b, t) => a + (b - a) * t;

export const CAPTIONS = [
  { t0: 0.4, t1: 3.35, a: 'Photo delete kar di…', b: 'phir bhi gallery mein wapas.' },
  { t0: 3.6, t1: 6.55, a: 'Bin khaali kiya, tile gayab hua,', b: 'aur wahi tasveer dobara aa gayi.' },
  { t0: 6.8, t1: 10.9, a: 'Aap ne sirf reference hataya.', b: 'Copies delete nahi hui.' },
  { t0: 11.2, t1: 15.5, a: 'Ek photo = ek file?', b: 'Nahi. Paanch alag copies.' },
  { t0: 15.8, t1: 20.3, a: 'Gallery · Chat · Cloud', b: 'teen zinda copies, alag owners.' },
  { t0: 20.6, t1: 25.1, a: 'Cloud copy phone ke bahar', b: 'aap ke account mein rehti hai.' },
  { t0: 25.4, t1: 30.0, a: 'Paanch copies,', b: 'paanch alag delete raaste.' },
  { t0: 30.3, t1: 35.9, a: 'Har copy ka apna owner hai.', b: 'Sirf ek darwaza aap ke haath mein.' },
  { t0: 36.2, t1: 39.7, a: 'Pehla darwaza: bin khaali,', b: 'phir thumbnail cache clear.' },
  { t0: 40.0, t1: 43.9, a: 'Chat copy sender ke saath', b: 'hi delete hoti hai.' },
  { t0: 44.6, t1: 49.8, a: 'Aakhri darwaza: cloud account', b: 'ka recently-deleted folder.' },
  { t0: 50.1, t1: 55.9, a: 'Bin · cache · chat · cloud · account', b: 'paanchon band = asli delete.' },
  { t0: 56.3, t1: 61.2, a: 'Delete tab hota hai', b: 'jab har darwaza band ho.' },
];

// ---------------------------------------------------------------------------
// primitives
// ---------------------------------------------------------------------------
function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, r, fill, stroke, lw = 2) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function mono(ctx, text, x, y, size = 24, color = C.vellum, alpha = 1, weight = 500) {
  ctx.save();
  ctx.globalAlpha = ctx.globalAlpha * alpha;
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "IBM Plex Mono", monospace`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function grotesk(ctx, text, x, y, size, color = C.vellum, alpha = 1, weight = 700, align = 'left') {
  ctx.save();
  ctx.globalAlpha = ctx.globalAlpha * alpha;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.font = `${weight} ${size}px "Space Grotesk", sans-serif`;
  ctx.fillText(text, x, y);
  ctx.restore();
}

// masked type reveal (left -> right), the classic reference-style entrance
function revealText(ctx, text, x, y, size, progress, color, weight = 700, family = 'Space Grotesk') {
  const p = clamp01(progress);
  if (p <= 0) return;
  ctx.save();
  ctx.beginPath();
  const w = ctx.measureText(text).width;
  ctx.font = `${weight} ${size}px "${family}", sans-serif`;
  const full = ctx.measureText(text).width;
  ctx.rect(x - 6, y - size * 1.1, (full + 18) * p, size * 1.5);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "${family}", sans-serif`;
  ctx.fillText(text, x, y);
  ctx.restore();
  void w;
}

function wrapLines(ctx, text, maxW, size, weight = 500, family = 'Space Grotesk') {
  ctx.font = `${weight} ${size}px "${family}", sans-serif`;
  const words = text.split(' ');
  const out = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = test;
  }
  if (line) out.push(line);
  return out;
}

// ---------------------------------------------------------------------------
// backdrop: drafting desk in the dark, warm lamp top-left
// ---------------------------------------------------------------------------
let grainTile = null;
let loopLayer = null;
function makeGrain() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 190;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 26;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function drawBackdrop(ctx, W, H, t) {
  ctx.fillStyle = '#04060A';
  ctx.fillRect(0, 0, W, H);

  const g = ctx.createRadialGradient(W * 0.14, H * -0.08, 30, W * 0.14, H * -0.08, H * 0.95);
  g.addColorStop(0, 'rgba(229,184,75,0.16)');
  g.addColorStop(0.4, 'rgba(229,184,75,0.04)');
  g.addColorStop(1, 'rgba(4,6,10,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const cg = ctx.createRadialGradient(W * 1.0, H * 0.75, 60, W * 1.0, H * 0.75, H * 0.8);
  cg.addColorStop(0, 'rgba(30,64,98,0.22)');
  cg.addColorStop(1, 'rgba(4,6,10,0)');
  ctx.fillStyle = cg;
  ctx.fillRect(0, 0, W, H);

  // drafting grid, drifting a hair with time so nothing feels frozen
  const drift = (t * 6) % 60;
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(236,230,216,0.032)';
  ctx.beginPath();
  for (let x = -60 + drift; x < W + 60; x += 60) {
    ctx.moveTo(x, 0); ctx.lineTo(x, H);
  }
  for (let y = -60 + drift * 0.4; y < H + 60; y += 60) {
    ctx.moveTo(0, y); ctx.lineTo(W, y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(236,230,216,0.055)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = -300 + drift; x < W + 300; x += 300) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  ctx.stroke();
}

function drawVignette(ctx, W, H, strength = 0.55) {
  const g = ctx.createRadialGradient(W / 2, H * 0.46, H * 0.22, W / 2, H * 0.46, H * 0.78);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawGrain(ctx, W, H, t) {
  if (!grainTile) grainTile = makeGrain();
  const pat = ctx.createPattern(grainTile, 'repeat');
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.translate((t * 977) % 256, (t * 613) % 256);
  ctx.fillStyle = pat;
  ctx.fillRect(-256, -256, W + 512, H + 512);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// photo tile art (no faces, no copyrighted material): warm window + lamp
// ---------------------------------------------------------------------------
function photoArt(ctx, x, y, w, h, seed = 0, dim = 0) {
  ctx.save();
  rr(ctx, x, y, w, h, Math.max(3, w * 0.05));
  ctx.clip();
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#5A4433');
  g.addColorStop(0.45, '#9C7550');
  g.addColorStop(1, '#221A1B');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  // window light shaft
  ctx.fillStyle = 'rgba(255,228,184,0.30)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.10, y + h);
  ctx.lineTo(x + w * 0.40, y);
  ctx.lineTo(x + w * 0.60, y);
  ctx.lineTo(x + w * 0.30, y + h);
  ctx.fill();

  // lamp
  ctx.fillStyle = 'rgba(22,17,17,0.75)';
  ctx.beginPath();
  ctx.roundRect(x + w * (0.58 + seed * 0.02), y + h * 0.30, w * 0.20, h * 0.52, w * 0.04);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,201,124,0.92)';
  ctx.beginPath();
  ctx.arc(x + w * (0.68 + seed * 0.02), y + h * 0.58, w * 0.045, 0, Math.PI * 2);
  ctx.fill();

  // soft top light
  const tg = ctx.createLinearGradient(x, y, x, y + h * 0.5);
  tg.addColorStop(0, 'rgba(255,236,206,0.16)');
  tg.addColorStop(1, 'rgba(255,236,206,0)');
  ctx.fillStyle = tg;
  ctx.fillRect(x, y, w, h * 0.5);

  if (dim > 0) {
    ctx.fillStyle = `rgba(7,9,16,${dim})`;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// SCENE 1 — gallery / the tile that comes back  (0.0 - 11.0)
// ---------------------------------------------------------------------------
function drawGallery(ctx, W, H, t) {
  const enter = easeOut(smooth(0.0, 0.9, t));
  const s = lerp(1.12, 1.0, enter);

  ctx.save();
  ctx.translate(W / 2, H * 0.44);
  ctx.scale(s, s);
  ctx.translate(-W / 2, -H * 0.44);

  // header
  grotesk(ctx, 'Gallery', 84, 268, 76, C.vellum, 1, 700);
  const count = t < 4.4 ? '6 photos' : '5 photos';
  mono(ctx, `${count}  ·  Trash 1`, 84, 318, 26, C.slate, 0.9);

  // grid 3 x 3
  const gx = 72, gy = 372, gw = W - 144, gap = 22;
  const cw = (gw - gap * 2) / 3;
  const chh = cw * 1.155;
  const heroIdx = 4;
  for (let i = 0; i < 6; i++) {
    const cx = gx + (i % 3) * (cw + gap);
    const cy = gy + Math.floor(i / 3) * (chh + gap);
    const gone = i === heroIdx && t > 4.15 && t < 6.1;
    if (gone) {
      ctx.save();
      ctx.strokeStyle = 'rgba(236,230,216,0.14)';
      ctx.setLineDash([10, 10]);
      ctx.lineWidth = 2;
      rr(ctx, cx, cy, cw, chh, 10);
      ctx.stroke();
      ctx.restore();
      continue;
    }
    if (i === heroIdx) {
      const dim = t > 4.15 ? 0 : 0;
      photoArt(ctx, cx, cy, cw, chh, 0, dim);
      // coral flag ring once it returns
      const back = smooth(6.05, 6.6, t);
      if (back > 0.01) {
        ctx.save();
        ctx.globalAlpha = back;
        ctx.strokeStyle = C.coral;
        ctx.lineWidth = 5;
        rr(ctx, cx, cy, cw, chh, 10);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      photoArt(ctx, cx, cy, cw, chh, 0.6 + (i % 3) * 0.12, 0.55 + (i % 4) * 0.06);
    }
  }

  // the tap reticle on the hero tile
  const tapIn = smooth(3.55, 3.85, t);
  const tapOut = 1 - smooth(4.3, 4.7, t);
  if (tapIn > 0 && tapOut > 0) {
    const cx = gx + (heroIdx % 3) * (cw + gap) + cw / 2;
    const cy = gy + Math.floor(heroIdx / 3) * (chh + gap) + chh / 2;
    const pulse = 0.5 + 0.5 * Math.sin((t - 3.5) * 9);
    ctx.save();
    ctx.globalAlpha = Math.min(tapIn, tapOut);
    ctx.strokeStyle = C.coral;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 62 + pulse * 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha *= 0.55;
    ctx.fillStyle = C.coral;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // selection bar -> delete
  const barIn = smooth(3.2, 3.6, t);
  if (barIn > 0) {
    const y = H * 0.571;
    ctx.save();
    ctx.globalAlpha = barIn * (1 - smooth(4.5, 4.9, t));
    panel(ctx, 72, y, W - 144, 132, 22, 'rgba(18,22,30,0.92)', 'rgba(236,230,216,0.22)');
    mono(ctx, '1 selected', 100, y + 52, 26, C.vellum, 0.86);
    mono(ctx, 'IMG_2026 · 12:41 · 4.2 MB', 100, y + 92, 22, C.slate, 0.7);

    const press = smooth(3.9, 4.05, t);
    panel(ctx, W - 336, y + 34, 232, 66, 14, press > 0.4 ? '#FFD9CF' : C.coral, null);
    grotesk(ctx, 'Delete', W - 220, y + 80, 32, press > 0.4 ? C.coral : '#0B0E14', 1, 700, 'center');
    ctx.restore();
  }

  // trash row: 1 item, then emptying
  const trashIn = smooth(4.2, 4.6, t);
  if (trashIn > 0) {
    const y = H * 0.632;
    ctx.save();
    ctx.globalAlpha = trashIn * (1 - smooth(6.3, 6.8, t));
    panel(ctx, 72, y, W - 144, 104, 18, 'rgba(18,22,30,0.72)', 'rgba(236,230,216,0.18)');
    const emptied = smooth(5.1, 5.5, t);
    mono(ctx, 'Trash', 100, y + 44, 26, C.vellum, 0.9);
    mono(ctx, emptied > 0.5 ? 'empty · deleted forever' : '1 item · IMG_2026', 100, y + 84, 22,
      emptied > 0.5 ? C.slate : C.coral, 0.8);
    if (emptied > 0.5) {
      ctx.save();
      ctx.strokeStyle = C.slate;
      ctx.globalAlpha = ctx.globalAlpha * emptied * 0.85;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(96, y + 48);
      ctx.lineTo(96 + 118 * emptied, y + 42);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // restore toast when the tile returns
  const toast = smooth(6.1, 6.45, t);
  if (toast > 0) {
    const fadeToast = 1 - smooth(7.4, 8.1, t);
    const y = H * 0.700;
    ctx.save();
    ctx.globalAlpha = fadeToast;
    ctx.save();
    ctx.globalAlpha = toast;
    panel(ctx, 120, y, W - 240, 96, 18, 'rgba(8,11,17,0.88)', 'rgba(242,100,68,0.85)', 3);
    mono(ctx, 'RESTORED · same pixels', W / 2, y + 58, 27, C.coral, 1, 600);
    ctx.restore();
    ctx.restore();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// SCENE 2 — copy cards fan out of the single tile (11.0 - 25.2)
// ---------------------------------------------------------------------------
const LANES = [
  { n: '01', owner: 'Gallery app', detail: 'bin + thumbnail cache' },
  { n: '02', owner: 'Chat app', detail: 'received copy, both sides' },
  { n: '03', owner: 'Cloud account', detail: 'upload survives delete' },
  { n: '04', owner: 'Backup / 2nd', detail: 'another account holds it' },
  { n: '05', owner: 'Screenshots', detail: 'a copy with no undo' },
];

function drawCopyCards(ctx, W, H, t) {
  const out = 1 - smooth(24.4, 25.2, t);
  const inP = smooth(11.0, 11.6, t);
  ctx.save();
  ctx.globalAlpha = inP * out;

  // title
  const titleP = smooth(11.2, 11.9, t);
  revealText(ctx, 'ONE PHOTO', 84, 236, 54, titleP, C.slate, 600, 'IBM Plex Mono');
  revealText(ctx, 'FIVE COPIES', 84, 316, 96, smooth(11.4, 12.2, t), C.vellum, 700);

  // the tile that splits: 5 cards stacked in 2.5D depth
  const cx = W / 2;
  const by = 480;
  const spreadP = easeInOut(smooth(11.6, 13.4, t));
  const alignP = easeInOut(smooth(15.4, 17.2, t));
  const layP = easeInOut(smooth(24.4, 25.2, t));

  const cardW = lerp(560, 900, alignP);
  const cardH = lerp(470, 176, alignP);

  for (let i = LANES.length - 1; i >= 0; i--) {
    const lane = LANES[i];
    const stagger = clamp01((t - (11.5 + i * 0.22)) / 1.4);
    const depth = (i - 2);
    // stage A: fanned stack
    const fanX = cx + depth * 34;
    const fanY = by + 300 + Math.abs(depth) * 14;
    const fanS = 1.16 - Math.abs(depth) * 0.05;
    // stage B: aligned rows
    const rowY = 520 + i * 214;
    const rowX = 84;
    const px = lerp(fanX, rowX + cardW / 2, alignP);
    const py = lerp(fanY, rowY + cardH / 2, alignP);
    const pw2 = lerp(cardW * 0.62, cardW, alignP);
    const ph2 = lerp(cardH * 0.78, cardH, alignP);
    const scale = fanS;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(lerp(depth * 0.055, 0, alignP));
    ctx.scale(scale, scale);
    ctx.globalAlpha = inP * out * stagger * (1 - layP * 0.15);

    const x = -pw2 / 2;
    const y = -ph2 / 2;

    // card shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 18;
    panel(ctx, x, y, pw2, ph2, 22, 'rgba(232,236,242,0.96)', null);
    ctx.restore();

    // card content: art on top, label below (works flat and stacked)
    const artW = lerp(pw2 - 44, ph2 - 44, alignP);
    photoArt(ctx, x + 22, y + 22, artW, ph2 - 44, i * 0.1, 0);

    const labelA = clamp01((alignP - 0.55) / 0.35);
    ctx.save();
    ctx.globalAlpha *= labelA;
    const tx = x + ph2 + 8;
    mono(ctx, `COPY ${lane.n}`, tx, y + 52, 27, C.coral, 1, 600);
    grotesk(ctx, lane.owner, tx, y + 116, 52, C.ink, 1, 700);
    const detailLines = wrapLines(ctx, lane.detail, pw2 - ph2 - 90, 26, 500, 'IBM Plex Mono');
    detailLines.slice(0, 2).forEach((ln, k) => {
      mono(ctx, ln, tx, y + 158 + k * 34, 26, '#28394D', 0.90);
    });

    // status pill sits on the card's midline so it never hits the detail line
    const pillW = 186;
    panel(ctx, x + pw2 - pillW - 22, y + 66, pillW, 42, 21, 'rgba(22,50,79,0.10)', 'rgba(22,50,79,0.34)', 2);
    mono(ctx, i === 0 ? 'yours · undo' : 'outside you', x + pw2 - pillW - 2, y + 95, 20, '#1F3652', 0.9, 600);
    ctx.restore();

    // coral edge motif
    ctx.fillStyle = C.coral;
    ctx.fillRect(x, y + 26, 6, ph2 - 52);
    ctx.restore();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// SCENE 3 — cloud lane ignition + owner push (20.4 - 35.8)
// ---------------------------------------------------------------------------
function drawOwnerAct(ctx, W, H, t) {
  const inP = smooth(20.5, 21.1, t);
  const out = 1 - smooth(35.0, 35.8, t);
  if (inP <= 0 || out <= 0) return;

  ctx.save();
  ctx.globalAlpha = inP * out;

  const pushP = easeInOut(smooth(25.3, 30.0, t));
  const zoomP = easeInOut(smooth(30.2, 35.6, t));

  const cards = [
    { n: '01', owner: 'Gallery app', ok: true, note: 'you can empty this' },
    { n: '02', owner: 'Chat app', ok: false, note: 'needs both phones' },
    { n: '03', owner: 'Cloud account', ok: false, note: 'delete on the web' },
    { n: '04', owner: 'Backup', ok: false, note: 'second account' },
    { n: '05', owner: 'Screenshots', ok: false, note: 'only if you find them' },
  ];

  const laneY = (i) => 548 + i * 196;
  const focus = 2; // cloud lane

  // ignition sweep on the cloud lane
  const sweep = smooth(20.7, 22.4, t);
  cards.forEach((c, i) => {
    const y = laneY(i);
    const stagger = clamp01((t - (20.8 + i * 0.18)) / 0.9);
    const lit = i === focus ? smooth(21.2, 22.2, t) : smooth(30.6 + i * 0.12, 31.4 + i * 0.12, t);
    const rowX = 96;
    const rowW = W - 192;
    const lift = i === focus ? -zoomP * 14 : 0;

    ctx.save();
    ctx.globalAlpha = inP * out * stagger;
    ctx.translate(0, lift);

    panel(ctx, rowX, y, rowW, 164, 20,
      lit > 0.5 ? 'rgba(236,230,216,0.96)' : 'rgba(17,23,32,0.94)',
      lit > 0.5 ? null : 'rgba(236,230,216,0.16)');

    if (lit > 0.5) {
      // illuminated card (the copy currently proven)
      photoArt(ctx, rowX + 20, y + 24, 116, 116, i * 0.1, 0);
      mono(ctx, `COPY ${c.n}`, rowX + 160, y + 56, 26, C.coral, 1, 600);
      grotesk(ctx, c.owner, rowX + 160, y + 114, 48, C.ink, 1, 700);
      mono(ctx, c.note, rowX + 160, y + 150, 22, '#16293C', 0.95);
    } else {
      ctx.save();
      ctx.globalAlpha *= 0.9;
      photoArt(ctx, rowX + 20, y + 24, 116, 116, i * 0.1, 0.62);
      ctx.restore();
      mono(ctx, `COPY ${c.n}`, rowX + 160, y + 56, 26, C.slate, 0.9, 600);
      grotesk(ctx, c.owner, rowX + 160, y + 112, 48, C.vellum, 0.96, 700);
      mono(ctx, c.note, rowX + 160, y + 150, 22, C.slate, 0.88);
    }

    // owner chip
    const chipW = 236;
    panel(ctx, rowX + rowW - chipW - 22, y + 108, chipW, 42, 21,
      lit > 0.5 ? 'rgba(242,100,68,0.14)' : 'rgba(236,230,216,0.08)',
      lit > 0.5 ? 'rgba(242,100,68,0.85)' : 'rgba(236,230,216,0.18)', 2);
    mono(ctx, c.ok ? 'OWNER: YOU' : 'OWNER: NOT YOU', rowX + rowW - chipW - 2, y + 138, 19,
      lit > 0.5 ? '#16293C' : C.slate, 0.95, 600);

    ctx.restore();
  });

  // ignition sweep highlight bar travelling over the cloud lane
  if (sweep > 0 && sweep < 1) {
    const y = laneY(focus);
    const barX = 96 + sweep * (W - 192);
    ctx.save();
    const grad = ctx.createLinearGradient(barX - 160, 0, barX + 40, 0);
    grad.addColorStop(0, 'rgba(229,184,75,0)');
    grad.addColorStop(0.7, 'rgba(229,184,75,0.38)');
    grad.addColorStop(1, 'rgba(255,240,208,0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(barX - 160, y, 200, 164);
    ctx.restore();
  }

  // headline for the push act
  if (t >= 25.3) {
    revealText(ctx, 'WHO HOLDS IT?', 96, 236, 46, smooth(25.4, 26.2, t), C.slate, 600, 'IBM Plex Mono');
    revealText(ctx, 'OWNER = WHO DELETES', 92, 356, 76, smooth(25.6, 26.6, t), C.vellum, 700);
  } else {
    revealText(ctx, 'COPY 03 LIVES', 96, 236, 46, smooth(20.8, 21.6, t), C.slate, 600, 'IBM Plex Mono');
    revealText(ctx, 'OUTSIDE THE PHONE', 92, 356, 84, smooth(21.0, 22.0, t), C.vellum, 700);
  }

  // dolly-zoom stamp for the owner reveal
  const stamp = smooth(32.4, 32.9, t) * (1 - smooth(34.6, 35.2, t));
  if (stamp > 0.01) {
    ctx.save();
    ctx.globalAlpha = stamp * out;
    ctx.translate(W / 2, H * 0.735);
    ctx.rotate(-0.04);
    ctx.fillStyle = 'rgba(6,9,14,0.86)';
    rr(ctx, -372, -104, 744, 208, 14);
    ctx.fill();
    ctx.strokeStyle = C.coral;
    ctx.lineWidth = 7;
    rr(ctx, -372, -104, 744, 208, 14);
    ctx.stroke();
    grotesk(ctx, 'NOT ALWAYS YOU', 0, -10, 72, C.coral, 1, 700, 'center');
    mono(ctx, 'the copy outlives the tile', 0, 52, 25, C.coral, 0.92, 600);
    ctx.restore();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// SCENE 4 — the checklist / closing the doors (35.8 - 56.2)
// ---------------------------------------------------------------------------
const CHECK_ROWS = [
  ['01', 'Gallery bin', 'empty it, then clear thumbnails', 36.6],
  ['02', 'Chat copies', 'delete on both sides', 40.2],
  ['03', 'Cloud account', 'recently deleted folder', 41.4],
  ['04', 'Backup / 2nd account', 'sign in and remove', 42.4],
  ['05', 'Screenshots', 'find them, then delete', 43.0],
];

function drawChecklist(ctx, W, H, t) {
  const inP = smooth(35.8, 36.5, t);
  const out = 1 - smooth(55.6, 56.2, t);
  if (inP <= 0 || out <= 0) return;

  ctx.save();
  ctx.globalAlpha = inP * out;

  const settle = easeInOut(smooth(50.0, 52.4, t));
  const gate = easeInOut(smooth(44.6, 45.6, t)) * (1 - easeInOut(smooth(49.1, 49.9, t)));
  const shrink = (1 - settle * 0.06) * (1 - gate * 0.30);

  ctx.save();
  ctx.translate(W / 2 - gate * 96, H * 0.5 - gate * 54);
  ctx.scale(shrink, shrink);
  ctx.translate(-W / 2, -H * 0.5);

  // sheet
  const sx = 72, sy = 330, sw = W - 144, sh = 1210;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 20;
  panel(ctx, sx, sy, sw, sh, 26, 'rgba(236,230,216,0.97)', null);
  ctx.restore();

  grotesk(ctx, 'DELETE CHECKLIST', sx + 46, sy + 96, 52, C.ink, 1, 700);
  mono(ctx, 'every door closed = real delete', sx + 46, sy + 142, 24, '#38506A', 0.85);

  ctx.strokeStyle = 'rgba(22,50,79,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx + 40, sy + 182);
  ctx.lineTo(sx + sw - 40, sy + 182);
  ctx.stroke();

  CHECK_ROWS.forEach((row, i) => {
    const [n, label, sub, at] = row;
    const y = sy + 250 + i * 158;
    const strike = easeInOut(smooth(at, at + 0.55, t));
    const appear = smooth(35.9 + i * 0.12, 36.6 + i * 0.12, t);
    ctx.save();
    ctx.globalAlpha *= appear;

    mono(ctx, n, sx + 48, y + 46, 34, strike > 0.5 ? C.coral : '#5D6E80', 1, 600);
    grotesk(ctx, label, sx + 128, y + 48, 50, C.ink, strike > 0.5 ? 0.55 : 1, 700);
    mono(ctx, sub, sx + 128, y + 94, 27, '#31465C', 0.85);

    // row rule
    ctx.strokeStyle = 'rgba(22,50,79,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx + 44, y + 118);
    ctx.lineTo(sx + sw - 44, y + 118);
    ctx.stroke();

    // coral strike-through with a hand-drawn wobble
    if (strike > 0.01) {
      ctx.save();
      ctx.strokeStyle = C.coral;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      const startX = sx + 110;
      const endX = startX + 430 * strike;
      ctx.beginPath();
      ctx.moveTo(startX, y + 28);
      ctx.quadraticCurveTo((startX + endX) / 2, y + 12 + 6 * Math.sin(i), endX, y + 30);
      ctx.stroke();
      ctx.restore();
      // check glyph
      ctx.save();
      ctx.globalAlpha *= smooth(at + 0.15, at + 0.6, t);
      ctx.strokeStyle = C.coral;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(sx + sw - 96, y + 40);
      ctx.lineTo(sx + sw - 74, y + 62);
      ctx.lineTo(sx + sw - 30, y + 6);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  });

  ctx.restore();

  // vault door: the last gate, revealed beside the pushed-aside sheet
  const gateP = easeInOut(smooth(44.6, 45.8, t));
  const gateOut = 1 - easeInOut(smooth(49.1, 49.8, t));
  if (gateP > 0.01 && gateOut > 0.01) {
    ctx.save();
    ctx.globalAlpha = gateP * gateOut;
    ctx.translate(W * 0.72, H * 0.56);
    const r = 248;
    const openP = easeInOut(smooth(44.8, 47.4, t));

    // shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.62)';
    ctx.shadowBlur = 70;
    ctx.shadowOffsetY = 30;
    ctx.fillStyle = '#7A5F2A';
    ctx.beginPath();
    ctx.arc(-openP * 26, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // door swings open then seats shut as the beat resolves
    const swing = (1 - openP) * 0.55;
    ctx.save();
    ctx.translate(-openP * 26, 0);
    ctx.rotate(-swing);

    ctx.save();
    ctx.scale(r / 196, r / 196);
    const dg = ctx.createRadialGradient(-70, -80, 24, 0, 0, 196);
    dg.addColorStop(0, '#FFF0C0');
    dg.addColorStop(0.34, '#E3C173');
    dg.addColorStop(0.72, '#B08A3C');
    dg.addColorStop(1, '#6C5226');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, 196, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(28,22,10,0.7)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 0, 190, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,246,214,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 166, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI + 1.6 * openP;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(46,36,16,0.74)';
      ctx.beginPath();
      ctx.roundRect(42, -12, 122, 24, 11);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,240,196,0.28)';
      ctx.beginPath();
      ctx.roundRect(44, -10, 116, 7, 4);
      ctx.fill();
      ctx.restore();
    }

    const hub = ctx.createRadialGradient(-10, -12, 4, 0, 0, 44);
    hub.addColorStop(0, '#FFF2C8');
    hub.addColorStop(0.6, '#C9A34A');
    hub.addColorStop(1, '#6B5227');
    ctx.fillStyle = hub;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = C.coral;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(0, 120);
    ctx.textAlign = 'center';
    mono(ctx, 'LOCKED', 0, 0, 26, 'rgba(30,22,10,0.75)', 1, 600);
    ctx.restore();
    ctx.restore();

    ctx.restore();

    // coral label beside the door
    ctx.save();
    ctx.globalAlpha *= smooth(46.4, 47.4, t);
    ctx.textAlign = 'left';
    mono(ctx, 'COPY 05 · CLOUD ACCOUNT', 96, H * 0.56 + 372, 28, C.coral, 1, 600);
    mono(ctx, 'the door you have to find', 96, H * 0.56 + 410, 24, C.vellum, 0.82, 500);
    ctx.restore();

    ctx.restore();
  }

  ctx.save();
  ctx.translate(W / 2 - gate * 96, H * 0.5 - gate * 54);
  ctx.scale(shrink, shrink);
  ctx.translate(-W / 2, -H * 0.5);

  // footer stamp once complete
  const done = smooth(52.6, 53.4, t);
  if (done > 0.01) {
    ctx.save();
    ctx.globalAlpha *= done;
    mono(ctx, '5 / 5 CLOSED · VERIFY ON THE DEVICE', sx + 46, sy + sh - 54, 24, C.coral, 1, 600);
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// SCENE 5 — loop back to the same tile (56.2 - 61.5)
// ---------------------------------------------------------------------------
function drawLoopReturn(ctx, W, H, t) {
  const inP = smooth(56.2, 56.9, t);
  if (inP <= 0) return;
  ctx.save();
  ctx.globalAlpha = inP;

  // the five doors close, left to right, on the same coral rhythm as the film
  const tag = ['BIN', 'CHAT', 'CLOUD', 'BACKUP', 'SHOTS'];
  const stripY = 372;
  const cellW = 158;
  const gap = 20;
  const totalW = 5 * cellW + 4 * gap;
  const x0 = (W - totalW) / 2;

  tag.forEach((label, i) => {
    const x = x0 + i * (cellW + gap);
    const a = smooth(56.5 + i * 0.22, 57.1 + i * 0.22, t);
    const close = smooth(57.4 + i * 0.28, 57.9 + i * 0.28, t);
    ctx.save();
    ctx.globalAlpha *= a;

    panel(ctx, x, stripY, cellW, 236, 16, 'rgba(13,18,26,0.92)', 'rgba(236,230,216,0.16)', 2);
    photoArt(ctx, x + 12, stripY + 12, cellW - 24, 132, i * 0.13, 0.30);
    grotesk(ctx, label, x + 14, stripY + 186, 27, C.vellum, 0.92, 700);
    mono(ctx, close > 0.5 ? 'closed' : 'open', x + 14, stripY + 216, 21,
      close > 0.5 ? C.coral : 'rgba(236,230,216,0.45)', 0.95, 600);

    if (close > 0.01) {
      ctx.strokeStyle = C.coral;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + 12, stripY + 150 + 6 * Math.sin(i));
      ctx.lineTo(x + 12 + (cellW - 24) * close, stripY + 144);
      ctx.stroke();
    }
    ctx.restore();
  });

  // the returned tile settles where the film opened, so frame N hands to frame 0
  const cx = W / 2;
  const cy = 940;
  const s = lerp(0.90, 1.0, easeInOut(smooth(56.6, 59.0, t)));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  photoArt(ctx, -168, -212, 336, 424, 0, 0);
  ctx.restore();
  ctx.strokeStyle = C.coral;
  ctx.lineWidth = 6;
  rr(ctx, -168, -212, 336, 424, 18);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  mono(ctx, 'same pixels · every door named', W / 2, 1246, 27, C.coral, 0.95, 600);
  ctx.restore();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// chrome: rails, act ticks, captions, grain, vignette, grade flashes
// ---------------------------------------------------------------------------
const ACTS = [0.0, 11.0, 25.2, 35.8, 50.0, 61.5];

function drawChrome(ctx, W, H, t, opts = {}) {
  // top rail
  mono(ctx, 'COPY CHAIN', 76, 86, 26, C.vellum, 0.72, 600);
  ctx.save();
  ctx.textAlign = 'right';
  mono(ctx, 'SHEET 01', W - 76, 86, 24, C.vellum, 0.42, 500);
  ctx.restore();

  // left act ticks
  const act = ACTS.findIndex((a, i) => t >= a && t < ACTS[i + 1]);
  for (let i = 0; i < 5; i++) {
    const y = 300 + i * 54;
    ctx.fillStyle = i === act ? C.coral : i < act ? 'rgba(236,230,216,0.40)' : 'rgba(236,230,216,0.14)';
    ctx.fillRect(40, y, 5, i === act ? 40 : 20);
  }

  // captions (suppressed for the poster cover)
  const cap = opts.captions === false ? null : CAPTIONS.find((c) => t >= c.t0 && t < c.t1);
  if (cap) {
    const a = Math.min(1, (t - cap.t0) / 0.16, (cap.t1 - t) / 0.18);
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);

    const lines = [cap.a, cap.b].filter(Boolean);
    let yy = H - 268;
    for (const line of lines) {
      let size = 68;
      ctx.font = `700 ${size}px "Space Grotesk", sans-serif`;
      while (ctx.measureText(line).width > W - 180 && size > 40) {
        size -= 2;
        ctx.font = `700 ${size}px "Space Grotesk", sans-serif`;
      }
      const tw = ctx.measureText(line).width;
      const bx = (W - tw) / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 22;
      ctx.fillStyle = 'rgba(247,243,233,0.98)';
      ctx.fillText(line, bx, yy);
      ctx.restore();
      yy += size + 22;
    }
    ctx.restore();
  }

  // coral grade flash on the hard act cuts
  [11.0, 35.8, 50.0].forEach((at) => {
    const d = Math.abs(t - at);
    if (d < 0.14) {
      ctx.save();
      ctx.globalAlpha = (1 - d / 0.14) * 0.16;
      ctx.fillStyle = C.coral;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  });

  drawVignette(ctx, W, H, 0.34);
}

// ---------------------------------------------------------------------------
// master frame
// ---------------------------------------------------------------------------
export function drawFrame(ctx, W, H, frameIndex, opts = {}) {
  const t = Math.min(DURATION - 1e-4, frameIndex / FPS);
  drawBackdrop(ctx, W, H, t);

  // global camera: slow drift + act-based push, shared by all scenes
  const push = 1 + 0.012 * Math.sin(t * 0.35) + (t > 11 && t < 25 ? 0.010 : 0);
  ctx.save();
  ctx.translate(W / 2, H * 0.48);
  ctx.scale(push, push);
  ctx.translate(-W / 2, -H * 0.48);

  if (t < 11.0) {
    drawGallery(ctx, W, H, t);
  } else if (t < 25.2) {
    drawCopyCards(ctx, W, H, t);
  } else if (t < 35.8) {
    drawOwnerAct(ctx, W, H, t);
  } else if (t < 56.2) {
    drawChecklist(ctx, W, H, t);
  } else {
    drawLoopReturn(ctx, W, H, t);
    // hand the last second back to the opening frame so the film loops invisibly
    const back = smooth(59.7, 61.30, t);
    if (back > 0.001) {
      if (!loopLayer) {
        loopLayer = document.createElement('canvas');
        loopLayer.width = W;
        loopLayer.height = H;
      }
      const lctx = loopLayer.getContext('2d');
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.clearRect(0, 0, W, H);
      drawGallery(lctx, W, H, 0.0);
      ctx.save();
      ctx.globalAlpha = back;
      ctx.drawImage(loopLayer, 0, 0);
      ctx.restore();
    }
  }

  ctx.restore();
  drawChrome(ctx, W, H, t, opts);
  return t;
}

export const SHOT_BOUNDARIES = ACTS;
