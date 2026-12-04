/**
 * CAMBRIAN GENESIS — DIRECTOR v2 (`director_cambrian.js`)
 * 13-shot, 30.000 s (900f @ 30fps) cut locked to the voice-lock / V2 score.
 *
 *  S01   0– 40  IRIS COLD OPEN       macro on the shut oral cone, plates breathe open
 *  S02  40–100  DESCENT              free-fall dive through god rays, inertia roll
 *  S03 100–160  SILHOUETTE           slow-mo lateral track, backlit apex silhouette
 *  S04 160–235  APEX REVEAL          megalophobic low angle, contra-zoom on the braam
 *  S05 235–300  RAPTORIAL STRIKE     whip pan onto the feeding arm, whip-blow follow
 *  S06 300–365 24,240 LENSES         360° macro orbit of the compound eye
 *  S07 365–400  WAIT / VACUUM        dead-still breath before the drop
 *  S08 400–480  IRIS OPEN            dolly-zoom (vertigo) under the opening cone
 *  S09 480–545  SNAP                 bullet-time bite, impact flash + kick
 *  S10 545–620  THE SWARM            whip pan down, trilobites scatter, ground skim
 *  S11 620–710  FIVE EYES            orbit on Opabinia, Hallucigenia bokeh foreground
 *  S12 710–800  BURIAL               avalanche, sinking dynasty, crane to god view
 *  S13 800–900  BLACK STONE          top-down fossil slab ignition, end title
 *
 * Camera law: every move is integrated from a velocity profile so that no frame is a
 * hold — anticipation (2–4f) → contact on the transient → follow-through + settle.
 * Motion vectors for the optical pass are analytic (pose(f) − pose(f−1)), never random.
 */
import * as THREE from 'three';

export const FPS = 30;
export const TOTAL_FRAMES = 900;
export const DURATION = 30.0;

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeIn = (x) => x * x * x;

export const SHOTS = [
  { id: 'S01', f0: 0, name: 'IRIS COLD OPEN' },
  { id: 'S02', f0: 40, name: 'DESCENT' },
  { id: 'S03', f0: 100, name: 'SILHOUETTE' },
  { id: 'S04', f0: 160, name: 'APEX REVEAL' },
  { id: 'S05', f0: 235, name: 'RAPTORIAL STRIKE' },
  { id: 'S06', f0: 300, name: '24,240 LENSES' },
  { id: 'S07', f0: 365, name: 'WAIT / VACUUM' },
  { id: 'S08', f0: 400, name: 'IRIS OPEN' },
  { id: 'S09', f0: 480, name: 'SNAP' },
  { id: 'S10', f0: 545, name: 'THE SWARM' },
  { id: 'S11', f0: 620, name: 'FIVE EYES' },
  { id: 'S12', f0: 710, name: 'BURIAL' },
  { id: 'S13', f0: 800, name: 'BLACK STONE' },
];

export function shotAt(frame) {
  for (let i = SHOTS.length - 1; i >= 0; i--) {
    if (frame >= SHOTS[i].f0) {
      const s = SHOTS[i];
      const next = SHOTS[i + 1] ? SHOTS[i + 1].f0 : TOTAL_FRAMES;
      return { shot: s, index: i, p: clamp01((frame - s.f0) / Math.max(1, next - s.f0)), len: next - s.f0 };
    }
  }
  return { shot: SHOTS[0], index: 0, p: 0, len: 40 };
}

// Deterministic hand-held camera noise — seeded, identical across chunk restarts.
function handheld(t, seed) {
  return (
    Math.sin(t * 1.7 + seed * 2.1) * 0.5 +
    Math.sin(t * 3.3 + seed * 5.7) * 0.3 +
    Math.sin(t * 7.1 + seed * 11.3) * 0.2
  );
}

// ---------------------------------------------------------------------------
// CHOREOGRAPHY — the creature performance, frame-locked to the score.
// Pure function of frame: identical result in every worker and every re-run.
// ---------------------------------------------------------------------------
export function choreoAt(frame) {
  const t = frame / FPS;

  // --- Anomalocaris: hovers head-on for the macro block, lunges on the bite,
  //     then sinks into the shale for the burial.
  const lunge = smooth(16.05, 16.5, t) * (1 - smooth(17.2, 18.2, t));
  const sink = smooth(24.0, 26.6, t);
  const drift = Math.sin(t * 0.62) * 0.16 + Math.sin(t * 0.23 + 1.1) * 0.22;

  let ax = 0.15 + drift * 0.55;
  let ay = 4.62 + Math.sin(t * 0.86) * 0.13;
  let az = -5.05 + Math.sin(t * 0.44 + 0.6) * 0.30;
  let ry = 0.58 + Math.sin(t * 0.36) * 0.05;
  let rx = 0.02 + Math.sin(t * 0.7 + 2.0) * 0.02;
  let rz = Math.sin(t * 0.51) * 0.035;

  // Braam at 5.333: rear up toward the lens.
  const rear = smooth(5.20, 5.75, t) * (1 - smooth(7.40, 7.85, t));
  ay += rear * 0.42;
  rx -= rear * 0.30;
  az += rear * 0.55;

  // S03: cross the backlight, lateral pass.
  const pass = smooth(3.33, 5.33, t) * (1 - smooth(5.33, 5.60, t));
  ax += pass * 0.9;

  // S05: raptorial strike — head whips down, arms sweep.
  const strike = smooth(8.05, 8.30, t) * (1 - smooth(9.10, 9.90, t));
  rx += strike * 0.55;
  az += strike * 0.62;
  ay -= strike * 0.30;

  // S09: bite — a hard lunge toward camera, then recoil.
  az += lunge * 1.15;
  ay += lunge * 0.10;
  rx -= lunge * 0.12;

  // S12: sink to the sea floor.
  ay = lerp(ay, 1.15, sink);
  ax = lerp(ax, 1.65, sink);
  az = lerp(az, -4.40, sink);
  rz = lerp(rz, 0.42, sink);
  ry = lerp(ry, 1.25, sink);

  // --- Opabinia: probes the mud, drifts, then flees the avalanche.
  const oflee = smooth(24.2, 26.4, t);
  const opa = {
    p: [
      6.2 + Math.sin(t * 0.44) * 0.55 + oflee * 3.4,
      2.15 + Math.sin(t * 0.9) * 0.10 + oflee * 1.1,
      -15.6 + Math.cos(t * 0.37) * 0.8 + oflee * 4.0,
    ],
    ry: -1.05 + Math.sin(t * 0.42) * 0.16 + oflee * 0.8,
    rz: Math.sin(t * 0.66) * 0.06,
  };

  // --- Hallucigenia: walking the mud, spooked by the strike.
  const hstart = smooth(8.4, 9.2, t) * (1 - smooth(12.0, 13.6, t));
  const hal = {
    p: [11.0 - hstart * 1.6 + Math.sin(t * 0.3) * 0.25, 0.18, -14.6 + Math.cos(t * 0.27) * 0.4],
    ry: 0.66 + hstart * 0.5,
  };

  // --- Trilobites: graze, then scatter on the cut to S10 and again at S12.
  const scatter = smooth(18.2, 19.1, t) * 0.85 + 1.15 * smooth(23.7, 24.9, t);
  const triVisible = 1;

  // --- Oral iris (32 plates): the living camera shutter.
  let iris;
  if (t < 0.34) iris = 0.03 + Math.sin(t * 14.0) * 0.015;
  else if (t < 1.10) iris = lerp(0.02, 0.42, smooth(0.34, 1.05, t));
  else if (t < 1.333) iris = lerp(0.42, 0.26, smooth(1.10, 1.333, t));
  else if (t < 13.30) iris = 0.22 + Math.sin(t * 1.6) * 0.05;
  else if (t < 15.85) iris = lerp(0.16, 1.0, easeInOut(smooth(13.35, 15.85, t)));
  else if (t < 16.12) iris = lerp(1.0, 0.03, Math.pow(smooth(15.85, 16.12, t), 2.0));
  else if (t < 24.0) iris = 0.03 + Math.sin(t * 5.2) * 0.022 + 0.012;
  else iris = lerp(0.05, 0.02, smooth(24.0, 27.0, t));

  // --- Environment staging
  const burial = smooth(23.35, 25.9, t) * (1 - smooth(27.4, 28.4, t));
  const fossil = smooth(25.60, 27.30, t);
  const vacuum = smooth(12.15, 12.75, t) * (1 - smooth(13.30, 13.62, t));

  return {
    t,
    anom: { p: [ax, ay, az], ry, rx, rz, iris, lunge, strike, rear, sink },
    opa,
    hal,
    tri: { scatter, visible: triVisible > 0.5 },
    burial,
    fossil,
    vacuum,
    // Light staging: the world dims into the vacuum, then the iris floods it.
    dim: 1 - 0.72 * vacuum,
    haze: 1 - 0.55 * vacuum,
  };
}

function applyChoreo(world, c) {
  const a = world.anomalocaris;
  a.position.set(c.anom.p[0], c.anom.p[1], c.anom.p[2]);
  a.rotation.set(c.anom.rx, c.anom.ry, c.anom.rz);
  a.updateMatrixWorld(true);

  world.opabinia.position.set(c.opa.p[0], c.opa.p[1], c.opa.p[2]);
  world.opabinia.rotation.set(0, c.opa.ry, c.opa.rz);
  world.hallucigenia.position.set(c.hal.p[0], c.hal.p[1], c.hal.p[2]);
  world.hallucigenia.rotation.y = c.hal.ry;
  world.trilobites.visible = c.tri.visible;
}

// ---------------------------------------------------------------------------
export function createCambrianDirector(world, camera, lock) {
  const words = (lock && lock.words) || [];
  const lines = (lock && lock.lines) || [];
  const frameEnv = (lock && lock.frame_audio_env) || null;
  const impacts = (lock && lock.impacts) || [];
  const cuts = (lock && lock.shot_cuts) || SHOTS.slice(1).map((s) => s.f0);

  const eyeWorldA = new THREE.Vector3();
  const eyeWorldB = new THREE.Vector3();
  const oralWorld = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const prevCam = new THREE.Vector3();
  const prevLook = new THREE.Vector3();

  const anomalies = world.anomalocaris.userData;
  const cq = new THREE.Quaternion();

  // Impact proximity → shake / flash energy. 3-frame anticipation, 4-frame tail.
  function impactAt(frame) {
    let e = 0;
    let s = 0;
    for (const im of impacts) {
      const d = frame - im.f;
      if (d >= -3 && d <= 6) {
        const w = d < 0 ? 0.35 + 0.65 * smooth(-3, 0, d) : Math.exp(-d * 0.55);
        if (im.strength * w > e) {
          e = im.strength * w;
          s = im.strength;
        }
      }
    }
    return { energy: e, strength: s };
  }

  // Camera pose for a frame — the only place camera geometry is authored.
  function poseAt(frame, out) {
    const { shot, p, index } = shotAt(frame);
    const t = frame / FPS;
    const env = frameEnv ? frameEnv[Math.min(frameEnv.length - 1, frame)] : [0, 0];
    const sub = env ? env[0] : 0;
    const trans = env ? env[1] : 0;

    const c0 = choreoAt(frame);
    applyChoreo(world, c0);

    anomalies.eyes[1].getWorldPosition(eyeWorldA);
    anomalies.eyes[0].getWorldPosition(eyeWorldB);
    anomalies.oralRoot.getWorldPosition(oralWorld);
    cq.copy(world.anomalocaris.quaternion);
    const local = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(cq).add(world.anomalocaris.position);

    let fov = 46;
    let roll = 0;
    let focus = 20;
    let dofRange = 20;
    let maxBlur = 2.6;
    let bloom = 0.42;
    let exposure = 1.08;
    let shake = 0.0016;
    let warp = 1.0;

    const head = local(0, 0.34, 0.35);

    // ---------------- S01 · IRIS COLD OPEN (0–40) ----------------
    if (shot.id === 'S01') {
      // V3 hook: f0–1 black, f2–7 strike tease, iris move occupies f8–40 only
      const pS = clamp01((frame - 8) / 32);
      const d = easeInOut(pS);
      const breathe = 1 - 0.05 * smooth(0, 0.6, pS);
      const dist = lerp(6.6, 4.5, d) * breathe;
      const off = new THREE.Vector3(
        lerp(2.35, 1.55, d) + Math.sin(t * 1.9) * 0.03,
        lerp(0.55, 0.30, d),
        dist
      );
      camPos.copy(oralWorld).add(off.applyQuaternion(cq));
      lookTarget.copy(oralWorld).add(local(0, -0.02, 0.02).sub(world.anomalocaris.position).multiplyScalar(0.35));
      fov = lerp(30, 26, d);
      roll = lerp(-0.07, 0.02, d) + handheld(t, 2) * 0.004;
      focus = camPos.distanceTo(oralWorld);
      dofRange = lerp(0.9, 3.6, d);
      maxBlur = 3.4;
      bloom = 0.26 + sub * 0.18;
      exposure = lerp(0.92, 0.82, d);
      shake = lerp(0.0022, 0.0012, pS);
      warp = 0.85;
      out.shadowFocus.copy(world.anomalocaris.position);
      out.shadowHalf = 6.0;
    }

    // ---------------- S02 · DESCENT (40–100) ----------------
    if (shot.id === 'S02') {
      // free-fall: distance integration gives accelerating velocity into the cut
      const d = easeIn(p);
      const drop = Math.pow(d, 0.72);
      camPos.set(
        lerp(11.2, 3.55, drop) + Math.sin(t * 1.1) * 0.22,
        lerp(9.4, 5.85, drop) + Math.sin(t * 0.7) * 0.10,
        lerp(12.6, 4.55, drop)
      );
      lookTarget.set(lerp(4.6, 0.30, drop), lerp(4.4, 5.00, drop), lerp(-14.0, -5.6, drop));
      fov = lerp(56, 42, d);
      roll = lerp(-0.26, -0.05, d) + handheld(t, 5) * 0.006;
      focus = camPos.distanceTo(world.anomalocaris.position);
      dofRange = lerp(30, 12, d);
      maxBlur = lerp(3.8, 2.6, d);
      bloom = 0.32 + sub * 0.16;
      exposure = lerp(1.22, 1.02, d);
      shake = lerp(0.0060, 0.0022, d);
      warp = lerp(1.55, 1.0, d);
      out.shadowFocus.set(2.0, 8.0, -6.0);
      out.shadowHalf = 30;
    }

    // ---------------- S03 · SILHOUETTE (100–160) ----------------
    if (shot.id === 'S03') {
      const d = easeInOut(p);
      camPos.set(lerp(7.2, 4.05, d), lerp(3.95, 3.55, d), lerp(9.4, 7.15, d));
      lookTarget.set(lerp(1.2, 0.55, d), lerp(4.35, 4.55, d), lerp(-4.6, -4.9, d));
      fov = lerp(38, 33, d); // long lens flattens the pass — true silhouette
      roll = lerp(0.04, -0.03, d) + handheld(t, 11) * 0.003;
      focus = camPos.distanceTo(world.anomalocaris.position) * 0.96;
      dofRange = 9;
      maxBlur = 2.2;
      bloom = 0.34 + sub * 0.12;
      exposure = lerp(0.80, 0.86, d);
      shake = 0.0018;
      warp = 0.55; // time dilation
      out.shadowFocus.set(1.0, 4.4, -4.5);
      out.shadowHalf = 16;
    }

    // ---------------- S04 · APEX REVEAL (160–235) ----------------
    if (shot.id === 'S04') {
      const d = easeInOut(p);
      const vertigo = smooth(0.0, 1.0, p);
      camPos.set(lerp(2.75, 1.55, d), lerp(1.55, 1.15, d), lerp(4.10, 2.55, d));
      lookTarget.copy(head).lerp(oralWorld, 0.35);
      fov = lerp(33, 54, vertigo); // widen under the braam: subject grows, world breathes
      roll = lerp(0.075, 0.02, d) + handheld(t, 7) * 0.005;
      focus = camPos.distanceTo(head) * 0.94;
      dofRange = 11;
      maxBlur = 3.4;
      bloom = 0.36 + trans * 0.20;
      exposure = lerp(0.86, 0.98, d);
      shake = 0.0042;
      warp = 0.9;
      out.shadowFocus.copy(world.anomalocaris.position);
      out.shadowHalf = 10;
    }

    // ---------------- S05 · RAPTORIAL STRIKE (235–300) ----------------
    if (shot.id === 'S05') {
      // whip-pan that lands on the arm mid-swing, then settles — earned, not noise
      const whip = smooth(0.0, 0.30, p);
      const settle = smooth(0.30, 0.72, p);
      const arm = local(-0.62, 0.05, 0.55);
      const target = new THREE.Vector3().copy(head);
      const preLook = local(-1.9, 0.5, -0.6);
      lookTarget.copy(preLook).lerp(target, whip);
      camPos.set(
        lerp(-1.95, 0.42, whip) - settle * 0.18,
        lerp(4.05, 3.62, whip) + settle * 0.10,
        lerp(1.05, 2.55, whip) + settle * 0.55
      );
      // push onto the striking arm
      camPos.lerp(arm.clone().add(local(0, 0.15, 1.15)), settle * 0.45);
      fov = lerp(52, 34, whip) + settle * 3.0;
      roll = lerp(0.16, -0.05, whip) + handheld(t, 13) * 0.006;
      focus = camPos.distanceTo(arm) * 0.95;
      dofRange = 6.5;
      maxBlur = 5.2;
      bloom = 0.32 + trans * 0.22;
      exposure = 0.94;
      shake = lerp(0.010, 0.0045, whip);
      warp = lerp(1.45, 0.7, whip);
      out.shadowFocus.copy(world.anomalocaris.position);
      out.shadowHalf = 7.0;
    }

    // ---------------- S06 · 24,240 LENSES (300–365) ----------------
    if (shot.id === 'S06') {
      const d = easeInOut(p);
      const eye = eyeWorldA;
      const ang = lerp(-1.55, -0.62, d) + Math.sin(t * 1.2) * 0.02;
      const dist = lerp(3.40, 1.45, easeInOut(p));
      const dir = new THREE.Vector3(Math.sin(ang), 0.30 - d * 0.16, Math.cos(ang)).normalize();
      camPos.copy(eye).add(dir.multiplyScalar(dist).applyQuaternion(cq));
      lookTarget.copy(eye);
      fov = lerp(40, 30, d);
      roll = lerp(0.06, -0.07, d) + handheld(t, 17) * 0.002;
      focus = dist * 0.9;
      dofRange = lerp(1.6, 0.55, d);
      maxBlur = lerp(3.6, 5.4, d);
      bloom = 0.38 + sub * 0.22;
      exposure = lerp(0.92, 1.02, d);
      shake = 0.0012;
      warp = 0.8;
      out.shadowFocus.copy(world.anomalocaris.position);
      out.shadowHalf = 5.0;
    }

    // ---------------- S07 · WAIT / VACUUM (365–400) ----------------
    if (shot.id === 'S07') {
      // the only near-still shot in the film: a held breath, still drifting
      const d = smooth(0, 1, p);
      const eye = eyeWorldB;
      const dist = lerp(2.55, 2.15, d);
      const dir = new THREE.Vector3(-0.72, 0.30, 0.62).normalize();
      camPos.copy(eye).add(dir.multiplyScalar(dist).applyQuaternion(cq));
      lookTarget.copy(eye).add(local(0.0, -0.05, 0.0).sub(world.anomalocaris.position).multiplyScalar(0.2));
      fov = lerp(30, 28, d);
      roll = -0.02 + handheld(t, 19) * 0.0015;
      focus = dist * 0.92;
      dofRange = 1.6;
      maxBlur = 3.6;
      bloom = lerp(0.26, 0.18, d);
      exposure = lerp(0.86, 0.70, d);
      shake = 0.0006;
      warp = 0.35;
      out.shadowFocus.copy(world.anomalocaris.position);
      out.shadowHalf = 4.0;
    }

    // ---------------- S08 · IRIS OPEN (400–480) ----------------
    if (shot.id === 'S08') {
      const d = easeInOut(p);
      const crane = smooth(0.62, 1.0, p);
      const dist = lerp(1.05, 4.65, d);
      const off = new THREE.Vector3(
        lerp(0.05, -0.34, d),
        lerp(-0.55, -0.02, d) + Math.sin(t * 0.8) * 0.03 + crane * 0.35,
        dist
      ).applyQuaternion(cq);
      camPos.copy(oralWorld).add(off);
      lookTarget.copy(oralWorld).add(local(0, crane * 0.35, 0).sub(world.anomalocaris.position));
      fov = lerp(72, 24, d); // dolly-zoom: background compresses, plates bloom open
      roll = lerp(0.05, -0.10, d);
      focus = camPos.distanceTo(oralWorld) * 0.96;
      dofRange = lerp(2.4, 1.0, d);
      maxBlur = lerp(2.2, 4.8, d);
      bloom = 0.34 + trans * 0.30;
      exposure = lerp(0.80, 1.02, d);
      shake = lerp(0.0032, 0.0012, p);
      warp = 1.0;
      out.shadowFocus.copy(world.anomalocaris.position);
      out.shadowHalf = 8.0;
    }

    // ---------------- S09 · SNAP (480–545) ----------------
    if (shot.id === 'S09') {
      const bite = smooth(0.05, 0.22, p); // contact on the braam
      const kick = Math.exp(-Math.max(0, p - 0.22) * 9.0) * smooth(0.16, 0.24, p);
      const d = easeInOut(p);
      const dist = lerp(2.30, 1.35, d) - kick * 0.22;
      const off = new THREE.Vector3(
        lerp(-0.22, 0.16, d),
        lerp(-0.30, -0.46, d) + kick * 0.05,
        dist
      ).applyQuaternion(cq);
      camPos.copy(oralWorld).add(off);
      lookTarget.copy(oralWorld);
      fov = lerp(48, 29, d) + kick * 6.0;
      roll = lerp(-0.13, 0.09, d) + kick * 0.05;
      focus = dist * 0.94;
      dofRange = lerp(1.6, 0.85, d);
      maxBlur = 5.6;
      bloom = 0.32 + bite * 0.30 + kick * 0.24;
      exposure = 0.92 + kick * 0.55;
      shake = 0.010 + kick * 0.020;
      warp = lerp(0.28, 0.75, d); // bullet-time on the bite
      out.shadowFocus.copy(world.anomalocaris.position);
      out.shadowHalf = 6.0;
    }

    // ---------------- S10 · THE SWARM (545–620) ----------------
    if (shot.id === 'S10') {
      const whip = smooth(0.0, 0.26, p); // whip pan down from the mouth to the floor
      const d = easeInOut(p);
      const high = new THREE.Vector3(1.0, 2.6, -2.4);
      const floorCam = new THREE.Vector3(
        lerp(4.4, 7.4, d),
        0.62 + Math.sin(t * 2.2) * 0.03,
        lerp(-8.0, -10.6, d)
      );
      camPos.copy(high).lerp(floorCam, whip);
      const highLook = new THREE.Vector3(6.2, 1.8, -11.0);
      const floorLook = new THREE.Vector3(lerp(8.2, 11.2, d), 0.30, lerp(-13.0, -15.8, d));
      lookTarget.copy(highLook).lerp(floorLook, whip);
      fov = lerp(42, 41, d);
      roll = lerp(-0.20, 0.05, whip) + handheld(t, 23) * 0.006;
      focus = camPos.distanceTo(lookTarget) * 0.9;
      dofRange = 7.5;
      maxBlur = 3.4;
      bloom = 0.32 + sub * 0.14;
      exposure = lerp(1.20, 1.38, d);
      shake = lerp(0.006, 0.0034, whip);
      warp = lerp(1.5, 1.05, whip);
      out.shadowFocus.set(8.0, 0.8, -13.5);
      out.shadowHalf = 14;
    }

    // ---------------- S11 · FIVE EYES (620–710) ----------------
    if (shot.id === 'S11') {
      const d = easeInOut(p);
      const target = world.opabinia.position.clone().add(new THREE.Vector3(0, 0.55, 0.35));
      const ang = lerp(-1.45, -0.55, d);
      const rad = lerp(6.10, 4.30, d);
      camPos.set(
        target.x + Math.sin(ang) * rad,
        lerp(1.35, 2.25, d) + Math.sin(t * 1.1) * 0.04,
        target.z + Math.cos(ang) * rad
      );
      lookTarget.copy(target);
      fov = lerp(38, 31, d);
      roll = lerp(-0.05, 0.05, d) + handheld(t, 29) * 0.004;
      focus = camPos.distanceTo(target) * 0.92;
      dofRange = lerp(6.0, 3.4, d);
      maxBlur = 4.4;
      bloom = 0.34 + sub * 0.16;
      exposure = lerp(1.00, 0.94, d);
      shake = 0.0022;
      warp = 0.75;
      out.shadowFocus.copy(world.opabinia.position);
      out.shadowHalf = 8.0;
    }

    // ---------------- S12 · BURIAL (710–800) ----------------
    if (shot.id === 'S12') {
      const crane = easeInOut(smooth(0.10, 0.95, p));
      const rattle = Math.exp(-p * 3.0) * 0.06;
      camPos.set(
        lerp(3.35, 0.55, crane),
        lerp(1.35, 15.5, crane),
        lerp(-1.85, 5.2, crane)
      );
      camPos.x += Math.sin(t * 21.0) * rattle;
      camPos.y += Math.sin(t * 17.0) * rattle;
      lookTarget.set(lerp(1.4, 0.0, crane), lerp(1.6, 0.4, crane), lerp(-4.2, -4.0, crane));
      fov = lerp(46, 54, crane);
      roll = lerp(0.10, 0.0, crane) + handheld(t, 31) * 0.006;
      focus = lerp(2.4, 18.0, crane);
      dofRange = lerp(2.6, 34.0, crane);
      maxBlur = lerp(4.8, 2.4, crane);
      bloom = lerp(0.40, 0.26, crane);
      exposure = lerp(1.38, 1.12, crane);
      shake = lerp(0.0085, 0.0018, crane);
      warp = lerp(1.2, 0.9, p);
      out.shadowFocus.set(1.2, 1.6, -4.2);
      out.shadowHalf = lerp(7.0, 24.0, crane);
    }

    // ---------------- S13 · BLACK STONE (800–900) ----------------
    if (shot.id === 'S13') {
      const d = easeInOut(p);
      camPos.set(lerp(0.9, 0.15, d), lerp(9.2, 17.4, d), lerp(11.4, 15.2, d));
      lookTarget.set(lerp(0.2, 0.0, d), 1.62, lerp(-3.0, -2.2, d));
      // slow rotational drift so the slab reads as parallax, never a static plate
      const orbit = Math.sin(t * 0.35) * 0.35;
      camPos.x += orbit;
      camPos.z -= orbit * 0.4;
      fov = lerp(44, 39, d);
      roll = lerp(0.03, -0.015, d);
      focus = camPos.distanceTo(lookTarget);
      dofRange = 26;
      maxBlur = 2.0;
      bloom = 0.30 + sub * 0.12;
      exposure = lerp(1.10, 1.24, d);
      shake = 0.0010;
      warp = 0.9;
      out.shadowFocus.set(0, 1.6, -2.0);
      out.shadowHalf = 26;
    }

    // ---- V3 TONAL CONTOUR -------------------------------------------------
    // Exposure is expanded non-linearly so the film swings from true shadow to
    // blown-out assault instead of sitting in one 14-value band (V2 measured
    // 34–48 luma across all 13 shots). pow(1.55) spreads the authored values.
    const exposureAuthored = exposure; // staging lights must NOT be contoured twice
    // Pivot-linear expansion around 1.0: shadows go down, assaults go up, no global darkening.
    exposure = Math.min(2.0, Math.max(0.40, 1 + (exposure - 1) * 2.0));
    if (shot.id === 'S07') exposure *= 0.72;   // the vacuum must be almost unreadable
    if (shot.id === 'S12') exposure *= 0.86;   // burial falls into shadow
    if (shot.id === 'S13') exposure *= 0.96;
    if (shot.id === 'S04') exposure *= 1.10;   // apex reveal
    if (shot.id === 'S05') exposure *= 1.06;   // the strike
    if (shot.id === 'S09') exposure *= 1.22;   // the snap
    if (shot.id === 'S10') exposure *= 1.08;   // the swarm
    if (shot.id === 'S11') exposure *= 1.16;   // Opabinia orbit starts far

    // CamPos/lookTarget are set per shot; impulse shake is applied on top.
    out.cam.copy(camPos);
    out.look.copy(lookTarget);
    out.fov = fov;
    out.roll = roll;
    out.focus = focus;
    out.dofRange = dofRange;
    out.maxBlur = maxBlur;
    out.bloom = bloom;
    out.exposure = exposure;
    out.exposureAuthored = exposureAuthored;
    out.shake = shake;
    out.warp = warp;
    out.shotP = p;
    out.shotIndex = index;
    out.shot = shot;
    out.anchors = { eyeA: eyeWorldA.clone(), eyeB: eyeWorldB.clone(), oral: oralWorld.clone(), head: head.clone() };
    out.choreo = c0;
    out.shadowFocus = out.shadowFocus || new THREE.Vector3();
    return out;
  }

  const P0 = { cam: new THREE.Vector3(), look: new THREE.Vector3(), shadowFocus: new THREE.Vector3() };
  const P1 = { cam: new THREE.Vector3(), look: new THREE.Vector3(), shadowFocus: new THREE.Vector3() };

  // One gesture per cut — these tables are the edit's accent marks.
  const IMPACT_FRAMES = new Set([235, 480, 800]);
  const SMEAR_FRAMES = new Set([235, 236, 300, 301, 545, 546]);

  function evaluateFrame(frame) {
    const f = Math.max(0, Math.min(TOTAL_FRAMES - 1, frame));
    const t = f / FPS;

    // --- current pose (applies choreography to the world)
    poseAt(f, P0);

    // --- previous pose for analytic motion vectors (re-applies choreo at f−1)
    let vx = 0;
    let vy = 0;
    let vz = 0;
    let dx = 0;
    let dy = 0;
    if (f > 0) {
      poseAt(f - 1, P1);
      prevCam.copy(P1.cam);
      prevLook.copy(P1.look);
      // re-apply the current frame so the world is left in the right state
      poseAt(f, P0);
      vx = P0.cam.x - prevCam.x;
      vy = P0.cam.y - prevCam.y;
      vz = P0.cam.z - prevCam.z;
      dx = P0.look.x - prevLook.x;
      dy = P0.look.y - prevLook.y;
    }

    const c = P0.choreo;
    const imp = impactAt(f);
    const cutPulse = cuts.reduce((acc, cf) => {
      const d = f - cf;
      return d >= 0 && d <= 5 ? Math.max(acc, Math.exp(-d * 0.7)) : acc;
    }, 0);

    // Shake: base hand-held + impact impulse + cut kick.
    const shakeAmt = P0.shake * (1 + imp.energy * 2.4) + cutPulse * 0.0026;
    camPos.copy(P0.cam);
    camPos.x += handheld(t * 1.35, 3) * shakeAmt * 3.0;
    camPos.y += handheld(t * 1.7, 9) * shakeAmt * 2.4;
    camPos.z += handheld(t * 1.1, 17) * shakeAmt * 1.8;
    lookTarget.copy(P0.look);
    lookTarget.x += handheld(t * 0.8, 21) * shakeAmt * 2.2;
    lookTarget.y += handheld(t * 0.95, 27) * shakeAmt * 1.8;

    camera.position.copy(camPos);
    camera.fov = P0.fov + imp.energy * 1.1;
    camera.updateProjectionMatrix();
    camera.lookAt(lookTarget);
    camera.rotation.z = P0.roll + handheld(t * 0.6, 33) * shakeAmt * 0.9;
    camera.updateMatrixWorld(true);

    // Motion vector in UV units: world delta projected through the current FOV.
    const dist = Math.max(0.35, P0.focus);
    const proj = 0.5 / (Math.tan((camera.fov * Math.PI) / 360) * dist);
    const mvx = (vx + dx * 0.45) * proj * 0.155 * P0.warp;
    const mvy = (vy + dy * 0.45) * proj * 0.155 * P0.warp;
    const motionVec = new THREE.Vector2(
      THREE.MathUtils.clamp(mvx, -0.0135, 0.0135),
      THREE.MathUtils.clamp(mvy, -0.0135, 0.0135)
    );
    const zoomRate = 0.0;

    // Stage environment reactively
    world.burial.mat.uniforms.uProgress.value = c.burial;
    world.burial.mat.uniforms.uTime.value = t;
    world.burial.points.visible = c.burial > 0.002 && c.burial < 0.995;
    world.slab.group.visible = c.fossil > 0.02;
    world.slab.mat.uniforms.uReveal.value = 0.18 + c.fossil * 1.10;
    world.slab.mat.uniforms.uTime.value = t;
    world.slab.group.position.y = lerp(-2.2, 1.55, easeInOut(c.fossil));

    const buried = c.burial > 0.92;
    world.opabinia.visible = !buried;
    world.hallucigenia.visible = !buried;
    world.trilobites.visible = c.tri.visible && !buried;

    world.setStaging({
      dim: c.dim,
      haze: c.haze,
      iris: c.anom.iris,
      strike: c.anom.strike,
      lunge: c.anom.lunge,
      scatter: c.tri.scatter,
      exposure: P0.exposureAuthored,
      bloom: P0.bloom,
    });

    const env = frameEnv ? frameEnv[Math.min(frameEnv.length - 1, f)] : [0, 0];
    const { shot, p, index } = shotAt(f);

    // ---- V3 frame-scoped FX -------------------------------------------------
    // Grammar, one gesture per cut: 2f black → 6f money-shot tease → iris.
    // Impact frames invert a single plate; whips smear for 2f; the vacuum blinks
    // to black before the drop; the last 10f fall to black so the loop is seamless.
    const fadeToBlack = 1 - smooth(888, 899, f);
    const fx = {
      blackout: f <= 1 || (f >= 396 && f <= 399),
      tease: f >= 2 && f <= 7,
      teaseSource: 505,
      invert: IMPACT_FRAMES.has(f) ? 0.62 : 0.0,
      smear: SMEAR_FRAMES.has(f) ? 0.85 : SMEAR_FRAMES.has(f - 1) ? 0.42 : 0.0,
      fade: fadeToBlack,
    };

    return {
      frame: f,
      time: t,
      shot: shot.id,
      shotIndex: index,
      shotP: p,
      env,
      cutPulse,
      impact: imp,
      postParams: {
        focusDist: P0.focus,
        dofRange: P0.dofRange,
        maxBlur: P0.maxBlur * (1 + imp.energy * 0.45),
        bloomAmt: P0.bloom * 1.08,
        exposure: P0.exposure * 1.80 * (1 + imp.energy * 0.42) * fadeToBlack,
        motionVec,
        zoomRate,
        ca: 0.0016 + imp.energy * 0.0045,
        time: f >= TOTAL_FRAMES - 1 ? 0.0 : t,
      },
      world: { irisOpen: c.anom.iris, burial: c.burial, fossilReveal: c.fossil },
      shadowFocus: P0.shadowFocus.clone(),
      shadowHalf: P0.shadowHalf || 14,
      creaturePose: c,
      fx,
      hud: {
        shot: shot.id,
        name: shot.name,
        shotP: p,
        progress: t / DURATION,
        impact: imp.energy,
        cutPulse,
        flash: imp.energy * 0.55 + cutPulse * 0.18,
      },
    };
  }

  return { evaluateFrame, SHOTS, words, lines, poseAt: (f) => poseAt(f, { cam: new THREE.Vector3(), look: new THREE.Vector3(), shadowFocus: new THREE.Vector3() }) };
}

// =============================================================================
// KINETIC TYPOGRAPHY — the only ink on screen.
// Curated cards, not subtitles: each one lands on a musical event, masks up from
// the baseline, and compresses its tracking into place. No HUD furniture.
// =============================================================================
const SANS = 'Space Grotesk, sans-serif';

// t0/t1 in seconds · lines[].size in 1280-space · accent marks the one word that glows
const CARDS = [
  { t0: 0.24, t1: 1.05, align: 'center', y: 0.86, lines: [{ text: 'LOOK.', size: 74, track: 20, weight: 500, accent: true }] },
  { t0: 1.45, t1: 3.25, align: 'center', y: 0.845, lines: [
    { text: '508,000,000 YEARS AGO', size: 30, track: 7.5, weight: 500 },
    { text: 'EARTH BELONGED TO ALIENS', size: 15, track: 5.0, weight: 500, color: 'dim' } ] },
  { t0: 5.40, t1: 7.60, align: 'center', y: 0.86, lines: [
    { text: 'ANOMALOCARIS', size: 52, track: 11, weight: 500, accent: true },
    { text: "EARTH'S FIRST APEX PREDATOR", size: 14.5, track: 5.6, weight: 500, color: 'dim' } ] },
  { t0: 8.55, t1: 10.25, align: 'center', y: 0.875, lines: [{ text: 'RAPTOR CLAWS', size: 38, track: 9, weight: 400 }] },
  { t0: 11.10, t1: 13.00, align: 'center', y: 0.86, lines: [
    { text: '24,240 LENSES', size: 46, track: 10, weight: 500, accent: true },
    { text: 'ONE EYE', size: 15, track: 8.5, weight: 500, color: 'dim' } ] },
  { t0: 15.20, t1: 17.30, align: 'center', y: 0.86, lines: [
    { text: '32 PLATES', size: 50, track: 11, weight: 500, accent: true },
    { text: 'A LIVING CAMERA SHUTTER', size: 14.5, track: 5.4, weight: 500, color: 'dim' } ] },
  { t0: 20.90, t1: 23.30, align: 'center', y: 0.86, lines: [
    { text: 'FIVE EYES', size: 46, track: 10, weight: 500 },
    { text: 'OPABINIA · A CLAWED TRUNK', size: 14.5, track: 5.4, weight: 500, color: 'dim', accent: true } ] },
  { t0: 24.55, t1: 26.20, align: 'center', y: 0.87, lines: [{ text: 'VANISHED', size: 54, track: 16, weight: 500 }] },
  { t0: 27.00, t1: 28.05, align: 'center', y: 0.87, lines: [{ text: 'INTO BLACK STONE', size: 34, track: 8, weight: 400, color: 'dim' }] },
  { t0: 29.30, t1: 30.10, align: 'center', y: 0.87, lines: [{ text: 'GONE.', size: 48, track: 16, weight: 500, accent: true }] },
];

const smooth01 = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Draws one line with per-character tracking and a baseline mask reveal.
function typeLine(ctx, text, cx, cy, size, track, weight, color, alpha, reveal) {
  if (alpha <= 0.002 || reveal <= 0.002) return;
  const chars = Array.from(text);
  ctx.save();
  ctx.font = `${weight} ${size}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
  let x = cx - total * 0.5;
  ctx.beginPath();
  ctx.rect(cx - total * 0.5 - size, cy - size * 1.1, total + size * 2, size * 1.5 * reveal);
  ctx.clip();
  ctx.fillStyle = color;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x + widths[i] * 0.5, cy + (1 - reveal) * size * 0.55);
    x += widths[i] + track;
  }
  ctx.restore();
}

export function drawCambrianHud(ctx, state, words, opts = {}) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const s = W / 1280;
  if (!opts.preserve) ctx.clearRect(0, 0, W, H);
  if (opts.clean) return;

  const t = state.time;

  // ---------- impact light: a single frame of bloom, no graphics ----------
  const flash = state.hud ? state.hud.flash : 0;
  if (flash > 0.02) {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.46, 0, W * 0.5, H * 0.46, W * 0.7);
    g.addColorStop(0, `rgba(226,246,255,${0.085 * flash})`);
    g.addColorStop(0.6, `rgba(120,190,220,${0.04 * flash})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ---------- kinetic cards ----------
  for (const card of CARDS) {
    if (t < card.t0 - 0.02 || t > card.t1 + 0.22) continue;
    const inP = smooth01(card.t0, card.t0 + 0.30, t);
    const outP = 1 - smooth01(card.t1, card.t1 + 0.22, t);
    const alpha = inP * outP;
    let y = H * card.y;
    const n = card.lines.length;
    y -= (n - 1) * 26 * s;
    for (let i = 0; i < n; i++) {
      const ln = card.lines[i];
      const delay = i * 0.10;
      const li = smooth01(card.t0 + delay, card.t0 + delay + 0.30, t);
      const la = alpha * (i === 0 ? 1 : li);
      const size = ln.size * s;
      const track = (ln.track * (1 + (1 - li) * 1.6)) * s;
      let color = 'rgba(238,250,255,0.96)';
      if (ln.color === 'dim') color = 'rgba(186,220,236,0.80)';
      if (ln.accent) color = 'rgba(255,206,138,0.98)';
      ctx.save();
      ctx.globalAlpha = la;
      if (ln.accent) {
        ctx.shadowColor = 'rgba(255,168,64,0.55)';
        ctx.shadowBlur = 22 * s;
      } else {
        ctx.shadowColor = 'rgba(2,10,16,0.9)';
        ctx.shadowBlur = 14 * s;
      }
      typeLine(ctx, ln.text, W * 0.5, y, size, track, ln.weight, color, la, li);
      ctx.restore();
      y += size * 1.42 + 6 * s;
    }
  }

  // ---------- end title ----------
  const endIn = smooth01(28.15, 29.05, t);
  if (endIn > 0.002) {
    ctx.save();
    ctx.globalAlpha = endIn;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = W * 0.5;
    const cy = H * 0.40;
    const spread = 1 + (1 - endIn) * 0.5;
    ctx.font = `300 ${64 * s}px ${SANS}`;
    ctx.letterSpacing = `${13 * spread * s}px`;
    ctx.fillStyle = 'rgba(3,12,18,0.55)';
    ctx.fillText('CAMBRIAN GENESIS', cx, cy + 3 * s);
    ctx.fillStyle = '#eefaff';
    ctx.shadowColor = 'rgba(120,215,255,0.40)';
    ctx.shadowBlur = 24 * s;
    ctx.fillText('CAMBRIAN GENESIS', cx, cy);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = endIn * smooth01(28.55, 29.15, t);
    ctx.letterSpacing = `${4.4 * s}px`;
    ctx.font = `500 ${11.5 * s}px ${SANS}`;
    ctx.fillStyle = 'rgba(190,222,238,0.72)';
    ctx.fillText('THE DYNASTY THAT BUILT US', cx, cy + 52 * s);
    ctx.restore();
  }
}

// kept for page compatibility — the instrument overlay is gone by design
export function drawEyeInstrument() {}
