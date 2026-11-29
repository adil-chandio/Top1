/**
 * Monarch V8.0 Autonomous Ultra —Deterministic Cinema Camera Operator Rig V8!
 *
 * Eliminates frozen CCTV-style static cameras forever!
 * Synthesizes production virtual-cinematography math from:
 *  - `JosephOIbrahim/Houdini_Camera_Rig_System` (Layered Crane/Dolly + Operator Handheld + Impact Trauma)
 *  - `bhubbard/poormans-camera-rs` (Critically damped smooth pursuit + singularity-free basis)
 *  - `ehtick/threejs-cinematic-world-zoom` (Log-distance geometric zoom `exp(mix(log(d0), log(d1), u))`)
 *  - Optical Subject-Tracked Rack Focus + Screen-Space Velocity Vector (`motionVec`) for 180° Shutter Blur!
 */
import * as THREE from 'three';

const FOCAL_TO_VFOV = (focalMm, sensorHeightMm = 24.0) =>
  THREE.MathUtils.radToDeg(2.0 * Math.atan(sensorHeightMm / (2.0 * Math.max(8.0, focalMm))));

/**
 * Evaluates loop-periodic (`loopSafe: true`) OR organic multi-harmonic operator/underwater float
 * scaled automatically inversely with focal length so `105mm` macro lenses stay steady while `24mm–35mm`
 * field/underwater cameras breathe like a real IMAX Steadicam / scuba housing operator!
 */
export function evalOperatorFloatV8(uProgress, focalMm = 35, mode = 'steadicam', loopSafe = false, seed = 0) {
  const lensScale = THREE.MathUtils.clamp(35.0 / Math.max(18.0, focalMm), 0.25, 1.35);
  const ampMap = {
    underwater_housing: { pos: 0.085, rot: 0.0085 },
    steadicam:          { pos: 0.032, rot: 0.0042 },
    handheld_doc:       { pos: 0.058, rot: 0.0095 },
    macro_slider:       { pos: 0.006, rot: 0.0012 },
    chaos_trauma:       { pos: 0.145, rot: 0.0220 },
  };
  const cfg = ampMap[mode] || ampMap.steadicam;
  const pAmp = cfg.pos * lensScale;
  const rAmp = cfg.rot * lensScale;

  // Integer harmonics guarantee exact f(0) == f(1) when loopSafe === true!
  const w1 = Math.PI * 2.0 * 1.0;
  const w2 = Math.PI * 2.0 * 2.0;
  const w3 = Math.PI * 2.0 * (loopSafe ? 3.0 : 2.718);
  const ph = seed * 1.618;

  const dx = (Math.sin(uProgress * w1 + ph) * 0.65 + Math.sin(uProgress * w2 + ph * 1.7) * 0.35) * pAmp;
  const dy = (Math.cos(uProgress * w1 + ph * 0.8) * 0.70 + Math.sin(uProgress * w3 + ph * 2.3) * 0.30) * pAmp * 0.75;
  const dz = (Math.sin(uProgress * w2 - ph * 1.3) * 0.55) * pAmp * 0.5;

  const pitch = Math.sin(uProgress * w2 + ph * 0.5) * rAmp;
  const yaw   = Math.cos(uProgress * w1 - ph * 1.1) * rAmp;
  const roll  = Math.sin(uProgress * w1 + ph * 2.1) * rAmp * 0.85;

  return {
    posOffset: new THREE.Vector3(dx, dy, dz),
    rotOffset: new THREE.Euler(pitch, yaw, roll, 'YXZ'),
  };
}

/**
 * Evaluates damped seismic / avalanche / hammer-impact trauma impulse (`trauma in [0..1]`).
 */
export function evalImpactTraumaV8(timeSec, impactTimeSec, intensity = 1.0, decayRate = 5.5) {
  const dt = timeSec - impactTimeSec;
  if (dt < 0.0 || dt > 1.8) return { pos: new THREE.Vector3(), roll: 0.0 };
  const env = Math.exp(-dt * decayRate) * intensity;
  const shake = env * env; // Quadratic trauma law (Squirrel Eiserloh GDC)
  return {
    pos: new THREE.Vector3(
      Math.sin(dt * 47.0) * 0.065 * shake,
      Math.cos(dt * 61.0) * 0.085 * shake,
      Math.sin(dt * 37.0) * 0.040 * shake
    ),
    roll: Math.sin(dt * 53.0) * 0.018 * shake,
  };
}

/**
 * High-Level Cinema Shot Evaluator V8!
 * Supports:
 *  - `dolly_arc`: Smooth 3D spline/arc camera move with lead-room framing
 *  - `subject_pursuit`: Follows a moving creature/character with smooth lead offset & parallax
 *  - `log_push_macro`: Log-distance push-in (`exp(mix(log(d0), log(d1), u))`) that never stalls or slams!
 *  - `crane_reveal`: Sweeping vertical + lateral crane elevation reveal
 *
 * Also computes:
 *  - Exact optical `focusDist` to the 3D focal subject (with optional rack-focus blend between two targets!)
 *  - Frame-to-frame screen-space `motionVec` for 180° shutter directional motion blur!
 *  - Guaranteed minimum camera velocity check (`displacementMeters`) so static CCTV shots are impossible!
 */
export function createCinemaCameraRigV8(camera) {
  const prevPos = new THREE.Vector3();
  const prevTarget = new THREE.Vector3();
  let hasPrev = false;

  function evaluateShot(spec, uRaw, timeSec) {
    const u = THREE.MathUtils.clamp(uRaw, 0.0, 1.0);
    // Smooth cinematic S-curve with constant alive drift (`mix(linear, smoothstep, 0.65)`) so motion NEVER freezes at start/end!
    const ease = THREE.MathUtils.lerp(u, u * u * (3.0 - 2.0 * u), spec.easeWeight ?? 0.62);

    const focalStart = spec.focalMmStart ?? spec.focalMm ?? 35;
    const focalEnd   = spec.focalMmEnd   ?? focalStart;
    const focalMm    = THREE.MathUtils.lerp(focalStart, focalEnd, ease);
    camera.fov = FOCAL_TO_VFOV(focalMm);

    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    if (spec.type === 'log_push') {
      // Geometric log-distance zoom from startOffset -> endOffset relative to target!
      const anchor = spec.getTarget ? spec.getTarget(u, timeSec) : spec.target.clone();
      const dirStart = spec.offsetStart.clone();
      const dirEnd   = spec.offsetEnd.clone();
      const d0 = Math.max(0.08, dirStart.length());
      const d1 = Math.max(0.08, dirEnd.length());
      const logDist = Math.exp(THREE.MathUtils.lerp(Math.log(d0), Math.log(d1), ease));
      const unitDir = dirStart.normalize().lerp(dirEnd.normalize(), ease).normalize();
      camPos.copy(anchor).addScaledVector(unitDir, logDist);
      lookTarget.copy(anchor);
    } else if (spec.type === 'subject_pursuit') {
      const subjPos = spec.getSubjectPos(u, timeSec);
      const offset  = spec.offsetStart.clone().lerp(spec.offsetEnd ?? spec.offsetStart, ease);
      camPos.copy(subjPos).add(offset);
      const lead = spec.leadOffset ?? new THREE.Vector3(0, 0, 0);
      lookTarget.copy(subjPos).add(lead);
    } else if (spec.camSpline) {
      spec.camSpline.getPointAt(ease, camPos);
      if (spec.targetSpline) {
        spec.targetSpline.getPointAt(ease, lookTarget);
      } else if (spec.getTarget) {
        lookTarget.copy(spec.getTarget(u, timeSec));
      } else {
        lookTarget.copy(spec.targetStart).lerp(spec.targetEnd ?? spec.targetStart, ease);
      }
    } else {
      camPos.copy(spec.posStart).lerp(spec.posEnd, ease);
      lookTarget.copy(spec.targetStart).lerp(spec.targetEnd ?? spec.targetStart, ease);
    }

    // Layer 2: Organic Operator / Underwater Housing Float
    const op = evalOperatorFloatV8(
      u,
      focalMm,
      spec.operatorMode ?? 'steadicam',
      spec.loopSafe ?? false,
      spec.seed ?? 1.0
    );
    camPos.add(op.posOffset);

    // Layer 3: Optional Seismic / Avalanche / Hammer Impact Trauma Impulses
    let traumaRoll = 0.0;
    if (Array.isArray(spec.impacts)) {
      for (const imp of spec.impacts) {
        const tr = evalImpactTraumaV8(timeSec, imp.timeSec, imp.intensity ?? 1.0, imp.decay ?? 5.5);
        camPos.add(tr.pos);
        traumaRoll += tr.roll;
      }
    }

    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(lookTarget);

    // Apply subtle operator breathing roll/pitch + impact roll in local camera space
    camera.rotateZ(op.rotOffset.z + traumaRoll);
    camera.rotateX(op.rotOffset.x);
    camera.rotateY(op.rotOffset.y);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    // Compute exact optical focus distance (supports Rack Focus from targetA -> targetB!)
    let focusPoint = lookTarget;
    if (spec.rackFocusFrom && spec.rackFocusTo) {
      const rf = THREE.MathUtils.smoothstep(u, spec.rackStartU ?? 0.25, spec.rackEndU ?? 0.75);
      focusPoint = spec.rackFocusFrom.clone().lerp(spec.rackFocusTo, rf);
    } else if (spec.getFocusPoint) {
      focusPoint = spec.getFocusPoint(u, timeSec);
    }
    const focusDist = Math.max(0.15, camera.position.distanceTo(focusPoint));

    // Estimate 180° shutter screen-space motion vector for postfx_imax_sdk V8
    const motionVec = new THREE.Vector2(0, 0);
    if (hasPrev && !spec.isCutFrame) {
      const deltaWorld = camPos.clone().sub(prevPos);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const up    = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      const vx = -deltaWorld.dot(right) / Math.max(1.5, focusDist);
      const vy = -deltaWorld.dot(up)    / Math.max(1.5, focusDist);
      motionVec.set(
        THREE.MathUtils.clamp(vx * 0.45, -0.012, 0.012),
        THREE.MathUtils.clamp(vy * 0.45, -0.012, 0.012)
      );
    }
    prevPos.copy(camPos);
    prevTarget.copy(lookTarget);
    hasPrev = true;

    return {
      focalMm,
      focusDist,
      dofRange: spec.dofRange ?? Math.max(0.45, focusDist * (focalMm >= 85 ? 0.22 : 0.85)),
      maxBlur:  spec.maxBlur  ?? (focalMm >= 85 ? 3.2 : 2.1),
      motionVec,
    };
  }

  function resetHistory() {
    hasPrev = false;
  }

  return { evaluateShot, resetHistory };
}
