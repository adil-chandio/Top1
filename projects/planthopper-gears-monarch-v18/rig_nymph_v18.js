import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { createCuticleMaterialV18, createSetaMaterialV18, createFractureChitinMaterialV18 } from './pbr_cuticle_v18.js';
import {
  createNymphCuticleMaterialV18, createCompoundEyeMaterialV18,
  createWaxPlumeMaterialV18, createLeafMaterialV18, createTrichomeMaterialV18,
} from './pbr_nymph_v18.js';

const MM = 1e-3;
const UM = 1e-6;
const ASSET_BASE = '/projects/planthopper-gears-monarch-v18/assets_v18/';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * Compatibility shim so V17 choreography (`m.uniforms.uHighlightPulse`, `uEmissive`, `uOpacity`, ...)
 * drives V18 MeshPhysicalMaterial instances without touching shader internals.
 */
function attachV17UniformShim(mat, unique = false) {
  if (mat.uniforms && mat.uniforms.__v18Shim) return mat;
  const shim = mat.userData.v18Uniforms || {};
  if (unique) {
    const pulse = { value: 0.0 };
    const emGain = { value: mat.emissiveIntensity ?? 0.0 };
    const op = { value: mat.opacity ?? 1.0 };
    const hiCol = new THREE.Vector3(1.0, 0.76, 0.37);
    const origCopy = hiCol.copy.bind(hiCol);
    hiCol.copy = (v) => { origCopy(v); if (mat.emissive) mat.emissive.setRGB(v.x, v.y, v.z); return hiCol; };
    const origSet = hiCol.set.bind(hiCol);
    hiCol.set = (x, y, z) => { origSet(x, y, z); if (mat.emissive) mat.emissive.setRGB(x, y, z); return hiCol; };
    Object.defineProperties(pulse, {
      value: {
        get: () => mat.userData._pulse ?? 0.0,
        set: (v) => {
          mat.userData._pulse = v;
          if (mat.emissive) mat.emissiveIntensity = v + (mat.userData._baseEmGain ?? 0.0);
        },
      },
    });
    Object.defineProperties(emGain, {
      value: {
        get: () => mat.userData._baseEmGain ?? (mat.emissiveIntensity ?? 0.0),
        set: (v) => {
          mat.userData._baseEmGain = v;
          if (mat.emissive) mat.emissiveIntensity = v + (mat.userData._pulse ?? 0.0);
        },
      },
    });
    Object.defineProperties(op, {
      value: { get: () => mat.opacity, set: (v) => { mat.opacity = v; mat.transparent = v < 0.999 || mat.transparent; } },
    });
    shim.uHighlightPulse = pulse;
    shim.uHighlightColor = { value: hiCol };
    shim.uEmissiveGain = emGain;
    shim.uOpacity = op;
    shim.uEmissive = { value: mat.emissive || new THREE.Color(0, 0, 0) };
    shim.uReceiveShadow = { value: 1.0 };
    shim.uMonoMix = { value: 0.0 };
    shim.__v18Shim = true;
  }
  mat.uniforms = shim;
  return mat;
}

export async function loadV18Kit(renderer) {
  const texLoader = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const loadDataTex = (name) => new Promise((resolve, reject) => {
    texLoader.load(ASSET_BASE + name, (t) => {
      t.flipY = false;
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = aniso;
      resolve(t);
    }, undefined, reject);
  });

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const hdrTex = await new RGBELoader().loadAsync(ASSET_BASE + 'studio_macro_v18.hdr');
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  const envRT = pmrem.fromEquirectangular(hdrTex);
  hdrTex.dispose();
  pmrem.dispose();

  const loader = new GLTFLoader();
  const [ormt, bentsem, curv, rig, gearGltf, nymphGltf, leafGltf, fractGltf, feaMeta, p6Meta, p6Bin] = await Promise.all([
    loadDataTex('tex_cuticle_ormt_1k.png'),
    loadDataTex('tex_cuticle_bentsem_1k.png'),
    loadDataTex('tex_cuticle_curv_1k.png'),
    fetch(ASSET_BASE + 'nymph_rig_v18.json').then((r) => r.json()),
    loader.loadAsync(ASSET_BASE + 'hero_trochanter_uv_v18.glb'),
    loader.loadAsync(ASSET_BASE + 'nymph_body_v18.glb'),
    loader.loadAsync(ASSET_BASE + 'leaf_canopy_v18.glb'),
    loader.loadAsync(ASSET_BASE + 'pillar6_fracture_v18.glb'),
    fetch(ASSET_BASE + 'pillar6_fea_v18.json').then((r) => r.json()),
    fetch(ASSET_BASE + 'pillar6_rapier_v18.json').then((r) => r.json()),
    fetch(ASSET_BASE + 'pillar6_rapier_v18.bin').then((r) => r.arrayBuffer()),
  ]);

  let srcMat = null;
  const gearGeo = {};
  gearGltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name === 'trochanter_L') srcMat = o.material;
    gearGeo[o.name] = o.geometry;
  });
  for (const t of [srcMat.map, srcMat.normalMap]) {
    if (t) { t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; }
  }
  const gearMaps = { albedo: srcMat.map, normal: srcMat.normalMap, ormt, bentsem, curv };

  const nymphGeo = {};
  const nymphMatIdx = {};
  nymphGltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    nymphGeo[o.name] = o.geometry;
    nymphMatIdx[o.name] = nymphGltf.parser.json.meshes.find((m) => m.name === o.name)?.primitives[0]?.material ?? 0;
  });
  const leafGeo = {};
  const leafMatIdx = {};
  leafGltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    leafGeo[o.name] = o.geometry;
    leafMatIdx[o.name] = leafGltf.parser.json.meshes.find((m) => m.name === o.name)?.primitives[0]?.material ?? 4;
  });
  const fractGeo = {};
  fractGltf.scene.traverse((o) => { if (o.isMesh) fractGeo[o.name] = o.geometry; });

  const p6F32 = new Float32Array(p6Bin);
  function sampleP6(simId, tSec, bodyIdx, outPos, outQuat) {
    const sim = p6Meta.sims[simId];
    if (!sim) return false;
    const nB = sim.bodies.length;
    const ff = clamp(tSec * sim.sample_rate, 0, sim.frames - 1.0001);
    const f0 = Math.floor(ff), f1 = Math.min(sim.frames - 1, f0 + 1), u = ff - f0;
    const o0 = sim.offset_floats + (f0 * nB + bodyIdx) * 7;
    const o1 = sim.offset_floats + (f1 * nB + bodyIdx) * 7;
    outPos.set(
      p6F32[o0] + (p6F32[o1] - p6F32[o0]) * u,
      p6F32[o0 + 1] + (p6F32[o1 + 1] - p6F32[o0 + 1]) * u,
      p6F32[o0 + 2] + (p6F32[o1 + 2] - p6F32[o0 + 2]) * u
    );
    const qa = new THREE.Quaternion(p6F32[o0 + 3], p6F32[o0 + 4], p6F32[o0 + 5], p6F32[o0 + 6]);
    const qb = new THREE.Quaternion(p6F32[o1 + 3], p6F32[o1 + 4], p6F32[o1 + 5], p6F32[o1 + 6]);
    outQuat.slerpQuaternions(qa, qb, u);
    return true;
  }

  const kit = {
    envTex: envRT.texture, gearMaps, gearGeo, nymphGeo, nymphMatIdx, leafGeo, leafMatIdx, fractGeo,
    rig, feaMeta, p6Meta, sampleP6, allV18Mats: new Set(),
  };

  // Shared canonical nymph/leaf/fracture materials (matching locked Pillar 2 proof!)
  const keyDir = new THREE.Vector3(0.38, -0.52, 0.76).normalize();
  const backDir = new THREE.Vector3(-0.72, 0.42, 0.55).normalize();
  kit.makeNymphMats = (unique = false, opts = {}) => {
    const nymphMat = createNymphCuticleMaterialV18({ envMapIntensity: opts.envMapIntensity ?? 0.78 });
    const eyeMat = createCompoundEyeMaterialV18();
    const waxMat = createWaxPlumeMaterialV18({ boost: 0.72 });
    for (const m of [nymphMat, waxMat]) {
      m.userData.v18Uniforms.uKeyDir.value.copy(keyDir);
      m.userData.v18Uniforms.uBackDir.value.copy(backDir);
    }
    const list = [nymphMat, eyeMat, waxMat];
    for (const m of list) {
      attachV17UniformShim(m, unique);
      kit.allV18Mats.add(m);
    }
    return { nymphMat, eyeMat, waxMat, list };
  };
  kit.sharedNymphMats = kit.makeNymphMats(false);

  kit.leafMat = createLeafMaterialV18();
  kit.trichomeMat = createTrichomeMaterialV18();
  kit.leafMat.userData.v18Uniforms.uKeyDir.value.copy(keyDir);
  kit.leafMat.userData.v18Uniforms.uBackDir.value.copy(backDir);
  for (const m of [kit.leafMat, kit.trichomeMat]) { attachV17UniformShim(m, false); kit.allV18Mats.add(m); }

  kit.fractMat = createFractureChitinMaterialV18({});
  attachV17UniformShim(kit.fractMat, false);
  kit.allV18Mats.add(kit.fractMat);

  return kit;
}

/** V18 Hero Trochanter pair (exact locked Phase-1 shading + Pillar 6 FEA uniforms). */
export function createV18GearPair(kit, { unique = true } = {}) {
  const root = new THREE.Group();
  const PITCH_R = 200 * UM;
  const pivotL = new THREE.Group(); pivotL.position.set(-PITCH_R, 0, 0);
  const pivotR = new THREE.Group(); pivotR.position.set(+PITCH_R, 0, 0);
  root.add(pivotL, pivotR);

  const cuticleL = createCuticleMaterialV18(kit.gearMaps, { mirrorX: 1.0 });
  const cuticleR = createCuticleMaterialV18(kit.gearMaps, { mirrorX: -1.0 });
  const setaMatL = createSetaMaterialV18({});
  const setaMatR = createSetaMaterialV18({});
  const nL = new THREE.Mesh(kit.gearGeo.trochanter_L, cuticleL);
  const nR = new THREE.Mesh(kit.gearGeo.trochanter_R, cuticleR);
  const sL = new THREE.Mesh(kit.gearGeo.setae_L, setaMatL);
  const sR = new THREE.Mesh(kit.gearGeo.setae_R, setaMatR);
  pivotL.add(nL, sL);
  pivotR.add(nR, sR);
  for (const m of [cuticleL, cuticleR, setaMatL, setaMatR]) {
    attachV17UniformShim(m, unique);
    kit.allV18Mats.add(m);
  }
  return { root, pivotL, pivotR, cuticleL, cuticleR, setaMatL, setaMatR, mats: [cuticleL, cuticleR, setaMatL, setaMatR] };
}

/**
 * Pillar 6 dynamic mid-flank 5th-tooth fracture on a V18 gear pair's LEFT trochanter.
 * Before snap (`tauFilm < 0`): intact cap + splinters sit flush in L-local space (restoring whole tooth).
 * At/after snap: switches to world-space Rapier 240 Hz CCD playback (time-dilated 650x bullet-time).
 */
export function attachMidflankFractureV18(kit, gearPair, worldParent) {
  const restGrp = new THREE.Group();
  gearPair.pivotL.add(restGrp);
  const flyGrp = new THREE.Group();
  worldParent.add(flyGrp);
  const chunks = kit.feaMeta.chunks;
  const restMeshes = [], flyMeshes = [];
  for (const c of chunks) {
    const mRest = new THREE.Mesh(kit.fractGeo[c.name], kit.fractMat);
    mRest.position.set(c.centroid_L_um[0] * UM, c.centroid_L_um[1] * UM, c.centroid_L_um[2] * UM);
    restGrp.add(mRest);
    restMeshes.push(mRest);
    const mFly = new THREE.Mesh(kit.fractGeo[c.name], kit.fractMat);
    mFly.visible = false;
    flyGrp.add(mFly);
    flyMeshes.push(mFly);
  }
  const tp = new THREE.Vector3(), tq = new THREE.Quaternion();
  const DILATION = 650.0; // 2.0 s film = 3.08 ms real CCD flight (~150-500 um travel)
  function update(tauFilm, { intactHold = false } = {}) {
    if (tauFilm <= 0 || intactHold) {
      restGrp.visible = true;
      for (let i = 0; i < flyMeshes.length; i++) flyMeshes[i].visible = false;
      // Splinters are flush seam fragments before break: keep cap visible, hide sub-seam splinters until snap
      for (let i = 1; i < restMeshes.length; i++) restMeshes[i].visible = true;
      return;
    }
    restGrp.visible = false;
    const tauSim = Math.min(0.014, tauFilm / DILATION); // settle on ventral cuticle shelf after ricochet
    for (let i = 0; i < flyMeshes.length; i++) {
      if (kit.sampleP6('midflank_snap', tauSim, i, tp, tq)) {
        flyMeshes[i].visible = true;
        flyMeshes[i].position.copy(tp);
        flyMeshes[i].quaternion.copy(tq);
      }
    }
  }
  return { update, restGrp, flyGrp, restMeshes, flyMeshes };
}

// --- Analytic 2-bone IK helpers (V18 Z-up mm frame) ---
const _u = new THREE.Vector3(), _b = new THREE.Vector3(), _v0 = new THREE.Vector3(), _v1 = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _ps = new THREE.Vector3();
const vH = new THREE.Vector3(), vK = new THREE.Vector3(), vA = new THREE.Vector3(), vT = new THREE.Vector3();
const bendHint = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);

function setSegmentPose(mesh, p0Rest, p1Rest, p0Now, p1Now, preRotQuat = null) {
  _v0.copy(p1Rest).sub(p0Rest).normalize();
  _v1.copy(p1Now).sub(p0Now).normalize();
  _q.setFromUnitVectors(_v0, _v1);
  if (preRotQuat) _q.premultiply(preRotQuat);
  _ps.copy(p0Rest).applyQuaternion(_q);
  mesh.position.copy(p0Now).sub(_ps).multiplyScalar(MM);
  mesh.quaternion.copy(_q);
}

function solveKnee(H, A, L1, L2, hint, outK) {
  _u.copy(A).sub(H);
  const dRaw = _u.length();
  const d = Math.min(Math.max(dRaw, Math.abs(L1 - L2) + 1e-4), L1 + L2 - 1e-4);
  _u.divideScalar(Math.max(dRaw, 1e-6));
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(L1 * L1 - a * a, 0));
  _b.copy(hint).addScaledVector(_u, -hint.dot(_u)).normalize();
  outK.copy(H).addScaledVector(_u, a).addScaledVector(_b, h);
}

/**
 * Drop-in V18 replacement for V17 `buildIssusRig`:
 *   - Converts V18 Z-up anatomy -> V17 Y-up stage via axisFix.rotation.x = -PI/2 (det = +1, no mirror!)
 *   - Places V18 tarsi (z=0) at V17 ground_y = -1.472 mm inside `root`
 *   - Exposes { root, pivots, mats, setExtension(ext, skewL), setPose({ crouch, extL, extR, timeSec }) }
 */
export function buildIssusRigV18(kit, {
  uniqueMats = false, withGears = true, tint = null, opacity = null, emissive = null, emissiveGain = 0.0,
  groundY = -1.472 * MM, scale = 1.0, waxVisible = true,
} = {}) {
  const matsSet = uniqueMats ? kit.makeNymphMats(true) : kit.sharedNymphMats;
  const { nymphMat, eyeMat, waxMat } = matsSet;
  if (tint && uniqueMats) nymphMat.color.set(tint);
  if (opacity !== null && uniqueMats) {
    for (const m of matsSet.list) { m.transparent = true; m.opacity = opacity; m.depthWrite = opacity > 0.85; }
  }
  if (emissive && uniqueMats) {
    for (const m of matsSet.list) { if (m.emissive) { m.emissive.set(emissive); m.emissiveIntensity = emissiveGain; m.userData._baseEmGain = emissiveGain; } }
  }

  const root = new THREE.Group();
  const axisFix = new THREE.Group();
  axisFix.rotation.x = -Math.PI / 2; // V18 (x, y, z_dorsal) -> V17 (x, y_up=z, z=-y)
  axisFix.scale.setScalar(scale);
  root.add(axisFix);
  const rigSpace = new THREE.Group(); // V18 Z-up meter coords; tarsi z=0 mapped to groundY
  rigSpace.position.z = groundY / scale;
  axisFix.add(rigSpace);

  const bodyGroup = new THREE.Group();
  rigSpace.add(bodyGroup);
  const meshes = {};
  const legNodeNames = new Set();
  for (const leg of kit.rig.legs) for (const s of leg.segments) legNodeNames.add(s.node);

  const mats = {};
  for (const [name, geo] of Object.entries(kit.nymphGeo)) {
    if (!waxVisible && name === 'wax_plume') continue;
    const mi = kit.nymphMatIdx[name];
    const mat = mi === 1 ? eyeMat : (mi === 3 ? waxMat : nymphMat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    meshes[name] = mesh;
    mats[name] = mat;
    if (!legNodeNames.has(name)) bodyGroup.add(mesh);
  }

  let gears = null;
  const gearQuat0 = new THREE.Quaternion();
  const _qBow = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
  if (withGears) {
    gears = createV18GearPair(kit, { unique: uniqueMats });
    gears.root.position.set(...kit.rig.gear_mount.translation_m);
    gearQuat0.set(...kit.rig.gear_mount.rotation_quat_xyzw);
    gears.root.quaternion.copy(gearQuat0);
    bodyGroup.add(gears.root);
    mats.gear_L = gears.cuticleL; mats.gear_R = gears.cuticleR;
  }

  // Resilin pleural-arch energy pads (warm amber glow on preload)
  const resilinMat = new THREE.MeshPhysicalMaterial({
    color: '#d87c28', roughness: 0.28, metalness: 0.0,
    emissive: new THREE.Color('#ff7a18'), emissiveIntensity: 0.0, clearcoat: 0.3,
  });
  attachV17UniformShim(resilinMat, uniqueMats);
  const resilinPads = [];
  for (const sgn of [1, -1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.055 * MM, 14, 10), resilinMat);
    pad.scale.set(1.4, 0.75, 0.65);
    pad.position.set(0.30 * MM, sgn * 0.31 * MM, 0.42 * MM);
    bodyGroup.add(pad);
    resilinPads.push(pad);
  }

  const legRigs = [];
  for (const leg of kit.rig.legs) {
    const [fem, tib, tar] = leg.segments;
    const H0 = new THREE.Vector3(...fem.pivot_mm);
    const K0 = new THREE.Vector3(...tib.pivot_mm);
    const A0 = new THREE.Vector3(...tar.pivot_mm);
    const T0 = new THREE.Vector3(...tar.distal_mm);
    rigSpace.add(meshes[fem.node], meshes[tib.node], meshes[tar.node]);
    legRigs.push({
      side: leg.side, kind: leg.kind, sgn: leg.side === 'L' ? 1 : -1,
      H0, K0, A0, T0,
      L1: H0.distanceTo(K0), L2: K0.distanceTo(A0),
      femMesh: meshes[fem.node], tibMesh: meshes[tib.node], tarMesh: meshes[tar.node],
      bend0: K0.clone().sub(H0.clone().add(A0).multiplyScalar(0.5)).normalize(),
      cockedBend: new THREE.Vector3(-0.42, (leg.side === 'L' ? 1 : -1) * 0.52, 0.74).normalize(),
    });
  }

  let lastPose = { crouch: 0.0, extL: 0.0, extR: 0.0, timeSec: 0.0 };
  function setPose({ crouch = 0.0, extL = 0.0, extR = 0.0, timeSec = 0.0 } = {}) {
    lastPose = { crouch, extL, extR, timeSec };
    const eMean = 0.5 * (clamp(extL, 0, 1) + clamp(extR, 0, 1));
    const loadRelease = 1.0 - smoothstep(0.0, 0.28, eMean);
    const cEff = crouch * loadRelease;
    const breathe = Math.sin(timeSec * 2.1) * 0.004 * (1.0 - eMean);
    const dip = -0.062 * cEff;

    // Guilbert 2025 Fig. 6: thorax elastically bows around STATIONARY gear contact during preload/release!
    const bow = Math.sin(Math.PI * clamp(eMean / 0.55, 0.0, 1.0)) * 0.065;
    bodyGroup.position.set(0, 0, (dip + 0.018 * eMean) * MM);
    bodyGroup.rotation.set(0, 0.018 * cEff + bow, 0);
    if (gears) {
      // Counter-shift gear mount so mesh contact stays pinned while thorax/coxa bows around it
      const gm = kit.rig.gear_mount.translation_m;
      gears.root.position.set(gm[0], gm[1], gm[2] - (0.018 * cEff + 0.010 * eMean) * MM);
      _qBow.setFromAxisAngle(yAxis, -bow);
      gears.root.quaternion.copy(gearQuat0).premultiply(_qBow);
      const roll = THREE.MathUtils.degToRad(13.5 * cEff + 48.0 * eMean);
      gears.pivotL.rotation.z = roll;
      gears.pivotR.rotation.z = -roll;
    }
    if (meshes.body) meshes.body.scale.set(1.0, 1.0, 1.0 + breathe - 0.008 * cEff);

    resilinMat.emissiveIntensity = 0.65 * cEff * loadRelease + 0.85 * Math.sin(Math.PI * clamp(eMean / 0.25, 0, 1)) * (eMean < 0.25 ? 1 : 0);
    for (const pad of resilinPads) pad.scale.set(1.4 - 0.22 * cEff, 0.75, 0.65 + 0.18 * cEff);

    for (const lr of legRigs) {
      const e = lr.side === 'L' ? clamp(extL, 0, 1) : clamp(extR, 0, 1);
      vH.copy(lr.H0); vH.z += dip + 0.018 * eMean;
      vA.copy(lr.A0);
      vT.copy(lr.T0);
      _qr.identity();
      if (lr.kind === 'hind') {
        // 1. Crouch step-in BEFORE loading (zero foot slide while planted)
        vA.x += 0.16 * cEff; vA.y -= lr.sgn * 0.20 * cEff;
        vT.x += 0.16 * cEff; vT.y -= lr.sgn * 0.20 * cEff;
        // 2. Catapult extension: tarsus pushes down-back along leaf, then releases grip after ~70% stroke
        const push = smoothstep(0.0, 0.72, e);
        const lift = smoothstep(0.68, 1.0, e);
        vA.x -= 0.34 * push; vA.z -= 0.05 * push; vA.z += 0.22 * lift;
        vT.x -= 0.34 * push; vT.z -= 0.05 * push; vT.z += 0.30 * lift;
        const femRoll = -lr.sgn * THREE.MathUtils.degToRad(13.5 * cEff + 48.0 * e);
        _qr.setFromAxisAngle(zAxis, femRoll);
        bendHint.copy(lr.bend0).lerp(lr.cockedBend, cEff * 0.85).lerp(new THREE.Vector3(-0.85, lr.sgn * 0.25, -0.30).normalize(), e * 0.7).applyQuaternion(_qr).normalize();
      } else {
        vA.y -= lr.sgn * 0.05 * cEff;
        vT.y -= lr.sgn * 0.05 * cEff;
        const liftFM = smoothstep(0.15, 0.65, eMean);
        vA.x -= 0.14 * liftFM; vA.z += 0.28 * liftFM;
        vT.x -= 0.22 * liftFM; vT.z += 0.38 * liftFM;
        bendHint.copy(lr.bend0);
      }
      solveKnee(vH, vA, lr.L1, lr.L2, bendHint, vK);
      setSegmentPose(lr.femMesh, lr.H0, lr.K0, vH, vK, lr.kind === 'hind' ? _qr : null);
      setSegmentPose(lr.tibMesh, lr.K0, lr.A0, vK, vA);
      setSegmentPose(lr.tarMesh, lr.A0, lr.T0, vA, vT);
    }
  }

  // V17 contract: extension01 <= 0 = cocked preload; (0..1] = catapult extension
  function setExtension(extension01, skewLeft01 = null) {
    const eR = extension01;
    const eL = skewLeft01 === null ? extension01 : skewLeft01;
    if (eR <= 0 && eL <= 0) {
      const c = clamp(0.32 + Math.max(-eR, -eL) * 7.5, 0.0, 1.0);
      setPose({ crouch: c, extL: 0, extR: 0, timeSec: lastPose.timeSec });
    } else {
      setPose({ crouch: 0.85 * (1 - clamp(Math.max(eR, eL) * 3, 0, 1)), extL: eL, extR: eR, timeSec: lastPose.timeSec });
    }
  }

  setPose({ crouch: 0.32, extL: 0, extR: 0, timeSec: 0 });
  // Expose pivots shim in case external inspectors probe hind pivots
  const pivots = gears ? { L: { femurPivot: gears.pivotL }, R: { femurPivot: gears.pivotR } } : {};
  return { root, axisFix, rigSpace, bodyGroup, meshes, pivots, mats, gears, resilinMat, setExtension, setPose, getPose: () => lastPose };
}

/** V18 Rubus leaf + dappled canopy dome + bokeh understorey leaves in V17 Y-up canopy coordinates. */
export function createV18CanopySet(kit, leafWorldY = -1.352 * MM) {
  const grp = new THREE.Group();
  const leafRoot = new THREE.Group();
  leafRoot.rotation.x = -Math.PI / 2;
  leafRoot.position.set(0, leafWorldY, 0);
  // Enlarge blade laterally/longitudinally slightly (1.35x) so wide S03/S27 5mm-ruler framing sits on real leaf
  leafRoot.scale.set(1.35, 1.35, 1.0);
  for (const [name, geo] of Object.entries(kit.leafGeo)) {
    const mat = kit.leafMatIdx[name] === 4 ? kit.leafMat : kit.trichomeMat;
    leafRoot.add(new THREE.Mesh(geo, mat));
  }
  grp.add(leafRoot);

  const canopyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uSem: { value: 0.0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform float uSem;
      float h3(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float n3(vec3 p){ vec3 i=floor(p),f=fract(p); vec3 u=f*f*(3.0-2.0*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),u.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),u.x),u.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),u.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),u.x),u.y),u.z); }
      void main(){
        float up = vDir.y * 0.35 + 0.65;
        float dap = n3(vDir*5.5)*0.6 + n3(vDir*12.0)*0.4;
        float gap = smoothstep(0.54, 0.80, dap);
        vec3 base = mix(vec3(0.014,0.022,0.009), vec3(0.036,0.052,0.018), up);
        vec3 lit = vec3(0.16,0.19,0.065) * gap;
        gl_FragColor = vec4(mix(base + lit, vec3(0.0), uSem), 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.09, 40, 28), canopyMat);
  grp.add(dome);

  const bgGroup = new THREE.Group();
  const bgSpecs = [
    { p: [-9, -3.5, -7], s: [16, 10], r: [0.35, 0.2, 0.4], c: '#243517' },
    { p: [8, -2.5, -10], s: [15, 9], r: [0.25, -0.5, -0.6], c: '#1a2a10' },
    { p: [-4, 6.5, -14], s: [18, 11], r: [-0.4, 0.3, 1.2], c: '#2b3b1a' },
    { p: [3, -1.5, -22], s: [30, 20], r: [0.1, 0.0, 0.2], c: '#131d0c' },
  ];
  for (const b of bgSpecs) {
    const m = new THREE.MeshStandardMaterial({ color: b.c, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(b.s[0] * MM, b.s[1] * MM, 4, 4), m);
    mesh.position.set(b.p[0] * MM, b.p[1] * MM, b.p[2] * MM);
    mesh.rotation.set(...b.r);
    bgGroup.add(mesh);
  }
  grp.add(bgGroup);

  // Spherical superhydrophobic dew beads on leaf (n>1.33 physical transmission + single clean catchlight)
  const dewMat = new THREE.MeshPhysicalMaterial({
    color: '#e8fbf4', metalness: 0.0, roughness: 0.02, ior: 1.333,
    transmission: 0.92, thickness: 0.35 * MM, clearcoat: 1.0, envMapIntensity: 1.6,
  });
  const dewGrp = new THREE.Group();
  const dewSpots = [[-3.6, 2.1, 0.42], [3.2, -2.4, 0.55], [4.8, 1.9, 0.30], [-2.4, -2.8, 0.26], [6.2, -0.8, 0.36]];
  for (const [dx, dz, r] of dewSpots) {
    const bead = new THREE.Mesh(new THREE.SphereGeometry(r * MM, 20, 14), dewMat);
    bead.scale.set(1.0, 0.72, 1.0); // >150 deg superhydrophobic contact angle on waxy leaf
    bead.position.set(dx * MM, leafWorldY + r * MM * 0.62, dz * MM);
    dewGrp.add(bead);
  }
  grp.add(dewGrp);
  return { grp, leafRoot, dome, canopyMat, bgGroup, dewGrp };
}
