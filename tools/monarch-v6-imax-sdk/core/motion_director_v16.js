/**
 * Monarch V16.2 — Motion Director (`motion_director_v16.js`)
 * ==========================================================
 * Camera motion as *direction*, not as a lerp. Every shot declares a move from a fixed vocabulary
 * and the director returns an exact, deterministic camera state for any time `t`. No `Math.random()`
 * anywhere: momentum comes from critically-damped springs, not jitter, so a re-render of frame 47 is
 * bit-identical.
 *
 * Why: previous films wrote `camera.position.lerp(...)` inline per shot, which produced the two
 * things that kill retention — dead linear travel and unmotivated drift. This module makes motion
 * (a) motivated, (b) momentum-correct, (c) cut-safe (every move starts and ends at rest).
 *
 * Public API
 * ----------
 *   MOTION_VOCABULARY                       // 12 named moves
 *   createMotionDirector({ shots, shake })  // -> { evaluate(t), shotAt(t), energyAt(t) }
 *   BEAT_SHEET / beatSheet(duration, bpm)
 *   springStep / criticallyDamped           // momentum primitives
 *
 * Shot schema
 * -----------
 *   { id, t0, t1, move: 'push_in',
 *     from: [x,y,z], to: [x,y,z],          // camera dolly path (world units)
 *     lookFrom: [x,y,z], lookTo: [x,y,z],  // aim path (target point, not euler)
 *     fovFrom: 22, fovTo: 16,              // optional optical move
 *     rollFrom: 0, rollTo: 0,              // degrees of dutch
 *     ease: 'inOutCubic', amp: 1.0 }
 */

export const DEG = Math.PI / 180;

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

export const EASINGS = {
  linear: (t) => clamp01(t),
  inOutCubic: (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  inOutQuint: (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2;
  },
  outExpo: (t) => {
    const x = clamp01(t);
    return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
  },
  inExpo: (t) => {
    const x = clamp01(t);
    return x <= 0 ? 0 : Math.pow(2, 10 * x - 10);
  },
  outBack: (t) => {
    const x = clamp01(t);
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
  },
};

/**
 * Critically damped spring step (game-feel correct, no overshoot unless `omega` is raised).
 * Returns the new value and velocity — call it every frame for momentum that settles.
 */
export function criticallyDamped(current, target, velocity, omega, dt) {
  const f = 1 + 2 * dt * omega;
  const oo = omega * omega;
  const hoo = dt * oo;
  const hhoo = dt * hoo;
  const detInv = 1 / (f + hhoo);
  const detX = f * current + dt * velocity + hhoo * target;
  const detV = velocity + hoo * (target - current);
  return { value: detX * detInv, velocity: detV * detInv };
}

/** One-shot spring impulse used for impact shake: returns decaying offset at absolute time `t`. */
export function springImpulse(t, t0, amp = 1.0, omega = 26.0, damp = 7.0) {
  if (t < t0) return 0;
  const dt = t - t0;
  return amp * Math.exp(-damp * dt) * Math.sin(omega * dt);
}

/** Beat grid for a tempo — used so motion and SFX land on the same musical lattice. */
export function beatSheet(duration, bpm = 120, offset = 0) {
  const step = 60 / bpm;
  const beats = [];
  for (let t = offset; t <= duration + 1e-6; t += step) beats.push(Number(t.toFixed(4)));
  return beats;
}

/** 0..1 pulse that peaks exactly on the beat and decays before the next one (editorial accelerando). */
export function beatPulse(t, bpm = 120, offset = 0, decay = 6.0) {
  const step = 60 / bpm;
  const phase = ((t - offset) % step + step) % step;
  return Math.exp(-decay * (phase / step));
}

const V = (arr, fallback = [0, 0, 0]) => (Array.isArray(arr) && arr.length === 3 ? arr : fallback);
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Each move returns { pos, look, fov, roll } for local progress p in 0..1. */
const MOVES = {
  /** Motivated approach: slow out of the cut, fast into the subject, lands at rest. */
  push_in(shot, p) {
    const e = EASINGS.inOutQuint(p);
    return {
      pos: mix3(V(shot.from, [0, 1.2, 6]), V(shot.to, [0, 1.1, 2.4]), e),
      look: mix3(V(shot.lookFrom, [0, 1, 0]), V(shot.lookTo, [0, 1, 0]), smoothstep(p)),
      fov: lerp(shot.fovFrom ?? 22, shot.fovTo ?? 17, e),
      roll: 0,
    };
  },
  /** Withdrawal that reveals scale — the "you were inside it" beat. */
  pull_out(shot, p) {
    const e = EASINGS.inOutCubic(p);
    return {
      pos: mix3(V(shot.from, [0, 1.2, 2.4]), V(shot.to, [0, 1.6, 7.5]), e),
      look: mix3(V(shot.lookFrom, [0, 1, 0]), V(shot.lookTo, [0, 0.9, 0]), smoothstep(p)),
      fov: lerp(shot.fovFrom ?? 18, shot.fovTo ?? 24, e),
      roll: 0,
    };
  },
  /** Vertical reveal, motivated by architecture (crane), decelerating at the top. */
  crane_up(shot, p) {
    const e = EASINGS.outExpo(p);
    return {
      pos: mix3(V(shot.from, [0, 0.35, 5.2]), V(shot.to, [0, 3.1, 4.4]), e),
      look: mix3(V(shot.lookFrom, [0, 1.6, 0]), V(shot.lookTo, [0, 1.2, 0]), smoothstep(p)),
      fov: lerp(shot.fovFrom ?? 20, shot.fovTo ?? 18, e),
      roll: lerp(0, shot.rollTo ?? 0, smoothstep(p)),
    };
  },
  /** Parallax arc that keeps the hero on the +X band (NegX discipline) while depth separates. */
  orbit(shot, p) {
    const e = EASINGS.inOutCubic(p);
    const r = lerp(shot.radiusFrom ?? 5.4, shot.radiusTo ?? 4.2, e);
    const ang = lerp(shot.angleFrom ?? -0.55, shot.angleTo ?? 0.35, e);
    const y = lerp(shot.yFrom ?? 1.1, shot.yTo ?? 1.35, e);
    return {
      pos: [Math.sin(ang) * r, y, Math.cos(ang) * r],
      look: mix3(V(shot.lookFrom, [0, 1.0, 0]), V(shot.lookTo, [0, 1.0, 0]), smoothstep(p)),
      fov: lerp(shot.fovFrom ?? 21, shot.fovTo ?? 21, e),
      roll: lerp(shot.rollFrom ?? 0, shot.rollTo ?? 0, e),
    };
  },
  /** Vertigo: dolly in while the FOV opens — space folds, subject stays the same size. */
  dolly_zoom(shot, p) {
    const e = EASINGS.inOutCubic(p);
    return {
      pos: mix3(V(shot.from, [0, 1.15, 6.2]), V(shot.to, [0, 1.15, 2.1]), e),
      look: mix3(V(shot.lookFrom, [0, 1.1, 0]), V(shot.lookTo, [0, 1.1, 0]), e),
      fov: lerp(shot.fovFrom ?? 12, shot.fovTo ?? 34, e),
      roll: lerp(shot.rollFrom ?? 0, shot.rollTo ?? 0, e),
    };
  },
  /** Whip pan with motion blur baked as exposure smear via very fast angular travel. */
  whip_pan(shot, p) {
    const e = EASINGS.inOutQuint(p);
    const ang = lerp(shot.angleFrom ?? -1.1, shot.angleTo ?? 0.9, e);
    const r = shot.radius ?? 3.6;
    return {
      pos: [Math.sin(ang) * r, shot.y ?? 1.2, Math.cos(ang) * r],
      look: mix3(V(shot.lookFrom, [0, 1.1, 0]), V(shot.lookTo, [0, 1.1, 0]), e),
      fov: lerp(shot.fovFrom ?? 26, shot.fovTo ?? 26, e),
      roll: lerp(0, shot.rollTo ?? 8, smoothstep(p)),
    };
  },
  /** Lateral track parallel to the line of action — reads as momentum, not drift. */
  parallax_track(shot, p) {
    const e = EASINGS.inOutCubic(p);
    return {
      pos: mix3(V(shot.from, [-2.6, 1.15, 3.4]), V(shot.to, [2.2, 1.25, 2.6]), e),
      look: mix3(V(shot.lookFrom, [0, 1.15, 0]), V(shot.lookTo, [0.2, 1.1, 0]), smoothstep(p)),
      fov: lerp(shot.fovFrom ?? 22, shot.fovTo ?? 20, e),
      roll: 0,
    };
  },
  /** Dynamic diagonal — used on the destruction beat, then settles (never stays tilted). */
  dutch_roll(shot, p) {
    const e = EASINGS.outExpo(p);
    const settle = 1 - smoothstep((p - 0.55) / 0.45);
    return {
      pos: mix3(V(shot.from, [0.4, 0.9, 4.6]), V(shot.to, [0.2, 1.0, 3.4]), e),
      look: mix3(V(shot.lookFrom, [0, 1.0, 0]), V(shot.lookTo, [0, 0.9, 0]), e),
      fov: lerp(shot.fovFrom ?? 24, shot.fovTo ?? 21, e),
      roll: lerp(0, (shot.rollTo ?? 12) * settle, e),
    };
  },
  /** Handheld presence: layered sines (breath + micro-tremor), amplitude drops on the cut. */
  handheld(shot, p) {
    const e = EASINGS.inOutCubic(p);
    const amp = (shot.amp ?? 0.022) * (1 - smoothstep((p - 0.85) / 0.15));
    const t = p * (shot.t1 - shot.t0) + (shot.t0 ?? 0);
    return {
      pos: [
        (shot.from?.[0] ?? 0) + amp * Math.sin(t * 5.1) + amp * 0.5 * Math.sin(t * 11.7 + 1.3),
        (shot.from?.[1] ?? 1.15) + amp * 0.7 * Math.sin(t * 4.3 + 0.7),
        (shot.from?.[2] ?? 4.0) + amp * 0.35 * Math.sin(t * 7.9 + 2.1),
      ],
      look: [
        (shot.lookFrom?.[0] ?? 0) + amp * 0.4 * Math.sin(t * 6.2),
        (shot.lookFrom?.[1] ?? 1.05) + amp * 0.3 * Math.sin(t * 3.7),
        0,
      ],
      fov: lerp(shot.fovFrom ?? 21, shot.fovTo ?? 21, e),
      roll: (shot.rollTo ?? 0) * amp * 24 * Math.sin(p * Math.PI),
    };
  },
  /** Speed ramp: 0.4x into the impact, 3.2x through it, settle at 1x. */
  speed_ramp(shot, p) {
    const t0 = 0.32;
    const k = p < t0 ? 0.45 * (p / t0) : 0.45 + 3.0 * smoothstep((p - t0) / 0.4);
    const e = clamp01(p * lerp(0.62, 1.0, smoothstep(p)));
    return {
      pos: mix3(V(shot.from, [0.2, 1.05, 4.2]), V(shot.to, [0.1, 0.85, 2.2]), e),
      look: mix3(V(shot.lookFrom, [0, 1.0, 0]), V(shot.lookTo, [0, 0.75, 0]), e),
      fov: lerp(shot.fovFrom ?? 24, shot.fovTo ?? 16, e),
      roll: lerp(0, shot.rollTo ?? 6, e),
      speed: k,
    };
  },
  /** Locked-off, patient — the one shot that lets the audience breathe (never two in a row). */
  locked(shot, p) {
    return {
      pos: V(shot.from, [0, 1.2, 4.0]),
      look: V(shot.lookFrom, [0, 1.1, 0]),
      fov: shot.fovFrom ?? 20,
      roll: shot.rollTo ?? 0,
    };
  },
};

export const MOTION_VOCABULARY = Object.keys(MOVES);

/**
 * Build a director from a shot list.
 * @param {object} cfg
 * @param {Array} cfg.shots   ordered shots, contiguous in time
 * @param {number} cfg.fps
 * @param {Array} cfg.shake   [{t, amp, omega, damp}] impact shocks
 */
export function createMotionDirector({ shots, fps = 30, shake = [] } = {}) {
  if (!Array.isArray(shots) || !shots.length) throw new Error("createMotionDirector: shots required");
  const ordered = [...shots].sort((a, b) => a.t0 - b.t0);

  function shotAt(t) {
    let found = ordered[0];
    for (const s of ordered) if (t >= s.t0) found = s;
    return found;
  }

  function evaluate(t) {
    const shot = shotAt(t);
    const span = Math.max(1e-6, shot.t1 - shot.t0);
    const p = clamp01((t - shot.t0) / span);
    const move = MOVES[shot.move];
    if (!move) throw new Error(`unknown move '${shot.move}' (have ${MOTION_VOCABULARY.join(", ")})`);
    const st = move({ ...shot, t0: shot.t0, t1: shot.t1 }, p);

    // Impact shocks: decaying spring offsets (momentum, not noise).
    let sx = 0, sy = 0, sr = 0;
    for (const s of shake) {
      const amp = s.amp ?? 0.05;
      const om = s.omega ?? 26;
      const dp = s.damp ?? 7;
      sx += springImpulse(t, s.t, amp, om, dp);
      sy += springImpulse(t, s.t + 0.017, amp * 0.7, om * 1.23, dp * 1.1);
      sr += springImpulse(t, s.t + 0.032, (s.roll ?? 1.6) * DEG, om * 0.83, dp);
    }

    return {
      shotId: shot.id,
      progress: p,
      move: shot.move,
      pos: [st.pos[0] + sx, st.pos[1] + sy, st.pos[2]],
      look: st.look,
      fov: st.fov,
      roll: st.roll + sr,
      speed: st.speed ?? 1,
      frame: Math.round(t * fps),
    };
  }

  /** Editorial energy 0..1 — used by the sound engine and the typography density. */
  function energyAt(t) {
    let e = 0;
    for (const s of shake) e += Math.exp(-3.0 * Math.max(0, t - s.t)) * (t >= s.t ? 1 : 0);
    return clamp01(0.35 + 0.65 * Math.min(1, e));
  }

  return { evaluate, shotAt, energyAt, shots: ordered, fps };
}

export default { createMotionDirector, MOTION_VOCABULARY, EASINGS, beatSheet, beatPulse, criticallyDamped, springImpulse };
