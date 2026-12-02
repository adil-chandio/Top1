// ---------- compositor: shots, transitions, captions, grade ----------
const canvas = document.getElementById('c'); canvas.width = W; canvas.height = H;
const out = canvas.getContext('2d');
const buf = document.createElement('canvas'); buf.width = W; buf.height = H; const bctx = buf.getContext('2d');
const buf2 = document.createElement('canvas'); buf2.width = W; buf2.height = H; const b2ctx = buf2.getContext('2d');
const WARP = window.WARP || null;
function warpMap(x, from, to) { const A = WARP.anchors; if (x <= A[0][from]) return x - A[0][from] + A[0][to]; for (let i = 0; i < A.length - 1; i++) if (x <= A[i + 1][from]) { const k = (x - A[i][from]) / (A[i + 1][from] - A[i][from]); return A[i][to] + k * (A[i + 1][to] - A[i][to]); } const L = A[A.length - 1]; return x - L[from] + L[to]; }
const toOld = t => WARP ? warpMap(t, 1, 0) : t, toNew = t => WARP ? warpMap(t, 0, 1) : t;
window.SHOT_SPANS = SHOTS.map((s, i) => [toNew(s.start), i === SHOTS.length - 1 ? DUR : toNew(s.end)]);

// ---- trauma + hitstop ------------------------------------------------------
// A hit is not a bigger shake; it is a small freeze plus a squared trauma that
// decays. Every downbeat in the script gets one. (eachtouch / juicebox model)
const HITSTOPS = [
  { t: EVT.broke, d: .055, hold: 3 },        // "if you're broke"
  { t: EVT.advice, d: .055, hold: 2 },       // the bubble cracks
  { t: EVT.control_hit, d: .075, hold: 4 },  // CONTROL lands
].map(h => ({ ...h, end: h.t + h.hold / FPS }));
const TRAUMA = [
  { t: EVT.feed_in, a: .35 },
  { t: EVT.broke, a: .55 },
  { t: EVT.control_hit, a: 1.0 },
  { t: EVT.say, a: .3 },
].map(x => ({ ...x }));

// freeze the world clock inside a hitstop window (video-time, not audio-time)
function worldTime(tNew) {
  let t = tNew;
  for (const h of HITSTOPS) {
    if (tNew < h.t) break;
    if (tNew < h.end) return h.t;             // hold the frame
    t -= Math.min(h.end - h.t, tNew - h.t);   // then run the clock behind
  }
  return t;
}
function traumaAt(t) {
  let a = 0;
  for (const x of TRAUMA) {
    const d = t - x.t;
    if (d >= 0 && d < .9) a = Math.max(a, x.a * Math.pow(1 - d / .9, 2));
  }
  return a;
}
const TOTAL_FRAMES = Math.round(DUR * FPS);

// grain tiles
const grains = [];
for (let k = 0; k < 4; k++) { const g = document.createElement('canvas'); g.width = g.height = 256; const gc = g.getContext('2d'); const id = gc.createImageData(256, 256); const R = rng(k + 11); for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (R() - .5) * 120; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } gc.putImageData(id, 0, 0); grains.push(g); }

// captions: word-chunks from words.js (CAPS), synced to the voice, karaoke-highlighted
let capFont = null;
function captionPlate(ctx, t) {
  // a soft vertical ink gradient under the caption zone. It is invisible as a
  // shape, but it guarantees the words never fight the art behind them.
  const g = ctx.createLinearGradient(0, 1180, 0, 1920);
  g.addColorStop(0, 'rgba(4,6,12,0)');
  g.addColorStop(.42, 'rgba(4,6,12,.52)');
  g.addColorStop(.72, 'rgba(4,6,12,.74)');
  g.addColorStop(1, 'rgba(4,6,12,.86)');
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = g; ctx.fillRect(0, 1180, W, 760);
  ctx.restore();
}

// Word-level kinetic typography, zero dependencies.
// Research (vshukla7/remotion-captions-themes, Alrick92/kinetic-typography-pipeline,
// matinmonshizadeh/animation-handbook) converges on the same grammar: the word being
// spoken is the loudest thing in the frame, the words already spoken stay as context
// but step back, and the line lands with a small overshoot — never a fade.
// Emphasis is applied to ONE word per line, otherwise nothing is emphasised.
const EMPH = /broke|control|advice|afford|money|humble|everything|competing|posting|say|do|moment|meal|outfit|never|nothing/i;
function captionLine(ctx, c, t) {
  const words = WORDS.filter(w => w.s < c.e + .001 && w.e > c.s - .001 && w.line === c.line);
  if (!words.length) return;
  // one size for the whole line, fitted to the widest moment of the line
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
    const inK = clamp((t - (w.s - .06)) / .16);         // arrives a hair BEFORE the voice
    const pop = isCur ? 1.06 + .04 * Math.sin((t - w.s) * 22) : 1;
    const emph = EMPH.test(w.w);
    const col = isCur && emph ? '#ffd45a' : isCur ? '#ffffff' : spoken ? 'rgba(255,255,255,.86)' : 'rgba(255,255,255,.34)';
    ctx.save();
    ctx.translate(x + ws[i] / 2, 0);
    ctx.scale(pop * (0.86 + .14 * backOut(inK)), pop * (0.86 + .14 * backOut(inK)));
    ctx.globalAlpha = .15 + .85 * inK;
    ctx.shadowColor = 'rgba(0,0,0,.62)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
    if (isCur && emph) { ctx.shadowColor = 'rgba(255,190,90,.55)'; ctx.shadowBlur = 34; }
    text(ctx, w.w, 0, 0, size, col, 'rgba(10,10,16,.55)', 10, 'Poppins', 700);
    ctx.restore();
    // the underline tracks the CURRENT word only: one moving highlight, not a sweep
    if (isCur) {
      const prog = clamp((t - w.s) / Math.max(.001, w.e - w.s));
      ctx.save(); ctx.globalAlpha = .95;
      rrect(ctx, x + ws[i] / 2 - ws[i] / 2, size * .70, ws[i] * prog, size * .085, size * .045);
      ctx.fillStyle = emph ? '#ffd45a' : 'rgba(255,214,90,.55)'; ctx.fill();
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

// transitions
//  cut    — straight cut
//  whip   — two-frame slide with smear streaks
//  push   — the outgoing frame is shoved up out of frame as the new one rises
//  punch  — quick zoom-blur punch into the new shot
function renderFrame(f) {
  const tNew = f / FPS;
  // the world clock stops for 2-4 frames on the three hard beats, but the audio
  // never stops — that mismatch is what the ear reads as impact
  const tWorld = worldTime(tNew);
  const t = Math.min(toOld(tWorld), SHOTS[SHOTS.length - 1].end - 1e-3);
  let i = SHOTS.findIndex(s => t >= s.start && t < s.end); if (i < 0) i = SHOTS.length - 1;
  const s = SHOTS[i], prev = SHOTS[i - 1], next = SHOTS[i + 1];
  const WT = .24;
  out.setTransform(1, 0, 0, 1, 0, 0); out.globalAlpha = 1; out.globalCompositeOperation = 'source-over'; out.filter = 'none';
  out.fillStyle = '#000'; out.fillRect(0, 0, W, H);
  renderShot(bctx, i, t);
  // `tr` names the transition INTO a shot: incoming uses s.tr, outgoing uses next.tr
  const pin = (i > 0 && s.tr !== 'cut' && t < s.start + WT) ? clamp((t - s.start) / WT) : -1;
  const pout = (next && next.tr !== 'cut' && i < SHOTS.length - 1 && t > s.end - WT) ? clamp((t - (s.end - WT)) / WT) : -1;
  if (pin >= 0 && s.tr === 'whip') {
    renderShot(b2ctx, i - 1, Math.min(t, prev.end - 1e-3));
    const e = easeOut(pin), xo = -e * W * .62, xi = W * (1 - e), shove = 1 + .06 * Math.sin(pin * Math.PI);
    out.save();
    out.translate(W / 2, H / 2); out.scale(shove, shove); out.translate(-W / 2, -H / 2);
    out.drawImage(buf2, xo, 0); out.drawImage(buf, xi, 0);
    out.restore();
    out.save(); out.globalAlpha = Math.sin(pin * Math.PI) * .55;
    // soft dark seam in the middle of the move so the two frames read apart
    const sg = out.createLinearGradient(xi - 160, 0, xi + 120, 0);
    sg.addColorStop(0, 'rgba(10,4,20,0)'); sg.addColorStop(.5, 'rgba(10,4,20,.35)'); sg.addColorStop(1, 'rgba(10,4,20,0)');
    out.fillStyle = sg; out.fillRect(xi - 160, 0, 300, H);
    for (let k = 0; k < 14; k++) {
      const yy = (k * 149 + 40) % H, ln = 200 + ((k * 37) % 420), w = 3 + (k % 3) * 4;
      const g2 = out.createLinearGradient(xi - 40 - ln, 0, xi - 40, 0);
      g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(1, `rgba(255,255,255,${.55 - k * .02})`);
      out.fillStyle = g2; out.fillRect(xi - 40 - ln * e, yy, ln * e, w);
    }
    out.restore();
  } else if (pin >= 0 && s.tr === 'push') {
    renderShot(b2ctx, i - 1, Math.min(t, prev.end - 1e-3));
    const e = easeInOut2(pin), dy = -e * H, dy2 = H * (1 - e);
    out.drawImage(buf2, 0, dy); out.drawImage(buf, 0, dy2);
    out.save(); out.globalAlpha = Math.sin(pin * Math.PI) * .30; out.fillStyle = '#fff'; out.fillRect(0, 0, W, H); out.restore();
  } else if (pin >= 0 && s.tr === 'punch') {
    const e = easeOut(pin), sc = 1 + .3 * (1 - e);
    out.drawImage(buf, W / 2 - W * sc / 2, H / 2 - H * sc / 2, W * sc, H * sc);
    out.save(); out.globalAlpha = .45 * Math.pow(1 - e, 2); out.fillStyle = '#fff'; out.fillRect(0, 0, W, H); out.restore();
  } else if (pout >= 0 && next.tr === 'push') {
    const e = easeInOut2(pout), dy = -e * H * .92;
    out.drawImage(buf, 0, dy);
  } else if (pout >= 0 && next.tr === 'punch') {
    const e = easeIn(pout), sc = 1 + .12 * e;
    out.drawImage(buf, W / 2 - W * sc / 2, H / 2 - H * sc / 2, W * sc, H * sc);
  } else { out.drawImage(buf, 0, 0); }

  // ---- trauma shake: squared decay, translation + a hint of roll ----
  const tr = traumaAt(tNew);
  if (tr > .001) {
    const amp = tr * tr * 26, roll = tr * tr * .012;
    out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
    out.translate(540, 960); out.rotate(Math.sin(f * 3.1) * roll); out.translate(-540, -960);
    out.translate(Math.sin(f * 2.3) * amp, Math.cos(f * 3.7) * amp);
    out.drawImage(canvas, 0, 0); out.restore();
  }

  // ---- post stack ----
  flashAt(tNew, f);
  bloom(canvas, .5);
  // film halation: highlights bleed into the emulsion before the colour pass
  halation(canvas, .42 + .22 * (Math.max(0, Math.sin(tNew * .9)) * .3));
  aberrate(canvas, 1.1 + ((pout >= 0 || pin >= 0) ? 1.4 : 0));
  grade(tNew, f, s);
  lensAndDither(out, f);
  captionPlate(out, tNew);
  drawCaption(out, tNew);
}
window.renderFrame = renderFrame; window.TOTAL_FRAMES = TOTAL_FRAMES; window.DUR = DUR;
window.grab = (q = .93) => canvas.toDataURL('image/jpeg', q);
