import * as THREE from 'three';
import { makeGodV2Material } from './god_v2_postfx_sdk.js';
import { buildNormalFromCanvas, mulberry32 } from './pbr_shadow_sdk.js';

/**
 * Monarch V13.0 Invincible God-Mode — World-Space Biomechanics, Analytical Two-Bone IK,
 * Exact Body-Shell Skinned Cultural Garments & 12-Principles Human Micro-Life Engine
 * (`tools/monarch-v6-imax-sdk/core/biomechanics_ik_garment_sdk.js`).
 */

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();

const LIMB_CHAINS = {
  leftLeg: { upper: 'LeftUpLeg', mid: 'LeftLeg', end: 'LeftFoot', tip: 'LeftToeBase', isLeg: true },
  rightLeg: { upper: 'RightUpLeg', mid: 'RightLeg', end: 'RightFoot', tip: 'RightToeBase', isLeg: true },
  leftArm: { upper: 'LeftArm', mid: 'LeftForeArm', end: 'LeftHand', tip: 'LeftHandMiddle1', isLeg: false },
  rightArm: { upper: 'RightArm', mid: 'RightForeArm', end: 'RightHand', tip: 'RightHandMiddle1', isLeg: false },
};

/**
 * Pure closed-form Law-of-Cosines Two-Bone IK solver in 3D World Space.
 */
export function solveTwoBoneIKPositions(rootPos, targetPos, upperLen, lowerLen, polePos) {
  const axis = new THREE.Vector3().subVectors(targetPos, rootPos);
  const rawDist = axis.length();
  if (rawDist < 1e-6) axis.set(0, -1, 0);
  else axis.divideScalar(rawDist);

  const minReach = Math.abs(upperLen - lowerLen) + 1e-3;
  const maxReach = (upperLen + lowerLen) * 0.9975;
  const dist = THREE.MathUtils.clamp(rawDist, minReach, maxReach);

  const along = (upperLen * upperLen - lowerLen * lowerLen + dist * dist) / (2.0 * dist);
  const height = Math.sqrt(Math.max(0.0, upperLen * upperLen - along * along));

  const bend = new THREE.Vector3().subVectors(polePos, rootPos);
  bend.addScaledVector(axis, -bend.dot(axis));
  if (bend.lengthSq() < 1e-8) {
    bend.set(0, 0, 1).addScaledVector(axis, -axis.z);
    if (bend.lengthSq() < 1e-8) bend.set(1, 0, 0).addScaledVector(axis, -axis.x);
  }
  bend.normalize();

  const midPos = rootPos.clone().addScaledVector(axis, along).addScaledVector(bend, height);
  const endPos = rootPos.clone().addScaledVector(axis, dist);
  const upperDir = new THREE.Vector3().subVectors(midPos, rootPos).normalize();
  const lowerDir = new THREE.Vector3().subVectors(endPos, midPos).normalize();

  return {
    rootPos: rootPos.clone(),
    midPos,
    endPos,
    upperDir,
    lowerDir,
    bendDir: bend,
    clampedDist: dist,
    rawDist,
  };
}

function swingBoneToWorldDirection(bone, childBone, desiredWorldDir) {
  if (!bone || !childBone || !bone.parent) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.updateWorldMatrix(false, true);

  const pBone = bone.getWorldPosition(_v1);
  const pChild = childBone.getWorldPosition(_v2);
  const curDir = _v3.subVectors(pChild, pBone);
  if (curDir.lengthSq() < 1e-10) return;
  curDir.normalize();

  const desDir = desiredWorldDir.clone().normalize();
  const deltaWorldQ = _q1.setFromUnitVectors(curDir, desDir);
  const curBoneWorldQ = bone.getWorldQuaternion(_q2);
  const invParentWorldQ = bone.parent.getWorldQuaternion(_q3).invert();

  const newBoneWorldQ = deltaWorldQ.multiply(curBoneWorldQ);
  bone.quaternion.copy(invParentWorldQ.multiply(newBoneWorldQ)).normalize();
  bone.updateMatrixWorld(true);
}

export function solveActorLimbIKWorld(
  charObj,
  limbName,
  targetWorld,
  poleWorld,
  {
    alignFootFlat = true,
    footForwardWorld = null,
    footPitchDeg = 0.0,
  } = {}
) {
  const actor = charObj.actor || charObj;
  const rigGroup = charObj.rig || actor.root;
  const spec = LIMB_CHAINS[limbName];
  if (!spec) throw new Error(`Unknown limbName: ${limbName}`);

  const bUpper = actor.bones[spec.upper];
  const bMid = actor.bones[spec.mid];
  const bEnd = actor.bones[spec.end];
  const bTip = spec.tip ? actor.bones[spec.tip] : null;
  if (!bUpper || !bMid || !bEnd) return null;

  bUpper.quaternion.copy(actor.restQuats[spec.upper]);
  bMid.quaternion.copy(actor.restQuats[spec.mid]);
  bEnd.quaternion.copy(actor.restQuats[spec.end]);
  rigGroup.updateMatrixWorld(true);

  const pUpper = bUpper.getWorldPosition(new THREE.Vector3());
  const pMidRest = bMid.getWorldPosition(new THREE.Vector3());
  const pEndRest = bEnd.getWorldPosition(new THREE.Vector3());

  const upperLen = pUpper.distanceTo(pMidRest);
  const lowerLen = pMidRest.distanceTo(pEndRest);

  const solved = solveTwoBoneIKPositions(pUpper, targetWorld, upperLen, lowerLen, poleWorld);

  swingBoneToWorldDirection(bUpper, bMid, solved.upperDir);
  swingBoneToWorldDirection(bMid, bEnd, solved.lowerDir);

  if (spec.isLeg && alignFootFlat && bTip) {
    let fwd = footForwardWorld ? footForwardWorld.clone() : null;
    if (!fwd) {
      const wq = rigGroup.getWorldQuaternion(new THREE.Quaternion());
      fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(wq);
    }
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1);
    fwd.normalize();

    const baseSlopeRad = -0.60 + THREE.MathUtils.degToRad(footPitchDeg);
    const desFootDir = fwd.clone().multiplyScalar(Math.cos(baseSlopeRad));
    desFootDir.y = Math.sin(baseSlopeRad);
    desFootDir.normalize();
    swingBoneToWorldDirection(bEnd, bTip, desFootDir);
  }

  return solved;
}

/**
 * Cervical-Cranial World Gaze Solver (`36%` Neck + `64%` Head).
 */
export function solveHeadGazeWorld(charObj, lookTargetWorld, { weight = 1.0, maxYaw = 0.85, maxPitch = 0.55 } = {}) {
  const actor = charObj.actor || charObj;
  const rigGroup = charObj.rig || actor.root;
  const bNeck = actor.bones.Neck;
  const bHead = actor.bones.Head;
  if (!bNeck || !bHead) return;

  rigGroup.updateMatrixWorld(true);
  const headPos = bHead.getWorldPosition(new THREE.Vector3());
  const rigWorldQ = rigGroup.getWorldQuaternion(new THREE.Quaternion());
  const invRigQ = rigWorldQ.clone().invert();

  const localDir = lookTargetWorld.clone().sub(headPos).applyQuaternion(invRigQ).normalize();
  const yaw = THREE.MathUtils.clamp(Math.atan2(localDir.x, Math.max(0.05, localDir.z)), -maxYaw, maxYaw) * weight;
  // Note: when localDir.y < 0 (looking down), pitch > 0 (+rx pitches Mixamo head down)
  const pitch = THREE.MathUtils.clamp(-Math.asin(THREE.MathUtils.clamp(localDir.y, -0.95, 0.95)), -maxPitch, maxPitch) * weight;

  actor.setBoneDelta('Neck', pitch * 0.36, yaw * 0.36, 0.0);
  actor.setBoneDelta('Head', pitch * 0.64, yaw * 0.64, 0.0);
  rigGroup.updateMatrixWorld(true);
}

/**
 * 12-Principles Procedural Human Micro-Life Engine.
 */
export function applyProceduralHumanLife(
  charObj,
  timeSec,
  {
    breathRateHz = 0.24,
    breathAmp = 0.024,
    spineForwardLean = 0.08,
    spineSideSway = 0.012,
    fingerCurl = 0.38,
    phaseOffset = 0.0,
  } = {}
) {
  const actor = charObj.actor || charObj;
  // Normalize breathAmp if caller passes unitless scale (e.g. 1.0 -> 0.024 rad) so shoulders never over-shrug!
  const safeBreathRad = breathAmp > 0.08 ? Math.min(0.036, breathAmp * 0.022) : breathAmp;
  const omega = 2.0 * Math.PI * breathRateHz;
  const ph = timeSec * omega + phaseOffset;

  const rawSin = Math.sin(ph);
  const breath = (rawSin + 0.22 * Math.sin(2.0 * ph - 0.6)) * safeBreathRad;
  const sway0 = Math.sin(ph * 0.5 + 0.4) * spineSideSway;
  const sway1 = Math.sin(ph * 0.5 + 0.05) * spineSideSway;
  const sway2 = Math.sin(ph * 0.5 - 0.30) * spineSideSway;

  actor.setBoneDelta('Spine', spineForwardLean * 0.42 + breath * 0.35, sway0 * 0.4, sway0);
  actor.setBoneDelta('Spine1', spineForwardLean * 0.34 + breath * 0.45, sway1 * 0.5, sway1 * 0.8);
  actor.setBoneDelta('Spine2', spineForwardLean * 0.24 - breath * 0.20, sway2 * 0.6, sway2 * 0.6);

  actor.setBoneDelta('LeftShoulder', 0.0, 0.0, -breath * 0.32);
  actor.setBoneDelta('RightShoulder', 0.0, 0.0, breath * 0.32);

  const fingers = [
    ['Index', 0.72],
    ['Middle', 0.88],
    ['Ring', 1.02],
    ['Pinky', 1.14],
  ];
  for (const side of ['Left', 'Right']) {
    const sgn = side === 'Left' ? 1.0 : -1.0;
    for (const [fname, mult] of fingers) {
      const c = fingerCurl * mult;
      actor.setBoneDelta(`${side}Hand${fname}1`, 0.0, 0.0, sgn * c * 0.55);
      actor.setBoneDelta(`${side}Hand${fname}2`, 0.0, 0.0, sgn * c * 0.65);
      actor.setBoneDelta(`${side}Hand${fname}3`, 0.0, 0.0, sgn * c * 0.45);
    }
    actor.setBoneDelta(`${side}HandThumb1`, 0.18 * fingerCurl, 0.0, sgn * 0.22 * fingerCurl);
    actor.setBoneDelta(`${side}HandThumb2`, 0.15 * fingerCurl, 0.0, sgn * 0.20 * fingerCurl);
  }
}

/**
 * Ensures explicit hand targets match anatomical near-side shoulders (`Left` vs `Right`)
 * WITHOUT ever swapping a side's default rest target onto the opposite arm across the ribcage!
 */
function resolveAnatomicalHandTargets(shL, shR, explicitL, explicitR, defL, defR, allowCrossedArms = false) {
  if (allowCrossedArms) {
    return [explicitL || defL, explicitR || defR];
  }
  // Single explicit hand target: route to whichever shoulder is anatomically closer, keep the other arm at its OWN default!
  if (explicitL && !explicitR) {
    return shR.distanceToSquared(explicitL) + 0.008 < shL.distanceToSquared(explicitL)
      ? [defL, explicitL]
      : [explicitL, defR];
  }
  if (!explicitL && explicitR) {
    return shL.distanceToSquared(explicitR) + 0.008 < shR.distanceToSquared(explicitR)
      ? [explicitR, defR]
      : [defL, explicitR];
  }
  if (!explicitL && !explicitR) {
    return [defL, defR];
  }
  const dDirect = shL.distanceToSquared(explicitL) + shR.distanceToSquared(explicitR);
  const dSwapped = shL.distanceToSquared(explicitR) + shR.distanceToSquared(explicitL);
  return dSwapped + 0.002 < dDirect ? [explicitR, explicitL] : [explicitL, explicitR];
}

function measureBindHipsLocalY(charObj) {
  if (charObj._bindHipsLocalY !== undefined) return charObj._bindHipsLocalY;
  const actor = charObj.actor;
  const rig = charObj.rig;
  actor.resetAll();
  actor.root.position.set(0, 0, 0);
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  rig.updateMatrixWorld(true);
  charObj._bindHipsLocalY = actor.bones.Hips
    ? actor.bones.Hips.getWorldPosition(new THREE.Vector3()).y
    : 0.56 * (charObj.heightM || 1.72);
  return charObj._bindHipsLocalY;
}

/**
 * High-Level Anatomical Seated Pose Solver (`poseCharacterSeatedIK`).
 */
export function poseCharacterSeatedIK(
  charObj,
  {
    seatPosWorld,
    facingYaw = undefined,
    facingYawRad = 0.0,
    seatHeightY = 0.45,
    floorY = 0.0,
    seatFrontOffset = 0.40,
    stanceHalfWidth = 0.165,
    spineLean = 0.10,
    timeSec = 0.0,
    breathAmp = 0.024,
    fingerCurl = 0.45,
    leftHandWorld = null,
    rightHandWorld = null,
    allowCrossedArms = false,
    gazeTargetWorld = null,
    lookTargetWorld = null,
    phaseOffset = 0.0,
  }
) {
  const yaw = facingYaw !== undefined ? facingYaw : facingYawRad;
  const gaze = gazeTargetWorld || lookTargetWorld;
  const actor = charObj.actor;
  const rig = charObj.rig;
  const hScale = charObj.heightM || 1.72;
  const bindHipsWorldY = measureBindHipsLocalY(charObj);

  actor.resetAll();
  rig.position.set(seatPosWorld.x, floorY, seatPosWorld.z);
  rig.rotation.set(0, yaw, 0);

  const desiredHipsLocalY = (seatHeightY - floorY) + 0.068 * hScale;
  actor.root.position.set(0, desiredHipsLocalY - bindHipsWorldY, 0);

  applyProceduralHumanLife(charObj, timeSec, {
    breathAmp,
    spineForwardLean: spineLean,
    fingerCurl,
    phaseOffset,
  });

  if (gaze) {
    solveHeadGazeWorld(charObj, gaze, { weight: 1.0 });
  }
  rig.updateMatrixWorld(true);

  const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

  const ankleY = floorY + 0.056 * hScale;
  const footFwdDist = seatFrontOffset * (hScale / 1.72);
  const halfW = stanceHalfWidth * (hScale / 1.72);

  const hipL = actor.bones.LeftUpLeg.getWorldPosition(new THREE.Vector3());
  const hipR = actor.bones.RightUpLeg.getWorldPosition(new THREE.Vector3());
  const sideVecL = hipL.clone().sub(rig.position);
  sideVecL.y = 0;
  const latDirL = right.clone().multiplyScalar(Math.sign(sideVecL.dot(right) || 1));
  const latL = latDirL.clone().multiplyScalar(halfW);
  const latR = latL.clone().negate();

  const ankleTargetL = new THREE.Vector3(seatPosWorld.x, ankleY, seatPosWorld.z)
    .addScaledVector(fwd, footFwdDist)
    .add(latL);
  const ankleTargetR = new THREE.Vector3(seatPosWorld.x, ankleY, seatPosWorld.z)
    .addScaledVector(fwd, footFwdDist)
    .add(latR);

  const kneePoleL = hipL.clone().addScaledVector(fwd, 0.78 * (hScale / 1.72)).add(new THREE.Vector3(0, 0.14, 0));
  const kneePoleR = hipR.clone().addScaledVector(fwd, 0.78 * (hScale / 1.72)).add(new THREE.Vector3(0, 0.14, 0));

  const solvedLegL = solveActorLimbIKWorld(charObj, 'leftLeg', ankleTargetL, kneePoleL, {
    alignFootFlat: true,
    footForwardWorld: fwd,
  });
  const solvedLegR = solveActorLimbIKWorld(charObj, 'rightLeg', ankleTargetR, kneePoleR, {
    alignFootFlat: true,
    footForwardWorld: fwd,
  });

  // Default seated hand placement: resting naturally on each respective mid-thigh/knee!
  const defaultHandL = solvedLegL.midPos.clone()
    .addScaledVector(fwd, -0.06)
    .addScaledVector(latDirL, 0.015)
    .add(new THREE.Vector3(0, 0.068 * (hScale / 1.72), 0));
  const defaultHandR = solvedLegR.midPos.clone()
    .addScaledVector(fwd, -0.06)
    .addScaledVector(latDirL, -0.015)
    .add(new THREE.Vector3(0, 0.068 * (hScale / 1.72), 0));

  const shL = actor.bones.LeftArm.getWorldPosition(new THREE.Vector3());
  const shR = actor.bones.RightArm.getWorldPosition(new THREE.Vector3());

  let [targetHandL, targetHandR] = resolveAnatomicalHandTargets(
    shL,
    shR,
    leftHandWorld,
    rightHandWorld,
    defaultHandL,
    defaultHandR,
    allowCrossedArms
  );

  // If hands are raised toward face/desk (e.g. S11 3AM head-in-hands or S03 puppet cuffs), keep elbow poles forward & outward!
  const highL = targetHandL.y > shL.y - 0.22;
  const highR = targetHandR.y > shR.y - 0.22;
  const elbowPoleL = highL
    ? shL.clone().addScaledVector(fwd, 0.30).addScaledVector(latDirL, 0.16).add(new THREE.Vector3(0, -0.30, 0))
    : shL.clone().addScaledVector(fwd, -0.06).addScaledVector(latDirL, 0.26).add(new THREE.Vector3(0, -0.32, 0));
  const elbowPoleR = highR
    ? shR.clone().addScaledVector(fwd, 0.30).addScaledVector(latDirL, -0.16).add(new THREE.Vector3(0, -0.30, 0))
    : shR.clone().addScaledVector(fwd, -0.06).addScaledVector(latDirL, -0.26).add(new THREE.Vector3(0, -0.32, 0));

  solveActorLimbIKWorld(charObj, 'leftArm', targetHandL, elbowPoleL, { alignFootFlat: false });
  solveActorLimbIKWorld(charObj, 'rightArm', targetHandR, elbowPoleR, { alignFootFlat: false });

  rig.updateMatrixWorld(true);
  return { solvedLegL, solvedLegR };
}

/**
 * High-Level Anatomical Standing / Walking Pose Solver (`poseCharacterStandingIK`).
 */
export function poseCharacterStandingIK(
  charObj,
  {
    standPosWorld,
    facingYaw = undefined,
    facingYawRad = 0.0,
    floorY = 0.0,
    walkPhase = null,
    strideLength = 0.24,
    spineLean = 0.06,
    timeSec = 0.0,
    breathAmp = 0.024,
    fingerCurl = 0.42,
    leftHandWorld = null,
    rightHandWorld = null,
    allowCrossedArms = false,
    claspedHands = false,
    gazeTargetWorld = null,
    lookTargetWorld = null,
    phaseOffset = 0.0,
  }
) {
  const yaw = facingYaw !== undefined ? facingYaw : facingYawRad;
  const gaze = gazeTargetWorld || lookTargetWorld;
  const actor = charObj.actor;
  const rig = charObj.rig;
  const hScale = charObj.heightM || 1.72;

  actor.resetAll();
  rig.position.set(standPosWorld.x, floorY, standPosWorld.z);
  rig.rotation.set(0, yaw, 0);

  const bobY = walkPhase !== null
    ? (-0.036 - Math.abs(Math.sin(walkPhase)) * 0.042) * hScale
    : -0.014 * hScale;
  actor.root.position.set(0, bobY, 0);

  applyProceduralHumanLife(charObj, timeSec, {
    breathAmp,
    spineForwardLean: spineLean,
    fingerCurl,
    phaseOffset,
  });

  if (gaze) {
    solveHeadGazeWorld(charObj, gaze, { weight: 1.0 });
  }
  rig.updateMatrixWorld(true);

  const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

  const hipL = actor.bones.LeftUpLeg.getWorldPosition(new THREE.Vector3());
  const sideSignL = Math.sign(hipL.clone().sub(rig.position).dot(right) || 1);
  const latDirL = right.clone().multiplyScalar(sideSignL);
  const latL = latDirL.clone().multiplyScalar(0.115 * (hScale / 1.72));
  const latR = latL.clone().negate();

  const ankleBaseY = floorY + 0.056 * hScale;
  const sL = walkPhase !== null ? Math.sin(walkPhase) * strideLength : 0.0;
  const sR = walkPhase !== null ? -Math.sin(walkPhase) * strideLength : 0.0;
  const liftL = walkPhase !== null ? Math.max(0, Math.cos(walkPhase)) * 0.055 : 0.0;
  const liftR = walkPhase !== null ? Math.max(0, -Math.cos(walkPhase)) * 0.055 : 0.0;

  const ankleL = new THREE.Vector3(standPosWorld.x, ankleBaseY + liftL, standPosWorld.z)
    .addScaledVector(fwd, sL)
    .add(latL);
  const ankleR = new THREE.Vector3(standPosWorld.x, ankleBaseY + liftR, standPosWorld.z)
    .addScaledVector(fwd, sR)
    .add(latR);

  const hipR = actor.bones.RightUpLeg.getWorldPosition(new THREE.Vector3());
  const kneePoleL = hipL.clone().addScaledVector(fwd, 0.55).add(new THREE.Vector3(0, -0.22, 0));
  const kneePoleR = hipR.clone().addScaledVector(fwd, 0.55).add(new THREE.Vector3(0, -0.22, 0));

  solveActorLimbIKWorld(charObj, 'leftLeg', ankleL, kneePoleL, { alignFootFlat: true, footForwardWorld: fwd });
  solveActorLimbIKWorld(charObj, 'rightLeg', ankleR, kneePoleR, { alignFootFlat: true, footForwardWorld: fwd });

  const shL = actor.bones.LeftArm.getWorldPosition(new THREE.Vector3());
  const shR = actor.bones.RightArm.getWorldPosition(new THREE.Vector3());

  let defHandL, defHandR;
  if (claspedHands) {
    const centerClasp = new THREE.Vector3(standPosWorld.x, floorY + 0.58 * hScale, standPosWorld.z)
      .addScaledVector(fwd, 0.19 * (hScale / 1.72));
    defHandL = centerClasp.clone().addScaledVector(latDirL, 0.038);
    defHandR = centerClasp.clone().addScaledVector(latDirL, -0.038);
  } else {
    const swingArm = walkPhase !== null ? -Math.sin(walkPhase) * 0.11 : 0.02;
    defHandL = new THREE.Vector3(standPosWorld.x, floorY + 0.50 * hScale, standPosWorld.z)
      .addScaledVector(latDirL, 0.21 * (hScale / 1.72))
      .addScaledVector(fwd, 0.05 + swingArm);
    defHandR = new THREE.Vector3(standPosWorld.x, floorY + 0.50 * hScale, standPosWorld.z)
      .addScaledVector(latDirL, -0.21 * (hScale / 1.72))
      .addScaledVector(fwd, 0.05 - swingArm);
  }

  const [handL, handR] = resolveAnatomicalHandTargets(
    shL,
    shR,
    leftHandWorld,
    rightHandWorld,
    defHandL,
    defHandR,
    allowCrossedArms
  );

  const reachFwdL = handL.clone().sub(shL).dot(fwd) > 0.14 ? 0.08 : -0.14;
  const reachFwdR = handR.clone().sub(shR).dot(fwd) > 0.14 ? 0.08 : -0.14;
  const elbowPoleL = shL.clone().addScaledVector(fwd, reachFwdL).addScaledVector(latDirL, 0.26).add(new THREE.Vector3(0, -0.26, 0));
  const elbowPoleR = shR.clone().addScaledVector(fwd, reachFwdR).addScaledVector(latDirL, -0.26).add(new THREE.Vector3(0, -0.26, 0));

  solveActorLimbIKWorld(charObj, 'leftArm', handL, elbowPoleL, { alignFootFlat: false });
  solveActorLimbIKWorld(charObj, 'rightArm', handR, elbowPoleR, { alignFootFlat: false });

  rig.updateMatrixWorld(true);
}

/**
 * Gate 3.5 — Automated World-Space Biomechanical Auditor (`auditActorBiomechanicsWorld`).
 */
export function auditActorBiomechanicsWorld(charObj, modeOrOpts = 'seated', floorYArg = 0.0) {
  const mode = typeof modeOrOpts === 'object' && modeOrOpts !== null ? (modeOrOpts.mode || 'seated') : modeOrOpts;
  const floorY = typeof modeOrOpts === 'object' && modeOrOpts !== null ? (modeOrOpts.floorY ?? 0.0) : floorYArg;

  const actor = charObj.actor || charObj;
  const rig = charObj.rig || actor.root;
  rig.updateMatrixWorld(true);

  const wq = rig.getWorldQuaternion(new THREE.Quaternion());
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(wq);
  fwd.y = 0;
  fwd.normalize();

  const pHipL = actor.bones.LeftUpLeg.getWorldPosition(new THREE.Vector3());
  const pKneeL = actor.bones.LeftLeg.getWorldPosition(new THREE.Vector3());
  const pAnkleL = actor.bones.LeftFoot.getWorldPosition(new THREE.Vector3());

  const pHipR = actor.bones.RightUpLeg.getWorldPosition(new THREE.Vector3());
  const pKneeR = actor.bones.RightLeg.getWorldPosition(new THREE.Vector3());
  const pAnkleR = actor.bones.RightFoot.getWorldPosition(new THREE.Vector3());

  const violations = [];
  const kneeFwdL = pKneeL.clone().sub(pHipL).dot(fwd);
  const kneeFwdR = pKneeR.clone().sub(pHipR).dot(fwd);

  if (mode === 'seated') {
    if (kneeFwdL < 0.15) violations.push(`Left knee not forward of hip when seated (dot=${kneeFwdL.toFixed(3)}m)`);
    if (kneeFwdR < 0.15) violations.push(`Right knee not forward of hip when seated (dot=${kneeFwdR.toFixed(3)}m)`);
    if (pAnkleL.y > pKneeL.y - 0.12) violations.push(`Left ankle above/near knee when seated (ankleY=${pAnkleL.y.toFixed(3)}, kneeY=${pKneeL.y.toFixed(3)})`);
    if (pAnkleR.y > pKneeR.y - 0.12) violations.push(`Right ankle above/near knee when seated (ankleY=${pAnkleR.y.toFixed(3)}, kneeY=${pKneeR.y.toFixed(3)})`);
  } else if (mode === 'standing') {
    if (kneeFwdL < -0.06) violations.push(`Left knee hyperextended backward while standing (${kneeFwdL.toFixed(3)}m)`);
    if (kneeFwdR < -0.06) violations.push(`Right knee hyperextended backward while standing (${kneeFwdL.toFixed(3)}m)`);
  }

  // Sagittal Elbow/Forearm-vs-Torso Midline Penetration Check!
  if (actor.bones.Spine1 && actor.bones.LeftForeArm && actor.bones.RightForeArm) {
    const pSpine = actor.bones.Spine1.getWorldPosition(new THREE.Vector3());
    const shL = actor.bones.LeftArm.getWorldPosition(new THREE.Vector3());
    const shR = actor.bones.RightArm.getWorldPosition(new THREE.Vector3());
    const latAxisL = shL.clone().sub(shR);
    latAxisL.y = 0;
    if (latAxisL.lengthSq() > 1e-6) {
      latAxisL.normalize();
      const elbL = actor.bones.LeftForeArm.getWorldPosition(new THREE.Vector3());
      const elbR = actor.bones.RightForeArm.getWorldPosition(new THREE.Vector3());
      const latElbL = elbL.clone().sub(pSpine).dot(latAxisL);
      const latElbR = elbR.clone().sub(pSpine).dot(latAxisL);
      if (latElbL < -0.04) violations.push(`Left elbow crossed spine midline into torso (${latElbL.toFixed(3)}m)`);
      if (latElbR > 0.04) violations.push(`Right elbow crossed spine midline into torso (${latElbR.toFixed(3)}m)`);
    }
  }

  if (pAnkleL.y < floorY - 0.03) violations.push(`Left ankle clipped below floor (${pAnkleL.y.toFixed(3)} < ${floorY})`);
  if (pAnkleR.y < floorY - 0.03) violations.push(`Right ankle clipped below floor (${pAnkleR.y.toFixed(3)} < ${floorY})`);

  return {
    ok: violations.length === 0,
    passed: violations.length === 0,
    mode,
    floorY,
    kneeFwdL: Number(kneeFwdL.toFixed(3)),
    kneeFwdR: Number(kneeFwdR.toFixed(3)),
    ankleYL: Number(pAnkleL.y.toFixed(3)),
    ankleYR: Number(pAnkleR.y.toFixed(3)),
    violations,
  };
}

// ============================================================================
// EXACT BODY-SHELL SKINNED SOUTH ASIAN GARMENT ENGINE (`THREE.SkinnedMesh`)
// ============================================================================

let _sharedClothNormal = null;
function getClothNormalMap() {
  if (_sharedClothNormal) return _sharedClothNormal;
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(4219);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 2) {
    const v = Math.round(116 + rng() * 24);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, S, 1);
  }
  for (let x = 0; x < S; x += 2) {
    const v = Math.round(118 + rng() * 22);
    ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    ctx.fillRect(x, 0, 1, S);
  }
  _sharedClothNormal = buildNormalFromCanvas(cv, 1.85, S);
  return _sharedClothNormal;
}

const _waistcoatTexCache = new Map();
/**
 * Builds a zero-branch-cut `512x512` RGBA tailored `Sadri` waistcoat texture (`tex4.a < 0.45 -> discard`!)
 * Left half (`u ∈ [0.0 .. 0.5]`) = Front waistcoat panel (`z ∈ [-0.12, +0.12]` centered at `u = 0.25`):
 *   - Crisp tailored V-neck lapel, straight waist hem + front notch, curved armholes, center placket, 4 brass buttons & pocket welt!
 * Right half (`u ∈ [0.5 .. 1.0]`) = Back waistcoat panel (`z ∈ [-0.12, +0.12]` centered at `u = 0.75`):
 *   - High collar back (`v <= 0.96`), straight waist hem, curved armholes!
 */
function getTailoredSadriTexture(waistcoatHex) {
  if (_waistcoatTexCache.has(waistcoatHex)) return _waistcoatTexCache.get(waistcoatHex);
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;

  const wCol = new THREE.Color(waistcoatHex);
  // Note: pbr_shadow_sdk squares texture sRGB (`tex.rgb * tex.rgb * 1.04`), so store sRGB sqrt-encoded base!
  const wr = Math.round(Math.sqrt(wCol.r) * 245);
  const wg = Math.round(Math.sqrt(wCol.g) * 245);
  const wb = Math.round(Math.sqrt(wCol.b) * 245);

  for (let py = 0; py < S; py++) {
    const v = 1.0 - py / (S - 1);
    for (let px = 0; px < S; px++) {
      const u = px / (S - 1);
      const isFront = u < 0.5;
      // Local panel horizontal coordinate `pu ∈ [-1, +1]` (`z / 0.125`: 0 is center sternum/spine, ±0.78 is shoulder/side edge!)
      const pu = isFront ? (u - 0.25) * 4.0 : (u - 0.75) * 4.0;
      const apu = Math.abs(pu);

      // Outer side / armhole boundary (`|z| <= 0.098` at waist, curving inward `|z| <= 0.076` at mid-armhole, `0.088` at shoulder strap!)
      const maxWidth = v > 0.48
        ? 0.78 - 0.16 * Math.sin(Math.min(1.0, (v - 0.48) / 0.48) * Math.PI * 0.82)
        : 0.80;
      if (apu > maxWidth) continue;

      // Straight tailored bottom hem (`v >= 0.09`) + classic subtle front V-notch!
      const notch = isFront && apu < 0.12 ? (0.12 - apu) * 0.45 : 0.0;
      if (v < 0.09 + notch || v > 0.96) continue;

      // Crisp tailored front V-neck (`v > 0.58`)
      if (isFront && v > 0.58 && apu < (v - 0.58) * 1.15) continue;

      const weave = ((px + py) % 3 === 0 ? 5 : -4);
      let rr = wr, gg = wg, bb = wb;

      if (isFront) {
        // Center placket seam (`apu < 0.024 && v <= 0.58`)
        if (apu < 0.022 && v <= 0.58) {
          rr = Math.round(rr * 0.70);
          gg = Math.round(gg * 0.70);
          bb = Math.round(bb * 0.70);
        }
        // 4 antique brass buttons (`v = 0.19, 0.31, 0.43, 0.53`)
        for (const bv of [0.19, 0.31, 0.43, 0.53]) {
          if (Math.hypot(pu * 0.45, v - bv) < 0.016) {
            rr = 208;
            gg = 175;
            bb = 108;
          }
        }
        // Breast pocket welt (`pu ∈ [0.22, 0.54], v ∈ [0.55, 0.574]`)
        if (pu >= 0.22 && pu <= 0.54 && v >= 0.55 && v <= 0.574) {
          rr = Math.min(255, rr + 30);
          gg = Math.min(255, gg + 25);
          bb = Math.min(255, bb + 18);
        }
      }

      const o = (py * S + px) * 4;
      d[o] = THREE.MathUtils.clamp(rr + weave, 0, 255);
      d[o + 1] = THREE.MathUtils.clamp(gg + weave, 0, 255);
      d[o + 2] = THREE.MathUtils.clamp(bb + weave, 0, 255);
      d[o + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _waistcoatTexCache.set(waistcoatHex, tex);
  return tex;
}

function findBoneIndexByName(skeleton, cleanName) {
  const bones = skeleton.bones;
  for (let b = 0; b < bones.length; b++) {
    if (bones[b].name.replace(/^mixamorig:?/, '') === cleanName) return b;
  }
  return 0;
}

/**
 * Extracts a crack-free, welded-normal `THREE.SkinnedMesh` garment shell directly from `[bodyMesh, shortsMesh]`,
 * inheriting the EXACT artist-authored `(skinIndex, skinWeight)` of the underlying human mesh!
 * Zero shoulder puffing, zero armpit tearing, zero elbow/knee poke-through, and zero z-fighting!
 */
function extractSkinnedShellFromMeshes(sourceMeshes, referenceBodyMesh, mat, vertexPredicate, offsetFn, uvFn = null) {
  const bones = referenceBodyMesh.skeleton.bones;

  // Step 1: Accumulate area-weighted smooth normals across spatially welded vertices (1e-4m weld key)
  // so UV-seam vertices displace identically without opening cracks!
  const weldedNorms = new Map();
  const keyOf = (x, y, z) => `${Math.round(x * 10000)}_${Math.round(y * 10000)}_${Math.round(z * 10000)}`;

  for (const sm of sourceMeshes) {
    if (!sm || !sm.geometry) continue;
    const pos = sm.geometry.getAttribute('position');
    const idx = sm.geometry.getIndex();
    const triCount = idx ? idx.count / 3 : pos.count / 3;

    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

      const ax = pos.getX(i0), ay = pos.getY(i0), az = pos.getZ(i0);
      const bx = pos.getX(i1), by = pos.getY(i1), bz = pos.getZ(i1);
      const cx = pos.getX(i2), cy = pos.getY(i2), cz = pos.getZ(i2);

      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;

      for (const [px, py, pz] of [[ax, ay, az], [bx, by, bz], [cx, cy, cz]]) {
        const k = keyOf(px, py, pz);
        let acc = weldedNorms.get(k);
        if (!acc) {
          acc = [0, 0, 0];
          weldedNorms.set(k, acc);
        }
        acc[0] += nx;
        acc[1] += ny;
        acc[2] += nz;
      }
    }
  }

  // Normalize welded normals
  for (const acc of weldedNorms.values()) {
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1.0;
    acc[0] /= len;
    acc[1] /= len;
    acc[2] /= len;
  }

  // Step 2: Filter triangles and emit displaced vertices with exact source skinIndex & skinWeight!
  const outPos = [];
  const outUV = [];
  const outSkinIdx = [];
  const outSkinWgt = [];
  const outIndices = [];

  for (const sm of sourceMeshes) {
    if (!sm || !sm.geometry) continue;
    const pos = sm.geometry.getAttribute('position');
    const sIdx = sm.geometry.getAttribute('skinIndex');
    const sWgt = sm.geometry.getAttribute('skinWeight');
    const idx = sm.geometry.getIndex();
    const vCount = pos.count;

    // Pre-evaluate dominant bone name & predicate per vertex
    const keepVert = new Uint8Array(vCount);
    const remap = new Int32Array(vCount).fill(-1);

    for (let i = 0; i < vCount; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      let maxW = -1, domB = 0;
      for (let c = 0; c < 4; c++) {
        const w = sWgt.getComponent(i, c);
        if (w > maxW) {
          maxW = w;
          domB = sIdx.getComponent(i, c);
        }
      }
      const bName = bones[domB] ? bones[domB].name.replace(/^mixamorig:?/, '') : '';
      if (vertexPredicate(x, y, z, bName)) keepVert[i] = 1;
    }

    const emitVertex = (i) => {
      if (remap[i] >= 0) return remap[i];
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const wn = weldedNorms.get(keyOf(x, y, z)) || [0, 1, 0];
      const d = offsetFn(x, y, z, wn[0], wn[1], wn[2]);
      const newIdx = outPos.length / 3;
      outPos.push(x + wn[0] * d, y + wn[1] * d, z + wn[2] * d);
      if (uvFn) {
        const [uu, vv] = uvFn(x, y, z);
        outUV.push(uu, vv);
      } else {
        outUV.push((Math.atan2(z, x + 0.02) / Math.PI + 1.0) * 1.5, y * 4.0);
      }
      outSkinIdx.push(
        sIdx.getComponent(i, 0), sIdx.getComponent(i, 1),
        sIdx.getComponent(i, 2), sIdx.getComponent(i, 3)
      );
      outSkinWgt.push(
        sWgt.getComponent(i, 0), sWgt.getComponent(i, 1),
        sWgt.getComponent(i, 2), sWgt.getComponent(i, 3)
      );
      remap[i] = newIdx;
      return newIdx;
    };

    const triCount = idx ? idx.count / 3 : vCount / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      if (keepVert[i0] && keepVert[i1] && keepVert[i2]) {
        outIndices.push(emitVertex(i0), emitVertex(i1), emitVertex(i2));
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(outUV, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outSkinIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(outSkinWgt, 4));
  geo.setIndex(outIndices);
  geo.computeVertexNormals();

  const skinned = new THREE.SkinnedMesh(geo, mat);
  skinned.castShadow = true;
  skinned.receiveShadow = true;
  skinned.frustumCulled = false;
  skinned.bindMode = referenceBodyMesh.bindMode;
  skinned.bind(referenceBodyMesh.skeleton, referenceBodyMesh.bindMatrix);
  referenceBodyMesh.parent.add(skinned);
  return skinned;
}

/**
 * Builds the flowing Kameez / Sherwani / Bridal Lehenga Tunic Skirt (`daman`, `y = hemY .. 0.64`)
 * + Mandarin Bandhgala Collar (`y = 0.848 .. 0.868`) with analytic `Hips + LeftUpLeg/RightUpLeg` weights!
 */
function createDrapedKameezSkirtAndCollar(bodyMesh, mat, { hemY = 0.34, flare = 1.0 } = {}) {
  const bHips = findBoneIndexByName(bodyMesh.skeleton, 'Hips');
  const bSpine = findBoneIndexByName(bodyMesh.skeleton, 'Spine');
  const bNeck = findBoneIndexByName(bodyMesh.skeleton, 'Neck');
  const bSpine2 = findBoneIndexByName(bodyMesh.skeleton, 'Spine2');
  const bUpLegL = findBoneIndexByName(bodyMesh.skeleton, 'LeftUpLeg');
  const bUpLegR = findBoneIndexByName(bodyMesh.skeleton, 'RightUpLeg');

  const pos = [];
  const uvs = [];
  const sIdx = [];
  const sWgt = [];
  const indices = [];

  // 1. Flowing Kameez Daman / Bridal Lehenga Skirt (`y = hemY .. 0.645`)
  const rows = 14;
  const segs = 36;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows; // 0 = hemY, 1 = waist (0.652)
    const y = THREE.MathUtils.lerp(hemY, 0.652, t);
    const dt = 1.0 - t;
    const cx = THREE.MathUtils.lerp(-0.010, -0.018, dt);
    const rx = THREE.MathUtils.lerp(0.088, 0.104 * flare, Math.pow(dt, 0.78));
    const rz = THREE.MathUtils.lerp(0.104, 0.148 * flare, Math.pow(dt, 0.78));

    // Smooth analytic blend: 100% Hips/Spine at waist -> 82% UpLeg + 18% Hips at knee hem so seated thighs carry the skirt cleanly!
    const wLeg = Math.pow(dt, 0.85) * 0.84;
    const wHip = (1.0 - wLeg) * (t > 0.65 ? 0.65 : 1.0);
    const wSp = 1.0 - wLeg - wHip;

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const th = u * Math.PI * 2.0;
      const pleat = 1.0 + 0.024 * dt * Math.sin(th * (flare > 1.2 ? 14.0 : 8.0));
      const px = cx + Math.cos(th) * rx * pleat;
      const pz = Math.sin(th) * rz * pleat;
      pos.push(px, y, pz);
      uvs.push(u * 3.0, t * 2.5);

      // Blend left (-Z) vs right (+Z) thigh smoothly across center seam (|pz| < 0.03)
      const rightBlend = THREE.MathUtils.smoothstep(pz, -0.035, 0.035);
      const wL = wLeg * (1.0 - rightBlend);
      const wR = wLeg * rightBlend;
      sIdx.push(bHips, bUpLegL, bUpLegR, bSpine);
      sWgt.push(wHip, wL, wR, Math.max(0, wSp));
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // 2. Standing Mandarin Bandhgala Collar (`y = 0.844 .. 0.869`) covering scoop neck 100% cleanly!
  const cBase = pos.length / 3;
  const cRows = 3;
  const cSegs = 24;
  for (let r = 0; r <= cRows; r++) {
    const t = r / cRows;
    const y = THREE.MathUtils.lerp(0.844, 0.869, t);
    const cx = THREE.MathUtils.lerp(-0.034, -0.041, t);
    const rx = THREE.MathUtils.lerp(0.056, 0.041, t);
    const rz = THREE.MathUtils.lerp(0.062, 0.042, t);
    for (let s = 0; s <= cSegs; s++) {
      const u = s / cSegs;
      const th = u * Math.PI * 2.0;
      pos.push(cx + Math.cos(th) * rx, y, Math.sin(th) * rz);
      uvs.push(u * 2.0, t);
      sIdx.push(bSpine2, bNeck, 0, 0);
      sWgt.push(1.0 - t * 0.65, t * 0.65, 0.0, 0.0);
    }
  }
  const cStride = cSegs + 1;
  for (let r = 0; r < cRows; r++) {
    for (let s = 0; s < cSegs; s++) {
      const a = cBase + r * cStride + s;
      const b = a + 1;
      const c = a + cStride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const skinned = new THREE.SkinnedMesh(geo, mat);
  skinned.castShadow = true;
  skinned.receiveShadow = true;
  skinned.frustumCulled = false;
  skinned.bindMode = bodyMesh.bindMode;
  skinned.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
  bodyMesh.parent.add(skinned);
  return skinned;
}

/**
 * Binds a rigid head/foot accessory geometry 100% cleanly to a single named bone (`Head`) or sagittal `Foot` pair.
 */
function bindAccessoryToBone(geo, bodyMesh, mat, { boneName = 'Head', sagittalFeet = false } = {}) {
  const vCount = geo.getAttribute('position').count;
  const sIdx = new Uint16Array(vCount * 4);
  const sWgt = new Float32Array(vCount * 4);

  if (sagittalFeet) {
    const bFootL = findBoneIndexByName(bodyMesh.skeleton, 'LeftFoot');
    const bFootR = findBoneIndexByName(bodyMesh.skeleton, 'RightFoot');
    const pos = geo.getAttribute('position');
    for (let i = 0; i < vCount; i++) {
      sIdx[i * 4] = pos.getZ(i) < 0 ? bFootL : bFootR;
      sWgt[i * 4] = 1.0;
    }
  } else {
    const bIdx = findBoneIndexByName(bodyMesh.skeleton, boneName);
    for (let i = 0; i < vCount; i++) {
      sIdx[i * 4] = bIdx;
      sWgt[i * 4] = 1.0;
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));

  const skinned = new THREE.SkinnedMesh(geo, mat);
  skinned.castShadow = true;
  skinned.receiveShadow = true;
  skinned.frustumCulled = false;
  skinned.bindMode = bodyMesh.bindMode;
  skinned.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
  bodyMesh.parent.add(skinned);
  return skinned;
}

function mergeSimpleBufferGeometries(geos) {
  const pos = [];
  const uvs = [];
  const idx = [];
  let vOffset = 0;

  for (const g of geos) {
    const p = g.getAttribute('position');
    const u = g.getAttribute('uv');
    const ix = g.getIndex();
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      uvs.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    if (ix) {
      for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + vOffset);
    } else {
      for (let i = 0; i < p.count; i++) idx.push(i + vOffset);
    }
    vOffset += p.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setIndex(idx);
  out.computeVertexNormals();
  return out;
}

/**
 * Builds 100% Left-Right Symmetric (`+X` nose/chin forward!) South Asian Silver Beard, Moustache & Karakuli Cap!
 * Zero Three.js SphereGeometry `-X` phase trap!
 */
function createSymmetricBeardAndCapGeometry() {
  // 1. Symmetric Jaw-Hugging Trimmed Beard (`th = 0` -> `+X` chin tip, `th ∈ [-PI*0.48, +PI*0.48]` wraps both cheeks equally!)
  const bPos = [];
  const bUV = [];
  const bIdx = [];
  const rows = 8;
  const cols = 20;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 = bottom of chin beard (y=0.866), 1 = sideburns/lower lip (y=0.896)
    const y = THREE.MathUtils.lerp(0.866, 0.896, v);
    const profile = Math.sin(v * Math.PI * 0.85 + 0.15);
    const cx = THREE.MathUtils.lerp(-0.006, -0.008, v);
    const rx = (0.035 + 0.011 * profile);
    const rz = (0.032 + 0.009 * profile);
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const th = THREE.MathUtils.lerp(-Math.PI * 0.48, Math.PI * 0.48, u);
      // Dip slightly around mouth center at top row (`v > 0.72 && |th| < 0.38`) so lips stay natural!
      let yDip = 0.0;
      if (v > 0.65 && Math.abs(th) < 0.42) {
        yDip = -0.009 * ((v - 0.65) / 0.35) * Math.cos((th / 0.42) * Math.PI * 0.5);
      }
      bPos.push(cx + Math.cos(th) * rx, y + yDip, Math.sin(th) * rz);
      bUV.push(u, v);
    }
  }
  const bStride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * bStride + c;
      const b = a + 1;
      const d0 = a + bStride;
      const d1 = d0 + 1;
      bIdx.push(a, d0, b, b, d0, d1);
    }
  }
  // Inner thickness cap so beard is solid from every angle
  const beardShell = new THREE.BufferGeometry();
  beardShell.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
  beardShell.setAttribute('uv', new THREE.Float32BufferAttribute(bUV, 2));
  beardShell.setIndex(bIdx);
  beardShell.computeVertexNormals();

  // 2. Symmetric Moustache centered on `+X` (`x = +0.044, y = 0.898, z ∈ [-0.016, +0.016]`)
  const stacheGeo = new THREE.BoxGeometry(0.010, 0.0065, 0.030, 2, 2, 6);
  const sp = stacheGeo.getAttribute('position');
  for (let i = 0; i < sp.count; i++) {
    const z = sp.getZ(i);
    const arch = -Math.pow(Math.abs(z) / 0.015, 1.6) * 0.0035;
    const curveBack = -Math.pow(Math.abs(z) / 0.015, 2.0) * 0.006;
    sp.setXYZ(i, sp.getX(i) + 0.043 + curveBack, sp.getY(i) + 0.8985 + arch, z);
  }
  stacheGeo.computeVertexNormals();

  const beardCombined = mergeSimpleBufferGeometries([beardShell, stacheGeo]);

  // 3. Symmetric Traditional Karakuli / Namaz Cap (`y = 0.946 .. 1.006`, `+X` longer front-to-back skull axis!)
  const cPos = [];
  const cUV = [];
  const cIdx = [];
  const cRings = [
    [-0.010, 0.946, 0.056, 0.047],
    [-0.010, 0.976, 0.055, 0.046],
    [-0.011, 0.998, 0.049, 0.041],
    [-0.011, 1.006, 0.002, 0.002],
  ];
  const cSegs = 28;
  for (let r = 0; r < cRings.length; r++) {
    const [cx, cy, rx, rz] = cRings[r];
    for (let s = 0; s <= cSegs; s++) {
      const u = s / cSegs;
      const th = u * Math.PI * 2.0;
      cPos.push(cx + Math.cos(th) * rx, cy, Math.sin(th) * rz);
      cUV.push(u * 2.0, r / 3.0);
    }
  }
  const cStr = cSegs + 1;
  for (let r = 0; r < cRings.length - 1; r++) {
    for (let s = 0; s < cSegs; s++) {
      const a = r * cStr + s;
      const b = a + 1;
      const c = a + cStr;
      const d = c + 1;
      cIdx.push(a, c, b, b, c, d);
    }
  }
  const capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
  capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUV, 2));
  capGeo.setIndex(cIdx);
  capGeo.computeVertexNormals();

  return { beardCombined, capGeo };
}

function createSymmetricPagriTurbanGeometry() {
  const cPos = [];
  const cUV = [];
  const cIdx = [];
  const cRings = [
    [-0.009, 0.942, 0.060, 0.051],
    [-0.006, 0.974, 0.068, 0.058],
    [-0.008, 1.006, 0.061, 0.052],
    [-0.010, 1.022, 0.003, 0.003],
  ];
  const cSegs = 28;
  for (let r = 0; r < cRings.length; r++) {
    const [cx, cy, rx, rz] = cRings[r];
    for (let s = 0; s <= cSegs; s++) {
      const u = s / cSegs;
      const th = u * Math.PI * 2.0;
      const pleat = 1.0 + 0.025 * Math.sin(th * 10.0 + r);
      cPos.push(cx + Math.cos(th) * rx * pleat, cy, Math.sin(th) * rz * pleat);
      cUV.push(u * 2.0, r / 3.0);
    }
  }
  const cStr = cSegs + 1;
  for (let r = 0; r < cRings.length - 1; r++) {
    for (let s = 0; s < cSegs; s++) {
      const a = r * cStr + s;
      const b = a + 1;
      const c = a + cStr;
      const d = c + 1;
      cIdx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(cUV, 2));
  geo.setIndex(cIdx);
  geo.computeVertexNormals();
  return geo;
}

function createBridalDupattaHoodGeometry(bodyMesh, mat) {
  const bHead = findBoneIndexByName(bodyMesh.skeleton, 'Head');
  const bSpine2 = findBoneIndexByName(bodyMesh.skeleton, 'Spine2');
  const pos = [];
  const uvs = [];
  const sIdx = [];
  const sWgt = [];
  const indices = [];

  // Graceful crimson-gold Dupatta hood framing the bride's face (`+X` open!) and draping onto shoulders
  const rows = 10;
  const cols = 22;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 = shoulder drape (y=0.77), 1 = crown hood (y=1.008)
    const y = THREE.MathUtils.lerp(0.77, 1.008, v);
    const cx = THREE.MathUtils.lerp(-0.028, -0.012, v);
    const rx = THREE.MathUtils.lerp(0.092, 0.058, Math.pow(v, 0.85));
    const rz = THREE.MathUtils.lerp(0.145, 0.050, Math.pow(v, 0.85));
    const wHead = THREE.MathUtils.smoothstep(v, 0.25, 0.78);
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      // Leave front face open (`th` from +0.36*PI around the back `PI` to +1.64*PI)
      const th = THREE.MathUtils.lerp(Math.PI * 0.34, Math.PI * 1.66, u);
      pos.push(cx + Math.cos(th) * rx, y, Math.sin(th) * rz);
      uvs.push(u * 2.0, v * 2.0);
      sIdx.push(bHead, bSpine2, 0, 0);
      sWgt.push(wHead, 1.0 - wHead, 0, 0);
    }
  }
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d0 = a + stride;
      const d1 = d0 + 1;
      indices.push(a, d0, b, b, d0, d1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const doubleMat = mat.clone();
  doubleMat.side = THREE.DoubleSide;
  const skinned = new THREE.SkinnedMesh(geo, doubleMat);
  skinned.castShadow = true;
  skinned.receiveShadow = true;
  skinned.frustumCulled = false;
  skinned.bindMode = bodyMesh.bindMode;
  skinned.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
  bodyMesh.parent.add(skinned);
  return skinned;
}

function createTraditionalFootwearGeometry() {
  const shoes = [];
  for (const side of [-1, 1]) {
    const g = new THREE.BoxGeometry(0.132, 0.030, 0.060, 4, 2, 3);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i);
      let y = p.getY(i);
      let z = p.getZ(i);
      if (x > 0.02) z *= 0.80;
      if (y > 0 && x < -0.01) y *= 0.78;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    g.translate(0.018, 0.016, 0.146 * side);
    shoes.push(g);
  }
  return mergeSimpleBufferGeometries(shoes);
}

/**
 * Attaches complete, crack-free multi-bone `THREE.SkinnedMesh` South Asian Cultural Wardrobe
 * onto `actorOrChar` (`elder`, `groom`, `bride`, `child`, `mourner`)!
 */
export function attachSkinnedCulturalGarments(actorOrChar, preset = 'elder') {
  const actor = actorOrChar && actorOrChar.actor ? actorOrChar.actor : actorOrChar;
  let bodyMesh = null;
  let shortsMesh = null;
  actor.root.traverse((o) => {
    if (o.isSkinnedMesh) {
      const vCount = o.geometry.getAttribute('position').count;
      if (vCount > 3000) bodyMesh = o;
      else if (vCount > 500) shortsMesh = o;
    }
  });
  if (!bodyMesh) return {};

  // Hide raw shorts (`Mesh_0.001`) because we extract its exact topology into our full-length pleated Shalwar!
  if (shortsMesh) shortsMesh.visible = false;

  const clothNorm = getClothNormalMap();

  const palettes = {
    elder: {
      kameez: '#cfc5b4',      // Warm natural khaddar oatmeal-cream (albedo <= 0.82 -> zero bloom blowout!)
      shalwar: '#c7bdab',
      waistcoat: '#3d2e24',   // Tailored deep walnut Sadri waistcoat
      shawl: '#5c3b24',       // Warm Kashmiri brown Pashmina chadar (toggled ON in S12 monsoon rain!)
      cap: '#2a231f',         // Traditional dark Karakuli Jinnah topi
      beard: '#8c8780',       // Dignified warm silver-charcoal jawline beard & moustache
      shoes: '#362013',       // Dark leather Peshawari chappal
      hemY: 0.34,
      flare: 1.0,
    },
    groom: {
      kameez: '#dfd4be',      // Regal royal ivory-cream silk Sherwani!
      shalwar: '#d8ccb4',     // Crisp cream-gold Churidar Shalwar
      waistcoat: '#5e1424',   // Deep royal maroon velvet Jamawar Sadri vest (high contrast, zero skin-tone confusion!)
      shawl: null,
      turban: '#8c1d2c',      // Royal crimson & gold Pagri turban
      shoes: '#8a5a1e',       // Gold Khussa
      hemY: 0.30,
      flare: 1.06,
    },
    bride: {
      kameez: '#821222',      // Deep bridal crimson velvet Choli & Lehenga
      shalwar: '#6e0e1c',
      waistcoat: '#540a15',   // Rich deep maroon-crimson bridal bodice koti!
      shawl: '#9e192b',       // Hooded crimson bridal Dupatta veil
      coverHead: true,
      shoes: '#9e6b24',
      hemY: 0.09,             // Ankle-length flared Bridal Lehenga!
      flare: 1.38,
    },
    child: {
      kameez: '#6485a8',      // Crisp sky-slate kurta
      shalwar: '#263145',     // Neat dark navy shalwar trousers
      waistcoat: null,
      shawl: null,
      shoes: '#1e222b',
      hemY: 0.42,
      flare: 0.94,
    },
    mourner: {
      kameez: '#464d59',      // Dignified ash-slate Shalwar Kameez
      shalwar: '#3b414d',
      waistcoat: '#282c36',
      shawl: '#332e2a',       // Dark draped wool shoulder chadar
      cap: '#2b2f38',
      shoes: '#241912',
      hemY: 0.34,
      flare: 1.0,
    },
    executive: {
      kameez: '#d8dee9',      // Crisp tailored dress shirt
      shalwar: '#1e2430',     // Charcoal tailored suit trousers
      waistcoat: '#232a38',   // Tailored charcoal suit waistcoat / vest
      shawl: null,
      shoes: '#161412',       // Polished Oxford dress shoes
      hemY: 0.56,             // Tucked modern trouser waist!
      flare: 0.88,
    },
    scientist: {
      kameez: '#d4dce6',      // Crisp clinical lab coat / tunic (`albedo <= 0.86` -> zero HDR blowout!)
      shalwar: '#252f3f',     // Slate lab trousers
      waistcoat: '#3b4c63',   // Slate utility vest
      shawl: null,
      shoes: '#1c2026',
      hemY: 0.36,             // Knee-length clinical lab coat!
      flare: 0.98,
    },
    casual_modern: {
      kameez: '#4c647d',      // Slate-denim overshirt / long-sleeve crew
      shalwar: '#2b2927',     // Dark tapered chinos
      waistcoat: '#263240',   // Tailored gilet / vest
      shawl: null,
      shoes: '#242830',
      hemY: 0.55,
      flare: 0.90,
    },
    stoic_monk: {
      kameez: '#6e5a47',      // Warm earthy linen tunic robe
      shalwar: '#4a3c2f',
      waistcoat: null,
      shawl: '#423326',       // Draped philosopher mantle
      shoes: '#2e1d12',
      hemY: 0.14,             // Full-length classical robe!
      flare: 1.24,
    },
  };

  const pal = typeof preset === 'object' && preset !== null
    ? { ...palettes.executive, ...preset }
    : (palettes[preset] || palettes.elder);

  const shalwarMat = makeGodV2Material({
    color: pal.shalwar,
    normalMap: clothNorm,
    normalScale: 0.48,
    specular: '#2b2824',
    specPower: 0.12,
    sheen: 0.18,
    sheenColor: '#ebe3d5',
    rimTint: '#8da8d6',
    rimStrength: 0.16,
  });

  const kameezMat = makeGodV2Material({
    color: pal.kameez,
    normalMap: clothNorm,
    normalScale: 0.52,
    specular: preset === 'groom' || preset === 'bride' ? '#7a5c2e' : '#2e2a25',
    specPower: 0.16,
    sheen: 0.24,
    sheenColor: preset === 'bride' ? '#ffd166' : '#f2eadc',
    rimTint: preset === 'groom' || preset === 'bride' ? '#ffb703' : '#c7bfb2',
    rimStrength: 0.16,
  });

  // 1. Loose Pleated Shalwar (`+8.5mm` welded-normal shell over `[shortsMesh, bodyMesh]` legs & pelvis!)
  const legBones = new Set(['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']);
  const shalwarMesh = extractSkinnedShellFromMeshes(
    [shortsMesh, bodyMesh],
    bodyMesh,
    shalwarMat,
    (x, y, z, bName) => y >= 0.062 && y <= 0.638 && legBones.has(bName),
    (x, y, z) => {
      const tLeg = THREE.MathUtils.clamp((y - 0.062) / 0.50, 0.0, 1.0);
      const billow = Math.sin(tLeg * Math.PI) * 0.0065;
      const pleat = Math.sin(Math.atan2(z, x + 0.02) * 10.0) * 0.0018 * Math.sin(tLeg * Math.PI);
      return 0.0055 + billow + pleat;
    }
  );

  // 2. Full-Sleeve Kameez / Sherwani Upper Body (`+5.8mm` seamless cloth shell all the way to the wrists `|z| <= 0.388`!)
  const upperBones = new Set([
    'Hips', 'Spine', 'Spine1', 'Spine2',
    'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm',
  ]);
  const kameezUpperMesh = extractSkinnedShellFromMeshes(
    [bodyMesh],
    bodyMesh,
    kameezMat,
    (x, y, z, bName) => y >= 0.602 && y <= 0.868 && Math.abs(z) <= 0.388 && upperBones.has(bName),
    (x, y, z) => (Math.abs(z) < 0.11 ? 0.0062 : 0.0044)
  );

  // 3. Flowing Kameez Daman / Bridal Lehenga Skirt + Mandarin Bandhgala Collar!
  const kameezMesh = createDrapedKameezSkirtAndCollar(bodyMesh, kameezMat, {
    hemY: pal.hemY,
    flare: pal.flare,
  });

  // 4. Alpha-Cutout Tailored Sadri Waistcoat (`+9.8mm` front + back planar panels -> ZERO branch cuts, ZERO triangle sawtooths!)
  let waistcoatMesh = null;
  if (pal.waistcoat) {
    const wcTex = getTailoredSadriTexture(pal.waistcoat);
    const wcMat = makeGodV2Material({
      color: '#ffffff',
      map: wcTex,
      normalMap: clothNorm,
      normalScale: 0.60,
      specular: '#3d332a',
      specPower: 0.16,
      sheen: 0.24,
      sheenColor: '#d9cbb8',
      rimTint: '#bfb5a8',
      rimStrength: 0.14,
    });
    const torsoBones = new Set(['Hips', 'Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder']);
    // Front panel (`x >= -0.044`) + Back panel (`x <= -0.028`) mapped linearly with ZERO UV wrap jumps!
    const wcFront = extractSkinnedShellFromMeshes(
      [bodyMesh],
      bodyMesh,
      wcMat,
      (x, y, z, bName) => torsoBones.has(bName) && x >= -0.046 && Math.abs(z) <= 0.125 && y >= 0.598 && y <= 0.868,
      () => 0.0098,
      (x, y, z) => [
        THREE.MathUtils.clamp(0.25 + (z / 0.125) * 0.25, 0.005, 0.495),
        THREE.MathUtils.clamp((y - 0.602) / 0.264, 0.0, 1.0),
      ]
    );
    const wcBack = extractSkinnedShellFromMeshes(
      [bodyMesh],
      bodyMesh,
      wcMat,
      (x, y, z, bName) => torsoBones.has(bName) && x <= -0.028 && Math.abs(z) <= 0.125 && y >= 0.598 && y <= 0.868,
      () => 0.0098,
      (x, y, z) => [
        THREE.MathUtils.clamp(0.75 + (z / 0.125) * 0.25, 0.505, 0.995),
        THREE.MathUtils.clamp((y - 0.602) / 0.264, 0.0, 1.0),
      ]
    );
    waistcoatMesh = wcFront;
    void wcBack;
  }

  // 5. Draped Pashmina Shoulder Shawl (`+15.5mm` shell) or Hooded Bridal Dupatta!
  let shawlMesh = null;
  if (pal.shawl) {
    const shawlMat = makeGodV2Material({
      color: pal.shawl,
      normalMap: clothNorm,
      normalScale: 0.60,
      specular: pal.coverHead ? '#ffd166' : '#4a382b',
      specPower: pal.coverHead ? 0.40 : 0.16,
      sheen: 0.30,
      sheenColor: pal.coverHead ? '#fde047' : '#ebd3ad',
      rimTint: pal.coverHead ? '#ffb703' : '#9ab4de',
      rimStrength: 0.22,
    });
    if (pal.coverHead) {
      shawlMesh = createBridalDupattaHoodGeometry(bodyMesh, shawlMat);
    } else {
      const shawlBones = new Set(['Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm']);
      shawlMesh = extractSkinnedShellFromMeshes(
        [bodyMesh],
        bodyMesh,
        shawlMat,
        (x, y, z, bName) => shawlBones.has(bName) && y >= 0.695 && y <= 0.868 && Math.abs(z) <= 0.205,
        (x, y, z) => 0.0155 + 0.002 * Math.sin(z * 40.0)
      );
      if (preset === 'elder') shawlMesh.visible = false;
    }
  }

  // 6. Traditional Peshawari Chappal / Khussa Footwear
  const shoeMat = makeGodV2Material({
    color: pal.shoes,
    specular: '#6e5239',
    specPower: 0.42,
    rimTint: '#8da9d4',
    rimStrength: 0.16,
  });
  const shoesMesh = bindAccessoryToBone(createTraditionalFootwearGeometry(), bodyMesh, shoeMat, { sagittalFeet: true });

  // 7. Exact Anatomical Jawline-Extracted Silver Beard + Symmetric Karakuli Topi / Pagri Turban!
  let beardMesh = null;
  let headCapMesh = null;
  if (preset === 'elder') {
    const { capGeo } = createSymmetricBeardAndCapGeometry();
    const beardMat = makeGodV2Material({
      color: pal.beard,
      normalMap: clothNorm,
      normalScale: 0.85,
      specular: '#59554f',
      specPower: 0.12,
      sheen: 0.22,
      sheenColor: '#e5ded3',
      rimTint: '#d6cec2',
      rimStrength: 0.14,
    });
    // Extract beard directly from `bodyMesh`'s Head jawline, chin & sideburns (`+2.2mm` welded normal offset) -> zero torus bump!
    beardMesh = extractSkinnedShellFromMeshes(
      [bodyMesh],
      bodyMesh,
      beardMat,
      (x, y, z, bName) => {
        if (bName !== 'Head') return false;
        if (x < -0.012 || y < 0.871 || y > 0.924) return false;
        // Keep sideburns up to ear (`|z| >= 0.024 && y <= 0.924`), chin/jaw (`y <= 0.893`), and upper-lip moustache (`y ∈ [0.894, 0.903] && x > 0.032 && |z| <= 0.018`), leaving cheeks & nose uncovered!
        const isJawChin = y <= 0.892;
        const isSideburn = Math.abs(z) >= 0.025 && y <= 0.922 && x <= 0.024;
        const isMoustache = y >= 0.893 && y <= 0.903 && x >= 0.030 && Math.abs(z) <= 0.019;
        return isJawChin || isSideburn || isMoustache;
      },
      (x, y) => (y < 0.884 ? 0.0028 : 0.0020)
    );

    const capMat = makeGodV2Material({
      color: pal.cap,
      normalMap: clothNorm,
      normalScale: 0.70,
      specular: '#4b443e',
      specPower: 0.18,
      sheen: 0.20,
      sheenColor: '#d6ccc2',
    });
    headCapMesh = bindAccessoryToBone(capGeo, bodyMesh, capMat, { boneName: 'Head' });
  } else if (preset === 'groom') {
    const turbanMat = makeGodV2Material({
      color: pal.turban,
      normalMap: clothNorm,
      normalScale: 0.55,
      specular: '#ffd166',
      specPower: 0.42,
      sheen: 0.36,
      sheenColor: '#fde047',
      rimTint: '#ffb703',
      rimStrength: 0.28,
    });
    headCapMesh = bindAccessoryToBone(createSymmetricPagriTurbanGeometry(), bodyMesh, turbanMat, { boneName: 'Head' });
  } else if (preset === 'mourner') {
    const { capGeo } = createSymmetricBeardAndCapGeometry();
    const capMat = makeGodV2Material({
      color: pal.cap,
      normalMap: clothNorm,
      normalScale: 0.60,
      specPower: 0.16,
    });
    headCapMesh = bindAccessoryToBone(capGeo, bodyMesh, capMat, { boneName: 'Head' });
  }

  const garments = {
    shalwarMesh,
    kameezUpperMesh,
    kameezMesh,
    waistcoatMesh,
    shawlMesh,
    shoesMesh,
    beardMesh,
    headCapMesh,
  };
  if (actorOrChar && actorOrChar.actor) {
    actorOrChar.garments = garments;
  }
  return garments;
}

// ============================================================================
// V15.0 PRESTIGE PBR SOUTH ASIAN CAST ENGINE (`actor_desi_rig_v15.glb`)
// ============================================================================

const _v15GlbPromiseCache = new Map();
let _v15AstrakhanNorm = null;
let _v15BeardMaps = null;
let _v15ZariBorderTex = null;

function getV15AstrakhanNormal() {
  if (_v15AstrakhanNorm) return _v15AstrakhanNorm;
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(9917);
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1600; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 1.6 + rng() * 2.8;
    ctx.strokeStyle = `rgba(${Math.round(165 + rng() * 75)},${Math.round(165 + rng() * 75)},${Math.round(165 + rng() * 75)},0.55)`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(x, y, r, rng() * Math.PI, rng() * Math.PI + 4.2);
    ctx.stroke();
  }
  _v15AstrakhanNorm = buildNormalFromCanvas(cv, 2.2, S);
  _v15AstrakhanNorm.repeat.set(4, 3);
  return _v15AstrakhanNorm;
}

function getV15BeardMaps(isSaltPepper = true) {
  const key = isSaltPepper ? 'sp' : 'dark';
  if (!_v15BeardMaps) _v15BeardMaps = {};
  if (_v15BeardMaps[key]) return _v15BeardMaps[key];

  const S = 512;
  const cvCol = document.createElement('canvas');
  cvCol.width = S;
  cvCol.height = S;
  const ctxC = cvCol.getContext('2d');
  const cvH = document.createElement('canvas');
  cvH.width = S;
  cvH.height = S;
  const ctxH = cvH.getContext('2d');
  const rng = mulberry32(isSaltPepper ? 5103 : 5109);

  ctxC.fillStyle = isSaltPepper ? '#3e3a37' : '#1b1613';
  ctxC.fillRect(0, 0, S, S);
  ctxH.fillStyle = '#787878';
  ctxH.fillRect(0, 0, S, S);

  for (let i = 0; i < 4800; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const len = 14 + rng() * 22;
    const silver = isSaltPepper && rng() < 0.42;
    const lum = silver ? Math.round(122 + rng() * 46) : Math.round(34 + rng() * 26);
    ctxC.strokeStyle = `rgba(${lum},${Math.round(lum * 0.97)},${Math.round(lum * 0.94)},0.68)`;
    ctxC.lineWidth = silver ? 1.15 : 1.35;
    ctxC.beginPath();
    ctxC.moveTo(x, y);
    ctxC.lineTo(x + (rng() - 0.5) * 3.0, y + len);
    ctxC.stroke();

    const hl = Math.round(90 + rng() * 145);
    ctxH.strokeStyle = `rgba(${hl},${hl},${hl},0.65)`;
    ctxH.lineWidth = 1.2;
    ctxH.beginPath();
    ctxH.moveTo(x, y);
    ctxH.lineTo(x + (rng() - 0.5) * 2.0, y + len);
    ctxH.stroke();
  }

  const colTex = new THREE.CanvasTexture(cvCol);
  colTex.wrapS = colTex.wrapT = THREE.RepeatWrapping;
  colTex.colorSpace = THREE.SRGBColorSpace;
  const normTex = buildNormalFromCanvas(cvH, 1.65, S);
  normTex.repeat.set(1.8, 1.8);
  colTex.repeat.set(1.8, 1.8);
  _v15BeardMaps[key] = { colTex, normTex };
  return _v15BeardMaps[key];
}

function getV15ZariDupattaTexture() {
  if (_v15ZariBorderTex) return _v15ZariBorderTex;
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#6f0b1b';
  ctx.fillRect(0, 0, S, S);
  // Gold zari embroidered border & subtle motifs
  ctx.fillStyle = '#e6b44c';
  ctx.fillRect(0, S - 26, S, 20);
  ctx.fillRect(0, 6, S, 10);
  ctx.fillStyle = '#ffd97d';
  for (let x = 8; x < S; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, S - 28);
    ctx.lineTo(x + 8, S - 40);
    ctx.lineTo(x + 16, S - 28);
    ctx.closePath();
    ctx.fill();
  }
  const rng = mulberry32(8831);
  for (let i = 0; i < 95; i++) {
    ctx.fillStyle = 'rgba(255, 214, 112, 0.78)';
    ctx.beginPath();
    ctx.arc(rng() * S, 28 + rng() * (S - 68), 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _v15ZariBorderTex = tex;
  return tex;
}

function buildKarakuliJinnahTopiV15(hairHex = '#565c66') {
  // Exact Head-local frame: +rotation.x tilts +Y crown FORWARD (+Z) onto forehead!
  const grp = new THREE.Group();
  const rings = 16;
  const segs = 40;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const y = THREE.MathUtils.lerp(0.104, 0.220, Math.pow(v, 0.85));
    const crownClose = v > 0.88 ? Math.max(0.0, 1.0 - (v - 0.88) / 0.12) : 1.0;
    const taper = (1.0 - 0.19 * Math.pow(v, 1.25)) * crownClose;
    const rx = 0.106 * taper;
    const rz = 0.136 * taper;
    const zCenter = 0.016 - v * 0.006;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const th = u * Math.PI * 2.0;
      const boatCrease = 1.0 - 0.08 * Math.pow(Math.abs(Math.cos(th)), 6.0) * v;
      const x = Math.sin(th) * rx * boatCrease;
      const z = zCenter + Math.cos(th) * rz;
      pos.push(x, y, z);
      uvs.push(u * 2.5, v * 1.5);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const capMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1f1c1a'),
    normalMap: getV15AstrakhanNormal(),
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.84,
    metalness: 0.02,
    sheen: 0.34,
    sheenColor: new THREE.Color('#9ca3af'),
  });
  const capMesh = new THREE.Mesh(geo, capMat);
  capMesh.castShadow = true;
  capMesh.receiveShadow = true;
  capMesh.position.set(0, -0.004, 0.004);
  capMesh.rotation.x = 0.15;
  grp.add(capMesh);

  // Clean groomed silver/charcoal hair cap underneath the Jinnah Topi (covers temples, sides & nape seamlessly!)
  const underHair = buildYouthShortHairCapV15(hairHex);
  grp.add(underHair);
  return grp;
}

function buildYouthShortHairCapV15(hairColorHex = '#171311') {
  // Clean sculpted hair cap derived from skull crown (`Head`-local eyes are at y=0.087, brow at y=0.108 -> keep front y >= 0.124!)
  const geo = new THREE.SphereGeometry(0.099, 32, 24);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    x *= 0.96;
    z = z * 1.15 + 0.006;
    y = y * 0.90 + 0.118;
    // Carve face opening cleanly above eyebrows (when z > 0.012, lift bottom edge to y = 0.126!)
    if (z > 0.012 && Math.abs(x) < 0.085) {
      const frontBlend = THREE.MathUtils.smoothstep(z, 0.012, 0.062) * (1.0 - Math.pow(Math.abs(x) / 0.087, 2.0));
      const minFrontY = THREE.MathUtils.lerp(0.048, 0.128, frontBlend);
      if (y < minFrontY) {
        y = minFrontY;
        z *= 0.95;
      }
    }
    if (y < 0.036) y = 0.036;
    const wave = 0.0016 * Math.sin(x * 80.0 + z * 55.0);
    pos.setXYZ(i, x + wave, y + wave * 0.5, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const { normTex } = getV15BeardMaps(false);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hairColorHex),
    normalMap: normTex,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.74,
    metalness: 0.02,
    sheen: 0.28,
    sheenColor: new THREE.Color('#64748b'),
  });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildRoyalPagriTurbanV15() {
  const grp = new THREE.Group();
  const clothNorm = getClothNormalMap();
  const maroonMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#6b0f1e'),
    roughness: 0.62,
    metalness: 0.04,
    sheen: 0.78,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color('#ffb703'),
    normalMap: clothNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const goldBandMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dfb048'),
    roughness: 0.24,
    metalness: 0.88,
    clearcoat: 0.35,
  });

  for (let i = 0; i < 5; i++) {
    const u = i / 4;
    const tor = new THREE.Mesh(new THREE.TorusGeometry(0.089 + Math.sin(u * Math.PI) * 0.014, 0.020, 14, 36), maroonMat);
    tor.rotation.x = Math.PI * 0.5 + (i % 2 === 0 ? 0.02 : -0.02);
    tor.rotation.y = (i - 2) * 0.05;
    tor.scale.set(1.0, 1.18, 0.95);
    tor.position.set(0.0, 0.142 + i * 0.019, 0.008);
    tor.castShadow = true;
    grp.add(tor);
  }
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.086, 24, 16), maroonMat);
  crown.scale.set(0.96, 0.62, 1.12);
  crown.position.set(0.0, 0.214, 0.008);
  grp.add(crown);

  // Diagonal 24K zari band + kalgi brooch at forehead crest
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.007, 10, 32), goldBandMat);
  band.rotation.x = Math.PI * 0.5 + 0.08;
  band.rotation.y = 0.22;
  band.scale.set(0.98, 1.16, 1.0);
  band.position.set(0.0, 0.166, 0.010);
  grp.add(band);

  const kalgi = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 1), goldBandMat);
  kalgi.scale.set(0.85, 1.45, 0.55);
  kalgi.position.set(0.0, 0.168, 0.118);
  grp.add(kalgi);
  return grp;
}

function buildGoldSpectaclesV15() {
  // Exact Head-local eyes: (±0.030, +0.087, +0.091), nose bridge z=+0.112
  const grp = new THREE.Group();
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d8b058'),
    metalness: 0.92,
    roughness: 0.20,
    clearcoat: 0.4,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfe4ff'),
    metalness: 0.0,
    roughness: 0.42,
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
  });
  for (const sx of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0195, 0.0017, 10, 28), goldMat);
    rim.scale.set(1.12, 0.92, 1.0);
    rim.position.set(sx * 0.0315, 0.0865, 0.106);
    grp.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0185, 24), lensMat);
    lens.scale.set(1.12, 0.92, 1.0);
    lens.position.set(sx * 0.0315, 0.0865, 0.1065);
    grp.add(lens);

    // Temple arm back to ear
    const temple = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0011, 0.105, 8), goldMat);
    temple.rotation.x = Math.PI * 0.5;
    temple.position.set(sx * 0.054, 0.088, 0.054);
    grp.add(temple);
  }
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.010, 0.0016, 8, 16, Math.PI), goldMat);
  bridge.position.set(0.0, 0.089, 0.108);
  grp.add(bridge);
  return grp;
}

function buildTopologyConformingScalpHairSkinnedMesh(headMesh, isSaltPepper = true, hairColorHex = '#2a2d34') {
  const srcGeo = headMesh.geometry;
  const posAttr = srcGeo.getAttribute('position');
  const nrmAttr = srcGeo.getAttribute('normal');
  const jntAttr = srcGeo.getAttribute('skinIndex');
  const wgtAttr = srcGeo.getAttribute('skinWeight');
  const idxAttr = srcGeo.getIndex();
  if (!posAttr || !idxAttr) return null;

  // Bind-pose landmarks of Actor_Head: eyes y=1.726, brow y=1.745, crown y=1.833, ears x=±0.088 y=1.67..1.72
  const vCount = posAttr.count;
  const inScalp = new Uint8Array(vCount);
  const hairlineCurveY = (ax) => {
    const templePeak = isSaltPepper ? 0.011 * Math.exp(-Math.pow((ax - 0.045) / 0.020, 2.0)) : 0.004 * Math.exp(-Math.pow((ax - 0.045) / 0.022, 2.0));
    return (isSaltPepper ? 1.766 : 1.756) + templePeak;
  };

  for (let i = 0; i < vCount; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const ax = Math.abs(x);

    const isEar = ax > 0.079 && y < 1.726 && z > -0.032 && z < 0.035;
    if (isEar) continue;

    // Include slightly lower forehead buffer (`-0.024m`) so the fragment shader clips a 100% smooth sub-pixel curve!
    const frontHairlineY = hairlineCurveY(ax) - 0.024;
    const isTopCrown = y >= frontHairlineY;
    const isSideTemple = z <= 0.055 && z >= -0.020 && ax >= 0.056 && y >= 1.694;
    const isBackSkull = z < 0.005 && y >= 1.624 && (z < -0.022 || ax >= 0.048 || y >= 1.720);

    if (isTopCrown || isSideTemple || isBackSkull) {
      inScalp[i] = 1;
    }
  }

  const remap = new Int32Array(vCount).fill(-1);
  const outPos = [];
  const outBind = [];
  const outNrm = [];
  const outUv = [];
  const outJnt = [];
  const outWgt = [];
  const outIdx = [];

  function ensureVert(vi) {
    if (remap[vi] >= 0) return remap[vi];
    const ni = outPos.length / 3;
    remap[vi] = ni;
    const px = posAttr.getX(vi);
    const py = posAttr.getY(vi);
    const pz = posAttr.getZ(vi);
    const nx = nrmAttr.getX(vi);
    const ny = nrmAttr.getY(vi);
    const nz = nrmAttr.getZ(vi);
    const distAboveHairline = THREE.MathUtils.clamp((py - hairlineCurveY(Math.abs(px))) / 0.020, 0.0, 1.0);
    const crownFactor = THREE.MathUtils.clamp((py - 1.72) / 0.11, 0.0, 1.0);
    const thick = 0.0014 + distAboveHairline * (0.0020 + crownFactor * 0.0032);
    const crownLift = crownFactor * 0.0042 * distAboveHairline;
    outPos.push(px + nx * thick, py + ny * thick + crownLift, pz + nz * thick);
    outBind.push(px, py, pz);
    outNrm.push(nx, ny, nz);
    outUv.push(px * 5.0 + 0.5, (pz + 0.12) * 5.0);
    outJnt.push(jntAttr.getX(vi), jntAttr.getY(vi), jntAttr.getZ(vi), jntAttr.getW(vi));
    outWgt.push(wgtAttr.getX(vi), wgtAttr.getY(vi), wgtAttr.getZ(vi), wgtAttr.getW(vi));
    return ni;
  }

  for (let t = 0; t < idxAttr.count; t += 3) {
    const a = idxAttr.getX(t);
    const b = idxAttr.getX(t + 1);
    const c = idxAttr.getX(t + 2);
    if (inScalp[a] && inScalp[b] && inScalp[c]) {
      outIdx.push(ensureVert(a), ensureVert(b), ensureVert(c));
    }
  }
  if (outIdx.length === 0) return null;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  geo.setAttribute('aBindScalp', new THREE.Float32BufferAttribute(outBind, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outJnt, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(outWgt, 4));
  geo.setIndex(outIdx);
  geo.computeVertexNormals();

  const { colTex, normTex } = getV15BeardMaps(isSaltPepper);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isSaltPepper ? '#eef2f7' : hairColorHex),
    map: isSaltPepper ? colTex : null,
    normalMap: normTex,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.72,
    metalness: 0.04,
  });
  const baseHairY = isSaltPepper ? 1.766 : 1.756;
  const peakAmp = isSaltPepper ? 0.012 : 0.005;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aBindScalp;\nvarying vec3 vBindScalp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBindScalp = aBindScalp;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBindScalp;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float axH = abs(vBindScalp.x);
        float templeRecess = ${peakAmp.toFixed(4)} * exp(-pow((axH - 0.044) / 0.019, 2.0));
        float hairlineY = ${baseHairY.toFixed(4)} + templeRecess + 0.0012 * sin(vBindScalp.x * 260.0);
        if (vBindScalp.z > 0.016 && axH < 0.062 && vBindScalp.y < hairlineY) discard;`
      );
  };
  mat.customProgramCacheKey = () => `v15-scalp-hair-${isSaltPepper ? 'sp' : 'dk'}`;

  const sm = new THREE.SkinnedMesh(geo, mat);
  sm.castShadow = true;
  sm.receiveShadow = true;
  sm.frustumCulled = false;
  sm.bind(headMesh.skeleton, headMesh.bindMatrix);
  return sm;
}

function buildTopologyConformingBeardSkinnedMesh(headMesh, _headBone, isSaltPepper = true) {
  const srcGeo = headMesh.geometry;
  const posAttr = srcGeo.getAttribute('position');
  const nrmAttr = srcGeo.getAttribute('normal');
  const jntAttr = srcGeo.getAttribute('skinIndex');
  const wgtAttr = srcGeo.getAttribute('skinWeight');
  const idxAttr = srcGeo.getIndex();
  if (!posAttr || !idxAttr) return null;

  // Filter directly in raw bind-pose space of Actor_Head (`y ∈ [1.5206..1.8331]`, nose tip y=1.693 z=0.147, eyes y=1.726)!
  const vCount = posAttr.count;
  const inBeard = new Uint8Array(vCount);

  for (let i = 0; i < vCount; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const ax = Math.abs(x);
    // Mouth opening/lips sit at y ∈ [1.630..1.656], ax < 0.024, z > 0.104 -> leave lips uncovered while bridging beard around mouth corners!
    const isMouthLips = y > 1.630 && y < 1.656 && ax < 0.023 && z > 0.104;
    const isChinJaw = y >= 1.548 && y <= 1.660 && z >= 0.022 && ax <= 0.080 && (y <= 1.636 || ax >= 0.023);
    const isSideburn = y > 1.630 && y <= 1.712 && ax >= 0.046 && ax <= 0.090 && z >= -0.004 && z <= 0.102;
    const isMoustache = y >= 1.655 && y <= 1.676 && ax <= 0.035 && z >= 0.098;
    if (!isMouthLips && (isChinJaw || isSideburn || isMoustache)) {
      inBeard[i] = 1;
    }
  }

  const remap = new Int32Array(vCount).fill(-1);
  const outPos = [];
  const outBind = [];
  const outNrm = [];
  const outUv = [];
  const outJnt = [];
  const outWgt = [];
  const outIdx = [];

  function ensureVert(vi) {
    if (remap[vi] >= 0) return remap[vi];
    const ni = outPos.length / 3;
    remap[vi] = ni;
    const px = posAttr.getX(vi);
    const py = posAttr.getY(vi);
    const pz = posAttr.getZ(vi);
    const nx = nrmAttr.getX(vi);
    const ny = nrmAttr.getY(vi);
    const nz = nrmAttr.getZ(vi);
    const thick = py < 1.615 ? (isSaltPepper ? 0.0042 : 0.0024) : 0.0022;
    const chinDrop = py < 1.595 && pz > 0.065 ? (isSaltPepper ? -0.0060 : -0.0015) : 0.0;
    outPos.push(px + nx * thick, py + ny * thick + chinDrop, pz + nz * thick);
    outBind.push(px, py, pz);
    outNrm.push(nx, ny, nz);
    outUv.push(px * 6.0 + 0.5, (py - 1.60) * 6.0 + 0.5);
    outJnt.push(jntAttr.getX(vi), jntAttr.getY(vi), jntAttr.getZ(vi), jntAttr.getW(vi));
    outWgt.push(wgtAttr.getX(vi), wgtAttr.getY(vi), wgtAttr.getZ(vi), wgtAttr.getW(vi));
    return ni;
  }

  for (let t = 0; t < idxAttr.count; t += 3) {
    const a = idxAttr.getX(t);
    const b = idxAttr.getX(t + 1);
    const c = idxAttr.getX(t + 2);
    if (inBeard[a] && inBeard[b] && inBeard[c]) {
      outIdx.push(ensureVert(a), ensureVert(b), ensureVert(c));
    }
  }
  if (outIdx.length === 0) return null;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  geo.setAttribute('aBindBeard', new THREE.Float32BufferAttribute(outBind, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outJnt, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(outWgt, 4));
  geo.setIndex(outIdx);
  geo.computeVertexNormals();

  const { colTex, normTex } = getV15BeardMaps(isSaltPepper);
  const mat = new THREE.MeshStandardMaterial({
    map: colTex,
    normalMap: normTex,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughness: 0.78,
    metalness: 0.02,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aBindBeard;\nvarying vec3 vBindBeard;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBindBeard = aBindBeard;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBindBeard;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float axB = abs(vBindBeard.x);
        float maxCheekY = axB < 0.031 ? 1.673 : (1.630 + smoothstep(0.028, 0.068, axB) * 0.078);
        if (vBindBeard.y > maxCheekY) discard;`
      );
  };
  mat.customProgramCacheKey = () => `v15-beard-${isSaltPepper ? 'sp' : 'dk'}`;

  const sm = new THREE.SkinnedMesh(geo, mat);
  sm.castShadow = true;
  sm.receiveShadow = true;
  sm.frustumCulled = false;
  sm.bind(headMesh.skeleton, headMesh.bindMatrix);
  return sm;
}

function buildBridalVeilAndJewelryV15() {
  const grp = new THREE.Group();
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffd166'),
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.5,
  });

  // 1. Sleek parted dark bridal hair dome + chignon bun so ZERO bald scalp is ever visible!
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#130f0e'),
    roughness: 0.52,
    metalness: 0.03,
    sheen: 0.45,
    sheenColor: new THREE.Color('#475569'),
  });
  const hairDome = new THREE.Mesh(new THREE.SphereGeometry(0.097, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hairDome.scale.set(0.96, 1.02, 1.16);
  hairDome.rotation.x = -0.22;
  hairDome.position.set(0.0, 0.106, 0.008);
  grp.add(hairDome);

  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.048, 20, 16), hairMat);
  bun.position.set(0.0, 0.068, -0.096);
  grp.add(bun);

  // 2. Maang-Tikka forehead pendant + chain along central hair parting
  const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.011, 1), goldMat);
  pendant.scale.set(0.9, 1.15, 0.45);
  pendant.position.set(0.0, 0.128, 0.116);
  grp.add(pendant);

  // 3. Gold Jhumka bell earrings on both ears
  for (const sx of [-1, 1]) {
    const jhumka = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.024, 14, 1, true), goldMat);
    jhumka.position.set(sx * 0.088, 0.032, 0.008);
    grp.add(jhumka);
  }

  // 4. Closed-Crown Crimson-Gold Zari Bridal Dupatta Veil (`ghoonghat`) draping smoothly from top of head over shoulders!
  const rings = 20;
  const segs = 36;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    // r=0 closes cleanly at crown apex (y=0.208), then hoods over head (v=0.18) and drapes down over shoulders (y=-0.28)
    const y = v < 0.16
      ? THREE.MathUtils.lerp(0.208, 0.168, v / 0.16)
      : THREE.MathUtils.lerp(0.168, -0.28, (v - 0.16) / 0.84);
    const crownRadiusScale = v < 0.16 ? Math.sin((v / 0.16) * Math.PI * 0.5) : (1.0 + Math.pow((v - 0.16) / 0.84, 1.25) * 1.55);
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const openSpan = v < 0.16 ? Math.PI : THREE.MathUtils.lerp(Math.PI * 0.92, Math.PI * 0.78, (v - 0.16) / 0.84);
      const ang = THREE.MathUtils.lerp(-openSpan, openSpan, u) + Math.PI;
      const pleat = 0.006 * Math.sin(u * Math.PI * 14.0) * Math.max(0, v - 0.15);
      const rx = (0.102 * crownRadiusScale) + pleat;
      const rz = (0.122 * (v < 0.16 ? crownRadiusScale : (1.0 + (v - 0.16) * 0.65))) + pleat;
      const x = Math.sin(ang) * rx;
      const z = Math.cos(ang) * rz + 0.014;
      pos.push(x, y, z);
      uvs.push(u * 2.0, v);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const veilGeo = new THREE.BufferGeometry();
  veilGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  veilGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  veilGeo.setIndex(idx);
  veilGeo.computeVertexNormals();

  const veilMat = new THREE.MeshPhysicalMaterial({
    map: getV15ZariDupattaTexture(),
    normalMap: getClothNormalMap(),
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.44,
    metalness: 0.08,
    sheen: 0.88,
    sheenRoughness: 0.30,
    sheenColor: new THREE.Color('#ffd166'),
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
  });
  const veil = new THREE.Mesh(veilGeo, veilMat);
  veil.castShadow = true;
  veil.receiveShadow = true;
  grp.add(veil);
  return grp;
}

function buildBridalSeatedLehengaSkirtV15(hipsBone) {
  // Richly pleated Crimson-Gold Zari Bridal Lehenga draping over seated/standing hips, lap, and shins!
  const rings = 16;
  const segs = 40;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    // In Hips-local space: snug high waist at y=+0.135, seated knees forward at z=+0.42 y=-0.04, ankles at z=+0.44 y=-0.48
    const y = THREE.MathUtils.lerp(0.135, -0.49, Math.pow(v, 1.08));
    const zFwd = Math.sin(Math.min(1.0, Math.max(0.0, (v - 0.10) * 1.75)) * Math.PI * 0.5) * 0.48;
    const rx = THREE.MathUtils.lerp(0.142, 0.42, Math.pow(v, 0.68));
    const rz = THREE.MathUtils.lerp(0.112, 0.36, Math.pow(v, 0.72));
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const th = u * Math.PI * 2.0;
      const pleat = 0.012 * Math.sin(u * Math.PI * 24.0) * v;
      const x = Math.sin(th) * (rx + pleat);
      const z = zFwd * Math.max(0.0, Math.cos(th) * 0.65 + 0.35) + Math.cos(th) * (rz + pleat);
      pos.push(x, y, z);
      uvs.push(u * 3.0, v);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    map: getV15ZariDupattaTexture(),
    normalMap: getClothNormalMap(),
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.48,
    metalness: 0.06,
    sheen: 0.85,
    sheenRoughness: 0.32,
    sheenColor: new THREE.Color('#ffd166'),
    side: THREE.DoubleSide,
  });
  const skirt = new THREE.Mesh(geo, mat);
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  hipsBone.add(skirt);
  return skirt;
}

function attachMandarinSherwaniCollarV15(neckBone, colorHex) {
  if (!neckBone) return null;
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    normalMap: getClothNormalMap(),
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.72,
    sheen: 0.35,
  });
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.072, 0.044, 28, 1, true, Math.PI * 0.12, Math.PI * 1.76),
    mat
  );
  collar.scale.set(0.96, 1.0, 1.08);
  collar.position.set(0, 0.018, 0.006);
  collar.rotation.y = Math.PI;
  collar.material.side = THREE.DoubleSide;
  collar.castShadow = true;
  neckBone.add(collar);
  return collar;
}

function morphHeadForFemaleBride(headMesh) {
  headMesh.geometry = headMesh.geometry.clone();
  const pos = headMesh.geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Bind world head y ∈ [1.52..1.83]; jaw/chin is y ∈ [1.55..1.68]
    if (y > 1.54 && y < 1.70) {
      const jawT = 1.0 - Math.abs(y - 1.61) / 0.09;
      x *= 1.0 - 0.13 * Math.max(0, jawT);
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  headMesh.geometry.computeVertexNormals();
}

function attachMarionetteWristCuffsV15(actor) {
  const cuffMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d8a63a'),
    metalness: 0.92,
    roughness: 0.22,
    clearcoat: 0.45,
  });
  const cuffs = {};
  for (const side of ['Left', 'Right']) {
    const handBone = actor.bones[`${side}Hand`];
    if (!handBone) continue;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0065, 10, 24), cuffMat);
    cuff.rotation.x = Math.PI * 0.5;
    cuff.position.set(0, -0.015, 0);
    cuff.castShadow = true;
    handBone.add(cuff);
    cuffs[side.toLowerCase()] = cuff;
  }
  return cuffs;
}

function buildDrapedPashminaShoulderShawlV15(spineBone) {
  // Smooth draped Pashmina shawl wrapping around upper back & shoulders (zero pectoral chest bulge!)
  const clothNorm = getClothNormalMap();
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#4a3326'),
    normalMap: clothNorm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.84,
    metalness: 0.02,
    sheen: 0.55,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#b08d74'),
    side: THREE.DoubleSide,
  });
  const rings = 14;
  const segs = 28;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const y = THREE.MathUtils.lerp(0.16, -0.24, v);
    const rx = THREE.MathUtils.lerp(0.19, 0.26, Math.sin(v * Math.PI * 0.75));
    const rz = THREE.MathUtils.lerp(0.13, 0.17, v);
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const th = u * Math.PI * 2.0;
      const fold = 0.006 * Math.sin(u * Math.PI * 12.0) * v;
      pos.push(Math.sin(th) * (rx + fold), y, Math.cos(th) * (rz + fold) + 0.01);
      uvs.push(u * 2.0, v);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  spineBone.add(mesh);
  return mesh;
}

/**
 * Loads & tailors a Substance-Painter normal-mapped V15.0 South Asian character (`elder`, `groom`, `bride`, `child`, `phantom`, `mourner`).
 */
export async function loadV15PrestigeDesiActor(
  glbUrl,
  preset = 'elder',
  {
    heightM = 1.72,
    withShawl = false,
    withSpectacles = false,
    withPuppetCuffs = false,
  } = {}
) {
  const [{ GLTFLoader }, SkeletonUtils] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/utils/SkeletonUtils.js'),
  ]);
  if (!_v15GlbPromiseCache.has(glbUrl)) {
    const loader = new GLTFLoader();
    _v15GlbPromiseCache.set(glbUrl, loader.loadAsync(glbUrl));
  }
  const srcGltf = await _v15GlbPromiseCache.get(glbUrl);
  const root = SkeletonUtils.clone(srcGltf.scene);

  const bones = {};
  const restQuats = {};
  const restPos = {};
  const meshes = {};

  root.traverse((o) => {
    if (o.isBone) {
      const clean = o.name.replace(/^mixamorig:?/, '');
      bones[clean] = o;
      restQuats[clean] = o.quaternion.clone();
      restPos[clean] = o.position.clone();
    }
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      meshes[o.name] = o;
    }
  });

  // Base bind height of actor_desi_rig_v15 is 1.833m crown (1.86m with headwear)
  const scaleY = heightM / 1.835;
  const widthFactor = preset === 'bride' ? 0.89 : (preset === 'child' ? 0.94 : 1.0);
  root.scale.set(scaleY * widthFactor, scaleY, scaleY * widthFactor);

  const PALETTES = {
    elder: {
      skin: '#c89b7b',
      coat: '#d9cfbe',
      shirt: '#e3dacb',
      waistcoat: '#362318',
      trousers: '#d4cab8',
      shoes: '#221610',
      buttons: '#b88b3a',
      hair: '#686b72',
      showWaistcoat: true,
      coatRough: 0.82,
      wcRough: 0.76,
    },
    groom: {
      skin: '#ce9f7e',
      coat: '#e6dcc6',
      shirt: '#efe7d6',
      waistcoat: '#630d1c',
      trousers: '#e2d7c1',
      shoes: '#3a1812',
      buttons: '#ffd166',
      hair: '#1a1614',
      showWaistcoat: true,
      coatRough: 0.48,
      wcRough: 0.52,
    },
    bride: {
      skin: '#d6a686',
      coat: '#7a0c1e',
      shirt: '#8f1126',
      waistcoat: '#9e142b',
      trousers: '#6e0a1a',
      shoes: '#8c6224',
      buttons: '#ffd166',
      hair: '#161210',
      showWaistcoat: true,
      coatRough: 0.46,
      wcRough: 0.42,
    },
    child: {
      skin: '#cfa180',
      coat: '#b8cde2',
      shirt: '#d6e4f2',
      waistcoat: '#1e2c42',
      trousers: '#1a2436',
      shoes: '#181a1f',
      buttons: '#cbd5e1',
      hair: '#181412',
      showWaistcoat: false,
      coatRough: 0.72,
      wcRough: 0.72,
    },
    phantom: {
      // Iconic Faceless Smoked-Obsidian Chiaroscuro "Log" Judgment Archetype!
      skin: '#1b202b',
      coat: '#11151e',
      shirt: '#171c28',
      waistcoat: '#0d1018',
      trousers: '#0f131b',
      shoes: '#090b10',
      buttons: '#475569',
      hair: '#0d1017',
      showWaistcoat: true,
      coatRough: 0.58,
      wcRough: 0.52,
      faceless: true,
    },
    mourner: {
      skin: '#b5896b',
      coat: '#cbc4b8',
      shirt: '#d4cec2',
      waistcoat: '#272b34',
      trousers: '#c4bdb0',
      shoes: '#1b1816',
      buttons: '#64748b',
      hair: '#2b2d33',
      showWaistcoat: true,
      coatRough: 0.84,
      wcRough: 0.78,
    },
  };
  const pal = PALETTES[preset] || PALETTES.elder;
  const clothNorm = getClothNormalMap();

  function upgradeMeshPBR(meshObj, {
    colorHex,
    roughness = 0.72,
    metalness = 0.02,
    sheen = 0.25,
    sheenColor = '#f1e8dc',
    clearcoat = 0.0,
    keepBaseMap = true,
    extraNormal = null,
  }) {
    if (!meshObj) return;
    const oldM = Array.isArray(meshObj.material) ? meshObj.material[0] : meshObj.material;
    const map = keepBaseMap && oldM && oldM.map ? oldM.map : null;
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = (oldM && oldM.normalMap) || extraNormal || null;
    const roughnessMap = (oldM && oldM.roughnessMap) || null;
    meshObj.material = clearcoat > 0.05
      ? new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(colorHex),
          map,
          normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap,
          roughness,
          metalness,
          sheen,
          sheenRoughness: 0.55,
          sheenColor: new THREE.Color(sheenColor),
          clearcoat,
          clearcoatRoughness: 0.25,
        })
      : new THREE.MeshStandardMaterial({
          color: new THREE.Color(colorHex),
          map,
          normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap,
          roughness,
          metalness,
        });
  }

  // 1. Skin (`Actor_Head` & `Actor_Body`)
  const isFaceless = !!pal.faceless;
  for (const mName of ['Actor_Head', 'Actor_Body']) {
    if (meshes[mName]) {
      upgradeMeshPBR(meshes[mName], {
        colorHex: pal.skin,
        roughness: isFaceless ? 0.36 : 0.54,
        metalness: isFaceless ? 0.22 : 0.0,
        sheen: isFaceless ? 0.08 : 0.24,
        sheenColor: isFaceless ? '#64748b' : '#eba586',
        clearcoat: isFaceless ? 0.38 : 0.05,
        keepBaseMap: !isFaceless,
      });
    }
  }

  // 2. Eyes & Teeth
  for (const eName of ['EyeLeft', 'EyeRight']) {
    if (meshes[eName]) {
      if (isFaceless) {
        meshes[eName].visible = false;
      } else {
        const oldE = meshes[eName].material;
        if (oldE && oldE.map) oldE.map.colorSpace = THREE.SRGBColorSpace;
        meshes[eName].material = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#e8e0d8'),
          map: oldE ? oldE.map : null,
          roughness: 0.08,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.02,
        });
      }
    }
  }
  if (meshes.Wolf3D_Teeth) {
    meshes.Wolf3D_Teeth.visible = !isFaceless;
  }

  // 3. Always hide original cowboy-hat side-curls (`Actor_Hair`) — we attach full cultural headwear/hair per preset!
  if (meshes.Actor_Hair) {
    meshes.Actor_Hair.visible = false;
  }

  // 4. Tailored Substance-Painter Garments (`Actor_SherwaniCoat`, `Actor_Shirt`, `Actor_Waistcoat`, `Actor_Buttons`, `Actor_Trousers`, `Actor_Shoes`)
  const coatHex = withShawl ? '#4a3222' : pal.coat;
  upgradeMeshPBR(meshes.Actor_SherwaniCoat, {
    colorHex: coatHex,
    roughness: withShawl ? 0.86 : pal.coatRough,
    sheen: withShawl ? 0.48 : (preset === 'groom' || preset === 'bride' ? 0.65 : 0.32),
    sheenColor: withShawl ? '#c2a282' : (preset === 'groom' || preset === 'bride' ? '#ffd166' : '#f1ece1'),
    extraNormal: withShawl ? clothNorm : null,
  });
  upgradeMeshPBR(meshes.Actor_Shirt, {
    colorHex: pal.shirt,
    roughness: 0.74,
    sheen: 0.25,
  });
  if (meshes.Actor_Waistcoat) {
    meshes.Actor_Waistcoat.visible = !!pal.showWaistcoat;
    upgradeMeshPBR(meshes.Actor_Waistcoat, {
      colorHex: pal.waistcoat,
      roughness: pal.wcRough,
      sheen: 0.52,
      sheenColor: preset === 'groom' || preset === 'bride' ? '#ffd166' : '#8d7768',
    });
  }
  if (meshes.Actor_Buttons) {
    meshes.Actor_Buttons.visible = !!pal.showWaistcoat;
    meshes.Actor_Buttons.material = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pal.buttons),
      metalness: 0.88,
      roughness: 0.24,
      clearcoat: 0.35,
    });
  }
  upgradeMeshPBR(meshes.Actor_Trousers, {
    colorHex: pal.trousers,
    roughness: 0.78,
    sheen: 0.28,
  });
  if (meshes.Actor_Trousers && preset === 'bride') {
    meshes.Actor_Trousers.visible = false;
  }
  upgradeMeshPBR(meshes.Actor_Shoes, {
    colorHex: pal.shoes,
    roughness: 0.38,
    metalness: 0.08,
    clearcoat: 0.32,
    keepBaseMap: false,
  });

  // 5. Cultural Headwear, Jawline Beard, Spectacles, Bridal Dupatta & Wrist Cuffs
  let beardMesh = null;
  let headAccessory = null;
  let spectaclesGroup = null;
  let shawlMesh = null;
  let lehengaSkirt = null;
  let wristCuffs = null;

  if (bones.Neck && preset !== 'child') {
    attachMandarinSherwaniCollarV15(bones.Neck, coatHex);
  }

  if ((preset === 'elder' || preset === 'groom') && meshes.Actor_Head && bones.Head) {
    root.updateMatrixWorld(true);
    beardMesh = buildTopologyConformingBeardSkinnedMesh(meshes.Actor_Head, bones.Head, preset === 'elder');
    if (beardMesh && meshes.Actor_Head.parent) {
      meshes.Actor_Head.parent.add(beardMesh);
    }
  }

  if ((preset === 'elder' || preset === 'mourner' || preset === 'child') && meshes.Actor_Head && meshes.Actor_Head.parent) {
    root.updateMatrixWorld(true);
    headAccessory = buildTopologyConformingScalpHairSkinnedMesh(
      meshes.Actor_Head,
      preset === 'elder',
      preset === 'child' ? '#181412' : '#24272e'
    );
    if (headAccessory) {
      meshes.Actor_Head.parent.add(headAccessory);
    }
  } else if (preset === 'groom' && bones.Head) {
    headAccessory = buildRoyalPagriTurbanV15();
    bones.Head.add(headAccessory);
  } else if (preset === 'bride' && bones.Head && meshes.Actor_Head) {
    morphHeadForFemaleBride(meshes.Actor_Head);
    headAccessory = buildBridalVeilAndJewelryV15();
    bones.Head.add(headAccessory);
    if (bones.Hips) {
      lehengaSkirt = buildBridalSeatedLehengaSkirtV15(bones.Hips);
    }
  }

  if (withSpectacles && bones.Head) {
    spectaclesGroup = buildGoldSpectaclesV15();
    bones.Head.add(spectaclesGroup);
  }

  function setBoneDelta(name, rx = 0, ry = 0, rz = 0, order = 'XYZ') {
    const b = bones[name];
    if (!b || !restQuats[name]) return;
    const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, order));
    b.quaternion.copy(restQuats[name]).multiply(dq);
  }

  function resetAll() {
    for (const k of Object.keys(bones)) {
      bones[k].quaternion.copy(restQuats[k]);
      bones[k].position.copy(restPos[k]);
    }
  }

  const actor = { root, bones, restQuats, restPos, setBoneDelta, resetAll, meshes };
  if (withPuppetCuffs) {
    wristCuffs = attachMarionetteWristCuffsV15(actor);
  }

  const rig = new THREE.Group();
  rig.add(root);

  return {
    rig,
    actor,
    heightM,
    preset,
    garments: {
      beardMesh,
      headCapMesh: headAccessory,
      spectaclesGroup,
      shawlMesh,
      wristCuffs,
    },
  };
}

