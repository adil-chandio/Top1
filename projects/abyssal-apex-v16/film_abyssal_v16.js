import * as THREE from 'three';
import { lensMmToThreeFovY } from '/tools/monarch-v6-imax-sdk/index.js';
import { FPS, TOTAL_FRAMES } from './film_abyssal_v16_world.js';

export const SHOT_CUTS_V16 = [0, 75, 162, 246, 330, 408, 486, 558, 666, 780, 900];

// ============================================================================
// Deterministic Math & Operator Physics (100% seek-safe: pure functions of t)
// ============================================================================
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const clamp01 = (x) => clamp(x, 0.0, 1.0);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutCubic = (u) => 1 - Math.pow(1 - clamp01(u), 3);
const easeInOutCubic = (u) => { const x = clamp01(u); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const easeInCubic = (u) => Math.pow(clamp01(u), 3);
const easeOutQuart = (u) => 1 - Math.pow(1 - clamp01(u), 4);
const easeOutBack = (u, s = 1.70158) => { const x = clamp01(u) - 1; return 1 + (s + 1) * x * x * x + s * x * x; };

// Gauss-Laguerre 5-node quadrature: exact convolution of camera target path with a
// critically-damped 2nd-order spring impulse response h(s) = (s/tau^2) e^(-s/tau).
// Gives real operator inertia (lag + overshoot) with ZERO stateful integration!
const GL_X = [0.2635603197, 1.4134030591, 3.5964257710, 7.0858100059, 12.6408008443];
const GL_W = [0.5217556106, 0.3986668111, 0.0759424497, 0.0036117587, 0.0000233700];
function springVec3(fn, t, tau, out = new THREE.Vector3()) {
  out.set(0, 0, 0);
  const tmp = new THREE.Vector3();
  for (let i = 0; i < 5; i++) out.addScaledVector(fn(t - tau * GL_X[i], tmp), GL_W[i]);
  return out;
}
function springFloat(fn, t, tau) {
  let acc = 0;
  for (let i = 0; i < 5; i++) acc += fn(t - tau * GL_X[i]) * GL_W[i];
  return acc;
}

// Smooth 1D value noise in [-1, 1] (C1 continuous, never Math.random per frame)
function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return (s - Math.floor(s)) * 2.0 - 1.0;
}
function vnoise1(x) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3.0 - 2.0 * f);
  return lerp(hash1(i), hash1(i + 1), u);
}

// Underdamped velocity impulse response: 0 before t0, then exp(-dt/tau)*sin(w*dt)
function springKick(t, t0, tau = 0.22, freq = 18.0) {
  const dt = t - t0;
  if (dt <= 0) return 0;
  return Math.exp(-dt / tau) * Math.sin(freq * dt);
}
// Step response of underdamped spring (0 -> 1 with overshoot)
function springStep(t, t0, tau = 0.25, freq = 14.0) {
  const dt = t - t0;
  if (dt <= 0) return 0;
  return 1.0 - Math.exp(-dt / tau) * (Math.cos(freq * dt) + Math.sin(freq * dt) / (freq * tau));
}

const TRAUMA_EVENTS = [
  [0.35, 0.30, 1.8],
  [1.60, 0.16, 2.8],
  [4.40, 0.44, 1.9],
  [7.55, 0.24, 3.2],
  [9.30, 0.16, 5.0],
  [11.90, 0.10, 4.0],
  [12.90, 0.14, 3.5],
  [15.42, 0.14, 2.2],
  [16.30, 0.68, 1.3],
  [17.10, 0.35, 2.2],
  [19.90, 1.00, 1.7],
  [21.25, 0.46, 2.6],
  [27.20, 0.36, 2.2],
  [28.40, 0.92, 1.9],
  [29.10, 0.42, 2.4],
];

function traumaAt(t) {
  let tr = 0;
  for (const [t0, amp, decay] of TRAUMA_EVENTS) {
    const dt = t - t0;
    if (dt >= 0) tr += amp * Math.exp(-dt * decay) * (1.0 - Math.exp(-dt * 90.0));
  }
  return clamp01(tr);
}

// 90ms HITSTOP at 19.90s: world drops to 8% speed for 90ms, then speed-ramps (1.38x) to catch up
function worldTimeAt(t) {
  const t0 = 19.90;
  const dur = 0.090;
  if (t <= t0) return t;
  if (t <= t0 + dur) return t0 + (t - t0) * 0.08;
  const dt = t - (t0 + dur);
  return t - dur * 0.92 * Math.exp(-dt / 0.22);
}

// Loop-periodic phase (2*pi over 30s) so ambient idle motions close seamlessly at f899 -> f0
function loopPhase(t) { return (t / 30.0) * Math.PI * 2.0; }

export function shotIndexForFrame(frame) {
  const f = clamp(frame, 0, TOTAL_FRAMES - 1);
  for (let i = 0; i < SHOT_CUTS_V16.length - 1; i++) {
    if (f >= SHOT_CUTS_V16[i] && f < SHOT_CUTS_V16[i + 1]) return i;
  }
  return SHOT_CUTS_V16.length - 2;
}

const SHOT_SPECS = [
  { id: 'S01', lens: 24, handheld: 0.85, scene: 'trench' },
  { id: 'S02', lens: 28, handheld: 1.00, scene: 'trench' },
  { id: 'S03', lens: 35, handheld: 0.75, scene: 'devonian' },
  { id: 'S04', lens: 85, handheld: 0.30, scene: 'devonian' },
  { id: 'S05', lens: 40, handheld: 0.60, scene: 'devonian' },
  { id: 'S06', lens: 32, handheld: 0.70, scene: 'devonian' },
  { id: 'S07', lens: 26, handheld: 1.10, scene: 'devonian' },
  { id: 'S08', lens: 40, handheld: 0.90, scene: 'devonian' },
  { id: 'S09', lens: 28, handheld: 1.00, scene: 'devonian' },
  { id: 'S10', lens: 24, handheld: 0.45, scene: 'trench' },
];

export function createAbyssalDirector(renderer, world, composer, camA, W, H) {
  const camB = new THREE.PerspectiveCamera(45, W / H, 0.05, 240);
  const ledgeY = world.ledgeTopY;
  const gy0 = world.sampleHeight(0, 0); // ~ -7.84

  // Project a 3D world point to normalized screen UV [0..1] for radial shockwaves
  const projTmp = new THREE.Vector3();
  function screenUV(camera, wp) {
    camera.updateMatrixWorld(true);
    projTmp.copy(wp).project(camera);
    return [clamp(projTmp.x * 0.5 + 0.5, -0.5, 1.5), clamp(projTmp.y * 0.5 + 0.5, -0.5, 1.5)];
  }

  // ==========================================================================
  // Actor Trajectories (pure functions of time)
  // ==========================================================================
  function trenchSubPose(t, outPos = new THREE.Vector3(), outLook = new THREE.Vector3()) {
    // S01/S02 continuous flight: enters from right at 0.35s, banks toward rift (1.5,3.2,-4.0), pierces at 4.40s
    if (t <= 4.40) {
      const u = clamp01(t / 4.40);
      // Hermite-like acceleration into the rift mouth
      const e = u * u * (3.0 - 2.0 * u) * 0.35 + u * 0.65;
      outPos.set(lerp(6.2, 1.5, easeInOutCubic(u)), lerp(1.9, 3.2, e), lerp(8.4, -2.45, Math.pow(u, 1.30)));
      outLook.set(lerp(5.0, 1.5, u), 3.2, lerp(1.0, -8.0, u));
    } else {
      const u = clamp01((t - 4.40) / 1.60);
      outPos.set(1.5, 3.2 + u * 0.25, lerp(-2.45, -8.8, 1.0 - Math.pow(1.0 - u, 2.2)));
      outLook.set(1.5, 3.5, -14.0);
    }
    return { pos: outPos, look: outLook };
  }

  function anomPose(t) {
    // S03: cruises gently, eyes snap at 7.30s, bolts at 7.55s
    const bolt = smoothstep(7.55, 8.20, t);
    const boltE = Math.pow(bolt, 2.1);
    const drift = clamp01((t - 5.40) / 2.15);
    const ph = loopPhase(t);
    const x = lerp(-0.15, -0.85, drift) - boltE * 6.2;
    const y = -3.45 + Math.sin(ph * 9.0) * 0.08 - boltE * 1.6;
    const z = 1.15 + Math.cos(ph * 6.0) * 0.06 - boltE * 0.8;
    const eyeSnap = springStep(t, 7.30, 0.10, 22.0) * 0.42;
    const yaw = 2.55 - eyeSnap + boltE * 0.75;
    const pitch = -boltE * 0.28;
    const roll = Math.sin(ph * 7.0) * 0.03 + springKick(t, 7.30, 0.14, 20.0) * 0.08 - boltE * 0.35;
    return { pos: [x, y, z], yaw, pitch, roll };
  }

  function opabPose(t) {
    // S04: feelers probe mat, claw snaps at 9.30s, burrows at 10.40s
    const lift = 0.18 + 0.12 * Math.sin(loopPhase(t) * 18.0)
      + springStep(t, 9.10, 0.12, 16.0) * 0.38
      - smoothstep(9.28, 9.32, t) * 0.50 * (1.0 - smoothstep(9.55, 10.2, t));
    const sweep = 0.15 * Math.sin(loopPhase(t) * 11.0) + springKick(t, 9.30, 0.10, 30.0) * 0.22;
    const burrow = smoothstep(10.40, 10.92, t);
    return {
      pos: [-0.48, ledgeY + 0.095, -0.34],
      yaw: -0.35,
      pitch: 0.0,
      roll: 0.0,
      proboscisLift: lift,
      proboscisSweep: sweep,
      burrow,
      keyIntensity: 2.8 * (1.0 - burrow * 0.5),
      keyTarget: [-0.22, ledgeY + 0.12, -0.24],
    };
  }

  function dunkDevonianPose(t) {
    // Unified Dunk trajectory across S06 (stalk) -> S07 (tail-blast lunge) -> S08 (slam MCU) -> S09 (turn)
    if (t < 16.20) {
      // S06: approaches head-on out of darkness (+X faces +Z => yaw = -PI/2)
      const u = clamp01((t - 13.60) / 2.60);
      const z = lerp(-13.0, -6.3, easeInOutCubic(u));
      const eyeOpen = smoothstep(15.38, 15.50, t);
      return {
        visible: true,
        pos: [1.2 + Math.sin(loopPhase(t) * 3.0) * 0.15, -3.85, z],
        yaw: -Math.PI / 2 + 0.04 * Math.sin(loopPhase(t) * 4.0),
        pitch: 0.02,
        roll: 0.0,
        gape: smoothstep(15.85, 16.20, t) * 0.35,
        eyeGlow: 0.05 + eyeOpen * 4.5,
        glintStrength: eyeOpen * 1.0,
        jawLight: 0.4 * eyeOpen,
      };
    }
    if (t < 18.60) {
      // S07: 16.30 tail-blast anticipation coil -> explosive lunge toward Kronos-7
      const coil = smoothstep(16.20, 16.55, t) * (1.0 - smoothstep(16.65, 17.10, t));
      const lunge = smoothstep(16.62, 18.60, t);
      const le = Math.pow(lunge, 1.65);
      const start = [1.2, -3.85, -6.3];
      const end = [-1.55, -4.65, -0.95];
      const pos = start.map((v, i) => lerp(v, end[i], le));
      pos[1] += coil * 0.35 - Math.sin(lunge * Math.PI) * 0.15;
      const yaw = lerp(-Math.PI / 2, -0.74, smoothstep(16.80, 18.60, t)) + coil * 0.12;
      const gape = lerp(0.35, 1.0, smoothstep(16.40, 17.30, t));
      return {
        visible: true,
        pos,
        yaw,
        pitch: -0.04 + coil * 0.08,
        roll: -0.22 * smoothstep(17.0, 18.6, t),
        gape,
        eyeGlow: 2.4,
        glintStrength: 0.85,
        jawLight: 3.2,
      };
    }
    if (t < 22.20) {
      // S08: GUILLOTINE SLAM at 19.90s + hitstop + recoil + 21.25s crush chew
      const tw = worldTimeAt(t);
      // Drift in slightly before 19.90; on contact, recoil spring kicks head back & up
      const approach = smoothstep(18.60, 19.90, tw);
      const recoil = springKick(tw, 19.90, 0.28, 13.5);
      const chewRecoil = springKick(tw, 21.25, 0.20, 18.0);
      const x = lerp(-1.55, -1.18, approach) - recoil * 0.22 - chewRecoil * 0.08;
      const y = lerp(-4.65, -4.80, approach) + recoil * 0.16 + chewRecoil * 0.05;
      const z = lerp(-0.95, -0.62, approach) - recoil * 0.18;
      // 2-frame guillotine snap from full 42 deg gape to locked blades
      let gape = 1.0 - smoothstep(19.88, 19.92, tw);
      gape += smoothstep(21.05, 21.20, tw) * 0.38 * (1.0 - smoothstep(21.24, 21.27, tw));
      const cavDt = tw - 19.90;
      const cavitation = (cavDt >= 0 && cavDt < 1.15)
        ? { radius: 0.35 + cavDt * 2.6, progress: cavDt / 1.15, alpha: Math.pow(1.0 - cavDt / 1.15, 1.8) * 0.40 }
        : null;
      return {
        visible: true,
        pos: [x, y, z],
        yaw: lerp(-0.74, -0.72, approach) + recoil * 0.06,
        pitch: -recoil * 0.14 - chewRecoil * 0.06,
        roll: -0.22 + recoil * 0.10,
        gape,
        eyeGlow: 1.9,
        glintStrength: 0.70,
        jawLight: 1.1,
        cavitation,
      };
    }
    // S09: heavy 8.8m body banks into a wide second-pass pursuit turn
    const u = clamp01((t - 22.20) / 3.80);
    const e = easeInOutCubic(u);
    const ang = lerp(-0.72, 1.35, e);
    const radius = 2.2;
    const cx = -1.2 + Math.sin(e * Math.PI * 0.85) * 2.4;
    const cz = -0.8 - e * 5.2 + Math.sin(e * Math.PI) * radius;
    return {
      visible: true,
      pos: [cx, lerp(-4.8, -1.2, e), cz],
      yaw: ang,
      pitch: lerp(0.0, 0.22, e),
      roll: -Math.sin(u * Math.PI) * 0.48,
      gape: 0.25 + 0.55 * smoothstep(23.0, 25.5, t),
      eyeGlow: 1.6,
      glintStrength: 0.3,
      jawLight: 2.0,
    };
  }

  function devSubPose(t, outPos = new THREE.Vector3(), outLook = new THREE.Vector3()) {
    if (t < 13.60) {
      // S05: hovers low over trilobite bed, rocks gently on thrusters
      const ph = loopPhase(t);
      outPos.set(1.25 + Math.sin(ph * 5.0) * 0.06, gy0 + 1.85 + Math.sin(ph * 7.0) * 0.05, 2.15);
      outLook.set(-0.6, gy0 + 0.8, -1.8);
      return { pos: outPos, look: outLook, roll: Math.sin(ph * 4.0) * 0.025 };
    }
    if (t < 18.60) {
      // S06/S07: rises cautiously, gets clipped by Dunk wake at 17.35s
      const rise = smoothstep(13.60, 16.30, t);
      const shove = springStep(t, 17.35, 0.35, 9.0);
      outPos.set(lerp(1.25, 2.2, rise) + shove * 1.15, lerp(gy0 + 1.85, -4.75, rise) + shove * 0.25, lerp(2.15, 2.35, rise) + shove * 0.20);
      outLook.set(lerp(-0.6, 0.5, rise), -4.7, lerp(-1.8, -6.0, rise));
      return { pos: outPos, look: outLook, roll: shove * 0.42 * Math.exp(-(Math.max(0, t - 17.35)) * 1.2) };
    }
    if (t < 22.20) {
      // S08: sub hovers behind-right of the bite; decoy trapped between shearing blades
      const blendIn = smoothstep(18.60, 19.30, t);
      const shudder = springKick(t, 19.90, 0.22, 26.0);
      outPos.set(
        lerp(3.35, 2.55, blendIn) + shudder * 0.18,
        lerp(-4.80, -4.45, blendIn) + shudder * 0.10,
        lerp(2.35, -0.55, blendIn) - shudder * 0.12,
      );
      outLook.set(lerp(-0.8, 0.2, blendIn), -4.65, lerp(1.15, -3.5, blendIn));
      return { pos: outPos, look: outLook, roll: 0.15 + shudder * 0.22 };
    }
    // S09: stern-reversal thruster burn — climbs back toward Devonian return rift (1.2, 3.0, -14.0)
    const u = clamp01((t - 22.20) / 3.80);
    const e = Math.pow(u, 1.35);
    outPos.set(lerp(2.55, 1.25, e), lerp(-4.45, 2.55, easeInOutCubic(u)), lerp(-0.55, -11.8, e));
    outLook.set(lerp(0.2, 1.2, smoothstep(22.2, 24.0, t)), lerp(-4.65, 3.0, u), lerp(-3.5, -16.0, smoothstep(22.2, 24.5, t)));
    return { pos: outPos, look: outLook, roll: -Math.sin(u * Math.PI) * 0.35 };
  }

  // ==========================================================================
  // Shot Evaluation
  // ==========================================================================
  function evaluateShot(shotIdx, frame, camera) {
    const t = frame / FPS;
    const tw = worldTimeAt(t);
    const f0 = SHOT_CUTS_V16[shotIdx];
    const f1 = SHOT_CUTS_V16[shotIdx + 1];
    const u = clamp01((frame - f0) / Math.max(1, f1 - f0));
    const spec = SHOT_SPECS[shotIdx];
    const aspect = W / H;
    const ph = loopPhase(t);

    let lensMm = spec.lens;
    let scene = spec.scene === 'devonian' ? world.devonianScene : world.trenchScene;
    let focusDist = 12.0;
    let aperture = 0.00003;
    let exposure = 1.05;
    let bloom = 0.42;
    let vignette = 0.26;
    let contrast = 1.07;
    let extinctionScale = 1.0;
    let riftOpen = 1.0;
    let riftCollapse = 0.0;
    let riftIntensity = 1.0;
    let riftImpact = 0.0;
    let riftPierce = 0.0;
    let vacuum = 0.0;
    let panic = 0.0;
    let causticAmt = spec.scene === 'devonian' ? 1.0 : 0.0;
    let sonarFlash = 0.0;
    let swimBoost = 1.0;
    let anomBoost = 1.0;
    let waterWarp = 0.45;
    let shadowState = null;
    let trenchDunkState = null;
    let bursts = {};
    const flash = [0, 0, 0];
    let shock = null; // { centerWorld: Vector3, t0, dur, amp }

    // Ideal (pre-spring) camera pose function for operator inertia filtering
    let camPosFn;
    let camLookFn;
    let springTauPos = 0.12;
    let springTauLook = 0.10;
    let dutchDeg = 0.0;

    const subPos = new THREE.Vector3();
    const subLook = new THREE.Vector3();
    let subExtra = { roll: 0.0 };
    let lampPower = 1.0;
    let bayOpen = 0.0;
    let thrustPower = 1.0;
    let buoyPos = null;
    let buoyFlash = 0.0;
    let sonarShells = null;
    let trilobiteStartle = 0.0;

    const isDev = scene === world.devonianScene;
    const dunkState = isDev ? dunkDevonianPose(tw) : null;
    const anomState = (isDev && shotIdx === 2) ? anomPose(tw) : null;
    const opabState = (isDev && shotIdx === 3) ? opabPose(tw) : null;

    if (isDev) {
      const sp = devSubPose(tw, subPos, subLook);
      subExtra = sp;
    } else {
      if (shotIdx < 2 || frame < 75) {
        trenchSubPose(t, subPos, subLook);
      } else {
        // S10 escape out of trench rift toward camera-right
        const esc = easeOutQuart((t - 27.05) / 1.40);
        const post = smoothstep(28.0, 30.0, t);
        subPos.set(
          lerp(lerp(1.5, 5.6, esc), 8.8, post * 0.55),
          lerp(lerp(3.2, 3.9, esc), 2.4, post),
          lerp(lerp(-5.8, 4.2, esc), 9.5, post * 0.6),
        );
        subLook.copy(subPos).add(new THREE.Vector3(2.5, -0.2, 3.0));
        subExtra = { roll: -Math.sin(clamp01((t - 27.05) / 1.4) * Math.PI) * 0.55 };
      }
    }

    switch (shotIdx) {
      case 0: {
        // S01 (0-2.5s): Truck past glowing hero chimney throat & crimson tube worms; 9m shadow at 1.60s
        const e = easeInOutCubic(u);
        camPosFn = (_t, o) => o.set(lerp(-2.8, -0.2, easeInOutCubic(clamp01(_t / 2.5))), lerp(1.75, 2.05, clamp01(_t / 2.5)), lerp(11.8, 10.2, clamp01(_t / 2.5)));
        camLookFn = (_t, o) => o.set(lerp(1.2, 2.0, clamp01(_t / 2.5)), 2.75, -3.2);
        focusDist = 9.5;
        aperture = 0.000025;
        exposure = 1.12;
        bloom = 0.48;
        // Heartbeat shadow pass behind rift murk at 1.60s
        const shU = smoothstep(1.05, 2.35, t);
        shadowState = { x: lerp(8.5, -7.5, shU), alpha: Math.sin(shU * Math.PI) * 0.82 };
        if (t >= 1.60) riftIntensity = 1.0 - Math.exp(-(t - 1.60) * 5.0) * 0.22;
        break;
      }
      case 1: {
        // S02 (2.5-5.4s): Chase-cam into hex rift; bow pierces membrane at 4.40s + speed-ramp feel
        camPosFn = (_t, o) => {
          const k = easeInOutCubic(clamp01((_t - 2.5) / 2.9));
          o.set(lerp(-1.9, 0.9, k), lerp(2.15, 3.35, k), lerp(5.4, 0.8, Math.pow(clamp01((_t - 2.5) / 2.9), 1.25)));
          return o;
        };
        camLookFn = (_t, o) => {
          const p = trenchSubPose(clamp(_t, 2.5, 5.4));
          return o.copy(p.pos).lerp(new THREE.Vector3(1.5, 3.2, -4.0), 0.35);
        };
        springTauPos = 0.16;
        springTauLook = 0.12;
        const pierceDt = t - 4.40;
        if (pierceDt > 0) {
          riftPierce = Math.exp(-pierceDt * 2.2);
          flash[0] = 0.05 * Math.exp(-pierceDt * 16.0);
          flash[1] = 0.03 * Math.exp(-pierceDt * 16.0);
          flash[2] = 0.11 * Math.exp(-pierceDt * 16.0);
          shock = { centerWorld: new THREE.Vector3(1.5, 3.2, -4.0), t0: 4.40, dur: 0.85, amp: 0.85 };
          bursts.pierce = { pos: [1.5, 3.2, -4.0], axis: [0, 0, 1], t0: 4.40, speed: 3.8, spread: 0.85, alpha: Math.max(0, 1 - pierceDt / 1.2) };
        }
        focusDist = Math.max(3.0, camera.position.distanceTo(subPos));
        exposure = 1.08;
        break;
      }
      case 2: {
        // S03 (5.4-8.2s): Paleozoic golden caustics; lateral truck behind crinoids; eye-snap 7.30, bolt 7.55
        camPosFn = (_t, o) => {
          const k = clamp01((_t - 5.4) / 2.8);
          const whip = smoothstep(7.55, 8.1, _t) * 0.55;
          return o.set(lerp(0.45, 1.55, k) - whip, lerp(-3.65, -3.50, k), lerp(5.9, 5.1, k));
        };
        camLookFn = (_t, o) => {
          const a = anomPose(clamp(_t, 5.4, 8.2));
          return o.set(a.pos[0] + 0.15, a.pos[1] + 0.05, a.pos[2]);
        };
        springTauLook = 0.14; // lag behind when Anomalocaris bolts!
        focusDist = 5.4;
        aperture = 0.000035;
        exposure = 1.04;
        bloom = 0.40;
        extinctionScale = 0.72; // clearer sunlit Devonian water column
        const pnc = smoothstep(7.28, 7.55, t);
        panic = pnc;
        anomBoost = 1.0 + smoothstep(7.50, 7.75, t) * 2.2;
        if (t >= 7.55) {
          const a0 = anomPose(7.55);
          bursts.bolt = { pos: [a0.pos[0] - 0.6, a0.pos[1], a0.pos[2]], axis: [1, 0.2, 0], t0: 7.55, speed: 2.6, spread: 0.55, alpha: Math.max(0, 1 - (t - 7.55) / 0.65) };
        }
        break;
      }
      case 3: {
        // S04 (8.2-11.0s): 100mm MACRO on Opabinia's 5 eyes & grasping claw; silt burrow wipe at 10.40s
        camPosFn = (_t, o) => {
          const k = easeInOutCubic(clamp01((_t - 8.2) / 2.8));
          return o.set(lerp(0.78, 0.66, k), ledgeY + lerp(0.34, 0.29, k), lerp(0.58, 0.48, k));
        };
        camLookFn = (_t, o) => o.set(-0.08, ledgeY + 0.175, -0.22);
        springTauPos = 0.08;
        springTauLook = 0.08;
        aperture = 0.00016;
        exposure = 1.12;
        bloom = 0.34;
        extinctionScale = 0.55;
        panic = smoothstep(9.10, 9.30, t) * 0.8;
        anomBoost = 1.0 + smoothstep(9.25, 9.40, t) * 0.8;
        if (t >= 10.40) {
          bursts.silt = { pos: [-0.22, ledgeY + 0.04, -0.12], axis: [0.3, 0.8, 0.5], t0: 10.40, speed: 1.35, spread: 0.85, alpha: 0.95, size: 0.14 };
        }
        break;
      }
      case 4: {
        // S05 (11.0-13.6s): Silt clears -> belly bay opens 11.25s -> sonar pings 11.90 & 12.90 curl trilobites
        camPosFn = (_t, o) => {
          const k = easeInOutCubic(clamp01((_t - 11.0) / 2.6));
          return o.set(lerp(-2.6, -2.1, k), gy0 + lerp(1.65, 1.85, k), lerp(4.4, 3.9, k));
        };
        camLookFn = (_t, o) => o.set(0.65, gy0 + 1.15, 1.05);
        // Carry over silt cloud from S04 burrow right in front of lens for seamless match-on-action!
        bursts.silt = { pos: [-1.6, gy0 + 1.5, 3.4], axis: [0.5, 0.5, -0.4], t0: 10.95, speed: 1.1, spread: 0.9, alpha: Math.max(0, 0.85 - (t - 11.0) * 0.9), size: 0.45 };
        bayOpen = smoothstep(11.25, 11.65, t);
        const bp = new THREE.Vector3(0.85, gy0 + 1.35, 1.35);
        buoyPos = bp;
        sonarShells = [];
        for (const tp of [11.90, 12.90]) {
          const dt = t - tp;
          if (dt >= 0 && dt < 1.6) {
            sonarShells.push({ center: bp.clone(), radius: 0.2 + dt * 7.5, alpha: Math.pow(1 - dt / 1.6, 1.5) * 0.80 * smoothstep(0, 0.05, dt) });
            buoyFlash = Math.max(buoyFlash, Math.exp(-dt * 6.0) * 9.0);
          } else sonarShells.push(null);
        }
        trilobiteStartle = smoothstep(12.98, 13.30, t) * 1.0;
        // 4-frame sonar return flash at 13.20-13.33s: cyan outline deep in the murk (z=-22)
        const pingReturn = smoothstep(13.20, 13.23, t) * (1.0 - smoothstep(13.30, 13.34, t));
        sonarFlash = pingReturn * 1.6;
        if (pingReturn > 0) {
          flash[0] += 0.02 * pingReturn; flash[1] += 0.12 * pingReturn; flash[2] += 0.16 * pingReturn;
        }
        focusDist = 3.4;
        aperture = 0.000035;
        exposure = 1.02;
        break;
      }
      case 5: {
        // S06 (13.6-16.2s): Vacuum darkness + dolly-zoom + amber eyes open at 15.42s
        const dz = easeInOutCubic(u);
        camPosFn = (_t, o) => {
          const k = easeInOutCubic(clamp01((_t - 13.6) / 2.6));
          return o.set(1.25, lerp(-4.15, -4.05, k), lerp(5.8, 8.9, k)); // physical dolly BACK
        };
        camLookFn = (_t, o) => o.set(1.2, -3.75, -6.5);
        lensMm = lerp(28, 42, dz); // counter-zoom (Vertigo) keeps target scale while abyss stretches
        vacuum = smoothstep(14.10, 15.05, t) * (1.0 - smoothstep(15.95, 16.25, t) * 0.35);
        exposure = lerp(1.05, 1.22, vacuum); // restrained eye adaptation
        vignette = lerp(0.28, 0.44, vacuum);
        bloom = lerp(0.42, 0.44, vacuum);
        waterWarp = 0.25;
        lampPower = 1.0 - vacuum * 0.88;
        focusDist = camera.position.distanceTo(new THREE.Vector3(1.2, -3.6, -4.2));

        break;
      }
      case 6: {
        // S07 (16.2-18.6s): 36.71 Hz D1 braaam + tail-blast vortex at 16.30s; low wide shove
        camPosFn = (_t, o) => {
          const k = easeInOutCubic(clamp01((_t - 16.2) / 2.4));
          return o.set(lerp(4.9, 4.2, k), lerp(-5.9, -5.4, k), lerp(2.9, 3.6, k));
        };
        camLookFn = (_t, o) => {
          const d = dunkDevonianPose(clamp(worldTimeAt(_t), 16.2, 18.6));
          // Midpoint between lunging skull & sub = keeps cause & effect in one geography
          return o.set(lerp(1.2, d.pos[0] + 2.2, 0.6), lerp(-4.3, d.pos[1] + 0.2, 0.6), lerp(-4.5, d.pos[2] + 2.0, 0.6));
        };
        springTauLook = 0.13;
        swimBoost = 1.0 + smoothstep(16.20, 16.55, t) * 2.4;
        lampPower = 0.85;
        if (t >= 16.30) {
          bursts.blast = { pos: [1.1, -4.1, -12.0], axis: [0, 0.08, -1], t0: 16.30, speed: 9.5, spread: 0.55, alpha: Math.max(0, 1.0 - (t - 16.30) / 2.2), size: 0.09 };
          shock = { centerWorld: new THREE.Vector3(1.2, -4.0, -7.5), t0: 16.30, dur: 1.1, amp: 0.70 };
        }
        focusDist = 6.5;
        aperture = 0.000025;
        exposure = 1.08;
        vignette = 0.30;
        break;
      }
      case 7: {
        // S08 (18.6-22.2s): 40mm MCU, 3->5 deg dutch; 19.90s guillotine slam + 90ms hitstop; 21.25s chew
        camPosFn = (_t, o) => {
          const k = easeInOutCubic(clamp01((_t - 18.6) / 3.6));
          const rec = springKick(worldTimeAt(_t), 19.90, 0.25, 12.0);
          return o.set(lerp(2.95, 2.55, k) + rec * 0.22, lerp(-4.05, -4.20, k) + rec * 0.08, lerp(4.95, 4.50, k) + rec * 0.20);
        };
        camLookFn = (_t, o) => o.set(0.75, -4.55, 1.00);
        springTauPos = 0.09;
        springTauLook = 0.07;
        dutchDeg = lerp(3.0, 5.2, easeInOutCubic(u)) + springKick(t, 19.90, 0.25, 11.0) * 2.5;
        // Sonar decoy buoy trapped right between upper & lower shearing blades until crushed
        const decoyCrushed = smoothstep(19.92, 20.15, tw);
        if (t < 20.6) {
          buoyPos = new THREE.Vector3(1.12, -4.72, 1.40);
          buoyFlash = (1.0 - decoyCrushed) * 1.1;
        }
        lampPower = 0.75 + springKick(t, 19.90, 0.15, 35.0) * 0.4;
        swimBoost = 1.6;
        if (t >= 19.90) {
          const dt = t - 19.90;
          shock = { centerWorld: new THREE.Vector3(1.12, -4.70, 1.40), t0: 19.90, dur: 0.90, amp: 0.95 };
          const fl = Math.exp(-dt * 26.0);
          flash[0] = 0.10 * fl; flash[1] = 0.16 * fl; flash[2] = 0.22 * fl;
          bursts.shards = { pos: [1.12, -4.70, 1.40], axis: [0.3, 0.4, 0.8], t0: 19.99, speed: 5.2, spread: 1.0, alpha: Math.max(0, 1 - dt / 1.8) };
        }
        if (t >= 21.25) {
          const dt = t - 21.25;
          bursts.chew = { pos: [1.10, -4.72, 1.38], axis: [0.2, 0.2, 0.9], t0: 21.25, speed: 2.8, spread: 0.9, alpha: Math.max(0, 1 - dt / 1.0) };
          const fl = Math.exp(-dt * 16.0) * 0.35;
          flash[0] += 0.3 * fl; flash[1] += 0.6 * fl; flash[2] += 0.8 * fl;
        }
        focusDist = camera.position.distanceTo(new THREE.Vector3(0.75, -4.68, 1.20));
        aperture = 0.000045;
        exposure = 1.06;
        bloom = 0.46;
        vignette = 0.30;
        break;
      }
      case 8: {
        // S09 (22.2-26.0s): Pull-out wide; stern-reversal escape climb while 8.8m Dunk turns below
        camPosFn = (_t, o) => {
          const k = easeInOutCubic(clamp01((_t - 22.2) / 3.8));
          return o.set(lerp(5.6, 8.2, k), lerp(-3.6, 1.2, k), lerp(7.2, 12.0, k));
        };
        camLookFn = (_t, o) => {
          const k = clamp01((_t - 22.2) / 3.8);
          return o.set(lerp(2.0, 1.4, k), lerp(-4.2, 0.2, k), lerp(0.2, -6.5, k));
        };
        thrustPower = 2.4;
        // Damaged headlamp flicker (deterministic)
        lampPower = 0.75 + 0.25 * (vnoise1(t * 18.0) > -0.2 ? 1.0 : 0.35);
        swimBoost = 2.0;
        focusDist = 12.0;
        aperture = 0.000025;
        exposure = 1.05;
        break;
      }
      case 9: {
        // S10 (26.0-30.0s): Locked-off trench WS; stern exits 27.20; snout slams hex wall 28.40; implode 29.10
        camPosFn = (_t, o) => o.set(-0.9, 2.2, 8.2);
        camLookFn = (_t, o) => o.set(1.5, 3.15, -3.2);
        springTauPos = 0.06;
        springTauLook = 0.06;
        thrustPower = t > 27.0 ? 2.5 : 1.0;
        lampPower = 0.85;
        const snoutIn = smoothstep(28.10, 28.40, t);
        const yankBack = smoothstep(29.05, 29.32, t);
        if (t >= 28.05 && t < 29.45) {
          const snoutSnap = 1.0 - smoothstep(28.42, 28.48, t) * 0.85 + smoothstep(28.70, 28.78, t) * 0.65 * (1 - smoothstep(28.82, 28.88, t));
          trenchDunkState = {
            pos: [1.5, 3.10, lerp(lerp(-6.2, -3.15, snoutIn), -7.5, yankBack)],
            yaw: -Math.PI / 2 + 0.10 * Math.sin((t - 28.1) * 9.0),
            pitch: 0.04,
            roll: 0.12 * Math.sin((t - 28.1) * 7.0),
            gape: snoutIn * Math.max(0.15, snoutSnap),
          };
        }
        if (t >= 27.20) {
          const dt = t - 27.20;
          bursts.pierce = { pos: [1.5, 3.2, -4.0], axis: [0.5, 0.1, 1], t0: 27.20, speed: 4.5, spread: 0.75, alpha: Math.max(0, 1 - dt / 1.2) };
        }
        if (t >= 28.40) {
          const dt = t - 28.40;
          riftImpact = Math.exp(-dt * 3.2);
          shock = { centerWorld: new THREE.Vector3(1.5, 3.2, -3.9), t0: 28.40, dur: 0.95, amp: 1.05 };
          bursts.riftHit = { pos: [1.5, 3.2, -3.8], axis: [0, 0.1, 1], t0: 28.40, speed: 5.5, spread: 0.95, alpha: Math.max(0, 1 - dt / 1.4) };
          const fl = Math.exp(-dt * 20.0);
          flash[0] = 0.09 * fl; flash[1] = 0.04 * fl; flash[2] = 0.16 * fl;
        }
        if (t >= 29.10) {
          riftOpen = Math.max(0.04, 1.0 - smoothstep(29.10, 29.65, t));
          riftCollapse = smoothstep(29.10, 29.70, t);
          riftIntensity = 1.0 - riftCollapse * 0.85;
        }
        focusDist = 13.0;
        aperture = 0.000025;
        exposure = 1.10;
        bloom = 0.48;
        break;
      }
      default:
        break;
    }

    // ========================================================================
    // Apply Physical Operator: spring-damper inertia + handheld drift + trauma^2
    // ========================================================================
    const trauma = traumaAt(t);
    const tr2 = trauma * trauma;
    const isMacro = shotIdx === 3;
    const shakePosScale = (isMacro ? 0.006 : 0.085);
    const shakeRotScale = (isMacro ? 0.0025 : 0.020);

    // During S10->S01 loop blend (frame >= 876), fade non-periodic shake in/out so f899 == f0
    let loopFade = 1.0;
    if (frame >= 876) loopFade = 1.0 - clamp01((frame - 876) / 23.0);
    if (frame < 24) loopFade = Math.min(loopFade, clamp01(frame / 23.0));

    const pos = springVec3(camPosFn, t, springTauPos);
    const look = springVec3(camLookFn, t, springTauLook);

    // Breathing / water-current handheld micro-drift (deterministic periodic + incommensurate)
    const hh = spec.handheld;
    pos.x += (Math.sin(ph * 11.0 + 0.4) * 0.018 + Math.sin(t * 1.73) * 0.012) * hh * (isMacro ? 0.08 : 1.0);
    pos.y += (Math.sin(ph * 13.0 + 1.7) * 0.016 + Math.cos(t * 1.31) * 0.010) * hh * (isMacro ? 0.08 : 1.0);
    pos.z += Math.sin(ph * 7.0) * 0.012 * hh * (isMacro ? 0.05 : 1.0);

    // Trauma^2 translational kick + directional shove from impacts
    pos.x += vnoise1(t * 19.0 + 11.0) * tr2 * shakePosScale * loopFade;
    pos.y += vnoise1(t * 23.0 + 47.0) * tr2 * shakePosScale * loopFade;
    pos.z += vnoise1(t * 17.0 + 83.0) * tr2 * shakePosScale * 0.6 * loopFade;

    camera.position.copy(pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);

    // Rotational trauma^2 (pitch/yaw/roll) + Dutch tilt + operator drift
    const rx = vnoise1(t * 21.0 + 5.0) * tr2 * shakeRotScale * loopFade + Math.sin(ph * 9.0) * 0.0022 * hh;
    const ry = vnoise1(t * 18.0 + 29.0) * tr2 * shakeRotScale * loopFade + Math.cos(ph * 8.0) * 0.0025 * hh;
    const rz = THREE.MathUtils.degToRad(dutchDeg) + vnoise1(t * 15.0 + 61.0) * tr2 * shakeRotScale * 1.25 * loopFade + Math.sin(ph * 6.0) * 0.0018 * hh;
    camera.rotateX(rx);
    camera.rotateY(ry);
    camera.rotateZ(rz);

    // Cinema focal length -> vertical FOV matched to viewport aspect
    const baseFovY16 = lensMmToThreeFovY(lensMm, '16:9_long');
    const halfWidthTan = Math.tan(THREE.MathUtils.degToRad(baseFovY16 * 0.5)) * (16 / 9);
    camera.fov = THREE.MathUtils.radToDeg(2.0 * Math.atan(halfWidthTan / aspect));
    camera.aspect = aspect;
    camera.near = isMacro ? 0.02 : 0.12;
    camera.far = 240.0;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    // Resolve refractive shockwave in screen space
    let shockCenter = [0.5, 0.5];
    let shockRadius = 0.0;
    let shockAmp = 0.0;
    if (shock) {
      const dt = t - shock.t0;
      if (dt >= 0 && dt < shock.dur) {
        const k = dt / shock.dur;
        shockCenter = screenUV(camera, shock.centerWorld);
        shockRadius = 0.04 + easeOutCubic(k) * 0.85;
        shockAmp = shock.amp * Math.pow(1.0 - k, 1.6) * smoothstep(0.0, 0.04, dt);
      }
    }

    // S08 hitstop still-frame shimmer reduction
    const inHitstop = t >= 19.90 && t < 19.99;
    if (inHitstop) waterWarp *= 0.15;

    world.setAnomScale(shotIdx === 2 ? 1.85 : 1.0);

    const subState = {
      pos: subPos,
      lookTarget: subLook,
      lampPower,
      spotIntensity: 16.0,
      riftCharge: riftIntensity * Math.pow(1.0 - vacuum, 2.0),
      roll: subExtra.roll || 0.0,
      bayOpen,
      thrustPower,
      buoyPos,
      buoyScale: shotIdx === 7 ? 0.85 : 0.60,
      buoyFlash,
      buoySpin: [ph * 42.0, ph * 69.0, ph * 18.0],
      sonarShells,
    };

    const devonianState = isDev ? {
      anom: anomState,
      opab: opabState,
      dunk: dunkState,
      trilobiteStartle,
    } : null;

    world.updateWorld({
      time: tw,
      activeScene: scene,
      camera,
      riftOpen,
      riftCollapse,
      riftIntensity,
      riftImpact,
      riftPierce,
      vacuum,
      panic,
      causticAmt: causticAmt * (shotIdx === 5 ? (1.0 - vacuum * 0.95) : 1.0),
      sonarFlash,
      swimBoost,
      anomBoost,
      subState,
      devonianState,
      trenchDunkState,
      shadowState,
      bursts,
      extinctionScale,
    });

    // Diegetic audio-visual optical coupling (sub-bass lens compression & transient micro-flash)
    let audioSub = 0.0;
    let audioTrans = 0.0;
    for (const [ht, a] of [[1.60, 0.22], [4.40, 0.42], [11.90, 0.20], [12.90, 0.26], [16.30, 0.70], [19.90, 0.95], [21.25, 0.42], [27.20, 0.35], [28.40, 0.80], [29.10, 0.50]]) {
      const d = t - ht;
      if (d >= 0) {
        audioSub = Math.max(audioSub, a * Math.exp(-d * 3.0));
        audioTrans = Math.max(audioTrans, a * 0.35 * Math.exp(-d * 16.0));
      }
    }
    if (inHitstop) audioSub = Math.max(audioSub, 0.85); // hold lens compression across hitstop frames

    return {
      sid: spec.id,
      scene,
      focusDist,
      aperture,
      exposure,
      bloom,
      vignette,
      contrast,
      grain: isMacro ? 0.007 : 0.010,
      chromatic: isMacro ? 0.0005 : 0.0011,
      gtaoStrength: isMacro ? 0.28 : 0.44,
      waterWarp,
      shockCenter,
      shockRadius,
      shockAmp,
      flash,
      audioSub,
      audioTrans,
      vacuum,
      panic,
    };
  }

  function renderEvalToRT(rt, cam, ev) {
    renderer.setRenderTarget(rt);
    renderer.clear(true, true, true);
    world.backdrop.render(cam, { paleozoic: ev.scene === world.devonianScene ? 1.0 : 0.0 });
    renderer.render(ev.scene, cam);
  }

  const prevFwd = new THREE.Vector3();
  const prevPos = new THREE.Vector3();
  let hasPrev = false;
  let lastFrame = -999;

  function makePostOpts(ev, t, motionVec) {
    return {
      focusDist: ev.focusDist,
      aperture: ev.aperture,
      bloomStrength: ev.bloom,
      exposure: ev.exposure,
      time: t,
      vignette: ev.vignette,
      contrast: ev.contrast,
      grain: ev.grain,
      chromatic: ev.chromatic,
      motionVec,
      audioSub: ev.audioSub,
      audioTrans: ev.audioTrans,
      gtaoStrength: ev.gtaoStrength,
      waterWarp: ev.waterWarp,
      shockCenter: ev.shockCenter,
      shockRadius: ev.shockRadius,
      shockAmp: ev.shockAmp,
      flash: ev.flash,
      scopeCrop: 0.0,
    };
  }

  function render3DFrame(frame) {
    const shotIdx = shotIndexForFrame(frame);
    const t = frame / FPS;

    const evalA = evaluateShot(shotIdx, frame, camA);
    const curFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camA.quaternion);
    let motionVec = [0.0, 0.0];
    const isCut = SHOT_CUTS_V16.includes(frame) || lastFrame !== frame - 1;
    if (!isCut && hasPrev) {
      const dFwd = curFwd.clone().sub(prevFwd);
      const dPos = camA.position.clone().sub(prevPos);
      motionVec = [
        THREE.MathUtils.clamp((dFwd.x - dPos.x * 0.002) * -0.055, -0.0028, 0.0028),
        THREE.MathUtils.clamp((dFwd.y - dPos.y * 0.002) * 0.055, -0.0028, 0.0028),
      ];
    }
    prevFwd.copy(curFwd);
    prevPos.copy(camA.position);
    hasPrev = true;
    lastFrame = frame;

    renderEvalToRT(composer.rtA, camA, evalA);
    const postOpts = makePostOpts(evalA, t, motionVec);

    // Seamless loop: S10 rift implosion mist dissolves into S01 opening truck (f=876..899)
    if (frame >= 876) {
      const p = (frame - 876) / 23.0;
      const loopFrame = Math.max(0, frame - 899);
      const evalB = evaluateShot(0, loopFrame, camB);
      renderEvalToRT(composer.rtB, camB, evalB);
      const loopOpts = makePostOpts(evalB, loopFrame / FPS, [0, 0]);
      const blendOpts = {
        ...postOpts,
        focusDist: lerp(evalA.focusDist, evalB.focusDist, p),
        aperture: lerp(evalA.aperture, evalB.aperture, p),
        bloomStrength: lerp(evalA.bloom, evalB.bloom, p),
        exposure: lerp(evalA.exposure, evalB.exposure, p),
        vignette: lerp(evalA.vignette, evalB.vignette, p),
        time: p >= 1.0 ? 0.0 : t,
        motionVec: [motionVec[0] * (1.0 - p), motionVec[1] * (1.0 - p)],
        audioSub: lerp(evalA.audioSub, evalB.audioSub, p),
        audioTrans: lerp(evalA.audioTrans, evalB.audioTrans, p),
        shockAmp: lerp(evalA.shockAmp, evalB.shockAmp, p),
        shockCenter: p < 0.5 ? evalA.shockCenter : evalB.shockCenter,
        shockRadius: p < 0.5 ? evalA.shockRadius : evalB.shockRadius,
        flash: evalA.flash.map((v, i) => lerp(v, loopOpts.flash[i], p)),
      };
      composer.composePreRendered(camA, camB, { mode: 6, progress: p, flashTint: 0x2d3b66 }, blendOpts);
      return { shot: 'S10_LOOP', t, ...evalA };
    }

    composer.composePreRendered(camA, camB, null, postOpts);
    return { shot: evalA.sid, t, ...evalA };
  }

  return { render3DFrame, evaluateShot, camA, camB };
}
