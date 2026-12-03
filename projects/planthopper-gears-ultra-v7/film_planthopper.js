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
} from './film_planthopper_world.js';
import VOICE_LOCK from './voice-lock-planthopper-gears-ultra-v7.json';

/**
 * MONARCH ULTRA GOD-MODE — 8-Shot Master Director, Optics & H2 Diegetic HUD
 * Locked 1:1 to `director-plan.json` & `voice-lock-planthopper-gears-ultra-v7.json`
 * (2,970 exact frames @ 30.000 fps / 99.000 s).
 */

export const SHOTS = VOICE_LOCK.shots;
export const CAPTIONS = VOICE_LOCK.captions;
export const PROTECTED_WINDOWS = VOICE_LOCK.protected_climax_windows_s;

const F_S03_FLASH = 663;   // 22.10 s
const F_S04_SNAP  = 1002;  // 33.40 s
const F_S04_GHOST = 1152;  // 38.40 s
const F_S05_CRACK = 1342;  // 44.72 s
const F_S06_BRAAM = 2061;  // 68.70 s
const F_TICK_1    = 35;    // 1.16 s
const F_TICK_2    = 100;   // 3.32 s
const F_LOOP_SERVO= 2927;  // 97.55 s

const FOV_35 = lensMmToThreeFovY(35, '9:16_short');
const FOV_40 = lensMmToThreeFovY(40, '9:16_short');
const FOV_50 = lensMmToThreeFovY(50, '9:16_short');
const FOV_65 = lensMmToThreeFovY(65, '9:16_short');

// Hero macro anchor pair shared by S01 (push_in) and S08 (pull_out) -> frame0 == frameLast
const HERO_WIDE  = { pos: [0.16, 0.94, 3.38], look: [0.0, 0.62, 0.0], fov: FOV_35, dutch: -0.5 };
const HERO_MACRO = { pos: [0.09, 0.76, 2.46], look: [0.0, 0.62, 0.05], fov: FOV_35, dutch: 0.3 };

const SHOT_CAM = {
  // S01 (35mm push_in): the amber gear fills the void; hook flash ticks
  S01_MACRO_HOOK: { from: HERO_WIDE, to: HERO_MACRO, focus: [0.0, 0.64, 0.0], dofRange: 4.6, maxBlur: 1.9 },
  // S02 (40mm crane_down): monstera garden wide -> IS08 on the midrib; ghost-arc hologram draws
  S02_THE_SCALE: {
    from: { pos: [2.05, 1.62, 3.75], look: [-0.28, 0.42, 0.55], fov: FOV_40, dutch: 0.4 },
    to:   { pos: [1.28, 1.02, 2.72], look: [-0.26, 0.46, 0.58], fov: FOV_40, dutch: -0.6 },
    focus: [-0.28, 0.47, 0.6], dofRange: 4.4, maxBlur: 1.8,
  },
  // S03 (65mm macro orbit): twin interlocked strips; the 30 µs sync flash
  S03_THE_MECHANISM: {
    from: { pos: [0.05, 0.76, 2.35], look: [0.01, 0.565, 0.0], fov: FOV_50, dutch: 0.0 },
    to:   { pos: [0.05, 0.76, 2.35], look: [0.01, 0.565, 0.0], fov: FOV_50, dutch: 0.0 },
    focus: [0.01, 0.575, 0.0], dofRange: 2.6, maxBlur: 1.8,
  },
  // S04 (50mm lateral dolly): tendon-pull re-enactment; dead specimen; gauge; ghost launch
  S04_THE_PROOF: {
    from: { pos: [1.10, 1.02, 2.55], look: [-0.28, 0.17, -0.05], fov: FOV_40, dutch: 0.0 },
    to:   { pos: [1.10, 1.02, 2.55], look: [-0.28, 0.17, -0.05], fov: FOV_40, dutch: 0.0 },
    focus: [0.0, 0.18, -0.05], dofRange: 4.0, maxBlur: 1.8,
  },
  // S05 (40mm push, sacred): exuvia splits; the gears are left behind (protected climax, HUD-free)
  S05_THE_TWIST: {
    from: { pos: [1.95, 1.72, 3.05], look: [0.02, 0.32, 0.02], fov: FOV_40, dutch: 1.2 },
    to:   { pos: [1.95, 1.72, 3.05], look: [0.02, 0.32, 0.02], fov: FOV_40, dutch: 1.2 },
    focus: [0.02, 0.14, 0.18], dofRange: 2.6, maxBlur: 2.1,
  },
  // S06 (40mm truck_lateral): petri diptych — NYMPH geared vs ADULT friction
  S06_THE_INSIGHT: {
    from: { pos: [-2.75, 1.12, 2.95], look: [-1.25, 0.34, 0.0], fov: FOV_40, dutch: 0.5 },
    to:   { pos: [1.65, 1.06, 2.80], look: [1.28, 0.34, 0.0], fov: FOV_40, dutch: -0.5 },
    focus: [0.0, 0.32, 0.0], dofRange: 4.8, maxBlur: 1.7,
  },
  // S07 (50mm slow arc): museum pedestal; amber -> steel morph 1957 -> 2013
  S07_THE_PAYOFF: {
    from: { pos: [-1.42, 1.86, 2.80], look: [0.0, 1.52, 0.0], fov: FOV_50, dutch: 0.0 },
    to:   { pos: [-1.42, 1.86, 2.80], look: [0.0, 1.52, 0.0], fov: FOV_50, dutch: 0.0 },
    focus: [0.0, 1.52, 0.0], dofRange: 2.6, maxBlur: 1.9,
  },
  // S08 (35mm pull_out): exact reverse of S01 -> lands on HERO_WIDE == frame0 (seamless loop)
  S08_THE_LOOP: { from: HERO_MACRO, to: HERO_WIDE, focus: [0.0, 0.62, 0.0], dofRange: 4.6, maxBlur: 1.9 },
};

const SET_LIGHT = {
  GEAR_MACRO: 'cinema_lab',
  NYMPH_LEAF: 'rainforest_canopy',
  LAB_BENCH:  'cinema_lab',
  MOULT:      'midnight_tungsten',
  DIPTYCH:    'cinema_lab',
  MUSEUM:     'midnight_tungsten',
};

function findShot(f) {
  for (const s of SHOTS) if (f >= s.f0 && f < s.f1) return s;
  return SHOTS[SHOTS.length - 1];
}

function appleFluidEase(x) {
  const rig = window.MONARCH_V7_RIG;
  return rig ? rig.cinematicSnapGlide(x) : GLM.easeInOutCubic(x);
}

export function createPlanthopperDirectorV7(world, camera) {
  const shotCuts = new Set(SHOTS.map((s) => s.f0));
  const rig = createCinemaCameraRig(camera, {
    totalFrames: TOTAL_FRAMES,
    shotCuts,
    impacts: [
      { frame: F_TICK_1,     amp: 0.013, decay: 0.30, freq: 2.1, durationFrames: 8 },
      { frame: F_TICK_2,     amp: 0.011, decay: 0.30, freq: 2.1, durationFrames: 8 },
      { frame: F_S03_FLASH,  amp: 0.030, decay: 0.22, freq: 1.8, durationFrames: 15 },
      { frame: F_S04_SNAP,   amp: 0.042, decay: 0.20, freq: 1.6, durationFrames: 19 },
      { frame: F_S04_GHOST,  amp: 0.017, decay: 0.30, freq: 2.2, durationFrames: 11 },
      { frame: F_S05_CRACK,  amp: 0.034, decay: 0.22, freq: 1.7, durationFrames: 16 },
      { frame: F_S06_BRAAM,  amp: 0.025, decay: 0.26, freq: 1.9, durationFrames: 14 },
      { frame: F_LOOP_SERVO, amp: 0.011, decay: 0.30, freq: 2.3, durationFrames: 8 },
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

    const setName = shot.id.startsWith('S02') ? 'NYMPH_LEAF'
      : shot.id.startsWith('S04') ? 'LAB_BENCH'
      : shot.id.startsWith('S05') ? 'MOULT'
      : shot.id.startsWith('S06') ? 'DIPTYCH'
      : shot.id.startsWith('S07') ? 'MUSEUM'
      : 'GEAR_MACRO';
    setImaxLightingPreset(SET_LIGHT[setName], { fogStart: 9.0, fogRange: 26.0 });
    shadowFocus.set(0.0, setName === 'MUSEUM' ? 1.25 : 0.4, 0.1);

    world.updateWorldState({ time: t, frame: f, shotId: shot.id, shotU: u, activeSet: setName });

    // Camera momentum & exact frame-0 loop lock
    const e = shot.id === 'S08_THE_LOOP' || shot.id === 'S01_MACRO_HOOK' ? appleFluidEase(u) : appleFluidEase(u);
    if (opts.coverMode) {
      camPos.set(HERO_WIDE.pos[0], HERO_WIDE.pos[1], HERO_WIDE.pos[2]);
      camLook.set(HERO_WIDE.look[0], HERO_WIDE.look[1], HERO_WIDE.look[2]);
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
    if (shot.id === 'S05_THE_TWIST') breathAmp = 0.009; // sacred push, barely breathing
    if (shot.id === 'S08_THE_LOOP') breathAmp = 0.010 * (1.0 - GLM.smoothstep(0.82, 1.0, u)); // freeze into loop
    if (f === 0 || f >= TOTAL_FRAMES - 1) breathAmp = 0.0;

    const rigState = rig.apply({
      frame: f,
      pos: camPos,
      look: camLook,
      fov,
      dutchDeg: dutch,
      breathAmp,
      shutterBlurScale: 0.24,
      minNear: 0.10,
      maxNear: 1.10,
    });

    world.shadowRig.updateShadowMap(world.scene, shadowFocus, 4.4);

    const focusDist = Math.max(0.35, camera.position.distanceTo(tmpV.set(...cam.focus)));
    const inProtectedClimax = PROTECTED_WINDOWS.some(([w0, w1]) => t >= w0 && t < w1);

    let exposure = 1.22;
    if (shot.id === 'S03_THE_MECHANISM') exposure = 1.13;
    if (setName === 'MOULT') exposure = 1.15;
    if (setName === 'MUSEUM') exposure = 1.14;
    if (setName === 'NYMPH_LEAF') exposure = 1.17;
    if (setName === 'LAB_BENCH') exposure = 1.15;
    if (setName === 'DIPTYCH') exposure = 1.24;

    let bloomAmt = 0.34;
    if (setName === 'MOULT') bloomAmt = 0.40;
    if (setName === 'MUSEUM') bloomAmt = 0.44;
    if (setName === 'GEAR_MACRO') bloomAmt = 0.36;

    callouts.length = 0;
    if (!inProtectedClimax && !opts.coverMode) {
      if (shot.id === 'S02_THE_SCALE' && u > 0.34) {
        const dp = GLM.clamp((u - 0.34) / 0.16, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(-0.30, 0.62, 0.62), vDir: -1, vDist: 175, hDir: -1, drawProg: dp, label: 'IS08 · NYMPH', value: '≈ 5 MM · JUMPS ≈ 1 M', accent: '#E8A938' });
      } else if (shot.id === 'S03_THE_MECHANISM' && t > 21.6) {
        const dp = GLM.clamp((t - 21.6) / 0.5, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(0.01, 0.575, 0.05), vDir: -1, vDist: 185, hDir: 1, drawProg: dp, label: '30 µs SYNC', value: 'BOTH LEGS · ONE INSTANT', accent: '#FFD06B' });
      } else if (shot.id === 'S04_THE_PROOF' && t > 33.55 && t <= 39.4) {
        const dp = GLM.clamp((t - 33.55) / 0.5, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(-0.44, 0.30, 0.18), vDir: -1, vDist: 180, hDir: -1, drawProg: dp, label: 'BURROWS & SUTTON', value: 'SCIENCE · 2013 · DEAD LEG SNAPS', accent: '#FF8870' });
      } else if (shot.id === 'S04_THE_PROOF' && t > 39.6) {
        const dp = GLM.clamp((t - 39.6) / 0.5, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(1.55, 0.18, -0.55), vDir: -1, vDist: 150, hDir: 1, drawProg: dp, label: '≈ 1 M RANGE', value: '200× BODY LENGTH', accent: '#6DF2FF' });
      } else if (shot.id === 'S06_THE_INSIGHT' && t > 55.0 && t < 62.5) {
        const dp = GLM.clamp((t - 55.0) / 0.6, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(-1.35, 0.62, 0.0), vDir: -1, vDist: 165, hDir: -1, drawProg: dp, label: 'NYMPH', value: 'GEARED · 10–12 TEETH', accent: '#E8A938' });
      } else if (shot.id === 'S06_THE_INSIGHT' && t > 62.5) {
        const dp = GLM.clamp((t - 62.5) / 0.6, 0.0, 1.0);
        callouts.push({ ...projectWorldAnchor(1.35, 0.62, 0.0), vDir: -1, vDist: 165, hDir: 1, drawProg: dp, label: 'ADULT', value: 'FRICTION PADS · 700 g', accent: '#6DF2FF' });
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
        setName,
        inProtectedClimax,
        callouts,
      },
    };
  }

  return { evaluateFrame };
}

// =============================================================================
// H2_DIEGETIC_IN_WORLD — obsidian/amber glass HUD, 0% in protected climax
// =============================================================================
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

export function drawPlanthopperHudV7(ctx, state, captions, opts = { showCaptions: true }) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const hud = state.hud;
  ctx.clearRect(0, 0, W, H);

  if (opts.coverMode) {
    ctx.save();
    const topG = ctx.createLinearGradient(0, 0, 0, 660);
    topG.addColorStop(0.0, 'rgba(16, 12, 6, 0.94)');
    topG.addColorStop(0.58, 'rgba(16, 12, 6, 0.55)');
    topG.addColorStop(1.0, 'rgba(16, 12, 6, 0.0)');
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, W, 660);

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(10, 7, 3, 0.94)';
    ctx.shadowBlur = 28;
    ctx.font = '700 84px "Space Grotesk", sans-serif';
    ctx.fillStyle = '#FFF6E6';
    ctx.fillText('REAL GEARS', W / 2, 218);
    ctx.fillStyle = '#F0A83B';
    ctx.fillText('IN A BUG', W / 2, 316);

    roundRect(ctx, W / 2 - 296, 352, 592, 52, 8);
    ctx.fillStyle = 'rgba(26, 18, 8, 0.9)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(232, 169, 56, 0.85)';
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#F6E9CC';
    ctx.textBaseline = 'middle';
    ctx.fillText('MONARCH CAM · MICRO MACHINE BIOLOGY', W / 2, 379);
    ctx.restore();
    return;
  }

  if (hud.inProtectedClimax) return; // 0%-HUD law

  // Persistent honesty micro-tag (top-right, quiet scrim) — never in climax
  ctx.save();
  ctx.globalAlpha = 0.62;
  ctx.font = '700 15px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(10, 9, 7, 0.72)';
  roundRect(ctx, W - 268, 64, 208, 28, 6);
  ctx.fill();
  ctx.fillStyle = '#E8C87A';
  ctx.textBaseline = 'middle';
  ctx.fillText('3D ILLUSTRATION', W - 76, 79);
  ctx.restore();

  // S01 entry stamp
  if (hud.shot === 'S01_MACRO_HOOK' && hud.time <= 2.6) {
    const stampAlpha = GLM.clamp(hud.time / 0.22, 0.0, 1.0) * GLM.clamp((2.6 - hud.time) / 0.28, 0.0, 1.0);
    ctx.save();
    ctx.globalAlpha = stampAlpha;
    ctx.font = '700 19px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(22, 16, 8, 0.82)';
    roundRect(ctx, 64, 116, 560, 46, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 169, 56, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#E8A938';
    roundRect(ctx, 64, 116, 6, 46, [8, 0, 0, 8]);
    ctx.fill();
    ctx.fillStyle = '#F7EDD8';
    ctx.textBaseline = 'middle';
    ctx.fillText('ISSUS COLEOPTRATUS · IS08 · NYMPH', 86, 140);
    ctx.restore();
  }

  // Diegetic leader-line callouts
  for (const c of hud.callouts) {
    if (!c.visible) continue;
    const dp = c.drawProg !== undefined ? c.drawProg : 1.0;
    ctx.save();
    const ax = GLM.clamp(c.x, 150, W - 150);
    const ay = GLM.clamp(c.y, 330, H - 540);
    const vd = c.vDist || 165;
    const ex = GLM.clamp(ax + c.hDir * 95, 220, W - 220);
    const ey = GLM.clamp(ay + c.vDir * vd, 250, H - 500);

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
    if (seg2 > 0.0) ctx.lineTo(ex + c.hDir * 44 * seg2, ey);
    ctx.strokeStyle = 'rgba(250, 240, 220, 0.92)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (seg2 > 0.05) {
      ctx.globalAlpha = seg2;
      const boxW = 348;
      const boxH = 76;
      const bx = c.hDir > 0 ? Math.min(W - boxW - 48, ex + 44) : Math.max(48, ex - 44 - boxW);
      const by = ey - boxH * 0.5;

      roundRect(ctx, bx, by, boxW, boxH, 9);
      ctx.fillStyle = 'rgba(22, 16, 9, 0.9)';
      ctx.fill();
      ctx.strokeStyle = hexToRgba(c.accent, 0.48);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = c.accent;
      roundRect(ctx, bx, by, 6, boxH, [9, 0, 0, 9]);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '700 18px "IBM Plex Mono", monospace';
      ctx.fillStyle = c.accent;
      ctx.fillText(c.label, bx + 20, by + 30);
      ctx.font = '700 21px "Space Grotesk", sans-serif';
      ctx.fillStyle = '#FFF6E4';
      ctx.fillText(c.value, bx + 20, by + 59);
    }
    ctx.restore();
  }

  if (!opts.showCaptions) return;
  const active = captions.find((cp) => hud.time >= cp.t0 - 0.02 && hud.time <= cp.t1 + 0.07);
  if (!active) return;
  const accent = active.accent || '#E8A938';

  const dur = Math.max(0.18, active.t1 - active.t0);
  const prog = GLM.clamp((hud.time - active.t0) / dur, 0.0, 1.0);
  const enterU = GLM.clamp((hud.time - (active.t0 - 0.02)) / 0.07, 0.0, 1.0);
  const exitU = GLM.clamp(((active.t1 + 0.07) - hud.time) / 0.09, 0.0, 1.0);
  const easeEnter = 1.0 - Math.pow(1.0 - enterU, 4.0);
  const springPop = enterU < 1.0
    ? (0.94 + 0.06 * easeEnter + 0.014 * Math.sin(enterU * Math.PI))
    : 1.0;
  const ySlide = (1.0 - easeEnter) * 12.0;
  const cardAlpha = GLM.clamp(enterU * 1.4, 0.0, 1.0) * GLM.clamp(exitU * 1.3, 0.0, 1.0);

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

  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, cx, cy, cardW, cardH, 14);
  ctx.fillStyle = 'rgba(20, 14, 8, 0.9)';
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = hexToRgba(accent, 0.52);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = accent;
  roundRect(ctx, cx, cy, 9, cardH, [14, 0, 0, 14]);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 246, 228, 0.13)';
  ctx.fillRect(cx + 9, cy + cardH - 5, cardW - 20, 3.5);
  ctx.fillStyle = accent;
  ctx.fillRect(cx + 9, cy + cardH - 5, (cardW - 20) * prog, 3.5);

  if (active.stage) {
    ctx.font = '700 17px "IBM Plex Mono", monospace';
    const stW = ctx.measureText(active.stage).width + 28;
    const stX = cx + 22;
    const stY = cy - 17;
    roundRect(ctx, stX, stY, stW, 30, 7);
    ctx.fillStyle = 'rgba(26, 18, 10, 0.96)';
    ctx.fill();
    ctx.strokeStyle = hexToRgba(accent, 0.72);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(active.stage, stX + 14, stY + 16);
  }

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
        ctx.fillStyle = '#FFF4E2';
        ctx.fillText(pre, curX, yPos);
        curX += preW + 6;
      }
      ctx.shadowBlur = 0;
      roundRect(ctx, curX - pillPad * 0.65, yPos - fontSize * 0.84, midW + pillPad * 1.3, fontSize * 1.04, 8);
      ctx.fillStyle = hexToRgba(accent, 0.25);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(accent, 0.7);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = accent === '#D94E34' || accent === '#E85A3C' ? '#FF9A82' : '#FFD06B';
      ctx.fillText(mid, curX, yPos);
      curX += midW + 6;

      if (post) {
        ctx.fillStyle = '#FFF4E2';
        ctx.fillText(post, curX, yPos);
      }
    } else {
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#FFF4E2';
      ctx.fillText(lineText, centerCardX, yPos);
    }
  };

  drawKineticLine(active.l1, cy + 64, 41);
  drawKineticLine(active.l2, cy + 120, 43);
  ctx.restore();
}
