import * as THREE from 'three';
import {
  CinematicCurves,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  evalSpeedRampDive,
} from '/tools/monarch-v6-imax-sdk/core/singularity_v14_cinema_sdk.js';
import {
  drawGodV2SpatialCallout,
  drawGodV2KineticTypography,
  drawGodV2PosterCover,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js';
import {
  FPS,
  TOTAL_FRAMES,
} from './film_dopamine_world_v16.js';

export const SHOT_TEMPLATES = [
  { id: 'S01_SKULL_MACRO_HOOK',       f0: 0,   f1: 111,  setId: 'SET_SKULL_VAULT',   fov: 38, aperture: 0.0019, breathe: 0.0040 },
  { id: 'S02_VOID_PULLBACK_REVEAL',   f0: 111, f1: 176,  setId: 'SET_VOID_ARENA',    fov: 40, aperture: 0.0018, breathe: 0.0020 },
  { id: 'S03_FACE_PHONE_GLOW',        f0: 176, f1: 260,  setId: 'SET_VOID_ARENA',    fov: 30, aperture: 0.0030, breathe: 0.0025 },
  { id: 'S04_SOCKET_PORTAL_DIVE',     f0: 260, f1: 312,  setId: 'SET_SKULL_VAULT',   fov: 44, aperture: 0.0016, breathe: 0.0030 },
  { id: 'S05_RIVER_RIBBONS_MECHANISM',f0: 312, f1: 385,  setId: 'SET_SKULL_VAULT',   fov: 42, aperture: 0.0018, breathe: 0.0042 },
  { id: 'S06_WRIST_LINK_SNAP',        f0: 385, f1: 441,  setId: 'SET_VOID_ARENA',    fov: 32, aperture: 0.0028, breathe: 0.0022 },
  { id: 'S07_CHAIN_TALLY_SPAN',       f0: 441, f1: 529,  setId: 'SET_VOID_ARENA',    fov: 38, aperture: 0.0020, breathe: 0.0038 },
  { id: 'S08_DOSSIER_RING_ORBIT',     f0: 529, f1: 583,  setId: 'SET_DOSSIER_RING',  fov: 40, aperture: 0.0018, breathe: 0.0040 },
  { id: 'S09_MASTER_TOTAL_CARD',      f0: 583, f1: 663,  setId: 'SET_DOSSIER_RING',  fov: 34, aperture: 0.0024, breathe: 0.0015 },
  { id: 'S10_BREACHING_FLOOD',        f0: 663, f1: 743,  setId: 'SET_SKULL_VAULT',   fov: 42, aperture: 0.0017, breathe: 0.0015 },
  { id: 'S11_VERTIGO_DOLLY_STRETCH',  f0: 743, f1: 838,  setId: 'SET_VOID_ARENA',    fov: 32, aperture: 0.0022, breathe: 0.0048 },
  { id: 'S12_VACUUM_FINAL_LINK',      f0: 838, f1: 862,  setId: 'SET_VOID_ARENA',    fov: 30, aperture: 0.0030, breathe: 0.0000 },
  { id: 'S13_RUPTURE_BULLET_TIME',    f0: 862, f1: 927,  setId: 'SET_VOID_ARENA',    fov: 50, aperture: 0.0016, breathe: 0.0020 }, // V16: wide enough to hold the shard dome
  { id: 'S14_DAWN_STANDING_FREE',     f0: 927, f1: 989,  setId: 'SET_DAWN_RETURN',   fov: 38, aperture: 0.0020, breathe: 0.0035 },
  { id: 'S15_GOLDEN_LOOP_RETURN',     f0: 989, f1: 1140, setId: 'SET_DAWN_RETURN',   fov: 40, aperture: 0.0018, breathe: 0.0030 },
];

export function buildShotsAndSeams(voiceLock = null) {
  const shots = SHOT_TEMPLATES.map((tpl, idx) => {
    const vlShot = voiceLock && voiceLock.shots && voiceLock.shots[idx];
    return {
      ...tpl,
      f0: vlShot ? vlShot.f0 : tpl.f0,
      f1: vlShot ? vlShot.f1 : tpl.f1,
    };
  });

  // Dual-FBO shader seams: V14 Mode 7 Z-Portal (dive + 75% catharsis), Mode 8 Film-Burn (dawn)
  const seams = [
    { cutFrame: shots[3].f0,  halfSpan: 6, mode: 7, outIdx: 2,  inIdx: 3,  flashTint: 0x7fd4ff },
    { cutFrame: shots[4].f0,  halfSpan: 5, mode: 2, outIdx: 3,  inIdx: 4,  zoomSign: 1.0 },
    { cutFrame: shots[7].f0,  halfSpan: 5, mode: 3, outIdx: 6,  inIdx: 7 },
    { cutFrame: shots[9].f0,  halfSpan: 4, mode: 5, outIdx: 8,  inIdx: 9 },
    { cutFrame: shots[11].f0, halfSpan: 5, mode: 4, outIdx: 10, inIdx: 11 },
    { cutFrame: shots[12].f0, halfSpan: 6, mode: 7, outIdx: 11, inIdx: 12, flashTint: 0xeaf7ff },
    { cutFrame: shots[13].f0, halfSpan: 7, mode: 8, outIdx: 12, inIdx: 13, flashTint: 0xffb45e },
  ];

  return { shots, seams };
}

export function findShotIndex(shots, frame, totalFrames = TOTAL_FRAMES) {
  const f = THREE.MathUtils.clamp(frame, 0, totalFrames - 1);
  for (let i = 0; i < shots.length; i++) {
    if (f >= shots[i].f0 && f < shots[i].f1) return i;
  }
  return shots.length - 1;
}

const S01_F0_POS = new THREE.Vector3(-0.88, 3.60, -0.70);
const S01_F0_LOOK = new THREE.Vector3(-0.60, 3.05, -3.95);

export function computeShotCamera(shots, shotIdx, frame, impacts = [], totalFrames = TOTAL_FRAMES) {
  const shot = shots[shotIdx];
  const u = THREE.MathUtils.clamp((frame - shot.f0) / Math.max(1, shot.f1 - shot.f0 - 1), 0, 1);

  const basePos = new THREE.Vector3();
  const baseLook = new THREE.Vector3();
  const focusTarget = new THREE.Vector3();
  let fov = shot.fov;
  let rollDeg = 0.0;

  switch (shot.id) {
    case 'S01_SKULL_MACRO_HOOK': {
      // V16: probe_macro_glide + dutch_unease (roll dies at both ends to protect the loop seam)
      const e = CinematicCurves.outOfCut(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.88, -0.72, e),
        THREE.MathUtils.lerp(3.60, 3.48, e),
        THREE.MathUtils.lerp(-0.70, -1.25, e)
      );
      baseLook.set(
        THREE.MathUtils.lerp(-0.60, -0.52, e),
        THREE.MathUtils.lerp(3.05, 2.98, e),
        -3.95
      );
      focusTarget.copy(baseLook);
      rollDeg = Math.sin(u * Math.PI) * 2.5;
      break;
    }
    case 'S02_VOID_PULLBACK_REVEAL': {
      // V16: locked God's-eye tableau (scan rings animate inside the still frame)
      basePos.set(0.10, 4.60, 0.75);
      baseLook.set(0.05, 0.70, 0.60);
      focusTarget.set(0.05, 0.70, 0.60);
      break;
    }
    case 'S03_FACE_PHONE_GLOW': {
      // V16: lateral truck pass across the witness profile
      const e = CinematicCurves.arrive(u);
      basePos.set(
        THREE.MathUtils.lerp(0.95, -0.35, e),
        THREE.MathUtils.lerp(1.18, 1.16, e),
        THREE.MathUtils.lerp(1.95, 1.85, e)
      );
      baseLook.set(0.0, 1.12, 0.30);
      focusTarget.set(0.0, 1.12, 0.30);
      break;
    }
    case 'S04_SOCKET_PORTAL_DIVE': {
      const r = evalSpeedRampDive(u, { rampStart: 0.55, rampEnd: 0.92, crawlShare: 0.10 });
      basePos.set(
        THREE.MathUtils.lerp(-0.86, 0.88, r),
        THREE.MathUtils.lerp(3.55, 3.52, r),
        THREE.MathUtils.lerp(-1.05, -2.65, r)
      );
      baseLook.set(THREE.MathUtils.lerp(-0.88, 0.88, r), 3.52, -3.98);
      focusTarget.set(THREE.MathUtils.lerp(-0.88, 0.88, r), 3.52, -3.98);
      fov = 44 + r * 8.0;
      break;
    }
    case 'S05_RIVER_RIBBONS_MECHANISM': {
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(1.30, 0.90, e),
        THREE.MathUtils.lerp(1.30, 1.05, e),
        THREE.MathUtils.lerp(-1.20, -0.90, e)
      );
      baseLook.set(0.85, THREE.MathUtils.lerp(2.30, 1.90, e), -3.20);
      focusTarget.set(0.85, 2.10, -3.20);
      break;
    }
    case 'S06_WRIST_LINK_SNAP': {
      const e = CinematicCurves.outOfCut(u);
      basePos.set(
        THREE.MathUtils.lerp(1.00, 0.92, e),
        THREE.MathUtils.lerp(1.68, 1.58, e),
        THREE.MathUtils.lerp(1.15, 0.85, e)
      );
      baseLook.set(0.62, 1.50, 0.55);
      focusTarget.set(0.62, 1.50, 0.55);
      break;
    }
    case 'S07_CHAIN_TALLY_SPAN': {
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(1.30, 0.10, e),
        THREE.MathUtils.lerp(1.50, 2.25, e),
        THREE.MathUtils.lerp(1.60, 1.95, e)
      );
      baseLook.set(0.60, 1.30, 0.55);
      focusTarget.set(0.60, 1.30, 0.55);
      break;
    }
    case 'S08_DOSSIER_RING_ORBIT': {
      const e = CinematicCurves.inShot(u);
      const ang = THREE.MathUtils.lerp(-0.50, 0.50, e);
      basePos.set(Math.sin(ang) * 3.20, 1.90, -0.40 + Math.cos(ang) * 3.20);
      baseLook.set(0.0, 1.45, -0.40);
      focusTarget.set(0.0, 1.45, -0.40);
      break;
    }
    case 'S09_MASTER_TOTAL_CARD': {
      // V16: locked-off CU (focus racks tally->stamp inside the still frame)
      basePos.set(0.42, 1.77, 1.12);
      baseLook.set(0.0, 1.72, -1.85);
      focusTarget.set(0.0, 1.72, -1.85);
      break;
    }
    case 'S10_BREACHING_FLOOD': {
      // V16: locked worm-level frame; the flood rushes the lens
      basePos.set(1.35, 0.55, -0.90);
      baseLook.set(0.80, 2.20, -3.40);
      focusTarget.set(0.80, 2.10, -3.35);
      break;
    }
    case 'S11_VERTIGO_DOLLY_STRETCH': {
      // The single contract dolly-zoom: push in while widening FOV (trombone stretch)
      const e = CinematicCurves.inShot(u);
      basePos.set(0.0, 1.25, THREE.MathUtils.lerp(3.40, 2.20, e));
      baseLook.set(0.0, 1.10, 0.10);
      focusTarget.set(0.0, 1.10, 0.10);
      fov = THREE.MathUtils.lerp(32, 52, e);
      rollDeg = Math.sin(u * Math.PI) * 1.5;
      break;
    }
    case 'S12_VACUUM_FINAL_LINK': {
      // V16: frozen tableau from a low heroic angle - wide enough for link + shaft + witness + dust
      basePos.set(1.45, 1.10, 1.75);
      baseLook.set(0.62, 1.00, 0.47);
      focusTarget.set(0.62, 1.00, 0.47);
      break;
    }
    case 'S13_RUPTURE_BULLET_TIME': {
      // V16: leveled wide on the shard dome - eruption flies UP, so the lens meets it, not the slab
      basePos.set(0.05, 1.20, 3.60);
      baseLook.set(0.05, 1.15, 0.60);
      focusTarget.set(0.05, 1.15, 0.60);
      break;
    }
    case 'S14_DAWN_STANDING_FREE': {
      // V16: dawn crane rise
      const e = CinematicCurves.arrive(u);
      basePos.set(THREE.MathUtils.lerp(0.0, 0.35, e), THREE.MathUtils.lerp(0.75, 1.70, e), THREE.MathUtils.lerp(3.40, 3.00, e));
      baseLook.set(0.0, 1.40, 1.60);
      focusTarget.set(0.0, 1.40, 1.60);
      break;
    }
    case 'S15_GOLDEN_LOOP_RETURN': {
      // Dawn crane that whip-pans into the exact S01 frame-0 anchor: the loop resets
      const ec = CinematicCurves.inShot(Math.min(u / 0.72, 1.0));
      const cranePos = new THREE.Vector3(
        THREE.MathUtils.lerp(-0.30, 0.20, ec),
        THREE.MathUtils.lerp(1.00, 2.20, ec),
        THREE.MathUtils.lerp(2.60, 4.20, ec)
      );
      const craneLook = new THREE.Vector3(
        THREE.MathUtils.lerp(-0.20, 0.30, ec),
        THREE.MathUtils.lerp(1.20, 2.00, ec),
        THREE.MathUtils.lerp(1.00, -2.00, ec)
      );
      const w = THREE.MathUtils.smoothstep(u, 0.72, 1.0);
      const we = w * w * (3.0 - 2.0 * w);
      basePos.copy(cranePos).lerp(S01_F0_POS, we);
      baseLook.copy(craneLook).lerp(S01_F0_LOOK, we);
      focusTarget.copy(baseLook);
      fov = THREE.MathUtils.lerp(40, 38, we);
      break;
    }
    default: {
      basePos.set(0.0, 1.50, 4.00);
      baseLook.set(0.0, 1.20, 0.00);
      focusTarget.set(0.0, 1.20, 0.00);
      break;
    }
  }

  // Deterministic impact shake (rupture slam + chain blast + vacuum entry thump)
  let shakeX = 0, shakeY = 0, shakeRoll = 0;
  for (const im of impacts) {
    const df = frame - im.frame;
    if (df >= 0 && df < im.durationFrames) {
      const k = im.amp * Math.exp(-im.decay * df);
      shakeX += k * 0.05 * Math.sin(df * 1.93 + im.frame);
      shakeY += k * 0.04 * Math.sin(df * 2.41 + im.frame * 0.7);
      shakeRoll += k * 0.012 * Math.sin(df * 1.31);
    }
  }
  basePos.x += shakeX;
  basePos.y += shakeY;

  // Handheld breathe (dies inside the loop window so the seam stays clean)
  const inLoopWindow = (frame === 0 || frame >= totalFrames - 34);
  const br = inLoopWindow ? 0.0 : shot.breathe;
  const tSec = frame / FPS;
  basePos.x += Math.sin(tSec * 0.9) * br * 0.35;
  basePos.y += Math.sin(tSec * 1.3 + 1.7) * br * 0.30;

  return {
    pos: basePos,
    look: baseLook,
    fov,
    focusDist: basePos.distanceTo(focusTarget),
    aperture: shot.aperture,
    rollRad: THREE.MathUtils.degToRad(rollDeg) + shakeRoll,
    shot,
  };
}

export function configure3DBackgroundMonument(title3D, shotId, frame, activeCam, lookVec, hideTitle = false) {
  if (!title3D || !title3D.mesh) return;
  const inLoopWindow = (frame === 0 || frame >= TOTAL_FRAMES - 34);
  const sid = inLoopWindow ? 'S01_SKULL_MACRO_HOOK' : shotId;
  if (hideTitle || sid === 'S12_VACUUM_FINAL_LINK' || sid === 'S03_FACE_PHONE_GLOW' || sid === 'S06_WRIST_LINK_SNAP' || sid === 'S09_MASTER_TOTAL_CARD' || sid === 'S07_CHAIN_TALLY_SPAN' || sid === 'S13_RUPTURE_BULLET_TIME') { // V16: single monumental RUKO (3D echo removed)
    title3D.mesh.visible = false;
    return;
  }
  let text = 'DOPAMINE';
  let sub = 'KA JAAL';
  let accent = '#46C8FF';
  if (sid === 'S04_SOCKET_PORTAL_DIVE' || sid === 'S05_RIVER_RIBBONS_MECHANISM') {
    text = 'HAR SWIPE'; sub = 'EK QATRA'; accent = '#46C8FF';
  } else if (sid === 'S06_WRIST_LINK_SNAP' || sid === 'S07_CHAIN_TALLY_SPAN') {
    text = 'ZANJEER'; sub = 'MAZBOOT HO RAHI HAI'; accent = '#FF6B6B';
  } else if (sid === 'S08_DOSSIER_RING_ORBIT' || sid === 'S09_MASTER_TOTAL_CARD') {
    text = 'QEEMAT'; sub = 'VASOOL HO CHUKI'; accent = '#FFB703';
  } else if (sid === 'S10_BREACHING_FLOOD' || sid === 'S11_VERTIGO_DOLLY_STRETCH') {
    text = 'DABAO'; sub = 'BARH RAHA HAI'; accent = '#FF4D6D';
  } else if (sid === 'S13_RUPTURE_BULLET_TIME') {
    text = 'RUKO'; sub = ''; accent = '#EAF7FF';
  } else if (sid === 'S14_DAWN_STANDING_FREE' || sid === 'S15_GOLDEN_LOOP_RETURN') {
    text = 'SUBAH'; sub = 'INTEZAAR KAR RAHI HAI'; accent = '#FFB45E';
  }
  title3D.setText(text, sub, '#EEF5FF', accent);
  title3D.mesh.visible = true;
  const back = new THREE.Vector3().copy(lookVec).sub(activeCam.position).normalize();
  title3D.mesh.position.copy(lookVec).addScaledVector(back, 8.0);
  title3D.mesh.position.y += 1.4;
  title3D.mesh.lookAt(activeCam.position);
}

export function buildDopamineKineticBeats(wordTokens) {
  const W_SETUP = { font: 'sans', weight: 800, size: 50, color: '#F8FAFC' };
  const W_GOLD  = { font: 'display', size: 78, color: '#FFB703', glow: '#FFB703', hero: true, fx: 'CHROMATIC' };
  const W_CYAN  = { font: 'serifItalic', size: 66, color: '#7DD3FC', glow: '#38BDF8', hero: true };
  const W_CRUSH = { font: 'sansItalic', size: 68, color: '#FF4D6D', glow: '#FF4D6D', hero: true, fx: 'CRUSH' };
  const W_RUKO  = { font: 'display', size: 168, /* V16 monumental */ color: '#EAF7FF', glow: '#46C8FF', hero: true, fx: 'CHROMATIC' };

  const tok = (idx, style = W_SETUP) => ({
    text: wordTokens[idx].w,
    t0: wordTokens[idx].t0,
    t1: wordTokens[idx].t1,
    style,
  });

  const makeBeat = (rows, yNorm = 0.79) => {
    const flat = rows.flat();
    return { t0: flat[0].t0, t1: flat[flat.length - 1].t1, yNorm, lineGap: 84, lines: rows };
  };

  const beats = [
    makeBeat([
      [tok(0), tok(1), tok(2, W_CYAN), tok(3), tok(4), tok(5)],
      [tok(6), tok(7), tok(8), tok(9), tok(10)],
      [tok(11), tok(12, W_GOLD), tok(13), tok(14)],
    ], 0.79),
    makeBeat([
      [tok(15), tok(16), tok(17), tok(18), tok(19, W_CRUSH), tok(20)],
      [tok(21), tok(22), tok(23), tok(24), tok(25, W_GOLD), tok(26)],
    ], 0.79),
    makeBeat([
      [tok(27), tok(28), tok(29), tok(30, W_CYAN), tok(31), tok(32), tok(33, W_GOLD)],
      [tok(34), tok(35), tok(36), tok(37), tok(38), tok(39)],
    ], 0.79),
    makeBeat([
      [tok(40, W_GOLD), tok(41, W_GOLD), tok(42, W_GOLD), tok(43, W_GOLD), tok(44, W_GOLD), tok(45, W_GOLD)],
      [tok(46, W_CRUSH), tok(47), tok(48), tok(49), tok(50)],
    ], 0.79),
    makeBeat([
      [tok(51), tok(52), tok(53, W_GOLD), tok(54)],
      [tok(55), tok(56), tok(57), tok(58), tok(59, W_CRUSH)],
      [tok(60), tok(61), tok(62), tok(63)],
    ], 0.79),
    makeBeat([
      [tok(64, W_CRUSH), tok(65), tok(66), tok(67)],
      [tok(68), tok(69), tok(70)],
      [tok(71), tok(72), tok(73, W_CYAN), tok(74, W_GOLD), tok(75)],
    ], 0.79),
    {
      t0: wordTokens[76].t0 - 0.05, t1: wordTokens[76].t1 + 0.90, yNorm: 0.42, lineGap: 120,
      lines: [[{ text: wordTokens[76].w, t0: wordTokens[76].t0, t1: wordTokens[76].t1 + 0.90, style: W_RUKO }]],
    },
    makeBeat([
      [tok(77), tok(78), tok(79)],
      [tok(80), tok(81), tok(82, W_CYAN), tok(83)],
      [tok(84, W_GOLD), tok(85), tok(86), tok(87), tok(88), tok(89)],
    ], 0.77),
  ];

  for (let i = 0; i < beats.length - 1; i++) {
    if (beats[i].t1 + 0.16 > beats[i + 1].t0 - 0.03) {
      beats[i].t1 = beats[i + 1].t0 - 0.195;
    }
  }
  return beats;
}

export function createDopamineDirectorV16(renderer, world, composer, camera, voiceLock, W = 1080, H = 1920) {
  const totalF = voiceLock && voiceLock.total_frames ? voiceLock.total_frames : TOTAL_FRAMES;
  const { shots, seams } = buildShotsAndSeams(voiceLock);
  const beats = buildDopamineKineticBeats(voiceLock.word_tokens);
  const camAux = camera.clone();
  const prevCamPos = new THREE.Vector3(-0.88, 3.60, -0.70);
  let lastFrame = -999;

  const ruptureF = voiceLock.rupture_f || 862;
  const vacF = voiceLock.vacuum_window_s ? Math.round(voiceLock.vacuum_window_s[0] * FPS) : 854;
  const cameraImpacts = [
    { frame: vacF, amp: 0.35, decay: 0.30, durationFrames: 10 },
    { frame: ruptureF, amp: 0.95, decay: 0.19, durationFrames: 24 },
    { frame: ruptureF + 8, amp: 0.50, decay: 0.22, durationFrames: 16 },
  ];

  const CHAIN_ANCHOR = new THREE.Vector3(0.62, 1.45, 0.55);
  const MASTER_CARD_ANCHOR = new THREE.Vector3(0.0, 1.72, -1.85);

  function baseComposeOpts(primaryCamCfg, tSec, audioSub, audioTrans, motionVec, f) {
    const isDawn = primaryCamCfg.shot.id === 'S14_DAWN_STANDING_FREE' || primaryCamCfg.shot.id === 'S15_GOLDEN_LOOP_RETURN';
    return {
      gtaoStrength: 0.46,
      focusDist: primaryCamCfg.focusDist,
      aperture: primaryCamCfg.aperture,
      bloomStrength: 0.30, // V16: bloom discipline (no white washout)
      exposure: 1.02,
      time: f >= totalF - 34 ? 0.0 : tSec,
      vignette: 0.30,
      grain: 0.022, // V16: film-density grain (luma-weighted by cine grade)
      grade: 1.0, // V16: cine finish ON (V15 omits → pixel-identical legacy)
      chromatic: 0.0020,
      motionVec,
      audioSub,
      audioTrans,
      rainAmount: 0.0,
      warmMemoryMix: (isDawn && !(f === 0 || f >= totalF - 34)) ? 0.55 : 0.0,
      scopeCrop: 0.0,
    };
  }

  function renderShotIntoTarget(targetRT, shotIdx, frame, tSec, activeCam, hideTitle3D = false) {
    const camCfg = computeShotCamera(shots, shotIdx, frame, cameraImpacts, totalF);
    activeCam.fov = camCfg.fov;
    activeCam.near = 0.12;
    activeCam.far = 42.0;
    activeCam.up.set(0, 1, 0);
    activeCam.position.copy(camCfg.pos);
    activeCam.lookAt(camCfg.look);
    if (Math.abs(camCfg.rollRad) > 1e-5) {
      activeCam.rotateZ(camCfg.rollRad);
    }
    activeCam.updateProjectionMatrix();
    activeCam.updateMatrixWorld(true);

    world.activateSet(camCfg.shot.setId, {
      frame,
      tSec,
      shotId: camCfg.shot.id,
      camPos: activeCam.position,
    });
    configure3DBackgroundMonument(world.title3D, camCfg.shot.id, frame, activeCam, camCfg.look, hideTitle3D);
    world.title3D.mat.uniforms.uNear.value = activeCam.near;
    world.title3D.mat.uniforms.uFar.value = activeCam.far;
    world.title3D.mat.uniforms.uResolution.value.set(W, H);

    world.updateShadowPass(camCfg.look);

    renderer.setRenderTarget(targetRT);
    renderer.clear(true, true, true);
    renderer.render(world.scene, activeCam);
    renderer.setRenderTarget(null);
    return camCfg;
  }

  function trackMotion(primaryCamCfg, f) {
    const motionVec = [0.0, 0.0];
    if (lastFrame === f - 1 && f < totalF - 2) {
      motionVec[0] = THREE.MathUtils.clamp((primaryCamCfg.pos.x - prevCamPos.x) * 0.14, -0.022, 0.022);
      motionVec[1] = THREE.MathUtils.clamp((primaryCamCfg.pos.y - prevCamPos.y) * 0.10, -0.018, 0.018);
    }
    prevCamPos.copy(primaryCamCfg.pos);
    lastFrame = f;
    return motionVec;
  }

  function render3DFrame(frameIndex, opts = {}) {
    const f = THREE.MathUtils.clamp(Math.round(frameIndex), 0, totalF - 1);
    const tSec = f / FPS;
    const env = voiceLock.frame_audio_env[f] || [0.0, 0.0];
    const audioTrans = env[0] || 0.0;
    const audioSub = env[1] || 0.0;
    const hideTitle3D = !!opts.hideTitle3D;

    let seam = null;
    for (const st of seams) {
      if (f >= st.cutFrame - st.halfSpan && f <= st.cutFrame + st.halfSpan) {
        seam = st;
        break;
      }
    }

    let primaryCamCfg = null;
    if (seam) {
      const p = THREE.MathUtils.clamp(
        (f - (seam.cutFrame - seam.halfSpan)) / (seam.halfSpan * 2.0),
        0.0,
        1.0
      );
      const camOutCfg = renderShotIntoTarget(composer.rtA, seam.outIdx, f, tSec, camera);
      const camInCfg = renderShotIntoTarget(composer.rtB, seam.inIdx, f, tSec, camAux);
      primaryCamCfg = p < 0.5 ? camOutCfg : camInCfg;
      const motionVec = trackMotion(primaryCamCfg, f);
      composer.composePreRendered(
        camera,
        camAux,
        { mode: seam.mode, progress: p, whipDir: seam.whipDir, zoomSign: seam.zoomSign, flashTint: seam.flashTint },
        baseComposeOpts(primaryCamCfg, tSec, audioSub, audioTrans, motionVec, f)
      );
    } else {
      const sIdx = findShotIndex(shots, f, totalF);
      primaryCamCfg = renderShotIntoTarget(composer.rtA, sIdx, f, tSec, camera, hideTitle3D);
      const motionVec = trackMotion(primaryCamCfg, f);
      composer.composePreRendered(
        camera,
        camAux,
        null,
        baseComposeOpts(primaryCamCfg, tSec, audioSub, audioTrans, motionVec, f)
      );
    }

    return {
      shotId: primaryCamCfg.shot.id,
      frame: f,
      tSec,
      audioTrans,
      audioSub,
      fov: primaryCamCfg.fov,
      focusDist: primaryCamCfg.focusDist,
    };
  }

  function drawHudOverlays(ctx, state, hudOpts = { showCaptions: true }) {
    ctx.clearRect(0, 0, W, H);

    if (hudOpts.coverMode) {
      drawGodV2PosterCover(
        ctx,
        {
          kicker: '3 BAJE KI SACH',
          heroTop: 'DOPAMINE',
          heroAccent: 'KA JAAL',
          subLine: 'Phone neeche rakho.',
          accentHex: '#46C8FF',
        },
        W,
        H
      );
      return;
    }

    if (!hudOpts.showCaptions) return;

    if (state.shotId === 'S03_FACE_PHONE_GLOW') {
      const s = shots[2];
      const pAlpha = (
        THREE.MathUtils.smoothstep(state.frame, s.f0 + 5, s.f0 + 16) *
        (1.0 - THREE.MathUtils.smoothstep(state.frame, s.f1 - 14, s.f1 - 4))
      );
      if (pAlpha > 0.02) {
        drawGodV2SpatialCallout(ctx, camera, world.phoneWorldAnchor, '3:00 AM', 'SCROLLING', W, H, pAlpha, '#46C8FF');
      }
    }

    if (state.shotId === 'S06_WRIST_LINK_SNAP' || state.shotId === 'S07_CHAIN_TALLY_SPAN') {
      const s = state.shotId === 'S06_WRIST_LINK_SNAP' ? shots[5] : shots[6];
      const pAlpha = (
        THREE.MathUtils.smoothstep(state.frame, s.f0 + 4, s.f0 + 14) *
        (1.0 - THREE.MathUtils.smoothstep(state.frame, s.f1 - 12, s.f1 - 3))
      );
      if (pAlpha > 0.02) {
        drawGodV2SpatialCallout(ctx, camera, CHAIN_ANCHOR, 'ZANJEER', 'LINK BY LINK', W, H, pAlpha, '#FF6B6B');
      }
    }

    if (state.shotId === 'S09_MASTER_TOTAL_CARD') {
      const s = shots[8];
      const pAlpha = (
        THREE.MathUtils.smoothstep(state.frame, s.f0 + 4, s.f0 + 14) *
        (1.0 - THREE.MathUtils.smoothstep(state.frame, s.f1 - 12, s.f1 - 3))
      );
      if (pAlpha > 0.02) {
        drawGodV2SpatialCallout(ctx, camera, MASTER_CARD_ANCHOR, 'QEEMAT', '4 GHANTE 37 MIN', W, H, pAlpha, '#FFB703');
      }
    }

    drawGodV2KineticTypography(ctx, beats, state.tSec, state.audioTrans, state.audioSub, W, H);
  }

  function runAllShotsBiomechanicsAudit() {
    const allReports = [];
    for (let i = 0; i < shots.length; i++) {
      const reps = world.auditVisibleCharacters(shots[i].id);
      if (reps && reps.length) allReports.push(...reps);
    }
    allReports.push(...world.auditVisibleCharacters('S15_GOLDEN_LOOP_RETURN'));
    let violations = 0;
    for (const r of allReports) {
      violations += (r.violations || 0) + (r.violationCount || 0);
      if (r.pass === false) violations += 1;
    }
    return { reports: allReports, violations, shotCount: shots.length };
  }

  return { render3DFrame, drawHudOverlays, runAllShotsBiomechanicsAudit, shots, seams, beats };
}
