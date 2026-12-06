import * as THREE from 'three';
import VL from './voice-lock-plant-v18.json';
import PLAN from '/projects/planthopper-gears-monarch-v1/director-plan.json';
import { FPS, TOTAL_FRAMES, DURATION_S, CUES, clamp, lerp, smoothstep } from './film_plant_world_v18.js';

const PAL = VL.palette;
const SHOTS = PLAN.shots.map((ps, idx) => ({ ...ps, set: ps.scene_id, lens_mm: ps.lens_mm_equiv, f0: VL.shots[idx].f0, f1: VL.shots[idx].f1 }));
const RAW_WORDS = VL.word_tokens || [];
const FRAME_AUDIO_ENV = VL.frame_audio_env || [];
const PROT = VL.protected_climax_windows_s || [];
const VAC = VL.vacuum_window_s;

export const CAPTIONS = VL.captions || [];

const easeOutQuart = (x) => 1 - Math.pow(1 - clamp(x), 4);
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// Build kinetic phrase beats from voice-lock `kinetic_specs` (supports multi-word `end_i` spans!)
const KINETIC_BEATS = (VL.kinetic_specs || []).map((spec, bIdx, arr) => {
  const flat = spec.rows.flat();
  const firstTok = RAW_WORDS[flat[0].i];
  const lastCell = flat[flat.length - 1];
  const lastTok = RAW_WORDS[lastCell.end_i ?? lastCell.i];
  const nextSpec = arr[bIdx + 1];
  const nextStart = nextSpec ? RAW_WORDS[nextSpec.rows.flat()[0].i].t0 : 999.0;
  const t0 = firstTok.t0 - 0.045;
  const naturalHold = lastTok.t1 + 0.13;
  const t1 = Math.min(naturalHold, nextStart - 0.012);
  const rows = spec.rows.map((r) =>
    r.map((cell) => {
      const rw = RAW_WORDS[cell.i];
      const rwEnd = cell.end_i !== undefined ? RAW_WORDS[cell.end_i] : rw;
      const style = cell.s || 'SETUP';
      return {
        text: (cell.txt || rw.w.toUpperCase()).replace(/[\u2013\u2014]/g, '-'),
        t0: rw.t0,
        t1: rwEnd.t1,
        style,
        size: Math.round((cell.sz || (style === 'SETUP' ? 48 : style === 'SERIF' ? 72 : 80)) * 1.05),
        underline: Boolean(cell.ul),
      };
    })
  );
  return { t0, t1, rows, lineId: spec.line_id };
});

function getKineticScrimStrength(t) {
  for (const b of KINETIC_BEATS) {
    if (t >= b.t0 - 0.08 && t <= b.t1 + 0.08) {
      return smoothstep(b.t0 - 0.08, b.t0 + 0.06, t) * (1 - smoothstep(b.t1 - 0.06, b.t1 + 0.08, t));
    }
  }
  return 0;
}

// Dual-FBO Seam Transitions (halfF in frames; mode 6 = bespoke asymmetric Issus ratchet wipe!)
const SEAM_TRANSITIONS = [
  { outId: 'S02', inId: 'S03', mode: 2, halfF: 5, dir: 1, color: PAL.gold },   // micron gear -> canopy pull-out portal
  { outId: 'S06', inId: 'S07', mode: 2, halfF: 5, dir: 1, color: PAL.amber },  // yaw-spin -> micron gear dive!
  { outId: 'S09', inId: 'S10', mode: 6, halfF: 4, dir: 1, color: PAL.gold },   // 12-tooth ratchet wipe -> dead-nymph lab
  { outId: 'S14', inId: 'S15', mode: 1, halfF: 3, dir: 1, color: PAL.coral },  // whip into pre-twist dolly-zoom
  { outId: 'S16', inId: 'S17', mode: 5, halfF: 5, dir: -1, color: PAL.coral }, // shed chitin shards -> smooth adult coxa
  { outId: 'S23', inId: 'S24', mode: 3, halfF: 5, dir: 1, color: PAL.amber },  // root fillet -> 1957 archival match-morph
  { outId: 'S24', inId: 'S25', mode: 4, halfF: 4, dir: 1, color: PAL.cyan },   // 1957 -> 2013 micro-CT laser wipe
  { outId: 'S25', inId: 'S26', mode: 2, halfF: 5, dir: 1, color: PAL.cyan },   // micro-CT -> nettle canopy
  { outId: 'S27', inId: 'S28', mode: 2, halfF: 6, dir: -1, color: PAL.gold },  // canopy -> micron gear loop plunge!
].map((tr) => ({
  ...tr,
  outIdx: SHOTS.findIndex((s) => s.id === tr.outId),
  inIdx: SHOTS.findIndex((s) => s.id === tr.inId),
}));

function findShotIndex(f) {
  for (let i = 0; i < SHOTS.length; i++) {
    if (f >= SHOTS[i].f0 && f < SHOTS[i].f1) return i;
  }
  return SHOTS.length - 1;
}

function projectWorldToUv(v, camera) {
  const p = v.clone().project(camera);
  return { u: p.x * 0.5 + 0.5, v: p.y * 0.5 + 0.5, z: p.z };
}

export function createPlantDirectorV18(world, camera) {
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const basePos = new THREE.Vector3();
  const baseLook = new THREE.Vector3();
  const rel = new THREE.Vector3();
  const pinWorld = new THREE.Vector3();
  const s0 = SHOTS[0];
  const s0Pos0 = new THREE.Vector3(...s0.camera_pos_xyz);
  const s0Look0 = new THREE.Vector3(...s0.look_at_xyz);
  const s0Dist0 = s0Pos0.distanceTo(s0Look0);
  const s0Fov0 = THREE.MathUtils.radToDeg(2 * Math.atan(18.0 / s0.lens_mm));
  // S01 starts already pushed in slightly along its probe_macro_glide at u=0:
  // V18 true-scale (pitch R = 200 um) macro camera rig — V17 distances were tuned for 3x toy gears.
  // S28 -> S01 loop convergence calls computeShotCamera(S01, 0) so the seam stays mathematically exact.
  const V18_CAM = {
    S01: { pos: [0.00058, -0.00068, 0.00192], look: [0, 0, 0], dutch: 0.15 },
    S02: { pos: [-0.00095, 0.00042, 0.00178], look: [0, 0, 0], dutch: -0.12 },
    S07: { pos: [-0.00022, -0.00030, 0.00088], look: [0, -0.000008, 0], dutch: 0.16 },
    S08: { pos: [0.00034, -0.00040, 0.00126], look: [0, 0, 0], dutch: 0.12 },
    S09: { pos: [-0.00016, -0.00028, 0.00064], look: [0, 0, 0], dutch: 0.12 },
    S16: { pos: [-0.00068, 0.00042, 0.00242], look: [0, -0.00004, 0], dutch: -0.06 },
    S28: { pos: [0.00035, -0.00045, 0.00235], look: [0, 0, 0], dutch: 0.15 },
  };
  function computeShotCamera(shot, u, outPos, outLook) {
    const e = shot.ease === 'easeInOutCubic' ? easeInOutCubic(u) : easeOutQuart(u);
    const v18c = V18_CAM[shot.id];
    if (v18c) { outPos.set(...v18c.pos); outLook.set(...v18c.look); }
    else { outPos.set(...shot.camera_pos_xyz); outLook.set(...shot.look_at_xyz); }
    const dist = outPos.distanceTo(outLook);
    rel.subVectors(outPos, outLook);
    const move = shot.move;
    if (move === 'push_in') {
      const k = lerp(1.0, 0.86, e);
      outPos.copy(outLook).addScaledVector(rel, k);
    } else if (move === 'pull_out') {
      const k = lerp(0.88, 1.06, e);
      outPos.copy(outLook).addScaledVector(rel, k);
    } else if (move === 'orbit_arc') {
      const ang = THREE.MathUtils.degToRad(lerp(-13, 13, e));
      const rXZ = Math.hypot(rel.x, rel.z);
      const th0 = Math.atan2(rel.x, rel.z) + ang;
      outPos.set(outLook.x + rXZ * Math.sin(th0), outPos.y, outLook.z + rXZ * Math.cos(th0));
    } else if (move === 'truck_lateral') {
      const dx = lerp(-0.10, 0.10, e) * dist;
      outPos.x += dx; outLook.x += dx * 0.6;
    } else if (move === 'probe_macro_glide') {
      const dx = lerp(-0.08, 0.08, e) * dist;
      outPos.x += dx;
      const k = lerp(1.03, 0.93, e);
      rel.subVectors(outPos, outLook);
      outPos.copy(outLook).addScaledVector(rel, k);
    } else if (move === 'tracking_follow') {
      const dx = lerp(-0.08, 0.08, e) * dist;
      outPos.x += dx; outLook.x += dx * 0.8;
    } else if (move === 'crane_arc') {
      outPos.y += lerp(0.0, 0.16, e) * dist;
      outPos.x += lerp(-0.06, 0.06, e) * dist;
    } else if (move === 'tilt') {
      outLook.y += lerp(-0.04, 0.10, e) * dist;
    } else if (move === 'dolly_zoom') {
      const k = lerp(1.0, 1.28, e);
      outPos.copy(outLook).addScaledVector(rel, k);
    }
    // Dutch roll on dutch_macro angle
    let dutch = v18c ? v18c.dutch : (shot.camera_angle === 'dutch_macro' ? -0.07 : 0.0);
    let fov = THREE.MathUtils.radToDeg(2 * Math.atan(18.0 / shot.lens_mm));
    if (move === 'dolly_zoom') fov /= lerp(1.0, 1.22, e);
    return { fov, dutch };
  }

  function monumentalForTime(t, shotId, focusDist) {
    // Returns { cfg, active } — while active, simultaneous kinetic phrase is suppressed (V13 non-duplication law!)
    const behind = focusDist * 1.45;
    const win = (t0, t1, fade = 0.14) => smoothstep(t0, t0 + fade, t) * (1 - smoothstep(t1 - fade, t1, t));
    let op = 0;
    // 1. 30 MICROSECONDS sync lock (S09)
    if (shotId === 'S09' && t >= CUES.sync_30us_t - 0.06 && t <= CUES.sync_30us_t + 1.25) {
      op = win(CUES.sync_30us_t - 0.06, CUES.sync_30us_t + 1.25, 0.12);
      const age = Math.max(0, t - (CUES.sync_30us_t - 0.04));
      const spring = 1 + 0.22 * Math.exp(-age * 9) * Math.cos(age * 18);
      return {
        active: op > 0.12,
        cfg: { word: '30 µs', yFrac: 0.25, fontPx: 250, scale: spring, color: PAL.gold, bottomColor: '#B8641C', glowColor: PAL.gold, opacity: op * 0.96, depthZ: focusDist * 0.96 },
      };
    }
    // 2. 3.9 m/s & 200× in dead-nymph proof (S13/S14)
    if ((shotId === 'S13' || shotId === 'S14') && t >= CUES.two_ms_t + 0.35 && t <= CUES.two_ms_t + 3.6) {
      op = win(CUES.two_ms_t + 0.35, CUES.two_ms_t + 3.6, 0.14);
      const is200 = t >= CUES.two_ms_t + 2.1;
      return {
        active: op > 0.12,
        cfg: { word: is200 ? '200×' : '3.9 m/s', yFrac: 0.19, fontPx: 236, scale: 1.0, color: is200 ? PAL.gold : PAL.cyan, bottomColor: is200 ? '#B8641C' : '#147A6E', opacity: op * 0.90, depthZ: behind },
      };
    }
    // 3. GEARS: OFF coral forensic stamp (S16 protected climax — teeth fall IN FRONT of stamp!)
    if (shotId === 'S16' && t >= VAC[1] + 0.08 && t <= CUES.gears_vanish_t + 1.55) {
      const slamT = CUES.gears_vanish_t + 0.22;
      op = smoothstep(VAC[1] + 0.08, slamT, t) * (1 - smoothstep(CUES.gears_vanish_t + 1.15, CUES.gears_vanish_t + 1.55, t));
      const age = Math.max(0, t - slamT);
      const sc = t < slamT ? lerp(1.35, 1.0, smoothstep(VAC[1] + 0.08, slamT, t)) : 1 + 0.10 * Math.exp(-age * 11) * Math.cos(age * 24);
      return {
        active: op > 0.05,
        cfg: { word: 'GEARS: OFF', yFrac: 0.17, fontPx: 214, scale: sc, rot: -0.065, stamp: true, color: PAL.coral, bottomColor: '#9E2B1D', glowColor: PAL.coral, opacity: op * 0.96, depthZ: focusDist * 0.70 },
      };
    }
    // 4. HYPOTHESIS honesty card (S18)
    if (shotId === 'S18' && t >= CUES.hypothesis_t - 0.05 && t <= CUES.hypothesis_t + 1.05) {
      op = win(CUES.hypothesis_t - 0.05, CUES.hypothesis_t + 1.05, 0.12);
      return {
        active: op > 0.12,
        cfg: { word: 'HYPOTHESIS', yFrac: 0.29, fontPx: 196, scale: 1.0, color: PAL.cyan, bottomColor: '#147A6E', opacity: op * 0.88, depthZ: behind },
      };
    }
    // 5. 5.5 m/s & 700 g adult superiority (S21)
    if (shotId === 'S21' && t >= CUES.adult_55_t - 0.05 && t <= CUES.seven_100g_t + 1.15) {
      op = win(CUES.adult_55_t - 0.05, CUES.seven_100g_t + 1.15, 0.12);
      const isG = t >= CUES.seven_100g_t - 0.05;
      return {
        active: op > 0.12,
        cfg: { word: isG ? '700 g' : '5.5 m/s', yFrac: 0.19, fontPx: 240, scale: 1.0, color: isG ? PAL.coral : PAL.cyan, bottomColor: isG ? '#9E2B1D' : '#147A6E', opacity: op * 0.92, depthZ: behind },
      };
    }
    // 6. 1957 -> 2013 match-cut years (S24/S25)
    if (shotId === 'S24' && t >= CUES.year_1957_t - 0.06 && t <= CUES.year_2013_t - 0.55) {
      op = win(CUES.year_1957_t - 0.06, CUES.year_2013_t - 0.55, 0.14);
      return {
        active: op > 0.12,
        cfg: { word: '1957', yFrac: 0.23, fontPx: 238, scale: 1.0, color: '#E7B971', bottomColor: '#8A5A22', opacity: op * 0.94, depthZ: focusDist * 0.72 },
      };
    }
    if (shotId === 'S25' && t >= CUES.year_2013_t - 0.04 && t <= CUES.year_2013_t + 1.35) {
      op = win(CUES.year_2013_t - 0.04, CUES.year_2013_t + 1.35, 0.12);
      return {
        active: op > 0.12,
        cfg: { word: '2013', yFrac: 0.28, fontPx: 250, scale: 1.0, color: PAL.cyan, bottomColor: '#0F6E64', opacity: op * 0.94, depthZ: focusDist * 1.30 },
      };
    }
    return { active: false, cfg: null };
  }

  function computeCameraAndNleForShot(f, shotIdx, u, opts = {}, isOverride = false) {
    const isFinalLoopFrame = !opts.coverMode && !isOverride && (f >= TOTAL_FRAMES - 1.001);
    const rawT = clamp(f / FPS, 0, DURATION_S);
    const t = isFinalLoopFrame ? 0.0 : rawT;
    const shot = opts.coverMode ? SHOTS[0] : SHOTS[shotIdx];
    const envIdx = isFinalLoopFrame ? 0 : clamp(Math.round(f), 0, FRAME_AUDIO_ENV.length - 1);
    const envPair = FRAME_AUDIO_ENV[envIdx] || [0, 0];
    const audioSub = (envPair[0] || 0) / 100.0;
    const audioTrans = (envPair[1] || 0) / 100.0;

    const camInfo = computeShotCamera(shot, isFinalLoopFrame ? 0.0 : u, camPos, camLook);
    let baseFov = camInfo.fov;
    let dutch = camInfo.dutch;

    // Seamless loop convergence over final 1.6s of S28 -> exact S01 frame-0 camera!
    if (!opts.coverMode && !isOverride && shot.id === 'S28') {
      const conv = smoothstep(DURATION_S - 1.6, DURATION_S - 1 / FPS, rawT);
      const targetPos = s0Pos0.clone();
      const targetLook = s0Look0.clone();
      // Match computeShotCamera(S01, u=0)
      const s0TmpP = new THREE.Vector3(), s0TmpL = new THREE.Vector3();
      const s0Info = computeShotCamera(s0, 0.0, s0TmpP, s0TmpL);
      camPos.lerp(s0TmpP, conv);
      camLook.lerp(s0TmpL, conv);
      baseFov = lerp(baseFov, s0Info.fov, conv);
      dutch = lerp(dutch, s0Info.dutch, conv);
    }
    if (isFinalLoopFrame) {
      const s0Info = computeShotCamera(s0, 0.0, camPos, camLook);
      baseFov = s0Info.fov;
      dutch = s0Info.dutch;
    }

    if (opts.coverMode) { camLook.y += 0.115e-3; camPos.y += 0.115e-3; }
    if (shot.id === 'S26') { camPos.set(-0.0045, 0.0042, 0.0205); camLook.set(0, 0.00035, 0); }
    if (shot.id === 'S23') {
      camLook.x -= 0.16e-3; camLook.y += 0.08e-3;
      camPos.x -= 0.16e-3; camPos.y += 0.08e-3; camPos.z += 0.85e-3;
    }
    camera.position.copy(camPos);
    camera.up.set(Math.sin(dutch), Math.cos(dutch), 0);
    camera.lookAt(camLook);
    const dist = Math.max(1e-5, camPos.distanceTo(camLook));
    camera.near = Math.max(1e-6, dist * 0.08);
    camera.far = dist * 12.0;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const activeSet = shot.scene_id;
    world.updateWorldState({
      frame: isFinalLoopFrame ? 0 : f,
      time: t,
      activeSet,
      shotId: isFinalLoopFrame ? 'S01' : shot.id,
      shotU: isFinalLoopFrame ? 0.0 : u,
      audioSub,
      audioTrans,
      isLoopSeam: isFinalLoopFrame,
    });

    const inProtectedClimax = !opts.coverMode && PROT.some(([w0, w1]) => rawT >= w0 && rawT <= w1);
    const monoMix = (!opts.coverMode && activeSet === 'FINAL_MOULT_CATHEDRAL')
      ? smoothstep(CUES.moult_start_t - 0.35, VAC[0], t) * (shot.id === 'S16' ? 0.26 : 1.0) : 0.0;

    // Color script era
    let colorEra = 0.0;
    if (activeSet === 'DEW_NETTLE_CANOPY') colorEra = 1.0;
    else if (activeSet === 'FINAL_MOULT_CATHEDRAL') colorEra = 2.0;
    else if (activeSet === 'ARCHIVE_TO_MICROCT_TUNNEL') colorEra = t >= CUES.year_2013_t - 0.25 ? 4.0 : 3.0;

    // Depth of field scaled to real scene optics
    const dofMode = isFinalLoopFrame ? SHOTS[0].dof_mode : shot.dof_mode;
    const focusDist = dist;
    const dofRange = dofMode === 'shallow' ? dist * 0.11 : dofMode === 'medium' ? dist * 0.32 : dist * 1.8;
    const maxBlur = opts.coverMode ? 3.2 : (dofMode === 'shallow' ? 8.5 : dofMode === 'medium' ? 4.2 : 0.0);

    // Motion energy drives adaptive 180-degree Halton sub-frame shutter!
    let motionEnergy = 0.0;
    if (!opts.coverMode && !isFinalLoopFrame) {
      if (shot.move !== 'static') motionEnergy = 0.30;
      const fastWindows = [
        [CUES.meter_jump_t - 0.02, CUES.meter_jump_t + 0.45],
        [CUES.unsync_t + 0.25, CUES.unsync_t + 1.2],
        [CUES.spin_out_t - 0.05, CUES.spin_out_t + 1.1],
        [CUES.sync_30us_t - 0.05, CUES.sync_30us_t + 1.0],
        [CUES.dead_jump_t - 0.08, CUES.dead_jump_t + 1.3],
        [CUES.gears_vanish_t - 0.06, CUES.gears_vanish_t + 1.6],
        [CUES.adult_55_t - 0.05, CUES.adult_55_t + 1.4],
      ];
      for (const [a, b] of fastWindows) {
        if (rawT >= a && rawT <= b) motionEnergy = Math.max(motionEnergy, 0.95);
      }
      if (shot.move === 'dolly_zoom') motionEnergy = Math.max(motionEnergy, 0.45);
    }

    // Monumental 3D depth-occluded Bebas (non-duplicating with kinetic words!)
    const mon = (!opts.coverMode && !isOverride && !isFinalLoopFrame)
      ? monumentalForTime(rawT, shot.id, focusDist)
      : { active: false, cfg: null };

    // Optical loupe (2.45x glass refraction — NO text pill/box!)
    let loupe = null;
    if (!opts.coverMode && !isOverride && !isFinalLoopFrame && !inProtectedClimax && !mon.active) {
      if (shot.id === 'S08' && u > 0.10 && u < 0.90) {
        const st = smoothstep(0.10, 0.28, u) * (1 - smoothstep(0.78, 0.90, u));
        const pv = projectWorldToUv(pinWorld.set(0, -10e-6, 0), camera);
        loupe = { strength: st, cx: 0.68, cy: 0.58, tx: clamp(pv.u, 0.25, 0.75), ty: clamp(1 - pv.v, 0.25, 0.75), radius: 0.21, zoom: 2.45 };
      } else if (shot.id === 'S18' && rawT >= CUES.broken_tooth_t - 0.1 && rawT <= CUES.broken_tooth_t + 1.4) {
        const st = smoothstep(CUES.broken_tooth_t - 0.1, CUES.broken_tooth_t + 0.15, rawT) * (1 - smoothstep(CUES.broken_tooth_t + 1.1, CUES.broken_tooth_t + 1.4, rawT));
        const pv = projectWorldToUv(pinWorld.set(-3.2e-3, 2.4e-3, 1.2e-3), camera);
        loupe = { strength: st, cx: 0.70, cy: 0.42, tx: clamp(pv.u, 0.22, 0.78), ty: clamp(1 - pv.v, 0.22, 0.78), radius: 0.20, zoom: 2.45 };
      } else if ((shot.id === 'S22' || shot.id === 'S23') && rawT >= CUES.root_fillets_t - 0.1 && rawT <= CUES.root_fillets_t + 1.5) {
        const st = smoothstep(CUES.root_fillets_t - 0.1, CUES.root_fillets_t + 0.15, rawT) * (1 - smoothstep(CUES.root_fillets_t + 1.2, CUES.root_fillets_t + 1.5, rawT));
        const pv = projectWorldToUv(pinWorld.set(-0.15e-3, -0.12e-3, 0.12e-3), camera);
        loupe = { strength: st, cx: 0.66, cy: 0.60, tx: clamp(pv.u, 0.22, 0.78), ty: clamp(1 - pv.v, 0.22, 0.78), radius: 0.21, zoom: 2.45 };
      }
    }

    const hasSpokenBeat = (!opts.coverMode && !isFinalLoopFrame && !mon.active && !inProtectedClimax)
      ? getKineticScrimStrength(rawT) : 0.0;

    return {
      time: t,
      rawTime: rawT,
      frame: f,
      shot: isFinalLoopFrame ? 'S01' : shot.id,
      shotIdx,
      shotU: u,
      postParams: {
        focusDist,
        dofRange,
        maxBlur,
        bloomAmt: activeSet === 'TROCHANTER_MICRON_STAGE' ? 0.46 : 0.36,
        exposure: activeSet === 'DEW_NETTLE_CANOPY' ? (shot.id === 'S26' ? 1.38 : 1.18) : activeSet === 'FINAL_MOULT_CATHEDRAL' ? 1.22 : 1.12,
        vignette: 0.30,
        halation: 0.22,
        time: t,
      },
      nle: {
        colorEra,
        monoMix,
        audioSub,
        audioTrans,
        embedText: mon.cfg,
        loupe,
        scopeBarH: 0.0,
        captionScrim: hasSpokenBeat,
        transition: null,
      },
      hud: {
        time: isFinalLoopFrame ? 0.0 : rawT,
        frame: f,
        shot: isFinalLoopFrame ? 'S01' : shot.id,
        shotU: u,
        setId: activeSet,
        audioSub,
        audioTrans,
        motionEnergy: isFinalLoopFrame ? 0.0 : motionEnergy,
        inProtectedClimax,
        monumentalActive: mon.active,
        isLoopSeam: isFinalLoopFrame,
      },
    };
  }

  function evaluateShotOverride(frame, shotIdx, shotU, opts = {}) {
    const f = clamp(frame, 0, TOTAL_FRAMES - 1);
    const shot = SHOTS[shotIdx];
    const u = shotU === null || shotU === undefined
      ? clamp((f - shot.f0) / Math.max(1, shot.f1 - shot.f0), 0, 1)
      : clamp(shotU, 0, 1);
    const st = computeCameraAndNleForShot(f, shotIdx, u, opts, true);
    // Allow monumental words on incoming shot during transitions too, computed from raw time
    const mon = monumentalForTime(st.rawTime, shot.id, st.postParams.focusDist);
    if (shot.id === SHOTS[Math.max(0, shotIdx)].id && (shot.id === 'S16' || shot.id === 'S09' || shot.id === 'S25' || shot.id === 'S24')) {
      st.nle.embedText = mon.cfg;
    }
    return st;
  }

  function evaluateFrame(frame, opts = {}) {
    const f = clamp(frame, 0, TOTAL_FRAMES - 1);
    const shotIdx = opts.coverMode ? 0 : findShotIndex(f);
    const shot = SHOTS[shotIdx];
    const u = opts.coverMode ? 0.32 : clamp((f - shot.f0) / Math.max(1, shot.f1 - shot.f0), 0, 1);
    const state = computeCameraAndNleForShot(f, shotIdx, u, opts, false);

    if (!opts.coverMode && f > 4 && f < TOTAL_FRAMES - 8) {
      for (const tr of SEAM_TRANSITIONS) {
        const cutF = SHOTS[tr.inIdx].f0;
        const f0 = cutF - tr.halfF;
        const f1 = cutF + tr.halfF;
        if (f >= f0 && f < f1) {
          state.nle.transition = {
            active: true,
            mode: tr.mode,
            dir: tr.dir,
            color: tr.color,
            progress: clamp((f - f0 + 0.5) / (f1 - f0), 0, 1),
            outShotIdx: tr.outIdx,
            inShotIdx: tr.inIdx,
          };
          state.hud.motionEnergy = Math.max(state.hud.motionEnergy, 0.65);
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
// V10.5 ZERO-BOX KINETIC TYPOGRAPHY + MONARCH CAM HONESTY MICRO-LABELS + COVER
// =============================================================================
function springCriticallyDamped(ageS) {
  if (ageS <= 0) return { scale: 0.72, yOff: 28.0, alpha: 0.0, tilt: -0.04 };
  const u = Math.min(1.0, ageS / 0.165);
  const decay = Math.exp(-9.5 * u);
  const osc = Math.cos(13.5 * u);
  const scale = 1.0 - 0.28 * decay * osc;
  const yOff = 28.0 * Math.pow(1.0 - Math.min(1.0, ageS / 0.125), 3.0);
  const alpha = smoothstep(0.0, 0.055, ageS);
  const tilt = -0.045 * Math.pow(1.0 - Math.min(1.0, ageS / 0.13), 2.0);
  return { scale, yOff, alpha, tilt };
}

function getFontString(tk) {
  if (tk.style === 'SERIF') return `italic 700 ${tk.size}px "Playfair Display", Georgia, serif`;
  if (tk.style === 'SETUP') return `800 ${tk.size}px "Montserrat", sans-serif`;
  if (tk.style === 'CRUSH') return `900 ${tk.size}px "Montserrat", sans-serif`;
  return `italic 900 ${tk.size}px "Montserrat", sans-serif`;
}

function buildWordFill(ctx, tk, x, y) {
  const topY = y - tk.size * 0.88;
  const botY = y + tk.size * 0.14;
  const g = ctx.createLinearGradient(x, topY, x, botY);
  if (tk.style === 'HERO_GOLD') {
    g.addColorStop(0.0, '#FFFDF4'); g.addColorStop(0.42, '#F7C35F'); g.addColorStop(0.80, '#D98A32'); g.addColorStop(1.0, '#9E5314');
  } else if (tk.style === 'HERO_AMBER') {
    g.addColorStop(0.0, '#FFF4E0'); g.addColorStop(0.45, '#F0A958'); g.addColorStop(0.85, '#D98A32'); g.addColorStop(1.0, '#8A4410');
  } else if (tk.style === 'HERO_CYAN') {
    g.addColorStop(0.0, '#F2FFFC'); g.addColorStop(0.45, '#8CF2E4'); g.addColorStop(0.85, '#3AD4BE'); g.addColorStop(1.0, '#128578');
  } else if (tk.style === 'HERO_EMBER' || tk.style === 'CRUSH' || tk.style === 'STRIKE') {
    g.addColorStop(0.0, '#FFF3F0'); g.addColorStop(0.42, '#F7A398'); g.addColorStop(0.80, '#E86452'); g.addColorStop(1.0, '#A32B1D');
  } else if (tk.style === 'SERIF') {
    g.addColorStop(0.0, '#FFFFFF'); g.addColorStop(0.55, '#FBF1D8'); g.addColorStop(1.0, '#E8C483');
  } else {
    g.addColorStop(0.0, '#FFFFFF'); g.addColorStop(0.65, '#EEF3FA'); g.addColorStop(1.0, '#C6D2E2');
  }
  return g;
}

function getGlowColor(style, alpha = 0.65) {
  if (style === 'HERO_GOLD' || style === 'HERO_AMBER' || style === 'SERIF') return `rgba(247, 195, 95, ${alpha})`;
  if (style === 'HERO_CYAN') return `rgba(58, 212, 190, ${alpha})`;
  if (style === 'HERO_EMBER' || style === 'CRUSH' || style === 'STRIKE') return `rgba(232, 100, 82, ${alpha})`;
  return `rgba(13, 18, 26, ${alpha})`;
}

function getHonestyLabel(state) {
  const t = state.hud.time;
  const s = state.hud.shot;
  const setId = state.hud.setId;
  if (s === 'S04' || s === 'S06') return { text: 'COUNTERFACTUAL SIM · WITHOUT GEARS', color: PAL.coral };
  if (setId === 'TENDON_REENACTMENT_BENCH') return { text: '3D RE-ENACTMENT · BURROWS & SUTTON, 2013', color: PAL.cyan };
  if (s === 'S08' && t >= 21.5 && t <= 23.65) {
    return t < 22.65
      ? { text: 'FEA · 3 TEETH SHARE: 190 MPa (<490 MPa LIMIT)', color: PAL.cyan }
      : { text: 'FEA · 1 TOOTH: 570 MPa > LIMIT · 12× DEFL.', color: PAL.coral };
  }
  if (setId === 'FINAL_MOULT_CATHEDRAL') {
    return s === 'S16'
      ? { text: 'FINAL MOULT · 240 Hz RAPIER MID-FLANK SNAP', color: PAL.coral }
      : { text: '3D ILLUSTRATION · FINAL MOULT', color: PAL.ink };
  }
  if (setId === 'INSTAR_REGENERATION_VAULT') return { text: 'HYPOTHESIS (BURROWS & SUTTON) · 3D ILLUSTRATION', color: PAL.cyan };
  if (setId === 'ARCHIVE_TO_MICROCT_TUNNEL') {
    return t >= CUES.year_2013_t - 0.25
      ? { text: '3D MICRO-CT ILLUSTRATION · 2013', color: PAL.cyan }
      : { text: 'ARCHIVAL RECONSTRUCTION · 1957', color: PAL.gold };
  }
  if (setId === 'CHITIN_STEEL_MORPH_ATELIER') return { text: 'CHITIN vs STEEL · FLANK STRESS vs ROOT FILLET', color: PAL.gold };
  if (setId === 'ADULT_COXA_FRICTION_STAGE') return { text: '3D ILLUSTRATION · ADULT COXA (NO GEARS)', color: PAL.cyan };
  if (setId === 'TROCHANTER_MICRON_STAGE') return { text: s === 'S09' ? '30,000 fps · 0.03 ms FLASH · 1 µm SDF' : '3D ILLUSTRATION · HIND TROCHANTER · 1 µm SDF', color: PAL.gold };
  if (setId === 'BALLISTIC_SCHLIEREN_BAY' && (s === 'S13' || s === 'S14')) return { text: '3D RE-ENACTMENT · TRAJECTORY SLOWED', color: PAL.gold };
  if (setId === 'BALLISTIC_SCHLIEREN_BAY' && s === 'S21') return { text: '3D COMPARISON · TRAJECTORY SLOWED', color: PAL.cyan };
  return null;
}

export function drawPlantHudV18(ctx, state, opts = { showCaptions: true }) {
  const CW = ctx.canvas.width;
  const CH = ctx.canvas.height;
  ctx.clearRect(0, 0, CW, CH);
  ctx.save();
  ctx.scale(CW / 1080, CH / 1920);
  const W = 1080;
  const H = 1920;
  const hud = state.hud;

  // 1. SCULPTURAL ZERO-BOX COVER POSTER ("REAL GEARS / in a 5 mm bug.")
  if (opts.coverMode) {
    ctx.save();
    const topG = ctx.createLinearGradient(0, 0, 0, 620);
    topG.addColorStop(0.0, 'rgba(9, 13, 20, 0.86)');
    topG.addColorStop(0.6, 'rgba(9, 13, 20, 0.35)');
    topG.addColorStop(1.0, 'rgba(9, 13, 20, 0.0)');
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, W, 620);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';

    ctx.font = '700 28px "IBM Plex Mono", "Montserrat", monospace';
    ctx.fillStyle = PAL.cyan;
    ctx.shadowBlur = 0;
    ctx.fillText('M O N A R C H   C A M', W / 2, 128);

    ctx.font = '400 186px "Bebas Neue", "Montserrat", sans-serif';
    ctx.shadowColor = 'rgba(4, 8, 14, 0.92)';
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 8;
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(6, 10, 18, 0.88)';
    ctx.strokeText('REAL GEARS', W / 2, 310);
    const g1 = ctx.createLinearGradient(0, 150, 0, 315);
    g1.addColorStop(0.0, '#FFFFFF'); g1.addColorStop(0.50, PAL.gold); g1.addColorStop(1.0, PAL.amber);
    ctx.fillStyle = g1;
    ctx.fillText('REAL GEARS', W / 2, 310);

    ctx.font = 'italic 700 80px "Playfair Display", Georgia, serif';
    ctx.lineWidth = 8;
    ctx.strokeText('in a 5 mm bug.', W / 2, 412);
    const g2 = ctx.createLinearGradient(0, 340, 0, 420);
    g2.addColorStop(0.0, '#FFFFFF'); g2.addColorStop(0.65, '#BDF7EE'); g2.addColorStop(1.0, PAL.cyan);
    ctx.fillStyle = g2;
    ctx.fillText('in a 5 mm bug.', W / 2, 412);
    ctx.restore();
    ctx.restore();
    return;
  }

  if (!opts.showCaptions) { ctx.restore(); return; } // isLoopSeam renders S01 f=0 world -> MUST render S01 f=0 HUD too!

  const t = hud.time;
  const inTrans = Boolean(state.nle?.transition?.active);

  // 2. BOX-FREE EDITORIAL HONESTY MICRO-LABEL (top-left safe zone, hairline tick, zero box!)
  const honesty = getHonestyLabel(state);
  if (honesty && !inTrans) {
    ctx.save();
    const x0 = 58, y0 = 126;
    ctx.strokeStyle = honesty.color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.88;
    ctx.beginPath(); ctx.moveTo(x0, y0 - 14); ctx.lineTo(x0, y0 + 14); ctx.stroke();
    ctx.font = '600 22px "Montserrat", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(5, 9, 16, 0.92)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#EEF3FA';
    ctx.fillText(honesty.text, x0 + 16, y0);
    ctx.restore();
  }

  // 3. B6 SPLIT COMPARE COLUMN HEADERS (GEARS ON vs GEARS OFF — no spoken duplication!)
  if ((hud.shot === 'S18' || hud.shot === 'S19') && !inTrans) {
    ctx.save();
    const op = smoothstep(48.1, 48.6, t) * (1 - smoothstep(54.6, 55.1, t));
    if (op > 0.01) {
      ctx.globalAlpha = op * 0.95;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '400 66px "Bebas Neue", sans-serif';
      ctx.shadowColor = 'rgba(4, 8, 14, 0.9)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = PAL.gold;
      ctx.fillText('NYMPH · GEARS ON', W * 0.27, 252);
      ctx.fillStyle = PAL.cyan;
      ctx.fillText('ADULT · GEARS OFF', W * 0.73, 252);
      // Hairline rules beneath each column header
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PAL.gold;
      ctx.beginPath(); ctx.moveTo(W * 0.12, 270); ctx.lineTo(W * 0.42, 270); ctx.stroke();
      ctx.strokeStyle = PAL.cyan;
      ctx.beginPath(); ctx.moveTo(W * 0.58, 270); ctx.lineTo(W * 0.88, 270); ctx.stroke();
    }
    ctx.restore();
  }

  // V13 NON-DUPLICATION LAW: suppress simultaneous kinetic phrase during 3D Bebas monumental cards,
  // protected pure-cinema climax windows, and dual-FBO transitions!
  if (hud.inProtectedClimax || hud.monumentalActive || inTrans) { ctx.restore(); return; }

  const beat = KINETIC_BEATS.find((b) => t >= b.t0 && t < b.t1);
  if (!beat) { ctx.restore(); return; }
  const exitAlpha = clamp((beat.t1 - t) / 0.085, 0, 1);
  const exitLiftY = (1 - exitAlpha) * -14.0;
  if (exitAlpha <= 0.01) { ctx.restore(); return; }

  const numRows = beat.rows.length;
  const baseCenterY = numRows === 1 ? 1560 : numRows === 2 ? 1506 : 1452;
  const rowStepY = 96;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.textBaseline = 'alphabetic';

  for (let rIdx = 0; rIdx < numRows; rIdx++) {
    const row = beat.rows[rIdx];
    const rowY = baseCenterY + rIdx * rowStepY + exitLiftY;
    const gap = 22;
    const widths = row.map((tk) => {
      ctx.font = getFontString(tk);
      return ctx.measureText(tk.text).width;
    });
    const rawRowW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, row.length - 1);
    const maxSafeW = W * 0.88;
    const rowFitScale = rawRowW > maxSafeW ? maxSafeW / rawRowW : 1.0;

    ctx.save();
    ctx.translate(W * 0.5, rowY);
    ctx.scale(rowFitScale, rowFitScale);
    let curX = -rawRowW * 0.5;

    for (let wIdx = 0; wIdx < row.length; wIdx++) {
      const tk = row[wIdx];
      const wW = widths[wIdx];
      const appearT = tk.t0 - 0.042;
      const age = t - appearT;
      if (age >= 0.0) {
        const isHero = tk.style !== 'SETUP';
        const isCurrent = t >= tk.t0 - 0.02 && t <= tk.t1 + 0.04;
        const uWord = clamp((t - tk.t0) / Math.max(0.08, tk.t1 - tk.t0), 0, 1);
        let { scale, yOff, alpha, tilt } = springCriticallyDamped(age);

        if (tk.style === 'CRUSH') {
          const uCrush = Math.min(1.0, age / 0.14);
          yOff = -48.0 * Math.pow(1.0 - uCrush, 3.0);
          const tremor = age > 0.09 && age < 0.28 ? Math.sin(age * 95.0) * 4.5 * (1 - (age - 0.09) / 0.19) : 0;
          yOff += tremor;
          scale = 1.0 + 0.24 * Math.pow(1.0 - uCrush, 2.0);
          tilt = 0.0;
        } else if (isHero && isCurrent) {
          scale *= 1.0 + 0.055 * Math.sin(uWord * Math.PI) + 0.03 * (hud.audioTrans || 0);
        } else if (!isHero) {
          tilt = 0.0;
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

        // Layer 1: AO shadow + crisp obsidian stroke (box-free legibility!)
        ctx.shadowColor = 'rgba(5, 9, 16, 0.95)';
        ctx.shadowBlur = isHero ? 28 : 20;
        ctx.shadowOffsetY = isHero ? 8 : 6;
        ctx.lineWidth = isHero ? 10.5 : 8.0;
        ctx.strokeStyle = 'rgba(8, 12, 20, 0.90)';
        ctx.strokeText(tk.text, curX, 0);

        // Layer 2: Monarch Cam metallic gradient + optical glow
        ctx.shadowColor = isHero ? getGlowColor(tk.style, isCurrent ? 0.65 : 0.32) : 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = isHero ? (isCurrent ? 24 : 12) : 8;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = buildWordFill(ctx, tk, curX, 0);
        ctx.fillText(tk.text, curX, 0);

        // Layer 3: Active hero specular sheen
        if (isHero && isCurrent && uWord > 0.02 && uWord < 0.98) {
          const sheenX = curX + (uWord * 1.3 - 0.15) * wW;
          const sheenG = ctx.createLinearGradient(sheenX - 46, -tk.size, sheenX + 46, 0);
          sheenG.addColorStop(0.0, 'rgba(255,255,255,0.0)');
          sheenG.addColorStop(0.5, 'rgba(255,255,255,0.52)');
          sheenG.addColorStop(1.0, 'rgba(255,255,255,0.0)');
          ctx.shadowBlur = 0;
          ctx.fillStyle = sheenG;
          ctx.fillText(tk.text, curX, 0);
        }

        // Layer 4: Tapered laser underline sweep
        if (tk.underline) {
          const ulP = smoothstep(0.04, 0.34, age);
          if (ulP > 0.01) {
            const ulW = wW * ulP;
            const ulY = 13;
            const ulG = ctx.createLinearGradient(curX, ulY, curX + wW, ulY);
            const cMain = tk.style === 'HERO_CYAN' ? PAL.cyan
              : (tk.style === 'HERO_EMBER' || tk.style === 'CRUSH') ? PAL.coral : PAL.gold;
            ulG.addColorStop(0.0, 'rgba(255,255,255,0.12)');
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
        ctx.restore();
      }
      curX += wW + gap;
    }
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();
}
