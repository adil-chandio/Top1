// Camera maths shared by every episode.
//
// An episode supplies its own world (metres) and its own named framings; this module
// only knows how to glide between framings and how to project world points to a frame.

// ---------------------------------------------------------------- easing

export const ease = {
  linear: (u) => u,
  /** Smooth at both ends: the default glide. */
  smooth: (u) => u * u * (3 - 2 * u),
  /** Slow in, fast out: a move that is already under way when we cut to it. */
  drift: (u) => u ** 1.55,
  /** Fast in, long settle: a punch that lands and then holds. */
  settle: (u) => 1 - (1 - u) ** 3.2,
  /** Overshoot and come back: a camera with weight on the end of it. */
  weight: (u) => {
    const s = 1.28;
    const v = u - 1;
    return v * v * ((s + 1) * v + s) + 1;
  },
  /** Hold, then commit: tension before a reveal. */
  hold: (u) => (u < 0.35 ? 0.06 * (u / 0.35) : 0.06 + 0.94 * ((u - 0.35) / 0.65) ** 1.8),
};

/**
 * Interpolate camera keys. `span` is the world width visible in frame, interpolated
 * geometrically so a zoom reads as a steady glide instead of accelerating into the end.
 * Each key carries its own `t` (seconds into the beat) and an optional `ease` name, so a
 * move can land with weight instead of arriving politely.
 */
export function lerpKeys(keys, t) {
  if (t <= keys[0].t) return keys[0];
  if (t >= keys[keys.length - 1].t) return keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      let u = (t - a.t) / (b.t - a.t || 1);
      u = (ease[b.ease] ?? ease.smooth)(Math.min(1, Math.max(0, u)));
      return {
        space: b.space ?? a.space,
        span: Math.exp(Math.log(a.span) + (Math.log(b.span) - Math.log(a.span)) * u),
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
      };
    }
  }
  return keys[keys.length - 1];
}

/**
 * Dolly-zoom (vertigo): the subject stays put while the background breathes. Implemented as
 * a camera whose projection widens while every parallax layer compresses, which is what a
 * focal-length change does to depth. `u` is 0..1 across the move.
 */
export function dollyZoom(cam, u = 0) {
  const k = Math.sin(Math.PI * Math.min(1, Math.max(0, u)) * 0.5);
  return { ...cam, span: cam.span * (1 + 0.42 * k), par: (cam.par ?? 1) * (1 - 0.3 * k) };
}

export function project(cam, W, H, x, y) {
  const ppu = W / cam.span;
  return [W / 2 + (x - cam.x) * ppu, H / 2 - (y - cam.y) * ppu];
}

/**
 * Apply a camera. Beyond position and zoom a camera may carry `roll` (radians), `shake`
 * (pixels, already ramped down) and `par` (a parallax factor: 1 is the plane the camera
 * lives on, 0.5 reads as half as far away, 1.4 as closer than the action).
 *
 * Parallax is done by scaling the projection about the frame centre: a layer at 0.5 moves
 * at half the camera's speed and is half as magnified, which is what depth looks like when
 * you only have two dimensions to spend.
 */
export function applyCamera(ctx, cam, W, H) {
  const ppu = (W / cam.span) * (cam.par ?? 1);
  ctx.setTransform(ppu, 0, 0, -ppu, W / 2 - cam.x * ppu, H / 2 + cam.y * ppu);
  // roll and shake are screen-space effects, so they are applied after the world transform
  if (cam.roll || cam.shake) {
    resetTransform(ctx);
    ctx.translate(W / 2 + (cam.shakeX ?? 0), H / 2 + (cam.shakeY ?? 0));
    ctx.rotate(cam.roll ?? 0);
    ctx.translate(-W / 2, -H / 2);
    ctx.transform(ppu, 0, 0, -ppu, W / 2 - cam.x * ppu, H / 2 + cam.y * ppu);
  }
  return ppu;
}

/** Depth helper: draw a layer at a parallax factor without leaking the transform. */
export function layer(ctx, cam, W, H, par, fn) {
  const before = { ...cam, par: (cam.par ?? 1) * par };
  applyCamera(ctx, before, W, H);
  fn(before);
  applyCamera(ctx, cam, W, H);
}

/**
 * Smooth value noise, seeded and deterministic. One dimension, so a shake can be sampled at
 * any time and re-rendered frame-exactly. Random per-frame offsets read as a fault; noise
 * reads as a hand on a mount (Eiserloh, GDC 2016).
 */
export function noise1(seed) {
  const hash = (i) => {
    let h = Math.imul(i ^ seed, 0x27d4eb2d);
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    return ((h >>> 0) / 0xffffffff) * 2 - 1;
  };
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f); // smoothstep, so the curve has no corners
    return hash(i) * (1 - u) + hash(i + 1) * u;
  };
}

/**
 * Trauma-based camera shake. Each impact adds trauma; trauma decays and the shake is
 * trauma squared, so a small hit is almost invisible and a big one really moves. Two
 * noise seeds per axis keep translation and rotation from moving in lockstep.
 *
 * `impacts` is [{ t, amp }] in film time. Sampling is stateless, so a frame can be
 * re-rendered on its own and match the film.
 */
export function traumaShake(t, impacts = [], { decay = 1.9, px = 16, deg = 0.5 } = {}) {
  if (!impacts.length) return { x: 0, y: 0, roll: 0, trauma: 0 };
  let trauma = 0;
  for (const hit of impacts) {
    const age = t - hit.t;
    if (age < 0) continue;
    // nonlinear decay: snaps down after a big hit, eases out near zero
    const e = Math.exp(-decay * age) * (1 / (1 + age * 1.6));
    trauma += (hit.amp ?? 1) * e;
  }
  trauma = Math.min(1, trauma);
  const shake = trauma * trauma;
  const nx = noise1(101)(t * 6.2);
  const ny = noise1(202)(t * 5.4);
  const nr = noise1(303)(t * 3.1);
  return { x: nx * px * shake, y: ny * px * 0.8 * shake, roll: nr * deg * shake * 0.0175, trauma };
}

/**
 * Impact shake: a decaying, deterministic wobble. Called with the time since the impact,
 * it returns a small offset — enough to be felt, never enough to read as a camera error.
 */
export function shake(age, { amp = 9, freq = 26, decay = 7 } = {}) {
  if (age < 0 || age > 1.2) return { x: 0, y: 0 };
  const e = Math.exp(-decay * age);
  return {
    x: Math.sin(age * freq) * amp * e,
    y: Math.cos(age * freq * 0.83) * amp * 0.7 * e,
  };
}

export function resetTransform(ctx) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** Screen-space drawing helper: temporarily drop the world transform. */
export function screen(ctx, cam, W, H, fn) {
  resetTransform(ctx);
  fn(W, H, W / cam.span);
  applyCamera(ctx, cam, W, H);
}
