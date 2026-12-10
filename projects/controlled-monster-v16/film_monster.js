// =============================================================================
// THE CONTROLLED MONSTER (V16) — Director  (revision 3)
// One location, one mirror, one 180° line. 12 shots / 6 plan beats / 36.000s.
//
// Beat map (director-plan.json ↔ measured VO energy):
//   B1 0.0–5.6   interrogation over the shoulder, then the cold profile
//   B2 5.6–11.6  three blows absorbed by the glass, reflection a beat behind
//   B3 11.6–17.0 rabbit in the cone → tilt to the horned shadow on the wall
//   B4 17.0–23.6 the reflection stops copying him and stands at full scale
//   B5 23.6–30.6 he lifts the weight, swings, and the barrier gives at 31.7s
//   B6 30.6–36.0 wet street, the monster behind him, the last word
// =============================================================================
import * as THREE from 'three';
import {
  CinematicCurves,
  evaluatePhysicalCameraRig,
  SHARED_LIGHT_UNIFORMS,
  drawGodV2KineticTypography,
} from '/tools/monarch-v6-imax-sdk/index.js';
import { FPS, TOTAL_FRAMES, MIRROR_Z } from './film_monster_world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// how the world is lit/posed per shot; the hero's street mark for the verdict
const HERO_ROOM = { x: -0.16, z: -1.50 };
const HERO_STREET = { x: 3.95, z: 2.35 };
const MONSTER_STREET = { x: 5.62, z: 0.10 };
const BREAK_FRAME = 951; // 31.70s — inside the VO's own silence

export const SHOTS = [
  { id: 'S01_OVER_SHOULDER_TO_GLASS', f0: 0, f1: 120, lens: 40, dof: 'medium', move: 'push_in',
    from: V(-0.86, 1.68, 0.62), to: V(-0.78, 1.64, 0.36), look: V(-0.18, 1.40, -2.10),
    e: CinematicCurves.inShot, exposure: 1.00, warm: 0.26, monster: 0, pose: 'idle' },

  { id: 'S02_PROFILE_UNDER_THE_BULB', f0: 120, f1: 204, lens: 85, dof: 'shallow', move: 'static',
    from: V(-1.52, 1.64, -1.28), to: V(-1.52, 1.64, -1.28), look: V(-0.16, 1.62, -1.50),
    e: CinematicCurves.settle, exposure: 1.00, warm: 0.22, monster: 0, pose: 'idle' },

  { id: 'S03_FIRST_BLOW_ABSORBED', f0: 204, f1: 300, lens: 32, dof: 'medium', move: 'push_in',
    from: V(0.92, 1.42, -0.34), to: V(0.66, 1.40, -0.62), look: V(-0.14, 1.36, -2.20),
    e: CinematicCurves.intoCut, exposure: 1.00, warm: 0.20, monster: 0, pose: 'strike', impactFrame: 216 },

  { id: 'S04_KNUCKLES_AND_THE_LIE', f0: 300, f1: 348, lens: 50, dof: 'shallow', move: 'probe_macro_glide',
    from: V(0.92, 1.44, -0.86), to: V(0.84, 1.42, -1.02), look: V(-0.16, 1.42, -2.20),
    e: CinematicCurves.travel, exposure: 1.00, warm: 0.22, monster: 0, pose: 'strike' },

  { id: 'S05_RABBIT_IN_THE_CONE', f0: 348, f1: 462, lens: 85, dof: 'medium', move: 'push_in',
    from: V(5.16, 0.34, 2.62), to: V(5.12, 0.30, 2.36), look: V(5.10, 0.15, 0.70),
    e: CinematicCurves.inShot, exposure: 1.00, warm: 0.08, monster: 0, street: true, pose: 'street_watch' },

  { id: 'S06_SHADOW_IS_A_MONSTER', f0: 462, f1: 552, lens: 28, dof: 'deep', move: 'tilt',
    from: V(4.55, 1.05, 2.90), to: V(4.55, 2.25, 2.90), look: V(4.60, 2.35, -6.2),
    e: CinematicCurves.travel, exposure: 0.98, warm: 0.08, monster: 0, street: true, pose: 'street_watch' },

  { id: 'S07_REFLECTION_STOPS_COPYING', f0: 552, f1: 630, lens: 30, dof: 'medium', move: 'truck_lateral',
    from: V(1.34, 1.52, 0.24), to: V(0.86, 1.48, 0.02), look: V(-0.22, 1.38, -2.30),
    e: CinematicCurves.travel, exposure: 0.96, warm: 0.24, monster: 1, pose: 'idle' },

  { id: 'S08_MONSTER_AT_FULL_SCALE', f0: 630, f1: 708, lens: 24, dof: 'deep', move: 'static',
    from: V(1.52, 1.44, 0.10), to: V(1.52, 1.44, 0.10), look: V(-0.34, 1.30, -2.55),
    e: CinematicCurves.settle, exposure: 0.95, warm: 0.20, monster: 1, pose: 'idle' },

  { id: 'S09_PICK_UP_THE_WEIGHT', f0: 708, f1: 810, lens: 45, dof: 'medium', move: 'pedestal_vertical',
    from: V(0.62, 1.72, -0.30), to: V(0.62, 1.20, -0.30), look: V(-0.10, 1.16, -1.30),
    e: CinematicCurves.intoCut, exposure: 0.98, warm: 0.22, monster: 1, pose: 'lift' },

  { id: 'S10_THE_SWING', f0: 810, f1: 936, lens: 35, dof: 'medium', move: 'push_in',
    from: V(1.02, 1.40, 0.28), to: V(0.72, 1.38, -0.24), look: V(-0.18, 1.42, -2.25),
    e: CinematicCurves.intoCut, exposure: 1.02, warm: 0.18, monster: 1, pose: 'swing', impactFrame: BREAK_FRAME },

  { id: 'S11_THE_BREAK', f0: 936, f1: 996, lens: 40, dof: 'medium', move: 'static',
    from: V(1.28, 1.36, 0.46), to: V(1.28, 1.36, 0.46), look: V(-0.20, 1.40, -2.20),
    e: CinematicCurves.settle, exposure: 1.10, warm: 0.16, monster: 1, pose: 'recoil', impactFrame: BREAK_FRAME },

  { id: 'S12_STREET_VERDICT', f0: 996, f1: 1080, lens: 24, dof: 'medium', move: 'push_in',
    from: V(3.10, 1.34, 4.55), to: V(3.16, 1.30, 3.92), look: V(4.55, 1.30, 0.95),
    e: CinematicCurves.inShot, exposure: 0.98, warm: 0.10, monster: 1, street: true, pose: 'verdict' },
];

// ── Captions: placed on the measured VO energy peaks ──────────────────────
const W = {
  plain: { font: 'sans', weight: 700, size: 33, color: '#E8EEF7' },
  hit: { font: 'display', size: 62, color: '#FFF1E2', glow: '#FF4A1F', hero: true, fx: 'CHROMATIC' },
  cold: { font: 'sans', weight: 800, size: 35, color: '#D9E3EF' },
  ember: { font: 'serifItalic', size: 46, color: '#FFB073', glow: '#FF4A1F', hero: true },
  strike: { font: 'sansItalic', size: 48, color: '#F4F8FD', glow: '#FF4A1F', hero: true, fx: 'STRIKE' },
  crush: { font: 'sansItalic', size: 56, color: '#FF4A1F', glow: '#FF4A1F', hero: true, fx: 'CRUSH' },
};
const t = (text, t0, t1, style = W.plain) => ({ text, t0, t1, style });
const beat = (rows, yNorm = 0.815) => {
  const flat = rows.flat();
  return { t0: flat[0].t0, t1: flat[flat.length - 1].t1, yNorm, lineGap: 60, lines: rows };
};

export const SCRIPT_BEATS = [
  beat([[t("You think you're", 0.60, 2.50), t('GOOD MAN', 2.52, 3.72, W.hit)]]),
  beat([[t("because you're", 3.78, 4.62), t('HARMLESS?', 4.64, 5.40, W.hit)]]),
  beat([[t("Because you're", 5.62, 6.90), t('harmless?', 6.92, 7.10)]]),
  beat([[t('Because you never', 7.16, 8.30), t('FIGHT?', 8.32, 8.62, W.strike)]]),
  beat([[t('Because you never get', 8.70, 9.90), t('ANGRY?', 9.92, 11.30, W.strike)]]),
  beat([[t('NOT ANGER.', 11.62, 12.55, W.ember)]]),
  beat([[t('A RABBIT', 12.58, 13.55, W.hit), t('is harmless.', 13.55, 14.42)]]),
  beat([[t("We don't call it", 14.92, 16.10), t('GOOD.', 16.12, 17.00, W.strike)]]),
  beat([[t('A true', 19.62, 20.28), t('GOOD MAN', 20.30, 20.72, W.hit)]]),
  beat([[t('is a', 21.60, 21.92), t('MONSTER', 21.94, 22.58, W.hit)]]),
  beat([[t('who learned to', 24.30, 25.30), t('CONTROL', 25.32, 26.40, W.ember)]]),
  beat([[t('his POWER.', 26.62, 28.90, W.ember)]]),
  beat([[t('If you cannot be', 29.30, 30.40), t('DANGEROUS...', 30.42, 31.40, W.hit)]]),
  beat([[t('you cannot be', 32.05, 32.90), t('GOOD.', 32.92, 33.50, W.crush)]]),
  beat([[t("YOU'RE JUST", 34.00, 34.62)], [t('USELESS.', 34.64, 35.20, W.crush)]], 0.78),
];

export function createControlledMonsterDirector(renderer, world, composer, camera, WIDTH, HEIGHT) {
  const state = {
    shotIdx: 0, shotId: SHOTS[0].id, frame: 0, tSec: 0,
    monsterGain: 0, ripple: 0, breach: 0, hud: true,
  };
  const ptr = { pos: new THREE.Vector3(), look: new THREE.Vector3() };

  function shotAt(f) {
    for (let i = 0; i < SHOTS.length; i++) if (f < SHOTS[i].f1) return i;
    return SHOTS.length - 1;
  }

  // The lie, made literal: the reflection runs 0.34s behind the man, and after
  // the third blow it stops following him altogether.
  function choreograph(f, shot) {
    const tSec = f / FPS;
    let heroPose = shot.pose || 'idle';
    let refPose = 'idle';
    let lag = 0.34;

    if (shot.id === 'S03_FIRST_BLOW_ABSORBED') {
      heroPose = f >= 212 && f < 250 ? 'strike' : 'idle';
      refPose = f >= 222 ? 'strike' : 'idle';
      lag = 0.34;
    } else if (shot.id === 'S04_KNUCKLES_AND_THE_LIE') {
      heroPose = 'strike';
      refPose = 'idle';             // the reflection has already stopped copying
      const drift = (f - 300) / 48;
      world.mirrorChar.rig.position.x = -0.16 + drift * 0.10;
    } else if (shot.id === 'S07_REFLECTION_STOPS_COPYING') {
      heroPose = 'idle';
      refPose = 'idle';
      lag = 0.34 + (f - 552) / 78 * 1.2;   // it lags further and further behind
    } else if (shot.id === 'S09_PICK_UP_THE_WEIGHT') {
      const u = THREE.MathUtils.clamp((f - 716) / 78, 0, 1);
      heroPose = u < 0.35 ? 'idle' : u < 0.8 ? 'lift' : 'swing';
    } else if (shot.id === 'S10_THE_SWING') {
      heroPose = f < 906 ? 'swing' : (f < BREAK_FRAME ? 'swing' : 'recoil');
    } else if (shot.id === 'S11_THE_BREAK') {
      heroPose = 'recoil';
    }

    if (shot.street) {
      const yaw = shot.id === 'S12_STREET_VERDICT' ? Math.PI * 0.62 : Math.PI * 0.06;
      world.stageHero({
        tSec, poseHero: heroPose, poseReflection: refPose,
        x: HERO_STREET.x, z: HERO_STREET.z, yawHero: yaw, lagSec: lag, street: true,
      });
    } else {
      world.stageHero({
        tSec, poseHero: heroPose, poseReflection: refPose,
        x: HERO_ROOM.x, z: HERO_ROOM.z, yawHero: Math.PI, lagSec: lag,
      });
    }
    world.weight.visible = shot.id === 'S09_PICK_UP_THE_WEIGHT' || shot.id === 'S10_THE_SWING' || shot.id === 'S11_THE_BREAK';
  }

  function updateMonster(f, shot) {
    state.monsterGain += ((shot.monster || 0) - state.monsterGain) * 0.16;
    const g = state.monsterGain;
    const m = world.monster;
    m.group.visible = g > 0.02;
    if (!m.group.visible) return;

    if (shot.id === 'S12_STREET_VERDICT') {
      // behind him on the wet asphalt, a head taller, absolutely still
      m.group.position.set(MONSTER_STREET.x, 0, MONSTER_STREET.z);
      m.group.rotation.y = -Math.PI * 0.10;
      m.group.scale.setScalar(1.16);
    } else {
      // inside the glass, one step behind the mirror plane, facing into the room
      m.group.position.set(-0.34, 0, MIRROR_Z - 0.62);
      m.group.rotation.y = 0;
      m.group.scale.setScalar(1.10);
    }

    const pulse = 0.5 + 0.5 * Math.sin((f / FPS) * 1.7);
    const ember = g * (0.42 + pulse * 0.30) + state.breach * 0.22;
    m.sutures.mat.opacity = Math.min(0.85, ember * 0.75);
    m.chestGlow.material.opacity = Math.min(0.80, ember * 0.55);
    m.eyes.forEach((e) => {
      e.material.opacity = Math.min(0.85, g * (0.5 + pulse * 0.22));
      e.material.color.setRGB(1.0, 0.62 + pulse * 0.10, 0.26 + state.breach * 0.14);
    });
  }

  function updateGlass(f) {
    const b = world.mirror;
    const tSec = f / FPS;
    b.sheen.material.uniforms.uTime.value = tSec;

    // three blows land and die inside the glass; the fourth is not absorbed
    const blow = (fr, span) => {
      const d = f - fr;
      return d >= 0 && d < span ? THREE.MathUtils.clamp(1 - d / span, 0, 1) : 0;
    };
    const tap = Math.max(blow(216, 26), Math.max(blow(266, 26), blow(318, 26)));
    const hits = Math.max(blow(BREAK_FRAME, 34), tap * 0.42);
    state.ripple = hits;
    b.sheen.material.uniforms.uRipple.value = hits;

    state.breach = THREE.MathUtils.clamp((f - BREAK_FRAME) / 26, 0, 1);
    b.sheen.material.uniforms.uBreach.value = state.breach;
    b.glassMat.opacity = 0.10 + state.breach * 0.85;

    // street light pours through the hole behind him
    world.inrush.visible = state.breach > 0.02 && f < 996;
    if (world.inrush.visible) world.inrush.material.uniforms.uIntensity.value = state.breach * 0.30;

    const since = f - BREAK_FRAME;
    if (since >= 0 && since < 52) {
      world.shards.update(V(-0.16, 1.42, MIRROR_Z + 0.02), since / FPS, { intensity: 1.0, speedScale: 0.9, dirSign: 1.0 });
    } else {
      world.shards.mesh.visible = false;
    }
    if (since >= -4 && since <= 30) {
      world.shockwave.trigger({ x: -0.16, y: 1.42, z: MIRROR_Z + 0.04, size: 5.2, progress: (since + 4) / 34, colorHex: '#FFB877' });
    } else {
      world.shockwave.mesh.visible = false;
    }

    world.embers.mesh.visible = state.monsterGain > 0.05;
    if (world.embers.mesh.visible) world.embers.update(tSec);
  }

  function updateLights(shot, f) {
    const r = world.room;
    // one practical, and it dims the moment the room stops belonging to him
    r.practical.intensity = shot.id === 'S12_STREET_VERDICT' ? 1.4
      : shot.id === 'S11_THE_BREAK' ? 3.4 : 2.9;
    r.practical.color.setHex(f > BREAK_FRAME ? 0xFFA46A : 0xFFB877);

    const st = world.street;
    st.sodium.intensity = shot.street ? 11.0 : 4.0;
    st.rabbitLight.intensity = shot.id === 'S05_RABBIT_IN_THE_CONE' ? 4.6 : 2.2;

    const wolfOn = shot.id === 'S06_SHADOW_IS_A_MONSTER';
    world.wolf.mat.uniforms.uOpacity.value = wolfOn
      ? THREE.MathUtils.smoothstep(f, 470, 512) * 0.95
      : 0.0;
    world.wolf.mat.uniforms.uWobble.value = f / FPS;

    world.room.group.visible = !shot.street && shot.id !== 'S06_SHADOW_IS_A_MONSTER';
    world.mirror.group.visible = !shot.street;
    world.street.group.visible = !!shot.street || shot.id === 'S06_SHADOW_IS_A_MONSTER';

    const rainOn = shot.street || shot.id === 'S06_SHADOW_IS_A_MONSTER';
    world.rain.mesh.visible = rainOn;
    if (rainOn) world.rain.update(f / FPS);
  }

  function render3DFrame(frame) {
    const f = THREE.MathUtils.clamp(frame, 0, TOTAL_FRAMES - 1);
    const idx = shotAt(f);
    const shot = SHOTS[idx];
    const tSec = f / FPS;
    state.shotIdx = idx;
    state.shotId = shot.id;
    state.frame = f;
    state.tSec = tSec;

    choreograph(f, shot);
    updateMonster(f, shot);
    updateGlass(f);
    updateLights(shot, f);

    const u = THREE.MathUtils.clamp((f - shot.f0) / Math.max(1, shot.f1 - shot.f0 - 1), 0, 1);
    const e = shot.e(u);
    ptr.pos.copy(shot.from).lerp(shot.to, e);
    ptr.look.copy(shot.look);

    const fovY = THREE.MathUtils.radToDeg(2 * Math.atan(10.125 / shot.lens));
    const impacts = shot.impactFrame != null
      ? [{ frame: shot.impactFrame, amp: 2.2, durationFrames: 28, decay: 0.25 }]
      : [];
    const rig = evaluatePhysicalCameraRig({
      frame: f, totalFrames: TOTAL_FRAMES, fps: FPS,
      pos: ptr.pos, look: ptr.look, fov: fovY, rollDeg: 0,
      breathe: shot.move === 'static' ? 0.0016 : 0.0040,
      impacts, focusTarget: ptr.look,
    });

    camera.fov = rig.fov;
    camera.position.copy(rig.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(rig.look);
    camera.rotateZ(rig.rollRad);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    SHARED_LIGHT_UNIFORMS.uShadowStrength.value = 0.78;

    const O = globalThis.__CM_OPTS || {};
    composer.renderSingle(world.scene, camera, {
      exposure: O.exposure ?? shot.exposure * 0.92,
      focusDist: rig.focusDist,
      aperture: shot.dof === 'shallow' ? 0.0030 : shot.dof === 'deep' ? 0.0008 : 0.0015,
      bloomStrength: O.bloom ?? (shot.id === 'S10_THE_SWING' || shot.id === 'S11_THE_BREAK' ? 0.30 : 0.20),
      gtaoStrength: O.gtao ?? 0.46,
      vignette: O.vignette ?? 0.62,
      grain: 0.028,
      chromatic: 0.0007 + state.breach * 0.0022,
      rainAmount: O.rain ?? (shot.street ? 0.18 : 0.04),
      warmMemoryMix: Math.min(shot.warm, 0.26),
      scopeCrop: 0.0,
      time: tSec,
      audioSub: state.ripple * 0.85,
      audioTrans: 0.0,
    });

    return state;
  }

  // soft lower-third scrim + type; never a UI box, never over a face
  function drawHudOverlays(ctx, hudState, opts = {}) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    if (opts.coverMode) { drawCover(ctx); return; }
    if (!hudState.hud) return;

    const g = ctx.createLinearGradient(0, HEIGHT * 0.62, 0, HEIGHT);
    g.addColorStop(0.0, 'rgba(3,4,7,0.0)');
    g.addColorStop(0.55, 'rgba(3,4,7,0.44)');
    g.addColorStop(1.0, 'rgba(3,4,7,0.74)');
    ctx.fillStyle = g;
    ctx.fillRect(0, HEIGHT * 0.62, WIDTH, HEIGHT * 0.38);

    drawGodV2KineticTypography(ctx, SCRIPT_BEATS, hudState.tSec, 0.0, hudState.ripple * 0.9, WIDTH, HEIGHT);
  }

  function drawCover(ctx) {
    ctx.save();
    const g = ctx.createLinearGradient(0, HEIGHT * 0.40, 0, HEIGHT);
    g.addColorStop(0, 'rgba(3,4,7,0)');
    g.addColorStop(0.55, 'rgba(3,4,7,0.64)');
    g.addColorStop(1, 'rgba(3,4,7,0.95)');
    ctx.fillStyle = g;
    ctx.fillRect(0, HEIGHT * 0.40, WIDTH, HEIGHT * 0.60);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '600 21px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#FF4A1F';
    ctx.fillText('A CONTROLLED MONSTER', 92, HEIGHT - 238);

    ctx.font = '400 112px "Bebas Neue", Impact, sans-serif';
    ctx.fillStyle = '#F3EEE7';
    ctx.fillText('HARMLESS', 88, HEIGHT - 126);
    ctx.fillStyle = '#FF4A1F';
    ctx.fillText('IS NOT GOOD', 88, HEIGHT - 26);

    ctx.font = '400 25px "Montserrat", sans-serif';
    ctx.fillStyle = 'rgba(230,238,247,0.70)';
    ctx.fillText('You think you are good because you never fight.', 92, HEIGHT - 78);
    ctx.restore();
  }

  function runAllShotsBiomechanicsAudit() {
    const out = [];
    for (const s of SHOTS) {
      render3DFrame(Math.floor((s.f0 + s.f1) / 2));
      out.push({ shot: s.id, verdict: world.auditHero() });
    }
    return out;
  }

  return { render3DFrame, drawHudOverlays, runAllShotsBiomechanicsAudit, SHOTS, SCRIPT_BEATS, state };
}
