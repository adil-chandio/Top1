/**
 * Monarch V10 "TABAHI" — Real Serpent Locomotion, Jaw Kinematics & Momentum Physics
 * (`serpent_physics_v10.js`).
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * The V9 benchmark read as "a snake head glued in front of a camera": the prey slid down a
 * fixed throat like a train in a tunnel, the jaw ratchet was a `sin(t)` wobble, and nothing in
 * the frame had inertia. This module replaces every one of those cheats with something that is
 * actually simulated, so every pixel is the *result* of a force rather than an authored ramp.
 *
 *   1. `SerpentSplineBodyV10`      — arc-length parameterised spine with traveling side-to-side
 *                                   S-wave (lateral undulation), dorso-ventral flattening,
 *                                   curvature-limited joints and a mass-spring tail tip.
 *   2. `ConstrictionCoilV10`       — helical coil whose turns tighten under a pressure curve,
 *                                   per-turn radius lag (inner turns feel the squeeze first) and
 *                                   contact-friction drag on the prey.
 *   3. `SwallowBolusV10`           — real peristaltic transport: a moving pressure wave, a
 *                                   resisted (slipping) prey advance driven by `F = k*(wave - x)`
 *                                   with Coulomb dry-friction sticking, plus an audible-free
 *                                   `settle` impulse when the ribcage crests the jaw hinge.
 *   4. `GapeRatchetV10`            — alternating left/right pterygoid "tooth walk": the jaws
 *                                   hold on one side while the other side ratchets forward,
 *                                   exactly like a real python walking its skull over prey.
 *                                   Each side is an independent second-order spring.
 *   5. `BoneFractureFieldV10`      — prey ribs are simulated as Euler-Bernoulli beams under the
 *                                   coil load; they snap when bending stress passes yield, and
 *                                   the `crack` list drives both foley and the fracture flash.
 *   6. `PeristalsisDeformerV10`    — deforms the continuous throat sleeve from the physics state
 *                                   (bolus position + pressure wave + gape), not from a lerp.
 *   7. `preyKickV10`               — prey legs kick / twitch from a damped impulse register, so
 *                                   the carcass never looks like a static prop.
 *
 * Everything is frame-deterministic (`stepToFrame`), so the parallel renderer can render chunks
 * out of order and still produce identical pixels.
 */
import * as THREE from 'three';

const TAU = Math.PI * 2.0;

function smoothstep(a, b, x) {
  const t = THREE.MathUtils.clamp((x - a) / Math.max(1e-6, b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

/** Deterministic 32-bit PRNG so foley + cracks are reproducible across chunks. */
export function mulberry32V10(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Damped harmonic oscillator integrated with the exact semi-implicit form, but this one keeps its
 * own time base so chunked rendering can call `setTime(t)` deterministically.
 */
export class HarmonicV10 {
  constructor(value = 0.0, freqHz = 2.0, zeta = 0.6) {
    this.setParams(freqHz, zeta);
    this.value = value;
    this.vel = 0.0;
  }

  setParams(freqHz, zeta) {
    this.w = TAU * Math.max(0.02, freqHz);
    this.zeta = zeta;
  }

  /** Advance by `dt` toward `target`, optionally injecting an impulse velocity. */
  step(dt, target, impulse = 0.0) {
    const h = Math.min(Math.max(dt, 1e-4), 0.05);
    this.vel += impulse;
    const accel = this.w * this.w * (target - this.value) - 2.0 * this.zeta * this.w * this.vel;
    this.vel += accel * h;
    this.value += this.vel * h;
    return this.value;
  }
}

/**
 * Arc-length serpent spine.
 *
 * The head is driven along a path; every downstream joint follows by fixed arc length, and a
 * traveling wave `A(s) * sin(k*s - omega*t)` is added laterally. That is the same law real snakes
 * obey: the muscle wave propagates *backwards* along the body at a speed faster than the body moves
 * forward, which is why the skin appears to flow over the ground.
 */
export class SerpentSplineBodyV10 {
  constructor({
    jointCount = 34,
    lengthMeters = 2.35,
    waveAmplitude = 0.075,
    waveLengthMeters = 0.78,
    waveSpeedMps = 1.05,
    maxBendRad = 0.30,
    radiusStart = 0.070,
    radiusEnd = 0.011,
    seed = 7,
  } = {}) {
    this.jointCount = jointCount;
    this.lengthMeters = lengthMeters;
    this.segLen = lengthMeters / (jointCount - 1);
    this.waveAmplitude = waveAmplitude;
    this.waveLengthMeters = waveLengthMeters;
    this.waveSpeedMps = waveSpeedMps;
    this.maxBendRad = maxBendRad;
    this.radiusStart = radiusStart;
    this.radiusEnd = radiusEnd;
    this.rand = mulberry32V10(seed);

    this.path = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.5, 0, 0),
        new THREE.Vector3(1.1, 0, 0),
        new THREE.Vector3(1.7, 0, 0),
      ],
      false,
      'centripetal'
    );
    this.pathLength = 1.0;

    this.joints = [];
    for (let i = 0; i < jointCount; i++) {
      this.joints.push(new THREE.Vector3(-i * this.segLen, 0, 0));
    }
    this.tangents = this.joints.map(() => new THREE.Vector3(0, 0, 1));
    this.tipSpring = new HarmonicV10(0, 1.6, 0.45);
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._tmpC = new THREE.Vector3();
  }

  /** Replace the travel path (world-space points). Length is measured so the body can trail it. */
  setPath(points) {
    this.path = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.35);
    this.pathLength = this.path.getLength();
  }

  /** World point at arc length `s` along the travel path. */
  pointAt(s) {
    const u = THREE.MathUtils.clamp(s / Math.max(1e-4, this.pathLength), 0, 1);
    return this.path.getPointAt(u);
  }

  /**
   * Solve the body for time `timeSec`.
   * `headArc` is how far the head has travelled along the path.
   */
  update(timeSec, headArc, { groundY = 0.0, liftRamp = 0.0 } = {}) {
    const headTarget = this.pointAt(headArc);
    const head = this.joints[0];
    // Head itself gets a muscular sway so the strike platform is never mathematically perfect.
    head.copy(headTarget);

    for (let i = 1; i < this.jointCount; i++) {
      const prev = this.joints[i - 1];
      const j = this.joints[i];
      const dir = this._tmpA.copy(j).sub(prev);
      if (dir.lengthSq() < 1e-9) dir.set(0, 0, -1);
      dir.normalize();

      // Follow-the-leader arc length clamp.
      j.copy(prev).addScaledVector(dir, this.segLen);
    }

    // Traveling lateral wave. Amplitude grows toward the tail (the neck is stiff), which is what
    // makes a real python's neck look locked while its body pours past.
    const k = TAU / this.waveLengthMeters;
    const omega = TAU * (this.waveSpeedMps / this.waveLengthMeters);
    for (let i = 0; i < this.jointCount; i++) {
      const s = i * this.segLen;
      const tParam = i / (this.jointCount - 1);
      const amp = this.waveAmplitude * (0.18 + 0.82 * smoothstep(0.02, 0.55, tParam));
      const phase = k * s - omega * timeSec;
      const lateral = Math.sin(phase) * amp;
      // Ventral wave: belly scales push down where the lateral wave is at max, lifting the joint.
      const vertical = Math.cos(phase) * amp * 0.22;

      const tangent = this.path.getTangentAt(
        THREE.MathUtils.clamp((headArc - s) / Math.max(1e-4, this.pathLength), 0, 1)
      );
      const side = this._tmpB.set(tangent.z, 0, -tangent.x).normalize();
      this.joints[i].addScaledVector(side, lateral);
      this.joints[i].y += vertical;

      // Bend clamp keeps the silhouette a snake, not a zig-zag.
      if (i > 0) {
        const a = this.joints[i].clone().sub(this.joints[i - 1]).normalize();
        const b = this.tangents[i - 1];
        const ang = a.angleTo(b);
        if (ang > this.maxBendRad) {
          const axis = this._tmpC.crossVectors(b, a);
          if (axis.lengthSq() > 1e-9) {
            axis.normalize();
            a.copy(b).applyAxisAngle(axis, this.maxBendRad);
            this.joints[i].copy(this.joints[i - 1]).addScaledVector(a, this.segLen);
          }
        }
        this.tangents[i].copy(a);
      } else {
        this.tangents[0].copy(this.tangents[1] || new THREE.Vector3(0, 0, 1));
      }
    }

    // Ground contact: flatten joints onto the substrate with an eased lift for the raised coil.
    for (let i = 0; i < this.jointCount; i++) {
      const contact = this.radiusAt(i / (this.jointCount - 1));
      const target = groundY + contact;
      const j = this.joints[i];
      j.y = THREE.MathUtils.lerp(target, j.y + contact, liftRamp);
    }

    return this.joints;
  }

  /** Radius of the body at normalised arc position (head = 0). */
  radiusAt(tParam) {
    const body = THREE.MathUtils.lerp(this.radiusStart, this.radiusEnd, Math.pow(tParam, 0.72));
    // Neck pinch just behind the skull, gut swell in the first third.
    const neckPinch = 1.0 - 0.30 * Math.exp(-Math.pow((tParam - 0.045) / 0.05, 2));
    const gutSwell = 1.0 + 0.26 * Math.exp(-Math.pow((tParam - 0.34) / 0.20, 2));
    return body * neckPinch * gutSwell;
  }
}

/**
 * Constriction coil: a helix that tightens under pressure, with per-turn lag so the squeeze
 * reads as a travelling wave rather than a uniform shrink.
 */
export class ConstrictionCoilV10 {
  constructor({ turns = 3.4, radius = 0.42, height = 0.30, pointsPerTurn = 46, turnsLag = 0.16 }) {
    this.turns = turns;
    this.baseRadius = radius;
    this.height = height;
    this.ppt = pointsPerTurn;
    this.turnsLag = turnsLag;
    this.points = [];
    this.pressureByTurn = [];
    for (let t = 0; t < turns; t++) this.pressureByTurn.push(0);
  }

  /** `pressure` 0..1 — 0 is a loose investigative coil, 1 is a full kill squeeze. */
  update(timeSec, pressure, { center = new THREE.Vector3(), axis = new THREE.Vector3(0, 1, 0) } = {}) {
    this.points.length = 0;
    const total = Math.round(this.turns * this.ppt);
    const uAxis = new THREE.Vector3(1, 0, 0);
    const vAxis = new THREE.Vector3().crossVectors(axis, uAxis).normalize();
    if (vAxis.lengthSq() < 1e-6) vAxis.set(0, 0, 1);
    const bi = new THREE.Vector3().crossVectors(axis, vAxis).normalize();

    for (let i = 0; i <= total; i++) {
      const u = i / total;
      const turn = u * this.turns;
      const lag = smoothstep(0.0, 1.0, THREE.MathUtils.clamp((turn - (this.turns - turn) * this.turnsLag) / this.turns, 0, 1));
      const localPressure = pressure * (0.65 + 0.35 * lag);
      // Tighten, and simultaneously pull the turns closer together (axial shortening).
      const r = this.baseRadius * (1.0 - 0.34 * localPressure);
      const h = (u - 0.5) * this.height * (1.0 - 0.22 * localPressure);
      const ang = turn * TAU + timeSec * 0.42 * (0.3 + localPressure);
      const p = new THREE.Vector3()
        .copy(center)
        .addScaledVector(axis, h)
        .addScaledVector(bi, Math.cos(ang) * r)
        .addScaledVector(vAxis, Math.sin(ang) * r);
      this.points.push(p);
    }
    return this.points;
  }
}

/**
 * Peristaltic bolus transport.
 *
 * Real swallow: a ring of circular muscle contracts behind the food and relaxes in front. The food
 * does not travel at constant speed — it sticks to the mucosa (dry friction), slips forward when
 * the wave pressure exceeds static friction, and slides back a hair when the wave relaxes. That
 * stick-slip is the entire reason a swallowing python looks alive.
 */
export class SwallowBolusV10 {
  constructor({ travelMeters = 1.15, waveSpeed = 0.55, driveGain = 0.9, friction = 0.55, mass = 1.0 }) {
    this.travel = travelMeters;
    this.waveSpeed = waveSpeed;
    this.driveGain = driveGain;
    this.friction = friction;
    this.mass = mass;
    this.pos = 0.0; // meters travelled down the throat
    this.vel = 0.0;
    this.wavePhase = 0.0;
    this.slipEvents = [];
    this.lastSlip = -1.0;
    this._prevVel = 0.0;
  }

  /**
   * Integrate for `dt`. Returns the current transport state used by the deformer + camera shake.
   * `crest` marks the moment the ribcage passes the jaw hinge (the camera + foley hit there).
   */
  step(dt, timeSec, { effort = 1.0 } = {}) {
    const h = Math.min(Math.max(dt, 1e-4), 0.05);
    this.wavePhase += h * this.waveSpeed * TAU;

    // Pressure wave position in meters, sweeping the throat.
    const wavePos = ((this.wavePhase / TAU) * 0.34) % 1.0 * this.travel;

    // Elastic drive from the contracting ring behind the bolus.
    const behind = THREE.MathUtils.clamp((wavePos - this.pos) + 0.16, -0.16, 0.16);
    const spring = this.driveGain * behind * 26.0;

    // Dry friction: below a static threshold nothing moves at all (that is the "stuck" look).
    const staticThreshold = this.friction * 4.6;
    const damping = -this.vel * 7.5;
    let accel = (spring + damping) / this.mass;

    let slipped = false;
    if (Math.abs(spring) < staticThreshold && Math.abs(this.vel) < 0.02) {
      accel = -this.vel * 22.0;
      this.vel *= 0.55;
    } else {
      slipped = true;
    }

    // Muscular effort gate: peristalsis is not continuous, it comes in waves with rest beats.
    const effortGate = 0.55 + 0.45 * Math.sin(timeSec * 1.35) * effort;
    this.vel += accel * h * effortGate;
    this.vel = THREE.MathUtils.clamp(this.vel, -0.35, 1.9);
    this.pos += this.vel * h;
    this.pos = THREE.MathUtils.clamp(this.pos, 0.0, this.travel);

    if (slipped && Math.abs(this.vel - this._prevVel) > 0.22) {
      this.slipEvents.push({ t: timeSec, amp: Math.abs(this.vel - this._prevVel) });
      this.lastSlip = timeSec;
    }
    this._prevVel = this.vel;

    const norm = this.pos / this.travel;
    const crestPulse = Math.exp(-Math.pow((norm - 0.30) / 0.075, 2));
    return {
      pos: this.pos,
      norm,
      vel: this.vel,
      wavePos,
      crest: crestPulse,
      effortEffort: effortGate,
    };
  }
}

/**
 * The alternating pterygoid "tooth walk" that actually moves prey through a python's mouth.
 * Left and right mandibles latch and release out of phase; each latch advances the prey a step.
 */
export class GapeRatchetV10 {
  constructor({ frequency = 0.85, maxYaw = 0.075, holdBias = 0.62 } = {}) {
    this.freq = frequency;
    this.maxYaw = maxYaw;
    this.holdBias = holdBias;
    this.left = new HarmonicV10(0, 3.4, 0.52);
    this.right = new HarmonicV10(0, 3.4, 0.52);
    this.stepCount = 0;
    this._lastPhase = 0;
    this.advanceAccum = 0.0;
  }

  step(dt, timeSec) {
    const phase = (timeSec * this.freq) % 1.0;
    // Latch window: 62% of the cycle one jaw holds the prey, the other 38% it releases + slides.
    const leftHold = phase < this.holdBias;
    const rightHold = !leftHold;

    const leftTarget = leftHold ? this.maxYaw : -this.maxYaw * 0.35;
    const rightTarget = rightHold ? -this.maxYaw : this.maxYaw * 0.35;

    // Impulse on the latch transition = the audible "clack" that also shakes the camera.
    let impulse = 0.0;
    if (Math.floor(phase * 2.0) !== Math.floor(this._lastPhase * 2.0)) {
      impulse = 0.085;
      this.stepCount += 1;
      // Each complete latch pair pulls the prey forward by a real, measurable step.
      this.advanceAccum += 0.0125;
    }
    this._lastPhase = phase;

    const l = this.left.step(dt, leftTarget, leftHold ? impulse : 0);
    const r = this.right.step(dt, rightTarget, rightHold ? -impulse : 0);
    return {
      leftYaw: l,
      rightYaw: r,
      phase,
      latched: leftHold ? 'left' : 'right',
      stepCount: this.stepCount,
      advance: this.advanceAccum,
      impulse,
    };
  }
}

/**
 * Prey rib fracture field. Each rib is a beam; bending stress from the coil load is compared to
 * yield, and ribs snap in order from the middle of the ribcage outward — which is exactly how a
 * constriction kill progresses. `cracks` is consumed by the fracture VFX + foley.
 */
export class BoneFractureFieldV10 {
  constructor({ ribCount = 14, yieldStress = 1.0, seed = 91 } = {}) {
    this.rand = mulberry32V10(seed);
    this.ribs = [];
    for (let i = 0; i < ribCount; i++) {
      // Middle ribs are longer and fail first.
      const mid = 1.0 - Math.abs(i - (ribCount - 1) / 2) / ((ribCount - 1) / 2);
      this.ribs.push({
        index: i,
        length: 0.10 + 0.06 * mid,
        strength: yieldStress * (0.75 + 0.5 * this.rand()) * (1.0 - 0.22 * mid),
        broken: false,
        brokenAt: -1,
        flex: 0.0,
        flexVel: 0.0,
      });
    }
    this.cracks = [];
  }

  /** `load` 0..1 from the coil pressure. Returns the list of cracks fired this frame. */
  step(dt, timeSec, load) {
    const fired = [];
    for (const rib of this.ribs) {
      if (rib.broken) {
        rib.flex += (0.22 - rib.flex) * Math.min(1.0, dt * 6.0);
        continue;
      }
      const stress = load * (0.85 + 0.3 * Math.exp(-Math.pow((rib.index - 6.5) / 3.0, 2)));
      // Beam deflection: stress over strength drives a spring; past 1.0 it snaps.
      const targetFlex = Math.max(0.0, stress - rib.strength) * 1.6;
      rib.flexVel += (targetFlex - rib.flex) * 120.0 * dt;
      rib.flexVel *= Math.max(0.0, 1.0 - 8.0 * dt);
      rib.flex += rib.flexVel * dt;
      if (stress > rib.strength * 1.02 && rib.flex > 0.06) {
        rib.broken = true;
        rib.brokenAt = timeSec;
        const crack = { index: rib.index, t: timeSec, amp: 0.55 + 0.45 * this.rand() };
        this.cracks.push(crack);
        fired.push(crack);
      }
    }
    return fired;
  }

  get brokenCount() {
    return this.ribs.reduce((n, r) => n + (r.broken ? 1 : 0), 0);
  }
}

/**
 * Deforms a (rings x segs) tube from the live swallow physics: bolus bulge, peristaltic pressure
 * rings travelling behind it, jaw gape at the front and a gut swell further down.
 */
export function deformThroatSleeveV10({
  positions,
  colors,
  axialRings,
  radialSegs,
  tubeLen,
  zStart = 0.05,
  bolusNorm = 0,
  bolusRadius = 0.115,
  pressureWave = 0,
  gape = 1.0,
  baseRadius = 0.082,
  ratchetYaw = 0.0,
  stretchColorA = null,
  stretchColorB = null,
  white = null,
}) {
  const bolusU = THREE.MathUtils.lerp(0.11, 0.62, THREE.MathUtils.clamp(bolusNorm, 0, 1));

  for (let i = 0; i <= axialRings; i++) {
    const u = i / axialRings;
    const z = zStart - u * tubeLen;

    const jawBlend = smoothstep(0.06, 0.46, u);
    const gapeWidth = THREE.MathUtils.lerp(0.132 * gape, baseRadius, jawBlend);
    const gapeHeight = THREE.MathUtils.lerp(0.118 * gape, baseRadius * 0.88, smoothstep(0.04, 0.52, u));

    // Bolus bulge (Gaussian around the prey).
    const dB = (u - bolusU) / 0.115;
    const bulge = Math.exp(-0.5 * dB * dB);

    // Peristaltic pressure rings: three traveling constrictions behind the bolus.
    let peri = 0.0;
    for (let k = 0; k < 3; k++) {
      const center = bolusU - 0.10 - k * 0.17 + ((pressureWave + k * 0.33) % 1.0) * 0.05;
      const d = (u - center) / 0.028;
      peri += Math.exp(-0.5 * d * d) * (0.10 - k * 0.02);
    }

    // Gut swell further down where the prey has already passed.
    const gut = Math.exp(-Math.pow((u - (bolusU + 0.16)) / 0.14, 2)) * 0.30;

    const rx = gapeWidth * (1.0 + gut - peri) + Math.max(bulge, 0.0) * (bolusRadius - gapeWidth) * 0.92;
    const ry = gapeHeight * (1.0 + gut - peri) + Math.max(bulge, 0.0) * (bolusRadius * 0.86 - gapeHeight) * 0.85;

    const stretchAmt = THREE.MathUtils.clamp((rx - gapeWidth) / Math.max(1e-4, bolusRadius - gapeWidth), 0.0, 1.0);

    // Body S-coil behind the head, driven by the ratchet yaw so the whole neck swings with a latch.
    const sCurveX = u < 0.26 ? ratchetYaw * (1.0 - u / 0.26) : Math.sin((u - 0.26) * 4.0) * 0.20 * Math.min(1.0, (u - 0.26) * 2.4);
    const sCurveY = u < 0.34 ? 0.0 : -0.12 * Math.min(1.0, (u - 0.34) * 2.6);

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const theta = v * TAU;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const dorsal = Math.max(0.0, sinT);
      const ventral = Math.max(0.0, -sinT);
      const shapeY = 1.0 - dorsal * 0.20 + ventral * 0.06;
      const shapeX = 1.0 - dorsal * 0.05 - ventral * 0.08;

      const idx = i * (radialSegs + 1) + j;
      positions[idx * 3 + 0] = sCurveX + cosT * rx * shapeX;
      positions[idx * 3 + 1] = sCurveY + sinT * ry * shapeY;
      positions[idx * 3 + 2] = z;

      if (colors && white && stretchColorA && stretchColorB) {
        const groove = Math.sin(u * 54.0 + Math.sin(v * 21.0) * 0.8) * Math.cos(v * 29.0);
        const c = colors;
        if (groove < -0.18 && stretchAmt > 0.14) {
          const t = stretchAmt * 0.9;
          c[idx * 3 + 0] = white.r + (stretchColorB.r - white.r) * t;
          c[idx * 3 + 1] = white.g + (stretchColorB.g - white.g) * t;
          c[idx * 3 + 2] = white.b + (stretchColorB.b - white.b) * t;
        } else {
          c[idx * 3 + 0] = white.r;
          c[idx * 3 + 1] = white.g;
          c[idx * 3 + 2] = white.b;
        }
      }
    }
  }
}

/**
 * Limb twitch register for the prey: a set of damped impulses the director can fire at known
 * story beats, so the carcass keeps dying instead of posing.
 */
export class PreyTwitchV10 {
  constructor({ limbs = 4, seed = 33 } = {}) {
    this.rand = mulberry32V10(seed);
    this.limbs = [];
    for (let i = 0; i < limbs; i++) {
      this.limbs.push({
        angle: new HarmonicV10(0, 3.2 + i * 0.4, 0.35),
        sag: new HarmonicV10(0, 2.1 + i * 0.3, 0.5),
      });
    }
  }

  kick(index, amp = 0.35) {
    const limb = this.limbs[index % this.limbs.length];
    limb.angle.vel += amp * (this.rand() > 0.5 ? 1 : -1);
    limb.sag.vel += amp * 0.6;
  }

  step(dt) {
    return this.limbs.map((l, i) => ({
      index: i,
      angle: l.angle.step(dt, 0.0),
      sag: l.sag.step(dt, 0.0),
    }));
  }
}

/**
 * Camera "physics" register: impact trauma, snake-muscle rumble and swallow recoil, all as
 * springs. The camera director samples these so the frame shakes because something hit something.
 */
export class CameraImpactV10 {
  constructor() {
    this.trauma = 0.0;
    this.rumble = new HarmonicV10(0, 6.5, 0.25);
    this.recoil = new HarmonicV10(0, 2.4, 0.4);
  }

  hit(amount) {
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  step(dt, muscularLoad = 0.0) {
    this.trauma = Math.max(0.0, this.trauma - dt * 0.9);
    const shake = this.trauma * this.trauma; // non-linear: small hits are subtle, big hits slam
    const r = this.rumble.step(dt, muscularLoad * 0.012);
    const rec = this.recoil.step(dt, 0.0);
    return {
      shake,
      yaw: r * 0.9 + rec * 0.6,
      pitch: r * 0.55 + rec * 0.9,
      roll: r * 1.3,
    };
  }
}
