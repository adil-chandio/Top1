import * as THREE from 'three';
import {
  createCinemaCameraRig,
  setImaxLightingPreset,
  SHARED_LIGHT_UNIFORMS,
  lensMmToThreeFovY,
  GLM,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  FPS,
  DURATION,
  TOTAL_FRAMES,
} from './film_zhur_world.js';
import VOICE_LOCK from './voice-lock-zhur-wolf-v8.json';

/**
 * MONARCH V10.0 GOD-LEVEL HYBRID 3D + AUTONOMOUS MASTER NLE DIRECTOR & EDITORIAL HUD
 * Project: `extinct-yukon-wolf-pup-v8` ("This puppy is fifty-seven thousand years old.")
 */

export const SHOTS = VOICE_LOCK.shots;
export const CAPTIONS = VOICE_LOCK.captions;
export const PROTECTED_WINDOWS = VOICE_LOCK.protected_climax_windows_s;
const FRAME_AUDIO_ENV = VOICE_LOCK.frame_audio_env || [];
const NLE_CUES = VOICE_LOCK.nle_cues || {};

const DEN_SLAM_F = VOICE_LOCK.den_slam_f ?? 367;
const HAIR_LOCK_F = VOICE_LOCK.hair_lock_f ?? 459;
const ICE_CLEAVE_F = VOICE_LOCK.ice_cleave_f ?? 831;
const S03_LIPS_F = NLE_CUES.s03_lips_f ?? 261;
const S03_TEETH_F = NLE_CUES.s03_teeth_f ?? 290;
const S07_BISON_F = NLE_CUES.s07_bison_f ?? 563;

const FOV_24 = lensMmToThreeFovY(24, '9:16_short');
const FOV_28 = lensMmToThreeFovY(28, '9:16_short');
const FOV_35 = lensMmToThreeFovY(35, '9:16_short');
const FOV_40 = lensMmToThreeFovY(40, '9:16_short');
const FOV_50 = lensMmToThreeFovY(50, '9:16_short');
const FOV_65 = lensMmToThreeFovY(65, '9:16_short');
const FOV_78 = lensMmToThreeFovY(78, '9:16_short');
const FOV_85 = lensMmToThreeFovY(85, '9:16_short');

const HERO_LOOP_CAM = {
  pos: [-0.05, 0.66, 1.38],
  look: [-0.02, 0.08, 0.04],
  fov: FOV_35,
  dutch: 0.0,
};

const SHOT_CAM = {
  S01: {
    from: HERO_LOOP_CAM,
    to:   { pos: [-0.03, 0.45, 0.94], look: [-0.05, 0.085, 0.04], fov: FOV_35, dutch: -0.45 },
    focus: [-0.03, 0.085, 0.04], dofRange: 2.2, maxBlur: 1.7, shadowHalf: 2.2, colorEra: 0.0,
  },
  S02: {
    from: { pos: [-0.30, 1.38, 4.92], look: [-0.06, 0.98, 0.18], fov: FOV_28, dutch: -0.25 },
    to:   { pos: [ 0.48, 1.26, 3.62], look: [ 0.14, 0.96, -0.18], fov: FOV_28, dutch:  0.35 },
    focus: [0.08, 1.00, -0.18], dofRange: 7.5, maxBlur: 1.1, shadowHalf: 5.2, colorEra: 1.0,
  },
  S03: {
    from: { pos: [-0.06, 0.225, 0.56], look: [-0.105, 0.155, 0.045], fov: FOV_65, dutch: 0.35 },
    to:   { pos: [-0.225, 0.190, 0.48], look: [-0.182, 0.145, 0.055], fov: FOV_78, dutch: -0.20 },
    focus: [-0.16, 0.148, 0.055], dofRange: 0.52, maxBlur: 2.2, shadowHalf: 1.2, colorEra: 0.0,
  },
  S04: {
    from: { pos: [-0.20, 0.44, 0.90], look: [-0.08, 0.082, 0.05], fov: FOV_50, dutch: 0.0 },
    to:   { pos: [-0.16, 0.41, 0.85], look: [-0.06, 0.082, 0.05], fov: FOV_50, dutch: 0.0 },
    focus: [-0.08, 0.082, 0.05], dofRange: 1.15, maxBlur: 1.8, shadowHalf: 1.8, colorEra: 0.0,
  },
  S05: {
    from: { pos: [ 0.08, 0.40, 2.24], look: [0.0, 0.33, -0.24], fov: FOV_35, dutch: 0.0 },
    to:   { pos: [-0.34, 0.31, 1.86], look: [0.0, 0.28, -0.22], fov: FOV_35, dutch: -0.8 },
    focus: [0.0, 0.28, 0.02], dofRange: 3.4, maxBlur: 1.5, shadowHalf: 3.4, colorEra: 1.0,
  },
  S06: {
    from: { pos: [0.0, 0.25, 0.56], look: [0.0, 0.25, 0.0], fov: lensMmToThreeFovY(28, '9:16_short'), dutch: 0.0 },
    to:   { pos: [0.0, 0.29, 1.30], look: [0.0, 0.25, 0.0], fov: lensMmToThreeFovY(64, '9:16_short'), dutch: -1.1 },
    focus: [0.0, 0.25, 0.0], dofRange: 0.85, maxBlur: 2.2, shadowHalf: 2.2, colorEra: 2.0,
  },
  S07: {
    from: { pos: [ 0.14, 0.41, 2.42], look: [ 0.03, 0.28, 0.02], fov: FOV_40, dutch: 0.0 },
    to:   { pos: [-0.12, 0.39, 2.20], look: [-0.05, 0.28, 0.04], fov: FOV_40, dutch: 0.25 },
    focus: [-0.08, 0.28, 0.04], dofRange: 3.4, maxBlur: 1.5, shadowHalf: 3.2, colorEra: 2.0,
  },
  S08: {
    from: { pos: [-0.16, 0.39, 2.22], look: [-0.06, 0.16, 0.16], fov: FOV_85, dutch: 0.0 },
    to:   { pos: [-0.12, 0.37, 2.12], look: [-0.05, 0.16, 0.16], fov: FOV_85, dutch: 0.0 },
    focus: [-0.06, 0.16, 0.16], dofRange: 1.7, maxBlur: 2.1, shadowHalf: 2.4, colorEra: 1.0,
  },
  S09: {
    from: { pos: [0.08, 0.48, 2.08], look: [-0.04, 0.28, -0.75], fov: FOV_24, dutch: -0.4 },
    to:   { pos: [0.38, 1.48, 3.85], look: [-0.04, 1.05, -4.80], fov: FOV_24, dutch:  0.0 },
    focus: [0.0, 0.40, -0.8], dofRange: 26.0, maxBlur: 0.85, shadowHalf: 7.5, colorEra: 1.0,
  },
  S10: {
    from: { pos: [-0.06, 1.48, 5.45], look: [0.04, 1.46, -0.28], fov: FOV_40, dutch: 0.0 },
    to:   { pos: [-0.02, 1.50, 5.25], look: [0.06, 1.48, -0.28], fov: FOV_40, dutch: 0.0 },
    focus: [0.10, 1.45, -0.30], dofRange: 9.0, maxBlur: 1.2, shadowHalf: 5.2, colorEra: 1.0,
  },
  S11: {
    from: { pos: [0.06, 1.50, 4.82], look: [0.22, 1.54, -0.35], fov: FOV_50, dutch: -0.35 },
    to:   { pos: [0.44, 1.74, 3.38], look: [0.62, 1.84, -0.38], fov: FOV_50, dutch:  0.0 },
    focus: [0.62, 1.75, -0.38], dofRange: 4.6, maxBlur: 1.7, shadowHalf: 4.5, colorEra: 2.0,
  },
  S12: {
    from: { pos: [-0.04, 0.42, 0.96], look: [-0.02, 0.08, 0.03], fov: FOV_40, dutch: 0.0 },
    to:   { pos: [-0.06, 0.68, 1.88], look: [-0.06, 0.14, -0.18], fov: FOV_40, dutch: 0.0 },
    focus: [-0.02, 0.08, 0.03], dofRange: 1.9, maxBlur: 1.8, shadowHalf: 2.8, colorEra: 0.0,
  },
  S13: {
    from: { pos: [-0.05, 0.68, 1.44], look: [-0.02, 0.08, 0.04], fov: FOV_35, dutch: 0.0 },
    to:   HERO_LOOP_CAM,
    focus: [-0.03, 0.085, 0.04], dofRange: 2.2, maxBlur: 1.7, shadowHalf: 2.2, colorEra: 0.0,
  },
};

// Master NLE Dual-FBO GPU Seam Transition Table (`motion-doctrine` Vector Law compliant!)
// Modes: 1=WHIP_PAN_BLUR, 2=INFINITE_MACRO_ZOOM_THROUGH, 3=SILHOUETTE_MATCH_MORPH, 4=DIAGONAL_FORENSIC_WIPE, 5=GLACIAL_SHARD_WIPE
const SEAM_TRANSITIONS = [
  { outIdx: 0,  inIdx: 1,  mode: 1, dir:  1.0, halfF: 4 }, // S01 -> S02: 180-deg shutter whip-pan (+ J-cut water roar)
  { outIdx: 1,  inIdx: 2,  mode: 2, dir:  1.0, halfF: 5 }, // S02 -> S03: Fincher crash zoom-through muck into macro fur!
  { outIdx: 3,  inIdx: 4,  mode: 3, dir:  1.0, halfF: 5 }, // S04 -> S05: Curled mummy -> living pup temporal match-morph!
  // S05 -> S06 intentionally ZERO overlap: razor cut at -107dBFS Vacuum Drop!
  { outIdx: 5,  inIdx: 6,  mode: 4, dir:  1.0, halfF: 4 }, // S06 -> S07: Laser spectrometer diagonal wipe!
  { outIdx: 6,  inIdx: 7,  mode: 1, dir: -1.0, halfF: 5 }, // S07 -> S08: Whip-pan out of dark lab into golden Yukon river!
  { outIdx: 10, inIdx: 11, mode: 5, dir:  1.0, halfF: 5 }, // S11 -> S12: Refractive blue-ice shard occlusion wipe!
  { outIdx: 11, inIdx: 12, mode: 3, dir:  1.0, halfF: 6 }, // S12 -> S13: Seamless burrow -> Ice Cathedral loop morph!
];

function findShotIndex(f) {
  for (let i = 0; i < SHOTS.length; i++) {
    if (f >= SHOTS[i].f0 && f < SHOTS[i].f1) return i;
  }
  return SHOTS.length - 1;
}

function fluidEase(x) {
  const rig = window.MONARCH_V7_RIG;
  return rig && rig.cinematicSnapGlide ? rig.cinematicSnapGlide(x) : GLM.easeInOutCubic(x);
}

function projectWorldToUv(worldVec3, camera) {
  const v = worldVec3.clone().project(camera);
  return {
    u: (v.x + 1.0) * 0.5,
    v: (v.y + 1.0) * 0.5, // WebGL UV (0=bottom, 1=top)
    sx: (v.x + 1.0) * 0.5,
    sy: (1.0 - v.y) * 0.5, // Canvas 2D normalized (0=top, 1=bottom)
    inFront: v.z > -1.0 && v.z < 1.0,
  };
}

export function createZhurWolfDirectorV8(world, camera) {
  const shotCuts = new Set([
    ...SHOTS.map((s) => s.f0),
    S03_LIPS_F,
    S03_TEETH_F,
  ]);
  const s02Shot = SHOTS.find((s) => s.id === 'S02');
  const s08Shot = SHOTS.find((s) => s.id === 'S08');
  const rig = createCinemaCameraRig(camera, {
    totalFrames: TOTAL_FRAMES,
    shotCuts,
    impacts: [
      { frame: (s02Shot ? s02Shot.f0 + 6 : 118), amp: 0.024, decay: 0.20, freq: 2.10, durationFrames: 18 },
      { frame: DEN_SLAM_F,                       amp: 0.056, decay: 0.16, freq: 1.95, durationFrames: 26 },
      { frame: HAIR_LOCK_F,                      amp: 0.026, decay: 0.24, freq: 2.20, durationFrames: 15 },
      { frame: (s08Shot ? s08Shot.f0 + 8 : 590), amp: 0.018, decay: 0.25, freq: 2.30, durationFrames: 12 },
      { frame: ICE_CLEAVE_F,                     amp: 0.036, decay: 0.20, freq: 1.85, durationFrames: 22 },
    ],
  });

  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const shadowFocus = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const pinWorld = new THREE.Vector3();

  function applySetLighting(activeSet, shotId) {
    if (activeSet === 'ALCOVE' || activeSet === 'MACRO') {
      setImaxLightingPreset('polar_glacial_daylight', { fogStart: 11.0, fogRange: 32.0 });
      SHARED_LIGHT_UNIFORMS.uKeyDir.value.set(-0.42, 0.78, 0.46).normalize();
      SHARED_LIGHT_UNIFORMS.uKeyColor.value.set('#ffcf8a').multiplyScalar(1.26);
      SHARED_LIGHT_UNIFORMS.uFillDir.value.set(0.45, 0.42, 0.78).normalize();
      SHARED_LIGHT_UNIFORMS.uFillColor.value.set('#4cc4f0').multiplyScalar(0.68);
      SHARED_LIGHT_UNIFORMS.uRimDir.value.set(0.18, 0.56, -0.81).normalize();
      SHARED_LIGHT_UNIFORMS.uRimLightCol.value.set('#38d6ff').multiplyScalar(1.25);
      SHARED_LIGHT_UNIFORMS.uSkyColor.value.set('#3ca8d8').multiplyScalar(0.48);
      SHARED_LIGHT_UNIFORMS.uGroundColor.value.set('#1c2a38').multiplyScalar(0.36);
      SHARED_LIGHT_UNIFORMS.uFogColor.value.setRGB(0.03, 0.09, 0.15);
      SHARED_LIGHT_UNIFORMS.uShadowStrength.value = 0.66;
      world.scene.background.setRGB(0.03, 0.09, 0.15);
    } else if (activeSet === 'HYDRAULIC') {
      setImaxLightingPreset('polar_glacial_daylight', { fogStart: 13.0, fogRange: 36.0 });
      SHARED_LIGHT_UNIFORMS.uKeyDir.value.set(-0.48, 0.74, 0.46).normalize();
      SHARED_LIGHT_UNIFORMS.uKeyColor.value.set('#ffda9b').multiplyScalar(1.24);
      SHARED_LIGHT_UNIFORMS.uRimDir.value.set(0.32, 0.58, -0.74).normalize();
      SHARED_LIGHT_UNIFORMS.uRimLightCol.value.set('#5fd4ff').multiplyScalar(1.05);
      SHARED_LIGHT_UNIFORMS.uGroundColor.value.set('#5c4836').multiplyScalar(0.34);
      SHARED_LIGHT_UNIFORMS.uFogColor.value.setRGB(0.12, 0.21, 0.30);
      SHARED_LIGHT_UNIFORMS.uShadowStrength.value = 0.68;
      world.scene.background.setRGB(0.11, 0.19, 0.28);
    } else if (activeSet === 'DEN' || activeSet === 'DEN_LONE') {
      setImaxLightingPreset('monsoon_storm', { fogStart: 6.5, fogRange: 18.0 });
      SHARED_LIGHT_UNIFORMS.uKeyDir.value.set(0.28, 0.68, 0.67).normalize();
      SHARED_LIGHT_UNIFORMS.uKeyColor.value.set('#ffcf96').multiplyScalar(1.04);
      SHARED_LIGHT_UNIFORMS.uFillColor.value.set('#5a7a96').multiplyScalar(0.46);
      SHARED_LIGHT_UNIFORMS.uRimDir.value.set(-0.24, 0.48, -0.84).normalize();
      SHARED_LIGHT_UNIFORMS.uRimLightCol.value.set('#6cd4ff').multiplyScalar(1.12);
      SHARED_LIGHT_UNIFORMS.uFogColor.value.setRGB(0.04, 0.05, 0.08);
      SHARED_LIGHT_UNIFORMS.uShadowStrength.value = 0.70;
      world.scene.background.setRGB(0.04, 0.05, 0.08);
    } else if (activeSet === 'ISOTOPE') {
      setImaxLightingPreset('cinema_lab', { fogStart: 9.0, fogRange: 26.0 });
      SHARED_LIGHT_UNIFORMS.uKeyDir.value.set(0.26, 0.82, 0.51).normalize();
      SHARED_LIGHT_UNIFORMS.uKeyColor.value.set('#fff0dc').multiplyScalar(1.18);
      SHARED_LIGHT_UNIFORMS.uRimLightCol.value.set('#4cd4ff').multiplyScalar(0.95);
      SHARED_LIGHT_UNIFORMS.uFogColor.value.setRGB(0.03, 0.07, 0.12);
      world.scene.background.setRGB(0.03, 0.07, 0.12);
    } else {
      setImaxLightingPreset('polar_glacial_daylight', { fogStart: 22.0, fogRange: 62.0 });
      SHARED_LIGHT_UNIFORMS.uKeyDir.value.set(-0.46, 0.62, 0.63).normalize();
      SHARED_LIGHT_UNIFORMS.uKeyColor.value.set(shotId === 'S08' || shotId === 'S09' ? '#ffe0ad' : '#ffebd0').multiplyScalar(1.28);
      SHARED_LIGHT_UNIFORMS.uRimDir.value.set(0.28, 0.52, -0.80).normalize();
      SHARED_LIGHT_UNIFORMS.uRimLightCol.value.set('#88d8ff').multiplyScalar(0.95);
      SHARED_LIGHT_UNIFORMS.uFogColor.value.setRGB(0.26, 0.38, 0.52);
      SHARED_LIGHT_UNIFORMS.uShadowStrength.value = 0.64;
      world.scene.background.setRGB(0.14, 0.25, 0.38);
    }
  }

  function computeCameraAndNleForShot(f, shotIdx, u, opts = {}, isOverride = false) {
    const isFinalLoopFrame = !opts.coverMode && !isOverride && (f === TOTAL_FRAMES - 1);
    const t = isFinalLoopFrame ? 0.0 : (f / FPS);
    const shot = opts.coverMode ? SHOTS[0] : SHOTS[shotIdx];
    const activeSet = opts.coverMode ? 'ALCOVE' : shot.set;
    const cam = SHOT_CAM[shot.id];

    const envPair = FRAME_AUDIO_ENV[isFinalLoopFrame ? 0 : f] || [0, 0];
    const audioSub = (envPair[0] || 0) / 100.0;
    const audioTrans = (envPair[1] || 0) / 100.0;

    applySetLighting(activeSet, shot.id);
    world.updateWorldState({
      frame: isFinalLoopFrame ? 0 : f,
      time: t,
      activeSet,
      shotId: shot.id,
      shotU: isFinalLoopFrame ? 0.0 : u,
      audioSub,
      audioTrans,
      coverMode: Boolean(opts.coverMode),
    });

    let baseFov = FOV_35;
    let dutch = 0.0;
    let subAngleTag = '';

    if (opts.coverMode) {
      camPos.set(-0.06, 0.54, 1.08);
      camLook.set(-0.04, 0.085, 0.04);
      baseFov = FOV_35;
    } else if (isFinalLoopFrame) {
      camPos.set(...HERO_LOOP_CAM.pos);
      camLook.set(...HERO_LOOP_CAM.look);
      baseFov = HERO_LOOP_CAM.fov;
    } else if (shot.id === 'S03') {
      // V10 WORD-EXACT 3-ANGLE MACRO LENS PUNCHES (`FUR` -> `LIPS` -> `TEETH`)!
      if (f < S03_LIPS_F) {
        const uA = GLM.clamp((f - shot.f0) / Math.max(1, S03_LIPS_F - shot.f0), 0, 1);
        camPos.set(GLM.mix(-0.04, -0.09, uA), GLM.mix(0.245, 0.225, uA), GLM.mix(0.57, 0.52, uA));
        camLook.set(-0.095, 0.160, 0.042);
        baseFov = FOV_65;
        dutch = 0.45;
        subAngleTag = '01 · GUARD PELAGE';
      } else if (f < S03_TEETH_F) {
        const uB = GLM.clamp((f - S03_LIPS_F) / Math.max(1, S03_TEETH_F - S03_LIPS_F), 0, 1);
        camPos.set(GLM.mix(-0.155, -0.178, uB), GLM.mix(0.180, 0.172, uB), GLM.mix(0.49, 0.45, uB));
        camLook.set(-0.155, 0.142, 0.054);
        baseFov = FOV_78;
        dutch = -0.35;
        subAngleTag = '02 · SUB-ZERO LIP LINE';
      } else {
        const uC = GLM.clamp((f - S03_TEETH_F) / Math.max(1, shot.f1 - S03_TEETH_F), 0, 1);
        camPos.set(GLM.mix(-0.215, -0.188, uC), GLM.mix(0.205, 0.192, uC), GLM.mix(0.56, 0.52, uC));
        camLook.set(-0.175, 0.145, 0.056);
        baseFov = FOV_78;
        dutch = 0.15;
        subAngleTag = '03 · DECIDUOUS CANINES';
      }
    } else {
      const e = shot.id === 'S06' ? GLM.smoothstep(0.0, 0.76, u) : fluidEase(u);
      camPos.set(
        GLM.mix(cam.from.pos[0], cam.to.pos[0], e),
        GLM.mix(cam.from.pos[1], cam.to.pos[1], e),
        GLM.mix(cam.from.pos[2], cam.to.pos[2], e)
      );
      camLook.set(
        GLM.mix(cam.from.look[0], cam.to.look[0], e),
        GLM.mix(cam.from.look[1], cam.to.look[1], e),
        GLM.mix(cam.from.look[2], cam.to.look[2], e)
      );
      // Bullet-time speed-orbit boost during S02 & S05 suspended debris windows!
      if (shot.id === 'S02') {
        const orbBell = Math.sin(GLM.clamp((u - 0.28) / 0.46, 0, 1) * Math.PI);
        camPos.x += 0.34 * orbBell;
        camPos.y += 0.08 * orbBell;
      } else if (shot.id === 'S05') {
        const orbBell = Math.sin(GLM.clamp((u - 0.28) / 0.40, 0, 1) * Math.PI);
        camPos.x -= 0.22 * orbBell;
        camPos.y -= 0.04 * orbBell;
      }
      baseFov = GLM.mix(cam.from.fov, cam.to.fov, e);
      dutch = GLM.mix(cam.from.dutch, cam.to.dutch, e);
    }

    // Smooth kinetic lens-settle on cuts (including S06 vacuum smash punch!)
    let cutFovMul = 1.0;
    if (!opts.coverMode && !isFinalLoopFrame && shot.id !== 'S01' && shot.id !== 'S13') {
      let fInto = f - shot.f0;
      if (shot.id === 'S03' && f >= S03_TEETH_F) fInto = f - S03_TEETH_F;
      else if (shot.id === 'S03' && f >= S03_LIPS_F) fInto = f - S03_LIPS_F;
      if (fInto >= 0 && fInto < 8) {
        const settle = Math.pow(1.0 - fInto / 8.0, 3);
        cutFovMul = shot.id === 'S06' ? (1.0 + 0.08 * settle) : (1.0 - 0.036 * settle);
      }
    }

    const fov = baseFov * cutFovMul;
    let breathAmp = shot.move === 'static' ? 0.005 : 0.010;
    if (shot.id === 'S01') breathAmp = 0.010 * GLM.smoothstep(0.0, 0.30, u);
    if (shot.id === 'S13' || isFinalLoopFrame || opts.coverMode) breathAmp = 0.0;

    const rigState = rig.apply({
      frame: isFinalLoopFrame ? 0 : f,
      pos: camPos,
      look: camLook,
      fov,
      dutchDeg: dutch,
      breathAmp,
      shutterBlurScale: isOverride ? 0.0 : 0.26,
      minNear: 0.08,
      maxNear: 0.90,
    });

    camera.updateMatrixWorld(true);
    shadowFocus.set(...cam.focus);
    world.shadowRig.updateShadowMap(world.scene, shadowFocus, cam.shadowHalf || 3.5);

    const focusDist = Math.max(0.26, camera.position.distanceTo(tmpV.set(...cam.focus)));
    const inProtectedClimax = !opts.coverMode && PROTECTED_WINDOWS.some(([w0, w1]) => (f / FPS) >= w0 && (f / FPS) < w1);

    let exposure = 1.24;
    if (activeSet === 'DEN' || activeSet === 'DEN_LONE') exposure = 1.30;
    if (activeSet === 'RIVER' || activeSet === 'RIDGE') exposure = 1.20;

    let bloomAmt = 0.33;
    if (shot.id === 'S06' || shot.id === 'S07') bloomAmt = 0.43;
    if (shot.id === 'S09') bloomAmt = 0.36;

    // --- V10.5 MONUMENTAL `tDepth` BEHIND-SUBJECT 3D TYPOGRAPHY (COMPLEMENTARY DATA, ZERO DUPLICATION!) ---
    let embedText = null;
    if (!opts.coverMode && !isFinalLoopFrame && !inProtectedClimax) {
      if (shot.id === 'S01' && u > 0.14 && u < 0.84) {
        const op = GLM.smoothstep(0.14, 0.24, u) * (1.0 - GLM.smoothstep(0.72, 0.84, u));
        embedText = {
          word: '57,000',
          yFrac: 0.43,
          fontPx: 262,
          scale: 0.94 + 0.06 * GLM.smoothstep(0.14, 0.45, u),
          color: '#FBBF24',
          bottomColor: '#D97706',
          opacity: op * 0.94,
          depthZ: focusDist + 0.11, // Occluded by Zhur's 3D dorsal fur contour!
        };
      } else if (shot.id === 'S02' && u > 0.28 && u < 0.80) {
        const op = GLM.smoothstep(0.28, 0.38, u) * (1.0 - GLM.smoothstep(0.68, 0.80, u));
        embedText = {
          word: '2016',
          yFrac: 0.31,
          fontPx: 268,
          scale: 1.0,
          color: '#38BDF8',
          bottomColor: '#0284C7',
          opacity: op * 0.90,
          depthZ: focusDist + 0.35, // Flying 3D mud clods & water jet slice IN FRONT of 2016!
        };
      } else if (shot.id === 'S07' && u > 0.12 && u < 0.86) {
        const op = GLM.smoothstep(0.12, 0.22, u) * (1.0 - GLM.smoothstep(0.74, 0.86, u));
        embedText = {
          word: '99.2%',
          yFrac: 0.35,
          fontPx: 258,
          scale: 1.0,
          color: '#FBBF24',
          bottomColor: '#EA580C',
          opacity: op * 0.92,
          depthZ: focusDist + 0.34, // Keratin hair, double helix & Chinook salmon occlude 99.2%!
        };
      } else if (shot.id === 'S11' && u > 0.12 && u < 0.84) {
        const op = GLM.smoothstep(0.12, 0.22, u) * (1.0 - GLM.smoothstep(0.72, 0.84, u));
        embedText = {
          word: 'EXTINCT',
          yFrac: 0.31,
          fontPx: 242,
          scale: 1.0,
          color: '#FF6B35',
          bottomColor: '#C2410C',
          opacity: op * 0.94,
          depthZ: focusDist + 0.65, // Modern Gray Wolf & cleaving blue-ice shards stand IN FRONT!
        };
      } else if (shot.id === 'S12' && u > 0.16 && u < 0.84) {
        const op = GLM.smoothstep(0.16, 0.28, u) * (1.0 - GLM.smoothstep(0.72, 0.84, u));
        embedText = {
          word: '7 WEEKS',
          yFrac: 0.44,
          fontPx: 232,
          scale: 1.0,
          color: '#7DD3FC',
          bottomColor: '#0369A1',
          opacity: op * 0.86,
          depthZ: focusDist + 0.14,
        };
      }
    }

    // --- V10.5 PURE GLASS GPU OPTICAL MAGNIFIER LOUPE (ZERO TEXT PILLS!) ---
    let loupe = null;
    if (!opts.coverMode && !isFinalLoopFrame && !inProtectedClimax) {
      if (shot.id === 'S03' && f >= S03_TEETH_F) {
        const uC = GLM.clamp((f - S03_TEETH_F) / Math.max(1, shot.f1 - S03_TEETH_F), 0, 1);
        const st = GLM.smoothstep(0.05, 0.24, uC) * (1.0 - GLM.smoothstep(0.84, 0.98, uC));
        const pTooth = projectWorldToUv(pinWorld.set(-0.180, 0.142, 0.058), camera);
        loupe = {
          strength: st,
          cx: 0.72,
          cy: 0.62,
          tx: GLM.clamp(pTooth.u, 0.22, 0.78),
          ty: GLM.clamp(pTooth.v, 0.22, 0.78),
          radius: 0.165,
          zoom: 2.15,
        };
      } else if (shot.id === 'S06' && u > 0.28 && u < 0.88) {
        const st = GLM.smoothstep(0.28, 0.40, u) * (1.0 - GLM.smoothstep(0.76, 0.88, u));
        const pHair = projectWorldToUv(pinWorld.set(0.0, 0.26, 0.01), camera);
        loupe = {
          strength: st,
          cx: 0.74,
          cy: 0.56,
          tx: GLM.clamp(pHair.u, 0.25, 0.75),
          ty: GLM.clamp(pHair.v, 0.25, 0.75),
          radius: 0.155,
          zoom: 2.40,
        };
      }
    }

    // Compute smooth optical lower-third scrim strength ONLY while spoken kinetic beats float
    const rawT = f / FPS;
    const hasSpokenBeat = (!opts.coverMode && !isFinalLoopFrame) ? getKineticScrimStrength(rawT) : 0.0;

    return {
      time: t,
      rawTime: rawT,
      frame: f,
      shot: shot.id,
      shotIdx,
      shotU: u,
      postParams: {
        focusDist,
        dofRange: cam.dofRange,
        maxBlur: cam.maxBlur,
        bloomAmt,
        exposure,
        motionVec: (isFinalLoopFrame || isOverride) ? new THREE.Vector2(0, 0) : rigState.motionVec,
        time: isFinalLoopFrame ? 0.0 : t,
      },
      nle: {
        colorEra: cam.colorEra ?? 0.0,
        audioSub,
        audioTrans,
        embedText,
        loupe,
        scopeBarH: 0.0,
        captionScrim: hasSpokenBeat,
        transition: null,
      },
      hud: {
        time: rawT,
        frame: f,
        shot: shot.id,
        shotU: u,
        audioSub,
        audioTrans,
        inProtectedClimax,
      },
    };
  }

  function evaluateShotOverride(frame, shotIdx, shotU, opts = {}) {
    const f = GLM.clamp(frame, 0, TOTAL_FRAMES - 1);
    return computeCameraAndNleForShot(f, shotIdx, GLM.clamp(shotU, 0.0, 1.0), opts, true);
  }

  function evaluateFrame(frame, opts = {}) {
    const f = GLM.clamp(frame, 0, TOTAL_FRAMES - 1);
    const shotIdx = opts.coverMode ? 0 : findShotIndex(f);
    const shot = SHOTS[shotIdx];
    const u = opts.coverMode ? 0.42 : GLM.clamp((f - shot.f0) / Math.max(1, shot.f1 - shot.f0), 0, 1);

    const state = computeCameraAndNleForShot(f, shotIdx, u, opts, false);

    // Check if current frame sits inside a Dual-FBO GPU Seam Transition Window!
    if (!opts.coverMode && f > 2 && f < TOTAL_FRAMES - 3) {
      for (const tr of SEAM_TRANSITIONS) {
        const cutF = SHOTS[tr.inIdx].f0;
        const f0 = cutF - tr.halfF;
        const f1 = cutF + tr.halfF;
        if (f >= f0 && f < f1) {
          const outShot = SHOTS[tr.outIdx];
          const inShot = SHOTS[tr.inIdx];
          const outU = GLM.clamp((f - outShot.f0) / Math.max(1, outShot.f1 - outShot.f0), 0.0, 1.0);
          const inU = GLM.clamp((f - inShot.f0) / Math.max(1, inShot.f1 - inShot.f0), 0.0, 1.0);
          state.nle.transition = {
            active: true,
            mode: tr.mode,
            dir: tr.dir,
            progress: (f - f0 + 0.5) / (f1 - f0),
            outShotIdx: tr.outIdx,
            outShotU: outU,
            inShotIdx: tr.inIdx,
            inShotU: inU,
          };
          state.hud.calloutPin = null;
          state.hud.loupe = null;
          state.nle.loupe = null;
          break;
        }
      }
    }

    return state;
  }

  return { evaluateFrame, evaluateShotOverride };
}

// =============================================================================
// V10.5 GOD-LEVEL BOX-FREE KINETIC TYPOGRAPHY ENGINE
// 100% Zero Cluttered UI Boxes / Zero Header Tabs / Pure Cinema + Viral Motion Type!
// =============================================================================
const RAW_WORDS = VOICE_LOCK.word_tokens || [];

/**
 * 28 Hand-Art-Directed Viral Kinetic Typography Beats covering ALL 81 spoken words (0..80).
 * Roles:
 *   - 'SETUP'     : Montserrat 800 ExtraBold Uppercase (50px, crisp cinema ivory)
 *   - 'HERO_GOLD' : Montserrat 900 Black Italic (76px, liquid 24K gold + shimmer + laser underline)
 *   - 'HERO_CYAN' : Montserrat 900 Black Italic (76px, glacial cryo-ice + cyan bloom + underline)
 *   - 'HERO_EMBER': Montserrat 900 Black Italic (76px, molten ember-coral + magma bloom + underline)
 *   - 'CRUSH'     : Montserrat 900 Black (82px, heavy gravity slam from above + impact tremor)
 *   - 'STRIKE'    : Montserrat 900 Black Italic (82px, forensic crimson diagonal razor strike-through!)
 *   - 'SERIF'     : Playfair Display 700 Italic (70px, luxury editorial champagne serif contrast!)
 */
const BEAT_SPECS = [
  // S01: "This puppy is fifty-seven thousand years old."
  { rows: [[{ i: 0, s: 'SETUP' }, { i: 1, s: 'HERO_CYAN', sz: 72 }], [{ i: 2, s: 'SETUP', sz: 46 }]] },
  { rows: [[{ i: 3, s: 'HERO_GOLD', sz: 68 }], [{ i: 4, s: 'HERO_GOLD', sz: 78, ul: true }]] },
  { rows: [[{ i: 5, s: 'SERIF', txt: 'years', sz: 72 }, { i: 6, s: 'SERIF', txt: 'old.', sz: 72 }]] },

  // S02: "A miner found her melting out of frozen mud."
  { rows: [[{ i: 7, s: 'SETUP' }, { i: 8, s: 'HERO_GOLD', sz: 72 }], [{ i: 9, s: 'SETUP' }, { i: 10, s: 'SETUP' }]] },
  { rows: [[{ i: 11, s: 'SETUP', sz: 54 }, { i: 12, s: 'SETUP', sz: 54 }, { i: 13, s: 'SETUP', sz: 54 }]] },
  { rows: [[{ i: 14, s: 'HERO_CYAN', sz: 82, ul: true }, { i: 15, s: 'SETUP', sz: 62 }]] },

  // S03: "Her fur, her lips, her teeth." (3 Leica macro micro-cuts!)
  { rows: [[{ i: 16, s: 'SETUP', sz: 54 }, { i: 17, s: 'HERO_GOLD', sz: 86, ul: true }]] },
  { rows: [[{ i: 18, s: 'SETUP', sz: 54 }, { i: 19, s: 'HERO_EMBER', sz: 86, ul: true }]] },
  { rows: [[{ i: 20, s: 'SETUP', sz: 54 }, { i: 21, s: 'HERO_CYAN', sz: 86, ul: true }]] },

  // S04: "All still there."
  { rows: [[{ i: 22, s: 'SETUP', sz: 52 }, { i: 23, s: 'SETUP', sz: 52 }], [{ i: 24, s: 'SERIF', txt: 'there.', sz: 80 }]] },

  // S05: "She died when her den roof collapsed."
  { rows: [[{ i: 25, s: 'SETUP' }, { i: 26, s: 'HERO_EMBER', sz: 70 }], [{ i: 27, s: 'SETUP', sz: 46 }, { i: 28, s: 'SETUP', sz: 46 }]] },
  { rows: [[{ i: 29, s: 'SETUP', sz: 52 }, { i: 30, s: 'SETUP', sz: 52 }], [{ i: 31, s: 'CRUSH', sz: 80, ul: true }]] },

  // S06: "Wait. Look at her hair."
  { rows: [[{ i: 32, s: 'HERO_GOLD', sz: 96, ul: true }]] },
  { rows: [[{ i: 33, s: 'SETUP', sz: 50 }, { i: 34, s: 'SETUP', sz: 50 }], [{ i: 35, s: 'SETUP', sz: 54 }, { i: 36, s: 'HERO_CYAN', sz: 84, ul: true }]] },

  // S07: "Her last meal was salmon, not bison."
  { rows: [[{ i: 37, s: 'SETUP', sz: 50 }, { i: 38, s: 'SETUP', sz: 50 }, { i: 39, s: 'HERO_GOLD', sz: 64 }]] },
  { rows: [[{ i: 40, s: 'SETUP', sz: 48 }], [{ i: 41, s: 'HERO_GOLD', sz: 88, ul: true }]] },
  { rows: [[{ i: 42, s: 'SETUP', sz: 58 }, { i: 43, s: 'STRIKE', sz: 84 }]] },

  // S08-S09: "A wolf pup eating fish in Ice Age Yukon."
  { rows: [[{ i: 44, s: 'SETUP', sz: 48 }, { i: 45, s: 'SETUP', sz: 48 }, { i: 46, s: 'HERO_GOLD', sz: 64 }], [{ i: 47, s: 'SETUP', sz: 50 }, { i: 48, s: 'HERO_CYAN', sz: 74, ul: true }]] },
  { rows: [[{ i: 49, s: 'SETUP', sz: 48 }, { i: 50, s: 'HERO_CYAN', sz: 58 }, { i: 51, s: 'SETUP', sz: 48 }], [{ i: 52, s: 'SERIF', txt: 'Yukon.', sz: 82 }]] },

  // S10: "And she is not the ancestor of today's wolves."
  { rows: [[{ i: 53, s: 'SETUP', sz: 46 }, { i: 54, s: 'SETUP', sz: 46 }, { i: 55, s: 'SETUP', sz: 46 }, { i: 56, s: 'HERO_EMBER', sz: 62 }], [{ i: 57, s: 'SETUP', sz: 48 }, { i: 58, s: 'HERO_CYAN', sz: 72, ul: true }]] },
  { rows: [[{ i: 59, s: 'SETUP', sz: 48 }, { i: 60, s: 'SETUP', sz: 52 }], [{ i: 61, s: 'SERIF', txt: 'wolves.', sz: 78 }]] },

  // S11: "Her line vanished. They did not."
  { rows: [[{ i: 62, s: 'SETUP', sz: 52 }, { i: 63, s: 'SETUP', sz: 52 }], [{ i: 64, s: 'HERO_EMBER', sz: 84, ul: true }]] },
  { rows: [[{ i: 65, s: 'SETUP', sz: 52 }, { i: 66, s: 'SETUP', sz: 52 }], [{ i: 67, s: 'HERO_CYAN', sz: 82, ul: true }]] },

  // S12: "She was alone in that den."
  { rows: [[{ i: 68, s: 'SETUP', sz: 50 }, { i: 69, s: 'SETUP', sz: 50 }], [{ i: 70, s: 'HERO_CYAN', sz: 88, ul: true }]] },
  { rows: [[{ i: 71, s: 'SERIF', txt: 'in', sz: 70 }, { i: 72, s: 'SERIF', txt: 'that', sz: 70 }, { i: 73, s: 'SERIF', txt: 'den.', sz: 76 }]] },

  // S13: "This puppy is fifty-seven thousand years old." (Loop reprise -> clean fade before f=1124!)
  { rows: [[{ i: 74, s: 'SETUP' }, { i: 75, s: 'HERO_CYAN', sz: 72 }], [{ i: 76, s: 'SETUP', sz: 46 }]] },
  { rows: [[{ i: 77, s: 'HERO_GOLD', sz: 68 }], [{ i: 78, s: 'HERO_GOLD', sz: 78, ul: true }]] },
  { rows: [[{ i: 79, s: 'SERIF', txt: 'years', sz: 72 }, { i: 80, s: 'SERIF', txt: 'old.', sz: 72 }]] },
];

const KINETIC_BEATS = BEAT_SPECS.map((spec, bIdx) => {
  const flatSpecs = spec.rows.flat();
  const firstTok = RAW_WORDS[flatSpecs[0].i];
  const lastTok = RAW_WORDS[flatSpecs[flatSpecs.length - 1].i];
  const nextSpec = BEAT_SPECS[bIdx + 1];
  const nextStart = nextSpec ? RAW_WORDS[nextSpec.rows.flat()[0].i].t0 : 999.0;

  const t0 = firstTok.t0 - 0.045;
  const naturalHold = lastTok.t1 + 0.14;
  const t1 = Math.min(naturalHold, nextStart - 0.012);

  const rows = spec.rows.map((r) =>
    r.map((cell) => {
      const rw = RAW_WORDS[cell.i];
      return {
        text: cell.txt || rw.w,
        t0: rw.t0,
        t1: rw.t1,
        style: cell.s || 'SETUP',
        size: Math.round((cell.sz || (cell.s === 'SETUP' ? 50 : 76)) * 1.09),
        underline: Boolean(cell.ul),
      };
    })
  );
  return { t0, t1, rows };
});

function getKineticScrimStrength(t) {
  for (let i = 0; i < KINETIC_BEATS.length; i++) {
    const b = KINETIC_BEATS[i];
    if (t >= b.t0 - 0.08 && t <= b.t1 + 0.08) {
      const fin = GLM.smoothstep(b.t0 - 0.08, b.t0 + 0.06, t);
      const fout = 1.0 - GLM.smoothstep(b.t1 - 0.06, b.t1 + 0.08, t);
      return fin * fout;
    }
  }
  return 0.0;
}

function springCriticallyDamped(ageS) {
  if (ageS <= 0) return { scale: 0.72, yOff: 28.0, alpha: 0.0, tilt: -0.04 };
  const u = Math.min(1.0, ageS / 0.165);
  // Elastic critically-damped overshoot: 0.72 -> 1.08 -> 0.99 -> 1.00
  const decay = Math.exp(-9.5 * u);
  const osc = Math.cos(13.5 * u);
  const scale = 1.0 - 0.28 * decay * osc;
  const yOff = 28.0 * Math.pow(1.0 - Math.min(1.0, ageS / 0.125), 3.0);
  const alpha = GLM.smoothstep(0.0, 0.055, ageS);
  const tilt = -0.045 * Math.pow(1.0 - Math.min(1.0, ageS / 0.13), 2.0);
  return { scale, yOff, alpha, tilt };
}

function getFontString(tk) {
  if (tk.style === 'SERIF') {
    return `italic 700 ${tk.size}px "Playfair Display", Georgia, serif`;
  }
  if (tk.style === 'SETUP') {
    return `800 ${tk.size}px "Montserrat", "Space Grotesk", sans-serif`;
  }
  if (tk.style === 'CRUSH') {
    return `900 ${tk.size}px "Montserrat", "Space Grotesk", sans-serif`;
  }
  return `italic 900 ${tk.size}px "Montserrat", "Space Grotesk", sans-serif`;
}

function buildWordFill(ctx, tk, x, y, w, uActive) {
  const topY = y - tk.size * 0.88;
  const botY = y + tk.size * 0.14;
  const g = ctx.createLinearGradient(x, topY, x, botY);

  if (tk.style === 'HERO_GOLD') {
    g.addColorStop(0.0, '#FFFDF2');
    g.addColorStop(0.42, '#FDE047');
    g.addColorStop(0.78, '#F59E0B');
    g.addColorStop(1.0, '#EA580C');
  } else if (tk.style === 'HERO_CYAN') {
    g.addColorStop(0.0, '#FFFFFF');
    g.addColorStop(0.45, '#BAE6FD');
    g.addColorStop(0.85, '#38BDF8');
    g.addColorStop(1.0, '#0284C7');
  } else if (tk.style === 'HERO_EMBER' || tk.style === 'CRUSH' || tk.style === 'STRIKE') {
    g.addColorStop(0.0, '#FFF1F2');
    g.addColorStop(0.42, '#FDA4AF');
    g.addColorStop(0.78, '#FB7185');
    g.addColorStop(1.0, '#EA580C');
  } else if (tk.style === 'SERIF') {
    g.addColorStop(0.0, '#FFFFFF');
    g.addColorStop(0.55, '#FEF3C7');
    g.addColorStop(1.0, '#FBBF24');
  } else {
    // Crisp high-contrast cinema ivory for SETUP words
    g.addColorStop(0.0, '#FFFFFF');
    g.addColorStop(0.65, '#F8FAFC');
    g.addColorStop(1.0, '#CBD5E1');
  }
  return g;
}

function getGlowColor(style, alpha = 0.65) {
  if (style === 'HERO_GOLD' || style === 'SERIF') return `rgba(245, 158, 11, ${alpha})`;
  if (style === 'HERO_CYAN') return `rgba(56, 189, 248, ${alpha})`;
  if (style === 'HERO_EMBER' || style === 'CRUSH' || style === 'STRIKE') return `rgba(251, 113, 133, ${alpha})`;
  return `rgba(15, 23, 42, ${alpha})`;
}

export function drawZhurHudV8(ctx, state, captions, opts = { showCaptions: true }) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const hud = state.hud;
  ctx.clearRect(0, 0, W, H);

  // 1. V10.5 PURE SCULPTURAL COVER POSTER MODE (100% BOX-FREE!)
  if (opts.coverMode) {
    ctx.save();
    const topG = ctx.createLinearGradient(0, 0, 0, 660);
    topG.addColorStop(0.0, 'rgba(4, 12, 22, 0.88)');
    topG.addColorStop(0.55, 'rgba(4, 12, 22, 0.42)');
    topG.addColorStop(1.0, 'rgba(4, 12, 22, 0.0)');
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, W, 660);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    // Monumental Line 1: 57,000 YEARS
    ctx.font = '400 164px "Bebas Neue", "Montserrat", sans-serif';
    ctx.shadowColor = 'rgba(2, 8, 18, 0.92)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 8;
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(3, 10, 22, 0.88)';
    ctx.strokeText('57,000 YEARS', W / 2, 236);

    const g1 = ctx.createLinearGradient(0, 105, 0, 240);
    g1.addColorStop(0.0, '#FFFFFF');
    g1.addColorStop(0.55, '#FDE68A');
    g1.addColorStop(1.0, '#F59E0B');
    ctx.fillStyle = g1;
    ctx.fillText('57,000 YEARS', W / 2, 236);

    // Editorial Line 2: in frozen mud
    ctx.font = 'italic 700 84px "Playfair Display", Georgia, serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(3, 10, 22, 0.88)';
    ctx.strokeText('in frozen mud.', W / 2, 332);
    const g2 = ctx.createLinearGradient(0, 265, 0, 340);
    g2.addColorStop(0.0, '#FFFFFF');
    g2.addColorStop(0.6, '#BAE6FD');
    g2.addColorStop(1.0, '#38BDF8');
    ctx.fillStyle = g2;
    ctx.fillText('in frozen mud.', W / 2, 332);

    ctx.restore();
    return;
  }

  if (!opts.showCaptions) return;

  // 2. V10.5 GOD-LEVEL FLOATING KINETIC TYPOGRAPHY (ZERO BOXES, ZERO TABS, ZERO CLUTTER!)
  const t = hud.time;
  const beat = KINETIC_BEATS.find((b) => t >= b.t0 && t < b.t1);
  if (!beat) return;

  // Smooth phrase exit in final 85ms
  const exitAlpha = GLM.clamp((beat.t1 - t) / 0.085, 0.0, 1.0);
  const exitLiftY = (1.0 - exitAlpha) * -14.0;
  if (exitAlpha <= 0.01) return;

  const numRows = beat.rows.length;
  // Floating lower-third sweet spot (100% clear of center 3D hero & phone UI safe zone)
  const baseCenterY = numRows === 1 ? 1552 : 1502;
  const rowStepY = 94;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.textBaseline = 'alphabetic';

  for (let rIdx = 0; rIdx < numRows; rIdx++) {
    const row = beat.rows[rIdx];
    const rowY = baseCenterY + rIdx * rowStepY + exitLiftY;

    // Measure full row width so already-spoken words stay rock-steady centered as new words pop in!
    const gap = 24;
    const widths = row.map((tk) => {
      ctx.font = getFontString(tk);
      return ctx.measureText(tk.text).width;
    });
    const rawRowW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, row.length - 1);
    const maxSafeW = W * 0.86;
    const rowFitScale = rawRowW > maxSafeW ? (maxSafeW / rawRowW) : 1.0;

    ctx.save();
    ctx.translate(W * 0.5, rowY);
    ctx.scale(rowFitScale, rowFitScale);

    let curX = -rawRowW * 0.5;

    for (let wIdx = 0; wIdx < row.length; wIdx++) {
      const tk = row[wIdx];
      const wW = widths[wIdx];
      const appearT = tk.t0 - 0.042;
      const age = t - appearT;

      // Progressive Word-by-Word Reveal: unspoken future words stay hidden until their syllable!
      if (age >= 0.0) {
        const isHero = tk.style !== 'SETUP';
        const isCurrent = (t >= tk.t0 - 0.02 && t <= tk.t1 + 0.04);
        const uWord = GLM.clamp((t - tk.t0) / Math.max(0.08, tk.t1 - tk.t0), 0.0, 1.0);

        let { scale, yOff, alpha, tilt } = springCriticallyDamped(age);

        // Special kinetic physics per word archetype!
        if (tk.style === 'CRUSH') {
          // Heavy permafrost roof slam from above + impact tremor!
          const uCrush = Math.min(1.0, age / 0.14);
          yOff = -48.0 * Math.pow(1.0 - uCrush, 3.0);
          const tremor = (age > 0.09 && age < 0.28) ? Math.sin(age * 95.0) * 4.5 * (1.0 - (age - 0.09) / 0.19) : 0.0;
          yOff += tremor;
          scale = 1.0 + 0.24 * Math.pow(1.0 - uCrush, 2.0);
          tilt = 0.0;
        } else if (isHero && isCurrent) {
          // Audio-transient coupled hero pulse
          scale *= (1.0 + 0.055 * Math.sin(uWord * Math.PI) + 0.03 * (hud.audioTrans || 0.0));
        } else if (!isHero) {
          tilt = 0.0;
          // Spoken setup words settle slightly softer once hero word arrives so hierarchy shines
          if (t > tk.t1 + 0.06) alpha *= 0.92;
        }

        const wordAlpha = alpha * exitAlpha;
        const wordCenterX = curX + wW * 0.5;
        const wordCenterY = -tk.size * 0.34;

        ctx.save();
        ctx.globalAlpha = wordAlpha;
        ctx.translate(wordCenterX, wordCenterY + yOff);
        if (Math.abs(tilt) > 0.001) ctx.rotate(tilt);
        ctx.scale(scale, scale);
        ctx.translate(-wordCenterX, -wordCenterY);

        ctx.font = getFontString(tk);
        ctx.textAlign = 'left';

        // Motion-blur ghost trail during first 55ms of rapid spring entrance
        if (age < 0.055) {
          ctx.save();
          ctx.globalAlpha = wordAlpha * 0.28 * (1.0 - age / 0.055);
          ctx.fillStyle = isHero ? '#FDE68A' : '#E2E8F0';
          ctx.fillText(tk.text, curX, tk.style === 'CRUSH' ? -18 : 16);
          ctx.restore();
        }

        // Layer 1: Deep Cinema Ambient Occlusion Drop Shadow + Crisp Obsidian Rim Stroke (100% Box-Free Legibility!)
        ctx.shadowColor = 'rgba(2, 8, 18, 0.94)';
        ctx.shadowBlur = isHero ? 30 : 22;
        ctx.shadowOffsetY = isHero ? 8 : 6;
        ctx.lineWidth = isHero ? 10.5 : 8.0;
        ctx.strokeStyle = 'rgba(3, 10, 22, 0.92)';
        ctx.strokeText(tk.text, curX, 0);

        // Layer 2: Optical Rim Bloom + Metallic / Editorial Fill
        ctx.shadowColor = isHero ? getGlowColor(tk.style, isCurrent ? 0.68 : 0.36) : 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = isHero ? (isCurrent ? 26 : 14) : 8;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = buildWordFill(ctx, tk, curX, 0, wW, uWord);
        ctx.fillText(tk.text, curX, 0);

        // Layer 3: Animated Specular Light-Sheen sweeping across active Hero Word!
        if (isHero && isCurrent && uWord > 0.02 && uWord < 0.98) {
          const sheenX = curX + (uWord * 1.3 - 0.15) * wW;
          const sheenG = ctx.createLinearGradient(sheenX - 48, -tk.size, sheenX + 48, 0);
          sheenG.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
          sheenG.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
          sheenG.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
          ctx.shadowBlur = 0;
          ctx.fillStyle = sheenG;
          ctx.fillText(tk.text, curX, 0);
        }

        // Layer 4: Sleek Tapered Laser Underline Sweep on Climax Hero Words!
        if (tk.underline) {
          const ulP = GLM.smoothstep(0.04, 0.34, age);
          if (ulP > 0.01) {
            const ulW = wW * ulP;
            const ulY = 13;
            const ulG = ctx.createLinearGradient(curX, ulY, curX + wW, ulY);
            const cMain = tk.style === 'HERO_CYAN' ? '#38BDF8' : (tk.style === 'HERO_GOLD' ? '#FBBF24' : '#FB7185');
            ulG.addColorStop(0.0, 'rgba(255, 255, 255, 0.15)');
            ulG.addColorStop(0.5, cMain);
            ulG.addColorStop(1.0, '#FFFFFF');
            ctx.shadowColor = cMain;
            ctx.shadowBlur = 14;
            ctx.fillStyle = ulG;
            ctx.beginPath();
            ctx.roundRect(curX, ulY, ulW, 5.5, 3);
            ctx.fill();
          }
        }

        // Layer 5: Forensic Razor Strike-Through Slash on "BISON." ("NOT BISON.")!
        if (tk.style === 'STRIKE' && age > 0.09) {
          const slashP = GLM.smoothstep(0.09, 0.25, age);
          const x0 = curX - 8;
          const y0 = -tk.size * 0.26;
          const x1 = x0 + (wW + 16) * slashP;
          const y1 = y0 - (tk.size * 0.22) * slashP;

          ctx.shadowColor = 'rgba(2, 8, 18, 0.88)';
          ctx.shadowBlur = 8;
          ctx.strokeStyle = 'rgba(3, 10, 22, 0.82)';
          ctx.lineWidth = 8.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          ctx.shadowColor = '#FF3B30';
          ctx.shadowBlur = 16;
          ctx.strokeStyle = '#FF4D4D';
          ctx.lineWidth = 4.8;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }

        ctx.restore();
      }

      curX += wW + gap;
    }

    ctx.restore();
  }

  ctx.restore();
}

