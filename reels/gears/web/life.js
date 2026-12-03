// ---------- life: spring physics, squash & stretch, anticipation, hair/hem ----------
// Everything in here is a pure function of (ticks, time) so frames stay
// reproducible and any shot can be re-rendered alone in a worker.
//
// The model comes straight from the game-feel literature:
//   spring:   v += ((target - v) * k - v * c) * dt
//   squash:   scaleY < 1 and scaleX = 1/scaleY (volume preserved)
//   impulse:  a landing or a hit injects velocity, never a keyframed pose

const SPRING = { stiff: 210, damp: 15, mass: 1 };

// integrate a spring from t=0..dur with a unit impulse at t=0 and a step at `stepAt`
function springTrace(dur, impulse, stepAt, stepTarget, k = SPRING.stiff, c = SPRING.damp) {
  const dt = 1 / 120, n = Math.ceil(dur / dt) + 1;
  const out = new Float32Array(n + 1);
  let v = 0, x = 0;
  for (let i = 0; i <= n; i++) {
    const t = i * dt;
    const target = (stepAt != null && t >= stepAt) ? (stepTarget == null ? 1 : stepTarget) : 0;
    const a = (target - x) * k - v * c;
    v += a * dt; x += v * dt;
    out[i] = x;
  }
  if (impulse) {                       // unit impulse: add velocity at t=0
    const dt2 = 1 / 120; let v2 = impulse / SPRING.mass, x2 = 0;
    for (let i = 0; i <= n; i++) {
      const t = i * dt2;
      const target = (stepAt != null && t >= stepAt) ? (stepTarget == null ? 1 : stepTarget) : 0;
      const a = (target - x2) * k - v2 * c;
      v2 += a * dt2; x2 += v2 * dt2;
      out[i] += x2;
    }
  }
  return out;
}
const traceAt = (tr, dt) => {
  const f = Math.max(0, dt) * 120;
  const i = Math.floor(f), u = f - i;
  const a = tr[Math.min(i, tr.length - 1)] || 0, b = tr[Math.min(i + 1, tr.length - 1)] || 0;
  return a + (b - a) * u;
};

// volume-preserving squash from a vertical impulse (positive = squash down)
function squashOf(v) {
  const sy = clamp(1 - v, .72, 1.28);
  return [1 / Math.sqrt(sy), sy];
}

// A character's whole secondary-motion rig, derived from a single "life" beat:
// life = { jump, land, recoil, leanVel, hairDir }
function lifeRig(o, t) {
  const L = o.life || {};
  const r = { dy: 0, sy: 1, sx: 1, hair: 0, hem: 0, armLag: 0, breath: 0 };
  // idle breathing: every character is alive even when still
  const br = Math.sin(t * (L.breathHz || 1.55) + (L.phase || 0));
  r.breath = br * (L.breathAmt == null ? .0045 : L.breathAmt);
  r.dy += r.breath;
  // a hit: the body takes it in the chest, arms fly back, then settle
  if (L.hit != null) {
    const d = t - L.hit;
    if (d >= 0 && d < 1.4) {
      const tr = springTrace(1.4, -1.6, .02, .35, 170, 13);
      const k = traceAt(tr, d);
      r.dy += k * .012 * (L.hitAmt || 1);
      r.sx *= 1 - k * .035 * (L.hitAmt || 1);
      r.sy *= 1 + k * .030 * (L.hitAmt || 1);
      r.armLag = k * .16 * (L.hitAmt || 1);
    }
  }
  // a landing: squash down hard, recover with overshoot
  if (L.land != null) {
    const d = t - L.land;
    if (d >= 0 && d < 1.0) {
      const tr = springTrace(1.0, 0, 0, 0, 220, 12);
      const k = Math.exp(-d * 7) * Math.cos(d * 26) * (L.landAmt || 1);
      const [sx, sy] = squashOf(k * .13);
      r.sx *= sx; r.sy *= sy;
      r.dy += .012 * Math.max(0, k);
      r.hair += k * .08;
    }
  }
  // recoil: a short pull away from something (rethinking, flinching)
  if (L.recoil != null) {
    const d = t - L.recoil;
    if (d >= 0 && d < .9) {
      const k = Math.exp(-d * 6) * Math.sin(d * 18);
      r.dy += k * .010; r.sx *= 1 + k * .03; r.sy *= 1 - k * .03;
    }
  }
  // garment / hair sway, driven by lean velocity and a slow wind
  const wind = Math.sin(t * 1.1 + (L.phase || 0) * 2) * .5 + Math.sin(t * 2.7) * .2;
  r.hair += (o.lean || 0) * -1.6 + wind * (L.wind || .06) + (r.hair * .0);
  r.hem += (o.lean || 0) * 1.2 + wind * (L.wind || .05);
  return r;
}
