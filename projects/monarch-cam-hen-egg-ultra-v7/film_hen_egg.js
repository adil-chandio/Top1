import * as THREE from 'three';
import {
  createCinemaCameraRig,
  setImaxLightingPreset,
  lensMmToThreeFovY,
  GLM,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  FPS,
  DURATION,
  TOTAL_FRAMES,
} from './film_hen_egg_world.js';
import VOICE_LOCK from './voice-lock-hen-egg-ultra-v7.json';

/**
 * MONARCH CAM V7.5 TABAHI ULTRA REMASTER — Master 14-Shot Director, Optics & Kinetic H2 HUD
 * Locked 1:1 to `director-plan.json` & `voice-lock-hen-egg-ultra-v7.json` (`1,020` exact frames @ 30fps).
 */

export const SHOTS = VOICE_LOCK.shots;
export const CAPTIONS = VOICE_LOCK.captions;
export const PROTECTED_WINDOWS = VOICE_LOCK.protected_climax_windows_s;
const SCALE_TIP_T = VOICE_LOCK.scale_tip_t;
const SCALE_TIP_F = VOICE_LOCK.scale_tip_f;
const SHELL_SEAL_T = VOICE_LOCK.shell_seal_t;
const SHELL_SEAL_F = VOICE_LOCK.shell_seal_f;
const FAST_PART_F = Math.round((VOICE_LOCK.lines.find((l) => l.id === 'L06_FAST_PART')?.t0 || 13.15) * FPS);
const ONE_EGG_F = Math.round((VOICE_LOCK.lines.find((l) => l.id === 'L10B_ONE_EGG')?.t0 || 28.41) * FPS);
const ONE_DAY_F = Math.round((VOICE_LOCK.lines.find((l) => l.id === 'L10C_ONE_DAY')?.t0 || 29.39) * FPS);

const FOV_35  = lensMmToThreeFovY(35,  '9:16_short'); // 54.4 deg
const FOV_40  = lensMmToThreeFovY(40,  '9:16_short'); // 48.5 deg
const FOV_50  = lensMmToThreeFovY(50,  '9:16_short'); // 39.6 deg
const FOV_65  = lensMmToThreeFovY(65,  '9:16_short'); // 31.0 deg

const HERO_LOOP_CAM = {
  pos: [-0.08, 1.02, 3.68],
  look: [-0.14, 0.54, 0.22],
  fov: FOV_35,
  dutch: 0.0,
};

const SHOT_CAM = {
  // S01 (35mm push_in): Freshly laid speckled egg steaming gently in golden straw + ticking 25h brass watch!
  S01: {
    from: HERO_LOOP_CAM,
    to:   { pos: [-0.02, 0.82, 2.78], look: [-0.15, 0.37, 0.39], fov: FOV_35, dutch: -0.4 },
    focus: [-0.10, 0.34, 0.44], dofRange: 4.2, maxBlur: 1.7,
  },
  // S02 (35mm static high-angle): Steel factory caliper jaws + red laser scan ring snap open & rocket away!
  S02: {
    from: { pos: [-0.42, 1.56, 3.02], look: [-0.04, 0.36, 0.40], fov: FOV_35, dutch: 0.0 },
    to:   { pos: [-0.42, 1.56, 3.02], look: [-0.04, 0.36, 0.40], fov: FOV_35, dutch: 0.0 },
    focus: [0.02, 0.36, 0.38], dofRange: 5.5, maxBlur: 1.4,
  },
  // S03 (35mm static MWS): Living sculpted chestnut hen alert head-turn, double-blink & breathing ("Inside a hen.")
  S03: {
    from: { pos: [0.18, 1.66, 7.15], look: [0.08, 1.44, -0.42], fov: FOV_35, dutch: 0.0 },
    to:   { pos: [0.18, 1.66, 7.15], look: [0.08, 1.44, -0.42], fov: FOV_35, dutch: 0.0 },
    focus: [0.08, 1.55, -0.55], dofRange: 6.4, maxBlur: 1.6,
  },
  // S04 (40mm truck_lateral): Golden scan-plane wipe revealing pulsing avian heart & single ~65cm coiled oviduct!
  S04: {
    from: { pos: [-0.54, 1.64, 4.72], look: [0.12, 1.54, -0.26], fov: FOV_40, dutch: -0.3 },
    to:   { pos: [ 0.40, 1.60, 4.42], look: [0.22, 1.52, -0.26], fov: FOV_40, dutch:  0.3 },
    focus: [0.18, 1.56, -0.25], dofRange: 3.8, maxBlur: 1.9,
  },
  // S05 (50mm macro tracking_follow): 120 protein droplets + 6 spiralling albumen ribbons wrapping rotating yolk!
  S05: {
    from: { pos: [-1.02, 0.24, 2.36], look: [-1.02, 0.04, 0.0], fov: FOV_50, dutch: 0.4 },
    to:   { pos: [ 0.78, 0.22, 2.26], look: [ 0.78, 0.06, 0.0], fov: FOV_50, dutch: -0.3 },
    focus: [0.0, 0.06, 0.0], dofRange: 2.6, maxBlur: 2.2,
  },
  // S06 (Earned Hitchcock Vertigo dolly_zoom across -240 dBFS vacuum & "Wait. That was the fast part.")
  S06: {
    from: { pos: [0.92, 0.32, 2.08], look: [0.80, 0.06, 0.0], fov: lensMmToThreeFovY(34, '9:16_short'), dutch: -0.3 },
    to:   { pos: [0.68, 0.52, 3.52], look: [0.80, 0.06, 0.0], fov: lensMmToThreeFovY(59, '9:16_short'), dutch: -1.7 },
    focus: [0.80, 0.06, 0.0], dofRange: 3.0, maxBlur: 2.0,
  },
  // S07 (65mm macro probe_macro_glide): 260 faceted hexagonal calcite columns + 90 raining Ca2+ crystal sparks!
  S07: {
    from: { pos: [0.56, 0.78, 1.94], look: [0.92, -0.14, 0.0], fov: FOV_65, dutch: 0.4 },
    to:   { pos: [1.20, 0.62, 1.68], look: [0.96, -0.10, 0.0], fov: FOV_65, dutch: 0.0 },
    focus: [0.95, -0.12, 0.0], dofRange: 2.2, maxBlur: 2.1,
  },
  // S08 (40mm static MS): 90 pouring limestone feed pellets dip left pan -> 1 eggshell slams right pan down!
  S08: {
    from: { pos: [0.04, 1.10, 6.50], look: [0.0, 0.78, 0.38], fov: FOV_40, dutch: 0.0 },
    to:   { pos: [0.04, 1.10, 6.50], look: [0.0, 0.78, 0.38], fov: FOV_40, dutch: 0.0 },
    focus: [0.0, 0.78, 0.38], dofRange: 7.5, maxBlur: 1.4,
  },
  // S09 (35mm crane_arc CLIMAX): Femur #D94E34 medullary bone -> 280 helical vortex Ca2+ ions -> dual shockwave seal!
  S09: {
    from: { pos: [-0.20, 0.12, 4.72], look: [0.04, 0.18, 0.18], fov: FOV_35, dutch: -0.6 },
    to:   { pos: [ 0.24, 0.50, 4.18], look: [0.20, 0.34, 0.18], fov: FOV_35, dutch:  0.3 },
    focus: [0.12, 0.26, 0.20], dofRange: 5.4, maxBlur: 1.7,
  },
  // S10 (40mm static): Proud living chestnut hen over her nest ("That is the limit.")
  S10: {
    from: { pos: [-0.24, 1.52, 6.80], look: [0.06, 1.24, -0.25], fov: FOV_40, dutch: 0.0 },
    to:   { pos: [-0.24, 1.52, 6.80], look: [0.06, 1.24, -0.25], fov: FOV_40, dutch: 0.0 },
    focus: [0.08, 1.20, -0.20], dofRange: 6.0, maxBlur: 1.6,
  },
  // S11 (50mm staccato push_in): Tight hero punch-in on the single warm speckled egg ("One egg.")!
  S11: {
    from: { pos: [0.18, 0.68, 2.12], look: [0.02, 0.32, 0.38], fov: FOV_50, dutch: -0.3 },
    to:   { pos: [0.10, 0.58, 1.74], look: [0.02, 0.31, 0.38], fov: FOV_50, dutch:  0.0 },
    focus: [0.02, 0.31, 0.38], dofRange: 2.2, maxBlur: 2.1,
  },
  // S12 (65mm staccato ECU): Centered macro punch-in on the ticking brass 25-hour pocket chronometer ("One day.")!
  S12: {
    from: { pos: [-0.42, 0.88, 2.22], look: [-0.53, 0.34, 0.72], fov: FOV_65, dutch: 0.0 },
    to:   { pos: [-0.42, 0.88, 2.22], look: [-0.53, 0.34, 0.72], fov: FOV_65, dutch: 0.0 },
    focus: [-0.54, 0.35, 0.72], dofRange: 1.9, maxBlur: 2.2,
  },
  // S13 (50mm static CU): Tactile morning study of speckled egg & brass dial ("This egg...")
  S13: {
    from: { pos: [0.36, 0.96, 2.75], look: [-0.18, 0.32, 0.48], fov: FOV_50, dutch: 0.0 },
    to:   { pos: [0.36, 0.96, 2.75], look: [-0.18, 0.32, 0.48], fov: FOV_50, dutch: 0.0 },
    focus: [-0.12, 0.32, 0.48], dofRange: 2.8, maxBlur: 2.1,
  },
  // S14 (35mm static HERO_LOOP_CAM): Exact Frame-0 Hero Coop Lock ("...took 25 hours to build." -> < 1.0 MAE!)
  S14: {
    from: HERO_LOOP_CAM,
    to:   HERO_LOOP_CAM,
    focus: [-0.10, 0.34, 0.44], dofRange: 4.2, maxBlur: 1.7,
  },
};

function findShot(f) {
  for (const s of SHOTS) {
    if (f >= s.f0 && f < s.f1) return s;
  }
  return SHOTS[SHOTS.length - 1];
}

function appleFluidEase(x) {
  const rig = window.MONARCH_V7_RIG;
  return rig ? rig.cinematicSnapGlide(x) : GLM.easeInOutCubic(x);
}

export function createHenEggDirectorV7(world, camera) {
  const shotCuts = new Set(SHOTS.map((s) => s.f0));
  const rig = createCinemaCameraRig(camera, {
    totalFrames: TOTAL_FRAMES,
    shotCuts,
    impacts: [
      { frame: FAST_PART_F,  amp: 0.036, decay: 0.22, freq: 1.7, durationFrames: 16 }, // "That was the fast part." sub slam
      { frame: SCALE_TIP_F,  amp: 0.028, decay: 0.25, freq: 1.9, durationFrames: 16 }, // Brass balance scale slam
      { frame: SHELL_SEAL_F, amp: 0.044, decay: 0.20, freq: 1.6, durationFrames: 20 }, // Crystalline eggshell seal climax
      { frame: ONE_EGG_F,    amp: 0.018, decay: 0.30, freq: 2.1, durationFrames: 10 }, // Staccato "One egg."
      { frame: ONE_DAY_F,    amp: 0.018, decay: 0.30, freq: 2.1, durationFrames: 10 }, // Staccato "One day."
    ],
  });

  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const shadowFocus = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const callouts = [];

  function projectWorldAnchor(wx, wy, wz) {
    tmpV.set(wx, wy, wz).project(camera);
    return {
      x: (tmpV.x * 0.5 + 0.5) * 1080,
      y: (-tmpV.y * 0.5 + 0.5) * 1920,
      visible: tmpV.z > -1.0 && tmpV.z < 1.0,
    };
  }

  function evaluateFrame(frameIdx, opts = {}) {
    const f = GLM.clamp(frameIdx, 0, TOTAL_FRAMES - 1);
    const t = f >= TOTAL_FRAMES - 1 ? 0.0 : f / FPS;
    const shot = findShot(f);
    const u = GLM.clamp((f - shot.f0) / Math.max(1, shot.f1 - shot.f0), 0, 1);
    const cam = SHOT_CAM[shot.id];

    // 1. Lighting Preset per Physical Set
    if (shot.set === 'COOP') {
      setImaxLightingPreset('sunlit_morning_interior', { fogStart: 16.0, fogRange: 42.0 });
      shadowFocus.set(0.0, 0.85, 0.0);
    } else if (shot.set === 'OVIDUCT') {
      setImaxLightingPreset('midnight_tungsten', { fogStart: 9.0, fogRange: 24.0 });
      shadowFocus.set(0.2, 0.0, 0.0);
    } else {
      setImaxLightingPreset('cinema_lab', { fogStart: 12.0, fogRange: 30.0 });
      shadowFocus.set(0.1, 0.35, 0.15);
    }

    // 2. Choreograph World State & Anatomical / Physical Parameters
    const cutawayOpen = opts.coverMode
      ? 1.0
      : (shot.id === 'S04' ? GLM.smoothstep(0.03, 0.44, u) : 0.0);
    const oviductTravelU = opts.coverMode ? 0.52 : GLM.mix(0.06, 0.82, u);
    const foilProgress = shot.id === 'S02' ? u : 0.0;
    const yolkProgress = shot.id === 'S05' ? GLM.smoothstep(0.02, 0.96, u) : (shot.id === 'S06' ? 0.96 : 0.0);
    const membraneWrapProgress = shot.id === 'S06' ? u : 0.0;
    const calciteProgress = shot.id === 'S07' ? GLM.smoothstep(0.02, 0.96, u) : 0.0;
    const scaleTipProgress = shot.id === 'S08' ? u : -1.0;
    const boneStreamProgress = shot.id === 'S09' ? GLM.smoothstep(0.02, 0.94, u) : 0.0;
    const shellSealPulse = shot.id === 'S09' ? Math.exp(-Math.pow((t - SHELL_SEAL_T) / 0.48, 2.0)) : 0.0;
    const eggHeroGlow = shot.id === 'S11' ? Math.sin(u * Math.PI) * 0.85 : 0.0;

    world.updateWorldState({
      time: t,
      activeSet: opts.coverMode ? 'COOP' : shot.set,
      cutawayOpen,
      oviductTravelU,
      foilProgress,
      yolkProgress,
      membraneWrapProgress,
      calciteProgress,
      scaleTipProgress,
      scaleTipTime: SCALE_TIP_T,
      boneStreamProgress,
      shellSealTime: SHELL_SEAL_T,
      shellSealPulse,
      eggHeroGlow,
    });

    // 3. Camera Momentum & Exact Frame-0 Loop Lock
    const e = shot.id === 'S06'
      ? GLM.smoothstep(0.0, 0.72, u)
      : (shot.id === 'S05' ? yolkProgress : appleFluidEase(u));
    if (opts.coverMode) {
      camPos.set(0.14, 1.52, 6.45);
      camLook.set(0.08, 1.32, -0.18);
    } else {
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
    }

    const fov = opts.coverMode ? FOV_35 : GLM.mix(cam.from.fov, cam.to.fov, e);
    const dutch = opts.coverMode ? 0.0 : GLM.mix(cam.from.dutch, cam.to.dutch, e);

    let breathAmp = shot.move === 'static' ? 0.008 : 0.016;
    if (shot.id === 'S01') breathAmp = 0.016 * GLM.smoothstep(0.0, 0.28, u);
    if (shot.id === 'S14') breathAmp = 0.0; // Exact Frame-0 lock!

    const rigState = rig.apply({
      frame: f,
      pos: camPos,
      look: camLook,
      fov,
      dutchDeg: dutch,
      breathAmp,
      shutterBlurScale: 0.26,
      minNear: 0.14,
      maxNear: 1.10,
    });

    // 4. Every-Frame 30 Hz Light-Space Texel-Snapped Shadow Pass (Zero-Flicker Law #3!)
    world.shadowRig.updateShadowMap(world.scene, shadowFocus, 5.6);

    // 5. Optical Post-FX & Animated H2 Diegetic Documentary Callouts (0% in climax!)
    const focusDist = Math.max(0.4, camera.position.distanceTo(tmpV.set(...cam.focus)));
    const inProtectedClimax = PROTECTED_WINDOWS.some(([w0, w1]) => t >= w0 && t < w1);

    let exposure = shot.set === 'COOP' ? 1.16 : 1.22;
    if (shot.id === 'S09') exposure = 1.24;

    let bloomAmt = shot.set === 'COOP' ? 0.28 : 0.36;
    if (shot.id === 'S09') bloomAmt = 0.42;

    callouts.length = 0;
    if (!inProtectedClimax && !opts.coverMode) {
      if (shot.id === 'S04' && u > 0.20) {
        const dp = GLM.clamp((u - 0.20) / 0.18, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(0.22, 1.62, -0.22), vDir: -1, vDist: 175, hDir: -1, drawProg: dp, label: 'LEFT OVIDUCT', value: '65 CM SINGLE TUBE', accent: '#E8A938' });
      } else if (shot.id === 'S05') {
        const yx = GLM.mix(-1.15, 0.85, yolkProgress);
        const dp = GLM.clamp(u / 0.14, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(yx, 0.18, 0.0), vDir: -1, vDist: 185, hDir: -1, drawProg: dp, label: 'MAGNUM STAGE', value: '3 HRS ALBUMEN WRAP', accent: '#E8A938' });
      } else if (shot.id === 'S07') {
        const dp = GLM.clamp(u / 0.12, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(0.95, -0.05, 0.0), vDir: -1, vDist: 185, hDir: -1, drawProg: dp, label: 'CALCITE PALISADE', value: '18-20 HRS SHELL', accent: '#E8A938' });
      } else if (shot.id === 'S09' && t < PROTECTED_WINDOWS[1][0] - 0.04) {
        const dp = GLM.clamp(u / 0.14, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(-0.46, 0.05, 0.24), vDir: -1, vDist: 180, hDir: -1, drawProg: dp, label: 'MEDULLARY BONE', value: 'FEMUR Ca RESERVE', accent: '#D94E34' });
      }
    }

    return {
      time: t,
      frame: f,
      shot: shot.id,
      shotU: u,
      postParams: {
        focusDist,
        dofRange: cam.dofRange,
        maxBlur: cam.maxBlur,
        bloomAmt,
        exposure,
        motionVec: rigState.motionVec,
        time: f >= TOTAL_FRAMES - 1 ? 0.0 : t,
      },
      hud: {
        time: t,
        frame: f,
        shot: shot.id,
        shotU: u,
        inProtectedClimax,
        callouts,
      },
    };
  }

  return { evaluateFrame };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function hexToRgba(hex, alpha) {
  const clean = (hex || '#E8A938').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 232;
  const g = parseInt(clean.slice(2, 4), 16) || 169;
  const b = parseInt(clean.slice(4, 6), 16) || 56;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function drawHenEggHudV7(ctx, state, captions, opts = { showCaptions: true }) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const hud = state.hud;
  ctx.clearRect(0, 0, W, H);

  if (opts.coverMode) {
    ctx.save();
    const topG = ctx.createLinearGradient(0, 0, 0, 620);
    topG.addColorStop(0.0, 'rgba(26, 16, 9, 0.90)');
    topG.addColorStop(0.58, 'rgba(26, 16, 9, 0.46)');
    topG.addColorStop(1.0, 'rgba(26, 16, 9, 0.0)');
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, W, 620);

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(14, 8, 4, 0.92)';
    ctx.shadowBlur = 28;
    ctx.font = '700 92px "Space Grotesk", sans-serif';
    ctx.fillStyle = '#FFF8EC';
    ctx.fillText('25 HOURS', W / 2, 205);

    ctx.font = '700 88px "Space Grotesk", sans-serif';
    ctx.fillStyle = '#E8A938';
    ctx.fillText('ONE EGG', W / 2, 306);

    roundRect(ctx, W / 2 - 290, 344, 580, 52, 8);
    ctx.fillStyle = 'rgba(30, 18, 10, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(232, 169, 56, 0.82)';
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.font = '700 22px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#F5E8CE';
    ctx.textBaseline = 'middle';
    ctx.fillText('MONARCH CAM · AVIAN BIOMECHANICS', W / 2, 371);
    ctx.restore();
    return;
  }

  if (hud.inProtectedClimax) return;

  // Restrained 2.5s entry stamp on S01 only (`H2_DIEGETIC_IN_WORLD` clean frame discipline)
  if (hud.shot === 'S01' && hud.time <= 2.55) {
    const stampAlpha = GLM.clamp(hud.time / 0.22, 0.0, 1.0) * GLM.clamp((2.55 - hud.time) / 0.25, 0.0, 1.0);
    ctx.save();
    ctx.globalAlpha = stampAlpha;
    ctx.font = '700 21px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(28, 17, 10, 0.80)';
    roundRect(ctx, 64, 114, 534, 46, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 169, 56, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#E8A938';
    roundRect(ctx, 64, 114, 6, 46, [8, 0, 0, 8]);
    ctx.fill();
    ctx.fillStyle = '#F7EBD4';
    ctx.textBaseline = 'middle';
    ctx.fillText('GALLUS GALLUS · 25-HOUR OVIDUCT CYCLE', 86, 138);
    ctx.restore();
  }

  // Animated 3D World-Tracked Diegetic Leader-Line Callouts
  for (const c of hud.callouts) {
    if (!c.visible) continue;
    const dp = c.drawProg !== undefined ? c.drawProg : 1.0;
    ctx.save();
    const ax = GLM.clamp(c.x, 150, W - 150);
    const ay = GLM.clamp(c.y, 330, H - 540);
    const vd = c.vDist || 165;
    const ex = GLM.clamp(ax + c.hDir * 95, 220, W - 220);
    const ey = GLM.clamp(ay + c.vDir * vd, 250, H - 500);

    // Target reticle ring + core dot
    const pulseR = 11.5 + 3.0 * Math.sin(hud.time * 8.0);
    ctx.beginPath();
    ctx.arc(ax, ay, pulseR, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(c.accent, 0.55 * dp);
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ax, ay, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = c.accent;
    ctx.fill();

    const seg1 = GLM.clamp(dp * 1.6, 0.0, 1.0);
    const seg2 = GLM.clamp((dp - 0.45) / 0.55, 0.0, 1.0);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(GLM.mix(ax, ex, seg1), GLM.mix(ay, ey, seg1));
    if (seg2 > 0.0) {
      ctx.lineTo(ex + c.hDir * 44 * seg2, ey);
    }
    ctx.strokeStyle = 'rgba(247, 235, 212, 0.90)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (seg2 > 0.05) {
      ctx.globalAlpha = seg2;
      const boxW = 334;
      const boxH = 76;
      const bx = c.hDir > 0 ? Math.min(W - boxW - 48, ex + 44) : Math.max(48, ex - 44 - boxW);
      const by = ey - boxH * 0.5;

      roundRect(ctx, bx, by, boxW, boxH, 9);
      ctx.fillStyle = 'rgba(26, 16, 10, 0.88)';
      ctx.fill();
      ctx.strokeStyle = hexToRgba(c.accent, 0.45);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = c.accent;
      roundRect(ctx, bx, by, 6, boxH, [9, 0, 0, 9]);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '700 19px "IBM Plex Mono", monospace';
      ctx.fillStyle = c.accent;
      ctx.fillText(c.label, bx + 20, by + 30);

      ctx.font = '700 23px "Space Grotesk", sans-serif';
      ctx.fillStyle = '#FFF8EC';
      ctx.fillText(c.value, bx + 20, by + 59);
    }
    ctx.restore();
  }

  // 19-Beat Syllable-Locked Kinetic Documentary Captions (`C01A` .. `C11B`)
  if (!opts.showCaptions) return;
  const active = captions.find((cp) => hud.time >= cp.t0 - 0.02 && hud.time <= cp.t1 + 0.07);
  if (!active) return;

  const dur = Math.max(0.18, active.t1 - active.t0);
  const prog = GLM.clamp((hud.time - active.t0) / dur, 0.0, 1.0);
  const enterU = GLM.clamp((hud.time - (active.t0 - 0.02)) / 0.11, 0.0, 1.0);
  const exitU = GLM.clamp(((active.t1 + 0.07) - hud.time) / 0.09, 0.0, 1.0);
  const easeEnter = 1.0 - Math.pow(1.0 - enterU, 4.0);
  // Crisp damped spring pop-in (overshoots ~1.014 subtly, settles rock-steady in 110ms!)
  const springPop = enterU < 1.0
    ? (0.94 + 0.06 * easeEnter + 0.014 * Math.sin(enterU * Math.PI))
    : 1.0;
  const ySlide = (1.0 - easeEnter) * 12.0;
  const cardAlpha = GLM.clamp(enterU * 1.4, 0.0, 1.0) * GLM.clamp(exitU * 1.3, 0.0, 1.0);

  // Safe-zone mobile card: x in [94..898] (< 905 right icon rail!), y in [1316..1484] (<= 1490 bottom scrub!)
  const cardW = 804;
  const cardH = 152;
  const cx = 94;
  const cy = 1330;
  const centerCardX = cx + cardW * 0.5;
  const centerCardY = cy + cardH * 0.5;

  ctx.save();
  ctx.globalAlpha = cardAlpha;
  ctx.translate(centerCardX, centerCardY + ySlide);
  ctx.scale(springPop, springPop);
  ctx.translate(-centerCardX, -centerCardY);

  // Main obsidian-amber glass caption plate
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, cx, cy, cardW, cardH, 14);
  ctx.fillStyle = 'rgba(22, 13, 8, 0.88)';
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = hexToRgba(active.accent, 0.52);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Left vertical accent spine
  ctx.fillStyle = active.accent;
  roundRect(ctx, cx, cy, 9, cardH, [14, 0, 0, 14]);
  ctx.fill();

  // Live bottom phrase-progress rail
  ctx.fillStyle = 'rgba(255, 248, 236, 0.12)';
  ctx.fillRect(cx + 9, cy + cardH - 5, cardW - 20, 3.5);
  ctx.fillStyle = active.accent;
  ctx.fillRect(cx + 9, cy + cardH - 5, (cardW - 20) * prog, 3.5);

  // Top-left floating biological stage badge (`active.stage`)
  if (active.stage) {
    ctx.font = '700 17px "IBM Plex Mono", monospace';
    const stW = ctx.measureText(active.stage).width + 28;
    const stX = cx + 22;
    const stY = cy - 17;
    roundRect(ctx, stX, stY, stW, 30, 7);
    ctx.fillStyle = 'rgba(30, 18, 11, 0.96)';
    ctx.fill();
    ctx.strokeStyle = hexToRgba(active.accent, 0.72);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = active.accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(active.stage, stX + 14, stY + 16);
  }

  // Syllable-locked dual-line typography with active key-phrase highlight pill!
  ctx.textBaseline = 'alphabetic';
  const drawKineticLine = (lineText, yPos, fontSize) => {
    if (!lineText) return;
    ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`;
    if (active.hi && lineText.includes(active.hi)) {
      const idx = lineText.indexOf(active.hi);
      const pre = lineText.slice(0, idx);
      const mid = active.hi;
      const post = lineText.slice(idx + mid.length);
      const preW = pre ? ctx.measureText(pre).width : 0;
      const midW = ctx.measureText(mid).width;
      const postW = post ? ctx.measureText(post).width : 0;
      const pillPad = 12;
      const totalW = preW + midW + postW + (pre ? 6 : 0) + (post ? 6 : 0);
      let curX = centerCardX - totalW * 0.5;

      ctx.textAlign = 'left';
      if (pre) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#FFF7EA';
        ctx.fillText(pre, curX, yPos);
        curX += preW + 6;
      }

      // Highlight pill behind `mid`!
      ctx.shadowBlur = 0;
      roundRect(ctx, curX - pillPad * 0.65, yPos - fontSize * 0.84, midW + pillPad * 1.3, fontSize * 1.04, 8);
      ctx.fillStyle = hexToRgba(active.accent, 0.24);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(active.accent, 0.68);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = active.accent === '#D94E34' ? '#FF8870' : '#FFD06B';
      ctx.fillText(mid, curX, yPos);
      curX += midW + 6;

      if (post) {
        ctx.fillStyle = '#FFF7EA';
        ctx.fillText(post, curX, yPos);
      }
    } else {
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#FFF7EA';
      ctx.fillText(lineText, centerCardX, yPos);
    }
  };

  drawKineticLine(active.l1, cy + 64, 41);
  drawKineticLine(active.l2, cy + 120, 43);
  ctx.restore();
}
