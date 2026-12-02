// ---------- compositor: shots, transitions, captions, grade ----------
const canvas = document.getElementById('c'); canvas.width = W; canvas.height = H;
const out = canvas.getContext('2d');
const buf = document.createElement('canvas'); buf.width = W; buf.height = H; const bctx = buf.getContext('2d');
const buf2 = document.createElement('canvas'); buf2.width = W; buf2.height = H; const b2ctx = buf2.getContext('2d');
const WARP = window.WARP || null;
function warpMap(x, from, to) { const A = WARP.anchors; if (x <= A[0][from]) return x - A[0][from] + A[0][to]; for (let i = 0; i < A.length - 1; i++) if (x <= A[i + 1][from]) { const k = (x - A[i][from]) / (A[i + 1][from] - A[i][from]); return A[i][to] + k * (A[i + 1][to] - A[i][to]); } const L = A[A.length - 1]; return x - L[from] + L[to]; }
const toOld = t => WARP ? warpMap(t, 1, 0) : t, toNew = t => WARP ? warpMap(t, 0, 1) : t;
// DUR, the reel length in seconds, comes from words.js
window.SHOT_SPANS = SHOTS.map((s, i) => [toNew(s.start), i === SHOTS.length - 1 ? DUR : toNew(s.end)]);
const TOTAL_FRAMES = Math.round(DUR * FPS);

// grain tiles
const grains = [];
for (let k = 0; k < 4; k++) { const g = document.createElement('canvas'); g.width = g.height = 256; const gc = g.getContext('2d'); const id = gc.createImageData(256, 256); const R = rng(k + 11); for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (R() - .5) * 120; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } gc.putImageData(id, 0, 0); grains.push(g); }

// captions: the chunks come from words.js (CAPS = [{text, s, e}]), one or two words each, timed to the voice
function drawCaption(ctx, t) {
  const c = CAPS.find(c => t >= c.s && t < c.e); if (!c) return;
  const k = clamp((t - c.s) / .1); const sc = .82 + .18 * backOut(k);
  let size = 74; ctx.font = `700 ${size}px Poppins`; const mw = ctx.measureText(c.text).width; if (mw > 860) size = Math.floor(size * 860 / mw);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.translate(540, 1345); ctx.scale(sc, sc);
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  text(ctx, c.text, 0, 0, size, '#fff', '#111', 13, 'Poppins', 700);
  ctx.shadowColor = 'transparent'; text(ctx, c.text, 0, 0, size, '#fff', '#111', 0, 'Poppins', 700);
  ctx.restore();
}
function renderShot(ctx, i, t) {
  const s = SHOTS[i];
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.save(); s.draw(ctx, t - s.start, t); ctx.restore();
}
function blit(src, dx, blur) {
  out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
  if (blur <= 2) { out.drawImage(src, dx, 0); out.restore(); return; }
  // whip smear: stretch a backdrop to cover the gap, then paint opaque source strips
  // whose x positions fan out across the blur width — no see-through ghosting.
  out.drawImage(src, 0, 0, W, H, -W * .3, 0, W * 1.6, H);
  const N = 34, sw = W / N;
  for (let i = 0; i < N; i++) {
    const sx = i * sw, k = i / (N - 1) - .5;
    out.drawImage(src, sx, 0, sw + 2, H, sx + dx + k * blur, 0, sw + 3, H);
  }
  out.restore();
}
function renderFrame(f) {
  const tNew = f / FPS; const t = Math.min(toOld(tNew), SHOTS[SHOTS.length - 1].end - 1e-3);
  let i = SHOTS.findIndex(s => t >= s.start && t < s.end); if (i < 0) i = SHOTS.length - 1;
  const s = SHOTS[i], prev = SHOTS[i - 1];
  const WT = .2; // whip length (6 frames)
  out.setTransform(1, 0, 0, 1, 0, 0); out.globalAlpha = 1; out.globalCompositeOperation = 'source-over'; out.fillStyle = '#000'; out.fillRect(0, 0, W, H);
  renderShot(bctx, i, t);
  // incoming whip: previous shot slides out left while this one slides in from the right
  const p = (prev && prev.tr === 'whip' && t < s.start + WT) ? clamp((t - s.start) / WT) : -1;
  if (p >= 0) {
    renderShot(b2ctx, i - 1, Math.min(t, prev.end - 1e-3));
    const e = easeOut(p), xo = -e * W * .55, xi = W * (1 - e);
    out.drawImage(buf2, xo, 0);
    out.drawImage(buf, xi, 0);
    out.save(); out.globalAlpha = Math.sin(p * Math.PI) * .55;
    for (let k = 0; k < 7; k++) { const yy = (k * 317 + 90) % H, ln = 260 + (k % 3) * 200; out.fillStyle = 'rgba(255,255,255,.5)'; out.fillRect(xi - 40 - ln * (1 - e), yy, ln, 6 + (k % 2) * 6); }
    out.restore();
  } else { out.drawImage(buf, 0, 0); }
  // grade: vignette + grain
  out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
  const g = out.createRadialGradient(540, 900, 500, 540, 960, 1250); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,5,20,.32)'); out.fillStyle = g; out.fillRect(0, 0, W, H);
  out.globalCompositeOperation = 'overlay'; out.globalAlpha = .07; const gr = grains[f % 4]; const pat = out.createPattern(gr, 'repeat'); out.fillStyle = pat; out.translate((f * 37) % 256, (f * 91) % 256); out.fillRect(-256, -256, W + 512, H + 512);
  out.restore();
  drawCaption(out, tNew);
}
window.renderFrame = renderFrame; window.TOTAL_FRAMES = TOTAL_FRAMES; window.DUR = DUR;
window.grab = (q = .93) => canvas.toDataURL('image/jpeg', q);
