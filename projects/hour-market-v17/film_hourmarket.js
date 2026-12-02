// V17 'THE HOUR MARKET' — director / camera / kinetic typography.
// New film language: dead-centre one-point retail symmetry, locked CCTV wides,
// shelf-level macros, one canted security-tape angle. Zero V15/V16 camera blocks.
import * as THREE from 'three';
import {
  evaluatePhysicalCameraRig,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  drawGodV2SpatialCallout,
  drawGodV2KineticTypography,
  drawGodV2PosterCover,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js';
import {
  FPS,
  TOTAL_FRAMES,
} from './film_hourmarket_world.js';

export const SHOT_TEMPLATES = [
  { id: 'S01', f0: 0,   f1: 37,   setId: 'SET_HOUR_AISLE',      dof: 'medium', breathe: 0.0032 },
  { id: 'S02', f0: 37,  f1: 106,  setId: 'SET_HOUR_AISLE',      dof: 'shallow', breathe: 0.0018 },
  { id: 'S03', f0: 106, f1: 146,  setId: 'SET_HOUR_AISLE',      dof: 'medium', breathe: 0.0040 },
  { id: 'S04', f0: 146, f1: 178,  setId: 'SET_HOUR_AISLE',      dof: 'macro', breathe: 0.0012 },
  { id: 'S05', f0: 178, f1: 233,  setId: 'SET_HOUR_AISLE',      dof: 'macro', breathe: 0.0016 },
  { id: 'S06', f0: 233, f1: 298,  setId: 'SET_SCALE_COUNTER',   dof: 'shallow', breathe: 0.0014 },
  { id: 'S07', f0: 298, f1: 392,  setId: 'SET_PHONE_MONOLITH',  dof: 'deep', breathe: 0.0026 },
  { id: 'S08', f0: 392, f1: 466,  setId: 'SET_HOUR_AISLE',      dof: 'macro', breathe: 0.0010 },
  { id: 'S09', f0: 466, f1: 528,  setId: 'SET_HOUR_AISLE',      dof: 'medium', breathe: 0.0000 },
  { id: 'S10', f0: 528, f1: 580,  setId: 'SET_CEILING_CLOCK',   dof: 'deep', breathe: 0.0012 },
  { id: 'S11', f0: 580, f1: 689,  setId: 'SET_HOUR_AISLE',      dof: 'medium', breathe: 0.0034 },
  { id: 'S12', f0: 689, f1: 771,  setId: 'SET_HOUR_AISLE',      dof: 'deep', breathe: 0.0022 },
  { id: 'S13', f0: 771, f1: 862,  setId: 'SET_HOUR_AISLE',      dof: 'shallow', breathe: 0.0014 },
  { id: 'S14', f0: 862, f1: 1080, setId: 'SET_HOUR_AISLE',      dof: 'medium', breathe: 0.0000 },
];

const APERTURE = { macro: 0.0042, shallow: 0.0024, medium: 0.0018, deep: 0.0011 };

export function buildShotsAndSeams(voiceLock = null) {
  const shots = SHOT_TEMPLATES.map((tpl, idx) => {
    const vlShot = voiceLock && voiceLock.shots && voiceLock.shots[idx];
    return {
      ...tpl,
      f0: vlShot ? vlShot.f0 : tpl.f0,
      f1: vlShot ? vlShot.f1 : tpl.f1,
      aperture: APERTURE[tpl.dof] ?? 0.0018,
    };
  });

  const seams = [
    { cutFrame: shots[2].f0,  halfSpan: 3, mode: 1, outIdx: 1,  inIdx: 2,  whipDir: [0.0, 1.0] },
    { cutFrame: shots[4].f0,  halfSpan: 3, mode: 7, outIdx: 3,  inIdx: 4,  flashTint: 0xc8ff1e },
    { cutFrame: shots[8].f0,  halfSpan: 5, mode: 6, outIdx: 7,  inIdx: 8,  flashTint: 0xffffff },
    { cutFrame: shots[11].f0, halfSpan: 4, mode: 8, outIdx: 10, inIdx: 11, flashTint: 0xc8ff1e },
    { cutFrame: shots[13].f0, halfSpan: 6, mode: 5, outIdx: 12, inIdx: 13, flashTint: 0x8fbaff },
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

const EASE = {
  linear: (u) => u,
  easeOutCubic: (u) => 1.0 - Math.pow(1.0 - u, 3.0),
  easeInCubic: (u) => u * u * u,
  easeInOutSine: (u) => -(Math.cos(Math.PI * u) - 1.0) * 0.5,
  easeOutQuart: (u) => 1.0 - Math.pow(1.0 - u, 4.0),
};

export function computeShotCamera(shots, shotIdx, frame, impacts = [], totalFrames = TOTAL_FRAMES) {
  const shot = shots[shotIdx];
  const u = THREE.MathUtils.clamp((frame - shot.f0) / Math.max(1, shot.f1 - shot.f0 - 1), 0, 1);

  const basePos = new THREE.Vector3();
  const baseLook = new THREE.Vector3();
  const focusTarget = new THREE.Vector3();
  let fov = 38;
  let rollDeg = 0.0;

  switch (shot.id) {
    case 'S01': {
      // dead-centre one-point aisle: slow push, vanishing point pinned
      const e = EASE.easeOutCubic(u);
      basePos.set(-0.30, THREE.MathUtils.lerp(1.38, 1.33, e), THREE.MathUtils.lerp(4.05, 3.45, e));
      baseLook.set(0.10, 1.66, -8.40);
      focusTarget.set(0.10, 1.70, -8.20);
      rollDeg = -1.15;
      fov = 38.5;
      break;
    }
    case 'S02': {
      basePos.set(0.26, 1.40, 2.05);
      baseLook.set(0.10, 1.50, -1.15);
      focusTarget.set(0.10, 1.54, -1.15);
      fov = 34.0;
      break;
    }
    case 'S03': {
      const e = EASE.easeOutCubic(u);
      basePos.set(THREE.MathUtils.lerp(1.42, 1.30, e), THREE.MathUtils.lerp(1.52, 1.50, e), THREE.MathUtils.lerp(3.42, 3.10, e));
      baseLook.set(0.44, 1.34, 0.10);
      focusTarget.set(0.44, 1.40, 0.10);
      fov = 30.0;
      break;
    }
    case 'S04': {
      basePos.set(1.18, 1.46, 2.62);
      baseLook.set(0.48, 1.40, 0.10);
      focusTarget.set(0.48, 1.44, 0.10);
      fov = 21.0;
      break;
    }
    case 'S05': {
      const e = EASE.linear(u);
      basePos.set(THREE.MathUtils.lerp(1.02, 0.94, e), THREE.MathUtils.lerp(1.38, 1.36, e), THREE.MathUtils.lerp(1.52, 1.44, e));
      baseLook.set(2.26, 1.31, 0.62);
      focusTarget.set(2.26, 1.31, 0.62);
      fov = 31.0;
      break;
    }
    case 'S06': {
      basePos.set(0.34, 1.28, 2.62);
      baseLook.set(0.04, 1.64, -0.45);
      focusTarget.set(0.04, 1.58, -0.50);
      fov = 30.0;
      break;
    }
    case 'S07': {
      const e = EASE.easeInCubic(u);
      basePos.set(0.0, THREE.MathUtils.lerp(2.15, 2.02, e), THREE.MathUtils.lerp(9.30, 8.20, e));
      baseLook.set(0.0, THREE.MathUtils.lerp(1.95, 1.92, e), -4.20);
      focusTarget.set(0.0, 1.95, -4.20);
      fov = 42.0;
      break;
    }
    case 'S08': {
      basePos.set(1.10, 1.16, 1.34);
      baseLook.set(1.72, 1.13, 0.54);
      focusTarget.set(1.86, 1.14, 0.52);
      fov = 36.0;
      break;
    }
    case 'S09': {
      const e = EASE.linear(u);
      basePos.set(THREE.MathUtils.lerp(0.38, 0.30, e), THREE.MathUtils.lerp(0.34, 0.30, e), THREE.MathUtils.lerp(2.05, 1.88, e));
      baseLook.set(0.10, 0.62, -2.40);
      focusTarget.set(0.10, 0.55, -2.40);
      fov = 47.0;
      break;
    }
    case 'S10': {
      basePos.set(0.0, 0.88, 3.10);
      baseLook.set(0.0, 3.05, -0.70);
      focusTarget.set(0.0, 3.10, -0.86);
      fov = 56.0;
      break;
    }
    case 'S11': {
      const e = EASE.linear(u);
      basePos.set(THREE.MathUtils.lerp(1.62, 1.34, e), THREE.MathUtils.lerp(1.44, 1.50, e), THREE.MathUtils.lerp(1.02, 1.34, e));
      baseLook.set(0.90, 1.46, -0.55);
      focusTarget.set(0.90, 1.44, -0.55);
      fov = 33.0;
      break;
    }
    case 'S12': {
      const e = EASE.easeOutCubic(u);
      basePos.set(THREE.MathUtils.lerp(2.55, 3.05, e), THREE.MathUtils.lerp(2.70, 2.95, e), THREE.MathUtils.lerp(7.40, 8.60, e));
      baseLook.set(-0.35, 1.35, -5.20);
      focusTarget.set(0.0, 1.60, -3.20);
      fov = 60.0;
      rollDeg = THREE.MathUtils.lerp(-7.0, -5.0, e);
      break;
    }
    case 'S13': {
      basePos.set(0.0, 1.48, 2.75);
      baseLook.set(0.0, 1.44, 0.10);
      focusTarget.set(0.0, 1.44, 0.20);
      fov = 30.0;
      break;
    }
    case 'S14': {
      // crane: push onto the last jar, then crane back until the frame matches S01 frame 0
      let posX = 0.0;
      let posY = 1.60;
      let posZ = 3.60;
      let lookY = 0.46;
      let lookZ = -1.40;
      if (u < 0.42) {
        const e = EASE.easeInOutSine(u / 0.42);
        posX = 0.0;
        posY = THREE.MathUtils.lerp(1.60, 0.86, e);
        posZ = THREE.MathUtils.lerp(3.60, 2.05, e);
        lookY = THREE.MathUtils.lerp(0.46, 0.24, e);
        lookZ = THREE.MathUtils.lerp(-1.40, -1.38, e);
      } else if (u < 0.72) {
        posX = 0.0;
        posY = 0.86;
        posZ = THREE.MathUtils.lerp(2.05, 2.10, (u - 0.42) / 0.30);
        lookY = 0.24;
        lookZ = -1.38;
      } else {
        const e = EASE.easeInOutSine((u - 0.72) / 0.28);
        posX = THREE.MathUtils.lerp(0.0, -0.30, e);
        posY = THREE.MathUtils.lerp(0.86, 1.38, e);
        posZ = THREE.MathUtils.lerp(2.10, 4.05, e);
        lookY = THREE.MathUtils.lerp(0.24, 1.66, e);
        lookZ = THREE.MathUtils.lerp(-1.38, -8.40, e);
        rollDeg = THREE.MathUtils.lerp(0.0, -1.15, e);
      }
      basePos.set(posX, posY, posZ);
      baseLook.set(posX * -0.35, lookY, lookZ);
      focusTarget.set(posX * -0.35, Math.max(0.2, lookY), lookZ);
      fov = 38.5;
      break;
    }
    default: {
      basePos.set(0.0, 1.55, 3.6);
      baseLook.set(0.0, 1.35, -3.0);
      focusTarget.set(0.0, 1.4, -3.0);
      fov = 38.0;
      break;
    }
  }

  const isLoopEdge = frame === 0 || frame >= totalFrames - 36;
  const rig = evaluatePhysicalCameraRig({
    frame,
    totalFrames,
    fps: FPS,
    pos: basePos,
    look: baseLook,
    fov,
    rollDeg,
    breathe: isLoopEdge ? 0.0 : shot.breathe,
    impacts,
    focusTarget,
  });

  return {
    pos: rig.pos,
    look: rig.look,
    fov: rig.fov,
    rollRad: rig.rollRad,
    focusDist: rig.focusDist,
    aperture: shot.aperture,
    shot,
  };
}

const _fwd = new THREE.Vector3();

export function configureHourMarketMonument(title3D, shotId, frame, activeCam, lookVec, hideTitle = false) {
  const MAP = {
    S01: { text: 'FOR $1',        sub: 'ONE HOUR OF YOUR LIFE', dist: 2.35, yOff: 0.72, scale: 0.40, col: '#EAF2EA', acc: '#C8FF1E' },
    S03: { text: 'ONE HOUR',      sub: 'ON THE SHELF',          dist: 1.55, yOff: 0.74, scale: 0.40, col: '#EAF2EA', acc: '#FF9E2C' },
    S05: { text: 'TICKING',       sub: 'INSIDE THE GLASS',      dist: 1.30, yOff: 0.52, scale: 0.34, col: '#EAF2EA', acc: '#FF9E2C' },
    S07: { text: 'FOR FREE',      sub: 'FOUR HOURS A DAY',      dist: 3.20, yOff: 0.90, scale: 0.44, col: '#EAF2EA', acc: '#C8FF1E' },
    S10: { text: 'TIME',          sub: 'NOT FOR SALE',          dist: 1.85, yOff: 0.62, scale: 0.40, col: '#EAF2EA', acc: '#C8FF1E' },
    S12: { text: '$0.00',         sub: 'THE PRICE YOU PAID',    dist: 3.10, yOff: 0.85, scale: 0.46, col: '#EAF2EA', acc: '#FF9E2C' },
  };
  const cfg = MAP[shotId];
  if (hideTitle || !cfg) {
    title3D.mesh.visible = false;
    return;
  }
  let op = 0.90;
  if (shotId === 'S01') op = THREE.MathUtils.smoothstep(frame, 4, 14) * 0.90;
  if (shotId === 'S14') op = 0.90 * (1.0 - THREE.MathUtils.smoothstep(frame, 1000, 1062));
  if (op <= 0.01) {
    title3D.mesh.visible = false;
    return;
  }
  title3D.mesh.visible = true;
  title3D.setText(cfg.text, cfg.sub, cfg.col, cfg.acc);
  _fwd.subVectors(lookVec, activeCam.position).normalize();
  title3D.mesh.position.copy(lookVec).addScaledVector(_fwd, cfg.dist);
  title3D.mesh.position.y = lookVec.y + cfg.yOff;
  title3D.mesh.quaternion.copy(activeCam.quaternion);
  title3D.mesh.scale.setScalar(cfg.scale);
  title3D.mat.uniforms.uOpacity.value = op;
}

// ------------------------------------------------------------------------------
// KINETIC TYPOGRAPHY — V17 ice-retail palette
// ------------------------------------------------------------------------------
export function buildHourMarketKineticBeats(wordTokens) {
  const W_IVORY = { font: 'sans', weight: 800, size: 50, color: '#EAF2EA' };
  const W_LIME = { font: 'display', size: 80, color: '#C8FF1E', glow: '#9BE000', hero: true, fx: 'CHROMATIC' };
  const W_AMBER = { font: 'display', size: 82, color: '#FF9E2C', glow: '#FF7A00', hero: true };
  const W_ICE = { font: 'serifItalic', size: 68, color: '#CFE6FF', glow: '#7FB2FF', hero: true };
  const W_TAG = { font: 'sansItalic', size: 66, color: '#C8FF1E', glow: '#7DB800', hero: true, fx: 'CRUSH' };
  const W_STRIKE = { font: 'sansItalic', size: 66, color: '#F4F8F6', glow: '#FF4D3D', hero: true, fx: 'STRIKE' };

  const tok = (idx, style = W_IVORY, overrideText = null) => ({
    text: overrideText || wordTokens[idx].w,
    t0: wordTokens[idx].t0,
    t1: wordTokens[idx].t1,
    style,
  });

  const makeBeat = (rows, yNorm = 0.795) => {
    const flat = rows.flat();
    return {
      t0: flat[0].t0,
      t1: flat[flat.length - 1].t1,
      yNorm,
      lineGap: 84,
      lines: rows,
    };
  };

  const beats = [
    makeBeat([[tok(0, W_LIME), tok(1, W_LIME)], [tok(2), tok(3)]], 0.80),
    makeBeat([[tok(4), tok(5), tok(6, W_AMBER)]], 0.795),
    makeBeat([[tok(7), tok(8), tok(9, W_ICE)], [tok(10), tok(11), tok(12, W_AMBER)]], 0.795),
    makeBeat([[tok(13), tok(14), tok(15, W_ICE)], [tok(16), tok(17), tok(18, W_LIME)]], 0.795),
    makeBeat([[tok(19), tok(20, W_AMBER), tok(21)]], 0.795),
    makeBeat([[tok(22), tok(23)], [tok(24, W_TAG), tok(25, W_STRIKE)]], 0.795),
    makeBeat([[tok(26), tok(27, W_AMBER)], [tok(28), tok(29, W_ICE), tok(30), tok(31)]], 0.795),
    makeBeat([[tok(32), tok(33)], [tok(34), tok(35, W_LIME)]], 0.795),
    makeBeat([[tok(36, W_ICE)], [tok(37), tok(38)]], 0.795),
    makeBeat([[tok(39), tok(40, W_ICE)], [tok(41), tok(42), tok(43, W_STRIKE)]], 0.795),
    makeBeat([[tok(44, W_TAG)], [tok(45), tok(46, W_LIME), tok(47, W_LIME)]], 0.790),
    makeBeat([[tok(48), tok(49)], [tok(50), tok(51, W_LIME, 'FREE')]], 0.795),
    makeBeat([[tok(52), tok(53)], [tok(54), tok(55, W_ICE)]], 0.790),
    makeBeat([[tok(56), tok(57), tok(58), tok(59, W_STRIKE)]], 0.795),
    makeBeat([[tok(60, W_AMBER), tok(61), tok(62)]], 0.795),
    {
      t0: Math.max(24.4, wordTokens[63].t0 - 0.06),
      t1: 35.70,
      yNorm: 0.775,
      sacredArabic: 'WE GIVE AWAY',
      romanSub: 'THE ONE THING WE CAN NEVER BUY BACK',
    },
  ];

  for (let i = 0; i < beats.length - 1; i++) {
    if (beats[i].t1 + 0.14 > beats[i + 1].t0 - 0.03) {
      beats[i].t1 = beats[i + 1].t0 - 0.18;
    }
  }
  return beats;
}

// ------------------------------------------------------------------------------
// DIRECTOR
// ------------------------------------------------------------------------------
export function createHourMarketDirectorV17(renderer, world, composer, camera, voiceLock, W = 1080, H = 1920) {
  const totalF = voiceLock && voiceLock.total_frames ? voiceLock.total_frames : TOTAL_FRAMES;
  const { shots, seams } = buildShotsAndSeams(voiceLock);
  const beats = buildHourMarketKineticBeats(voiceLock.word_tokens);
  const camAux = camera.clone();

  const prevCamPos = new THREE.Vector3(0.0, 1.66, 4.10);
  let lastFrame = -999;

  const shatterF = voiceLock.shatter_f || 466;
  const dawnF = voiceLock.dawn_f || 771;
  const cameraImpacts = [
    { frame: shatterF, amp: 1.05, decay: 0.17, durationFrames: 26 },
    { frame: dawnF, amp: 0.42, decay: 0.26, durationFrames: 16 },
  ];

  function renderShotIntoTarget(targetRT, shotIdx, frame, tSec, activeCam, hideTitle3D = false) {
    const camCfg = computeShotCamera(shots, shotIdx, frame, cameraImpacts, totalF);
    activeCam.fov = camCfg.fov;
    activeCam.near = 0.06;
    activeCam.far = 60.0;
    activeCam.up.set(0, 1, 0);
    activeCam.position.copy(camCfg.pos);
    activeCam.lookAt(camCfg.look);
    if (Math.abs(camCfg.rollRad) > 1e-5) activeCam.rotateZ(camCfg.rollRad);
    activeCam.updateProjectionMatrix();
    activeCam.updateMatrixWorld(true);

    world.activateSet(camCfg.shot.setId, {
      frame,
      tSec,
      shotId: camCfg.shot.id,
      camPos: activeCam.position,
    });
    configureHourMarketMonument(world.title3D, camCfg.shot.id, frame, activeCam, camCfg.look, hideTitle3D);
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

  function dawnScrub(shotId, frame) {
    if (shotId === 'S13') return 1.0;
    if (shotId !== 'S14') return 0.0;
    return 1.0 - THREE.MathUtils.smoothstep(frame, 1006, 1072);
  }

  function postOpts(camCfg, tSec, extra = {}) {
    const k = dawnScrub(camCfg.shot.id, camCfg.frame ?? 0);
    return {
      gtaoStrength: 0.66,
      focusDist: camCfg.focusDist,
      aperture: camCfg.aperture,
      bloomStrength: THREE.MathUtils.lerp(0.30, 0.24, k),
      exposure: THREE.MathUtils.lerp(1.04, 0.99, k),
      time: tSec,
      vignette: 0.46,
      grain: 0.018,
      chromatic: 0.0012,
      motionVec: [0.0, 0.0],
      audioSub: 0.0,
      audioTrans: 0.0,
      rainAmount: 0.0,
      warmMemoryMix: 0.0,
      scopeCrop: 0.0,
      ...extra,
    };
  }

  function render3DFrame(frameIndex, opts = {}) {
    const f = THREE.MathUtils.clamp(Math.round(frameIndex), 0, totalF - 1);
    const tSec = f / FPS;
    const env = (voiceLock.frame_audio_env && voiceLock.frame_audio_env[f]) || [0.0, 0.0];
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
      const p = THREE.MathUtils.clamp((f - (seam.cutFrame - seam.halfSpan)) / (seam.halfSpan * 2.0), 0.0, 1.0);
      const camOutCfg = renderShotIntoTarget(composer.rtA, seam.outIdx, f, tSec, camera);
      const camInCfg = renderShotIntoTarget(composer.rtB, seam.inIdx, f, tSec, camAux);
      primaryCamCfg = p < 0.5 ? camOutCfg : camInCfg;

      const motionVec = [0.0, 0.0];
      if (lastFrame === f - 1) {
        motionVec[0] = THREE.MathUtils.clamp((primaryCamCfg.pos.x - prevCamPos.x) * 0.14, -0.022, 0.022);
        motionVec[1] = THREE.MathUtils.clamp((primaryCamCfg.pos.y - prevCamPos.y) * 0.10, -0.018, 0.018);
      }
      prevCamPos.copy(primaryCamCfg.pos);
      lastFrame = f;

      composer.composePreRendered(
        camera,
        camAux,
        { mode: seam.mode, progress: p, whipDir: seam.whipDir, zoomSign: seam.zoomSign, flashTint: seam.flashTint },
        postOpts(primaryCamCfg, tSec, {
          focusDist: primaryCamCfg.focusDist,
          aperture: primaryCamCfg.aperture,
          motionVec,
          audioSub,
          audioTrans,
        })
      );
    } else {
      const sIdx = findShotIndex(shots, f, totalF);
      primaryCamCfg = renderShotIntoTarget(composer.rtA, sIdx, f, tSec, camera, hideTitle3D);

      const motionVec = [0.0, 0.0];
      if (lastFrame === f - 1 && f < totalF - 2) {
        motionVec[0] = THREE.MathUtils.clamp((primaryCamCfg.pos.x - prevCamPos.x) * 0.14, -0.022, 0.022);
        motionVec[1] = THREE.MathUtils.clamp((primaryCamCfg.pos.y - prevCamPos.y) * 0.10, -0.018, 0.018);
      }
      prevCamPos.copy(primaryCamCfg.pos);
      lastFrame = f;

      const shatterPulse = f >= shatterF && f <= shatterF + 26 ? Math.exp(-(f - shatterF) * 0.11) : 0.0;
      const isLoopEdge = f === 0 || f >= totalF - 36;

      const nightK = dawnScrub(primaryCamCfg.shot.id, f);
      composer.composePreRendered(camera, null, null, postOpts(primaryCamCfg, isLoopEdge ? 0.0 : tSec, {
        bloomStrength: THREE.MathUtils.lerp(0.42, 0.30, nightK) + shatterPulse * 0.22,
        exposure: THREE.MathUtils.lerp(1.10, 1.02, nightK) + shatterPulse * 0.20,
        grain: (f === 0 || f === totalF - 1) ? 0.0 : 0.012,
        chromatic: 0.0012 + shatterPulse * 0.0024,
        motionVec: isLoopEdge ? [0.0, 0.0] : motionVec,
        audioSub: isLoopEdge ? 0.0 : audioSub,
        audioTrans: isLoopEdge ? 0.0 : audioTrans,
      }));
    }

    return { frame: f, tSec, shotId: primaryCamCfg.shot.id, audioTrans, audioSub, camera };
  }

  function drawHudOverlays(ctx, state, hudOpts = { showCaptions: true }) {
    ctx.clearRect(0, 0, W, H);

    if (hudOpts.coverMode) {
      drawGodV2PosterCover(
        ctx,
        {
          kicker: 'ONE HOUR FOR $1',
          heroTop: 'THE HOUR',
          heroAccent: 'MARKET',
          subLine: 'Four hours a day. For free.',
          accentHex: '#C8FF1E',
        },
        W,
        H
      );
      return;
    }

    if (!hudOpts.showCaptions) return;

    if (state.shotId === 'S08') {
      const s08 = shots[7];
      const a = THREE.MathUtils.smoothstep(state.frame, s08.f0 + 3, s08.f0 + 11) *
        (1.0 - THREE.MathUtils.smoothstep(state.frame, s08.f1 - 10, s08.f1 - 3));
      if (a > 0.02) {
        drawGodV2SpatialCallout(ctx, camera, world.jarAnchor, 'SHELF TAG // SCROLL PACK', '4 HRS = $0.00', W, H, a, '#C8FF1E');
      }
    }

    drawGodV2KineticTypography(ctx, beats, state.tSec, state.audioTrans, state.audioSub, W, H);
  }

  function runAllShotsBiomechanicsAudit() {
    const reports = [];
    for (let i = 0; i < shots.length; i++) {
      const midF = Math.floor((shots[i].f0 + shots[i].f1) * 0.5);
      render3DFrame(midF, { hideTitle3D: true });
      reports.push(...world.auditVisibleCharacters(shots[i].id));
    }
    render3DFrame(totalF - 5, { hideTitle3D: true });
    reports.push(...world.auditVisibleCharacters('S14_LOOP_RETURN_AISLE'));
    return reports;
  }

  return { render3DFrame, drawHudOverlays, runAllShotsBiomechanicsAudit, shots, seams, beats };
}
