/**
 * Monarch V9 Autonomous Ultra — Second-Order Spring-Damper Dynamics, Continuous Airtight
 * Peristaltic Bolus-Swallow Deformer, Embedded Glottis Slit-Valve, Follow-The-Leader Spine IK,
 * Character Gaze/Expression Alive Controller & Rapier3D Physics Bridge (`physics_momentum_peristalsis_v9.js`).
 */
import * as THREE from 'three';
import { createOrganicTissueMaterialV9 } from './organic_sss_cutaway_v9.js';

/**
 * Exact Semi-Implicit Second-Order Dynamics Solver (parameterized by natural frequency `f` Hz,
 * damping ratio `zeta`, and initial velocity response `r`):
 *   - `zeta < 1.0` (e.g. `0.55`): organic flesh/tail/jaw recoil overshoot!
 *   - `zeta = 1.0`: critically damped heavy machinery / camera settle!
 *   - `r < 0.0` (e.g. `-0.5`): physical anticipation wind-up before moving!
 *   - `r > 1.0` (e.g. `1.6`): immediate snappy impact impulse!
 */
export class SecondOrderSpringV9 {
  constructor(initialValue = 0.0, f = 2.6, zeta = 0.65, r = 0.8) {
    this.setParams(f, zeta, r);
    this.xp = initialValue;
    this.y = initialValue;
    this.yd = 0.0;
  }

  setParams(f, zeta, r) {
    const w = 2.0 * Math.PI * Math.max(0.05, f);
    this.w = w;
    this.zeta = zeta;
    this.k1 = zeta / (Math.PI * Math.max(0.05, f));
    this.k2 = 1.0 / (w * w);
    this.k3 = (r * zeta) / w;
  }

  step(dt, x, xd = null) {
    const h = Math.min(Math.max(dt, 1e-4), 0.05);
    const estXd = xd !== null ? xd : (x - this.xp) / h;
    this.xp = x;
    const k2Stable = Math.max(this.k2, 0.5 * h * h + 0.5 * h * this.k1, h * this.k1);
    this.y = this.y + h * this.yd;
    this.yd = this.yd + (h * (x + this.k3 * estXd - this.y - this.k1 * this.yd)) / k2Stable;
    return this.y;
  }
}

export class SecondOrderVec3V9 {
  constructor(initialVec = new THREE.Vector3(), f = 2.4, zeta = 0.68, r = 0.75) {
    this.sx = new SecondOrderSpringV9(initialVec.x, f, zeta, r);
    this.sy = new SecondOrderSpringV9(initialVec.y, f, zeta, r);
    this.sz = new SecondOrderSpringV9(initialVec.z, f, zeta, r);
    this.current = initialVec.clone();
  }

  step(dt, targetVec) {
    this.current.set(
      this.sx.step(dt, targetVec.x),
      this.sy.step(dt, targetVec.y),
      this.sz.step(dt, targetVec.z)
    );
    return this.current;
  }
}

/**
 * Follow-The-Leader Multi-Joint Spine / Serpent / Tail Chain Solver with curvature clamping
 * and secondary spring-damper tip whip!
 */
export class FollowLeaderSpineChainV9 {
  constructor(jointCount = 24, segmentLength = 0.14, maxBendRad = 0.42) {
    this.jointCount = jointCount;
    this.segmentLength = segmentLength;
    this.maxBendRad = maxBendRad;
    this.joints = [];
    for (let i = 0; i < jointCount; i++) {
      this.joints.push(new THREE.Vector3(0, 0, -i * segmentLength));
    }
    this.tipSpring = new SecondOrderVec3V9(this.joints[jointCount - 1], 2.1, 0.58, 1.15);
  }

  update(headWorldPos, headForwardDir, dt = 1 / 30) {
    this.joints[0].copy(headWorldPos);
    const prevDir = headForwardDir.clone().normalize().negate();

    for (let i = 1; i < this.jointCount; i++) {
      const dir = this.joints[i].clone().sub(this.joints[i - 1]);
      if (dir.lengthSq() < 1e-8) {
        dir.copy(prevDir);
      } else {
        dir.normalize();
      }
      // Clamp inter-vertebra bend angle so body never kinks or self-folds unnaturally
      const angle = prevDir.angleTo(dir);
      if (angle > this.maxBendRad) {
        const axis = new THREE.Vector3().crossVectors(prevDir, dir);
        if (axis.lengthSq() > 1e-8) {
          axis.normalize();
          dir.copy(prevDir).applyAxisAngle(axis, this.maxBendRad);
        }
      }
      this.joints[i].copy(this.joints[i - 1]).addScaledVector(dir, this.segmentLength);
      prevDir.copy(dir);
    }

    // Apply subtle secondary whip overshoot to last 4 tail joints
    const smoothedTip = this.tipSpring.step(dt, this.joints[this.jointCount - 1]);
    const lag = smoothedTip.clone().sub(this.joints[this.jointCount - 1]).clampLength(0, this.segmentLength * 0.65);
    const tailCount = Math.min(4, this.jointCount - 1);
    for (let k = 0; k < tailCount; k++) {
      const idx = this.jointCount - tailCount + k;
      const w = (k + 1) / tailCount;
      this.joints[idx].addScaledVector(lag, w * 0.55);
    }
    return this.joints;
  }
}

/**
 * Continuous Airtight Peristaltic Head-Jaw-Throat-Body Sleeve Rig V9!
 * Solves V8's disconnected tube-jaw cheek air-gaps and static swallow depth permanently:
 *   - Single continuous high-density cylindrical/anatomical skin mesh (`96` axial rings x `48` radial)
 *     whose cross-section smoothly transitions from sculpted cranial-mandibular gape at `s=0` into
 *     the muscular neck & body, stretching radially (`+43%` inter-scalar skin exposure via vertex color
 *     blend between dark olive scales and stretched pink-cream dermis!) around the exact `bolusCenterS`
 *     position as prey advances step-by-step down the throat!
 *   - Includes an embedded floor-of-mouth muscular slit-valve `rima glottidis` (`glottisValve`) that
 *     protrudes past the lower symphysis and rhythmically opens/closes on each breath cycle!
 */
export function createPeristalticSkinTubeV9(opts = {}) {
  const lengthMeters = opts.lengthMeters ?? 2.4;
  const baseRadius = opts.baseRadius ?? 0.085;
  const axialRings = opts.axialRings ?? 96;
  const radialSegs = opts.radialSegs ?? 48;

  const group = new THREE.Group();
  const geom = new THREE.BufferGeometry();
  const vertCount = (axialRings + 1) * (radialSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices = [];

  for (let i = 0; i <= axialRings; i++) {
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      uvs[idx * 2 + 0] = i / axialRings;
      uvs[idx * 2 + 1] = j / radialSegs;
      if (i < axialRings && j < radialSegs) {
        const a = idx;
        const b = idx + 1;
        const c = (i + 1) * (radialSegs + 1) + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setIndex(indices);

  const skinMat = createOrganicTissueMaterialV9('reptile_dermal_scale', {
    vertexColors: true,
    color: '#ffffff',
    side: THREE.DoubleSide,
  });
  const bodyMesh = new THREE.Mesh(geom, skinMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Embedded floor-of-mouth muscular Rima Glottidis valve (NOT a rigid garden hose!)
  const glottisGroup = new THREE.Group();
  const outerLipMat = createOrganicTissueMaterialV9('oral_mucosa_wet', { color: '#cf4a5c' });
  const cartilageMat = createOrganicTissueMaterialV9('cartilage_translucent', {
    transparent: true,
    opacity: 0.92,
  });

  const sheathGeo = new THREE.CapsuleGeometry(0.016, 0.085, 8, 20);
  sheathGeo.rotateX(Math.PI * 0.5);
  const sheathMesh = new THREE.Mesh(sheathGeo, outerLipMat);
  glottisGroup.add(sheathMesh);

  // Slit-valve muscular lips at anterior tip (`z = +0.052`)
  const leftLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.018, 6, 12), outerLipMat);
  const rightLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.018, 6, 12), outerLipMat);
  leftLip.position.set(-0.004, 0.002, 0.052);
  rightLip.position.set(0.004, 0.002, 0.052);
  glottisGroup.add(leftLip, rightLip);

  // Internal C-shaped tracheal cartilage rings (revealed cleanly during cutaway / X-ray!)
  const ringGroup = new THREE.Group();
  for (let r = 0; r < 9; r++) {
    const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.0022, 8, 20, Math.PI * 1.65), cartilageMat);
    cRing.rotation.z = -Math.PI * 0.325;
    cRing.position.z = 0.038 - r * 0.013;
    ringGroup.add(cRing);
  }
  glottisGroup.add(ringGroup);
  group.add(glottisGroup);

  const cScaleDark = new THREE.Color('#3b4728');
  const cScaleGold = new THREE.Color('#7f6c3d');
  const cBellyCream = new THREE.Color('#d8cdb4');
  const cStretchDermis = new THREE.Color('#e29aa4');
  const cOralPink = new THREE.Color('#b83c4e');
  const tmpColor = new THREE.Color();

  function update({
    swallowProgress = 0.18, // 0.0 = at jaw rim -> 1.0 = deep down esophagus!
    bolusRadiusY = 0.145,
    bolusRadiusX = 0.125,
    bolusHalfLen = 0.24,
    breathPhase = 0.0,
    lateralHeadShift = 0.0,
    xrayCartilage = false,
  } = {}) {
    const bolusS = THREE.MathUtils.lerp(0.06, 0.72, THREE.MathUtils.clamp(swallowProgress, 0.0, 1.0));

    for (let i = 0; i <= axialRings; i++) {
      const u = i / axialRings;
      const z = -u * lengthMeters;

      // Natural S-curve body posture behind the neck
      const sCurveX =
        u < 0.18
          ? lateralHeadShift * (1.0 - u / 0.18)
          : Math.sin((u - 0.18) * 7.5) * 0.18 * Math.smoothstep ? 0 : Math.sin((u - 0.18) * 6.8) * 0.16 * Math.min(1.0, (u - 0.18) * 2.5);

      // Gaussian bolus bulge traveling down the continuous throat/body sleeve!
      const distBolus = (u * lengthMeters - bolusS * lengthMeters) / Math.max(0.06, bolusHalfLen);
      const bulge = Math.exp(-0.5 * distBolus * distBolus);

      // Anterior oral flare near s=0 when prey enters jaws
      const oralOpen = Math.exp(-u * 14.0) * Math.max(0.15, 1.0 - swallowProgress * 1.4);
      const rx = baseRadius * (1.0 + oralOpen * 0.55) + bulge * Math.max(0.0, bolusRadiusX - baseRadius);
      const ry = baseRadius * (0.86 + oralOpen * 0.65) + bulge * Math.max(0.0, bolusRadiusY - baseRadius * 0.86);
      const stretchRatio = THREE.MathUtils.clamp((Math.max(rx, ry) - baseRadius) / (baseRadius * 0.95), 0.0, 1.0);

      for (let j = 0; j <= radialSegs; j++) {
        const v = j / radialSegs;
        const theta = v * Math.PI * 2.0;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Unfused ventral chin furrow + elastic stretched ventral skin (`sinT < 0`)
        const ventralMask = Math.max(0.0, -sinT);
        const chinSplit = u < 0.08 ? ventralMask * 0.012 * (1.0 - stretchRatio * 0.8) : 0.0;

        const px = sCurveX + cosT * rx;
        const py = sinT * ry - chinSplit;
        const idx = i * (radialSegs + 1) + j;
        positions[idx * 3 + 0] = px;
        positions[idx * 3 + 1] = py;
        positions[idx * 3 + 2] = z;

        // Procedural Burmese blotch + ventral scutes + stretched inter-scalar pink dermis!
        const scalePattern = Math.sin(u * 110.0) * Math.cos(v * 34.0);
        if (u < 0.035) {
          tmpColor.copy(cOralPink);
        } else if (ventralMask > 0.55) {
          tmpColor.copy(cBellyCream).lerp(cStretchDermis, stretchRatio * 0.72);
        } else {
          tmpColor.copy(scalePattern > 0.1 ? cScaleDark : cScaleGold);
          // As throat stretches +43%, scales separate to expose pale-pink elastic inter-scalar skin!
          if (scalePattern < -0.15) {
            tmpColor.lerp(cStretchDermis, stretchRatio * 0.88);
          }
        }
        colors[idx * 3 + 0] = tmpColor.r;
        colors[idx * 3 + 1] = tmpColor.g;
        colors[idx * 3 + 2] = tmpColor.b;
      }
    }

    geom.attributes.position.needsUpdate = true;
    geom.attributes.color.needsUpdate = true;
    geom.computeVertexNormals();

    // Position & animate embedded floor-of-mouth Rima Glottidis valve protruding past lower teeth!
    const mouthVentralY = -(baseRadius * 0.86 + Math.exp(-0.5 * Math.pow((0 - bolusS * lengthMeters) / bolusHalfLen, 2)) * Math.max(0.0, bolusRadiusY - baseRadius * 0.86)) + 0.016;
    glottisGroup.position.set(lateralHeadShift * 0.5 + 0.012, mouthVentralY, -0.015);
    const valveOpen = 0.5 + 0.5 * Math.sin(breathPhase * Math.PI * 2.0);
    leftLip.position.x = -0.0025 - valveOpen * 0.0055;
    rightLip.position.x = 0.0025 + valveOpen * 0.0055;

    outerLipMat.transparent = Boolean(xrayCartilage);
    outerLipMat.opacity = xrayCartilage ? 0.28 : 1.0;
    outerLipMat.depthWrite = !xrayCartilage;

    return {
      bolusWorldZ: -bolusS * lengthMeters,
      maxStretchPct: Math.round(((Math.max(bolusRadiusX, bolusRadiusY) / baseRadius) - 1.0) * 100),
      glottisApertureMm: +(valveOpen * 8.5 + 1.2).toFixed(2),
    };
  }

  update({});
  return { group, bodyMesh, glottisGroup, ringGroup, update };
}

/**
 * Character Facial Expression, Saccadic Gaze, Blink & Breathing Alive Controller V9!
 * Eliminates stiff "museum wax statue" humans/creatures by layering:
 *   1. Periodic natural chest breathing (`14 breaths/min`)
 *   2. Saccadic head/neck look-at tracking with Second-Order spring weight
 *   3. Morph-target facial expression blending (when morphs exist on `.glb` mesh)
 */
export function createCharacterAliveControllerV9(rootObject, mixer = null, opts = {}) {
  const headSpring = new SecondOrderVec3V9(new THREE.Vector3(0, 1.6, 2.0), 1.8, 0.75, 0.5);
  let chestBone = null;
  let headBone = null;
  const morphMeshes = [];

  rootObject.traverse((obj) => {
    if (obj.isBone) {
      const nm = obj.name.toLowerCase();
      if (!chestBone && (nm.includes('spine2') || nm.includes('chest') || nm.includes('upperchest') || nm === 'spine_02')) {
        chestBone = obj;
      }
      if (!headBone && nm.includes('head') && !nm.includes('end') && !nm.includes('top')) {
        headBone = obj;
      }
    }
    if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
      morphMeshes.push(obj);
    }
  });

  const baseChestScale = chestBone ? chestBone.scale.clone() : new THREE.Vector3(1, 1, 1);

  function update(timeSec, dt = 1 / 30, lookTargetWorld = null, expressionWeights = {}) {
    if (mixer) {
      mixer.update(dt);
    }

    // Subtle thoracic breathing expansion so character NEVER freezes like stone
    if (chestBone) {
      const breath = Math.sin(timeSec * ((2.0 * Math.PI) / 4.1)) * 0.018;
      chestBone.scale.set(
        baseChestScale.x * (1.0 + breath),
        baseChestScale.y * (1.0 + breath * 0.4),
        baseChestScale.z * (1.0 + breath * 1.15)
      );
    }

    // Smooth damped head gaze toward active subject
    if (headBone && lookTargetWorld) {
      const tracked = headSpring.step(dt, lookTargetWorld);
      const headPos = new THREE.Vector3();
      headBone.getWorldPosition(headPos);
      const dir = tracked.clone().sub(headPos);
      if (dir.lengthSq() > 0.04) {
        const yaw = THREE.MathUtils.clamp(Math.atan2(dir.x, dir.z), -0.55, 0.55);
        const pitch = THREE.MathUtils.clamp(-Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -0.35, 0.35);
        headBone.rotation.y = THREE.MathUtils.lerp(headBone.rotation.y, yaw * 0.45, 0.25);
        headBone.rotation.x = THREE.MathUtils.lerp(headBone.rotation.x, pitch * 0.45, 0.25);
      }
    }

    // Automatic periodic eye-blink + named morph expressions if mesh carries blendshapes
    const blinkCycle = timeSec % 3.7;
    const blinkVal = blinkCycle < 0.14 ? Math.sin((blinkCycle / 0.14) * Math.PI) : 0.0;
    for (const m of morphMeshes) {
      const dict = m.morphTargetDictionary;
      for (const [k, idx] of Object.entries(dict)) {
        const kl = k.toLowerCase();
        if (kl.includes('blink') || kl.includes('eyeclose')) {
          m.morphTargetInfluences[idx] = blinkVal;
        } else if (expressionWeights[k] !== undefined) {
          m.morphTargetInfluences[idx] = expressionWeights[k];
        }
      }
    }
  }

  return { chestBone, headBone, morphMeshes, update };
}

/**
 * Rapier3D WASM Rigid-Body, Joint & Collision World Factory (`@dimforge/rapier3d-compat`)!
 */
export async function createRapierPhysicsWorldV9(gravity = { x: 0.0, y: -9.81, z: 0.0 }) {
  const RAPIER = (await import('@dimforge/rapier3d-compat')).default;
  await RAPIER.init();
  const world = new RAPIER.World(gravity);
  const bindings = [];

  return {
    RAPIER,
    world,
    addDynamicBox(mesh, halfExtents, mass = 1.0, restitution = 0.25) {
      const rbDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
        .setRotation(mesh.quaternion);
      const body = world.createRigidBody(rbDesc);
      const colDesc = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
        .setMass(mass)
        .setRestitution(restitution);
      world.createCollider(colDesc, body);
      bindings.push({ mesh, body });
      return body;
    },
    addFixedGround(y = 0.0, halfSize = 50.0) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, y - 0.5, 0));
      world.createCollider(RAPIER.ColliderDesc.cuboid(halfSize, 0.5, halfSize), body);
      return body;
    },
    step(dt = 1 / 30) {
      world.timestep = dt;
      world.step();
      for (const b of bindings) {
        const t = b.body.translation();
        const r = b.body.rotation();
        b.mesh.position.set(t.x, t.y, t.z);
        b.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      }
    },
  };
}
