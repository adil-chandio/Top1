// ---------- plates: the macro-photography base layer ----------
// Every plate is an illustration, and every shot that uses one says so on
// screen. They are loaded once and drawn by the shot functions with a camera
// move, a light sweep and (where it matters) a technical overlay on top.
const IMG = {};
const PLATE_NAMES = ['hero', 'scale', 'arc', 'proof', 'twist', 'adult', 'camera', 'gear_macro', 'adult_jump'];
const PLATES_READY = Promise.all(PLATE_NAMES.map(n => new Promise(res => {
  const im = new Image();
  im.onload = () => { IMG[n] = im; res(); };
  im.onerror = () => { console.warn('plate missing', n); res(); };
  im.src = 'img/' + n + '.jpg';
})));

// draw a plate with a camera move. o = {x,y,z,rot,alpha,blur,flip,grain}
function drawPlate(ctx, name, t, o = {}) {
  const im = IMG[name];
  if (!im) return;
  const z = o.z == null ? 1.04 : o.z, rot = o.rot || 0;
  const cx = o.cx == null ? W / 2 : o.cx, cy = o.cy == null ? H / 2 : o.cy;
  const dx = o.x || 0, dy = o.y || 0;
  ctx.save();
  ctx.globalAlpha *= (o.alpha == null ? 1 : o.alpha);
  const filt = [];
  if (o.blur) filt.push(`blur(${o.blur}px)`);
  if (o.sat != null) filt.push(`saturate(${o.sat}) contrast(1.06) brightness(.94)`);
  if (o.gray) filt.push('grayscale(1) contrast(1.18) brightness(.92)');
  if (filt.length) ctx.filter = filt.join(' ');
  if (o.flip) { ctx.translate(W, 0); ctx.scale(-1, 1); }
  ctx.translate(cx + dx, cy + dy);
  ctx.rotate(rot);
  ctx.scale(z, z);
  // cover-fit with a margin: the camera is allowed to reframe (cx/cy) without
  // ever exposing the edge of the plate
  const m = 1.55;
  const s = Math.max(W * m / im.width, H * m / im.height);
  ctx.drawImage(im, -im.width * s / 2, -im.height * s / 2, im.width * s, im.height * s);
  ctx.restore();
  if (o.grain !== false) plateGrain(ctx, o.grainAmt || .05);
}
// a fine grain + a very slight optical blur at the edges, printed over a plate
function plateGrain(ctx, amt) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = amt;
  const pat = ctx.createPattern(grains[0], 'repeat');
  ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
// a sweep of light travelling across the frame, additive, extremely cheap and
// the single most reliable "this was lit" cue on a still plate
function lightSweep(ctx, t, o = {}) {
  const a = o.a == null ? .10 : o.a;
  const ph = ((t * (o.speed || .22) + (o.phase || 0)) % 1);
  const x = lerp(-500, W + 500, ph);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(x - 420, 0, x + 420, 0);
  g.addColorStop(0, rgba(o.col || PALG.gold, 0));
  g.addColorStop(.5, rgba(o.col || PALG.gold, a));
  g.addColorStop(1, rgba(o.col || PALG.gold, 0));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

window.PLATES_READY = PLATES_READY;
window.IMG = IMG;
