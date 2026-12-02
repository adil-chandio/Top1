// ---------- post: bloom, chromatic aberration, rim light, depth of field, grade ----------
const scratch = document.createElement('canvas'); scratch.width = W; scratch.height = H;
const sctx = scratch.getContext('2d');

const lightCanvas = document.createElement('canvas'); lightCanvas.width = W / 4; lightCanvas.height = H / 4;
const lctx = lightCanvas.getContext('2d', { willReadFrequently: true });
const glowCanvas = document.createElement('canvas'); glowCanvas.width = W / 4; glowCanvas.height = H / 4;
const gctx = glowCanvas.getContext('2d');

// half-res copy used for out-of-focus layers
const hiCanvas = document.createElement('canvas'); hiCanvas.width = W; hiCanvas.height = H;
const hictx = hiCanvas.getContext('2d');

// Emissive-looking glow around bright colours. Build a light mask from the
// frame by keeping only pixels above a luminance threshold, blur it, screen it back.
// Highlights only: threshold the quarter-res frame in JS (predictable), keep the
// colour of the bright pixels, blur that mask back over the frame additively.
function bloom(src, amt = .5) {
  if (amt <= 0) return;
  const w = lightCanvas.width, h = lightCanvas.height;
  lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.filter = 'none';
  lctx.clearRect(0, 0, w, h); lctx.drawImage(src, 0, 0, w, h);
  const img = lctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const R = d[i], G = d[i + 1], B = d[i + 2];
    const mx = Math.max(R, G, B) / 255, mn = Math.min(R, G, B) / 255;
    const L = (.2126 * R + .7152 * G + .0722 * B) / 255;
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    // near-white speculars (all channels very high, no tint) or neon accents only
    const white = mn > .925 && (mx - mn) < .08;
    const neon = sat > .55 && L > .72;
    const kk = white || neon ? 1 : 0;
    d[i] = d[i] * kk; d[i + 1] = d[i + 1] * kk; d[i + 2] = d[i + 2] * kk; d[i + 3] = 255 * kk;
  }
  gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.clearRect(0, 0, w, h); gctx.putImageData(img, 0, 0);
  out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
  out.globalCompositeOperation = 'lighter';
  out.globalAlpha = amt * .30; out.filter = 'blur(7px)'; out.drawImage(glowCanvas, 0, 0, W, H);
  out.globalAlpha = amt * .20; out.filter = 'blur(30px)'; out.drawImage(glowCanvas, 0, 0, W, H);
  out.filter = 'none'; out.globalAlpha = 1; out.globalCompositeOperation = 'source-over';
  out.restore();
}

// thin chromatic fringing on the edges of frame
function aberrate(src, amt = 1.4) {
  if (amt <= 0) return;
  out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
  out.globalCompositeOperation = 'lighter';
  out.globalAlpha = .07;
  out.drawImage(src, -amt, 0, W, H);
  out.globalAlpha = .07;
  out.drawImage(src, amt, 0, W, H);
  out.restore();
}

// directional key light + soft shadow shaping: a big off-screen gradient
function rimLight(ctx, x, y, col = 'rgba(255,240,210,.22)', r = 900) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,240,210,0)');
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}

// radial blur zoom streaks from the frame centre (camera punch-ins)
function zoomBlur(src, centre, amt) {
  if (amt <= 0) return;
  out.save(); out.setTransform(1, 0, 0, 1, 0, 0); out.globalAlpha = amt * .5;
  for (let i = 1; i <= 6; i++) {
    const s = 1 + i * .012;
    out.globalAlpha = amt * .10 * (1 - i / 7);
    out.drawImage(src, -(centre[0] * (s - 1)), -(centre[1] * (s - 1)), W * s, H * s);
  }
  out.restore();
}

// graded vignette with colour, not just black: cold shadows, warm centre
function grade(t, f, shot) {
  out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
  const g = out.createRadialGradient(540, 900, 420, 540, 980, 1320);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.62, 'rgba(14,6,26,.10)'); g.addColorStop(1, 'rgba(10,4,22,.46)');
  out.fillStyle = g; out.fillRect(0, 0, W, H);
  // top/bottom cinematic falloff so captions and UI breathe
  const v = out.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, 'rgba(8,4,18,.30)'); v.addColorStop(.2, 'rgba(8,4,18,0)');
  v.addColorStop(.78, 'rgba(8,4,18,0)'); v.addColorStop(1, 'rgba(8,4,18,.34)');
  out.fillStyle = v; out.fillRect(0, 0, W, H);
  // grain, animated per frame
  out.globalCompositeOperation = 'overlay'; out.globalAlpha = .075;
  const gr = grains[f % 4]; const pat = out.createPattern(gr, 'repeat');
  out.fillStyle = pat; out.translate((f * 37) % 256, (f * 91) % 256);
  out.fillRect(-256, -256, W + 512, H + 512);
  out.restore();
}

// flash frame
function flashAt(t, f) {
  for (const fl of FLASHES) {
    const d = fl.d || .16, dt = t - fl.t;
    if (!(dt >= 0 && dt <= d)) continue;
    const k = Math.pow(1 - dt / d, 2) * fl.a;
    if (!(k > .002)) continue;
    out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
    out.globalCompositeOperation = 'screen'; out.fillStyle = fl.col; out.globalAlpha = k;
    out.fillRect(0, 0, W, H); out.restore();
  }
}
