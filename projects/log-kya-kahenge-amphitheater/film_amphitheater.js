import * as THREE from 'three';
import {
  CinematicCurves,
  evaluatePhysicalCameraRig,
  evalSpeedRampDive,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  drawGodV2SpatialCallout,
  drawGodV2KineticTypography,
  drawGodV2PosterCover,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js';
import {
  FPS,
  TOTAL_FRAMES,
} from './film_amphitheater_world.js';

export const SHOT_TEMPLATES = [
  { id: 'S01', f0: 0,   f1: 39,   setId: 'SET_TRIBUNAL_AMPHITHEATER',       fov: 38, aperture: 0.0018, breathe: 0.0035 },
  { id: 'S02', f0: 39,  f1: 112,  setId: 'SET_TRIBUNAL_AMPHITHEATER',       fov: 34, aperture: 0.0022, breathe: 0.0020 },
  { id: 'S03', f0: 112, f1: 154,  setId: 'SET_SHACKLED_ALTAR_STAGE',        fov: 40, aperture: 0.0018, breathe: 0.0036 },
  { id: 'S04', f0: 154, f1: 188,  setId: 'SET_PETRIFIED_DREAMS_ATELIER',    fov: 38, aperture: 0.0020, breathe: 0.0018 },
  { id: 'S05', f0: 188, f1: 246,  setId: 'SET_CLOCKWORK_RIBCAGE_CORRIDOR',  fov: 40, aperture: 0.0017, breathe: 0.0045 },
  { id: 'S06', f0: 246, f1: 315,  setId: 'SET_CLOCKWORK_RIBCAGE_CORRIDOR',  fov: 44, aperture: 0.0015, breathe: 0.0022 },
  { id: 'S07', f0: 315, f1: 414,  setId: 'SET_TRIBUNAL_AMPHITHEATER',       fov: 25, aperture: 0.0032, breathe: 0.0015 },
  { id: 'S08', f0: 414, f1: 492,  setId: 'SET_TRIBUNAL_AMPHITHEATER',       fov: 38, aperture: 0.0019, breathe: 0.0028 },
  { id: 'S09', f0: 492, f1: 557,  setId: 'SET_TRIBUNAL_AMPHITHEATER',       fov: 44, aperture: 0.0016, breathe: 0.0042 },
  { id: 'S10', f0: 557, f1: 612,  setId: 'SET_ISOLATION_WARD_NIGHT',        fov: 32, aperture: 0.0028, breathe: 0.0015 },
  { id: 'S11', f0: 612, f1: 727,  setId: 'SET_PETRIFIED_DREAMS_ATELIER',    fov: 38, aperture: 0.0020, breathe: 0.0020 },
  { id: 'S12', f0: 727, f1: 814,  setId: 'SET_RAIN_CIRCLE_OF_EMPTY_CHAIRS', fov: 42, aperture: 0.0016, breathe: 0.0036 },
  { id: 'S13', f0: 814, f1: 910,  setId: 'SET_RAIN_CIRCLE_OF_EMPTY_CHAIRS', fov: 34, aperture: 0.0024, breathe: 0.0000 },
  { id: 'S14', f0: 910, f1: 1140, setId: 'SET_TRIBUNAL_AMPHITHEATER',       fov: 38, aperture: 0.0018, breathe: 0.0000 },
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

  const seams = [
    { cutFrame: shots[2].f0,  halfSpan: 4, mode: 1, outIdx: 1,  inIdx: 2,  whipDir: [1.0, 0.0] },
    { cutFrame: shots[4].f0,  halfSpan: 4, mode: 7, outIdx: 3,  inIdx: 4,  flashTint: 0xd4af37 },
    { cutFrame: shots[8].f0,  halfSpan: 3, mode: 5, outIdx: 7,  inIdx: 8,  flashTint: 0xffffff },
    { cutFrame: shots[10].f0, halfSpan: 4, mode: 8, outIdx: 9,  inIdx: 10, flashTint: 0xb81d24 },
    { cutFrame: shots[13].f0, halfSpan: 6, mode: 6, outIdx: 12, inIdx: 13, flashTint: 0xfff0cc },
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

export function computeShotCamera(shots, shotIdx, frame, impacts = [], totalFrames = TOTAL_FRAMES) {
  const shot = shots[shotIdx];
  const u = THREE.MathUtils.clamp((frame - shot.f0) / Math.max(1, shot.f1 - shot.f0 - 1), 0, 1);

  const basePos = new THREE.Vector3();
  const baseLook = new THREE.Vector3();
  const focusTarget = new THREE.Vector3();
  let fov = shot.fov;
  let rollDeg = 0.0;

  switch (shot.id) {
    case 'S01': {
      // Canonical Frame 0 anchor [0.38, 1.72, 3.62] -> [0.0, 1.18, 0.0]
      const e = frame === 0 ? 0.0 : evalSpeedRampDive(u, { rampStart: 0.48, rampEnd: 0.86, crawlShare: 0.20 });
      basePos.set(
        THREE.MathUtils.lerp(0.38, 0.10, e),
        THREE.MathUtils.lerp(1.72, 1.62, e),
        THREE.MathUtils.lerp(3.62, 2.58, e)
      );
      baseLook.set(0.0, THREE.MathUtils.lerp(1.18, 1.44, e), 0.0);
      focusTarget.set(0.0, 1.55, 0.0);
      break;
    }
    case 'S02': {
      basePos.set(-1.52, 1.52, 2.68);
      baseLook.set(-0.22, 1.36, 0.12);
      focusTarget.set(0.18, 1.60, 0.0);
      break;
    }
    case 'S03': {
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(0.16, 0.02, e),
        THREE.MathUtils.lerp(1.36, 1.42, e),
        THREE.MathUtils.lerp(3.68, 3.22, e)
      );
      baseLook.set(0.0, 1.34, 0.0);
      focusTarget.set(-0.32, 1.45, 0.0);
      break;
    }
    case 'S04': {
      basePos.set(-0.56, 1.32, 3.24);
      baseLook.set(0.04, 0.86, -0.14);
      focusTarget.set(-0.08, 0.94, -0.38);
      break;
    }
    case 'S05': {
      const e = CinematicCurves.travel(u);
      basePos.set(
        THREE.MathUtils.lerp(0.46, -0.18, e),
        THREE.MathUtils.lerp(1.38, 1.34, e),
        THREE.MathUtils.lerp(3.62, 3.88, e)
      );
      baseLook.set(0.10, 1.30, -0.45);
      focusTarget.set(-0.26, 1.35, 0.0);
      break;
    }
    case 'S06': {
      basePos.set(-0.46, 1.02, 3.68);
      baseLook.set(0.0, 1.24, -0.42);
      focusTarget.set(0.0, 1.22, 0.32);
      break;
    }
    case 'S07': {
      basePos.set(0.14, 1.76, 1.72);
      baseLook.set(0.0, 1.68, 0.02);
      focusTarget.set(0.0, 1.79, 0.04);
      break;
    }
    case 'S08': {
      const e = CinematicCurves.intoCut(u);
      basePos.set(
        THREE.MathUtils.lerp(1.38, 1.08, e),
        THREE.MathUtils.lerp(1.32, 1.38, e),
        THREE.MathUtils.lerp(3.38, 2.94, e)
      );
      baseLook.set(0.08, 1.44, -0.25);
      focusTarget.set(0.0, 1.48, -0.35);
      break;
    }
    case 'S09': {
      const e = CinematicCurves.outOfCut(u);
      const ang = THREE.MathUtils.lerp(-0.34, 0.54, e);
      const rad = THREE.MathUtils.lerp(3.92, 4.36, e);
      basePos.set(Math.sin(ang) * rad, THREE.MathUtils.lerp(1.34, 1.58, e), Math.cos(ang) * rad);
      baseLook.set(0.0, 1.48, -0.35);
      focusTarget.set(0.0, 1.45, -0.20);
      rollDeg = THREE.MathUtils.lerp(-1.2, 0.8, e);
      break;
    }
    case 'S10': {
      basePos.set(-0.14, 1.05, 1.62);
      baseLook.set(0.04, 0.79, 0.06);
      focusTarget.set(-0.04, 0.74, 0.18);
      break;
    }
    case 'S11': {
      basePos.set(-0.14, 1.28, 3.24);
      baseLook.set(-0.06, 0.88, -0.14);
      focusTarget.set(0.24, 1.02, -0.35);
      break;
    }
    case 'S12': {
      const e = CinematicCurves.outOfCut(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.28, 0.18, e),
        THREE.MathUtils.lerp(1.94, 2.24, e),
        THREE.MathUtils.lerp(4.15, 4.68, e)
      );
      baseLook.set(0.0, 0.88, 0.0);
      focusTarget.set(0.0, 1.18, 0.0);
      break;
    }
    case 'S13': {
      basePos.set(0.76, 1.12, 2.74);
      baseLook.set(0.12, 0.68, -0.06);
      focusTarget.set(0.0, 0.56, 0.02);
      break;
    }
    case 'S14': {
      // Exact Loop Return to Frame 0 [0.38, 1.72, 3.62] -> [0.0, 1.18, 0.0]!
      const loopT = THREE.MathUtils.smoothstep(frame, totalFrames - 36, totalFrames - 1);
      const craneU = THREE.MathUtils.clamp(u / 0.82, 0.0, 1.0);
      const midX = THREE.MathUtils.lerp(-0.52, 0.34, craneU);
      const midY = THREE.MathUtils.lerp(1.88, 1.76, craneU);
      const midZ = THREE.MathUtils.lerp(3.32, 3.55, craneU);
      basePos.set(
        THREE.MathUtils.lerp(midX, 0.38, loopT),
        THREE.MathUtils.lerp(midY, 1.72, loopT),
        THREE.MathUtils.lerp(midZ, 3.62, loopT)
      );
      baseLook.set(
        0.0,
        THREE.MathUtils.lerp(0.76, 1.18, loopT),
        THREE.MathUtils.lerp(0.06, 0.0, loopT)
      );
      focusTarget.set(0.0, THREE.MathUtils.lerp(0.65, 1.55, loopT), THREE.MathUtils.lerp(0.06, 0.0, loopT));
      fov = 38;
      break;
    }
  }

  const rig = evaluatePhysicalCameraRig({
    frame,
    totalFrames,
    fps: FPS,
    pos: basePos,
    look: baseLook,
    fov,
    rollDeg,
    breathe: frame === 0 || frame >= totalFrames - 36 ? 0.0 : shot.breathe,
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

const _fwdDir = new THREE.Vector3();

export function configure3DBackgroundMonument(title3D, shotId, frame, activeCam, lookVec, hideTitle = false) {
  if (hideTitle) {
    title3D.mesh.visible = false;
    return;
  }
  const MAP = {
    S01: { text: '1000 AANKHEIN', sub: 'ADALAT-E-SAMAAJ', dist: 1.75, yOff: 0.78, scale: 0.37, col: '#E8DEC8', acc: '#D4AF37' },
    S03: { text: 'ZANJEER',       sub: 'SONE KI QAID',    dist: 1.45, yOff: 0.66, scale: 0.39, col: '#E8DEC8', acc: '#B81D24' },
    S05: { text: '40 SAAL',       sub: 'GHARI KA DIL',    dist: 1.55, yOff: 0.88, scale: 0.38, col: '#E8DEC8', acc: '#D4AF37' },
    S09: { text: '0 LOG',         sub: 'KHALI KURSIYAN',  dist: 1.25, yOff: 0.68, scale: 0.44, col: '#FFFFFF', acc: '#B81D24' },
    S11: { text: 'BOJH',          sub: '03:12 AM TANHAI', dist: 1.45, yOff: 0.56, scale: 0.38, col: '#E8DEC8', acc: '#B81D24' },
    S12: { text: 'TANHA',         sub: 'KOI SATH NAHI',   dist: 1.75, yOff: 0.82, scale: 0.43, col: '#E8DEC8', acc: '#D4AF37' },
  };
  const cfg = MAP[shotId];
  if (!cfg) {
    title3D.mesh.visible = false;
    return;
  }
  const op = shotId === 'S01'
    ? THREE.MathUtils.smoothstep(frame, 3, 12) * 0.88
    : 0.88;
  if (op <= 0.01) {
    title3D.mesh.visible = false;
    return;
  }

  title3D.mesh.visible = true;
  title3D.setText(cfg.text, cfg.sub, cfg.col, cfg.acc);

  _fwdDir.subVectors(lookVec, activeCam.position).normalize();
  title3D.mesh.position.copy(lookVec).addScaledVector(_fwdDir, cfg.dist);
  title3D.mesh.position.y = lookVec.y + cfg.yOff;
  title3D.mesh.quaternion.copy(activeCam.quaternion);
  title3D.mesh.scale.setScalar(cfg.scale);
  title3D.mat.uniforms.uOpacity.value = op;
}

export function buildAmphitheaterKineticBeats(wordTokens) {
  const W_IVORY   = { font: 'sans', weight: 800, size: 50, color: '#F3EFE6' };
  const W_GOLD    = { font: 'display', size: 78, color: '#D4AF37', glow: '#D4AF37', hero: true, fx: 'CHROMATIC' };
  const W_SERIF   = { font: 'serifItalic', size: 68, color: '#E8DEC8', glow: '#D4AF37', hero: true };
  const W_CRIMSON = { font: 'sansItalic', size: 68, color: '#EF233C', glow: '#B81D24', hero: true, fx: 'CRUSH' };
  const W_STRIKE  = { font: 'sansItalic', size: 66, color: '#F8FAFC', glow: '#B81D24', hero: true, fx: 'STRIKE' };
  const W_ICE     = { font: 'serifItalic', size: 66, color: '#DBEAFE', glow: '#93C5FD', hero: true };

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

  const l10Start = wordTokens[87] ? wordTokens[87].t0 - 0.03 : 30.35;
  const l10End = wordTokens[92] ? Math.max(wordTokens[92].t1 + 1.85, l10Start + 4.8) : 35.8;

  const beats = [
    makeBeat([[tok(0, W_GOLD), tok(1, W_GOLD), tok(2, W_GOLD)]], 0.80),
    makeBeat([
      [tok(3), tok(4, W_SERIF, 'Sawal'), tok(5)],
      [tok(6), tok(7), tok(8, W_SERIF, 'Poochna,')],
    ], 0.795),
    makeBeat([[tok(9), tok(10, W_GOLD), tok(11)]], 0.795),
    makeBeat([[tok(12), tok(13, W_SERIF, 'Bache'), tok(14)]], 0.795),
    makeBeat([
      [tok(15), tok(16), tok(17, W_GOLD)],
      [tok(18), tok(19)],
    ], 0.795),
    makeBeat([
      [tok(20), tok(21, W_CRIMSON), tok(22), tok(23)],
      [tok(24, W_STRIKE), tok(25, W_STRIKE), tok(26)],
    ], 0.795),
    // S07 (85mm Macro Portrait — Face-Dodge yNorm = 0.875 below chin/beard!):
    makeBeat([
      [tok(27), tok(28), tok(29), tok(30)],
      [tok(31, W_SERIF, 'Sawal'), tok(32), tok(33)],
    ], 0.875),
    makeBeat([[tok(34, W_GOLD), tok(35, W_GOLD), tok(36, W_GOLD)]], 0.865),
    makeBeat([
      [tok(37), tok(38, W_SERIF, 'Jawab'), tok(39), tok(40)],
      [tok(41, W_GOLD), tok(42, W_GOLD)],
    ], 0.795),
    makeBeat([[tok(43), tok(44, W_ICE, 'Batata'), tok(45)]], 0.795),
    makeBeat([
      [tok(46), tok(47, W_SERIF, 'Bhai,')],
      [tok(48, W_GOLD), tok(49, W_GOLD), tok(50, W_CRIMSON), tok(51, W_GOLD)],
    ], 0.795),
    makeBeat([
      [tok(52), tok(53, W_STRIKE), tok(54)],
      [tok(55), tok(56, W_ICE, 'Kesa'), tok(57, W_ICE, 'Ha?')],
    ], 0.80),
    makeBeat([
      [tok(58), tok(59, W_STRIKE), tok(60), tok(61)],
      [tok(62), tok(63, W_CRIMSON), tok(64), tok(65)],
    ], 0.795),
    makeBeat([[tok(66), tok(67, W_CRIMSON), tok(68), tok(69)]], 0.795),
    makeBeat([
      [tok(70), tok(71, W_STRIKE), tok(72)],
      [tok(73), tok(74), tok(75), tok(76, W_ICE, 'Khara'), tok(77)],
    ], 0.795),
    makeBeat([
      [tok(78, W_SERIF, 'Akhir'), tok(79), tok(80)],
      [tok(81), tok(82), tok(83)],
    ], 0.80),
    makeBeat([[tok(84, W_GOLD), tok(85, W_SERIF, 'Insan'), tok(86, W_GOLD)]], 0.80),
    {
      t0: l10Start,
      t1: Math.min(36.35, l10End),
      yNorm: 0.775,
      sacredArabic: 'إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ',
      romanSub: "Inna lillahi wa inna ilayhi raji'un",
    },
  ];

  for (let i = 0; i < beats.length - 1; i++) {
    if (beats[i].t1 + 0.16 > beats[i + 1].t0 - 0.03) {
      beats[i].t1 = beats[i + 1].t0 - 0.195;
    }
  }
  return beats;
}

export function createAmphitheaterDirectorV15(renderer, world, composer, camera, voiceLock, W = 1080, H = 1920) {
  const totalF = voiceLock && voiceLock.total_frames ? voiceLock.total_frames : TOTAL_FRAMES;
  const { shots, seams } = buildShotsAndSeams(voiceLock);
  const beats = buildAmphitheaterKineticBeats(voiceLock.word_tokens);
  const camAux = camera.clone();

  const prevCamPos = new THREE.Vector3(0.38, 1.72, 3.62);
  let lastFrame = -999;

  const shatterF = voiceLock.shatter_f || 494;
  const stoneDropF = voiceLock.stone_drop_f || 649;
  const cameraImpacts = [
    { frame: shatterF, amp: 0.95, decay: 0.19, durationFrames: 24 },
    { frame: stoneDropF, amp: 0.58, decay: 0.24, durationFrames: 18 },
  ];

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
        {
          mode: seam.mode,
          progress: p,
          whipDir: seam.whipDir,
          zoomSign: seam.zoomSign,
          flashTint: seam.flashTint,
        },
        {
          gtaoStrength: 0.48,
          focusDist: primaryCamCfg.focusDist,
          aperture: primaryCamCfg.aperture,
          bloomStrength: 0.36,
          exposure: 1.08,
          time: tSec,
          vignette: 0.30,
          grain: 0.010,
          chromatic: 0.0018,
          motionVec,
          audioSub,
          audioTrans,
          rainAmount: 0.0,
          warmMemoryMix: 0.0,
          scopeCrop: 0.0,
        }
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
      const isRainShot = primaryCamCfg.shot.id === 'S12';

      composer.composePreRendered(camera, null, null, {
        gtaoStrength: 0.48,
        focusDist: primaryCamCfg.focusDist,
        aperture: primaryCamCfg.aperture,
        bloomStrength: 0.32 + shatterPulse * 0.24,
        exposure: 1.08 + shatterPulse * 0.18,
        time: isLoopEdge ? 0.0 : tSec,
        vignette: 0.30,
        grain: (f === 0 || f === totalF - 1) ? 0.0 : 0.010,
        chromatic: 0.0011 + shatterPulse * 0.0026,
        motionVec: isLoopEdge ? [0.0, 0.0] : motionVec,
        audioSub: isLoopEdge ? 0.0 : audioSub,
        audioTrans: isLoopEdge ? 0.0 : audioTrans,
        rainAmount: isRainShot ? 0.22 : 0.0,
        warmMemoryMix: primaryCamCfg.shot.id === 'S03' ? 0.14 : 0.0,
        scopeCrop: 0.0,
      });
    }

    return {
      frame: f,
      tSec,
      shotId: primaryCamCfg.shot.id,
      audioTrans,
      audioSub,
      camera,
    };
  }

  function drawHudOverlays(ctx, state, hudOpts = { showCaptions: true }) {
    ctx.clearRect(0, 0, W, H);

    if (hudOpts.coverMode) {
      drawGodV2PosterCover(
        ctx,
        {
          kicker: '1000 AANKHON KI KHALI ADALAT',
          heroTop: 'LOG KYA',
          heroAccent: 'Kahenge?',
          subLine: 'Koi Kuch Nahi Kehta.',
          accentHex: '#D4AF37',
        },
        W,
        H
      );
      return;
    }

    if (!hudOpts.showCaptions) return;

    if (state.shotId === 'S10') {
      const s10 = shots[9];
      const pAlpha = (
        THREE.MathUtils.smoothstep(state.frame, s10.f0 + 4, s10.f0 + 14) *
        (1.0 - THREE.MathUtils.smoothstep(state.frame, s10.f1 - 12, s10.f1 - 3))
      );
      if (pAlpha > 0.02) {
        drawGodV2SpatialCallout(
          ctx,
          camera,
          world.wardPhoneAnchor,
          '02:14 AM // SILENT',
          '0 CALLS',
          W,
          H,
          pAlpha,
          '#D4AF37'
        );
      }
    }

    drawGodV2KineticTypography(
      ctx,
      beats,
      state.tSec,
      state.audioTrans,
      state.audioSub,
      W,
      H
    );
  }

  function runAllShotsBiomechanicsAudit() {
    const allReports = [];
    for (let i = 0; i < shots.length; i++) {
      const midF = Math.floor((shots[i].f0 + shots[i].f1) * 0.5);
      render3DFrame(midF, { hideTitle3D: true });
      const reps = world.auditVisibleCharacters(shots[i].id);
      allReports.push(...reps);
    }
    render3DFrame(totalF - 5, { hideTitle3D: true });
    allReports.push(...world.auditVisibleCharacters('S14_LOOP_RETURN_DAIS'));
    return allReports;
  }

  return {
    render3DFrame,
    drawHudOverlays,
    runAllShotsBiomechanicsAudit,
    shots,
    seams,
    beats,
  };
}
