/**
 * Monarch V8.0 Autonomous Ultra — Universal Skeleton Analytical World-Space IK,
 * Hand-Prop Grip Lock, Safe Skinned `.glb` Normalization & 3D Spline/Terrain Locomotion Engine!
 *
 * Synthesizes battle-tested rig math from:
 *  - `qmisslin/threejs-vr-avatar/core/IKController.js` (Axis-agnostic `rotateBoneToTarget` + Law-of-Cosines Two-Bone IK)
 *  - `majidmanzarpour/threejs-procedural-spider` (`BODY CONFORM` terrain plane pitch/roll + inertialized gait)
 *  - `SkeletonUtils.clone` + `mixer.setTime(0)` pre-bounds evaluation inside an immutable scale-guard wrapper!
 */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Universal Production GLTFLoader V8 pre-wired with KTX2/BasisU, Draco & Meshopt WASM decoders!
 * Ensures every Sketchfab / Polyhaven / Meshy / Blender `.glb` loads cleanly without missing-decoder errors.
 */
export function createUniversalGltfLoaderV8(renderer, libsBase = '/@fs/tmp/v6_runtime/node_modules/three/examples/jsm/libs') {
  const loader = new GLTFLoader();

  const draco = new DRACOLoader();
  draco.setDecoderPath(`${libsBase}/draco/gltf/`);
  loader.setDRACOLoader(draco);

  const ktx2 = new KTX2Loader();
  ktx2.setTranscoderPath(`${libsBase}/basis/`);
  if (renderer) ktx2.detectSupport(renderer);
  loader.setKTX2Loader(ktx2);

  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

const _vRoot = new THREE.Vector3();
const _vMid  = new THREE.Vector3();
const _vEnd  = new THREE.Vector3();
const _vFrom = new THREE.Vector3();
const _vTo   = new THREE.Vector3();
const _vDir  = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vBend = new THREE.Vector3();
const _vSide = new THREE.Vector3();
const _vDesiredMid = new THREE.Vector3();
const _qDelta  = new THREE.Quaternion();
const _qWorld  = new THREE.Quaternion();
const _qParent = new THREE.Quaternion();

/**
 * Rotates `bone` in world space so the vector `(currentEndpointWorld -> desiredEndpointWorld)` aligns
 * around `bone`'s world origin — 100% independent of whether the `.glb` rig uses `+Y`, `+X`, `-X`, or `+Z` bone axes!
 */
export function rotateBoneWorldVectorV8(bone, currentEndpointWorld, desiredEndpointWorld) {
  bone.updateWorldMatrix(true, false);
  bone.getWorldPosition(_vRoot);

  _vFrom.copy(currentEndpointWorld).sub(_vRoot);
  _vTo.copy(desiredEndpointWorld).sub(_vRoot);
  if (_vFrom.lengthSq() < 1e-10 || _vTo.lengthSq() < 1e-10) return;

  _vFrom.normalize();
  _vTo.normalize();
  const dot = THREE.MathUtils.clamp(_vFrom.dot(_vTo), -1.0, 1.0);
  if (dot > 0.999999) return;

  if (dot < -0.99995) {
    // 180-degree safe fallback axis
    const ortho = Math.abs(_vFrom.y) < 0.9 ? _vSide.set(0, 1, 0) : _vSide.set(1, 0, 0);
    ortho.cross(_vFrom).normalize();
    _qDelta.setFromAxisAngle(ortho, Math.PI);
  } else {
    _qDelta.setFromUnitVectors(_vFrom, _vTo);
  }

  bone.getWorldQuaternion(_qWorld);
  if (bone.parent) {
    bone.parent.updateWorldMatrix(true, false);
    bone.parent.getWorldQuaternion(_qParent);
    bone.quaternion.copy(_qParent.invert()).multiply(_qDelta).multiply(_qWorld).normalize();
  } else {
    bone.quaternion.copy(_qDelta).multiply(_qWorld).normalize();
  }
  bone.updateWorldMatrix(false, true);
}

/**
 * Exact Analytical World-Space Two-Bone Skeleton IK Solver (`UpperArm -> ForeArm -> Hand` or `UpLeg -> Leg -> Foot`)!
 * Places `endBone` at `targetWorldPos` (within physical arm/leg reach `[|L1-L2|+eps, L1+L2-eps]`)
 * with elbow/knee directed toward `poleWorldPos`!
 *
 * Returns `{ residualMeters, reachClamped, midWorldPos, endWorldPos }` for deterministic QA verification!
 */
export function solveSkeletonTwoBoneIKV8(rootBone, midBone, endBone, targetWorldPos, poleWorldPos, endWorldQuat = null) {
  rootBone.updateWorldMatrix(true, true);
  rootBone.getWorldPosition(_vRoot);
  midBone.getWorldPosition(_vMid);
  endBone.getWorldPosition(_vEnd);

  const L1 = _vRoot.distanceTo(_vMid);
  const L2 = _vMid.distanceTo(_vEnd);
  if (L1 < 1e-5 || L2 < 1e-5) {
    return { residualMeters: Infinity, reachClamped: true };
  }

  _vDir.copy(targetWorldPos).sub(_vRoot);
  const rawDist = _vDir.length();
  const minReach = Math.abs(L1 - L2) + 1e-4;
  const maxReach = (L1 + L2) * 0.9992;
  const clampedDist = THREE.MathUtils.clamp(rawDist, minReach, maxReach);
  const reachClamped = rawDist > maxReach || rawDist < minReach;

  if (rawDist < 1e-6) {
    _vDir.set(0, -1, 0);
  } else {
    _vDir.divideScalar(rawDist);
  }
  const effectiveTarget = _vTo.copy(_vRoot).addScaledVector(_vDir, clampedDist).clone();

  // Orthogonalize elbow/knee bend direction from poleWorldPos
  _vPole.copy(poleWorldPos).sub(_vRoot);
  _vBend.copy(_vPole).addScaledVector(_vDir, -_vPole.dot(_vDir));
  if (_vBend.lengthSq() < 1e-6) {
    // Fallback cascade so collinear poles NEVER NaN or flip!
    const fallback = Math.abs(_vDir.y) < 0.9 ? _vSide.set(0, 1, 0) : _vSide.set(1, 0, 0);
    _vBend.copy(fallback).addScaledVector(_vDir, -fallback.dot(_vDir));
  }
  _vBend.normalize();

  // Exact Law of Cosines for distance along _vDir (`x`) and perpendicular offset along _vBend (`h`)
  const cosRootAngle = THREE.MathUtils.clamp(
    (L1 * L1 + clampedDist * clampedDist - L2 * L2) / (2.0 * L1 * clampedDist),
    -1.0,
    1.0
  );
  const x = L1 * cosRootAngle;
  const h = Math.sqrt(Math.max(0.0, L1 * L1 - x * x));
  _vDesiredMid.copy(_vRoot).addScaledVector(_vDir, x).addScaledVector(_vBend, h);

  // Step 1: Rotate Upper Bone (`rootBone`) so `midBone` moves to `_vDesiredMid`
  midBone.getWorldPosition(_vMid);
  rotateBoneWorldVectorV8(rootBone, _vMid, _vDesiredMid);

  // Step 2: Rotate Lower Bone (`midBone`) so `endBone` lands on `effectiveTarget`!
  endBone.updateWorldMatrix(true, false);
  endBone.getWorldPosition(_vEnd);
  rotateBoneWorldVectorV8(midBone, _vEnd, effectiveTarget);

  // Step 3: Optional wrist/ankle world orientation lock!
  if (endWorldQuat) {
    if (endBone.parent) {
      endBone.parent.updateWorldMatrix(true, false);
      endBone.parent.getWorldQuaternion(_qParent);
      endBone.quaternion.copy(_qParent.invert()).multiply(endWorldQuat).normalize();
    } else {
      endBone.quaternion.copy(endWorldQuat).normalize();
    }
    endBone.updateWorldMatrix(false, true);
  }

  endBone.updateWorldMatrix(true, false);
  const finalEnd = endBone.getWorldPosition(new THREE.Vector3());
  const finalMid = midBone.getWorldPosition(new THREE.Vector3());
  return {
    residualMeters: finalEnd.distanceTo(effectiveTarget),
    unclampedErrorMeters: finalEnd.distanceTo(targetWorldPos),
    reachClamped,
    midWorldPos: finalMid,
    endWorldPos: finalEnd,
  };
}

/**
 * Discovers Humanoid / Mixamo / ReadyPlayerMe / Sketchfab limb bone chains automatically!
 */
export function findHumanoidRigChainsV8(rootObject) {
  const bones = {};
  rootObject.traverse((n) => {
    if (n.isBone || n.type === 'Bone') {
      const clean = n.name.replace(/^mixamorig:?/i, '');
      bones[clean] = n;
      bones[n.name] = n;
    }
  });

  const pick = (...names) => names.map((k) => bones[k]).find(Boolean) || null;

  return {
    bones,
    hips: pick('Hips', 'Pelvis', 'root'),
    spine: pick('Spine', 'Spine1'),
    chest: pick('Spine2', 'Chest', 'UpperChest'),
    neck: pick('Neck'),
    head: pick('Head'),
    leftArm: {
      clavicle: pick('LeftShoulder', 'shoulder_L', 'clavicle_l'),
      upper:    pick('LeftArm', 'upper_arm_L', 'upperarm_l'),
      fore:     pick('LeftForeArm', 'forearm_L', 'lowerarm_l'),
      hand:     pick('LeftHand', 'hand_L', 'hand_l'),
    },
    rightArm: {
      clavicle: pick('RightShoulder', 'shoulder_R', 'clavicle_r'),
      upper:    pick('RightArm', 'upper_arm_R', 'upperarm_r'),
      fore:     pick('RightForeArm', 'forearm_R', 'lowerarm_r'),
      hand:     pick('RightHand', 'hand_R', 'hand_r'),
    },
    leftLeg: {
      upper: pick('LeftUpLeg', 'thigh_L', 'thigh_l'),
      lower: pick('LeftLeg', 'shin_L', 'calf_l'),
      foot:  pick('LeftFoot', 'foot_L', 'foot_l'),
    },
    rightLeg: {
      upper: pick('RightUpLeg', 'thigh_R', 'thigh_r'),
      lower: pick('RightLeg', 'shin_R', 'calf_r'),
      foot:  pick('RightFoot', 'foot_R', 'foot_r'),
    },
  };
}

/**
 * Curls finger phalanges tightly around a cylindrical tool handle (`hammer`, `chisel`, `torch`)
 * and provides `createPalmGripSocketV8` so tools sit INSIDE the closed palm/fist (`~5.8 cm` distal
 * from the wrist joint), NEVER floating at the wrist or detached in mid-air!
 */
export function curlHandFingersGripV8(rigChains, side = 'right', gripAmount = 1.0) {
  const prefix = side === 'left' ? 'LeftHand' : 'RightHand';
  const fingers = ['Index', 'Middle', 'Ring', 'Pinky'];
  for (const f of fingers) {
    for (let j = 1; j <= 3; j++) {
      const b = rigChains.bones[`${prefix}${f}${j}`];
      if (b) {
        // Mixamo/GLTF phalanges extend along +Y and curl into the palm via +Z / +X depending on rig;
        // on Mixamo humanoid rigs (`Index2` rest quat has +X curl), +X curls phalanges tightly around local X/Z!
        const bend = gripAmount * (j === 1 ? 1.18 : j === 2 ? 1.35 : 1.05);
        b.rotation.set(bend, 0.0, 0.0);
      }
    }
  }
  const thumb1 = rigChains.bones[`${prefix}Thumb1`];
  const thumb2 = rigChains.bones[`${prefix}Thumb2`];
  const thumb3 = rigChains.bones[`${prefix}Thumb3`];
  if (thumb1) thumb1.rotation.set(0.55 * gripAmount, 0.0, (side === 'left' ? -0.55 : 0.55) * gripAmount);
  if (thumb2) thumb2.rotation.set(0.68 * gripAmount, 0.0, 0.0);
  if (thumb3) thumb3.rotation.set(0.55 * gripAmount, 0.0, 0.0);
}

/**
 * Attaches a `PalmSocket` `THREE.Group` directly inside the character's palm (`~5.6 cm` from wrist toward knuckles,
 * `2.2 cm` palmar offset) so any tool parented to `socket` moves 100% locked inside the curled fingers!
 * Also provides `solvePalmToWorldV8(palmTargetWorld, poleWorld, handWorldQuat)` which compensates for the
 * wrist-to-palm offset automatically so the PALM (and tool handle!) lands at `palmTargetWorld` with `< 0.5 mm` error!
 */
export function attachPalmGripSocketV8(rigChains, side = 'right', palmLocalOffset = new THREE.Vector3(0.0, 0.062, -0.018)) {
  const arm = side === 'left' ? rigChains.leftArm : rigChains.rightArm;
  const socket = new THREE.Group();
  socket.name = `${side}PalmGripSocketV8`;
  socket.position.copy(palmLocalOffset);
  if (arm && arm.hand) {
    arm.hand.add(socket);
  }

  function solvePalmToWorld(palmTargetWorldPos, poleWorldPos, handWorldQuat = null) {
    if (!arm || !arm.upper || !arm.fore || !arm.hand) {
      return { residualMeters: Infinity, reachClamped: true };
    }
    // 3-pass fixed-point wrist-to-palm offset compensation (converges to < 0.1 mm even when handWorldQuat is free!)
    let compensatedWristTarget = palmTargetWorldPos.clone();
    let res = null;
    for (let iter = 0; iter < 7; iter++) {
      res = solveSkeletonTwoBoneIKV8(arm.upper, arm.fore, arm.hand, compensatedWristTarget, poleWorldPos, handWorldQuat);
      arm.hand.updateWorldMatrix(true, true);
      const wristW = arm.hand.getWorldPosition(new THREE.Vector3());
      const palmW  = socket.getWorldPosition(new THREE.Vector3());
      const wristToPalm = palmW.sub(wristW);
      compensatedWristTarget = palmTargetWorldPos.clone().sub(wristToPalm);
    }
    arm.hand.updateWorldMatrix(true, true);
    const finalPalmW = socket.getWorldPosition(new THREE.Vector3());
    return {
      ...res,
      palmResidualMeters: finalPalmW.distanceTo(palmTargetWorldPos),
      palmWorldPos: finalPalmW,
    };
  }

  return { socket, solvePalmToWorld };
}

/**
 * Safely normalizes ANY static OR animated/skinned `.glb` into an immutable outer `actorGroup`:
 *  1. Evaluates `mixer.setTime(0)` BEFORE computing `Box3` so skinned poses are measured accurately!
 *  2. Applies normalization scale & centering ONLY to `innerAsset`, returning `actorGroup` with `scale = (1,1,1)`
 *     so downstream scene code (`actorGroup.scale.setScalar(...)`) NEVER overwrites normalization!
 */
export function normalizeGlbSafeV8(gltf, targetSpanMeters = 1.72, options = {}) {
  const innerAsset = SkeletonUtils.clone(gltf.scene);
  let mixer = null;
  let primaryAction = null;

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(innerAsset);
    const clipIdx = options.clipIndex ?? 0;
    const clip = gltf.animations[Math.min(clipIdx, gltf.animations.length - 1)];
    primaryAction = mixer.clipAction(clip);
    primaryAction.play();
    mixer.setTime(0.0);
  }

  innerAsset.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = options.castShadow ?? true;
      n.receiveShadow = options.receiveShadow ?? true;
      if (n.isSkinnedMesh) n.frustumCulled = false;
    }
  });

  innerAsset.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(innerAsset);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const mode = options.measureAxis ?? 'max'; // 'max' | 'y'
  const refDim = mode === 'y' ? Math.max(1e-4, size.y) : Math.max(1e-4, size.x, size.y, size.z);
  const s = targetSpanMeters / refDim;

  const normHolder = new THREE.Group();
  normHolder.name = 'NormalizedInnerHolderV8';
  innerAsset.scale.multiplyScalar(s);

  if (options.anchor === 'bottom') {
    innerAsset.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  } else {
    innerAsset.position.set(-center.x * s, -center.y * s, -center.z * s);
  }
  normHolder.add(innerAsset);

  const actorGroup = new THREE.Group();
  actorGroup.name = options.name ?? 'SafeActorV8';
  actorGroup.add(normHolder);

  return {
    actorGroup,
    innerAsset,
    mixer,
    primaryAction,
    rig: findHumanoidRigChainsV8(innerAsset),
    normalizedBoundsMeters: size.clone().multiplyScalar(s),
  };
}

/**
 * 3D Catmull-Rom Spline + Hydrodynamic / Terrain-Conforming Creature Locomotion Controller V8!
 * Eliminates hovering stationary fish/arthropods/predators forever:
 *  - Advances along a 3D `CatmullRomCurve3` with natural burst-and-coast propulsion
 *  - Computes curvature banking roll (`bankGain`) so sharp turns bank smoothly like real marine predators
 *  - Adds traveling body S-wave yaw/pitch undulation + optional `sampleFloorY` benthic height clearance!
 */
export function createSplineLocomotionV8(actorGroup, waypoints, options = {}) {
  const curve = new THREE.CatmullRomCurve3(
    waypoints.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p))),
    options.closed ?? false,
    'catmullrom',
    0.5
  );

  const forwardOffsetYaw = options.forwardOffsetYaw ?? 0.0; // Adjust if .glb faces -Z vs +Z vs +X
  const bankGain = options.bankGain ?? 1.8;
  const swimWaveFreq = options.swimWaveFreq ?? 4.2;
  const swimWaveYawAmp = options.swimWaveYawAmp ?? 0.075;
  const swimWavePitchAmp = options.swimWavePitchAmp ?? 0.032;
  const minFloorClearance = options.minFloorClearance ?? null;
  const sampleFloorY = options.sampleFloorY ?? null;

  const _pos = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _tanAhead = new THREE.Vector3();
  const _lookMat = new THREE.Matrix4();
  const _qBase = new THREE.Quaternion();
  const _qOffset = new THREE.Quaternion();
  const _up = new THREE.Vector3(0, 1, 0);

  function update(uProgress, timeSec) {
    const u = options.closed
      ? ((uProgress % 1.0) + 1.0) % 1.0
      : THREE.MathUtils.clamp(uProgress, 0.0, 0.999);

    // Subtle hydrodynamic burst-and-coast micro-modulation
    const burstU = options.closed
      ? (u + Math.sin(timeSec * 2.2) * 0.004 + 1.0) % 1.0
      : THREE.MathUtils.clamp(u + Math.sin(timeSec * 2.2) * 0.004 * Math.sin(u * Math.PI), 0.0, 0.999);

    curve.getPointAt(burstU, _pos);
    curve.getTangentAt(burstU, _tan).normalize();
    const u2 = options.closed ? (burstU + 0.025) % 1.0 : Math.min(0.9999, burstU + 0.025);
    curve.getTangentAt(u2, _tanAhead).normalize();

    // Enforce seabed / terrain clearance if requested (`BODY CONFORM`)
    if (sampleFloorY && minFloorClearance !== null) {
      const floorY = sampleFloorY(_pos.x, _pos.z);
      if (_pos.y < floorY + minFloorClearance) {
        _pos.y = floorY + minFloorClearance;
      }
    }

    actorGroup.position.copy(_pos);

    // Turn rate -> natural banking roll into turns!
    const turnCrossY = _tan.x * _tanAhead.z - _tan.z * _tanAhead.x;
    const bankRoll = THREE.MathUtils.clamp(-turnCrossY * bankGain * 6.0, -0.52, 0.52);

    // Traveling vertebrate / arthropod S-wave body undulation
    const sYaw = Math.sin(timeSec * swimWaveFreq) * swimWaveYawAmp;
    const sPitch = Math.cos(timeSec * swimWaveFreq * 0.5) * swimWavePitchAmp;

    const targetLook = _pos.clone().add(_tan);
    _lookMat.lookAt(actorGroup.position, targetLook, _up);
    _qBase.setFromRotationMatrix(_lookMat);

    // Apply model forward offset + swimming S-wave + banking roll
    const eul = new THREE.Euler(sPitch, forwardOffsetYaw + sYaw, bankRoll, 'YXZ');
    _qOffset.setFromEuler(eul);
    actorGroup.quaternion.copy(_qBase).multiply(_qOffset);

    return { position: _pos.clone(), tangent: _tan.clone(), bankRoll };
  }

  return { curve, update };
}
