// film_planthopper.js — Monarch Cam director: 8 beats, 86.0 s, 30 fps
// "Keede Ki Taangon Mein ASLI GEARS" · Issus coleoptratus
//
// Every number on screen is traceable to the handoff claim map (C1-C8).
// Honesty rules enforced in code: "3D ILLUSTRATION" is always on screen,
// beat 4 is labelled as a re-enactment, beat 6 labels the gear-loss reason as hypothesis.

import * as THREE from 'three';
import { FPS, TOTAL_FRAMES, PALETTE } from './film_planthopper_world.js';

export { FPS, TOTAL_FRAMES };

const W = 1080;
const H = 1920;

// ---------------------------------------------------------------- timing
export const BEATS = [
  { id: 1, key: 'HOOK', start: 0, end: 90, dur: 90 },      // 0.0 - 3.0
  { id: 2, key: 'GUESS', start: 90, end: 330, dur: 240 },  // 3.0 - 11.0
  { id: 3, key: 'MECHANISM', start: 330, end: 780, dur: 450 }, // 11.0 - 26.0
  { id: 4, key: 'PROOF', start: 780, end: 1140, dur: 360 }, // 26.0 - 38.0
  { id: 5, key: 'TWIST', start: 1140, end: 1470, dur: 330 }, // 38.0 - 49.0
  { id: 6, key: 'INSIGHT', start: 1470, end: 1890, dur: 420 }, // 49.0 - 63.0
  { id: 7, key: 'PAYOFF', start: 1890, end: 2250, dur: 360 }, // 63.0 - 75.0
  { id: 8, key: 'LOOP', start: 2250, end: 2580, dur: 330 }, // 75.0 - 86.0
];

// ---------------------------------------------------------------- math
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const expoOut = (x) => 1 - Math.pow(2, -10 * clamp01(x));
const expoIn = (x) => Math.pow(2, 10 * (clamp01(x) - 1));
const easeInOut = (x) => { const t = clamp01(x); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- camera keys
// Each key: { f, pos:[x,y,z], tgt:[x,y,z], fov }
const CAM_KEYS = [
  // B1 HOOK — extreme macro, slow push-in on the gear crown
  { f: 0, pos: [4.05, 1.55, 3.55], tgt: [0.92, 0.02, 0.00], fov: 33 },
  { f: 60, pos: [3.30, 1.05, 2.75], tgt: [0.93, 0.00, 0.00], fov: 31 },
  { f: 90, pos: [2.95, 0.82, 2.35], tgt: [0.94, -0.02, 0.00], fov: 30 },

  // B2 GUESS — reveal the animal, then the arc
  { f: 91, pos: [0.20, -1.60, 13.5], tgt: [0.10, -3.55, 0.00], fov: 36 },
  { f: 200, pos: [0.55, -1.95, 11.6], tgt: [0.20, -3.50, 0.00], fov: 34 },
  { f: 330, pos: [1.10, -1.55, 12.2], tgt: [0.40, -3.30, 0.00], fov: 34 },

  // B3 MECHANISM — raking macro on the meshing pair
  { f: 331, pos: [-2.60, 2.35, 5.30], tgt: [0.92, 0.00, 0.00], fov: 32 },
  { f: 520, pos: [-1.30, 1.55, 4.05], tgt: [0.93, 0.00, 0.00], fov: 29 },
  { f: 640, pos: [0.35, 2.55, 3.75], tgt: [0.93, 0.02, 0.00], fov: 31 },
  { f: 780, pos: [0.85, 2.05, 3.30], tgt: [0.93, 0.00, 0.00], fov: 32 },

  // B4 PROOF — re-enactment, specimen plate
  { f: 781, pos: [0.60, -1.90, 11.00], tgt: [0.20, -3.50, 0.00], fov: 33 },
  { f: 940, pos: [1.20, -2.10, 10.20], tgt: [0.60, -3.30, 0.00], fov: 32 },
  { f: 1140, pos: [1.60, -2.20, 9.60], tgt: [1.20, -3.20, 0.10], fov: 31 },

  // B5 TWIST — the moult, gears let go
  { f: 1141, pos: [0.55, 1.45, 6.20], tgt: [0.55, -0.10, 0.00], fov: 35 },
  { f: 1300, pos: [0.35, 1.05, 5.30], tgt: [0.60, -0.45, 0.00], fov: 34 },
  { f: 1470, pos: [-0.10, 0.60, 4.85], tgt: [0.65, -0.90, 0.00], fov: 33 },

  // B6 INSIGHT — side-on compare
  { f: 1471, pos: [0.10, -2.30, 15.6], tgt: [0.48, -3.60, 0.00], fov: 36 },
  { f: 1650, pos: [1.05, -2.45, 14.8], tgt: [0.55, -3.55, 0.00], fov: 36 },
  { f: 1890, pos: [1.45, -2.55, 14.2], tgt: [0.58, -3.50, 0.00], fov: 36 },

  // B7 PAYOFF — human gear into Issus gear, fillet highlight
  { f: 1891, pos: [-2.40, 2.55, 6.60], tgt: [0.00, 0.00, 0.00], fov: 33 },
  { f: 2050, pos: [0.90, 3.05, 5.60], tgt: [0.00, 0.00, 0.00], fov: 30 },
  { f: 2250, pos: [2.10, 1.95, 4.35], tgt: [0.25, 0.00, 0.00], fov: 29 },

  // B8 LOOP — walk back to the exact B1 opening frame
  { f: 2251, pos: [2.55, 1.15, 3.15], tgt: [0.90, 0.00, 0.00], fov: 29 },
  { f: 2450, pos: [3.45, 1.40, 3.35], tgt: [0.92, 0.00, 0.00], fov: 31 },
  { f: 2579, pos: [4.05, 1.55, 3.55], tgt: [0.92, 0.02, 0.00], fov: 33 },
];

function camAt(frame) {
  let i = 0;
  while (i < CAM_KEYS.length - 1 && CAM_KEYS[i + 1].f <= frame) i++;
  const a = CAM_KEYS[i];
  const b = CAM_KEYS[Math.min(i + 1, CAM_KEYS.length - 1)];
  const span = Math.max(1, b.f - a.f);
  const u = easeInOut(clamp01((frame - a.f) / span));
  return {
    pos: [lerp(a.pos[0], b.pos[0], u), lerp(a.pos[1], b.pos[1], u), lerp(a.pos[2], b.pos[2], u)],
    tgt: [lerp(a.tgt[0], b.tgt[0], u), lerp(a.tgt[1], b.tgt[1], u), lerp(a.tgt[2], b.tgt[2], u)],
    fov: lerp(a.fov, b.fov, u),
  };
}

// ---------------------------------------------------------------- HUD copy
// Roman Urdu on screen, Latin-1 only (TofuGuard in the SDK rejects anything above U+00FF).
export const CAPTIONS = [
  'GEARS?!',
  'REAL GEARS.',
  'not a watch - actual gears',
  '5 mm',
  '1 METRE',
  '200x body',
  'WITHOUT SYNC',
  'A CROOKED JUMP',
  '11 TEETH',
  '30 µs',
  '0.000030 s',
  'locked into each other',
  '2 ms',
  '3.9 m/s',
  '3D RE-ENACTMENT - Burrows & Sutton 2013',
  'GEARS: OFF',
  'FINAL MOULT',
  'a new gear = next moult',
  'a broken tooth = for life',
  'THROWN AWAY',
  '3.9 vs 5.5',
  'friction is better',
  'reason = HYPOTHESIS',
  'SEEN 1957',
  'UNDERSTOOD 2013',
  'FILLET BASE',
  'a human gear',
  'which animal next?',
  'tell me in the comments',
  '3D ILLUSTRATION',
  'loop',
];

// ---------------------------------------------------------------- textures
function makePadTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(200,255,248,1)');
  grad.addColorStop(0.3, 'rgba(58,212,190,0.75)');
  grad.addColorStop(1, 'rgba(58,212,190,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createPlanthopperDirector(world, camera) {
  // ---- director-owned props (beat 6 friction pads, beat 7 source plate) ----
  const padTex = makePadTexture();
  const padMat = new THREE.SpriteMaterial({
    map: padTex, color: 0xffffff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const padL = new THREE.Sprite(padMat.clone());
  const padR = new THREE.Sprite(padMat.clone());
  padL.scale.setScalar(0.9);
  padR.scale.setScalar(0.9);
  world.parts.creature.add(padL, padR);
  padL.position.set(0.16, -0.72, 0.60);
  padR.position.set(0.16, -0.72, -0.60);

  // human gear needs to live in the scene for beat 7
  world.scene.add(world.parts.humanGear);

  const rnd = mulberry32(70113);
  const toothSeeds = Array.from({ length: 11 }, () => ({
    x: (rnd() - 0.5) * 2.4,
    y0: rnd() * 0.6,
    vx: (rnd() - 0.5) * 0.9,
    vz: (rnd() - 0.5) * 0.9,
    spin: 0.6 + rnd() * 1.9,
    ph: rnd() * 6.28,
    s: 0.09 + rnd() * 0.06,
  }));

  const prev = { pos: [2.3, 0.72, 2.55], tgt: [0.55, 0.02, 0.1] };
  let lastFrame = -1;

  function beatOf(frame) {
    for (const b of BEATS) if (frame >= b.start && frame < b.end) return b;
    return BEATS[BEATS.length - 1];
  }

  function evaluateFrame(frame, hudOpts = {}) {
    const b = beatOf(frame);
    const u = clamp01((frame - b.start) / Math.max(1, b.dur));
    const tSec = frame / FPS;
    const cam = camAt(frame);

    if (lastFrame !== frame) {
      prev.pos = cam.pos;
      prev.tgt = cam.tgt;
      lastFrame = frame;
    }
    camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    camera.lookAt(cam.tgt[0], cam.tgt[1], cam.tgt[2]);
    if (Math.abs(camera.fov - cam.fov) > 0.01) {
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
    }

    // -------------------------------------------------- shared physics
    // Gear angular speed: slow study -> spin-up -> free run.
    const baseW = 0.55;
    let spin = tSec * baseW;

    const st = {
      beat: b.id, local: u, frame, tSec,
      gearSpin: 0, gearScale: 1, rigX: 0, rigY: 0, rigZ: 0,
      rigPitch: 0, rigYaw: 0, rigRoll: 0,
      gearHeat: 0, fillet: 0, glow: 0, glowScale: 6,
      humanMorph: 0, toothFall: null,
      bodyX: 0, bodyY: -3.4, bodyZ: 0, bodyYaw: 0, bodyRoll: 0,
      crouch: 0, kick: 0, legSpread: 0,
      arcOpacity: 0, arcScale: 1,
      dustOpacity: 0.5, keyIntensity: 46, rimIntensity: 34,
      fogNear: 16, fogFar: 42,
      chromeAlpha: 1,
      hud: { beat: b, u, alpha: 1, type: 'none' },
    };

    // ============================================================
    // BEAT 1 — HOOK: macro crown, slow rotation, one glint
    // ============================================================
    if (b.id === 1) {
      spin = 0.22 * tSec + 0.30 * smooth(u);
      st.gearSpin = spin;
      st.gearScale = 1.0;
      st.gearHeat = 0.06 + 0.20 * smooth((u - 0.35) / 0.4);
      st.lightTarget = [0.92, 0, 0];
      st.glow = 0.34 * smooth((u - 0.5) / 0.35);
      st.glowScale = 2.4;
      st.glowX = 0.55; st.glowY = 0.1;
      st.dustOpacity = 0.62;
      st.keyIntensity = 52;
      st.chromeAlpha = smooth(u / 0.07);
      st.hud = { beat: b, u, alpha: 1, type: 'hook' };
    }

    // ============================================================
    // BEAT 2 — GUESS: the animal, the scale, the failed jump
    // ============================================================
    if (b.id === 2) {
      st.creaturePose = 'idle';
      spin = 0.55 * tSec;
      st.gearSpin = spin;
      st.gearScale = 0.30;
      st.dustOpacity = 0.34;
      st.keyIntensity = 40;
      st.rimIntensity = 30;
      st.lightTarget = [0.0, -3.2, 0];
      st.specIntensity = 120;
      st.camFollow = 0.55;
      st.keyIntensity = 22;
      st.rimIntensity = 16;
      st.sepOpacity = 0.30;
      st.bodyY = -3.4 + Math.sin(tSec * 1.3) * 0.05;
      st.bodyYaw = 0.25 - u * 0.5;

      // arc appears after the scale beat
      st.arcOpacity = 0.55 * smooth((u - 0.35) / 0.15) * (1 - smooth((u - 0.82) / 0.18));
      st.arcScale = lerp(0.35, 1.0, easeInOut(clamp01((u - 0.35) / 0.3)));

      // failed jump: yaw spin between u 0.55 and 0.80
      const fail = smooth((u - 0.52) / 0.10) * (1 - smooth((u - 0.74) / 0.12));
      st.bodyYaw = 0.25 - u * 0.35 + fail * 2.6;
      st.bodyRoll = fail * 0.55;
      st.bodyY = -3.4 + Math.sin(clamp01((u - 0.5) / 0.3) * Math.PI) * 1.1 * (1 - fail);

      st.hud = { beat: b, u, alpha: 1, type: 'guess' };
    }

    // ============================================================
    // BEAT 3 — MECHANISM: the meshing pair, the 30 microsecond sync
    // ============================================================
    if (b.id === 3) {
      // three sub-moments inside one 15 s beat:
      //  0.00-0.42 study + spin up   0.42-0.62 SYNC (perfect mesh)
      //  0.62-1.00 desync counter-demo
      const spinUp = easeInOut(clamp01(u / 0.42));
      const w = lerp(0.9, 7.4, spinUp);
      spin = tSec * w - 0.42 * 15 * 0.9;
      st.gearSpin = spin;

      const syncZone = smooth((u - 0.40) / 0.06) * (1 - smooth((u - 0.62) / 0.06));
      const desync = smooth((u - 0.64) / 0.06);

      st.gearHeat = 0.10 + syncZone * 0.42;
      st.lightTarget = [0.92, 0, 0];
      st.glow = 0.18 + syncZone * 0.30;
      st.glowScale = 2.0 + syncZone * 1.1;
      st.glowX = 0.95;
      st.gearJitter = desync * 0.55 * (1 - smooth((u - 0.92) / 0.08));
      st.rigRoll = desync * 0.04 * Math.sin(tSec * 9.0);
      st.dustOpacity = 0.42;

      // the counter-demo body appears at the right of frame, yawing out of control
      st.showBodyGhost = desync;
      st.hud = { beat: b, u, alpha: 1, type: 'mechanism', sync: syncZone, desync };
    }

    // ============================================================
    // BEAT 4 — PROOF: dead-specimen re-enactment
    // ============================================================
    if (b.id === 4) {
      // 0.00-0.30 the pin pulls one tendon
      // 0.30-0.42 both legs fire (mechanical coupling)
      // 0.42-0.72 the jump
      // 0.72-1.00 slow-mo hang + numbers
      const pull = smooth((u - 0.06) / 0.22);
      const fire = smooth((u - 0.30) / 0.06);
      const airborne = smooth((u - 0.36) / 0.10);

      st.bodyX = lerp(0, 2.05, easeOut(clamp01((u - 0.36) / 0.34)));
      st.bodyY = -3.4 + Math.sin(clamp01((u - 0.34) / 0.40) * Math.PI) * 1.55;
      st.bodyYaw = 0.1 + Math.sin(u * 3.0) * 0.05;
      st.bodyRoll = -0.18 * airborne;
      st.crouch = pull * 0.8;
      st.kick = fire;
      st.legSpread = fire * 0.6;
      st.arcOpacity = 0.0;
      st.gearScale = 0.34;
      st.gearSpin = 2.4 * tSec;
      st.gearHeat = 0.12 + fire * 0.30;
      st.lightTarget = [0.0, -3.2, 0];
      st.dustOpacity = 0.30;
      st.keyIntensity = 38;
      st.specIntensity = 150;
      st.keyIntensity = 20;
      st.rimIntensity = 15;
      st.camFollow = 0.92;
      st.sepOpacity = 0.26;
      st.hud = { beat: b, u, alpha: 1, type: 'proof', pull, fire, airborne };
    }

    // ============================================================
    // BEAT 5 — TWIST: final moult, the gears are let go
    // ============================================================
    if (b.id === 5) {
      // 0.00-0.22 the shell opens, gears still locked
      // 0.22-0.55 teeth detach one by one and tumble
      // 0.55-1.00 they land, colour drains, GEARS: OFF stamp
      const open = smooth(u / 0.22);
      const detach = clamp01((u - 0.20) / 0.42);
      const greyT = smooth((u - 0.58) / 0.30);

      st.gearScale = lerp(1.0, 0.84, open);
      st.gearSpin = 0.9 * tSec * (1 - clamp01((u - 0.2) / 0.3));
      st.gearHeat = 0.35 * (1 - greyT);
      st.lightTarget = [0.5, -0.6, 0];
      st.glow = 0.35 * (1 - greyT);
      st.glowScale = 4.0;
      st.glowX = 0.2; st.glowY = -0.4;

      // teeth fall under gravity (analytic, deterministic)
      const fall = [];
      for (let i = 0; i < 11; i++) {
        const s = toothSeeds[i];
        const t0 = i / 11 * 0.34;                // stagger release
        const tau = clamp01((detach - t0) / Math.max(0.001, 1 - t0));
        if (tau <= 0) { fall.push(null); continue; }
        const tt = tau * 3.2;                     // seconds of fall in this window
        fall.push({
          x: s.x * 0.55 + s.vx * tt * 0.55,
          y: -0.35 - 0.5 * 6.2 * tt * tt * 0.55,
          z: s.vz * tt * 0.5,
          rx: s.spin * tt * 1.7 + s.ph,
          ry: s.spin * tt * 1.1,
          rz: s.spin * tt * 0.8,
          s: s.s * lerp(1, 0.72, greyT),
          o: (1 - smooth((tau - 0.72) / 0.28)) * lerp(1, 0.86, greyT),
          grey: greyT,
        });
      }
      st.toothFall = fall;

      st.bodyY = -3.4;
      st.bodyX = -0.1;
      st.bodyYaw = 0.35;
      st.dustOpacity = 0.55;
      st.hud = { beat: b, u, alpha: 1, type: 'twist', greyT, detach };
    }

    // ============================================================
    // BEAT 6 — INSIGHT: gears OFF, friction ON, and the numbers
    // ============================================================
    if (b.id === 6) {
      // 0.00-0.30 nymph state (amber gears, repair loop)
      // 0.30-0.50 cross to adult state (gears gone, cyan pads)
      // 0.50-1.00 the 3.9 vs 5.5 comparison
      const toAdult = smooth((u - 0.28) / 0.20);
      st.gearScale = 0.34;
      st.gearSpin = 1.6 * tSec;
      st.gearHeat = 0.30 * (1 - toAdult);
      st.lightTarget = [0.0, -3.2, 0];
      st.glow = 0.4 * (1 - toAdult);
      st.glowScale = 3.2;
      st.rigX = 1.55; st.rigY = -0.20;
      st.bodyYaw = 0.42 * Math.sin(u * 2.2) * 0.6 + 0.2;
      st.bodyY = -3.35;
      st.dustOpacity = 0.38;
      st.keyIntensity = 42;
      st.rimIntensity = 40;
      st.specIntensity = 130;
      st.keyIntensity = 24;
      st.rimIntensity = 20;
      st.camFollow = 0.0;
      st.sepOpacity = 0.30;
      st.padOpacity = toAdult;
      st.showLegGears = toAdult < 0.45;
      st.hud = { beat: b, u, alpha: 1, type: 'insight', toAdult };
    }

    // ============================================================
    // BEAT 7 — PAYOFF: the human gear and the insect gear are the same idea
    // ============================================================
    if (b.id === 7) {
      // 0.00-0.35 machine gear turning
      // 0.35-0.62 morph into the Issus gear
      // 0.62-1.00 fillet base highlight + 1957 -> 2013
      const morph = easeInOut(clamp01((u - 0.32) / 0.30));
      st.humanMorph = 1 - morph;
      st.gearSpin = 1.2 * tSec;
      st.gearHeat = 0.08 + 0.22 * smooth((u - 0.6) / 0.2);
      st.lightTarget = [0.0, 0.0, 0];
      st.keyIntensity = 70;
      st.kickIntensity = 44;
      st.rimIntensity = 26;
      st.fillet = 0.9 * smooth((u - 0.62) / 0.14) * (1 - smooth((u - 0.95) / 0.05));
      st.glow = 0.3 * smooth((u - 0.6) / 0.2);
      st.glowScale = 3.6;
      st.dustOpacity = 0.36;
      st.hud = { beat: b, u, alpha: 1, type: 'payoff', morph };
    }

    // ============================================================
    // BEAT 8 — LOOP: back to frame 0, exactly
    // ============================================================
    if (b.id === 8) {
      const back = easeInOut(clamp01((u - 0.30) / 0.62));
      // B1 frame-0 pose, to the last decimal: spin on an exact 2*pi multiple,
      // heat 0.10, glow 0.0, key 52, dust 0.62. Anything less shows as a seam.
      const spinNow = tSec * 1.4;
      const spinLoop = Math.round(spinNow / (Math.PI * 2)) * Math.PI * 2;
      st.gearSpin = u > 0.999 ? 0 : lerp(spinNow, spinLoop, back);
      st.gearHeat = lerp(0.10 + 0.16 * Math.sin(clamp01(u / 0.9) * Math.PI), 0.06, back);
      st.lightTarget = [0.92, 0, 0];
      st.glow = lerp(0.30, 0.0, back);
      st.glowScale = lerp(3.4, 3.4, back);
      st.glowX = 0.55 * (1 - back); st.glowY = 0.1 * (1 - back);
      st.dustOpacity = lerp(0.42, 0.62, back);
      st.keyIntensity = lerp(46, 52, back);
      st.chromeAlpha = 1 - smooth((u - 0.62) / 0.28);
      st.hud = { beat: b, u, alpha: 1 - smooth((u - 0.62) / 0.30), type: 'loop', back };
    }

    // camera follow: on creature beats the animal moves, so the aim point moves with it
    if (st.camFollow) {
      const fx = lerp(cam.tgt[0], st.bodyX ?? 0, st.camFollow);
      const fy = lerp(cam.tgt[1], (st.bodyY ?? -3.4) - 0.35, st.camFollow);
      const fz = lerp(cam.tgt[2], st.bodyZ ?? 0, st.camFollow);
      camera.lookAt(fx, fy, fz);
    }

    // -------------------------------------------------- pad opacity (beat 6)
    if (st.padOpacity !== undefined) {
      padL.material.opacity = st.padOpacity * 0.9;
      padR.material.opacity = st.padOpacity * 0.9;
      padL.visible = padR.visible = st.padOpacity > 0.01;
    } else {
      padL.visible = padR.visible = false;
    }

    world.evaluate(st);

    // -------------------------------------------------- post
    const macroish = b.id === 1 || b.id === 3 || b.id === 7 || b.id === 8;
    const focus = macroish ? 2.2 : b.id === 5 ? 5.0 : 8.4;
    const postParams = {
      focusDist: focus,
      dofRange: macroish ? 1.1 : 3.2,
      maxBlur: macroish ? 5.4 : 2.6,
      bloomAmt: macroish ? 0.62 : 0.44,
      exposure: b.id === 5 ? 1.08 : (b.id === 2 || b.id === 4 || b.id === 6) ? 1.12 : 1.16,
      time: tSec,
      motionVec: new THREE.Vector2(
        clamp((prev.pos[0] - cam.pos[0]) * 26, -14, 14),
        clamp((prev.pos[1] - cam.pos[1]) * 26, -14, 14)
      ),
    };
    prev.pos = cam.pos;
    prev.tgt = cam.tgt;

    return {
      ...st,
      beat: b,
      beatIndex: b.id,
      beatKey: b.key,
      camera: { pos: cam.pos, tgt: cam.tgt, fov: cam.fov },
      hud: { ...st.hud, alpha: hudOpts.showCaptions === false ? 0 : st.hud.alpha },
      postParams,
      inProtectedClimax: false,
    };
  }

  return { evaluateFrame, BEATS };
}

// =====================================================================
//  HUD — 1080x1920 safe-zone typography
// =====================================================================
const F_DISPLAY = '700 {}px "Space Grotesk"';
const F_MONO = '500 {}px "IBM Plex Mono"';

function font(weightTemplate, size) {
  return weightTemplate.replace('{}', String(size));
}

function tag(ctx, text, x, y, opts = {}) {
  const { size = 20, pad = 12, color = PALETTE.cyan, align = 'left', bg = 'rgba(13,18,26,0.72)', border = 'rgba(58,212,190,0.35)' } = opts;
  ctx.font = font(F_MONO, size);
  const w = ctx.measureText(text).width;
  const bw = w + pad * 2;
  const bh = size + pad * 1.35;
  const bx = align === 'right' ? x - bw : x;
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(bx, y, bw, bh, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + pad, y + bh / 2 + 1);
  return bw;
}

/** Big headline with per-letter expo-out reveal, tracking in em (craft rule: caps 0.05-0.12em). */
function headline(ctx, text, x, y, size, reveal, opts = {}) {
  const { color = PALETTE.ink, track = 0.08, weight = 700, align = 'left', shadow = true } = opts;
  ctx.font = `700 ${size}px "Space Grotesk"`;
  const trackPx = size * track;
  const chars = [...text];
  let total = 0;
  for (const ch of chars) total += ctx.measureText(ch).width + trackPx;
  total -= trackPx;
  let cx = align === 'right' ? x - total : align === 'center' ? x - total / 2 : x;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = ctx.measureText(ch).width;
    const t0 = i / Math.max(1, chars.length) * 0.45;
    const a = clamp01((reveal - t0) / 0.4);
    const dy = (1 - expoOut(a)) * size * 0.55;
    if (a > 0.001) {
      if (shadow) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur = size * 0.35;
        ctx.fillStyle = color;
        ctx.globalAlpha = a;
        ctx.fillText(ch, cx, y + dy);
        ctx.restore();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = color;
        ctx.fillText(ch, cx, y + dy);
        ctx.globalAlpha = 1;
      }
    }
    cx += cw + trackPx;
  }
  ctx.globalAlpha = 1;
  return total;
}

function mono(ctx, text, x, y, size = 24, color = PALETTE.ink, align = 'left', alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = font(F_MONO, size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function scanline(ctx, y, w = 972, x = 54, color = 'rgba(58,212,190,0.22)') {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, 1);
}

export function drawPlanthopperHud(ctx, state, hudOpts = {}) {
  // The HUD is authored at 1080x1920 and scaled to whatever the render canvas is,
  // so a 540x960 preview and a 1080x1920 master frame the type identically.
  const cw = ctx.canvas.width || W;
  const ch = ctx.canvas.height || H;
  const k = Math.min(cw / W, ch / H);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const a = state.hud.alpha ?? 0;
  if (a <= 0.002) { ctx.clearRect(0, 0, W, H); return; }
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = a;

  const b = state.hud.beat;
  const u = state.hud.u;

  // persistent chrome (fades with the loop seam so frame 0 and the last frame match)
  const ca = state.chromeAlpha ?? 1;
  if (ca > 0.002) {
    ctx.save();
    ctx.globalAlpha = a * ca;
    tag(ctx, '3D ILLUSTRATION', 54, 138, { size: 19, color: PALETTE.ink, border: 'rgba(238,243,250,0.28)' });
    mono(ctx, `0${b.id} / 08  ${b.key}`, 1026, 168, 22, PALETTE.cyan, 'right');
    const prog = state.frame / 2580;
    ctx.fillStyle = 'rgba(238,243,250,0.16)';
    ctx.fillRect(54, 1782, 972, 2);
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillRect(54, 1782, 972 * prog, 2);
    ctx.restore();
  }

  // ---------------------------------------------------------------- BEAT 1
  if (state.hud.type === 'hook') {
    const kick = clamp01(u / 0.22);
    const s = lerp(1.28, 1.0, expoOut(kick));
    ctx.save();
    ctx.translate(540, 1010);
    ctx.scale(s, s);
    headline(ctx, 'GEARS?!', 0, 0, 190, kick * 1.6, { align: 'center', track: 0.06, color: PALETTE.gold });
    ctx.restore();
    const sub = clamp01((u - 0.16) / 0.3);
    mono(ctx, 'not a watch. these are real.', 540, 1078, 34, PALETTE.ink, 'center', sub);
    scanline(ctx, 1112, 420, 330, 'rgba(247,195,95,0.55)');
    tag(ctx, 'ISSUS COLEOPTRATUS  ·  NYMPH', 540 - 186, 1140, { size: 18, color: PALETTE.cyan });
  }

  // ---------------------------------------------------------------- BEAT 2
  if (state.hud.type === 'guess') {
    const p1 = clamp01((u - 0.04) / 0.25);
    headline(ctx, '5 mm', 118, 640, 128, p1, { color: PALETTE.ink, track: 0.02 });
    mono(ctx, 'body length', 120, 686, 26, 'rgba(238,243,250,0.6)', 'left', p1);

    const p2 = clamp01((u - 0.16) / 0.25);
    headline(ctx, '1 METRE', 118, 840, 128, p2, { color: PALETTE.gold, track: 0.02 });
    mono(ctx, 'real jump - 200x its body', 120, 886, 26, 'rgba(238,243,250,0.6)', 'left', p2);

    // ruler
    const rr = clamp01((u - 0.22) / 0.3);
    if (rr > 0) {
      const x0 = 118, x1 = 962;
      ctx.strokeStyle = 'rgba(247,195,95,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x0, 962);
      ctx.lineTo(lerp(x0, x1, rr), 962);
      ctx.stroke();
      for (let i = 0; i <= 20; i++) {
        const x = lerp(x0, x1, i / 20);
        if (x > lerp(x0, x1, rr)) break;
        ctx.beginPath();
        ctx.moveTo(x, 962);
        ctx.lineTo(x, 962 + (i % 5 === 0 ? 16 : 8));
        ctx.stroke();
      }
    }

    const pf = clamp01((u - 0.55) / 0.12);
    if (pf > 0) {
      tag(ctx, 'WITHOUT SYNC', 118, 1024, { size: 22, color: PALETTE.coral, border: 'rgba(232,100,82,0.5)' });
      headline(ctx, 'A CROOKED JUMP', 118, 1140, 76, pf, { color: PALETTE.coral, track: 0.05 });
      mono(ctx, 'legs out of phase -> the body yaws', 120, 1186, 24, 'rgba(238,243,250,0.55)', 'left', pf);
    }
  }

  // ---------------------------------------------------------------- BEAT 3
  if (state.hud.type === 'mechanism') {
    const p1 = clamp01(u / 0.2);
    headline(ctx, '11 TEETH', 118, 560, 96, p1, { color: PALETTE.ink });
    mono(ctx, '10-12 tapered teeth on a 350-400 µm strip', 120, 606, 24, 'rgba(238,243,250,0.6)', 'left', p1);

    // the sync moment
    const sync = state.hud.sync;
    if (sync > 0.01) {
      const s = lerp(0.86, 1.0, expoOut(sync));
      ctx.save();
      ctx.translate(540, 980);
      ctx.scale(s, s);
      headline(ctx, '30 µs', 0, 0, 210, sync, { align: 'center', track: 0.02, color: PALETTE.gold });
      ctx.restore();
      mono(ctx, '0.000030 seconds', 540, 1046, 34, PALETTE.ink, 'center', sync);
      mono(ctx, 'a nerve signal would be ~300x slower', 540, 1092, 24, 'rgba(238,243,250,0.6)', 'center', sync);
      tag(ctx, 'BOTH LEGS - ONE INSTANT', 540 - 240, 1160, { size: 19, color: PALETTE.cyan });
    }

    const d = state.hud.desync;
    if (d > 0.01) {
      tag(ctx, 'DESYNC', 118, 1240, { size: 22, color: PALETTE.coral, border: 'rgba(232,100,82,0.55)' });
      headline(ctx, '=> SPIN', 118, 1352, 78, d, { color: PALETTE.coral, track: 0.04 });
      mono(ctx, 'one leg late = a yaw torque in the air', 120, 1396, 24, 'rgba(238,243,250,0.55)', 'left', d);
    }
  }

  // ---------------------------------------------------------------- BEAT 4
  if (state.hud.type === 'proof') {
    const p1 = clamp01((u - 0.02) / 0.2);
    tag(ctx, 'THE DEAD-INSECT TEST', 118, 380, { size: 21, color: PALETTE.cyan, border: 'rgba(58,212,190,0.45)' });
    headline(ctx, 'ONE LEG PULLED', 118, 500, 74, p1, { color: PALETTE.ink, track: 0.05 });
    const p2 = clamp01((u - 0.18) / 0.22);
    mono(ctx, 'both legs fired - no signal at all', 120, 550, 26, 'rgba(238,243,250,0.62)', 'left', p2);

    // number cards on the jump
    const nc = clamp01((u - 0.40) / 0.2);
    if (nc > 0.01) {
      const cards = [
        ['2 ms', 'take-off time'],
        ['3.9 m/s', 'peak speed'],
        ['200x', 'its own body length'],
      ];
      cards.forEach((c, i) => {
        const t = clamp01((nc - i * 0.12) / 0.5);
        if (t <= 0) return;
        const y = 1180 + i * 128;
        ctx.save();
        ctx.globalAlpha *= t;
        ctx.fillStyle = 'rgba(13,18,26,0.72)';
        ctx.strokeStyle = 'rgba(247,195,95,0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(118, y - 58, 430, 96, 5);
        ctx.fill();
        ctx.stroke();
        mono(ctx, c[0], 144, y + 4, 46, PALETTE.gold);
        mono(ctx, c[1], 144, y + 30, 20, 'rgba(238,243,250,0.6)');
        ctx.restore();
      });
    }
    mono(ctx, '3D RE-ENACTMENT - Burrows & Sutton, 2013', 120, 1700, 20, 'rgba(238,243,250,0.55)', 'left', 0.9);
  }

  // ---------------------------------------------------------------- BEAT 5
  if (state.hud.type === 'twist') {
    const p1 = clamp01((u - 0.02) / 0.18);
    const scrim = ctx.createLinearGradient(0, 1040, 0, 1420);
    scrim.addColorStop(0, 'rgba(8,11,16,0)');
    scrim.addColorStop(0.22, 'rgba(8,11,16,0.80)');
    scrim.addColorStop(1, 'rgba(8,11,16,0.88)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 1040, W, 440);
    mono(ctx, 'FINAL MOULT', 120, 1128, 26, PALETTE.cyan, 'left', p1);
    headline(ctx, 'THROWN AWAY', 118, 1268, 92, p1, { color: PALETTE.coral, track: 0.04 });
    const p2 = clamp01((u - 0.16) / 0.24);
    mono(ctx, 'the adult carries no gears at all', 120, 1318, 26, 'rgba(238,243,250,0.7)', 'left', p2);

    // stamp
    const sp = clamp01((u - 0.55) / 0.18);
    if (sp > 0.01) {
      const sc = lerp(1.5, 1.0, expoOut(sp));
      ctx.save();
      ctx.translate(540, 1180);
      ctx.rotate(-0.06);
      ctx.scale(sc, sc);
      ctx.globalAlpha *= sp;
      ctx.strokeStyle = PALETTE.coral;
      ctx.lineWidth = 6;
      ctx.strokeRect(-330, -86, 660, 172);
      ctx.font = '700 104px "Space Grotesk"';
      ctx.fillStyle = PALETTE.coral;
      ctx.textAlign = 'center';
      ctx.fillText('GEARS: OFF', 0, 34);
      ctx.restore();
    }
    mono(ctx, 'the amber is gone with the gears', 120, 1372, 22, 'rgba(238,243,250,0.45)', 'left', clamp01((u - 0.7) / 0.2));
  }

  // ---------------------------------------------------------------- BEAT 6
  if (state.hud.type === 'insight') {
    const toA = state.hud.toAdult;
    const p1 = clamp01((u - 0.02) / 0.2);

    mono(ctx, toA > 0.5 ? 'ADULT' : 'NYMPH', 120, 470, 26, toA > 0.5 ? PALETTE.coral : PALETTE.amber, 'left', p1);
    headline(ctx, toA > 0.5 ? 'FRICTION' : 'GEARS ON', 118, 596, 96, p1,
      { color: toA > 0.5 ? PALETTE.cyan : PALETTE.gold });

    // repair vs permanent damage rows
    ctx.globalAlpha = a * clamp01((u - 0.12) / 0.2);
    const rows = [
      ['new gear', 'every moult', PALETTE.cyan],
      ['broken tooth', 'for life', PALETTE.coral],
    ];
    rows.forEach((r, i) => {
      const y = 668 + i * 88;
      mono(ctx, r[0], 120, y, 29, r[2]);
      mono(ctx, r[1], 344, y, 23, 'rgba(238,243,250,0.62)');
      scanline(ctx, y + 20, 470, 120, 'rgba(238,243,250,0.12)');
    });
    ctx.globalAlpha = a;

    // bar chart
    const bc = clamp01((u - 0.42) / 0.26);
    if (bc > 0.01) {
      const baseY = 1568;
      const bars = [
        { label: 'NYMPH', sub: 'with gears', v: 3.9, color: PALETTE.gold },
        { label: 'ADULT', sub: 'no gears', v: 5.5, color: PALETTE.cyan },
      ];
      const maxV = 5.5;
      bars.forEach((bar, i) => {
        const t = clamp01((bc - i * 0.16) / 0.6);
        const x = 120 + i * 420;
        const w = 176;
        const h = (bar.v / maxV) * 236 * expoOut(t);
        ctx.fillStyle = 'rgba(238,243,250,0.10)';
        ctx.fillRect(x, baseY - 236, w, 236);
        ctx.fillStyle = bar.color;
        ctx.fillRect(x, baseY - h, w, h);
        mono(ctx, `${bar.v} m/s`, x, baseY + 44, 32, bar.color);
        mono(ctx, bar.label, x, baseY + 80, 21, 'rgba(238,243,250,0.85)');
        mono(ctx, bar.sub, x, baseY + 104, 18, 'rgba(238,243,250,0.45)');
      });
      mono(ctx, 'reason = HYPOTHESIS (Burrows & Sutton)', 540, 1716, 21, 'rgba(238,243,250,0.55)', 'center', clamp01((bc - 0.5) / 0.3));
    }
  }

  // ---------------------------------------------------------------- BEAT 7
  if (state.hud.type === 'payoff') {
    const p1 = clamp01(u / 0.18);
    mono(ctx, 'SEEN IN 1957', 120, 1420, 28, 'rgba(238,243,250,0.65)', 'left', p1);
    const p2b = clamp01((u - 0.3) / 0.24);
    headline(ctx, 'UNDERSTOOD 2013', 118, 1532, 70, p2b, { color: PALETTE.gold, track: 0.04 });
    const p3 = clamp01((u - 0.6) / 0.2);
    if (p3 > 0.01) {
      tag(ctx, 'FILLET BASE', 118, 1596, { size: 21, color: PALETTE.cyan, border: 'rgba(58,212,190,0.5)' });
      mono(ctx, 'the same curve engineers use against shear', 120, 1672, 23, 'rgba(238,243,250,0.6)', 'left', p3);
      mono(ctx, 'one direction only - reverse is impossible', 120, 1706, 23, 'rgba(238,243,250,0.6)', 'left', p3);
    }
    mono(ctx, 'a human gear', 120, 300, 22, 'rgba(238,243,250,0.45)', 'left', clamp01(u / 0.2) * (1 - smooth((u - 0.5) / 0.2)));
    mono(ctx, 'the Issus gear', 120, 334, 22, PALETTE.amber, 'left', clamp01((u - 0.45) / 0.2));
  }

  // ---------------------------------------------------------------- BEAT 8
  if (state.hud.type === 'loop') {
    const p1 = clamp01((u - 0.05) / 0.2);
    headline(ctx, 'EVERY INSECT', 540, 760, 62, p1, { align: 'center', color: PALETTE.ink, track: 0.1 });
    headline(ctx, 'HIDES A MACHINE', 540, 850, 76, clamp01((u - 0.12) / 0.2), { align: 'center', color: PALETTE.gold, track: 0.08 });

    const p2 = clamp01((u - 0.3) / 0.2);
    if (p2 > 0.01) {
      ctx.save();
      ctx.globalAlpha *= p2;
      ctx.fillStyle = 'rgba(13,18,26,0.80)';
      ctx.strokeStyle = 'rgba(58,212,190,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(150, 1180, 780, 210, 8);
      ctx.fill();
      ctx.stroke();
      mono(ctx, 'WHICH ANIMAL DO WE OPEN NEXT?', 540, 1250, 24, PALETTE.cyan, 'center');
      mono(ctx, 'tell me in the comments', 540, 1300, 30, PALETTE.ink, 'center');
      mono(ctx, 'and wait - it is about to jump again', 540, 1348, 22, 'rgba(238,243,250,0.6)', 'center');
      ctx.restore();
    }
    // loop hint
    mono(ctx, 'loop', 540, 1470, 20, 'rgba(238,243,250,0.35)', 'center', clamp01((u - 0.55) / 0.2) * (1 - smooth((u - 0.85) / 0.15)));
  }

  ctx.restore();
}
