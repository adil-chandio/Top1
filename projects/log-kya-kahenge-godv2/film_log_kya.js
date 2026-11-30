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
} from './film_log_kya_world.js';

export const SHOT_TEMPLATES = [
  { id: 'S01_CHHAT_RAIN_HOOK',             f0: 0,   f1: 39,   setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 38, aperture: 0.0019, breathe: 0.0040 },
  { id: 'S02_CHHAT_CHAI_SAWAL',            f0: 39,  f1: 112,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 32, aperture: 0.0024, breathe: 0.0045 },
  { id: 'S03_SHAADI_PUPPET_STAGE',         f0: 112, f1: 154,  setId: 'SET_SHAADI_PUPPET_STAGE',    fov: 40, aperture: 0.0018, breathe: 0.0038 },
  { id: 'S04_FATHER_CHILD_DREAMS',         f0: 154, f1: 188,  setId: 'SET_FAMILY_STUDY_ROOM',      fov: 36, aperture: 0.0021, breathe: 0.0042 },
  { id: 'S05_DECADES_CORRIDOR_WALK',       f0: 188, f1: 246,  setId: 'SET_DECADES_CLOCKWORK_HALL', fov: 40, aperture: 0.0018, breathe: 0.0050 },
  { id: 'S06_SHADOW_LOG_POINTING',         f0: 246, f1: 315,  setId: 'SET_DECADES_CLOCKWORK_HALL', fov: 43, aperture: 0.0016, breathe: 0.0055 },
  { id: 'S07_ELDER_REMBRANDT_EYES',        f0: 315, f1: 414,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 26, aperture: 0.0032, breathe: 0.0028 },
  { id: 'S08_SMOKED_MIRROR_VACUUM',        f0: 414, f1: 492,  setId: 'SET_VORONOI_MONOLITH_ARENA', fov: 36, aperture: 0.0020, breathe: 0.0030 },
  { id: 'S09_VORONOI_SHATTER_BULLET_TIME', f0: 492, f1: 557,  setId: 'SET_VORONOI_MONOLITH_ARENA', fov: 42, aperture: 0.0018, breathe: 0.0045 },
  { id: 'S10_SILENT_PHONE_2AM_HAND',       f0: 557, f1: 612,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 29, aperture: 0.0030, breathe: 0.0025 },
  { id: 'S11_3AM_BILLS_HEAD_IN_HANDS',     f0: 612, f1: 727,  setId: 'SET_FAMILY_STUDY_ROOM',      fov: 37, aperture: 0.0022, breathe: 0.0052 },
  { id: 'S12_SOLITARY_MONSOON_RAIN',       f0: 727, f1: 814,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 43, aperture: 0.0016, breathe: 0.0040 },
  { id: 'S13_EMPTY_CHAIR_MOURNERS',        f0: 814, f1: 910,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 33, aperture: 0.0025, breathe: 0.0000 },
  { id: 'S14_JANAZAH_FAJR_INNA_LILLAHI',   f0: 910, f1: 1140, setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 38, aperture: 0.0020, breathe: 0.0000 },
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

  // V14.0 SINGULARITY Dual-FBO Shader Seam Transitions (`Modes 1..8` in `god_v2_postfx_sdk.js`)
  const seams = [
    { cutFrame: shots[2].f0,  halfSpan: 5, mode: 1, outIdx: 1,  inIdx: 2,  whipDir: [1.0, 0.0] },
    { cutFrame: shots[4].f0,  halfSpan: 5, mode: 7, outIdx: 3,  inIdx: 4,  flashTint: 0xffb703 },
    { cutFrame: shots[7].f0,  halfSpan: 5, mode: 3, outIdx: 6,  inIdx: 7 },
    { cutFrame: shots[8].f0,  halfSpan: 4, mode: 5, outIdx: 7,  inIdx: 8 },
    { cutFrame: shots[10].f0, halfSpan: 5, mode: 8, outIdx: 9,  inIdx: 10, flashTint: 0xff9e00 },
    { cutFrame: shots[12].f0, halfSpan: 7, mode: 6, outIdx: 11, inIdx: 12, flashTint: 0xffcf86 },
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
    case 'S01_CHHAT_RAIN_HOOK': {
      // Exact Frame 0 canonical anchor: [0.42, 1.36, 3.12] -> [0.0, 0.92, 0.22]
      // V14.0 Speed-Ramped Push-In (`evalSpeedRampDive`) into the Elder Father as Society Whisper Ribbons converge!
      const e = evalSpeedRampDive(u, { rampStart: 0.56, rampEnd: 0.88, crawlShare: 0.22 });
      basePos.set(
        THREE.MathUtils.lerp(0.42, 0.06, e),
        THREE.MathUtils.lerp(1.36, 1.18, e),
        THREE.MathUtils.lerp(3.12, 2.34, e)
      );
      baseLook.set(0.0, THREE.MathUtils.lerp(0.92, 0.98, e), THREE.MathUtils.lerp(0.22, 0.26, e));
      focusTarget.set(0.0, 0.98, 0.24);
      break;
    }
    case 'S02_CHHAT_CHAI_SAWAL': {
      // Over-the-steaming-chai-table medium portrait: hot chai wisps in right FG, Father seated anatomically on left!
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(0.92, 0.76, e),
        THREE.MathUtils.lerp(0.96, 1.00, e),
        THREE.MathUtils.lerp(2.26, 2.02, e)
      );
      baseLook.set(0.18, 0.82, 0.44);
      focusTarget.set(0.06, 0.94, 0.26);
      break;
    }
    case 'S03_SHAADI_PUPPET_STAGE': {
      // Starts framing Groom & Bride seated anatomically on the crimson bridal sofa, tilts up to expose overhead strings & giant hands!
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.22, 0.18, e),
        THREE.MathUtils.lerp(1.24, 1.54, e),
        THREE.MathUtils.lerp(3.62, 3.28, e)
      );
      baseLook.set(0.0, THREE.MathUtils.lerp(1.18, 1.72, e), -0.22);
      focusTarget.set(0.0, 1.24, -0.24);
      break;
    }
    case 'S04_FATHER_CHILD_DREAMS': {
      // Warm Desi study room: boxed guitar/trunk in FG, Father's hand on his seated Schoolboy Son's shoulder!
      const e = CinematicCurves.arrive(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.56, -0.34, e),
        THREE.MathUtils.lerp(1.26, 1.18, e),
        THREE.MathUtils.lerp(3.18, 2.84, e)
      );
      baseLook.set(-0.04, 0.90, -0.24);
      focusTarget.set(-0.04, 0.98, -0.38);
      break;
    }
    case 'S05_DECADES_CORRIDOR_WALK': {
      // Tracking ahead of walking Father down the sandstone colonnade while 2.5m Roman clock hands spin behind!
      const e = CinematicCurves.travel(u);
      basePos.set(
        THREE.MathUtils.lerp(0.58, -0.36, e),
        THREE.MathUtils.lerp(1.36, 1.30, e),
        THREE.MathUtils.lerp(3.55, 3.85, e)
      );
      baseLook.set(0.0, 1.18, -0.35);
      focusTarget.set(0.0, 1.24, 0.0);
      break;
    }
    case 'S06_SHADOW_LOG_POINTING': {
      // Low wide diagonal push with slight psychological Dutch tension (-1.8 deg) as 4 "Log" figures point inward!
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.56, 0.40, e),
        THREE.MathUtils.lerp(1.04, 1.12, e),
        THREE.MathUtils.lerp(3.68, 3.22, e)
      );
      baseLook.set(0.0, 1.08, -0.18);
      focusTarget.set(0.0, 1.18, 0.25);
      rollDeg = THREE.MathUtils.lerp(-1.8, 0.8, e);
      break;
    }
    case 'S07_ELDER_REMBRANDT_EYES': {
      // Intimate 85mm (fov=26) Deakins Rembrandt portrait as Elder Father lifts his weathered eyes straight into the lens!
      const e = CinematicCurves.intoCut(u);
      basePos.set(
        THREE.MathUtils.lerp(0.16, -0.04, e),
        THREE.MathUtils.lerp(1.16, 1.20, e),
        THREE.MathUtils.lerp(2.04, 1.80, e)
      );
      baseLook.set(0.0, 1.12, 0.20);
      focusTarget.set(0.0, 1.16, 0.20);
      break;
    }
    case 'S08_SMOKED_MIRROR_VACUUM': {
      // Backlit Father facing the thin dark smoked-obsidian mirror in brass arch as molten gold veins build into silence!
      const e = CinematicCurves.intoCut(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.58, -0.22, e),
        THREE.MathUtils.lerp(1.42, 1.50, e),
        THREE.MathUtils.lerp(5.45, 4.78, e)
      );
      baseLook.set(0.08, 1.34, 0.22);
      focusTarget.set(0.0, 1.40, 0.0);
      break;
    }
    case 'S09_VORONOI_SHATTER_BULLET_TIME': {
      // 75-degree Bullet-Time orbital sweep past all 36 flying dark mirror & gold shards + physical shatter shake!
      const e = CinematicCurves.outOfCut(u);
      const ang = THREE.MathUtils.lerp(-0.36, 0.80, e);
      const rad = THREE.MathUtils.lerp(4.92, 5.42, e);
      basePos.set(Math.sin(ang) * rad, THREE.MathUtils.lerp(1.50, 1.70, e), Math.cos(ang) * rad);
      baseLook.set(0.0, 1.38, 0.0);
      focusTarget.set(0.0, 1.42, 0.0);
      break;
    }
    case 'S10_SILENT_PHONE_2AM_HAND': {
      // Wong Kar-Wai 2 AM tabletop insert: silent smartphone, folded brass spectacles & stone-cold chai cup!
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.54, 0.08, e),
        THREE.MathUtils.lerp(1.10, 1.18, e),
        THREE.MathUtils.lerp(2.06, 2.22, e)
      );
      baseLook.set(-0.20, 0.64, 0.56);
      focusTarget.set(-0.22, 0.62, 0.65);
      break;
    }
    case 'S11_3AM_BILLS_HEAD_IN_HANDS': {
      // 3 AM Desi study: crashing 240Hz stones in brass scale on left, Father anatomically seated head-in-hands on right!
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.40, 0.12, e),
        THREE.MathUtils.lerp(1.26, 1.18, e),
        THREE.MathUtils.lerp(3.32, 2.94, e)
      );
      baseLook.set(-0.06, 0.88, -0.22);
      focusTarget.set(0.18, 0.96, -0.32);
      rollDeg = -1.2;
      break;
    }
    case 'S12_SOLITARY_MONSOON_RAIN': {
      // High-wide Deakins monsoon courtyard pullback: lone Father wrapped in Kashmiri shawl surrounded by empty chairs!
      const e = CinematicCurves.travel(u);
      basePos.set(
        THREE.MathUtils.lerp(0.05, 0.40, e),
        THREE.MathUtils.lerp(2.14, 2.64, e),
        THREE.MathUtils.lerp(3.92, 4.72, e)
      );
      baseLook.set(0.0, 1.00, 0.22);
      focusTarget.set(0.0, 1.18, 0.25);
      break;
    }
    case 'S13_EMPTY_CHAIR_MOURNERS': {
      // Ozu low-horizon pillow shot of absence: empty wooden chair holding his folded shawl, 4 bowed mourners inside courtyard!
      const e = CinematicCurves.settle(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.48, 0.14, e),
        THREE.MathUtils.lerp(1.24, 1.28, e),
        THREE.MathUtils.lerp(2.92, 2.74, e)
      );
      baseLook.set(0.0, 0.88, -0.18);
      focusTarget.set(0.06, 0.62, 0.28);
      fov = 38;
      break;
    }
    case 'S14_JANAZAH_FAJR_INNA_LILLAHI':
    default: {
      // Reverent Fajr dawn crane over rose-covered Janazah bier + mosque horizon, converging in final 38f to exact Frame 0!
      const loopT = THREE.MathUtils.smoothstep(frame, totalFrames - 40, totalFrames - 1);
      const craneU = CinematicCurves.inShot(Math.min(1.0, u * 1.25));
      const midX = THREE.MathUtils.lerp(0.36, -0.20, craneU);
      const midY = THREE.MathUtils.lerp(1.46, 1.80, craneU);
      const midZ = THREE.MathUtils.lerp(2.92, 3.22, craneU);
      basePos.set(
        THREE.MathUtils.lerp(midX, 0.42, loopT),
        THREE.MathUtils.lerp(midY, 1.36, loopT),
        THREE.MathUtils.lerp(midZ, 3.12, loopT)
      );
      baseLook.set(0.0, THREE.MathUtils.lerp(0.76, 0.92, loopT), THREE.MathUtils.lerp(0.04, 0.22, loopT));
      focusTarget.set(0.0, THREE.MathUtils.lerp(0.68, 0.98, loopT), THREE.MathUtils.lerp(0.05, 0.24, loopT));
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
    breathe: shot.breathe,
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
    S01_CHHAT_RAIN_HOOK:             { text: '40 SAAL',     sub: 'ZINDAGI KA HISAB', dist: 1.55, yOff: 0.72, scale: 0.40, col: '#F8FAFC', acc: '#FFB703' },
    S03_SHAADI_PUPPET_STAGE:         { text: 'KATHPUTLI',   sub: 'DUNIYA KI DOR',    dist: 1.35, yOff: 0.58, scale: 0.39, col: '#FFF8E7', acc: '#FFD166' },
    S05_DECADES_CORRIDOR_WALK:       { text: '1986 - 2026', sub: 'WAQT GUZAR GAYA',  dist: 1.35, yOff: 0.88, scale: 0.38, col: '#F8FAFC', acc: '#F59E0B' },
    S09_VORONOI_SHATTER_BULLET_TIME: { text: '0 LOG',       sub: 'KHAMOSH SACH',     dist: -1.15, yOff: 0.62, scale: 0.42, col: '#FFFFFF', acc: '#FFB703' },
    S11_3AM_BILLS_HEAD_IN_HANDS:     { text: 'BOJH',        sub: 'UNDEKHA DARD',     dist: 1.35, yOff: 0.52, scale: 0.38, col: '#E2E8F0', acc: '#93C5FD' },
    S12_SOLITARY_MONSOON_RAIN:       { text: 'TANHA',       sub: 'KOI SATH NAHI',    dist: 1.65, yOff: 0.76, scale: 0.44, col: '#E0F2FE', acc: '#7DD3FC' },
  };
  const cfg = MAP[shotId];
  if (!cfg) {
    title3D.mesh.visible = false;
    return;
  }
  const op = shotId === 'S01_CHHAT_RAIN_HOOK'
    ? THREE.MathUtils.smoothstep(frame, 4, 14) * 0.88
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

/**
 * Builds 16 Syllable-Locked Multi-Font GOD V2 Roman-Urdu Kinetic Beats + 1 Sacred Vocalized 24K Gold Arabic Beat!
 */
export function buildLogKyaKineticBeats(wordTokens) {
  const W_SETUP = { font: 'sans', weight: 800, size: 50, color: '#F8FAFC' };
  const W_GOLD  = { font: 'display', size: 78, color: '#FFB703', glow: '#FFB703', hero: true, fx: 'CHROMATIC' };
  const W_SERIF = { font: 'serifItalic', size: 68, color: '#FFE28A', glow: '#F59E0B', hero: true };
  const W_CRUSH = { font: 'sansItalic', size: 68, color: '#FF4D6D', glow: '#FF4D6D', hero: true, fx: 'CRUSH' };
  const W_STRIKE= { font: 'sansItalic', size: 66, color: '#F8FAFC', glow: '#FF4538', hero: true, fx: 'STRIKE' };
  const W_CYAN  = { font: 'serifItalic', size: 66, color: '#7DD3FC', glow: '#38BDF8', hero: true };

  const tok = (idx, style = W_SETUP, overrideText = null) => ({
    text: overrideText || wordTokens[idx].w,
    t0: wordTokens[idx].t0,
    t1: wordTokens[idx].t1,
    style,
  });

  const makeBeat = (rows, yNorm = 0.79) => {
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
    makeBeat([[tok(0, W_GOLD), tok(1, W_GOLD), tok(2, W_GOLD)]], 0.795),
    makeBeat([
      [tok(3), tok(4, W_SERIF, 'Sawal'), tok(5)],
      [tok(6), tok(7), tok(8, W_SERIF, 'Poochna,')],
    ], 0.79),
    makeBeat([[tok(9), tok(10, W_GOLD), tok(11)]], 0.795),
    makeBeat([[tok(12), tok(13, W_SERIF, 'Bache'), tok(14)]], 0.79),
    makeBeat([
      [tok(15), tok(16), tok(17, W_GOLD)],
      [tok(18), tok(19)],
    ], 0.79),
    makeBeat([
      [tok(20), tok(21, W_CRUSH), tok(22), tok(23)],
      [tok(24, W_STRIKE), tok(25, W_STRIKE), tok(26)],
    ], 0.79),
    // S07 (85mm Close-Up — Face-Dodge yNorm = 0.825!):
    makeBeat([
      [tok(27), tok(28), tok(29), tok(30)],
      [tok(31, W_SERIF, 'Sawal'), tok(32), tok(33)],
    ], 0.825),
    makeBeat([[tok(34, W_GOLD), tok(35, W_GOLD), tok(36, W_GOLD)]], 0.825),
    makeBeat([
      [tok(37), tok(38, W_SERIF, 'Jawab'), tok(39), tok(40)],
      [tok(41, W_GOLD), tok(42, W_GOLD)],
    ], 0.79),
    makeBeat([[tok(43), tok(44, W_CYAN, 'Batata'), tok(45)]], 0.79),
    makeBeat([
      [tok(46), tok(47, W_SERIF, 'Bhai,')],
      [tok(48, W_GOLD), tok(49, W_GOLD), tok(50, W_CRUSH), tok(51, W_GOLD)],
    ], 0.79),
    makeBeat([
      [tok(52), tok(53, W_STRIKE), tok(54)],
      [tok(55), tok(56, W_CYAN, 'Kesa'), tok(57, W_CYAN, 'Ha?')],
    ], 0.795),
    makeBeat([
      [tok(58), tok(59, W_STRIKE), tok(60), tok(61)],
      [tok(62), tok(63, W_CRUSH), tok(64), tok(65)],
    ], 0.79),
    makeBeat([[tok(66), tok(67, W_CRUSH), tok(68), tok(69)]], 0.79),
    makeBeat([
      [tok(70), tok(71, W_STRIKE), tok(72)],
      [tok(73), tok(74), tok(75), tok(76, W_CYAN, 'Khara'), tok(77)],
    ], 0.79),
    makeBeat([
      [tok(78, W_SERIF, 'Akhir'), tok(79), tok(80)],
      [tok(81), tok(82), tok(83)],
    ], 0.79),
    makeBeat([[tok(84, W_GOLD), tok(85, W_SERIF, 'Insan'), tok(86, W_GOLD)]], 0.79),
    {
      t0: l10Start,
      t1: Math.min(36.35, l10End),
      yNorm: 0.77,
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

export function createLogKyaDirectorV12(renderer, world, composer, camera, voiceLock, W = 1080, H = 1920) {
  const totalF = voiceLock && voiceLock.total_frames ? voiceLock.total_frames : TOTAL_FRAMES;
  const { shots, seams } = buildShotsAndSeams(voiceLock);
  const beats = buildLogKyaKineticBeats(voiceLock.word_tokens);
  const camAux = camera.clone();
  const prevCamPos = new THREE.Vector3(0.42, 1.36, 3.12);
  let lastFrame = -999;

  const shatterF = voiceLock.shatter_f || 493;
  const stoneDropF = voiceLock.stone_drop_f || 650;
  const cameraImpacts = [
    { frame: shatterF, amp: 0.95, decay: 0.19, durationFrames: 24 },
    { frame: stoneDropF, amp: 0.62, decay: 0.24, durationFrames: 18 },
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
          gtaoStrength: 0.46,
          focusDist: primaryCamCfg.focusDist,
          aperture: primaryCamCfg.aperture,
          bloomStrength: 0.38,
          exposure: 1.08,
          time: tSec,
          vignette: 0.26,
          grain: 0.011,
          chromatic: 0.0020,
          motionVec,
          audioSub,
          audioTrans,
          rainAmount: 0.0,
          warmMemoryMix: seam.outIdx === 2 || seam.inIdx === 2 ? 0.22 : 0.0,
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

      const vorPulse = f >= shatterF && f <= shatterF + 28 ? Math.exp(-(f - shatterF) * 0.11) : 0.0;
      const isLoopEdge = f === 0 || f >= totalF - 38;
      const isRainShot = (
        primaryCamCfg.shot.setId === 'SET_DESI_CHHAT_COURTYARD' &&
        primaryCamCfg.shot.id !== 'S13_EMPTY_CHAIR_MOURNERS' &&
        primaryCamCfg.shot.id !== 'S14_JANAZAH_FAJR_INNA_LILLAHI' &&
        !isLoopEdge
      );

      composer.composePreRendered(camera, null, null, {
        gtaoStrength: 0.46,
        focusDist: primaryCamCfg.focusDist,
        aperture: primaryCamCfg.aperture,
        bloomStrength: 0.33 + vorPulse * 0.24,
        exposure: 1.08 + vorPulse * 0.18,
        time: isLoopEdge ? 0.0 : tSec,
        vignette: 0.25,
        grain: (f === 0 || f === totalF - 1) ? 0.0 : 0.010,
        chromatic: 0.0012 + vorPulse * 0.0028,
        motionVec: isLoopEdge ? [0.0, 0.0] : motionVec,
        audioSub: isLoopEdge ? 0.0 : audioSub,
        audioTrans: isLoopEdge ? 0.0 : audioTrans,
        rainAmount: isRainShot ? 0.20 : 0.0,
        warmMemoryMix: (
          primaryCamCfg.shot.id === 'S03_SHAADI_PUPPET_STAGE' ? 0.22 :
          primaryCamCfg.shot.id === 'S04_FATHER_CHILD_DREAMS' ? 0.18 : 0.0
        ),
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
          kicker: '40 SAAL BAAD KA SACH',
          heroTop: 'LOG KYA',
          heroAccent: 'Kahenge?',
          subLine: 'Koi Kuch Nahi Kehta.',
          accentHex: '#FFB703',
        },
        W,
        H
      );
      return;
    }

    if (!hudOpts.showCaptions) return;

    // 1. Zero-Box Spatial 3D Hairline Callout in S10 (Silent 2AM Phone)
    if (state.shotId === 'S10_SILENT_PHONE_2AM_HAND') {
      const s10 = shots[9];
      const pAlpha = (
        THREE.MathUtils.smoothstep(state.frame, s10.f0 + 5, s10.f0 + 16) *
        (1.0 - THREE.MathUtils.smoothstep(state.frame, s10.f1 - 14, s10.f1 - 4))
      );
      if (pAlpha > 0.02) {
        drawGodV2SpatialCallout(
          ctx,
          camera,
          world.phoneWorldAnchor,
          'SILENT SCREEN',
          '0 CALLS',
          W,
          H,
          pAlpha,
          '#FFB703'
        );
      }
    }

    // 2. Progressive Multi-Font Roman-Urdu + Sacred Vocalized 24K Gold Arabic Calligraphy!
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
    // Also audit exact loop-closure seated return at totalF - 5!
    render3DFrame(totalF - 5, { hideTitle3D: true });
    allReports.push(...world.auditVisibleCharacters('S14_LOOP_RETURN_SEATED'));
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
