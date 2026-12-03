// ---------- compositor: shots, transitions, captions, grade ----------
const canvas = document.getElementById('c'); canvas.width = W; canvas.height = H;
const out = canvas.getContext('2d');
const buf = document.createElement('canvas'); buf.width = W; buf.height = H; const bctx = buf.getContext('2d');
const buf2 = document.createElement('canvas'); buf2.width = W; buf2.height = H; const b2ctx = buf2.getContext('2d');

const TOTAL_FRAMES = Math.round(DUR * FPS);

// ---- impact --------------------------------------------------------------
// This film is about precision, so there are no hit-stops: the voice and the
// picture must stay frame-locked. Impact comes from a squared trauma decay and
// a two-frame flash, which cost nothing in time.
const TRAUMA = [
  { t: EVT.hook_gear, a: .55 },
  { t: EVT.jump, a: .45 },
  { t: EVT.sync, a: .30 },
  { t: EVT.micros, a: .40 },
  { t: EVT.dead, a: .55 },
  { t: EVT.twist, a: .75 },
  { t: EVT.throw, a: .45 },
  { t: EVT.adult, a: .40 },
  { t: EVT.further, a: .85 },
  { t: EVT.cam, a: .55 },
  { t: EVT.loop, a: .35 },
];
function traumaAt(t) {
  let a = 0;
  for (const x of TRAUMA) {
    const d = t - x.t;
    if (d >= 0 && d < .9) a = Math.max(a, x.a * Math.pow(1 - d / .9, 2));
  }
  return a;
}

// grain tiles
const grains = [];
for (let k = 0; k < 4; k++) { const g = document.createElement('canvas'); g.width = g.height = 256; const gc = g.getContext('2d'); const id = gc.createImageData(256, 256); const R = rng(k + 11); for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (R() - .5) * 120; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } gc.putImageData(id, 0, 0); grains.push(g); }

// captions: word-chunks from words.js (CAPS), synced to the voice
function captionPlate(ctx, t) {
  const g = ctx.createLinearGradient(0, 1180, 0, 1920);
  g.addColorStop(0, 'rgba(4,6,12,0)');
  g.addColorStop(.42, 'rgba(4,6,12,.52)');
  g.addColorStop(.72, 'rgba(4,6,12,.76)');
  g.addColorStop(1, 'rgba(4,6,12,.88)');
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = g; ctx.fillRect(0, 1180, W, 760);
  ctx.restore();
}

// Word-level kinetic typography: the word being spoken is the loudest thing in
// the frame, spoken words stay as context, one emphasised word per line.
const EMPH = /gear|tiny|real|metre|microseconds|thirty|proof|twist|none|friction|further|machine|jump|gearbox|control|ten|twelve|1957|2013/i;
function captionLine(ctx, c, t) {
  try { ctx.letterSpacing = '0px'; } catch (e) {}
  const words = WORDS.filter(w => w.s < c.e + .001 && w.e > c.s - .001 && w.line === c.line);
  if (!words.length) return;
  let size = 78;
  ctx.font = `700 ${size}px Poppins`;
  const gap = 22;
  const widths = words.map(w => ctx.measureText(w.w).width);
  let total = widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
  if (total > 860) { size = Math.max(50, Math.floor(size * 860 / total)); ctx.font = `700 ${size}px Poppins`; }
  const ws = words.map(w => ctx.measureText(w.w).width);
  total = ws.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
  let x = -total / 2;
  const lineK = clamp((t - c.s) / .12);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(540, 1490);
  ctx.scale(.94 + .06 * backOut(lineK), .94 + .06 * backOut(lineK));
  words.forEach((w, i) => {
    const isCur = t >= w.s && t < w.e;
    const spoken = t >= w.e;
    const inK = clamp((t - (w.s - .06)) / .16);
    const pop = isCur ? 1.06 + .04 * Math.sin((t - w.s) * 22) : 1;
    const emph = EMPH.test(w.w);
    const col = isCur && emph ? PALG.gold : isCur ? '#ffffff' : spoken ? 'rgba(255,255,255,.86)' : 'rgba(255,255,255,.34)';
    ctx.save();
    ctx.translate(x + ws[i] / 2, 0);
    ctx.scale(pop * (0.86 + .14 * backOut(inK)), pop * (0.86 + .14 * backOut(inK)));
    ctx.globalAlpha = .15 + .85 * inK;
    ctx.shadowColor = 'rgba(0,0,0,.62)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
    if (isCur && emph) { ctx.shadowColor = 'rgba(247,195,95,.55)'; ctx.shadowBlur = 34; }
    text(ctx, w.w, 0, 0, size, col, 'rgba(10,10,16,.55)', 10, 'Poppins', 700);
    ctx.restore();
    if (isCur) {
      const prog = clamp((t - w.s) / Math.max(.001, w.e - w.s));
      ctx.save(); ctx.globalAlpha = .95;
      rrect(ctx, x + ws[i] / 2 - ws[i] / 2, size * .70, ws[i] * prog, size * .085, size * .045);
      ctx.fillStyle = emph ? PALG.gold : 'rgba(247,195,95,.55)'; ctx.fill();
      ctx.restore();
    }
    x += ws[i] + gap;
  });
  ctx.restore();
}
function drawCaption(ctx, t) {
  const c = CAPS.find(c => t >= c.s && t < c.e); if (!c) return;
  captionLine(ctx, c, t);
}

function renderShot(ctx, i, t) {
  const s = SHOTS[i];
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.save(); s.draw(ctx, t - s.start, t); ctx.restore();
}

// transitions: cut | punch | push | dip
function renderFrame(f) {
  const t = Math.min(f / FPS, SHOTS[SHOTS.length - 1].end - 1e-3);
  let i = SHOTS.findIndex(s => t >= s.start && t < s.end); if (i < 0) i = SHOTS.length - 1;
  const s = SHOTS[i], prev = SHOTS[i - 1], next = SHOTS[i + 1];
  const WT = .22;
  out.setTransform(1, 0, 0, 1, 0, 0); out.globalAlpha = 1; out.globalCompositeOperation = 'source-over'; out.filter = 'none';
  out.fillStyle = '#000'; out.fillRect(0, 0, W, H);
  renderShot(bctx, i, t);
  const pin = (i > 0 && s.tr !== 'cut' && t < s.start + WT) ? clamp((t - s.start) / WT) : -1;
  const pout = (next && next.tr !== 'cut' && i < SHOTS.length - 1 && t > s.end - WT) ? clamp((t - (s.end - WT)) / WT) : -1;
  if (pin >= 0 && s.tr === 'dip') {
    out.drawImage(buf, 0, 0);
    out.save(); out.globalAlpha = .55 * (1 - easeOut(pin)); out.fillStyle = '#05070c'; out.fillRect(0, 0, W, H); out.restore();
  } else if (pin >= 0 && s.tr === 'punch') {
    const e = easeOut(pin), sc = 1 + .16 * (1 - e);
    out.drawImage(buf, W / 2 - W * sc / 2, H / 2 - H * sc / 2, W * sc, H * sc);
  } else if (pin >= 0 && s.tr === 'push') {
    renderShot(b2ctx, i - 1, Math.min(t, prev.end - 1e-3));
    const e = easeInOut2(pin);
    out.drawImage(buf2, 0, -e * H * .55);
    out.drawImage(buf, 0, H * (1 - e));
  } else if (pout >= 0 && next.tr === 'push') {
    const e = easeInOut2(pout);
    out.drawImage(buf, 0, -e * H * .55);
  } else if (pout >= 0 && next.tr === 'punch') {
    const e = easeIn(pout), sc = 1 + .06 * e;
    out.drawImage(buf, W / 2 - W * sc / 2, H / 2 - H * sc / 2, W * sc, H * sc);
  } else { out.drawImage(buf, 0, 0); }

  // trauma shake: squared decay, translation + a hint of roll
  const tr = traumaAt(t);
  if (tr > .001) {
    const amp = tr * tr * 22, roll = tr * tr * .010;
    out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
    out.translate(540, 960); out.rotate(Math.sin(f * 3.1) * roll); out.translate(-540, -960);
    out.translate(Math.sin(f * 2.3) * amp, Math.cos(f * 3.7) * amp);
    out.drawImage(canvas, 0, 0); out.restore();
  }

  // post stack
  flashAt(t, f);
  bloom(canvas, .5);
  halation(canvas, .40 + .16 * (Math.max(0, Math.sin(t * .9)) * .3));
  aberrate(canvas, 1.0 + ((pout >= 0 || pin >= 0) ? 1.2 : 0));
  grade(t, f, s);
  lensAndDither(out, f);
  captionPlate(out, t);
  drawCaption(out, t);
}
window.renderFrame = renderFrame; window.TOTAL_FRAMES = TOTAL_FRAMES; window.DUR = DUR;
window.grab = (q = .93) => canvas.toDataURL('image/jpeg', q);
