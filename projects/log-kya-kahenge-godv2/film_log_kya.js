import * as THREE from 'three';
import {
  drawGodV2SpatialCallout,
  drawGodV2KineticTypography,
  drawGodV2PosterCover,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js';
import {
  FPS,
  TOTAL_FRAMES,
} from './film_log_kya_world.js';

export const SHOTS = [
  { id: 'S01_CHHAT_RAIN_HOOK',             f0: 0,   f1: 41,   setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 38, focusDist: 3.05, aperture: 0.0020 },
  { id: 'S02_CHHAT_CHAI_SAWAL',            f0: 41,  f1: 118,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 32, focusDist: 2.35, aperture: 0.0026 },
  { id: 'S03_SHAADI_PUPPET_STAGE',         f0: 118, f1: 160,  setId: 'SET_SHAADI_PUPPET_STAGE',    fov: 40, focusDist: 3.45, aperture: 0.0018 },
  { id: 'S04_FATHER_CHILD_DREAMS',         f0: 160, f1: 195,  setId: 'SET_FAMILY_STUDY_ROOM',      fov: 36, focusDist: 3.10, aperture: 0.0022 },
  { id: 'S05_DECADES_CORRIDOR_WALK',       f0: 195, f1: 258,  setId: 'SET_DECADES_CLOCKWORK_HALL', fov: 40, focusDist: 3.55, aperture: 0.0018 },
  { id: 'S06_SHADOW_LOG_POINTING',         f0: 258, f1: 326,  setId: 'SET_DECADES_CLOCKWORK_HALL', fov: 44, focusDist: 3.40, aperture: 0.0016 },
  { id: 'S07_ELDER_REMBRANDT_EYES',        f0: 326, f1: 429,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 28, focusDist: 1.82, aperture: 0.0032 },
  { id: 'S08_SMOKED_MIRROR_VACUUM',        f0: 429, f1: 508,  setId: 'SET_VORONOI_MONOLITH_ARENA', fov: 36, focusDist: 3.85, aperture: 0.0020 },
  { id: 'S09_VORONOI_SHATTER_BULLET_TIME', f0: 508, f1: 587,  setId: 'SET_VORONOI_MONOLITH_ARENA', fov: 42, focusDist: 3.45, aperture: 0.0018 },
  { id: 'S10_SILENT_PHONE_2AM_HAND',       f0: 587, f1: 650,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 32, focusDist: 1.55, aperture: 0.0030 },
  { id: 'S11_3AM_BILLS_HEAD_IN_HANDS',     f0: 650, f1: 777,  setId: 'SET_FAMILY_STUDY_ROOM',      fov: 38, focusDist: 2.95, aperture: 0.0022 },
  { id: 'S12_SOLITARY_MONSOON_RAIN',       f0: 777, f1: 860,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 44, focusDist: 4.15, aperture: 0.0016 },
  { id: 'S13_EMPTY_CHAIR_MOURNERS',        f0: 860, f1: 972,  setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 34, focusDist: 2.85, aperture: 0.0024 },
  { id: 'S14_JANAZAH_FAJR_INNA_LILLAHI',   f0: 972, f1: 1140, setId: 'SET_DESI_CHHAT_COURTYARD',   fov: 38, focusDist: 3.05, aperture: 0.0020 },
];

// 6 GOD V2 Dual-FBO Shader Seam Transitions (`Modes 1..6` in `god_v2_postfx_sdk.js`)
export const SEAM_TRANSITIONS = [
  { cutFrame: 118, halfSpan: 5, mode: 1, outIdx: 1,  inIdx: 2,  whipDir: [1.0, 0.0] }, // Whip-Shear + Kodak 2383 Halation into Shaadi!
  { cutFrame: 195, halfSpan: 5, mode: 2, outIdx: 3,  inIdx: 4,  zoomSign: 1.0 },       // Z-Depth Radial Tunnel Punch into Decades Corridor!
  { cutFrame: 429, halfSpan: 5, mode: 3, outIdx: 6,  inIdx: 7 },                       // Crystalline Luma Melt into Smoked Mirror!
  { cutFrame: 508, halfSpan: 4, mode: 5, outIdx: 7,  inIdx: 8 },                       // Time-Shatter Voronoi Prism Wipe!
  { cutFrame: 650, halfSpan: 5, mode: 4, outIdx: 9,  inIdx: 10 },                      // Vertical Gravity Crush into 3AM Bills!
  { cutFrame: 860, halfSpan: 7, mode: 6, outIdx: 11, inIdx: 12, flashTint: 0xffcf86 }, // Tear-Film Bokeh Dissolve into Empty Chair!
];

export function findShotIndex(frame) {
  const f = THREE.MathUtils.clamp(frame, 0, TOTAL_FRAMES - 1);
  for (let i = 0; i < SHOTS.length; i++) {
    if (f >= SHOTS[i].f0 && f < SHOTS[i].f1) return i;
  }
  return SHOTS.length - 1;
}

export function computeShotCamera(shotIdx, frame) {
  const shot = SHOTS[shotIdx];
  const u = THREE.MathUtils.clamp((frame - shot.f0) / Math.max(1, shot.f1 - shot.f0 - 1), 0, 1);
  const su = u * u * (3 - 2 * u);

  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  let fov = shot.fov;

  switch (shot.id) {
    case 'S01_CHHAT_RAIN_HOOK': {
      // Exact Frame 0 canonical anchor: [0.42, 1.36, 3.12] -> [0.0, 1.04, 0.05]
      const snap = 1.0 - Math.pow(1.0 - u, 2.4);
      pos.set(
        THREE.MathUtils.lerp(0.42, 0.06, snap),
        THREE.MathUtils.lerp(1.36, 1.26, snap),
        THREE.MathUtils.lerp(3.12, 2.38, snap)
      );
      look.set(0.0, THREE.MathUtils.lerp(1.04, 1.12, snap), 0.08);
      break;
    }
    case 'S02_CHHAT_CHAI_SAWAL': {
      // Over-the-chai-table 38mm framing: steaming chai cup in lower-right foreground, Elder Father on left!
      pos.set(
        THREE.MathUtils.lerp(0.96, 0.80, su),
        THREE.MathUtils.lerp(0.92, 0.96, su),
        THREE.MathUtils.lerp(2.14, 1.94, su)
      );
      look.set(0.18, 0.86, 0.42);
      break;
    }
    case 'S03_SHAADI_PUPPET_STAGE': {
      // Starts framing Groom & Bride seated on crimson velvet sofa, tilts up to expose overhead brass strings & giant pointing hands!
      pos.set(
        THREE.MathUtils.lerp(-0.24, 0.22, su),
        THREE.MathUtils.lerp(1.18, 1.48, su),
        THREE.MathUtils.lerp(3.48, 3.18, su)
      );
      look.set(0.0, THREE.MathUtils.lerp(1.24, 1.72, su), -0.26);
      break;
    }
    case 'S04_FATHER_CHILD_DREAMS': {
      // Warm Desi study room framing boxed guitar/trunk in left FG & Father guiding his seated Son at the desk!
      pos.set(
        THREE.MathUtils.lerp(-0.52, -0.32, su),
        THREE.MathUtils.lerp(1.24, 1.18, su),
        THREE.MathUtils.lerp(3.15, 2.82, su)
      );
      look.set(-0.04, 0.92, -0.18);
      break;
    }
    case 'S05_DECADES_CORRIDOR_WALK': {
      // Tracking ahead of walking Father down the sandstone colonnade while 2.5m Roman clock hands spin behind!
      pos.set(
        THREE.MathUtils.lerp(0.62, -0.38, su),
        THREE.MathUtils.lerp(1.38, 1.32, su),
        THREE.MathUtils.lerp(3.55, 3.85, su)
      );
      look.set(0.0, 1.24, -0.45);
      break;
    }
    case 'S06_SHADOW_LOG_POINTING': {
      // Low wide diagonal push revealing all 4 pointing "Log" figures encircling the bowed Father!
      pos.set(
        THREE.MathUtils.lerp(-0.58, 0.42, su),
        THREE.MathUtils.lerp(1.02, 1.12, su),
        THREE.MathUtils.lerp(3.65, 3.18, su)
      );
      look.set(0.0, 1.12, -0.22);
      break;
    }
    case 'S07_ELDER_REMBRANDT_EYES': {
      // Intimate 85mm Deakins Rembrandt portrait as Elder Father lifts his weathered eyes straight into the lens!
      pos.set(
        THREE.MathUtils.lerp(0.18, -0.06, su),
        THREE.MathUtils.lerp(1.26, 1.30, su),
        THREE.MathUtils.lerp(1.96, 1.74, su)
      );
      look.set(0.0, 1.24, 0.26);
      break;
    }
    case 'S08_SMOKED_MIRROR_VACUUM': {
      // Architectural reveal: backlit Father facing the thin dark smoked-obsidian mirror in brass arch as gold cracks ignite!
      pos.set(
        THREE.MathUtils.lerp(-0.58, -0.22, su),
        THREE.MathUtils.lerp(1.42, 1.52, su),
        THREE.MathUtils.lerp(5.45, 4.78, su)
      );
      look.set(0.0, 1.38, 0.15);
      break;
    }
    case 'S09_VORONOI_SHATTER_BULLET_TIME': {
      // 75-degree Bullet-Time orbital sweep past all 36 flying dark mirror & gold shards + brass arch!
      const ang = THREE.MathUtils.lerp(-0.38, 0.82, su);
      const rad = THREE.MathUtils.lerp(4.95, 5.45, su);
      pos.set(Math.sin(ang) * rad, THREE.MathUtils.lerp(1.52, 1.72, su), Math.cos(ang) * rad);
      look.set(0.0, 1.42, 0.0);
      break;
    }
    case 'S10_SILENT_PHONE_2AM_HAND': {
      // 2 AM veranda side-table: untouched smartphone, brass spectacles, water glass & 2 empty cane chairs behind!
      pos.set(
        THREE.MathUtils.lerp(-0.56, 0.12, su),
        THREE.MathUtils.lerp(1.16, 1.24, su),
        THREE.MathUtils.lerp(2.18, 2.34, su)
      );
      look.set(-0.18, 0.68, 0.42);
      break;
    }
    case 'S11_3AM_BILLS_HEAD_IN_HANDS': {
      // 3 AM Desi study: crashing 240Hz stones in brass scale on left (x=-0.54), Father head-in-hands on right (x=+0.22), walkers outside window!
      pos.set(
        THREE.MathUtils.lerp(-0.42, 0.12, su),
        THREE.MathUtils.lerp(1.30, 1.22, su),
        THREE.MathUtils.lerp(3.38, 2.98, su)
      );
      look.set(-0.08, 0.94, -0.18);
      break;
    }
    case 'S12_SOLITARY_MONSOON_RAIN': {
      // High-wide Deakins monsoon courtyard pullback: lone standing Father upright on wet bricks surrounded by empty chairs!
      pos.set(
        THREE.MathUtils.lerp(0.05, 0.42, su),
        THREE.MathUtils.lerp(2.18, 2.68, su),
        THREE.MathUtils.lerp(3.95, 4.75, su)
      );
      look.set(0.0, 1.02, 0.20);
      break;
    }
    case 'S13_EMPTY_CHAIR_MOURNERS': {
      // Quiet morning after storm: empty wooden chair draped with his wool shawl, white-kurta mourners gathered behind!
      pos.set(
        THREE.MathUtils.lerp(-0.72, 0.18, su),
        THREE.MathUtils.lerp(1.18, 1.26, su),
        THREE.MathUtils.lerp(2.75, 2.55, su)
      );
      look.set(0.0, 0.78, -0.05);
      break;
    }
    case 'S14_JANAZAH_FAJR_INNA_LILLAHI':
    default: {
      // Reverent Fajr dawn crane over rose-covered Janazah bier + mosque horizon, converging in final 38f to exact Frame 0!
      const loopT = THREE.MathUtils.smoothstep(frame, TOTAL_FRAMES - 40, TOTAL_FRAMES - 1);
      const midX = THREE.MathUtils.lerp(0.36, -0.22, Math.min(1.0, u * 1.3));
      const midY = THREE.MathUtils.lerp(1.48, 1.82, Math.min(1.0, u * 1.3));
      const midZ = THREE.MathUtils.lerp(2.95, 3.25, Math.min(1.0, u * 1.3));
      pos.set(
        THREE.MathUtils.lerp(midX, 0.42, loopT),
        THREE.MathUtils.lerp(midY, 1.36, loopT),
        THREE.MathUtils.lerp(midZ, 3.12, loopT)
      );
      look.set(0.0, THREE.MathUtils.lerp(0.86, 1.04, loopT), THREE.MathUtils.lerp(0.0, 0.08, loopT));
      fov = 38;
      break;
    }
  }

  return { pos, look, fov, focusDist: shot.focusDist, aperture: shot.aperture, shot };
}

const _fwdDir = new THREE.Vector3();

export function configure3DBackgroundMonument(title3D, shotId, frame, activeCam, lookVec, hideTitle = false) {
  if (hideTitle) {
    title3D.mesh.visible = false;
    return;
  }
  const MAP = {
    S01_CHHAT_RAIN_HOOK:             { text: '40 SAAL',     sub: 'ZINDAGI KA HISAB', dist: 1.55, yOff: 0.64, scale: 0.40, col: '#F8FAFC', acc: '#FFB703' },
    S03_SHAADI_PUPPET_STAGE:         { text: 'KATHPUTLI',   sub: 'DUNIYA KI DOR',    dist: 1.35, yOff: 0.56, scale: 0.39, col: '#FFF8E7', acc: '#FFD166' },
    S05_DECADES_CORRIDOR_WALK:       { text: '1986 - 2026', sub: 'WAQT GUZAR GAYA',  dist: 1.35, yOff: 0.86, scale: 0.38, col: '#F8FAFC', acc: '#F59E0B' },
    S09_VORONOI_SHATTER_BULLET_TIME: { text: '0 LOG',       sub: 'KHAMOSH SACH',     dist: -1.15, yOff: 0.62, scale: 0.42, col: '#FFFFFF', acc: '#FFB703' },
    S11_3AM_BILLS_HEAD_IN_HANDS:     { text: 'BOJH',        sub: 'UNDEKHA DARD',     dist: 1.35, yOff: 0.46, scale: 0.38, col: '#E2E8F0', acc: '#93C5FD' },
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

  const l10Start = wordTokens[87] ? wordTokens[87].t0 - 0.03 : 32.47;

  const beats = [
    // S01: LOG KYA KAHENGE?
    makeBeat([[tok(0, W_GOLD), tok(1, W_GOLD), tok(2, W_GOLD)]], 0.785),
    // S02: YEH SAWAL NA UNSE JAAKE POOCHNA,
    makeBeat([
      [tok(3), tok(4, W_SERIF, 'Sawal'), tok(5)],
      [tok(6), tok(7), tok(8, W_SERIF, 'Poochna,')],
    ], 0.79),

    // S03: JINKI SHAADI HOGAI,
    makeBeat([[tok(9), tok(10, W_GOLD), tok(11)]], 0.79),
    // S04: JINKE BACHE HEN,
    makeBeat([[tok(12), tok(13, W_SERIF, 'Bache'), tok(14)]], 0.79),
    // S05: JINKI SAARI ZINDAGI GUZAR GAI
    makeBeat([
      [tok(15), tok(16), tok(17, W_GOLD)],
      [tok(18), tok(19)],
    ], 0.79),
    // S06: UNHI LOGON KI BAAT MAAN MAAN KAR.
    makeBeat([
      [tok(20), tok(21, W_CRUSH), tok(22), tok(23)],
      [tok(24, W_STRIKE), tok(25, W_STRIKE), tok(26)],
    ], 0.79),

    // S07 (85mm Close-Up — Face-Dodge yNorm = 0.82!): AB AGAR AAP UNSE SAWAL KAROGE NA, LOG KYA KAHENGE?
    makeBeat([
      [tok(27), tok(28), tok(29), tok(30)],
      [tok(31, W_SERIF, 'Sawal'), tok(32), tok(33)],
    ], 0.82),
    makeBeat([[tok(34, W_GOLD), tok(35, W_GOLD), tok(36, W_GOLD)]], 0.82),

    // S08 (Smoked Mirror Pre-Vacuum): UNKA JAWAB PATA HA KYA HOGA? ME BATATA HUN.
    makeBeat([
      [tok(37), tok(38, W_SERIF, 'Jawab'), tok(39), tok(40)],
      [tok(41, W_GOLD), tok(42, W_GOLD)],
    ], 0.79),
    makeBeat([[tok(43), tok(44, W_CYAN, 'Batata'), tok(45)]], 0.79),

    // S09 (Voronoi Shatter Bullet-Time!): DEKH BHAI, KOI KUCH NAHI KEHTA.
    makeBeat([
      [tok(46), tok(47, W_SERIF, 'Bhai,')],
      [tok(48, W_GOLD), tok(49, W_GOLD), tok(50, W_CRUSH), tok(51, W_GOLD)],
    ], 0.79),

    // S10 (Silent 2AM Phone): KOI NAHI KEHTA, TU KESA HA?
    makeBeat([
      [tok(52), tok(53, W_STRIKE), tok(54)],
      [tok(55), tok(56, W_CYAN, 'Kesa'), tok(57, W_CYAN, 'Ha?')],
    ], 0.795),

    // S11 (3AM Bills & Burden Stones): KOI NAHI KEHTA, BATA KIS TENSION ME HE, KIS PROBLEM ME HE?
    makeBeat([
      [tok(58), tok(59, W_STRIKE), tok(60), tok(61)],
      [tok(62), tok(63, W_CRUSH), tok(64), tok(65)],
    ], 0.79),
    makeBeat([[tok(66), tok(67, W_CRUSH), tok(68), tok(69)]], 0.79),

    // S12 (Solitary Monsoon Rain): KOI NAHI KEHTA, ME TERE SATH KHARA HUN.
    makeBeat([
      [tok(70), tok(71, W_STRIKE), tok(72)],
      [tok(73), tok(74), tok(75), tok(76, W_CYAN, 'Khara'), tok(77)],
    ], 0.79),

    // S13 (Empty Chair & Mourners): AKHIR ME SAB YEHI KEHTE HEN, ACHA INSAN THA.
    makeBeat([
      [tok(78, W_SERIF, 'Akhir'), tok(79), tok(80)],
      [tok(81), tok(82), tok(83)],
    ], 0.79),
    makeBeat([[tok(84, W_GOLD), tok(85, W_SERIF, 'Insan'), tok(86, W_GOLD)]], 0.79),

    // S14 (Sacred Fajr Climax — Authentic Vocalized 24K Gold Arabic Calligraphy!):
    {
      t0: l10Start,
      t1: 36.45,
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
  const beats = buildLogKyaKineticBeats(voiceLock.word_tokens);
  const camAux = camera.clone();
  const prevCamPos = new THREE.Vector3(0.42, 1.36, 3.12);
  let lastFrame = -999;
  const shatterF = voiceLock.shatter_f || 510;

  function renderShotIntoTarget(targetRT, shotIdx, frame, tSec, activeCam, hideTitle3D = false) {
    const camCfg = computeShotCamera(shotIdx, frame);
    activeCam.fov = camCfg.fov;
    activeCam.near = 0.12;
    activeCam.far = 42.0;
    activeCam.position.copy(camCfg.pos);
    activeCam.lookAt(camCfg.look);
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
    const f = THREE.MathUtils.clamp(Math.round(frameIndex), 0, TOTAL_FRAMES - 1);
    const tSec = f / FPS;
    const env = voiceLock.frame_audio_env[f] || [0.0, 0.0];
    const audioTrans = env[0] || 0.0;
    const audioSub = env[1] || 0.0;
    const hideTitle3D = !!opts.hideTitle3D;

    let seam = null;
    for (const st of SEAM_TRANSITIONS) {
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
          bloomStrength: 0.40,
          exposure: 1.08,
          time: tSec,
          vignette: 0.26,
          grain: 0.011,
          chromatic: 0.0020,
          motionVec,
          audioSub,
          audioTrans,
          rainAmount: 0.0,
          warmMemoryMix: seam.outIdx === 2 || seam.inIdx === 2 ? 0.48 : 0.0,
          scopeCrop: 0.0,
        }
      );
    } else {
      const sIdx = findShotIndex(f);
      primaryCamCfg = renderShotIntoTarget(composer.rtA, sIdx, f, tSec, camera, hideTitle3D);

      const motionVec = [0.0, 0.0];
      if (lastFrame === f - 1 && f < TOTAL_FRAMES - 2) {
        motionVec[0] = THREE.MathUtils.clamp((primaryCamCfg.pos.x - prevCamPos.x) * 0.14, -0.022, 0.022);
        motionVec[1] = THREE.MathUtils.clamp((primaryCamCfg.pos.y - prevCamPos.y) * 0.10, -0.018, 0.018);
      }
      prevCamPos.copy(primaryCamCfg.pos);
      lastFrame = f;

      const vorPulse = f >= shatterF && f <= shatterF + 28 ? Math.exp(-(f - shatterF) * 0.11) : 0.0;
      const isLoopEdge = f === 0 || f >= TOTAL_FRAMES - 38;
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
        bloomStrength: 0.34 + vorPulse * 0.24,
        exposure: 1.08 + vorPulse * 0.18,
        time: isLoopEdge ? 0.0 : tSec,
        vignette: 0.25,
        grain: (f === 0 || f === TOTAL_FRAMES - 1) ? 0.0 : 0.010,
        chromatic: 0.0012 + vorPulse * 0.0028,
        motionVec: isLoopEdge ? [0.0, 0.0] : motionVec,
        audioSub: isLoopEdge ? 0.0 : audioSub,
        audioTrans: isLoopEdge ? 0.0 : audioTrans,
        rainAmount: isRainShot ? 0.22 : 0.0,
        warmMemoryMix: (
          primaryCamCfg.shot.id === 'S03_SHAADI_PUPPET_STAGE' ? 0.52 :
          primaryCamCfg.shot.id === 'S04_FATHER_CHILD_DREAMS' ? 0.34 : 0.0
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
      const pAlpha = (
        THREE.MathUtils.smoothstep(state.frame, 592, 604) *
        (1.0 - THREE.MathUtils.smoothstep(state.frame, 636, 646))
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

  return {
    render3DFrame,
    drawHudOverlays,
    beats,
  };
}
