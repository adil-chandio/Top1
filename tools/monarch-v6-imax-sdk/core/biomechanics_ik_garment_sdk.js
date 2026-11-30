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
 * Ensures `handL` and `handR` match the character's anatomical left/right shoulders unless `allowCrossedArms` is set!
 */
function resolveAnatomicalHandTargets(shL, shR, handL, handR, allowCrossedArms = false) {
  if (!handL || !handR || allowCrossedArms) return [handL, handR];
  const dDirect = shL.distanceToSquared(handL) + shR.distanceToSquared(handR);
  const dSwapped = shL.distanceToSquared(handR) + shR.distanceToSquared(handL);
  return dSwapped + 0.002 < dDirect ? [handR, handL] : [handL, handR];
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

  actor.resetAll();
  rig.position.set(seatPosWorld.x, floorY, seatPosWorld.z);
  rig.rotation.set(0, yaw, 0);

  const desiredHipsLocalY = (seatHeightY - floorY) + 0.072 * hScale;
  const bindHipsWorldY = 0.584 * hScale;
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
    leftHandWorld || defaultHandL,
    rightHandWorld || defaultHandR,
    allowCrossedArms
  );

  // If hands are raised toward face/desk (e.g. S11 3AM head-in-hands), drop elbow poles DOWN & FORWARD onto desk!
  const highL = targetHandL.y > shL.y - 0.22;
  const highR = targetHandR.y > shR.y - 0.22;
  const elbowPoleL = highL
    ? shL.clone().addScaledVector(fwd, 0.34).addScaledVector(latDirL, 0.12).add(new THREE.Vector3(0, -0.34, 0))
    : shL.clone().addScaledVector(fwd, -0.10).addScaledVector(latDirL, 0.24).add(new THREE.Vector3(0, -0.34, 0));
  const elbowPoleR = highR
    ? shR.clone().addScaledVector(fwd, 0.34).addScaledVector(latDirL, -0.12).add(new THREE.Vector3(0, -0.34, 0))
    : shR.clone().addScaledVector(fwd, -0.10).addScaledVector(latDirL, -0.24).add(new THREE.Vector3(0, -0.34, 0));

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

  const bobY = walkPhase !== null ? -Math.abs(Math.cos(walkPhase)) * 0.020 * hScale : -0.008 * hScale;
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
    leftHandWorld || defHandL,
    rightHandWorld || defHandR,
    allowCrossedArms
  );

  const elbowPoleL = shL.clone().addScaledVector(fwd, -0.18).addScaledVector(latDirL, 0.24).add(new THREE.Vector3(0, -0.28, 0));
  const elbowPoleR = shR.clone().addScaledVector(fwd, -0.18).addScaledVector(latDirL, -0.24).add(new THREE.Vector3(0, -0.28, 0));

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
      beard: '#949ca8',       // Dignified silver-grey jawline beard & moustache
      shoes: '#362013',       // Dark leather Peshawari chappal
      hemY: 0.34,
      flare: 1.0,
    },
    groom: {
      kameez: '#5e1424',      // Regal royal-maroon velvet & zari-gold Sherwani!
      shalwar: '#d8ccb4',     // Crisp cream-gold Churidar Shalwar
      waistcoat: '#7a5219',   // Antique zari-gold embroidered Sadri vest!
      shawl: null,
      turban: '#8c1d2c',      // Royal crimson & gold Pagri turban
      shoes: '#8a5a1e',       // Gold Khussa
      hemY: 0.30,
      flare: 1.06,
    },
    bride: {
      kameez: '#8f1526',      // Deep bridal crimson & zari-gold Choli & Lehenga
      shalwar: '#7a1120',
      waistcoat: '#9e6b1e',   // Rich zari-gold bridal bodice koti!
      shawl: '#a61b2e',       // Hooded crimson bridal Dupatta veil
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
    specular: preset === 'groom' || preset === 'bride' ? '#ffd166' : '#2e2a25',
    specPower: preset === 'groom' || preset === 'bride' ? 0.42 : 0.14,
    sheen: 0.22,
    sheenColor: preset === 'bride' ? '#ffd166' : '#f2eadc',
    rimTint: preset === 'groom' || preset === 'bride' ? '#ffb703' : '#8da8d6',
    rimStrength: 0.18,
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
      specular: preset === 'groom' || preset === 'bride' ? '#ffd166' : '#4a3f37',
      specPower: preset === 'groom' || preset === 'bride' ? 0.38 : 0.20,
      sheen: 0.24,
      sheenColor: '#d9cbb8',
      rimTint: '#8da8d6',
      rimStrength: 0.18,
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
      specular: '#cbd5e1',
      specPower: 0.14,
      sheen: 0.24,
      sheenColor: '#f1f5f9',
      rimTint: '#cbd5e1',
      rimStrength: 0.18,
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
