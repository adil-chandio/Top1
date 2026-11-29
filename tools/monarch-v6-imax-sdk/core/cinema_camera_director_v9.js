/**
 * Monarch V9 Autonomous Ultra — Active Narrator Camera Director (`cinema_camera_director_v9.js`).
 *
 * Synthesizes the two highest-retention 3D cinematography systems on YouTube:
 *   1. Zack D. Films Active Mechanism Camera:
 *      - `infinite_medical_zoom`: Macro log-push from outer silhouette -> skin/housing surface ->
 *        internal anatomical/mechanical cross-section (`cutawayMorph` ramps `0 -> 1` mid-flight!).
 *      - `whip_pan_match`: `0.22s` speed-ramped in-world whip move between linked cause-and-effect parts!
 *   2. Fern / LEMMiNO / BBC Earth Atmospheric Documentary Camera:
 *      - `isometric_diorama_glide`: Telephoto `85-135mm` elevated parallax glide across a grounded set.
 *      - `low_angle_scale_monument`: Wide `24mm` ankle-height perspective dramatizing predator/prey scale.
 *   3. Mandatory Sub-Beat Visual State Scheduler (`2.5 - 3.8s` max without a visual state change!).
 */
import * as THREE from 'three';
import { evalOperatorFloatV8, evalImpactTraumaV8 } from './cinema_camera_rig_v8.js';

const FOCAL_TO_VFOV = (focalMm, sensorHeightMm = 24.0) =>
  THREE.MathUtils.radToDeg(2.0 * Math.atan(sensorHeightMm / (2.0 * Math.max(8.0, focalMm))));

/**
 * Speed-ramp S-curve: slow readable hold -> rapid kinetic move -> smooth damped settle!
 */
export function evalSpeedRampCurveV9(u, rampStart = 0.32, rampEnd = 0.68) {
  const x = THREE.MathUtils.clamp(u, 0.0, 1.0);
  if (x <= rampStart) {
    return (x / Math.max(1e-4, rampStart)) * 0.15;
  }
  if (x >= rampEnd) {
    const t = (x - rampEnd) / Math.max(1e-4, 1.0 - rampEnd);
    return 0.85 + t * 0.15;
  }
  const mid = (x - rampStart) / Math.max(1e-4, rampEnd - rampStart);
  const s = mid * mid * (3.0 - 2.0 * mid);
  return 0.15 + s * 0.70;
}

export function createActiveCameraDirectorV9(camera) {
  const prevPos = new THREE.Vector3();
  let hasPrev = false;

  function evaluateShotV9(spec, uRaw, timeSec) {
    const u = THREE.MathUtils.clamp(uRaw, 0.0, 1.0);
    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let cutawayAlpha = spec.cutawayAlpha ?? 0.0;
    let focalMm = THREE.MathUtils.lerp(spec.focalStart ?? 35, spec.focalEnd ?? spec.focalStart ?? 35, u);

    if (spec.mode === 'infinite_medical_zoom') {
      // Exponential macro dive from outer whole-subject view straight into internal cross-section!
      const ease = evalSpeedRampCurveV9(u, spec.rampStart ?? 0.25, spec.rampEnd ?? 0.72);
      const anchor = spec.getTarget ? spec.getTarget(u, timeSec) : spec.target.clone();
      const d0 = Math.max(0.04, spec.offsetStart.length());
      const d1 = Math.max(0.04, spec.offsetEnd.length());
      const dist = Math.exp(THREE.MathUtils.lerp(Math.log(d0), Math.log(d1), ease));
      const dir = spec.offsetStart.clone().normalize().lerp(spec.offsetEnd.clone().normalize(), ease).normalize();
      camPos.copy(anchor).addScaledVector(dir, dist);
      lookTarget.copy(anchor);
      // Automatically morph outer skin into anatomical cutaway as lens crosses threshold!
      const morphWindow = spec.cutawayThreshold ?? [0.38, 0.62];
      cutawayAlpha = THREE.MathUtils.smoothstep(ease, morphWindow[0], morphWindow[1]);
    } else if (spec.mode === 'whip_pan_match') {
      // Fast 0.22-0.35s whip between two subjects in one continuous room/stage!
      const whip = evalSpeedRampCurveV9(u, spec.whipWindow?.[0] ?? 0.40, spec.whipWindow?.[1] ?? 0.58);
      camPos.copy(spec.posA).lerp(spec.posB, whip);
      lookTarget.copy(spec.targetA).lerp(spec.targetB, whip);
    } else if (spec.mode === 'isometric_diorama_glide') {
      focalMm = spec.focalStart ?? 95;
      const drift = THREE.MathUtils.lerp(u, u * u * (3.0 - 2.0 * u), 0.45);
      camPos.copy(spec.posStart).lerp(spec.posEnd, drift);
      lookTarget.copy(spec.targetStart).lerp(spec.targetEnd ?? spec.targetStart, drift);
    } else if (spec.mode === 'low_angle_scale_monument') {
      focalMm = spec.focalStart ?? 24;
      const push = THREE.MathUtils.lerp(u, u * u * (3.0 - 2.0 * u), 0.55);
      camPos.copy(spec.posStart).lerp(spec.posEnd, push);
      camPos.y = Math.max(spec.minGroundClearance ?? 0.09, camPos.y);
      lookTarget.copy(spec.targetStart).lerp(spec.targetEnd ?? spec.targetStart, push);
    } else {
      const ease = THREE.MathUtils.lerp(u, u * u * (3.0 - 2.0 * u), 0.58);
      camPos.copy(spec.posStart).lerp(spec.posEnd, ease);
      lookTarget.copy(spec.targetStart).lerp(spec.targetEnd ?? spec.targetStart, ease);
    }

    camera.fov = FOCAL_TO_VFOV(focalMm);

    // Subtle handheld/slider life scaled inversely by lens focal length
    const op = evalOperatorFloatV8(u, focalMm, spec.operatorMode ?? 'steadicam', Boolean(spec.loopSafe), spec.seed ?? 1);
    camPos.add(op.posOffset);

    let roll = op.rotOffset.z;
    if (Array.isArray(spec.impacts)) {
      for (const imp of spec.impacts) {
        const tr = evalImpactTraumaV8(timeSec, imp.timeSec, imp.intensity ?? 1.0, imp.decay ?? 6.0);
        camPos.add(tr.pos);
        roll += tr.roll;
      }
    }

    camera.position.copy(camPos);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0).normalize();
    camera.lookAt(lookTarget);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const speedMetersPerFrame = hasPrev ? camPos.distanceTo(prevPos) : 0.0;
    prevPos.copy(camPos);
    hasPrev = true;

    return {
      camPos,
      lookTarget,
      focalMm,
      cutawayAlpha,
      focusDistMeters: camPos.distanceTo(lookTarget),
      speedMetersPerFrame,
    };
  }

  return { evaluateShotV9 };
}
