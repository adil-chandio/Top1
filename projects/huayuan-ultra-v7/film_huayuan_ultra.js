import * as THREE from 'three';
import {
  createCinemaCameraRig,
  lensMmToThreeFovY,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  FPS,
  TOTAL_FRAMES,
} from './film_huayuan_ultra_world.js';
import VOICE_LOCK from './voice-lock-huayuan-ultra-v7.json';

export const SHOTS = VOICE_LOCK.shots;
export const LINE_TIMINGS = VOICE_LOCK.lines;
export const PROTECTED_WINDOWS = VOICE_LOCK.protected_climax_windows_s;

const FOV_24  = lensMmToThreeFovY(24,  '16:9_long'); // 45.8 deg vertical (73.7 deg horiz)
const FOV_35  = lensMmToThreeFovY(35,  '16:9_long'); // 32.3 deg vertical
const FOV_50  = lensMmToThreeFovY(50,  '16:9_long'); // 22.9 deg vertical
const FOV_105 = lensMmToThreeFovY(105, '16:9_long'); // 11.0 deg vertical macro!

const HERO_LOOP_CAM = {
  pos: [0.0, -0.78, 4.45],
  look: [0.0, -0.56, 0.45],
  fov: FOV_24,
};

const SHOT_CONFIG = {
  S01: {
    sceneId: 'CAMBRIAN_SHALLOW_REEF',
    from: HERO_LOOP_CAM,
    to: HERO_LOOP_CAM,
    dofRange: 22.0,
    maxBlur: 0.9,
    exposure: 1.24,
    bloomAmt: 0.085,
    badge: 'CAMBRIAN OCEAN RECONSTRUCTION  ·  >500 MA',
  },
  S02: {
    sceneId: 'CAMBRIAN_SHALLOW_REEF',
    from: { pos: [-2.65, 0.72, 3.85], look: [0.0, -0.88, 0.35], fov: FOV_35 },
    to:   { pos: [-1.95, 0.42, 3.05], look: [0.0, -0.98, 0.45], fov: FOV_35 },
    dofRange: 14.0,
    maxBlur: 1.25,
    exposure: 1.12,
    bloomAmt: 0.045,
    badge: 'SHALLOW-WATER EXTINCTION CRISIS  ·  TIME-COMPRESSED',
  },
  S03: {
    sceneId: 'CONTINENTAL_SLOPE_AVALANCHE',
    from: { pos: [1.35, 0.38, 3.65], look: [-0.20, -0.76, 0.05], fov: FOV_35 },
    to:   { pos: [1.92, 0.06, 4.02], look: [0.28, -0.92, 0.42],  fov: FOV_35 },
    dofRange: 18.0,
    maxBlur: 1.10,
    exposure: 1.38,
    bloomAmt: 0.065,
    badge: '', // 0% HUD during submarine turbidity mud-avalanche climax!
  },
  S04: {
    sceneId: 'HUAYUAN_QUARRY_SITE',
    from: { pos: [-0.96, 1.48, 3.08], look: [-0.02, 1.08, -0.22], fov: FOV_50 },
    to:   { pos: [0.42, 1.44, 2.92],  look: [0.06, 1.06, -0.18],  fov: FOV_50 },
    dofRange: 11.5,
    maxBlur: 1.35,
    exposure: 1.36,
    bloomAmt: 0.06,
    badge: 'HUAYUAN COUNTY, HUNAN, CHINA  ·  BLACK SHALE QUARRY',
  },
  S05: {
    sceneId: 'OUTER_SHELF_DEEP_BIOME',
    from: { pos: [-1.85, 1.95, 5.85], look: [0.0, -0.45, -0.35], fov: FOV_24 },
    to:   { pos: [-1.45, 0.35, 5.25], look: [0.0, -0.62, -0.25], fov: FOV_24 },
    dofRange: 24.0,
    maxBlur: 0.95,
    exposure: 1.38,
    bloomAmt: 0.08,
    badge: 'OUTER-SHELF ANCIENT SEA  ·  ~512 MILLION YEARS OLD',
  },
  S06: {
    sceneId: 'OUTER_SHELF_DEEP_BIOME',
    from: { pos: [2.25, -0.22, 3.85], look: [0.0, -0.68, 0.0], fov: FOV_35 },
    to:   { pos: [2.25, -0.22, 3.85], look: [0.0, -0.68, 0.0], fov: FOV_35 },
    dofRange: 14.0,
    maxBlur: 1.25,
    exposure: 1.38,
    bloomAmt: 0.075,
    badge: '153 ANIMAL SPECIES  ·  16 MAJOR GROUPS  (ZENG ET AL., NATURE)',
  },
  S07: {
    sceneId: 'OUTER_SHELF_DEEP_BIOME',
    from: { pos: [-0.42, -0.56, 1.62], look: [0.02, -0.82, 0.40], fov: FOV_50 },
    to:   { pos: [-0.42, -0.56, 1.62], look: [0.02, -0.82, 0.40], fov: FOV_50 },
    dofRange: 5.2,
    maxBlur: 2.15,
    exposure: 1.42,
    bloomAmt: 0.075,
    badge: 'ILLUSTRATIVE CAMBRIAN FAUNA  ·  HALLUCIGENIA & RADIODONT',
  },
  S08: {
    sceneId: 'HUAYUAN_QUARRY_SITE',
    from: { pos: [-0.14, 1.32, 0.78], look: [-0.06, 0.905, 0.04], fov: FOV_105 },
    to:   { pos: [0.10, 1.28, 0.74],  look: [0.02, 0.905, 0.04],  fov: FOV_105 },
    dofRange: 1.65,
    maxBlur: 2.45,
    exposure: 1.26,
    bloomAmt: 0.11,
    badge: 'CARBONIZED NERVOUS TISSUE TRACE  ·  105MM SPECIMEN MACRO',
  },
  S09: {
    sceneId: 'OUTER_SHELF_DEEP_BIOME',
    from: { pos: [0.32, -0.68, 5.15], look: [0.0, -0.35, -0.25], fov: FOV_35 },
    to:   { pos: [0.32, -0.68, 5.15], look: [0.0, -0.35, -0.25], fov: FOV_35 },
    dofRange: 20.0,
    maxBlur: 1.0,
    exposure: 1.26,
    bloomAmt: 0.08,
    badge: 'DEEPER-WATER REFUGE  ·  HYPOTHESIS STILL BEING TESTED',
  },
  S10: {
    sceneId: 'CAMBRIAN_SHALLOW_REEF',
    from: HERO_LOOP_CAM,
    to: HERO_LOOP_CAM,
    dofRange: 22.0,
    maxBlur: 0.9,
    exposure: 1.24,
    bloomAmt: 0.085,
    badge: 'HUAYUAN BIOTA  ·  ~512 MA',
  },
};

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuart(x) {
  return 1 - Math.pow(1 - x, 4);
}

export function createHuayuanUltraDirectorV7(world, camera) {
  const cutSet = new Set(SHOTS.map((s) => s.f0));
  const rig = createCinemaCameraRig(camera, {
    totalFrames: TOTAL_FRAMES,
    shotCuts: cutSet,
  });

  const vPos = new THREE.Vector3();
  const vLook = new THREE.Vector3();
  const vFrom = new THREE.Vector3();
  const vTo = new THREE.Vector3();

  function findShot(frame) {
    for (let i = SHOTS.length - 1; i >= 0; i--) {
      if (frame >= SHOTS[i].f0) return SHOTS[i];
    }
    return SHOTS[0];
  }

  function evaluateFrame(frame) {
    const clampedFrame = Math.max(0, Math.min(TOTAL_FRAMES - 1, frame));
    const t = clampedFrame / FPS;
    const shot = findShot(clampedFrame);
    const cfg = SHOT_CONFIG[shot.id];

    const span = Math.max(1, shot.f1 - shot.f0);
    const uRaw = THREE.MathUtils.clamp((clampedFrame - shot.f0) / span, 0.0, 1.0);
    const uEase = shot.id === 'S03' ? easeOutQuart(uRaw) : easeInOutCubic(uRaw);

    // Update physical 3D world & rigged skeletons first
    world.updateWorldAtFrame(clampedFrame, cfg.sceneId);

    vPos.lerpVectors(vFrom.set(...cfg.from.pos), vTo.set(...cfg.to.pos), uEase);
    vLook.lerpVectors(vFrom.set(...cfg.from.look), vTo.set(...cfg.to.look), uEase);
    const fov = THREE.MathUtils.lerp(cfg.from.fov, cfg.to.fov, uEase);

    // Zero breathing shake on S01/S10 loop seam so Frame 0 & Frame 1799 lock to < 1.0 MAE!
    const seamFade =
      clampedFrame < 24
        ? clampedFrame / 24.0
        : clampedFrame > TOTAL_FRAMES - 25
        ? (TOTAL_FRAMES - 1 - clampedFrame) / 24.0
        : 1.0;
    const isLockedTripod = shot.id === 'S01' || shot.id === 'S06' || shot.id === 'S07' || shot.id === 'S09' || shot.id === 'S10';
    const breathAmp = isLockedTripod ? 0.0012 * seamFade : 0.0038 * seamFade;

    const rigRes = rig.apply({
      frame: clampedFrame,
      pos: vPos,
      look: vLook,
      fov,
      breathAmp,
      minNear: 0.08,
      shutterBlurScale: 0.14,
    });

    const inProtectedClimax = PROTECTED_WINDOWS.some(
      ([w0, w1]) => t >= w0 && t <= w1
    );

    const periodicTime = Math.sin((clampedFrame / Math.max(1, TOTAL_FRAMES - 1)) * Math.PI * 2.0) * 12.0;
    return {
      frame: clampedFrame,
      t,
      shot,
      cfg,
      uRaw,
      inProtectedClimax,
      postParams: {
        focusDist: rigRes.focusDist,
        dofRange: cfg.dofRange,
        maxBlur: cfg.maxBlur,
        bloomAmt: cfg.bloomAmt,
        exposure: cfg.exposure,
        motionVec: rigRes.motionVec,
        time: periodicTime,
      },
    };
  }

  return { evaluateFrame };
}

/**
 * Wrap a narration sentence cleanly into 1 or 2 balanced lines for 16:9 lower-center subtitle.
 */
function wrapCaptionLines(text, maxChars = 54) {
  if (text.length <= maxChars) return [text];
  const words = text.split(' ');
  const mid = Math.ceil(text.length / 2);
  let bestIdx = 1;
  let bestDist = 999;
  let acc = 0;
  for (let i = 0; i < words.length - 1; i++) {
    acc += words[i].length + (i > 0 ? 1 : 0);
    const d = Math.abs(acc - mid);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i + 1;
    }
  }
  return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
}

/**
 * H1_DOCUMENTARY_LOWER_THIRD 16:9 Broadcast Typography & Poster Compositor
 * Strictly obeys 16:9 safe title zone ([96..1824] x [54..1016]) and 0%-HUD Climax Silence!
 */
export function drawHuayuanUltraHudV7(ctx, state, opts = { showCaptions: true, coverMode: false }) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);

  if (state.inProtectedClimax && !opts.coverMode) {
    return;
  }

  ctx.save();
  ctx.scale(W / 1920, H / 1080);

  if (opts.coverMode) {
    // 16:9 IMAX Documentary Poster Frame (`f = 105`)
    const grad = ctx.createLinearGradient(0, 720, 0, 1080);
    grad.addColorStop(0.0, 'rgba(3, 14, 22, 0.0)');
    grad.addColorStop(1.0, 'rgba(3, 14, 22, 0.76)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 720, 1920, 360);

    ctx.fillStyle = '#F4B942';
    ctx.fillRect(108, 846, 6, 134);

    ctx.font = '600 22px "IBM Plex Mono"';
    ctx.fillStyle = '#F4B942';
    ctx.fillText('EXTINCT LIFE  ·  ~512 MILLION YEARS AGO  ·  HUNAN, CHINA', 132, 872);

    ctx.font = '700 68px "Space Grotesk"';
    ctx.fillStyle = '#F4F8FA';
    ctx.fillText('AN OCEAN IN STONE', 130, 944);

    ctx.font = '500 25px "IBM Plex Mono"';
    ctx.fillStyle = '#CBE3EC';
    ctx.fillText('153 SPECIES  ·  16 MAJOR GROUPS  ·  SOFT BODIES & NERVES IN SHALE', 132, 982);
    ctx.restore();
    return;
  }

  // 1. Epistemic Documentary Upper-Left Pill Badge (fades gently in/out per shot)
  const badge = (state.cfg.badge || '').trim();
  if (badge) {
    const shotDur = Math.max(0.2, state.shot.t1 - state.shot.t0);
    const localT = state.t - state.shot.t0;
    const alphaIn = THREE.MathUtils.clamp(localT / 0.35, 0.0, 1.0);
    const alphaOut = THREE.MathUtils.clamp((shotDur - localT) / 0.35, 0.0, 1.0);
    const badgeAlpha = Math.min(alphaIn, alphaOut) * 0.92;

    if (badgeAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = badgeAlpha;
      ctx.font = '500 19px "IBM Plex Mono"';
      const tw = ctx.measureText(badge).width;
      const bx = 98;
      const by = 60;
      const bw = tw + 38;
      const bh = 38;

      ctx.fillStyle = 'rgba(5, 18, 28, 0.68)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 6);
      ctx.fill();

      // Reserved #F4B942 mineral accent bar on scientific proof & hypothesis shots
      const isAccentShot = state.shot.id === 'S06' || state.shot.id === 'S08' || state.shot.id === 'S09';
      ctx.fillStyle = isAccentShot ? '#F4B942' : '#72DDF2';
      ctx.fillRect(bx, by + 6, 4, bh - 12);

      ctx.fillStyle = '#E8F2F6';
      ctx.fillText(badge, bx + 18, by + 25);
      ctx.restore();
    }
  }

  // 2. Callout Data Card on S06 (153 Species / 16 Major Groups) & S08 (Optic Neuropils / Ventral Nerve Cord)
  if (state.shot.id === 'S06' && state.t >= 35.4 && state.t <= 42.6) {
    const aCard = Math.min(
      THREE.MathUtils.clamp((state.t - 35.4) / 0.4, 0, 1),
      THREE.MathUtils.clamp((42.6 - state.t) / 0.4, 0, 1)
    );
    ctx.save();
    ctx.globalAlpha = aCard * 0.94;
    ctx.fillStyle = 'rgba(5, 18, 28, 0.72)';
    ctx.beginPath();
    ctx.roundRect(98, 114, 380, 96, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 185, 66, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '700 40px "Space Grotesk"';
    ctx.fillStyle = '#F4B942';
    ctx.fillText('153 SPECIES', 118, 160);
    ctx.font = '500 19px "IBM Plex Mono"';
    ctx.fillStyle = '#DCEBF2';
    ctx.fillText('ACROSS 16 MAJOR ANIMAL GROUPS', 118, 192);
    ctx.restore();
  }

  if (state.shot.id === 'S08' && state.t >= 45.45 && state.t <= 49.25) {
    const aMacro = Math.min(
      THREE.MathUtils.clamp((state.t - 45.45) / 0.35, 0, 1),
      THREE.MathUtils.clamp((49.25 - state.t) / 0.35, 0, 1)
    );
    ctx.save();
    ctx.globalAlpha = aMacro * 0.94;
    const label =
      state.t < 46.65
        ? '01  OPTIC NEUROPILS & BRAIN TRACE'
        : '02  VENTRAL NERVE CORD & GANGLIA';
    ctx.font = '500 19px "IBM Plex Mono"';
    const lw = ctx.measureText(label).width + 36;
    ctx.fillStyle = 'rgba(10, 14, 18, 0.78)';
    ctx.beginPath();
    ctx.roundRect(98, 114, lw, 40, 6);
    ctx.fill();
    ctx.strokeStyle = '#F4B942';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#F4B942';
    ctx.fillText(label, 116, 140);
    ctx.restore();
  }

  // 3. Synchronized Lower-Center Broadcast Documentary Subtitles (1:1 locked to voice-02!)
  if (opts.showCaptions) {
    const activeLine = LINE_TIMINGS.find(
      (c) => state.t >= c.t0 - 0.04 && state.t <= c.t1 + 0.14
    );
    if (activeLine) {
      const lines = wrapCaptionLines(activeLine.text, 54);
      ctx.font = '600 30px "Space Grotesk"';
      const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const padX = 32;
      const lineH = 38;
      const boxW = maxW + padX * 2;
      const boxH = lines.length * lineH + 22;
      const boxX = (1920 - boxW) * 0.5;
      const boxY = 1004 - boxH;

      ctx.fillStyle = 'rgba(4, 13, 21, 0.74)';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 8);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#F3F7FA';
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, 960, boxY + 34 + idx * lineH);
      });
      ctx.textAlign = 'left';
    }
  }

  ctx.restore();
}
