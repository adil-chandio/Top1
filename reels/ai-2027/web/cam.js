// ---------- cinematic camera rig ----------
// Every shot drives one camera object; this file adds smooth keyframe paths,
// breathing (never a dead frame), impact shake and flash frames.
const smoothstep = t => t * t * t * (t * (t * 6 - 15) + 10);
const easeInOut2 = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

function camKf(lt, keys) {
  let carry = { x: 540, y: 960, z: 1, r: 0 };
  const norm = keys.map(([tt, v, ez]) => { carry = Object.assign({}, carry, v); return [tt, carry, ez]; });
  if (lt <= norm[0][0]) return Object.assign({}, norm[0][1]);
  const last = norm[norm.length - 1];
  if (lt >= last[0]) return Object.assign({}, last[1]);
  for (let i = 0; i < norm.length - 1; i++) {
    const [t0, v0] = norm[i], [t1, v1, ez] = norm[i + 1];
    if (lt <= t1) {
      const k = (ez || smoothstep)(clamp((lt - t0) / (t1 - t0)));
      return { x: lerp(v0.x, v1.x, k), y: lerp(v0.y, v1.y, k), z: lerp(v0.z, v1.z, k), r: lerp(v0.r, v1.r, k) };
    }
  }
  return Object.assign({}, last[1]);
}

// impacts: [absolute time, amplitude in px]
const IMPACTS = [];
const imp = (t, a) => { (Array.isArray(t) ? t : [t]).forEach(tt => { if (typeof tt === 'number' && !Number.isNaN(tt)) IMPACTS.push({ t: tt, a }); }); };
const EVn = n => (Array.isArray(EVT[n]) ? EVT[n] : [EVT[n]]);
imp(EVT.sign_land, 6);
imp(EVT.ai_se, 2.5);
imp(EVT.answer_ok, 2);
imp(EVT.ticks, 1.6);
imp(EVT.gartner, 3);
imp(EVT.count, 5);
imp(EVT.plus, 4);
imp(EVT.off, 7);
imp(EVT.bot_out, 5);
imp(EVT.land, 13);
imp(EVT.rover, 3);
imp(EVT.drone, 3);
imp(EVT.car, 5);
imp(EVT.zoom, 4);
imp(EVT.gavel, 22);
imp(EVT.cal2, 7);
imp(EVT.flag, 4);
imp(EVT.cert, 4);
imp(EVT.ai_kaam, 3);
imp(EVT.press, 7);
imp(EVT.end, 8);

// flash frames (white/coloured stabs on the biggest hits) — times may be arrays
const FLASH_SPEC = [
  { t: EVT.sign_land, a: .30, col: '#fff3d0' },
  { t: EVT.count, a: .18, col: '#ffffff' },
  { t: EVT.off, a: .09, col: '#ffd0d8', d: .16 },
  { t: EVT.land, a: .24, col: '#fff0c8' },
  { t: EVT.gavel, a: .46, col: '#ffffff' },
  { t: EVT.cal2, a: .16, col: '#ffe9b8' },
  { t: EVT.press, a: .14, col: '#d8fff4' },
  { t: EVT.end, a: .26, col: '#fff6d8' },
];
const FLASHES = [];
for (const f of FLASH_SPEC) for (const tt of (Array.isArray(f.t) ? f.t : [f.t])) if (typeof tt === 'number' && isFinite(tt)) FLASHES.push(Object.assign({}, f, { t: tt }));

function camShake(t) {
  let x = 0, y = 0, r = 0;
  for (let i = 0; i < IMPACTS.length; i++) {
    const m = IMPACTS[i], dt = t - m.t;
    if (dt < 0 || dt > 1.6) continue;
    const k = m.a * Math.exp(-dt * 10);
    x += k * (Math.sin(dt * 63 + i) * .7 + Math.sin(dt * 91 + i * 2.1) * .3);
    y += k * (Math.sin(dt * 57 + i * 1.7) * .7 + Math.sin(dt * 83 + i) * .3);
    r += k * .00022 * Math.sin(dt * 44 + i);
  }
  return [x, y, r];
}

// o.breath: handheld strength (0 = locked off), o.add: extra [dx,dy] punch
function CAM(lt, keys, o = {}) {
  const c = camKf(lt, keys), b = o.breath == null ? 1 : o.breath, t = o.t || 0;
  c.x += (Math.sin(t * .83 + 1.2) * 2.2 + Math.sin(t * 1.71) * .9) * b;
  c.y += (Math.sin(t * 1.07 + .4) * 1.9 + Math.sin(t * 2.3 + 2) * .6) * b;
  c.z *= 1 + Math.sin(t * .61 + .9) * .005 * b;
  c.r += Math.sin(t * .77 + 2.1) * .0030 * b;
  const s = camShake(t); c.x += s[0]; c.y += s[1]; c.r += s[2];
  if (o.add) { c.x += o.add[0] || 0; c.y += o.add[1] || 0; }
  return c;
}

// lock the depth-1 layer to the camera (keeps a subject pinned while the world rushes)
function camLock(ctx, cam) { ctx.translate(cam.x - 540, cam.y - 960); }

// ---------- atmosphere helpers ----------
function motes(ctx, t, o = {}) {
  const n = o.n || 26, R = rng(o.seed || 5), y0 = o.y0 || 180, y1 = o.y1 || 1150;
  ctx.save(); ctx.fillStyle = o.col || 'rgba(255,244,200,.8)';
  for (let i = 0; i < n; i++) {
    const bx = R() * 1300 - 120, sp = .25 + R() * .9, ph = R() * TAU, jx = Math.sin(t * .5 + ph) * 26;
    const y = y1 - (((t * 18 * sp + R() * 900) % (y1 - y0 + 200)));
    const r = (o.r || 2.4) * (.5 + R());
    ctx.globalAlpha = (o.a || .5) * (.35 + .65 * Math.abs(Math.sin(t * .8 + ph)));
    ctx.beginPath(); ctx.arc(bx + jx, y, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function bokeh(ctx, x, y, r, col = 'rgba(255,240,190,.5)', a = 1) {
  if (a <= 0) return; ctx.save(); ctx.globalAlpha = a;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col); g.addColorStop(.7, col); g.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.globalAlpha = a * .35; ctx.strokeStyle = col; ctx.lineWidth = r * .06; ctx.beginPath(); ctx.arc(x, y, r * .82, 0, TAU); ctx.stroke();
  ctx.restore();
}
function rays(ctx, x, y, r, a, rot = 0, n = 12, col = 'rgba(255,244,200,') {
  if (a <= 0) return; ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < n; i++) {
    const ang = rot + i * TAU / n + Math.sin(i * 2.3) * .1;
    const w = .05 + (i % 3) * .035;
    const g = ctx.createLinearGradient(x, y, x + Math.cos(ang) * r, y + Math.sin(ang) * r);
    g.addColorStop(0, col + (a * .55) + ')'); g.addColorStop(1, col + '0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang - w) * r, y + Math.sin(ang - w) * r);
    ctx.lineTo(x + Math.cos(ang + w) * r, y + Math.sin(ang + w) * r); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function dustRing(ctx, x, y, k, a = 1) {
  if (k <= 0 || k >= 1) return; ctx.save(); ctx.globalAlpha = (1 - k) * a;
  const r = 40 + k * 200;
  ctx.strokeStyle = 'rgba(255,250,235,.9)'; ctx.lineWidth = 10 * (1 - k);
  ctx.beginPath(); ctx.ellipse(x, y, r, r * .26, 0, 0, TAU); ctx.stroke();
  ctx.globalAlpha = (1 - k) * a * .7; ctx.beginPath(); ctx.ellipse(x, y, r * .7, r * .18, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}
function speedLines(ctx, x, y, a, len = 900, n = 18, col = 'rgba(255,255,255,.55)') {
  if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU + .2, r0 = 420 + (i % 4) * 90, rr = r0 + len * (.4 + (i % 3) * .3);
    ctx.lineWidth = 5 + (i % 3) * 4;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0); ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); ctx.stroke();
  }
  ctx.restore();
}
