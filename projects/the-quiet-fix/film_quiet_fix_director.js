/**
 * THE QUIET FIX — Original V1 Director
 * Deterministic 30fps state machine: 596 frames, 12 shots, percussion-locked hits.
 * No logos, no watermarks, no HUD — pure cinema + one "THE QUIET FIX" end card.
 * Every frame is a pure function of frame index; zero randomness at eval time.
 */
import * as THREE from 'three';
import { FPS, TOTAL_FRAMES, HIT, RUNG_Y } from './film_quiet_fix_world.js';

// ------------------------------------------------------------ easings ----
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth01 = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const outCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const outQuart = (t) => 1 - Math.pow(1 - clamp01(t), 4);
const inOutCubic = (t) => { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const inOutQuart = (t) => { t = clamp01(t); return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2; };
const gauss = (x, mu, sigma) => Math.exp(-((x - mu) * (x - mu)) / (2 * sigma * sigma));
const easeOf = (name) => (name === 'outQuart' ? outQuart : name === 'outCubic' ? outCubic : name === 'inOutQuart' ? inOutQuart : inOutCubic);

// percussion frames used for audio-reactive bloom swell
const KICKS = [31, 86, 106, 132, 152, 183, 231, 276, 391, 418];
const IMPACT_SHAKES = [
  { f: HIT.rung1Wedge, amp: 0.5 }, { f: HIT.workSlam, amp: 0.6 }, { f: HIT.learnSlam, amp: 0.6 },
  { f: HIT.buildSlam,  amp: 0.6 }, { f: HIT.growSlam, amp: 0.65 }, { f: HIT.landing,   amp: 0.35 },
  { f: HIT.beamHit,    amp: 1.15 },
];

// ------------------------------------------------------------- shots -----
// vfov in degrees (portrait-tuned); camera contract from the Gate-0.5 plan,
// compressed for the portrait canvas. look/pos in world units.
const SHOTS = [
  { id: 'S01', f0: 0,   f1: 47,  pos: [0, 3.1, 16.2],     look: [0, 3.6, 0],       fov: 56, ease: null,        move: 'static', dof: 'deep'    },
  { id: 'S02', f0: 48,  f1: 85,  pos: [-1.55, 1.45, 8.3], look: [1.5, 4.95, 0],     fov: 54, ease: 'outQuart',  move: 'pushIn', posFrom: [0.35, 2.1, 11.4], lookFrom: [0.5, 3.4, 0.3], dof: 'deep'    },
  { id: 'S03', f0: 86,  f1: 119, pos: [1.15, 2.75, 8.4],  look: [1.9, 4.4, 1.2],   fov: 46, ease: 'inOutCubic',move: 'track',  posFrom: [-1.2, 2.35, 9.1],  lookFrom: [1.1, 4.1, 0.8], dof: 'deep'    },
  { id: 'S04', f0: 120, f1: 182, pos: [1.15, 4.6, 6.9],   look: [2.15, 6.35, 1.5], fov: 36, ease: 'inOutCubic',move: 'tilt',   lookFrom: [2.15, 4.35, 1.5], dof: 'shallow' },
  { id: 'S05', f0: 183, f1: 230, pos: [1.35, 6.4, 6.6],   look: [2.15, 7.85, 1.45],fov: 35, ease: 'inOutCubic',move: 'tilt',   lookFrom: [2.15, 6.95, 1.45], dof: 'shallow' },
  { id: 'S06', f0: 231, f1: 284, pos: [0.2, 8.0, 8.9],    look: [2.15, 8.75, 1.3], fov: 47, ease: null,        move: 'static', dof: 'deep'    },
  { id: 'S07', f0: 285, f1: 314, pos: [1.4, 9.9, 7.1],    look: [2.6, 12.3, 0.6],  fov: 42, ease: 'outQuart',  move: 'tilt',   posFrom: [1.4, 9.45, 7.15], lookFrom: [2.1, 9.35, 1.2], dof: 'shallow' },
  { id: 'S08', f0: 315, f1: 377, pos: [0.75, 12.2, 8.1],  look: [3.0, 12.95, 0.35],fov: 44, ease: 'outQuart',  move: 'pushIn', posFrom: [0.55, 11.6, 10.7], lookFrom: [2.9, 12.55, 0.45], dof: 'deep' },
  { id: 'S09', f0: 378, f1: 407, pos: [0, 3.1, 16.2],     look: [0, 3.6, 0],       fov: 56, ease: null,        move: 'static', dof: 'deep'    },
  { id: 'S10', f0: 408, f1: 449, pos: [1.15, 3.35, 10.6], look: [-1.55, 5.1, 0.9],  fov: 32, ease: null,        move: 'static', dof: 'shallow' },
  { id: 'S11', f0: 450, f1: 464, pos: [0, 3.1, 16.2],     look: [0, 3.6, 0],       fov: 56, ease: null,        move: 'static', dof: 'deep'    },
  { id: 'S12', f0: 465, f1: 595, pos: [0, 2.5, 12.7],     look: [0, 3.0, 0.2],     fov: 46, ease: 'inOutCubic',move: 'pushIn', posFrom: [0, 2.3, 14.3], lookFrom: [0, 2.78, 0.35], dof: 'deep'    },
];
const shotAt = (f) => {
  for (const s of SHOTS) if (f >= s.f0 && f <= s.f1) return s;
  return SHOTS[SHOTS.length - 1];
};

// ------------------------------------------------- hero keyframe poses ---
// Numeric pose fields, lerped with smoothstep between bracketing keys.
// (x,y,z handled separately for the scripted leap / flip arcs.)
const REST = { hipL: 0.05, hipR: -0.05, kneeL: 0.08, kneeR: 0.08, armRS: 0.25, armRE: 0.35, armLS: 0.3, armLE: 0.42, lean: 0.06, twist: 0, rotZ: 0, shLZ: 0.0, shRZ: 0.0 };
const HERO_KEYS = [
  { f: 0,   x: -2.9, y: 4.0, z: 0.75, twist: 0.42 },
  { f: 30,  x: -2.25, y: 4.0, z: 0.72, twist: 0.42, hipL: 0.4, hipR: -0.34, kneeL: 0.5, kneeR: 0.2, armRS: -0.1, armLS: 0.55, lean: 0.1 },
  { f: 47,  x: -1.28, y: 4.0, z: 0.7, twist: 0.45, armRS: 0.1, armLS: 0.3, lean: 0.12 },
  { f: 55,  x: -1.25, y: 3.62, z: 0.7, twist: 0.28, hipL: -1.35, hipR: -1.35, kneeL: 2.15, kneeR: 2.15, lean: 0.44, armRS: -2.2, armRE: 0.95, armLS: 0.85, armLE: 0.5 },
  { f: 60,  x: -1.25, y: 3.6, z: 0.72, twist: 0.25, hipL: -1.3, hipR: -1.3, kneeL: 2.1, kneeR: 2.1, lean: 0.46, armRS: -2.35, armRE: 0.9, armLS: 0.7, armLE: 0.5 },
  { f: 73,  x: 1.42, y: 4.8, z: 1.98, rotZ: -0.42, twist: 0.1, hipL: -0.95, hipR: -0.55, kneeL: 1.7, kneeR: 1.05, lean: 0.18, armRS: -2.75, armRE: 0.15, armLS: -1.7, armLE: 0.4 },
  { f: 80,  x: 1.55, y: 4.32, z: 1.92, twist: 0, hipL: -0.55, hipR: -0.5, kneeL: 1.15, kneeR: 1.05, lean: 0.16, armRS: -2.35, armRE: 0.3, armLS: -1.05, armLE: 1.45 },
  { f: 96,  x: 1.72, y: 4.16, z: 1.94, hipL: -0.7, hipR: -0.66, kneeL: 1.3, kneeR: 1.25, lean: 0.3, armRS: -2.6, armRE: 0.2, armLS: -2.95, armLE: 0.3 },
  { f: 103, x: 1.74, y: 4.12, z: 1.95, hipL: -0.68, hipR: -0.64, kneeL: 1.28, kneeR: 1.24, lean: 0.34, armRS: -2.62, armRE: 0.18, armLS: -3.05, armLE: 0.22 },
  { f: 108, x: 1.8, y: 4.05, z: 1.96, lean: 0.46, armRS: -2.7, armRE: 0.25, armLS: -1.25, armLE: 0.45 },
  { f: 116, x: 1.95, y: 2.72, z: 2.0, hipL: -0.78, hipR: -0.78, kneeL: 1.4, kneeR: 1.4, lean: 0.32, armRS: -2.8, armRE: 0.1, armLS: -2.75, armLE: 0.15, twist: 0 },
  { f: 124, x: 1.95, y: 2.62, z: 2.0, hipL: -0.5, hipR: -0.68, kneeL: 1.0, kneeR: 1.28, lean: 0.34, armRS: -2.8, armRE: 0.08, armLS: -2.95, armLE: 0.32 },
  { f: 130, x: 1.95, y: 2.58, z: 2.0, hipL: -0.48, hipR: -0.66, kneeL: 0.95, kneeR: 1.26, lean: 0.3, armRS: -2.78, armRE: 0.08, armLS: -2.9, armLE: 0.42 },
  { f: 132, x: 1.95, y: 2.56, z: 2.0, lean: 0.46, armLS: -1.15, armLE: 0.45 },
  { f: 143, x: 1.95, y: 3.55, z: 1.96, hipL: -0.85, hipR: -0.85, kneeL: 1.5, kneeR: 1.5, lean: 0.2, armRS: -2.8, armRE: 0.1, armLS: -2.2, armLE: 0.7 },
  { f: 152, x: 2.05, y: 4.66, z: 2.0, hipL: -0.72, hipR: -0.72, kneeL: 1.35, kneeR: 1.35, lean: 0.28, armRS: -2.55, armRE: 0.2, armLS: -2.4, armLE: 1.1 },
  { f: 168, x: 2.05, y: 4.71, z: 2.0, lean: 0.32, armRS: -2.82, armRE: 0.08, armLS: -2.9, armLE: 0.38 },
  { f: 177, x: 2.05, y: 4.68, z: 2.0, lean: 0.29, armRS: -2.8, armRE: 0.08, armLS: -2.92, armLE: 0.45 },
  { f: 183, x: 2.05, y: 4.64, z: 2.0, lean: 0.44, armLS: -1.15, armLE: 0.45 },
  { f: 197, x: 2.05, y: 5.55, z: 1.97, hipL: -0.82, hipR: -0.82, kneeL: 1.48, kneeR: 1.48, lean: 0.2, armRS: -2.8, armRE: 0.08, armLS: -2.2, armLE: 0.68 },
  { f: 209, x: 2.12, y: 6.5, z: 2.0, hipL: -0.74, hipR: -0.74, kneeL: 1.4, kneeR: 1.4, lean: 0.26, armRS: -2.55, armRE: 0.18, armLS: -2.42, armLE: 1.15 },
  { f: 222, x: 2.12, y: 6.56, z: 2.0, lean: 0.32, armRS: -2.82, armRE: 0.08, armLS: -2.9, armLE: 0.38 },
  { f: 229, x: 2.12, y: 6.52, z: 2.0, lean: 0.29, armRS: -2.8, armRE: 0.08, armLS: -2.92, armLE: 0.45 },
  { f: 231, x: 2.12, y: 6.5, z: 2.0, lean: 0.44, armLS: -1.15, armLE: 0.45 },
  { f: 246, x: 2.15, y: 7.42, z: 1.97, hipL: -0.82, hipR: -0.82, kneeL: 1.5, kneeR: 1.5, lean: 0.2, armRS: -2.8, armRE: 0.08, armLS: -2.25, armLE: 0.62 },
  { f: 261, x: 2.18, y: 8.24, z: 2.0, hipL: -0.76, hipR: -0.76, kneeL: 1.42, kneeR: 1.42, lean: 0.24, armRS: -2.55, armRE: 0.16, armLS: -2.5, armLE: 1.2 },
  { f: 272, x: 2.18, y: 8.29, z: 2.0, lean: 0.3, armRS: -2.8, armRE: 0.08, armLS: -2.92, armLE: 0.4 },
  { f: 276, x: 2.18, y: 8.24, z: 2.0, lean: 0.44, armLS: -1.15, armLE: 0.45 },
  { f: 285, x: 2.18, y: 8.3, z: 2.0, rotZ: 0, armRS: -3.0, armRE: 0.06, armLS: -3.0, armLE: 0.06, hipL: -0.7, hipR: -0.7, kneeL: 1.3, kneeR: 1.3 },
  { f: 296, x: 2.18, y: 8.42, z: 2.02, rotZ: -1.5, lean: 0, hipL: -0.35, hipR: -0.85, kneeL: 0.65, kneeR: 1.75, armRS: -3.05, armRE: 0.05, armLS: -3.05, armLE: 0.05 },
  { f: 302, x: 2.18, y: 8.52, z: 2.02, rotZ: -2.72, lean: 0, hipL: -0.25, hipR: -0.3, kneeL: 1.9, kneeR: 0.5, armRS: -3.1, armRE: 0.04, armLS: -3.1, armLE: 0.04 },
  { f: 315, x: 2.42, y: 12.78, z: 0.55, rotZ: -6.283, lean: -0.02, twist: 0, hipL: 0.03, hipR: -0.03, kneeL: 0.06, kneeR: 0.06, armRS: 0.16, armRE: 0.22, armLS: 0.18, armLE: 0.24 },
  { f: 332, x: 2.42, y: 12.78, z: 0.55, twist: -0.22, lean: 0.02, armRS: 0.2, armLS: 0.34, armLE: 0.3 },
  { f: 352, x: 2.42, y: 12.78, z: 0.55, twist: -0.12 },
  { f: 380, x: 2.42, y: 12.78, z: 0.55, twist: 0.05 },
  { f: 465, x: 2.42, y: 12.78, z: 0.55, twist: 0.0 },
  { f: 595, x: 2.42, y: 12.78, z: 0.55 },
];

function poseAt(f) {
  // bracketing keys
  let i = 0;
  while (i < HERO_KEYS.length - 1 && HERO_KEYS[i + 1].f < f) i++;
  // find key before/after
  let a = HERO_KEYS[0], b = HERO_KEYS[HERO_KEYS.length - 1];
  for (let k = 0; k < HERO_KEYS.length - 1; k++) {
    if (f >= HERO_KEYS[k].f && f <= HERO_KEYS[k + 1].f) { a = HERO_KEYS[k]; b = HERO_KEYS[k + 1]; break; }
  }
  const span = Math.max(1e-6, b.f - a.f);
  const t = smooth01((f - a.f) / span);
  const out = {};
  const keys = new Set([...Object.keys(REST), ...Object.keys(a), ...Object.keys(b)]);
  keys.delete('f');
  for (const k of keys) {
    const va = (a[k] !== undefined ? a[k] : REST[k]) ?? 0;
    const vb = (b[k] !== undefined ? b[k] : REST[k]) ?? 0;
    out[k] = va + (vb - va) * t;
  }
  return out;
}

// ================================================================ director
export function createQuietFixDirector(world) {
  const { scene, camera, hero, crowd, leader, rungs, stations, cracks, flashes, burstPoints,
          beamMat, beamImpact, beamLight, trophy, trophySpot, title, motes, haze, wisps,
          hemi, key, rim, faceFill, heroSpear, slungSpears, hammer, blades } = world;

  const HP = hero.userData.parts;

  // ---- blackout fade bookkeeping: collect every fadeable material once ----
  const fadeItems = [];   // { set(v01) }
  const addOpacityFade = (mat, base) => { fadeItems.push({ set: (v) => { mat.opacity = base * v; } }); };
  scene.traverse((o) => {
    if (!o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m.userData.__fadeRegistered) continue;
      m.userData.__fadeRegistered = true;
      // emissive-standard figures: fade emissive (eyes) & body rim shells separately
      if (m.isMeshStandardMaterial && !m.userData.isEye && !m.userData.isTrophy) {
        const baseEm = m.emissiveIntensity ?? 1;
        fadeItems.push({ set: (v) => { m.emissiveIntensity = baseEm * v; } });
      }
      if (m.uniforms && m.uniforms.rimStrength) {
        const baseRim = m.uniforms.rimStrength.value;
        fadeItems.push({ set: (v) => { m.uniforms.rimStrength.value = baseRim * v; } });
      }
      if (m.transparent && m.opacity !== undefined && m !== title.material
          && !m.userData.isStation && !m.userData.isCrack && !m.userData.isBeam && !m.userData.isHaze) {
        addOpacityFade(m, m.opacity);
      }
    }
  });
  const lightItems = [
    { l: hemi, base: hemi.intensity }, { l: key, base: key.intensity },
    { l: rim, base: rim.intensity }, { l: faceFill, base: faceFill.intensity },
  ];
  const baseBeamLight = beamLight.intensity;   // 0 anyway

  // ---- helpers -----------------------------------------------------------
  const audioSub = (f) => {
    let s = 0;
    for (const k of KICKS) if (f >= k) s += Math.exp(-(f - k) / 8.5);
    return Math.min(1, s);
  };
  const shakeOffset = (f) => {
    let sx = 0, sy = 0;
    for (const s of IMPACT_SHAKES) {
      const dt = f - s.f;
      if (dt > 0 && dt < 26) {
        const env = Math.exp(-dt / 4.5) * s.amp;
        sx += Math.sin(dt * 2.9 + s.f) * env * 0.055;
        sy += Math.cos(dt * 3.7 + s.f * 1.7) * env * 0.045;
      }
    }
    return { sx, sy };
  };
  const stationLevel = (f, hit) => smooth01((f - hit) / 9);
  const crackOpacity = (f, hit) => (f < hit ? 0 : (f - hit < 2 ? 0.62 : lerp(0.62, 0.4, smooth01((f - hit - 2) / 12))));
  const flashOpacity = (f, hit) => (f < hit ? 0 : Math.max(0, 0.85 * Math.exp(-(f - hit) / 2.8) - 0.05));
  const burstState = (f, hit, dur, salt, n) => {
    // returns Float32 positions array filled for frame f (or null if dead)
    const tF = f - hit;
    if (tF < 0 || tF > dur) return null;
    const tSec = tF / FPS;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const h1 = world.hash01(i, salt), h2 = world.hash01(i, salt + 1), h3 = world.hash01(i, salt + 2), h4 = world.hash01(i, salt + 3);
      const ang = h1 * Math.PI * 2;
      const speed = 1.1 + h2 * 2.4;
      const vy = 1.6 + h3 * 2.6;
      const g = 6.8;
      arr[i * 3]     = Math.cos(ang) * speed * tSec;
      arr[i * 3 + 1] = vy * tSec - 0.5 * g * tSec * tSec;
      arr[i * 3 + 2] = (h4 - 0.5) * 1.6 * tSec;
    }
    return arr;
  };
  const STATION_HITS = { WORK: HIT.workSlam, LEARN: HIT.learnSlam, BUILD: HIT.buildSlam, GROW: HIT.growSlam, SUCCESS: HIT.landing };
  const BURST_DUR = { default: 26, beam: 40 };

  // ---------------- hurled blades (contempt across the chasm) ---------------
  const UP = new THREE.Vector3(0, 1, 0);
  const bladeOrigin = (i) => new THREE.Vector3(-3.55 + i * 0.3, 3.4 + (i - 2) * 0.07, 0.45);
  const bladeSims = (blades || []).map((b, i) => {
    const d = b.def;
    const p0 = bladeOrigin(i);
    const T = Math.max(0.05, (d.embedF - d.release) / FPS);
    const target = new THREE.Vector3(d.embed[0], d.embed[1], d.embed[2]);
    const v = new THREE.Vector3(
      (target.x - p0.x) / T,
      (target.y - p0.y + 0.5 * 6.2 * T * T) / T,
      (target.z - p0.z) / T
    );
    return { p0, v };
  });

  // ---------------- percussion punch-ins (dolly toward subject) --------------
  const PUNCHES = [
    { f: HIT.rung1Wedge, a: 0.05 }, { f: HIT.workSlam, a: 0.075 },
    { f: HIT.learnSlam, a: 0.075 }, { f: HIT.buildSlam, a: 0.07 },
    { f: HIT.growSlam, a: 0.07 },   { f: HIT.landing, a: 0.04 },
    { f: HIT.beamHit, a: 0.10 },
  ];

  // ---------------- mockery windows: laugh rock + jabbed point + squint ------
  const JEER = [[112, 150], [178, 214], [240, 263], [384, 412]];
  const jeerEnv = (f) => {
    let e = 0;
    for (const [a, b] of JEER) {
      if (f >= a - 5 && f < b + 6) {
        e = Math.max(e, smooth01((f - (a - 5)) / 5) * (1 - smooth01((f - (b - 1)) / 6)));
      }
    }
    return e;
  };
  const CROWD_BASE_Y = 4.0;

  let lastCamPos = null;
  let lastEvalFrame = -1;
  let lastShotId = null;

  function evaluateFrame(frame, hudOpts = {}) {
    const f = frame;
    const shot = shotAt(f);
    const shotEase = shot.ease ? easeOf(shot.ease) : null;
    const shotT = shotEase ? shotEase((f - shot.f0) / Math.max(1, shot.f1 - shot.f0)) : 0;

    // ------------------------------------------------ camera assembly
    let cam = new THREE.Vector3(...(shot.posFrom && shotT < 1 ? shot.posFrom.map((v, i) => lerp(v, shot.pos[i], shotT)) : shot.pos));
    let look = new THREE.Vector3(...(shot.lookFrom && shotT < 1 ? shot.lookFrom.map((v, i) => lerp(v, shot.look[i], shotT)) : shot.look));
    // blackout: kill camera micro-drift in the void (S12 handled separately)
    const inBlack = f >= 465;
    // handheld breathing (near-still for held shots, livelier when moving)
    const handAmp = shot.move === 'static' ? 0.02 : 0.05;
    cam.x += Math.sin(f * 0.041 + shot.f0) * handAmp;
    cam.y += Math.cos(f * 0.033 + shot.f0 * 1.3) * handAmp * 0.8;
    // percussion shake
    const { sx, sy } = shakeOffset(f);
    const shakeMul = shot.move === 'static' ? 0.62 : 1.0;
    cam.x += sx * shakeMul; cam.y += sy * shakeMul;
    // percussion punch-in: dolly toward the look target, exponential settle
    for (const p of PUNCHES) {
      if (f >= p.f) {
        const dir = new THREE.Vector3().subVectors(look, cam).normalize();
        cam.addScaledVector(dir, p.a * Math.exp(-(f - p.f) / 4.5));
      }
    }
    // breathing look drift — keeps locked shots alive without nausea
    if (!inBlack) {
      look.x += Math.sin(f * 0.029 + 2.1) * 0.035;
      look.y += Math.cos(f * 0.024 + 5.0) * 0.03;
    }

    camera.position.copy(cam);
    camera.lookAt(look);
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const motionVec = new THREE.Vector2(0, 0);
    const sequential = f === lastEvalFrame + 1 && shot.id === lastShotId;
    if (lastCamPos && sequential) {
      const d = cam.clone().sub(lastCamPos);
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      const dist = cam.distanceTo(look);
      const hf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * (camera.aspect || 0.5625);
      const vf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      motionVec.set((d.dot(right) / (2 * dist * hf)), (d.dot(up) / (2 * dist * vf)));
      // clamp to sane shutter travel (2.5% of frame per frame)
      const len = motionVec.length();
      if (len > 0.025) motionVec.multiplyScalar(0.025 / len);
    }
    lastCamPos = cam.clone();
    lastEvalFrame = f;
    lastShotId = shot.id;

    // ------------------------------------------------ blackout fade factor
    const blackout = f < 465 ? 1 : Math.max(0, 1 - (f - 465) / 5);      // 465→470 lights die
    const titleOpacity = f < 486 ? 0 : (f < 528 ? 0.85 * outCubic((f - 486) / 42) : (f < 578 ? 0.85 : 0.85 * Math.max(0, 1 - (f - 578) / 16)));

    // ------------------------------------------------ hero pose
    let pose = poseAt(f);
    // scripted leap bezier f60→73
    if (f >= HIT.leapOff && f <= 73) {
      const t = inOutCubic((f - HIT.leapOff) / 13);
      const p0 = new THREE.Vector3(-1.25, 3.72, 0.72), pc = new THREE.Vector3(0.32, 6.6, 1.5), p1 = new THREE.Vector3(1.42, 4.8, 1.98);
      const a = p0.clone().lerp(pc, t), b = pc.clone().lerp(p1, t);
      const p = a.lerp(b, t);
      pose.x = p.x; pose.y = p.y; pose.z = p.z;
      pose.rotZ = lerp(-0.32, 0.38, t);
      pose.armRS = lerp(-2.35, -2.9, t);
      pose.armLS = lerp(0.7, -1.6, t);
      pose.hipL = lerp(-1.3, -1.0, t); pose.hipR = lerp(-1.3, -0.6, t);
      pose.kneeL = lerp(2.1, 1.7, t); pose.kneeR = lerp(2.1, 1.05, t);
      pose.lean = lerp(0.46, 0.12, t);
      pose.twist = 0.1;
    }
    // scripted summit flip f302→315
    if (f >= 300 && f <= 315) {
      const t = inOutCubic((f - 300) / 15);
      const p0 = new THREE.Vector3(2.18, 8.55, 2.0), pc = new THREE.Vector3(2.28, 11.6, 1.5), p1 = new THREE.Vector3(2.42, 12.78, 0.55);
      const a = p0.clone().lerp(pc, t), b = pc.clone().lerp(p1, t);
      const p = a.lerp(b, t);
      pose.x = p.x; pose.y = p.y; pose.z = p.z;
      pose.rotZ = lerp(-2.72, -6.283, t);
      pose.hipL = lerp(-0.28, 0.02, t); pose.hipR = lerp(-0.32, -0.02, t);
      pose.kneeL = lerp(1.9, 0.08, t); pose.kneeR = lerp(0.5, 0.08, t);
      pose.armRS = lerp(-3.1, 0.16, t); pose.armLS = lerp(-3.1, 0.18, t);
      pose.lean = lerp(0, -0.02, t); pose.twist = 0;
    }
    hero.position.set(pose.x, pose.y, pose.z);
    hero.rotation.z = pose.rotZ;
    hero.rotation.y = 0;
    HP.spine.rotation.x = pose.lean;
    HP.spine.rotation.y = pose.twist;
    HP.legL.hip.rotation.x = pose.hipL; HP.legR.hip.rotation.x = pose.hipR;
    HP.legL.knee.rotation.x = pose.kneeL; HP.legR.knee.rotation.x = pose.kneeR;
    HP.armL.shoulder.rotation.x = pose.armLS; HP.armL.shoulder.rotation.z = 0.34;
    HP.armR.shoulder.rotation.x = pose.armRS; HP.armR.shoulder.rotation.z = -0.34;
    HP.armL.elbow.rotation.x = -pose.armLE; HP.armR.elbow.rotation.x = -pose.armRE;
    // walk bob & breath
    if (f < 48) hero.position.y += Math.abs(Math.sin(f * 0.42)) * 0.05;
    hero.userData.parts.spine.scale.set(1, 1 + Math.sin(f * 0.09) * 0.006, 1);

    // slung rungs leave his back as each is planted
    if (slungSpears) {
      slungSpears[0].visible = f < HIT.plant;        // LEARN planted f152
      slungSpears[1].visible = f < 209;              // BUILD planted
      slungSpears[2].visible = f < HIT.growGather;   // GROW planted
    }
    heroSpear.visible = f < HIT.rung1Wedge;          // his carried spear becomes the WORK rung
    hammer.visible = f >= 0;

    // rung pegs appear at plant/wedge frames
    rungs.work.visible  = f >= HIT.rung1Wedge;
    rungs.learn.visible = f >= HIT.plant;
    rungs.build.visible = f >= 209;
    rungs.grow.visible  = f >= HIT.growGather;

    // ------------------------------------------------ stations ignite
    for (const st of stations) {
      const hit = STATION_HITS[st.id];
      const level = stationLevel(f, hit) * blackout;
      st.lit.material.opacity = level * 0.8;
      st.dim.material.opacity = 0.6 * (1 - level * 0.78) * blackout;
    }

    // ------------------------------------------------ cracks & flashes
    for (const c of cracks) c.mesh.material.opacity = crackOpacity(f, c.hit) * blackout;
    for (const fl of flashes) fl.mesh.material.opacity = flashOpacity(f, fl.hit) * blackout;

    // ------------------------------------------------ spark bursts
    for (const bp of burstPoints) {
      const dur = bp.gold ? BURST_DUR.beam : BURST_DUR.default;
      const local = burstState(f, bp.hit, dur, bp.salt, bp.count);
      const attr = bp.geo.getAttribute('position');
      if (local) {
        for (let i = 0; i < bp.count; i++) {
          attr.setXYZ(i, bp.origin.x + local[i * 3], bp.origin.y + local[i * 3 + 1], bp.origin.z + local[i * 3 + 2]);
        }
        attr.needsUpdate = true;
        bp.pts.material.opacity = Math.pow(1 - (f - bp.hit) / dur, 1.5) * blackout;
      } else {
        bp.pts.material.opacity = 0;
      }
    }

    // ------------------------------------------------ hurled blades
    if (blades && bladeSims.length) {
      for (let i = 0; i < blades.length; i++) {
        const b = blades[i]; const d = b.def; const sim = bladeSims[i];
        const g = b.group;
        if (f < d.release) { g.visible = false; continue; }
        g.visible = true;
        const streak = g.children[1];
        if (f >= d.embedF) {
          const dt = f - d.embedF;
          const vib = Math.exp(-dt / 4.5) * 0.05 * Math.sin(dt * 2.1);
          g.position.set(d.embed[0], d.embed[1] + vib * 0.4, d.embed[2]);
          const vel = sim.v.clone(); vel.y += -6.2 * ((d.embedF - d.release) / FPS);
          g.quaternion.setFromUnitVectors(UP, vel.normalize());
          streak.material.opacity = 0;
        } else {
          const tSec = (f - d.release) / FPS;
          const pos = sim.p0.clone().addScaledVector(sim.v, tSec);
          pos.y += -0.5 * 6.2 * tSec * tSec;
          const vel = sim.v.clone(); vel.y += -6.2 * tSec;
          g.position.copy(pos);
          g.quaternion.setFromUnitVectors(UP, vel.clone().normalize());
          streak.material.opacity = 0.6;
        }
      }
    }

    // ------------------------------------------------ beam verdict
    let beamO = 0;
    if (f >= HIT.beamEnter && f < HIT.beamHit) beamO = 0.60 * outCubic((f - HIT.beamEnter) / (HIT.beamHit - HIT.beamEnter));
    else if (f >= HIT.beamHit && f < 465) beamO = 0.60 * Math.max(0, 1.0 - (f - HIT.beamHit) / 58);
    beamMat.opacity = beamO * blackout;
    beamImpact.material.opacity = f >= HIT.beamHit ? Math.max(0, 1.05 * Math.exp(-(f - HIT.beamHit) / 5)) * blackout : (beamO > 0.38 ? (beamO - 0.38) * 1.1 : 0) * blackout;
    beamLight.intensity = f >= HIT.beamHit
      ? Math.max(0, 7 * Math.exp(-(f - HIT.beamHit) / 9)) * blackout
      : (beamO * 2.6) * blackout;
    // beam subtle sway: rotate about the beam's own long axis (local +Y),
    // never via euler — replacing rotation components would destroy the
    // group's setFromUnitVectors orientation (the v-beam bug).
    world.beamGroup.quaternion.copy(world.beamGroup.userData.baseQuat)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(f * 0.05) * 0.05));

    // ------------------------------------------------ trophy glint + spot
    const glint = f >= HIT.landing
      ? 0.15 + 0.3 * smooth01((f - HIT.landing) / 10) + 0.55 * gauss(f, 332, 4.5) + 0.42 * gauss(f, 360, 4.0)
      : 0;
    trophy.material.emissiveIntensity = (0.42 + glint) * blackout;
    trophySpot.intensity = ((f >= HIT.landing ? 1.25 + 0.5 * smooth01((f - HIT.landing) / 8) + 1.1 * gauss(f, 332, 4.5) + 0.9 * gauss(f, 360, 4.0) : 0) * blackout);

    // ------------------------------------------------ crowd behaviour
    for (let i = 0; i < crowd.length; i++) {
      const fig = crowd[i];
      const p = fig.userData.parts;
      const isLeader = i === world.leaderIndex;
      // idle sway until the cheer
      const idle = f < HIT.crowdCheer ? 1 : 0;
      fig.rotation.y = fig.userData.baseRotY ?? (fig.userData.baseRotY = fig.rotation.y);
      fig.rotation.y += Math.sin(f * 0.021 + i * 1.7) * 0.022 * idle;
      fig.rotation.x = 0;
      // arm raise (cheer) then collapse at the beam hit
      const cheer = f < HIT.crowdCheer ? 0 : (f < HIT.beamHit ? smooth01((f - HIT.crowdCheer) / 9) : 1);
      const collapse = f < HIT.beamHit ? 0 : smooth01((f - HIT.beamHit) / 10);
      const raise = cheer * (1 - collapse);
      p.armR.shoulder.rotation.x = lerp(0.32, -1.15, raise);
      p.armR.shoulder.rotation.z = lerp(-0.28, 2.3, raise);
      p.armR.elbow.rotation.x = -lerp(0.5, 0.18, raise);
      p.armL.shoulder.rotation.x = lerp(0.38, -1.15, raise);
      p.armL.shoulder.rotation.z = lerp(0.3, -2.3, raise);
      p.armL.elbow.rotation.x = -lerp(0.55, 0.18, raise);
      // beckon: leader half-raise foreshadow f345→360
      if (isLeader && f >= HIT.beckon && f < HIT.hardCut) {
        const b = Math.sin(clamp01((f - HIT.beckon) / 14) * Math.PI);
        p.armL.shoulder.rotation.x = lerp(p.armL.shoulder.rotation.x, -1.35, b);
      }
      // recoil + char-out at beam impact (all except hold pose for leader)
      if (f >= HIT.beamHit) {
        const rec = smooth01((f - HIT.beamHit) / 9);
        fig.rotation.x = -0.5 * rec * (isLeader ? 1.2 : 1.0);
        fig.position.y = 4.0 - 0.16 * rec * (isLeader ? 0.4 : 1.0);
      }
      // eyes: dead-white glow fades to spent sockets after the hit
      const eyeBase = 0.55;
      const eyeDim = f < HIT.beamHit + 12 ? 1 : Math.max(0.08, 1 - (f - HIT.beamHit - 12) / 26);
      const eyeFlash = isLeader && f >= HIT.beamHit ? 2.6 * Math.exp(-(f - HIT.beamHit) / 5) : 0;
      for (const eyeName of ['eyeL', 'eyeR']) {
        p[eyeName].material.emissiveIntensity = (eyeBase * eyeDim + eyeFlash) * blackout;
      }
      // ---- mockery: laugh rock + jabbing point-arm + eye squint ------------
      const jeer = jeerEnv(f);
      if (jeer > 0.02) {
        const wob = Math.sin(f * 1.9 + i * 2.4);
        fig.position.y = CROWD_BASE_Y + Math.abs(wob) * 0.055 * jeer;
        const squint = 1 - 0.62 * jeer * (0.7 + 0.3 * Math.sin(f * 1.35 + i * 1.9));
        p.eyeL.scale.y = squint; p.eyeR.scale.y = squint;
        if (f < HIT.crowdCheer) {
          p.armR.shoulder.rotation.x = lerp(p.armR.shoulder.rotation.x, -0.95, jeer * (0.8 + 0.2 * wob));
          p.armR.shoulder.rotation.z = lerp(p.armR.shoulder.rotation.z, -0.55, jeer);
          p.armR.elbow.rotation.x = lerp(p.armR.elbow.rotation.x, -0.12, jeer);
        }
      } else {
        p.eyeL.scale.y = 1; p.eyeR.scale.y = 1;
        if (f < HIT.beamHit) fig.position.y = CROWD_BASE_Y;
      }
    }

    // ------------------------------------------------ ambient life
    motes.rotation.y = f * 0.00045;
    haze.material.opacity = (0.85 + 0.1 * Math.sin(f * 0.017)) * blackout;
    for (const w of wisps) {
      const wd = w.userData;
      w.position.x = wd.x + Math.sin(f * wd.sp + wd.ph) * 0.85;
      w.material.opacity = (0.42 + 0.14 * Math.sin(f * 0.031 + wd.ph * 2.0)) * blackout;
    }

    // ------------------------------------------------ title card
    title.material.opacity = titleOpacity;

    // ------------------------------------------------ blackout application
    for (const item of fadeItems) item.set(blackout);
    for (const li of lightItems) li.l.intensity = li.base * blackout;

    // ------------------------------------------------ NLE state
    const dist = cam.distanceTo(look);
    const shallow = shot.dof === 'shallow';
    const postParams = {
      focusDist: dist,
      dofRange: shallow ? 2.4 : 80,
      maxBlur: shallow ? 3.1 : 0.0,
      bloomAmt: 0.3 + audioSub(f) * 0.32,
      exposure: 1.14,
      time: f / FPS,
      motionVec,
    };
    const nle = {
      colorEra: 0,
      audioSub: audioSub(f),
      transition: null,
      loupe: null,
      captionScrim: 0,
      embedText: null,
    };

    return { frame: f, shot: shot.id, beat: null, postParams, nle, blackout, titleOpacity };
  }

  return {
    evaluateFrame,
    evaluateShotOverride: (frame, _idx, _u, hudOpts) => evaluateFrame(frame, hudOpts),
    FPS, TOTAL_FRAMES,
  };
}
