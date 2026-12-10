// Stickman Action Engine — Inspired by huashu-art-motion (RIG.ik2, RIG.limb, MO, CAM)
// Deterministic, clock-free function of `t` (seconds): works identically in browser Canvas2D and @napi-rs/canvas.

export const STAGE_W = 1920;
export const STAGE_H = 1080;
export const DURATION = 18;
export const FPS = 30;
export const BPM = 132;

const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / (b - a));

// Deterministic PRNG (Mulberry32)
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

// Motion curves (ported from huashu-art-motion MO)
export const MO = {
  smooth: (p) => { p = clamp(p); return p * p * p * (10 - 15 * p + 6 * p * p); },
  cubicIn: (p) => { p = clamp(p); return p * p * p; },
  cubicOut: (p) => { p = clamp(p); return 1 - Math.pow(1 - p, 3); },
  cubicInOut: (p) => { p = clamp(p); return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; },
  expoOut: (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.pow(2, -10 * p)),
  backOut: (p, s = 1.70158) => { p = clamp(p); const q = p - 1; return 1 + (s + 1) * q * q * q + s * q * q; },
  springHz: (t, freq = 3, decay = 8) => (t <= 0 ? 0 : 1 - Math.exp(-decay * t) * Math.cos(TAU * freq * t)),
  settle: (t, amp = 1, freq = 4, decay = 6) => (t <= 0 ? 0 : (amp * Math.sin(TAU * freq * t)) / Math.exp(decay * t)),
};

// 2-Bone Inverse Kinematics & Capsule Limb Geometry (ported from huashu-art-motion RIG)
export const RIG = {
  ik2(S, T, a, b, bendSign = 1) {
    const dx = T[0] - S[0];
    const dy = T[1] - S[1];
    const d = Math.max(0.01, Math.min(Math.hypot(dx, dy), a + b - 0.02));
    const ang = Math.atan2(dy, dx);
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    const e = ang + bendSign * Math.acos(cosA);
    const E = [S[0] + Math.cos(e) * a, S[1] + Math.sin(e) * a];
    const H = [S[0] + Math.cos(ang) * d, S[1] + Math.sin(ang) * d];
    return { E, H };
  },

  drawCapsule(c, A, B, wA, wB) {
    const a = Math.atan2(B[1] - A[1], B[0] - A[0]);
    const n = a + Math.PI / 2;
    c.beginPath();
    c.moveTo(A[0] + Math.cos(n) * (wA / 2), A[1] + Math.sin(n) * (wA / 2));
    c.lineTo(B[0] + Math.cos(n) * (wB / 2), B[1] + Math.sin(n) * (wB / 2));
    c.arc(B[0], B[1], wB / 2, n, n - Math.PI, true);
    c.lineTo(A[0] - Math.cos(n) * (wA / 2), A[1] - Math.sin(n) * (wA / 2));
    c.arc(A[0], A[1], wA / 2, n - Math.PI, n - TAU, true);
    c.closePath();
  },
};

// Chapter shot guide for UI player & tests
export const STICKMAN_CHAPTERS = [
  { id: 1, at: 0.0, title: 'Rooftop Sprint', label: '0:00 · Parkour Launch' },
  { id: 2, at: 3.1, title: 'Gap Vault & Dive Roll', label: '0:03 · Gap Vault' },
  { id: 3, at: 6.2, title: 'Crimson Intercept', label: '0:06 · High-Speed Clash' },
  { id: 4, at: 10.2, title: 'Bullet-Time Matrix Dodge', label: '0:10 · Slow-Mo Dodge' },
  { id: 5, at: 13.4, title: 'Sky-Drop Finisher', label: '0:13 · Shockwave Slam' },
  { id: 6, at: 15.8, title: 'Hero Landing', label: '0:16 · Victory Pose' },
];

// Impact schedule (shared with audio synthesizer for sample-accurate hits!)
export const IMPACT_EVENTS = [
  { at: 0.25, type: 'whoosh', x: 260, y: 720, power: 0.6 },
  { at: 1.95, type: 'jump', x: 930, y: 740, power: 0.85 },
  { at: 3.15, type: 'land', x: 1440, y: 660, power: 0.9 },
  { at: 4.55, type: 'jump', x: 1880, y: 660, power: 0.75 },
  { at: 5.45, type: 'land', x: 2300, y: 740, power: 0.8 },
  { at: 6.85, type: 'clash', x: 2790, y: 660, power: 1.0, color: '#38BDF8' },
  { at: 7.45, type: 'clash', x: 2835, y: 635, power: 0.95, color: '#FB7185' },
  { at: 8.05, type: 'clash', x: 2860, y: 675, power: 1.05, color: '#FBBF24' },
  { at: 8.75, type: 'heavyHit', x: 2910, y: 620, power: 1.35, color: '#38BDF8' },
  { at: 10.25, type: 'slomoIn', x: 3180, y: 640, power: 0.9 },
  { at: 12.15, type: 'counterKick', x: 3250, y: 615, power: 1.45, color: '#38BDF8' },
  { at: 13.35, type: 'superJump', x: 3320, y: 740, power: 1.1 },
  { at: 14.60, type: 'megaSlam', x: 3660, y: 740, power: 2.0, color: '#38BDF8' },
  { at: 16.10, type: 'heroCape', x: 3660, y: 700, power: 0.7 },
];

// Rooftop buildings in world coordinates
export const BUILDINGS = [
  { x: -300, w: 1280, y: 740, h: 650, label: 'SECTOR 01', neon: '#38BDF8', antennas: [120, 780] },
  { x: 1340, w: 660, y: 660, h: 730, label: 'TOWER B', neon: '#F59E0B', antennas: [1520] },
  { x: 2180, w: 2050, y: 740, h: 650, label: 'APEX ARENA', neon: '#FB7185', antennas: [2420, 3920] },
];

export function groundAt(wx) {
  for (const b of BUILDINGS) {
    if (wx >= b.x && wx <= b.x + b.w) return b.y;
  }
  return 1250;
}

// Evaluate character rig pose at time `t`
function makeStickPose({
  hip,
  lean = 0,
  headOff = [0, 0],
  handL,
  handR,
  footL,
  footR,
  elbowL = -1,
  elbowR = 1,
  kneeL = 1,
  kneeR = 1,
  scale = 1,
  spin = 0,
  weapon = null,
  aura = 0,
}) {
  const torsoLen = 78 * scale;
  const neck = [
    hip[0] + Math.sin(lean) * torsoLen,
    hip[1] - Math.cos(lean) * torsoLen,
  ];
  const headDir = lean * 0.72;
  const head = [
    neck[0] + Math.sin(headDir) * (27 * scale) + headOff[0],
    neck[1] - Math.cos(headDir) * (27 * scale) + headOff[1],
  ];

  // Rotate around center of mass when airborne flipping
  let rotPoint = (p) => p;
  if (Math.abs(spin) > 1e-4) {
    const cx = (hip[0] + neck[0]) * 0.5;
    const cy = (hip[1] + neck[1]) * 0.5;
    const cs = Math.cos(spin);
    const sn = Math.sin(spin);
    rotPoint = (p) => {
      const dx = p[0] - cx;
      const dy = p[1] - cy;
      return [cx + dx * cs - dy * sn, cy + dx * sn + dy * cs];
    };
  }

  const H_hip = rotPoint(hip);
  const H_neck = rotPoint(neck);
  const H_head = rotPoint(head);
  const armUpper = 44 * scale;
  const armLower = 42 * scale;
  const legUpper = 52 * scale;
  const legLower = 52 * scale;

  const armL = RIG.ik2(H_neck, rotPoint(handL), armUpper, armLower, elbowL);
  const armR = RIG.ik2(H_neck, rotPoint(handR), armUpper, armLower, elbowR);
  const legL = RIG.ik2(H_hip, rotPoint(footL), legUpper, legLower, kneeL);
  const legR = RIG.ik2(H_hip, rotPoint(footR), legUpper, legLower, kneeR);

  return {
    hip: H_hip,
    neck: H_neck,
    head: H_head,
    headR: 21 * scale,
    armL,
    armR,
    legL,
    legR,
    scale,
    lean: lean + spin,
    weapon,
    aura,
  };
}

// Procedural run cycle helper
function runPose(wx, gy, phase, speedFactor = 1, facing = 1, aura = 0) {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const bounce = Math.abs(Math.sin(phase)) * 14 * speedFactor;
  const hip = [wx, gy - 94 - bounce];
  const lean = facing * (0.34 * speedFactor + 0.05 * Math.sin(phase * 2));

  const strideX = 56 * speedFactor * facing;
  const liftL = Math.max(0, -c) * 38 * speedFactor;
  const liftR = Math.max(0, c) * 38 * speedFactor;

  const footL = [wx - s * strideX, gy - liftL];
  const footR = [wx + s * strideX, gy - liftR];

  const armSwing = 52 * speedFactor * facing;
  const neckApprox = [hip[0] + Math.sin(lean) * 78, hip[1] - Math.cos(lean) * 78];
  const handL = [neckApprox[0] + s * armSwing + facing * 10, neckApprox[1] + 28 - Math.abs(s) * 18];
  const handR = [neckApprox[0] - s * armSwing + facing * 14, neckApprox[1] + 24 - Math.abs(s) * 22];

  return makeStickPose({
    hip,
    lean,
    handL,
    handR,
    footL,
    footR,
    elbowL: -facing,
    elbowR: -facing,
    kneeL: facing,
    kneeR: facing,
    aura,
  });
}

// Compute Hero (Cyan Scarf Stickman) state at time `t`
export function heroState(t) {
  // Segment 1: 0.0 -> 1.95s: Sprint across Building 1 (x: 160 -> 930)
  if (t < 1.95) {
    const p = seg(t, 0, 1.95);
    const e = MO.cubicIn(p * 0.35) * 0.2 + p * 0.8;
    const wx = lerp(140, 930, clamp(e));
    const phase = t * 15.5;
    return { ...runPose(wx, 740, phase, 1.08, 1, 0.25), facing: 1, scarfWind: 1.2 };
  }

  // Segment 2: 1.95 -> 3.15s: Huge front-flip vault across gap (930,740 -> 1440,660)
  if (t < 3.15) {
    const p = seg(t, 1.95, 3.15);
    const wx = lerp(930, 1440, p);
    const arc = 4 * p * (1 - p);
    const wy = lerp(740, 660, p) - arc * 255;
    const tuck = Math.sin(p * Math.PI);
    const spin = p * TAU;
    const hip = [wx, wy - 86];
    return {
      ...makeStickPose({
        hip,
        lean: 0.35,
        spin,
        handL: [wx - 22, wy - 130 + tuck * 36],
        handR: [wx + 32, wy - 125 + tuck * 36],
        footL: [wx - 18, wy - 12 - tuck * 44],
        footR: [wx + 22, wy - 8 - tuck * 48],
        elbowL: -1,
        elbowR: -1,
        kneeL: 1,
        kneeR: 1,
        aura: 0.55,
      }),
      facing: 1,
      scarfWind: 1.8,
    };
  }

  // Segment 3: 3.15 -> 4.55s: Landing squash + rooftop sprint on Tower B (1440 -> 1880)
  if (t < 4.55) {
    const p = seg(t, 3.15, 4.55);
    const wx = lerp(1440, 1880, MO.smooth(p) * 0.25 + p * 0.75);
    const squash = Math.exp(-(t - 3.15) * 9) * 28;
    const pose = runPose(wx, 660 + squash * 0.35, (t - 3.15) * 16.5, 1.12, 1, 0.35);
    pose.hip[1] += squash;
    pose.neck[1] += squash * 1.1;
    pose.head[1] += squash * 1.15;
    return { ...pose, facing: 1, scarfWind: 1.35 };
  }

  // Segment 4: 4.55 -> 5.45s: Parkour Kong-Vault drop to Apex Arena (1880,660 -> 2300,740)
  if (t < 5.45) {
    const p = seg(t, 4.55, 5.45);
    const wx = lerp(1880, 2300, p);
    const wy = lerp(660, 740, p * p) - Math.sin(p * Math.PI) * 145;
    const hip = [wx, wy - 92];
    return {
      ...makeStickPose({
        hip,
        lean: 0.52 - p * 0.3,
        handL: [wx + 48, wy - 148 + p * 35],
        handR: [wx - 38, wy - 165 + p * 25],
        footL: [wx - 44 + p * 30, wy - 28],
        footR: [wx + 36, wy - 8],
        elbowL: -1,
        elbowR: -1,
        kneeL: 1,
        kneeR: 1,
        aura: 0.5,
      }),
      facing: 1,
      scarfWind: 1.6,
    };
  }

  // Segment 5: 5.45 -> 6.65s: Dash into combat stance (2300 -> 2735)
  if (t < 6.65) {
    const p = seg(t, 5.45, 6.65);
    const e = MO.expoOut(p);
    const wx = lerp(2300, 2735, e);
    if (p < 0.72) {
      return { ...runPose(wx, 740, (t - 5.45) * 17, 1.15, 1, 0.5), facing: 1, scarfWind: 1.4 };
    }
    const sp = seg(p, 0.72, 1.0);
    const hip = [wx, 740 - 82];
    return {
      ...makeStickPose({
        hip,
        lean: lerp(0.35, -0.12, sp),
        handL: [wx - 34, 740 - 142],
        handR: [wx + 54, 740 - 150],
        footL: [wx - 46, 740],
        footR: [wx + 48, 740],
        elbowL: -1,
        elbowR: 1,
        kneeL: 1,
        kneeR: 1,
        aura: 0.65,
      }),
      facing: 1,
      scarfWind: 0.9,
    };
  }

  // Segment 6: 6.65 -> 9.20s: Rapid 4-hit Anime/Xiao-Xiao Combo!
  if (t < 9.20) {
    // Sub-beat A (6.65 - 7.30): Lunging Straight Punch (hits at 6.85)
    if (t < 7.30) {
      const p = seg(t, 6.65, 7.30);
      const strike = p < 0.31 ? MO.expoOut(p / 0.31) : 1 - 0.25 * seg(p, 0.31, 1);
      const wx = lerp(2735, 2775, strike);
      const hip = [wx, 740 - 84];
      return {
        ...makeStickPose({
          hip,
          lean: 0.38 * strike,
          handL: [wx - 32, 740 - 135],
          handR: [wx + lerp(28, 108, strike), 740 - 154],
          footL: [wx - 54, 740],
          footR: [wx + 50, 740],
          elbowL: -1,
          elbowR: -1,
          kneeL: 1,
          kneeR: 1,
          aura: 0.85,
        }),
        facing: 1,
        scarfWind: 1.3,
      };
    }
    // Sub-beat B (7.30 - 7.90): High Guard Block against Crimson Kick (7.45)
    if (t < 7.90) {
      const p = seg(t, 7.30, 7.90);
      const pushBack = p > 0.25 ? MO.expoOut(seg(p, 0.25, 0.85)) * -24 : 0;
      const wx = 2775 + pushBack;
      const hip = [wx, 740 - 80];
      return {
        ...makeStickPose({
          hip,
          lean: -0.18,
          handL: [wx + 42, 740 - 168],
          handR: [wx + 48, 740 - 148],
          footL: [wx - 58, 740],
          footR: [wx + 36, 740],
          elbowL: 1,
          elbowR: 1,
          kneeL: 1,
          kneeR: 1,
          aura: 0.8,
        }),
        facing: 1,
        scarfWind: 1.1,
      };
    }
    // Sub-beat C (7.90 - 8.50): Low Sweep Kick (8.05)
    if (t < 8.50) {
      const p = seg(t, 7.90, 8.50);
      const kick = p < 0.35 ? MO.expoOut(p / 0.35) : 1 - 0.4 * seg(p, 0.35, 1);
      const wx = lerp(2751, 2810, kick);
      const hip = [wx, 740 - 58];
      return {
        ...makeStickPose({
          hip,
          lean: -0.45 * kick,
          handL: [wx - 48, 740 - 12],
          handR: [wx + 24, 740 - 115],
          footL: [wx - 22, 740],
          footR: [wx + lerp(35, 118, kick), 740 - 32 * kick],
          elbowL: -1,
          elbowR: 1,
          kneeL: 1,
          kneeR: -1,
          aura: 0.9,
        }),
        facing: 1,
        scarfWind: 1.5,
      };
    }
    // Sub-beat D (8.50 - 9.20): Rising Uppercut Launch! (8.75)
    const p = seg(t, 8.50, 9.20);
    const up = p < 0.38 ? MO.expoOut(p / 0.38) : 1;
    const air = Math.sin(p * Math.PI) * 95;
    const wx = lerp(2810, 2865, up);
    const wy = 740 - air;
    const hip = [wx, wy - 92];
    return {
      ...makeStickPose({
        hip,
        lean: -0.12 * up,
        handL: [wx - 34, wy - 130],
        handR: [wx + 44, wy - lerp(110, 225, up)],
        footL: [wx - 28, wy - 6],
        footR: [wx + 32, wy - 26 * up],
        elbowL: -1,
        elbowR: 1,
        kneeL: 1,
        kneeR: 1,
        aura: 1.15,
      }),
      facing: 1,
      scarfWind: 1.7,
    };
  }

  // Segment 7: 9.20 -> 10.20s: Chase step forward before Crimson's spear-beam counter
  if (t < 10.20) {
    const p = seg(t, 9.20, 10.20);
    const wx = lerp(2865, 3150, MO.cubicOut(p));
    return { ...runPose(wx, 740, (t - 9.20) * 14, 0.95, 1, 0.8), facing: 1, scarfWind: 1.1 };
  }

  // Segment 8: 10.20 -> 12.10s: BULLET-TIME MATRIX BACKBEND DODGE!
  if (t < 12.10) {
    const p = seg(t, 10.20, 12.10);
    const bend = p < 0.35 ? MO.expoOut(p / 0.35) : p > 0.82 ? 1 - MO.cubicIn(seg(p, 0.82, 1)) : 1;
    const wx = 3150 - bend * 18;
    const hip = [wx, 740 - lerp(88, 62, bend)];
    return {
      ...makeStickPose({
        hip,
        lean: -1.16 * bend,
        headOff: [-12 * bend, 8 * bend],
        handL: [wx - 82 * bend - 18, 740 - lerp(135, 22, bend)],
        handR: [wx - 12 * bend + 20, 740 - lerp(140, 118, bend)],
        footL: [wx - 44, 740],
        footR: [wx + 58, 740],
        elbowL: -1,
        elbowR: 1,
        kneeL: 1,
        kneeR: 1,
        aura: 1.35,
      }),
      facing: 1,
      scarfWind: 0.45, // slow-mo fluttering
    };
  }

  // Segment 9: 12.10 -> 13.35s: Handspring Bicycle Counter-Kick (12.15) + Crouch Charge
  if (t < 13.35) {
    if (t < 12.75) {
      const p = seg(t, 12.10, 12.75);
      const kick = p < 0.3 ? MO.expoOut(p / 0.3) : 1 - 0.5 * seg(p, 0.3, 1);
      const wx = lerp(3150, 3230, p);
      const wy = 740 - Math.sin(p * Math.PI) * 70;
      const hip = [wx, wy - 88];
      return {
        ...makeStickPose({
          hip,
          lean: -0.55 * kick,
          handL: [wx - 45, wy - 110],
          handR: [wx - 15, wy - 125],
          footL: [wx - 20, wy - 18],
          footR: [wx + lerp(30, 118, kick), wy - lerp(40, 148, kick)],
          elbowL: -1,
          elbowR: -1,
          kneeL: 1,
          kneeR: -1,
          aura: 1.35,
        }),
        facing: 1,
        scarfWind: 1.8,
      };
    }
    // 12.75 -> 13.35: Deep coil crouch with crackling cyan energy!
    const p = seg(t, 12.75, 13.35);
    const coil = MO.cubicOut(p);
    const wx = lerp(3230, 3320, coil);
    const hip = [wx, 740 - lerp(88, 50, coil)];
    return {
      ...makeStickPose({
        hip,
        lean: 0.48 * coil,
        handL: [wx - 48, 740 - 65],
        handR: [wx - 32, 740 - 55],
        footL: [wx - 42, 740],
        footR: [wx + 44, 740],
        elbowL: -1,
        elbowR: -1,
        kneeL: 1,
        kneeR: 1,
        aura: 1.0 + coil * 1.1,
      }),
      facing: 1,
      scarfWind: 2.0,
    };
  }

  // Segment 10: 13.35 -> 14.60s: SKY-DROP METEOR SLAM! (Apex -> Ground Impact at 14.60)
  if (t < 14.60) {
    const p = seg(t, 13.35, 14.60);
    const wx = lerp(3320, 3660, MO.cubicInOut(p));
    // Shoot high up until p=0.58, then rocket straight down!
    const wy = p < 0.58
      ? lerp(740, 250, MO.cubicOut(p / 0.58))
      : lerp(250, 740, MO.cubicIn((p - 0.58) / 0.42));
    const dive = p < 0.58 ? p * 0.4 : lerp(0.25, 0.85, (p - 0.58) / 0.42);
    const spin = p < 0.55 ? (p / 0.55) * TAU : 0;
    const hip = [wx, wy - 84];
    const slamReady = seg(p, 0.55, 0.95);
    return {
      ...makeStickPose({
        hip,
        lean: dive,
        spin,
        handL: [wx - 32, wy - 145],
        handR: [wx + lerp(28, 56, slamReady), wy - lerp(165, 25, slamReady)],
        footL: [wx - 36, wy - 25],
        footR: [wx + 28, wy - 10],
        elbowL: -1,
        elbowR: 1,
        kneeL: 1,
        kneeR: 1,
        weapon: 'meteorFist',
        aura: 2.2,
      }),
      facing: 1,
      scarfWind: 2.5,
    };
  }

  // Segment 11: 14.60 -> 18.00s: Superhero 3-point landing -> Slow stand up with wind-blown scarf
  const p = seg(t, 14.60, 18.0);
  const stand = seg(t, 15.85, 17.15);
  const eStand = MO.smooth(stand);
  const breath = Math.sin(t * 3.2) * 3 * eStand;
  const wx = 3660;
  const hip = [wx, 740 - lerp(48, 94, eStand) + breath];
  return {
    ...makeStickPose({
      hip,
      lean: lerp(0.62, 0.06, eStand),
      handL: [wx - lerp(46, 34, eStand), 740 - lerp(74, 108 - breath, eStand)],
      handR: [wx + lerp(38, 36, eStand), 740 - lerp(4, 112 - breath, eStand)],
      footL: [wx - lerp(54, 32, eStand), 740],
      footR: [wx + lerp(48, 30, eStand), 740],
      elbowL: -1,
      elbowR: 1,
      kneeL: 1,
      kneeR: 1,
      aura: lerp(2.0, 0.55, clamp((t - 14.6) / 1.4)),
    }),
    facing: 1,
    scarfWind: 1.55,
  };
}

// Compute Rival (Crimson Striker) state at time `t`
export function rivalState(t) {
  if (t < 5.6) {
    // Waiting on Apex Arena rooftop, arms crossed
    const wx = 2940;
    const breath = Math.sin(t * 3) * 2.5;
    return {
      visible: true,
      ...makeStickPose({
        hip: [wx, 740 - 94 + breath],
        lean: -0.05,
        handL: [wx - 18, 740 - 136 + breath],
        handR: [wx + 16, 740 - 138 + breath],
        footL: [wx - 28, 740],
        footR: [wx + 28, 740],
        elbowL: 1,
        elbowR: -1,
        kneeL: -1,
        kneeR: -1,
        aura: 0.35,
      }),
      facing: -1,
      beam: null,
    };
  }

  // 5.6 -> 6.65: Dash left to intercept Hero!
  if (t < 6.65) {
    const p = seg(t, 5.6, 6.65);
    const wx = lerp(2940, 2855, MO.cubicOut(p));
    return {
      visible: true,
      ...runPose(wx, 740, (t - 5.6) * 16, 1.0, -1, 0.65),
      facing: -1,
      beam: null,
    };
  }

  // 6.65 -> 8.75: Clash exchange
  if (t < 8.75) {
    // 6.65 - 7.30: Takes/parries punch at 6.85
    if (t < 7.30) {
      const hit = t > 6.85 ? MO.expoOut(seg(t, 6.85, 7.25)) : 0;
      const wx = 2855 + hit * 28;
      return {
        visible: true,
        ...makeStickPose({
          hip: [wx, 740 - 86],
          lean: 0.22 * hit,
          handL: [wx - 44, 740 - 156],
          handR: [wx - 28, 740 - 142],
          footL: [wx - 36, 740],
          footR: [wx + 46, 740],
          elbowL: -1,
          elbowR: -1,
          kneeL: -1,
          kneeR: -1,
          aura: 0.8,
        }),
        facing: -1,
        beam: null,
      };
    }
    // 7.30 - 7.90: High Roundhouse Kick at Hero! (7.45)
    if (t < 7.90) {
      const p = seg(t, 7.30, 7.90);
      const k = p < 0.3 ? MO.expoOut(p / 0.3) : 1 - 0.5 * seg(p, 0.3, 1);
      const wx = lerp(2883, 2850, k);
      return {
        visible: true,
        ...makeStickPose({
          hip: [wx, 740 - 90],
          lean: 0.42 * k,
          handL: [wx - 32, 740 - 140],
          handR: [wx + 42, 740 - 130],
          footL: [wx - lerp(28, 108, k), 740 - lerp(10, 152, k)],
          footR: [wx + 18, 740],
          elbowL: -1,
          elbowR: 1,
          kneeL: 1,
          kneeR: -1,
          aura: 0.95,
        }),
        facing: -1,
        beam: null,
      };
    }
    // 7.90 - 8.75: Hops sweep then gets caught!
    const p = seg(t, 7.90, 8.75);
    const hop = Math.sin(clamp(p / 0.65) * Math.PI) * 58;
    const wx = 2895;
    const wy = 740 - hop;
    return {
      visible: true,
      ...makeStickPose({
        hip: [wx, wy - 86],
        lean: -0.15,
        handL: [wx - 48, wy - 146],
        handR: [wx + 24, wy - 132],
        footL: [wx - 30, wy - 18],
        footR: [wx + 32, wy - 12],
        elbowL: -1,
        elbowR: 1,
        kneeL: -1,
        kneeR: -1,
        aura: 0.85,
      }),
      facing: -1,
      beam: null,
    };
  }

  // 8.75 -> 10.10: Knocked back through air, skids to stop at x=3430
  if (t < 10.10) {
    const p = seg(t, 8.75, 10.10);
    const wx = lerp(2895, 3430, MO.expoOut(p));
    const arc = p < 0.55 ? Math.sin((p / 0.55) * Math.PI) * 135 : 0;
    const wy = 740 - arc;
    const recover = seg(p, 0.55, 1.0);
    return {
      visible: true,
      ...makeStickPose({
        hip: [wx, wy - lerp(78, 70, recover)],
        lean: lerp(0.55, -0.28, recover),
        handL: [wx - lerp(52, 65, recover), wy - lerp(135, 148, recover)],
        handR: [wx + 38, wy - lerp(110, 145, recover)],
        footL: [wx - 46, wy],
        footR: [wx + 48, wy],
        elbowL: -1,
        elbowR: 1,
        kneeL: -1,
        kneeR: -1,
        aura: 1.05,
      }),
      facing: -1,
      beam: null,
    };
  }

  // 10.10 -> 12.15: Fires horizontal Crimson Energy Lance across Hero's chest in Bullet-Time!
  if (t < 12.15) {
    const p = seg(t, 10.10, 12.15);
    const wx = lerp(3430, 3315, seg(p, 0.65, 1.0));
    // Energy lance tip slices right over Hero's arched torso (x=3132, chest ~ y=645)!
    const tipX = lerp(3380, 2920, clamp((t - 10.18) / 1.45));
    const beamY = 740 - 134;
    return {
      visible: true,
      ...makeStickPose({
        hip: [wx, 740 - 86],
        lean: -0.32,
        handL: [wx - 88, 740 - 134],
        handR: [wx + 36, 740 - 126],
        footL: [wx - 54, 740],
        footR: [wx + 52, 740],
        elbowL: -1,
        elbowR: 1,
        kneeL: -1,
        kneeR: -1,
        aura: 1.35,
      }),
      facing: -1,
      beam: { x0: wx - 92, x1: tipX, y: beamY, alpha: 1 - seg(p, 0.88, 1.0) },
    };
  }

  // 12.15 -> 14.60: Staggered back to x=3680 by Hero's counter-kick, looks up at incoming Meteor Slam!
  if (t < 14.60) {
    const p = seg(t, 12.15, 14.60);
    const wx = lerp(3295, 3685, MO.expoOut(clamp(p / 0.55)));
    const arc = p < 0.35 ? Math.sin((p / 0.35) * Math.PI) * 90 : 0;
    const wy = 740 - arc;
    const lookUp = seg(p, 0.45, 0.9);
    return {
      visible: true,
      ...makeStickPose({
        hip: [wx, wy - 78],
        lean: lerp(0.45, 0.18, lookUp),
        headOff: [0, -8 * lookUp],
        handL: [wx - 42, wy - lerp(120, 165, lookUp)],
        handR: [wx + 38, wy - lerp(110, 162, lookUp)],
        footL: [wx - 40, wy],
        footR: [wx + 42, wy],
        elbowL: -1,
        elbowR: 1,
        kneeL: -1,
        kneeR: -1,
        aura: 0.75,
      }),
      facing: -1,
      beam: null,
    };
  }

  // 14.60 -> 18.00: Blasted off-stage by Mega-Slam shockwave!
  const p = seg(t, 14.60, 15.85);
  if (p >= 1) return { visible: false };
  const wx = lerp(3685, 4380, p);
  const wy = 740 - Math.sin(p * Math.PI * 0.85) * 320;
  return {
    visible: true,
    ...makeStickPose({
      hip: [wx, wy - 80],
      lean: 0.6,
      spin: p * 9.5,
      handL: [wx - 50, wy - 130],
      handR: [wx + 50, wy - 130],
      footL: [wx - 40, wy - 10],
      footR: [wx + 40, wy - 10],
      aura: 0.4,
    }),
    facing: -1,
    beam: null,
  };
}

// World Camera (ported from huashu-art-motion CAM: zoom, focus tracking, impact shake, dutch roll)
export function cameraAt(t, hero) {
  let x = hero.hip[0] + 130;
  let y = hero.hip[1] - 55;
  let z = 1.05;
  let r = 0;

  if (t < 1.95) {
    const p = seg(t, 0, 1.95);
    z = lerp(1.18, 1.02, MO.smooth(p));
    x = hero.hip[0] + 190;
    y = 580;
  } else if (t < 3.2) {
    // Pull wide to admire the rooftop gap flip
    const p = seg(t, 1.95, 3.2);
    z = lerp(1.02, 0.88, Math.sin(p * Math.PI));
    x = hero.hip[0] + 120;
    y = lerp(580, 505, Math.sin(p * Math.PI));
    r = Math.sin(p * Math.PI) * -0.025;
  } else if (t < 6.5) {
    z = lerp(0.96, 1.08, seg(t, 3.2, 6.5));
    x = hero.hip[0] + 180;
    y = lerp(540, 585, seg(t, 4.5, 5.6));
  } else if (t < 9.2) {
    // Tight kinetic combat framing!
    z = 1.28 + 0.08 * Math.sin((t - 6.5) * 4);
    x = hero.hip[0] + 55;
    y = 595;
    r = 0.018 * Math.sin((t - 6.5) * 7);
  } else if (t < 10.2) {
    const p = seg(t, 9.2, 10.2);
    z = lerp(1.24, 1.12, p);
    x = lerp(hero.hip[0] + 80, 3240, p);
    y = 590;
  } else if (t < 12.15) {
    // Bullet-Time Matrix Zoom-in!
    const p = seg(t, 10.2, 12.15);
    const zCurve = Math.sin(clamp(p / 0.85) * Math.PI * 0.5);
    z = lerp(1.14, 1.62, zCurve);
    x = lerp(3240, hero.hip[0] + 25, MO.cubicOut(p));
    y = lerp(590, 622, MO.cubicOut(p));
    r = -0.045 * Math.sin(p * Math.PI);
  } else if (t < 13.35) {
    const p = seg(t, 12.15, 13.35);
    z = lerp(1.48, 1.15, MO.cubicOut(p));
    x = hero.hip[0] + 70;
    y = 595;
  } else if (t < 14.60) {
    // Track up into the sky then slam down!
    const p = seg(t, 13.35, 14.60);
    z = lerp(1.15, 0.86, Math.sin(p * Math.PI));
    x = hero.hip[0] + 40;
    y = lerp(595, hero.hip[1] + 20, 0.85);
    r = p > 0.6 ? 0.035 : -0.02;
  } else {
    // Heroic wide -> medium settle
    const p = seg(t, 14.60, 18.0);
    z = lerp(0.92, 1.26, MO.smooth(seg(t, 15.2, 17.6)));
    x = lerp(3660, 3695, MO.smooth(p));
    y = lerp(585, 608, MO.smooth(p));
  }

  // Layer deterministic camera shakes from IMPACT_EVENTS
  let shakeX = 0;
  let shakeY = 0;
  for (const ev of IMPACT_EVENTS) {
    const dt = t - ev.at;
    if (dt >= 0 && dt < 0.42) {
      const amp = ev.power * 18 * Math.exp(-dt * 14);
      shakeX += Math.sin(dt * 95 + ev.at * 7) * amp;
      shakeY += Math.cos(dt * 112 + ev.at * 13) * amp;
    }
  }

  return { x: x + shakeX, y: y + shakeY, z, r };
}

// Deterministic scarf cloth ribbon trailing Hero's neck
function drawScarf(c, neck, t, wind = 1, facing = 1) {
  const segs = 7;
  const pts = [neck];
  for (let i = 1; i <= segs; i++) {
    const k = i / segs;
    const wave = Math.sin(t * (14 * Math.max(0.4, wind)) - i * 1.05) * (12 + i * 3.5) * wind;
    const flutterY = Math.cos(t * 19 - i * 0.9) * 5 * wind;
    pts.push([
      neck[0] - facing * i * (13 + 4 * wind) + wave * 0.25,
      neck[1] + 4 + i * 2.2 + wave * 0.65 + flutterY,
    ]);
  }
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  // Dark ink outline
  c.strokeStyle = '#070B14';
  c.lineWidth = 17;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.stroke();
  // Electric Cyan Scarf fill
  c.strokeStyle = '#38BDF8';
  c.lineWidth = 10;
  c.stroke();
  // Inner highlight
  c.strokeStyle = '#BAE6FD';
  c.lineWidth = 3.5;
  c.stroke();
  c.restore();
}

// Draw a Stickman using RIG.drawCapsule ("stroke thick black first, then fill solid color" union silhouette technique from huashu 31_haring / RIG)
function drawFighter(c, state, palette, t, isHero = true) {
  if (state.visible === false) return;
  const { hip, neck, head, headR, armL, armR, legL, legR, aura } = state;

  // Aura / Energy glow during combat peaks
  if (aura > 0.45) {
    const r = 85 + Math.sin(t * 24) * 10;
    const cx = (hip[0] + neck[0]) * 0.5;
    const cy = (hip[1] + neck[1]) * 0.5;
    const grad = c.createRadialGradient(cx, cy, 8, cx, cy, r * Math.min(1.6, aura));
    grad.addColorStop(0, palette.glowStrong);
    grad.addColorStop(0.5, palette.glowSoft);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    c.save();
    c.fillStyle = grad;
    c.beginPath();
    c.arc(cx, cy, r * Math.min(1.6, aura), 0, TAU);
    c.fill();
    c.restore();
  }

  // Hero's flowing scarf behind torso
  if (isHero) {
    drawScarf(c, neck, t, state.scarfWind ?? 1, state.facing ?? 1);
  }

  // Back limbs (drawn slightly darker for crisp 2.5D readability)
  c.save();
  c.fillStyle = palette.backLimb;
  c.strokeStyle = '#050811';
  c.lineWidth = 6;
  const backParts = [
    [neck, armL.E, 14, 12],
    [armL.E, armL.H, 12, 10],
    [hip, legL.E, 17, 14],
    [legL.E, legL.H, 14, 11],
  ];
  for (const [A, B, wA, wB] of backParts) {
    RIG.drawCapsule(c, A, B, wA, wB);
    c.stroke();
    c.fill();
  }

  // Main torso + front limbs union pass: thick ink outline -> crisp core fill
  const frontParts = [
    [neck, hip, 20, 16],
    [neck, armR.E, 15, 13],
    [armR.E, armR.H, 13, 11],
    [hip, legR.E, 18, 15],
    [legR.E, legR.H, 15, 12],
  ];

  c.strokeStyle = '#050811';
  c.lineWidth = 8;
  for (const [A, B, wA, wB] of frontParts) {
    RIG.drawCapsule(c, A, B, wA, wB);
    c.stroke();
  }
  c.beginPath();
  c.arc(head[0], head[1], headR + 4, 0, TAU);
  c.fillStyle = '#050811';
  c.fill();

  c.fillStyle = palette.body;
  for (const [A, B, wA, wB] of frontParts) {
    RIG.drawCapsule(c, A, B, wA, wB);
    c.fill();
  }

  // Head sphere
  c.beginPath();
  c.arc(head[0], head[1], headR, 0, TAU);
  c.fillStyle = palette.body;
  c.fill();

  // Glowing visor / eyes slit
  const dir = state.facing ?? 1;
  c.fillStyle = palette.visor;
  c.beginPath();
  c.roundRect(head[0] + (dir > 0 ? 3 : -15), head[1] - 5, 12, 5.5, 2.5);
  c.fill();

  // Meteor Fist Effect during Segment 10
  if (state.weapon === 'meteorFist') {
    const fx = armR.H[0];
    const fy = armR.H[1];
    const g = c.createRadialGradient(fx, fy, 4, fx, fy, 58);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.35, '#38BDF8');
    g.addColorStop(1, 'rgba(56,189,248,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(fx, fy, 58, 0, TAU);
    c.fill();
  }
  c.restore();
}

// Draw Crimson's Bullet-Time Energy Lance
function drawEnergyBeam(c, beam, t) {
  if (!beam || beam.alpha <= 0) return;
  c.save();
  c.globalAlpha = beam.alpha;
  const { x0, x1, y } = beam;

  // Outer crimson plasma glow
  c.strokeStyle = 'rgba(251, 113, 133, 0.38)';
  c.lineWidth = 34 + Math.sin(t * 40) * 6;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x0, y);
  c.lineTo(x1, y);
  c.stroke();

  // Mid hot rose core
  c.strokeStyle = '#F43F5E';
  c.lineWidth = 14;
  c.stroke();

  // White-hot razor center
  c.strokeStyle = '#FFF1F2';
  c.lineWidth = 5;
  c.stroke();

  // Spearhead flare at tip x1
  const g = c.createRadialGradient(x1, y, 2, x1, y, 48);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.4, '#FB7185');
  g.addColorStop(1, 'rgba(244,63,94,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(x1, y, 48, 0, TAU);
  c.fill();
  c.restore();
}

// Draw Parallax Cyber-Dusk Skyline
function drawSkyAndParallax(c, cam, t, bulletTime) {
  // Sky gradient shifts deeper during Bullet-Time
  const sky = c.createLinearGradient(0, 0, 0, STAGE_H);
  if (bulletTime > 0.01) {
    sky.addColorStop(0, '#050816');
    sky.addColorStop(0.55, '#0F172A');
    sky.addColorStop(1, '#1E1B4B');
  } else {
    sky.addColorStop(0, '#070B19');
    sky.addColorStop(0.52, '#111C38');
    sky.addColorStop(0.85, '#1E293B');
    sky.addColorStop(1, '#312E81');
  }
  c.fillStyle = sky;
  c.fillRect(0, 0, STAGE_W, STAGE_H);

  // Giant stylized cyber-moon / sun disc in deep background (parallax 0.08)
  const moonX = STAGE_W * 0.68 - (cam.x - 1800) * 0.06;
  const moonY = 250 - (cam.y - 580) * 0.04;
  const moonGlow = c.createRadialGradient(moonX, moonY, 40, moonX, moonY, 340);
  moonGlow.addColorStop(0, bulletTime > 0.2 ? 'rgba(244,63,94,0.34)' : 'rgba(56,189,248,0.28)');
  moonGlow.addColorStop(0.5, 'rgba(99,102,241,0.10)');
  moonGlow.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = moonGlow;
  c.fillRect(0, 0, STAGE_W, STAGE_H);

  c.fillStyle = bulletTime > 0.2 ? 'rgba(255,228,230,0.9)' : 'rgba(240,249,255,0.92)';
  c.beginPath();
  c.arc(moonX, moonY, 92, 0, TAU);
  c.fill();

  // Far city silhouette layer (parallax 0.22)
  c.save();
  const pxFar = -cam.x * 0.22;
  c.fillStyle = '#0B1325';
  for (let i = -2; i < 24; i++) {
    const r = rng(100 + i * 31);
    const bw = 110 + r() * 95;
    const bh = 260 + r() * 380;
    const bx = pxFar + i * 165;
    const by = STAGE_H - bh + 80;
    c.fillRect(bx, by, bw, bh);
    // Tiny lit windows
    c.fillStyle = i % 3 === 0 ? 'rgba(56,189,248,0.22)' : 'rgba(251,191,36,0.16)';
    for (let wy = by + 24; wy < STAGE_H - 60; wy += 34) {
      if (r() > 0.45) c.fillRect(bx + 18, wy, bw - 36, 6);
    }
    c.fillStyle = '#0B1325';
  }
  c.restore();

  // Mid city layer (parallax 0.45)
  c.save();
  const pxMid = -cam.x * 0.45;
  for (let i = -2; i < 28; i++) {
    const r = rng(500 + i * 19);
    const bw = 130 + r() * 120;
    const bh = 210 + r() * 290;
    const bx = pxMid + i * 210;
    const by = STAGE_H - bh + 110;
    c.fillStyle = '#111B33';
    c.fillRect(bx, by, bw, bh);
    c.strokeStyle = 'rgba(148,163,184,0.14)';
    c.lineWidth = 2;
    c.strokeRect(bx, by, bw, bh);
  }
  c.restore();
}

// Draw Foreground World Rooftops, Neon Signs, and Shockwave Crater
function drawWorldStage(c, t) {
  for (const b of BUILDINGS) {
    // Building body
    const grad = c.createLinearGradient(0, b.y, 0, b.y + b.h);
    grad.addColorStop(0, '#1E293B');
    grad.addColorStop(0.15, '#0F172A');
    grad.addColorStop(1, '#050811');
    c.fillStyle = grad;
    c.fillRect(b.x, b.y, b.w, b.h);

    // Rooftop concrete ledge + bold ink border (huashu architectural crispness)
    c.fillStyle = '#334155';
    c.fillRect(b.x - 8, b.y, b.w + 16, 22);
    c.strokeStyle = '#050811';
    c.lineWidth = 6;
    c.strokeRect(b.x - 8, b.y, b.w + 16, 22);

    // Neon trim strip along roof edge
    c.fillStyle = b.neon;
    c.fillRect(b.x + 12, b.y + 30, b.w - 24, 5);

    // Rooftop antennas / vents
    for (const ax of b.antennas) {
      c.strokeStyle = '#475569';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(ax, b.y);
      c.lineTo(ax, b.y - 120);
      c.stroke();
      // Blinking beacon
      const blink = 0.4 + 0.6 * Math.abs(Math.sin(t * 4 + ax));
      c.fillStyle = `rgba(244,63,94,${blink.toFixed(2)})`;
      c.beginPath();
      c.arc(ax, b.y - 124, 6, 0, TAU);
      c.fill();
    }

    // Industrial grid stripes
    c.strokeStyle = 'rgba(148,163,184,0.10)';
    c.lineWidth = 2;
    for (let gx = b.x + 80; gx < b.x + b.w - 40; gx += 120) {
      c.beginPath();
      c.moveTo(gx, b.y + 44);
      c.lineTo(gx, b.y + b.h);
      c.stroke();
    }
  }

  // Post-14.60s Mega-Slam Crater & Flying Rooftop Debris at x=3660, y=740!
  if (t >= 14.60) {
    const dt = t - 14.60;
    const fade = clamp(1 - dt / 4.5);
    const cx = 3660;
    const cy = 740;

    // Glowing fracture lines in roof concrete
    c.save();
    c.strokeStyle = `rgba(56, 189, 248, ${(0.85 * fade).toFixed(3)})`;
    c.lineWidth = 5;
    const cracks = [-150, -95, -45, 35, 90, 145];
    for (const dx of cracks) {
      c.beginPath();
      c.moveTo(cx, cy + 4);
      c.lineTo(cx + dx * 0.5, cy + 18);
      c.lineTo(cx + dx, cy + 8);
      c.stroke();
    }

    // Ballistic rock chunks flying up and settling under gravity
    if (dt < 2.2) {
      const r = rng(9001);
      c.fillStyle = '#334155';
      c.strokeStyle = '#050811';
      c.lineWidth = 3;
      for (let i = 0; i < 14; i++) {
        const vx = (r() - 0.5) * 680;
        const vy = -260 - r() * 420;
        const px = cx + vx * dt;
        const py = Math.min(736, cy + vy * dt + 0.5 * 980 * dt * dt);
        const sz = 8 + r() * 14;
        c.save();
        c.translate(px, py);
        c.rotate(dt * (r() - 0.5) * 12);
        c.fillRect(-sz / 2, -sz / 2, sz, sz * 0.7);
        c.strokeRect(-sz / 2, -sz / 2, sz, sz * 0.7);
        c.restore();
      }
    }
    c.restore();
  }
}

// Draw Impact Sparks, Shockwave Rings & Radial Action Lines (huashu 8fps / anime impact bursts)
function drawImpactEffects(c, t) {
  for (const ev of IMPACT_EVENTS) {
    const dt = t - ev.at;
    if (dt < 0 || dt > 0.65) continue;

    if (ev.type === 'clash' || ev.type === 'heavyHit' || ev.type === 'counterKick' || ev.type === 'megaSlam') {
      const dur = ev.type === 'megaSlam' ? 0.65 : 0.34;
      if (dt > dur) continue;
      const p = dt / dur;
      const e = MO.expoOut(p);
      const col = ev.color || '#38BDF8';
      const maxR = ev.type === 'megaSlam' ? 420 : 145 * ev.power;

      c.save();
      // Expanding shockwave ring
      c.strokeStyle = col;
      c.globalAlpha = (1 - p) * 0.9;
      c.lineWidth = (ev.type === 'megaSlam' ? 16 : 9) * (1 - p * 0.7);
      c.beginPath();
      c.arc(ev.x, ev.y, maxR * e, 0, TAU);
      c.stroke();

      // Radial anime action spikes
      const spikes = ev.type === 'megaSlam' ? 20 : 12;
      const rGen = rng(Math.round(ev.at * 1000));
      c.strokeStyle = '#FFFFFF';
      c.lineWidth = (ev.type === 'megaSlam' ? 7 : 4.5) * (1 - p);
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * TAU + rGen() * 0.35;
        const r0 = maxR * 0.22 * e;
        const r1 = maxR * (0.75 + rGen() * 0.55) * e;
        c.beginPath();
        c.moveTo(ev.x + Math.cos(a) * r0, ev.y + Math.sin(a) * r0);
        c.lineTo(ev.x + Math.cos(a) * r1, ev.y + Math.sin(a) * r1);
        c.stroke();
      }

      // Vertical Light Pillar on Mega-Slam!
      if (ev.type === 'megaSlam' && dt < 0.42) {
        const lp = dt / 0.42;
        const w = 130 * (1 - lp);
        const pillar = c.createLinearGradient(ev.x - w, 0, ev.x + w, 0);
        pillar.addColorStop(0, 'rgba(56,189,248,0)');
        pillar.addColorStop(0.5, `rgba(224,242,254,${(0.85 * (1 - lp)).toFixed(3)})`);
        pillar.addColorStop(1, 'rgba(56,189,248,0)');
        c.globalAlpha = 1;
        c.fillStyle = pillar;
        c.fillRect(ev.x - w, ev.y - 900, w * 2, 900);
      }
      c.restore();
    } else if (ev.type === 'jump' || ev.type === 'land' || ev.type === 'superJump') {
      if (dt > 0.28) continue;
      const p = dt / 0.28;
      c.save();
      c.strokeStyle = ev.type === 'superJump' ? '#38BDF8' : 'rgba(226,232,240,0.75)';
      c.lineWidth = 4 * (1 - p);
      c.beginPath();
      c.ellipse(ev.x, ev.y, 65 * MO.expoOut(p) * ev.power, 14 * MO.expoOut(p), 0, 0, TAU);
      c.stroke();
      c.restore();
    }
  }
}

// Screen-space anime speedlines & cinematic letterbox + impact flash
function drawScreenPostFX(c, t, bulletTime) {
  // Impact frame flash (1-frame stark contrast flash on Mega-Slam & Counter-Kick)
  const slamDt = t - 14.60;
  if (slamDt >= 0 && slamDt < 0.07) {
    c.save();
    c.fillStyle = `rgba(224, 242, 254, ${(0.72 * (1 - slamDt / 0.07)).toFixed(3)})`;
    c.fillRect(0, 0, STAGE_W, STAGE_H);
    c.restore();
  }

  // Speedlines around frame edges during high-velocity segments (vault, clash, sky-drop)
  const highSpeed = (t > 1.95 && t < 3.15) || (t > 6.7 && t < 9.0) || (t > 13.35 && t < 14.8);
  if (highSpeed || bulletTime > 0.2) {
    const step8 = Math.floor(t * (bulletTime > 0.2 ? 6 : 12));
    const r = rng(step8 * 71 + 17);
    c.save();
    c.strokeStyle = bulletTime > 0.2 ? 'rgba(251,113,133,0.22)' : 'rgba(186,230,253,0.18)';
    c.lineWidth = 3;
    const cx = STAGE_W / 2;
    const cy = STAGE_H / 2;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + r() * 0.2;
      const rIn = 640 + r() * 190;
      const rOut = 1150;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn * 0.62);
      c.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut * 0.62);
      c.stroke();
    }
    c.restore();
  }

  // Subtle widescreen anamorphic bars (72px top & bottom for 2.1:1 cinema feel inside 16:9)
  c.fillStyle = '#03050B';
  c.fillRect(0, 0, STAGE_W, 64);
  c.fillRect(0, STAGE_H - 64, STAGE_W, 64);

  // Minimalist kinetic HUD tag during Bullet-Time or Finale
  if (bulletTime > 0.15) {
    c.save();
    c.globalAlpha = bulletTime * 0.9;
    c.fillStyle = '#FB7185';
    c.font = '700 22px sans-serif';
    c.letterSpacing = '4px';
    c.fillText('● BULLET-TIME // 0.15x', 84, 108);
    c.restore();
  } else if (t > 16.0) {
    const a = MO.smooth(seg(t, 16.0, 16.8));
    c.save();
    c.globalAlpha = a;
    c.fillStyle = '#F8FAFC';
    c.font = '800 38px sans-serif';
    c.fillText('ROOFTOP DUEL // CLEAR', 84, STAGE_H - 96);
    c.fillStyle = '#38BDF8';
    c.fillRect(84, STAGE_H - 82, 240 * a, 4);
    c.restore();
  }
}

const HERO_PALETTE = {
  body: '#F8FAFC',
  backLimb: '#94A3B8',
  visor: '#38BDF8',
  glowStrong: 'rgba(56, 189, 248, 0.45)',
  glowSoft: 'rgba(14, 165, 233, 0.15)',
};

const RIVAL_PALETTE = {
  body: '#FFE4E6',
  backLimb: '#FDA4AF',
  visor: '#F43F5E',
  glowStrong: 'rgba(244, 63, 94, 0.45)',
  glowSoft: 'rgba(225, 29, 72, 0.15)',
};

// Master deterministic frame renderer: renderStickmanFrame(ctx, t)
export function renderStickmanFrame(c, tRaw) {
  const t = clamp(tRaw, 0, DURATION);
  const bulletTime = t >= 10.15 && t <= 12.15
    ? Math.sin(clamp((t - 10.15) / 2.0) * Math.PI)
    : 0;

  const hero = heroState(t);
  const rival = rivalState(t);
  const cam = cameraAt(t, hero);

  c.save();
  drawSkyAndParallax(c, cam, t, bulletTime);

  // Apply World Camera (huashu CAM.apply)
  c.save();
  c.translate(STAGE_W / 2, STAGE_H / 2);
  if (cam.r) c.rotate(cam.r);
  c.scale(cam.z, cam.z);
  c.translate(-cam.x, -cam.y);

  drawWorldStage(c, t);

  // Motion after-images (onion-skin ghost trails) during Bullet-Time & Sky-Drop!
  if (bulletTime > 0.25 || (t > 13.35 && t < 14.60) || (t > 1.95 && t < 3.15)) {
    for (const dt of [0.12, 0.06]) {
      if (t - dt < 0) continue;
      const ghost = heroState(t - dt);
      c.save();
      c.globalAlpha = 0.22;
      drawFighter(c, { ...ghost, aura: 0 }, {
        body: '#38BDF8',
        backLimb: '#0284C7',
        visor: '#FFFFFF',
        glowStrong: 'rgba(0,0,0,0)',
        glowSoft: 'rgba(0,0,0,0)',
      }, t - dt, false);
      c.restore();
    }
  }

  // Draw Rival & Hero
  drawFighter(c, rival, RIVAL_PALETTE, t, false);
  drawFighter(c, hero, HERO_PALETTE, t, true);
  if (rival.beam) drawEnergyBeam(c, rival.beam, t);

  drawImpactEffects(c, t);
  c.restore();

  drawScreenPostFX(c, t, bulletTime);
  c.restore();

  return { hero, rival, cam, bulletTime };
}
