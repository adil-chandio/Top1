import * as THREE from 'three';
import { SHARED_LIGHT_UNIFORMS } from '/tools/monarch-v6-imax-sdk/core/pbr_shadow_sdk.js';
import { applyChitinMaterial, makeChitinMaterial, createScaleShadowRig, loadGlb } from '/projects/planthopper-gears-monarch-v1/pbr_chitin_v1.js';
import VL from './voice-lock-plant-v18.json';
import { loadV18Kit, createV18GearPair, buildIssusRigV18, createV18CanopySet, attachMidflankFractureV18 } from './rig_nymph_v18.js';
import { createNymphCuticleMaterialV18, createCompoundEyeMaterialV18 } from './pbr_nymph_v18.js';
import PLAN from '/projects/planthopper-gears-monarch-v1/director-plan.json';

export const FPS = VL.fps;
export const TOTAL_FRAMES = VL.total_frames;
export const DURATION_S = VL.duration_s;
export const CUES = VL.nle_cues;

const UM = 1e-6;
const MM = 1e-3;
const PAL = VL.palette;

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutQuart = (x) => 1 - Math.pow(1 - clamp(x), 4);
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const wrapLoop = (t) => ((t % DURATION_S) + DURATION_S) % DURATION_S;
const periodicSin = (t, cycles, phase = 0) => Math.sin((2 * Math.PI * cycles * wrapLoop(t)) / DURATION_S + phase);

function hexToVec3(hex) {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
}

// Physics binary reader (closed-form seek-safe interpolation at any float time!)
function makePhysicsSampler(binBuf, meta) {
  const f32 = new Float32Array(binBuf);
  const tmpQa = new THREE.Quaternion();
  const tmpQb = new THREE.Quaternion();
  function sample(simId, tSec, bodyIdx, outPos, outQuat) {
    const sim = meta.sims[simId];
    if (!sim) return false;
    const nBodies = sim.bodies.length;
    const ff = clamp(tSec * FPS, 0, sim.frames - 1.0001);
    const f0 = Math.floor(ff);
    const f1 = Math.min(sim.frames - 1, f0 + 1);
    const u = ff - f0;
    const o0 = sim.offset_floats + (f0 * nBodies + bodyIdx) * 7;
    const o1 = sim.offset_floats + (f1 * nBodies + bodyIdx) * 7;
    outPos.set(
      lerp(f32[o0], f32[o1], u),
      lerp(f32[o0 + 1], f32[o1 + 1], u),
      lerp(f32[o0 + 2], f32[o1 + 2], u)
    );
    tmpQa.set(f32[o0 + 3], f32[o0 + 4], f32[o0 + 5], f32[o0 + 6]);
    tmpQb.set(f32[o1 + 3], f32[o1 + 4], f32[o1 + 5], f32[o1 + 6]);
    outQuat.slerpQuaternions(tmpQa, tmpQb, u);
    return true;
  }
  function sampleCatapult(simId, tauSec) {
    const arr = meta.sims[simId]?.catapult_micro || [];
    if (!arr.length) return null;
    if (tauSec <= 0) return arr[0];
    if (tauSec >= arr[arr.length - 1].tau_s) return arr[arr.length - 1];
    let lo = 0, hi = arr.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].tau_s <= tauSec) lo = mid; else hi = mid;
    }
    const a = arr[lo], b = arr[hi];
    const u = (tauSec - a.tau_s) / Math.max(1e-9, b.tau_s - a.tau_s);
    return {
      x_m: lerp(a.x_m, b.x_m, u),
      y_m: lerp(a.y_m, b.y_m, u),
      speed_mps: lerp(a.speed_mps, b.speed_mps, u),
      accel_g: lerp(a.accel_g, b.accel_g, u),
      femur_deg: lerp(a.femur_deg, b.femur_deg, u),
    };
  }
  return { meta, sample, sampleCatapult };
}

// Clone a GLB subtree preserving geometry, assigning fresh chitin material per clone
function cloneNodes(srcScene, names) {
  const g = new THREE.Group();
  for (const nm of names) {
    const o = srcScene.getObjectByName(nm);
    if (o) g.add(o.clone(true));
  }
  return g;
}

// Articulated Issus rig: hind femur/tibia rotated around real coxa & knee pivots!
function buildIssusRig(asset, materialOpts) {
  const root = new THREE.Group();
  const bodyNames = ['body', 'eye_L', 'eye_R', 'fore_mid_legs', 'friction_pad_L', 'friction_pad_R'];
  const staticGrp = cloneNodes(asset.scene, bodyNames);
  root.add(staticGrp);
  const pivots = {};
  for (const side of ['L', 'R']) {
    const fNode = asset.scene.getObjectByName(`hind_femur_${side}`);
    const tNode = asset.scene.getObjectByName(`hind_tibia_${side}`);
    if (!fNode || !tNode) continue;
    const fMesh = fNode.children.find((c) => c.isMesh) || fNode;
    const tMesh = tNode.children.find((c) => c.isMesh) || tNode;
    const hipArr = fNode.userData.pivot_xyz;
    const kneeOff = fNode.userData.knee_offset_xyz;
    const hip = new THREE.Vector3(...hipArr);
    const kneeLocal = new THREE.Vector3(...kneeOff);

    const femurPivot = new THREE.Group();
    femurPivot.position.copy(hip);
    const fClone = fMesh.clone();
    fClone.position.set(0, 0, 0);
    femurPivot.add(fClone);

    const kneePivot = new THREE.Group();
    kneePivot.position.copy(kneeLocal);
    const tClone = tMesh.clone();
    tClone.position.set(0, 0, 0);
    kneePivot.add(tClone);
    femurPivot.add(kneePivot);
    root.add(femurPivot);
    pivots[side] = { femurPivot, kneePivot, hip, kneeLocal };
  }
  const mats = {};
  staticGrp.traverse((o) => {
    if (!o.isMesh) return;
    const isEye = o.name.includes('eye');
    const isPad = o.name.includes('friction_pad');
    const m = applyChitinMaterial(o, isEye
      ? { color: '#1b2118', metalness: 0.25, roughness: 0.16, clearcoat: 0.7, thinFilmNm: 0, patternMode: 1, patternScale: 2600, subsurface: 0.05 }
      : isPad
        ? { color: '#2f8f82', emissive: PAL.cyan, emissiveGain: 0.08, metalness: 0.10, roughness: 0.30, patternMode: 1, patternScale: 3200, thinFilmNm: 280 }
        : { ...materialOpts, patternMode: 1, patternScale: 950 });
    mats[o.name] = m;
  });
  for (const side of ['L', 'R']) {
    const p = pivots[side];
    if (!p) continue;
    p.femurPivot.traverse((o) => { if (o.isMesh) mats[`femur_${side}`] = applyChitinMaterial(o, { ...materialOpts, color: '#6e5228', patternScale: 1400 }); });
    p.kneePivot.traverse((o) => { if (o.isMesh) mats[`tibia_${side}`] = applyChitinMaterial(o, { ...materialOpts, color: '#5c431f', patternScale: 1600 }); });
  }

  // femurDeg: 32 = cocked rest, -18 = fully extended jump
  // extension01: 0 = cocked, 1 = extended (closed-form)
  function setExtension(extension01, skewLeft01 = null) {
    const eL = skewLeft01 === null ? extension01 : skewLeft01;
    const eR = extension01;
    for (const [side, e] of [['L', eL], ['R', eR]]) {
      const p = pivots[side];
      if (!p) continue;
      // Rotate femur around Z axis by -(extension * 52 deg) (sweeping down-back to launch)
      p.femurPivot.rotation.z = -THREE.MathUtils.degToRad(52.0 * e);
      // Tibia unfolds relative to femur from -68 deg folded to -12 deg extended
      p.kneePivot.rotation.z = THREE.MathUtils.degToRad(56.0 * e);
    }
  }
  return { root, pivots, mats, setExtension };
}

function makeTubeMesh(points, radius, matOpts, tubularSegments = 48) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 6, false);
  const mesh = new THREE.Mesh(geo);
  applyChitinMaterial(mesh, matOpts);
  return mesh;
}

function makeArrowMesh(len, rad, matOpts) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.32, rad * 0.32, len * 0.78, 8));
  shaft.position.y = len * 0.39;
  const head = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.15, len * 0.24, 10));
  head.position.y = len * 0.88;
  applyChitinMaterial(shaft, matOpts);
  applyChitinMaterial(head, matOpts);
  g.add(shaft, head);
  return g;
}

// GPU points cloud (deterministic periodic drift -> loop-safe, seek-safe!)
function makeDustCloud(count, bounds, colorHex, sizePx, seed = 17) {
  let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const pos = new Float32Array(count * 3);
  const ph = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() - 0.5) * bounds[0];
    pos[i * 3 + 1] = (rnd() - 0.5) * bounds[1];
    pos[i * 3 + 2] = (rnd() - 0.5) * bounds[2];
    ph[i] = rnd() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  const c = new THREE.Color(colorHex);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uAmp: { value: bounds[1] * 0.06 },
      uCycles: { value: 4.0 },
      uDur: { value: DURATION_S },
      uColor: { value: new THREE.Vector3(c.r, c.g, c.b) },
      uSize: { value: sizePx },
      uAlpha: { value: 0.55 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime, uAmp, uCycles, uDur, uSize;
      varying float vA;
      void main() {
        vec3 p = position;
        float w = 6.2831853 * uCycles * uTime / uDur + aPhase;
        p.x += sin(w) * uAmp;
        p.y += cos(w * 2.0) * uAmp * 0.7;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize;
        vA = 0.45 + 0.55 * sin(w * 3.0 + aPhase);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uAlpha;
      varying float vA;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r2 = dot(d, d);
        if (r2 > 0.25) discard;
        float a = exp(-r2 * 14.0) * uAlpha * vA;
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

export async function createPlantWorldV18(renderer, camera) {
  const BASE = '/projects/planthopper-gears-monarch-v1';
  const [gearGlb, nymphGlb, adultGlb, canopyGlb, histGlb, physMeta, physBin] = await Promise.all([
    loadGlb(`${BASE}/assets_glb/gear_pair.glb`),
    loadGlb(`${BASE}/assets_glb/issus_nymph.glb`),
    loadGlb(`${BASE}/assets_glb/issus_adult.glb`),
    loadGlb(`${BASE}/assets_glb/canopy_set.glb`),
    loadGlb(`${BASE}/assets_glb/history_props.glb`),
    fetch(`${BASE}/assets_glb/physics_bake_plant_v1.json`).then((r) => r.json()),
    fetch(`${BASE}/assets_glb/physics_bake_plant_v1.bin`).then((r) => r.arrayBuffer()),
  ]);
  const phys = makePhysicsSampler(physBin, physMeta);

  const kit = await loadV18Kit(renderer);
  const scene = new THREE.Scene();
  scene.userData.clearHex = 0x070b0d;
  scene.environment = kit.envTex;
  scene.environmentIntensity = 1.0;
  scene.userData.applySemMix = (sem) => {
    for (const m of kit.allV18Mats) {
      const u = m.userData?.v18Uniforms?.uSemMix;
      if (u) u.value = sem;
    }
    if (scene.userData.canopyMat) scene.userData.canopyMat.uniforms.uSem.value = sem;
  };

  // V18 physical studio direct lights (matched to studio_macro_v18.hdr cards; black-flag contrast!)
  const v18Key = new THREE.DirectionalLight('#fff2dc', 1.55);
  const v18Rim = new THREE.DirectionalLight('#ffd2a0', 1.85);
  const v18Fill = new THREE.DirectionalLight('#c9d8e8', 0.22);
  v18Key.position.set(-0.484, 0.616, 0.622).normalize().multiplyScalar(0.05);
  v18Rim.position.set(-0.653, 0.375, -0.658).normalize().multiplyScalar(0.05);
  v18Fill.position.set(0.55, -0.30, 0.75).normalize().multiplyScalar(0.05);
  scene.add(v18Key, v18Key.target, v18Rim, v18Rim.target, v18Fill, v18Fill.target);
  const v18KeyDirW = new THREE.Vector3(-0.484, 0.616, 0.622).normalize();
  const v18BackDirW = new THREE.Vector3(-0.653, 0.375, -0.658).normalize();

  // Upgrade V17 adult mesh materials -> V18 biophysical cuticle (synthesized bake attrs on adult geo)
  const adultMatCache = new Map();
  function upgradeAdultRigV18(rig, tintHex = '#5e5a44') {
    rig.root.traverse((o) => {
      if (!o.isMesh) return;
      const isEye = o.name.includes('eye');
      const isPad = o.name.includes('friction_pad');
      const g = o.geometry;
      if (!g.getAttribute('_bake1')) {
        const n = g.getAttribute('position').count;
        const b1 = new Float32Array(n * 4), b2 = new Float32Array(n * 4);
        const pos = g.getAttribute('position');
        for (let i = 0; i < n; i++) {
          const yN = pos.getY(i) / 0.002;
          b1[i * 4] = 0.78 + 0.18 * Math.min(1, Math.max(0, yN + 0.5)); // dorsal openness AO
          b1[i * 4 + 1] = 0.52; b1[i * 4 + 2] = 0.15; b1[i * 4 + 3] = 0.45;
          b2[i * 4] = 0.0; b2[i * 4 + 1] = 1.0; b2[i * 4 + 2] = isPad ? 0.55 : 0.18; b2[i * 4 + 3] = isEye ? 0.4 : 0.0;
        }
        g.setAttribute('_bake1', new THREE.BufferAttribute(b1, 4));
        g.setAttribute('_bake2', new THREE.BufferAttribute(b2, 4));
      }
      const key = isEye ? 'eye' : isPad ? 'pad' : tintHex;
      if (!adultMatCache.has(key)) {
        const m = isEye ? createCompoundEyeMaterialV18() : createNymphCuticleMaterialV18({ envMapIntensity: 0.72 });
        if (!isEye) {
          m.color.set(isPad ? '#2a8f80' : tintHex);
          if (isPad) { m.emissive.set('#1c6e62'); m.emissiveIntensity = 0.12; }
          m.userData.v18Uniforms.uKeyDir.value.copy(v18KeyDirW);
          m.userData.v18Uniforms.uBackDir.value.copy(v18BackDirW);
        }
        m.uniforms = m.userData.v18Uniforms;
        adultMatCache.set(key, m);
        kit.allV18Mats.add(m);
      }
      const nm = adultMatCache.get(key);
      o.material = nm;
      rig.mats[o.name] = nm;
    });
    return rig;
  }
  function buildAdultRigV18(opts) {
    return upgradeAdultRigV18(buildIssusRig(adultGlb, opts), opts.color || '#5e5a44');
  }
  const allMaterials = [];
  const trackMats = (root) => {
    root.traverse((o) => {
      if (o.isMesh && o.material?.uniforms && !allMaterials.includes(o.material)) allMaterials.push(o.material);
    });
  };

  const sets = {};
  const setIds = [...new Set(PLAN.shots.map((s) => s.scene_id))];
  for (const id of setIds) {
    sets[id] = new THREE.Group();
    sets[id].name = id;
    sets[id].visible = false;
    scene.add(sets[id]);
  }

  // =========================================================================
  // SET 1: TROCHANTER_MICRON_STAGE (1:1 Conjugate 12-Tooth Gear Mesh)
  // =========================================================================
  const gearSet = sets.TROCHANTER_MICRON_STAGE;
  const gearRoot = new THREE.Group();
  gearSet.add(gearRoot);
  const PIVOT_R = 200 * UM;
  const pivotL = new THREE.Group(); pivotL.position.set(-PIVOT_R, 0, 0); // rebound to V18 pivots below
  const pivotR = new THREE.Group(); pivotR.position.set(PIVOT_R, 0, 0);
  const v18Gears = createV18GearPair(kit, { unique: true });
  gearRoot.add(v18Gears.root);
  const pivotLStage = v18Gears.pivotL, pivotRStage = v18Gears.pivotR;

  // Deep inner-coxa cuticle chamber behind ventral recess (exact Phase-1 black-flag backdrop)
  const coxaShell = new THREE.Mesh(
    new THREE.SphereGeometry(1800 * UM, 48, 32),
    new THREE.MeshStandardMaterial({ color: '#08090c', roughness: 0.94, metalness: 0.0 })
  );
  coxaShell.scale.set(1.0, 1.0, 0.96);
  coxaShell.position.set(0, 0, -1790 * UM); // front black-flag velvet wall sits ~82 um behind tooth plane, fills every angle
  gearRoot.add(coxaShell);

  // Micron ruler ticks (100 um) in brushed pale gold
  const micronBarGrp = new THREE.Group();
  const goldTickMat = new THREE.MeshStandardMaterial({ color: '#e8c883', metalness: 0.85, roughness: 0.28 });
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(110 * UM, 2.2 * UM, 2.2 * UM), goldTickMat);
  barBase.position.set(0, -155 * UM, 28 * UM);
  micronBarGrp.add(barBase);
  for (let k = 0; k <= 4; k++) {
    const tk = new THREE.Mesh(new THREE.BoxGeometry(1.2 * UM, (k % 2 === 0 ? 10 : 6) * UM, 2.2 * UM), goldTickMat);
    tk.position.set(-50 * UM + k * 25 * UM, -150 * UM, 28 * UM);
    micronBarGrp.add(tk);
  }
  gearRoot.add(micronBarGrp);

  // Pleural resilin pads flanking trochanter base (V17 chitin mat exposes uEmissiveGain used below)
  const membGeo = new THREE.SphereGeometry(58 * UM, 18, 12);
  const membL = new THREE.Mesh(membGeo); membL.scale.set(1.15, 0.45, 0.25); membL.position.set(-PIVOT_R, -172 * UM, -12 * UM);
  const membR = new THREE.Mesh(membGeo); membR.scale.set(1.15, 0.45, 0.25); membR.position.set(PIVOT_R, -172 * UM, -12 * UM);
  membL.visible = false; membR.visible = false; // V17 cartoon red ovals removed in V18
  gearRoot.add(membL, membR);
  const membMatL = applyChitinMaterial(membL, { color: '#6b3414', emissive: PAL.amber, emissiveGain: 0.0, subsurface: 0.75, roughness: 0.38, clearcoat: 0.3, patternMode: 0 });
  const membMatR = applyChitinMaterial(membR, { color: '#6b3414', emissive: PAL.amber, emissiveGain: 0.0, subsurface: 0.75, roughness: 0.38, clearcoat: 0.3, patternMode: 0 });
  const gearMats = v18Gears.mats;

  // Pillar 6: intact 5th-tooth cap + Rapier mid-flank snap shards on the hero stage
  const stageFracture = attachMidflankFractureV18(kit, v18Gears, gearRoot);

  // Single giant hero tooth + root fillet display for B3/B7 macro inserts (same 1:1 scale)
  const singleToothProto = gearGlb.scene.getObjectByName('shed_tooth_proto');
  const heroTooth = singleToothProto.clone(true);
  heroTooth.position.set(0, 0, 0);
  heroTooth.rotation.z = -Math.PI / 2;
  applyChitinMaterial(heroTooth, { color: '#8a5a2c', metalness: 0.06, roughness: 0.28, clearcoat: 0.25, patternMode: 0 });
  heroTooth.visible = false;
  gearRoot.add(heroTooth);
  const gearDust = makeDustCloud(90, [700 * UM, 600 * UM, 300 * UM], PAL.gold, 2.2, 31);
  gearSet.add(gearDust);
  trackMats(gearSet);

  // =========================================================================
  // SET 2: DEW_NETTLE_CANOPY (Nymph on veined nettle leaf + 5 mm ruler)
  // =========================================================================
  const canopySet = sets.DEW_NETTLE_CANOPY;
  const v18Canopy = createV18CanopySet(kit, -1.352 * MM);
  canopySet.add(v18Canopy.grp);
  scene.userData.canopyMat = v18Canopy.canopyMat;
  const ruler5 = canopyGlb.scene.getObjectByName('gold_ruler_5mm').clone(true);
  applyChitinMaterial(ruler5, { color: '#f7c35f', metalness: 0.88, roughness: 0.24, patternMode: 3 });
  ruler5.position.y = -1.30 * MM;
  canopySet.add(ruler5);

  const nymphCanopy = buildIssusRigV18(kit, { uniqueMats: false, withGears: true });
  nymphCanopy.root.position.set(0, 0.12 * MM, 0);
  nymphCanopy.root.rotation.y = -0.28;
  canopySet.add(nymphCanopy.root);

  const canopyDust = makeDustCloud(110, [26 * MM, 20 * MM, 18 * MM], '#ffe2a0', 2.6, 77);
  canopySet.add(canopyDust);
  trackMats(canopySet);

  // =========================================================================
  // SET 3: BALLISTIC_SCHLIEREN_BAY (1 m gold arc, yaw-spin fail, 3.9 vs 5.5 compare)
  // =========================================================================
  const balSet = sets.BALLISTIC_SCHLIEREN_BAY;
  const balDiorama = new THREE.Group();
  // Honest portrait diorama compression: 1 m horizontal -> 160 mm wide, vertical apex 0.36 m -> 151 mm
  const BAL_SX = 0.16, BAL_SY = 0.42, BAL_SZ = 0.50;
  balDiorama.scale.set(BAL_SX, BAL_SY, BAL_SZ);
  balSet.add(balDiorama);
  const arcGold = canopyGlb.scene.getObjectByName('ballistic_arc_1m').clone(true);
  const fids = canopyGlb.scene.getObjectByName('metric_fiducials_1m').clone(true);
  applyChitinMaterial(arcGold, { color: '#f7c35f', emissive: PAL.gold, emissiveGain: 1.4, roughness: 0.3, patternMode: 0, receiveShadow: false });
  applyChitinMaterial(fids, { color: '#d9b166', metalness: 0.75, roughness: 0.3, patternMode: 0 });
  balDiorama.add(arcGold, fids);

  // Launch leaf at lower-left (-0.5 m)
  const launchLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.045, 18, 10));
  launchLeaf.scale.set(1.4, 0.08, 0.55);
  launchLeaf.position.set(-0.52, -0.012, 0.0);
  applyChitinMaterial(launchLeaf, { color: '#2b4a1c', roughness: 0.55, patternMode: 2, patternScale: 40 });
  balDiorama.add(launchLeaf);

  // Scaled-up hero insect for 1 m ballistic bay (x12 readability scale, honest relative trajectory)
  const NYMPH_BAY_SCALE = 3.0;
  const nymphBay = buildIssusRigV18(kit, { uniqueMats: false, withGears: false });
  nymphBay.root.scale.setScalar(NYMPH_BAY_SCALE);
  balSet.add(nymphBay.root);

  const adultBay = buildAdultRigV18({ color: '#4b5a48', roughness: 0.36, clearcoat: 0.4, thinFilmNm: 290 });
  adultBay.root.scale.setScalar(2.45);
  balSet.add(adultBay.root);

  // Yaw-spin fail red spiral path + spin arrow
  const spiralPts = [];
  for (let k = 0; k <= 60; k++) {
    const u = k / 60;
    spiralPts.push(new THREE.Vector3(-0.5 + u * 0.72, 0.02 + 0.22 * Math.sin(u * Math.PI * 0.8) + 0.035 * Math.sin(u * 22), 0.04 * Math.cos(u * 22)));
  }
  const spiralMesh = makeTubeMesh(spiralPts, 0.0022,
    { color: '#e86452', emissive: PAL.coral, emissiveGain: 1.5, patternMode: 0, receiveShadow: false }, 90);
  balDiorama.add(spiralMesh);
  const yawArrow = makeArrowMesh(0.045, 0.005, { color: '#e86452', emissive: PAL.coral, emissiveGain: 1.8, patternMode: 0, receiveShadow: false });
  balSet.add(yawArrow);

  // Cyan adult 5.5 m/s arc (higher & longer than amber nymph arc!)
  const cyanArcPts = [];
  for (let k = 0; k <= 40; k++) {
    const u = k / 40;
    cyanArcPts.push(new THREE.Vector3(-0.5 + u * 1.08, 0.70 * 4 * u * (1 - u) * 0.58, -0.05));
  }
  const cyanArc = makeTubeMesh(cyanArcPts, 0.0026,
    { color: '#3ad4be', emissive: PAL.cyan, emissiveGain: 1.5, patternMode: 0, receiveShadow: false }, 64);
  balDiorama.add(cyanArc);

  // Schlieren grid backdrop for depth (box-free 3D fiducial dots)
  // High-speed schlieren afterimage ghosts (stroboscopic flash trail!)
  function makeGhostTrail(rig, hex, count = 5) {
    const grp = new THREE.Group();
    const ghosts = [];
    for (let k = 0; k < count; k++) {
      const g = rig.root.clone(true);
      const op = 0.30 * (1 - k / count);
      g.traverse((o) => {
        if (!o.isMesh) return;
        o.material = makeChitinMaterial({ color: hex, emissive: hex, emissiveGain: 0.9, roughness: 0.4, patternMode: 0, transparent: true, opacity: op, receiveShadow: false });
        o.material.depthWrite = false;
      });
      grp.add(g);
      ghosts.push(g);
    }
    balSet.add(grp);
    return ghosts;
  }
  const nymphGhosts = makeGhostTrail(nymphBay, PAL.gold, 5);
  const adultGhosts = makeGhostTrail(adultBay, PAL.cyan, 5);
  const coralGhosts = makeGhostTrail(nymphBay, PAL.coral, 5);

  const schlierenGrid = makeDustCloud(220, [0.24, 0.22, 0.12], '#3ad4be', 1.6, 99);
  schlierenGrid.material.uniforms.uAlpha.value = 0.22;
  balSet.add(schlierenGrid);
  trackMats(balSet);

  // =========================================================================
  // SET 4: TENDON_REENACTMENT_BENCH (Dead-nymph single-tendon pull -> both legs fire!)
  // =========================================================================
  const labSet = sets.TENDON_REENACTMENT_BENCH;
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(6.5 * MM, 6.8 * MM, 1.2 * MM, 40));
  dish.position.set(0, -2.2 * MM, 0);
  applyChitinMaterial(dish, { color: '#26313f', roughness: 0.55, patternMode: 0 });
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(3.4 * MM, 3.6 * MM, 0.8 * MM, 28));
  cork.position.set(0, -1.75 * MM, 0);
  applyChitinMaterial(cork, { color: '#5b4328', roughness: 0.85, patternMode: 1, patternScale: 400 });
  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(48 * MM, 1.2 * MM, 48 * MM));
  benchTop.position.set(0, -3.4 * MM, 0);
  applyChitinMaterial(benchTop, { color: '#1d2838', roughness: 0.62, metalness: 0.10, patternMode: 0 });
  labSet.add(benchTop, dish, cork);

  const nymphLab = buildIssusRigV18(kit, { uniqueMats: false, withGears: true });
  nymphLab.root.position.set(0, 0.05 * MM, 0);
  labSet.add(nymphLab.root);

  // Blunt tungsten micro-forceps gripping LEFT hind-leg tendon
  const forceps = new THREE.Group();
  const jaw1 = new THREE.Mesh(new THREE.BoxGeometry(0.16 * MM, 7.5 * MM, 0.35 * MM));
  const jaw2 = new THREE.Mesh(new THREE.BoxGeometry(0.16 * MM, 7.5 * MM, 0.35 * MM));
  jaw1.position.set(-0.12 * MM, 3.75 * MM, 0.22 * MM);
  jaw2.position.set(0.12 * MM, 3.75 * MM, 0.22 * MM);
  jaw1.rotation.z = 0.04; jaw2.rotation.z = -0.04;
  applyChitinMaterial(jaw1, { color: '#aeb8c4', metalness: 0.90, roughness: 0.22, patternMode: 3 });
  applyChitinMaterial(jaw2, { color: '#aeb8c4', metalness: 0.90, roughness: 0.22, patternMode: 3 });
  forceps.add(jaw1, jaw2);
  forceps.position.set(-0.45 * MM, -0.2 * MM, 0.95 * MM);
  forceps.rotation.z = -0.45;
  labSet.add(forceps);

  const tendonMatOpts = { color: '#3ad4be', emissive: PAL.cyan, emissiveGain: 1.6, subsurface: 0.5, patternMode: 0, receiveShadow: false };
  const tendonThread = makeTubeMesh(
    [new THREE.Vector3(-0.45 * MM, -0.25 * MM, 0.92 * MM), new THREE.Vector3(-0.5 * MM, 0.45 * MM, 1.05 * MM), new THREE.Vector3(-0.65 * MM, 1.2 * MM, 1.25 * MM)],
    0.045 * MM, tendonMatOpts, 20
  );
  labSet.add(tendonThread);
  trackMats(labSet);

  // =========================================================================
  // SET 5: FINAL_MOULT_CATHEDRAL (Splitting exuvia + 240 Hz shed teeth + GEARS: OFF)
  // =========================================================================
  const moultSet = sets.FINAL_MOULT_CATHEDRAL;
  // Split old nymphal husk halves
  const huskL = buildIssusRigV18(kit, { uniqueMats: true, withGears: true, tint: '#cbb898', opacity: 0.90 });
  const huskR = buildIssusRigV18(kit, { uniqueMats: true, withGears: true, tint: '#bfa888', opacity: 0.90 });
  huskL.root.scale.setScalar(1.35);
  huskR.root.scale.setScalar(1.35);
  moultSet.add(huskL.root, huskR.root);
  const emergingAdult = buildAdultRigV18({ color: '#b8ab8e', roughness: 0.40, clearcoat: 0.4, thinFilmNm: 260, subsurface: 0.60 });
  moultSet.add(emergingAdult.root);

  // Macro shed-teeth stage (mm world, matching bake: 1 unit = 1 mm)
  const shedStage = new THREE.Group();
  shedStage.scale.setScalar(MM); // cannon-es shed bake is authored in millimeters!
  const shedInner = new THREE.Group();
  // Bake teeth start around (x=0.20, y=-0.20) mm; recenter to (0,0) and magnify 3.2x for readable macro shards on 3.1 mm frame
  shedInner.scale.setScalar(6.0);
  shedInner.rotation.z = Math.PI / 2; // arc now crowns the TOP of the coxa dome facing camera!
  // Bake arc center of curvature is at (0, +0.20) mm around apex (0.20, -0.20): recenter rotated arc at local origin
  shedInner.position.set(-0.20 * 6.0, -0.20 * 6.0, 0); // rotZ(+90deg) maps (0.2,-0.2)->(0.2,0.2), so subtract both!
  shedStage.position.set(0, 0.0001, 0.0004); // crown sits just beneath GEARS: OFF; flying teeth occlude stamp!
  shedStage.add(shedInner);
  moultSet.add(shedStage);
  const shedBacking = gearGlb.scene.getObjectByName('moult_backing_root').clone(true);
  shedBacking.scale.setScalar(1000); // meters -> mm
  shedBacking.position.set(-0.20, -0.20, 0);
  applyChitinMaterial(shedBacking, { color: '#8a5a26', roughness: 0.42, clearcoat: 0.35, thinFilmNm: 340, patternMode: 1, patternScale: 18 });
  shedInner.add(shedBacking);

  const toothProtoMesh = gearGlb.scene.getObjectByName('shed_tooth_proto').children.find((c) => c.isMesh)
    || gearGlb.scene.getObjectByName('shed_tooth_proto');
  const shedTeethMeshes = [];
  for (let k = 0; k < 12; k++) {
    const m = toothProtoMesh.clone();
    m.geometry = kit.fractGeo.tooth5_cap;
    m.material = kit.fractMat;
    m.scale.setScalar(1000 * 4.2); // V18 14 um cap -> matches 60 um display tooth with pale interior faces
    const holder = new THREE.Group();
    holder.add(m);
    shedInner.add(holder);
    shedTeethMeshes.push(holder);
  }
  // Pillar 6 S16 hero: V18 mounted gear pair shedding at final moult + Rapier 240 Hz shards
  const moultGearStage = new THREE.Group();
  moultGearStage.position.set(0, 0.06 * MM, 0);
  moultGearStage.scale.setScalar(2.6);
  // Dark exuvial cuticle floor matching Rapier `moult_shed` plane at y = -300 um (local m)
  const moultFloor = new THREE.Mesh(
    new THREE.SphereGeometry(2400 * UM, 48, 24),
    new THREE.MeshStandardMaterial({ color: '#0c0907', roughness: 0.94, metalness: 0.0 })
  );
  moultFloor.scale.set(1.0, 0.12, 1.0);
  moultFloor.position.set(0, -588 * UM, -250 * UM); // gentle curved exuvial floor, top at y = -300 um
  moultGearStage.add(moultFloor);
  moultSet.add(moultGearStage);
  const moultGearsV18 = createV18GearPair(kit, { unique: true });
  moultGearStage.add(moultGearsV18.root);
  const moultFractV18 = attachMidflankFractureV18(kit, moultGearsV18, moultGearStage);
  const moultShardsV18 = [];
  const shedInitP = [];
  const shedBakeOrigin = new THREE.Vector3();
  for (let i = 0; i < 7; i++) {
    const sm = new THREE.Mesh(kit.fractGeo.tooth5_cap, kit.fractMat);
    sm.scale.setScalar(1.7); // readable exuvial flakes at the tooth nip (same Rapier rigid-body trajectories)
    moultGearStage.add(sm);
    moultShardsV18.push(sm);
    const ip = new THREE.Vector3(), iq = new THREE.Quaternion();
    if (kit.sampleP6('moult_shed', 0, i, ip, iq)) { shedInitP.push(ip); shedBakeOrigin.add(ip); }
  }
  if (shedInitP.length) shedBakeOrigin.multiplyScalar(1 / shedInitP.length);
  // Rapier moult_shed arc was authored above its y=-300um exuvial floor; remap that arc onto the live tooth nip!
  const shedNipOrigin = new THREE.Vector3(0, -12 * UM, 95 * UM);
  // Smooth gearless adult coxal condyles sitting right behind the nymphal gear crescents, revealed on shed
  const adultPivotGeo = new THREE.SphereGeometry(155 * UM, 40, 28);
  {
    const pa = adultPivotGeo.getAttribute('position');
    const b1 = new Float32Array(pa.count * 4), b2 = new Float32Array(pa.count * 4);
    for (let i = 0; i < pa.count; i++) {
      const open = 0.58 + 0.38 * Math.max(0, pa.getZ(i) / (155 * UM));
      b1.set([open, 0.52, 0.10, 0.55], i * 4);
      b2.set([0.0, 1.0, 0.12, 0.0], i * 4);
    }
    adultPivotGeo.setAttribute('_bake1', new THREE.BufferAttribute(b1, 4));
    adultPivotGeo.setAttribute('_bake2', new THREE.BufferAttribute(b2, 4));
  }
  const adultPivotMat = createNymphCuticleMaterialV18({ envMapIntensity: 0.62 });
  adultPivotMat.color.set('#6b5236'); // pale newly-moulted adult sclerite (warmer than S17 '#4a3722')
  adultPivotMat.roughness = 0.42;
  adultPivotMat.clearcoat = 0.22;
  adultPivotMat.userData.v18Uniforms.uKeyDir.value.copy(v18KeyDirW);
  adultPivotMat.userData.v18Uniforms.uBackDir.value.copy(v18BackDirW);
  adultPivotMat.uniforms = adultPivotMat.userData.v18Uniforms;
  kit.allV18Mats.add(adultPivotMat);
  const adultPivotL = new THREE.Mesh(adultPivotGeo, adultPivotMat);
  const adultPivotR = new THREE.Mesh(adultPivotGeo, adultPivotMat);
  for (const [dome, sx] of [[adultPivotL, -1], [adultPivotR, 1]]) {
    dome.position.set(sx * 165 * UM, -30 * UM, -65 * UM);
    dome.userData.baseScale = new THREE.Vector3(0.82, 1.08, 0.48);
    dome.scale.copy(dome.userData.baseScale);
    moultGearStage.add(dome);
  }
  const coxaDome = new THREE.Mesh(new THREE.SphereGeometry(0.085, 28, 20));
  applyChitinMaterial(coxaDome, { color: '#4a3a26', roughness: 0.38, clearcoat: 0.5, thinFilmNm: 270, subsurface: 0.35, patternMode: 1, patternScale: 12 });
  shedInner.add(coxaDome);
  const slidePlane = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.004));
  slidePlane.position.set(0.05, -0.20, -0.011);
  applyChitinMaterial(slidePlane, { color: '#1a2433', roughness: 0.25, clearcoat: 0.8, thinFilmNm: 0, patternMode: 0 });
  slidePlane.visible = false;
  shedInner.add(slidePlane);
  const moultDust = makeDustCloud(80, [1.0, 1.0, 0.6], PAL.coral, 2.4, 151);
  moultSet.add(moultDust);
  trackMats(moultSet);

  // =========================================================================
  // SET 6: ADULT_COXA_FRICTION_STAGE (Smooth gearless adult coxae + cyan friction pads)
  // =========================================================================
  const adultJointSet = sets.ADULT_COXA_FRICTION_STAGE;
  const adultClose = buildAdultRigV18({ color: '#54503c', roughness: 0.38, clearcoat: 0.45, thinFilmNm: 290 });
  adultClose.root.position.set(-2.6 * MM, 1.2 * MM, -1.8 * MM);
  adultClose.root.rotation.set(0.20, 0.65, -0.35);
  adultClose.root.scale.setScalar(0.75);
  adultJointSet.add(adultClose.root);

  // Dedicated macro pair of smooth adult coxal domes + interdigitating friction ridges at origin
  const coxaPair = new THREE.Group();
  adultJointSet.add(coxaPair);
  const domeGeo = new THREE.SphereGeometry(280 * UM, 48, 32);
  {
    // Synthesize V18 bake attrs on adult coxal condyles -> real granulated sclerotized cuticle (no green plastic!)
    const posA = domeGeo.getAttribute('position');
    const nA = posA.count;
    const b1 = new Float32Array(nA * 4), b2 = new Float32Array(nA * 4);
    for (let i = 0; i < nA; i++) {
      const open = 0.55 + 0.40 * Math.max(0, posA.getZ(i) / (280 * UM));
      b1.set([open, 0.55, 0.12, 0.62], i * 4);
      b2.set([0.0, 1.0, 0.16, 0.0], i * 4);
    }
    domeGeo.setAttribute('_bake1', new THREE.BufferAttribute(b1, 4));
    domeGeo.setAttribute('_bake2', new THREE.BufferAttribute(b2, 4));
  }
  const domeCutMat = createNymphCuticleMaterialV18({ envMapIntensity: 0.58 });
  domeCutMat.color.set('#4a3722');
  domeCutMat.roughness = 0.48;
  domeCutMat.clearcoat = 0.18;
  domeCutMat.userData.v18Uniforms.uKeyDir.value.copy(v18KeyDirW);
  domeCutMat.userData.v18Uniforms.uBackDir.value.copy(v18BackDirW);
  domeCutMat.uniforms = domeCutMat.userData.v18Uniforms;
  kit.allV18Mats.add(domeCutMat);
  const domeL = new THREE.Mesh(domeGeo, domeCutMat); domeL.scale.set(0.85, 1.0, 0.42); domeL.position.set(-245 * UM, 0, -40 * UM);
  const domeR = new THREE.Mesh(domeGeo, domeCutMat); domeR.scale.set(0.85, 1.0, 0.42); domeR.position.set(245 * UM, 0, -40 * UM);
  coxaPair.add(domeL, domeR);
  const ridgeGrpL = new THREE.Group(), ridgeGrpR = new THREE.Group();
  const ridgeMats = [];
  for (let k = 0; k < 6; k++) {
    const yy = (k - 2.5) * 34 * UM;
    const rL = new THREE.Mesh(new THREE.CapsuleGeometry(11 * UM, 70 * UM, 6, 10));
    rL.rotation.z = Math.PI / 2; rL.position.set(-36 * UM, yy, 40 * UM);
    const rR = new THREE.Mesh(new THREE.CapsuleGeometry(11 * UM, 70 * UM, 6, 10));
    rR.rotation.z = Math.PI / 2; rR.position.set(36 * UM, yy + 17 * UM, 40 * UM);
    ridgeMats.push(applyChitinMaterial(rL, { color: '#2ea897', emissive: PAL.cyan, emissiveGain: 0.25, roughness: 0.30, patternMode: 1, patternScale: 4000 }));
    ridgeMats.push(applyChitinMaterial(rR, { color: '#2ea897', emissive: PAL.cyan, emissiveGain: 0.25, roughness: 0.30, patternMode: 1, patternScale: 4000 }));
    ridgeGrpL.add(rL); ridgeGrpR.add(rR);
  }
  coxaPair.add(ridgeGrpL, ridgeGrpR);
  trackMats(adultJointSet);

  // =========================================================================
  // SET 7: INSTAR_REGENERATION_VAULT (Nymph GEARS ON vs Adult GEARS OFF + 6 moults)
  // =========================================================================
  const vaultSet = sets.INSTAR_REGENERATION_VAULT;
  const nymphVault = buildIssusRigV18(kit, { uniqueMats: false, withGears: true });
  nymphVault.root.position.set(-4.5 * MM, 0.2 * MM, 0);
  nymphVault.root.rotation.y = 0.35;
  vaultSet.add(nymphVault.root);
  const adultVault = buildAdultRigV18({ color: '#46584e', roughness: 0.38, clearcoat: 0.45, thinFilmNm: 280 });
  adultVault.root.position.set(4.2 * MM, 0.25 * MM, -0.5 * MM);
  adultVault.root.rotation.y = -0.35;
  vaultSet.add(adultVault.root);

  // 5 receding instar exuviae husks on the left (5–6 moults!)
  const instarHusks = [];
  for (let k = 0; k < 5; k++) {
    const h = buildIssusRigV18(kit, { uniqueMats: true, withGears: false, tint: '#c4b294', opacity: 0.82, waxVisible: false });
    const sc = 0.82 - k * 0.10;
    h.root.scale.setScalar(sc);
    h.root.position.set(-5.2 * MM - k * 1.4 * MM, -0.2 * MM, -3.5 * MM - k * 3.2 * MM);
    h.root.rotation.y = 0.55;
    vaultSet.add(h.root);
    instarHusks.push(h);
  }
  // Pedestal leaves under split compare + central hairline seam beam
  for (const [x, col] of [[-4.5 * MM, '#2c4a1c'], [4.2 * MM, '#1f3d3a']]) {
    const pl = new THREE.Mesh(new THREE.SphereGeometry(3.8 * MM, 20, 12));
    pl.scale.set(1.3, 0.07, 0.8);
    pl.position.set(x, -1.35 * MM, 0);
    applyChitinMaterial(pl, { color: col, roughness: 0.55, patternMode: 2, patternScale: 300 });
    vaultSet.add(pl);
  }
  const seamBeam = new THREE.Mesh(new THREE.BoxGeometry(0.035 * MM, 16 * MM, 0.035 * MM));
  seamBeam.position.set(0, 1.5 * MM, -2.0 * MM);
  applyChitinMaterial(seamBeam, { color: '#eef3fa', emissive: '#eef3fa', emissiveGain: 2.0, patternMode: 0, receiveShadow: false });
  vaultSet.add(seamBeam);

  // Broken tooth chip + regenerated tooth macro medallions in vault
  const brokenChip = new THREE.Mesh(kit.fractGeo.tooth5_cap, kit.fractMat);
  brokenChip.scale.setScalar(42000); // 14 um V18 fractured cap -> ~0.6 mm visible chip with pale fracture face
  brokenChip.position.set(-3.2 * MM, 2.4 * MM, 1.2 * MM);
  brokenChip.rotation.set(0.4, 0.2, 0.9);
  const brokenMat = { uniforms: { uEmissiveGain: { value: 0.35 } } };
  vaultSet.add(brokenChip);

  const regenTooth = new THREE.Mesh(kit.fractGeo.tooth5_cap, v18Gears.cuticleL);
  regenTooth.scale.setScalar(42000);
  regenTooth.position.set(-5.6 * MM, 2.4 * MM, 1.2 * MM);
  regenTooth.rotation.set(0.1, 0.0, -0.4);
  // regenTooth uses V18 sclerotized cuticle shader directly
  vaultSet.add(regenTooth);

  // 3D bar chart pillars (3.9 m/s vs 5.5 m/s) behind specimens
  const barNymph = new THREE.Mesh(new THREE.BoxGeometry(0.9 * MM, 3.9 * MM, 0.9 * MM));
  const barAdult = new THREE.Mesh(new THREE.BoxGeometry(0.9 * MM, 5.5 * MM, 0.9 * MM));
  applyChitinMaterial(barNymph, { color: '#d98a32', emissive: PAL.amber, emissiveGain: 0.6, transparent: true, opacity: 0.55, patternMode: 0, receiveShadow: false });
  applyChitinMaterial(barAdult, { color: '#3ad4be', emissive: PAL.cyan, emissiveGain: 0.6, transparent: true, opacity: 0.55, patternMode: 0, receiveShadow: false });
  barNymph.position.set(-4.5 * MM, -1.35 * MM + 1.95 * MM, -3.0 * MM);
  barAdult.position.set(4.2 * MM, -1.35 * MM + 2.75 * MM, -3.0 * MM);
  vaultSet.add(barNymph, barAdult);
  trackMats(vaultSet);

  // =========================================================================
  // SET 8: CHITIN_STEEL_MORPH_ATELIER (Asymmetric chitin tooth <-> involute steel gear)
  // =========================================================================
  const morphSet = sets.CHITIN_STEEL_MORPH_ATELIER;
  const steelGear = histGlb.scene.getObjectByName('steel_micro_gear').clone(true);
  steelGear.scale.setScalar(0.27); // 4.12 mm -> 1.11 mm at matched macro scale
  steelGear.position.set(0.38 * MM, 0.02 * MM, -0.06 * MM);
  applyChitinMaterial(steelGear, { color: '#cfd6df', metalness: 0.88, roughness: 0.24, clearcoat: 0.1, thinFilmNm: 0, patternMode: 0, patternScale: 1000 });
  morphSet.add(steelGear);

  const morphChitinMat = v18Gears.cuticleL.clone();
  morphChitinMat.userData.v18Uniforms = Object.fromEntries(Object.entries(v18Gears.cuticleL.userData.v18Uniforms).map(([k, u]) => [k, { ...u }]));
  morphChitinMat.userData.v18Uniforms.uFeaStressMix = { value: 0.0 };
  morphChitinMat.userData.v18Uniforms.uFeaOverload = { value: 0.0 };
  morphChitinMat.userData.v18Uniforms.uFeaDeflectUm = { value: 0.0 };
  const _stageOBC = v18Gears.cuticleL.onBeforeCompile;
  morphChitinMat.onBeforeCompile = (shader, rnd) => {
    _stageOBC(shader, rnd);
    Object.assign(shader.uniforms, morphChitinMat.userData.v18Uniforms); // bind CLONED FEA uniforms, not stage closure!
  };
  morphChitinMat.customProgramCacheKey = v18Gears.cuticleL.customProgramCacheKey;
  kit.allV18Mats.add(morphChitinMat);
  const morphChitinStrip = new THREE.Mesh(kit.gearGeo.trochanter_L, morphChitinMat);
  morphChitinStrip.scale.setScalar(2.35); // V18 200 um pitch R -> 0.47 mm crescent on LEFT half
  morphChitinStrip.rotation.z = 0.0; // shark-fin teeth point +X toward machined steel involute gear on right
  morphChitinStrip.position.set(-0.52 * MM, 0.02 * MM, 0.08 * MM);
  morphSet.add(morphChitinStrip);

  // Root-fillet stress ribbons: coral sharp-corner vs cyan smooth fillet
  const filletArcPts = [];
  for (let k = 0; k <= 24; k++) {
    const a = -Math.PI * 0.1 + (k / 24) * Math.PI * 0.9;
    filletArcPts.push(new THREE.Vector3(-0.30 * MM + Math.cos(a + Math.PI * 0.55) * 0.16 * MM, 0.02 * MM + Math.sin(a + Math.PI * 0.55) * 0.16 * MM, 0.07 * MM));
  }
  const filletRibbon = makeTubeMesh(filletArcPts, 6 * UM,
    { color: '#3ad4be', emissive: PAL.cyan, emissiveGain: 1.6, patternMode: 0, receiveShadow: false }, 32);
  morphSet.add(filletRibbon);
  trackMats(morphSet);

  // =========================================================================
  // SET 9: ARCHIVE_TO_MICROCT_TUNNEL (1957 brass microscope -> 2013 synchrotron micro-CT)
  // =========================================================================
  const histSet = sets.ARCHIVE_TO_MICROCT_TUNNEL;
  const brass1957 = cloneNodes(histGlb.scene, ['microscope_1957_brass']);
  const wood1957 = histGlb.scene.getObjectByName('mahogany_base_1957').clone(true);
  brass1957.position.set(-0.016, -0.024, -0.025);
  wood1957.position.set(-0.016, -0.024, -0.025);
  brass1957.scale.setScalar(0.88);
  wood1957.scale.setScalar(0.88);
  applyChitinMaterial(brass1957, { color: '#a87c34', metalness: 0.86, roughness: 0.30, clearcoat: 0.2, thinFilmNm: 0, patternMode: 1, patternScale: 220 });
  applyChitinMaterial(wood1957, { color: '#3c180c', roughness: 0.46, clearcoat: 0.4, thinFilmNm: 0, patternMode: 4, patternScale: 65 });
  histSet.add(brass1957, wood1957);

  // 1957 sepia specimen drawing plate (procedural canvas ink drawing — pure code!)
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 512; plateCanvas.height = 640;
  const pctx = plateCanvas.getContext('2d');
  const pg = pctx.createRadialGradient(256, 300, 40, 256, 320, 380);
  pg.addColorStop(0, '#e8d6b4'); pg.addColorStop(1, '#b89b70');
  pctx.fillStyle = pg; pctx.fillRect(0, 0, 512, 640);
  pctx.strokeStyle = '#4a2e18'; pctx.lineWidth = 4;
  pctx.beginPath(); pctx.arc(256, 310, 130, -0.9, 0.9); pctx.stroke();
  pctx.beginPath(); pctx.arc(256, 310, 108, -0.9, 0.9); pctx.stroke();
  for (let k = 0; k < 12; k++) {
    const th = -0.85 + (k / 11) * 1.70;
    pctx.save(); pctx.translate(256, 310); pctx.rotate(th);
    pctx.beginPath(); pctx.moveTo(108, -9); pctx.lineTo(136, -4); pctx.lineTo(136, 4); pctx.lineTo(108, 10); pctx.closePath(); pctx.stroke();
    pctx.restore();
  }
  pctx.font = 'italic 28px Georgia, serif'; pctx.fillStyle = '#4a2e18';
  pctx.fillText('Fig. 4 — Hind trochanter, 1957', 92, 560);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.0475));
  applyChitinMaterial(plateMesh, { color: '#e6d3ae', roughness: 0.75, patternMode: 0 });
  plateMesh.material.uniforms.uPatternMode.value = 0;
  // Blend sepia drawing via emissive map-like uniform: use a dedicated ShaderMaterial with texture
  const plateMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: plateTex }, uFade: { value: 1.0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform sampler2D uMap; uniform float uFade; varying vec2 vUv; void main(){ vec3 c=pow(texture2D(uMap,vUv).rgb,vec3(2.2))*0.85; gl_FragColor=vec4(c*uFade,1.0); }',
  });
  plateMesh.material = plateMat;
  plateMesh.scale.setScalar(0.82);
  plateMesh.position.set(0.019, -0.012, 0.016);
  plateMesh.rotation.y = -0.32;
  histSet.add(plateMesh);

  // 2013 synchrotron ring + carbon pin + translucent micro-CT Issus + high-speed frame strip
  const ring2013 = histGlb.scene.getObjectByName('synchrotron_ring_2013').clone(true);
  applyChitinMaterial(ring2013, { color: '#3ad4be', emissive: PAL.cyan, emissiveGain: 2.2, roughness: 0.25, patternMode: 0, receiveShadow: false });
  ring2013.scale.setScalar(0.23); // 73.6 mm -> 16.9 mm gantry ring fits 9:16 macro frame!
  ring2013.position.set(0, 0.0005, -0.005);
  histSet.add(ring2013);
  const pin2013 = histGlb.scene.getObjectByName('microct_pin_2013').clone(true);
  pin2013.scale.setScalar(0.26);
  pin2013.position.set(0, -0.0075, -0.001);
  applyChitinMaterial(pin2013, { color: '#2a3542', metalness: 0.6, roughness: 0.35, patternMode: 3, patternScale: 400 });
  histSet.add(pin2013);

  const ctNymph = buildIssusRigV18(kit, { uniqueMats: true, withGears: true, tint: '#5eead4', opacity: 0.50, emissive: '#1a8f80', emissiveGain: 0.45 });
  ctNymph.root.scale.setScalar(1.85);
  ctNymph.root.position.set(0, -0.0005, 0.001);
  ctNymph.root.rotation.z = 0.22;
  // Make CT nymph translucent cyan
  for (const m of Object.values(ctNymph.mats)) {
    m.transparent = true; m.depthWrite = false;
    m.uniforms.uOpacity.value = 0.55;
    m.uniforms.uEmissive.value.set(0.10, 0.55, 0.48);
    m.uniforms.uEmissiveGain.value = 0.55;
    m.uniforms.uReceiveShadow.value = 0.0;
  }
  histSet.add(ctNymph.root);
  // High-speed frame sequence strip (8 tiny ghosted takeoff silhouettes rising along arc)
  const hsStrip = new THREE.Group();
  for (let k = 0; k < 8; k++) {
    const ghost = new THREE.Mesh(new THREE.SphereGeometry(1.4 * MM, 10, 8));
    ghost.scale.set(1.5, 0.9, 0.8);
    ghost.scale.multiplyScalar(0.42);
    ghost.position.set(-5.2 * MM + k * 1.5 * MM, 5.8 * MM + Math.sin((k / 7) * Math.PI) * 3.4 * MM, -9 * MM);
    applyChitinMaterial(ghost, { color: '#3ad4be', emissive: PAL.cyan, emissiveGain: 0.8, transparent: true, opacity: 0.25 + 0.06 * k, patternMode: 0, receiveShadow: false });
    hsStrip.add(ghost);
  }
  histSet.add(hsStrip);
  const ctGearSlice = new THREE.Group();
  const sliceRing = new THREE.Mesh(new THREE.TorusGeometry(2.3 * MM, 0.09 * MM, 8, 48));
  applyChitinMaterial(sliceRing, { color: '#3ad4be', emissive: PAL.cyan, emissiveGain: 2.4, patternMode: 0, receiveShadow: false });
  ctGearSlice.add(sliceRing);
  const sliceMat = new THREE.MeshStandardMaterial({ color: '#8cf2e4', emissive: PAL.cyan, emissiveIntensity: 0.9, roughness: 0.32, transparent: true, opacity: 0.78 });
  const sliceStrip = new THREE.Mesh(kit.gearGeo.trochanter_L, sliceMat);
  sliceStrip.scale.setScalar(2.6);
  sliceStrip.position.set(-0.52 * MM, 0, 0);
  const sliceStripR = new THREE.Mesh(kit.gearGeo.trochanter_R, sliceMat);
  sliceStripR.scale.setScalar(2.6);
  sliceStripR.position.set(0.52 * MM, 0, 0);
  ctGearSlice.add(sliceStrip, sliceStripR);
  ctGearSlice.position.set(0, 6.2 * MM, 1.5 * MM);
  ctGearSlice.rotation.x = -0.22;
  histSet.add(ctGearSlice);
  trackMats(histSet);

  // Shadow rig across all sets
  const shadowRig = createScaleShadowRig(renderer, { mapSize: 1024, materials: allMaterials });
  const tmpSbColor = new THREE.Color();

  // =========================================================================
  // LIGHTING PRESETS PER SCENE (raking macro amber, canopy sun, slate mono, CT cyan)
  // =========================================================================
  function applySetLighting(sceneId, t, shotId = "") {
    const U = SHARED_LIGHT_UNIFORMS;
    let clearHex = 0x0d121a;
    let keyCol = '#ffd39a', keyInt = 2.25, fillInt = 0.55, rimCol = PAL.cyan, rimInt = 0.85;
    let skyCol = '#2c3a4a', skyInt = 0.45, gndCol = '#2a180c', gndInt = 0.30;
    let shadowStr = 0.62;
    let sbPow = 3.2, sbScale = 0.0035, sbOff = new THREE.Vector3(0.0012, 0.0022, 0.0018);
    let sbCol = '#ffe0b0';
    U.uFogStart.value = 1e6; U.uFogRange.value = 1e6;

    if (sceneId === 'TROCHANTER_MICRON_STAGE' || sceneId === 'ADULT_COXA_FRICTION_STAGE' || sceneId === 'CHITIN_STEEL_MORPH_ATELIER') {
      U.uKeyDir.value.set(0.55, 0.62, 0.56).normalize();
      U.uFillDir.value.set(-0.45, 0.25, 0.86).normalize();
      U.uRimDir.value.set(-0.62, 0.35, -0.70).normalize();
      if (sceneId === 'ADULT_COXA_FRICTION_STAGE') { rimInt = 1.05; sbCol = '#d8fff8'; }
      if (sceneId === 'CHITIN_STEEL_MORPH_ATELIER') { keyInt = 1.15; skyInt = 0.42; sbPow = 2.2; rimCol = '#e6eef8'; sbCol = '#fff0d8'; }
    } else if (sceneId === 'DEW_NETTLE_CANOPY') {
      clearHex = 0x101b14;
      U.uKeyDir.value.set(0.48, 0.74, 0.47).normalize();
      keyCol = '#fff0c2'; keyInt = 1.35; fillInt = 0.42; rimInt = 0.85;
      skyCol = '#587a68'; skyInt = 0.55; gndCol = '#243818'; gndInt = 0.30;
      sbScale = 0.028; sbPow = 1.1; sbOff.set(0.012, 0.020, 0.010);
    } else if (sceneId === 'BALLISTIC_SCHLIEREN_BAY') {
      clearHex = 0x0b1018;
      U.uKeyDir.value.set(0.35, 0.80, 0.48).normalize();
      keyInt = 1.25; fillInt = 0.35; skyInt = 0.40;
      sbScale = 0.85; sbPow = 1.2; sbOff.set(0.15, 0.45, 0.35);
    } else if (sceneId === 'TENDON_REENACTMENT_BENCH') {
      clearHex = 0x111822;
      U.uKeyDir.value.set(0.30, 0.85, 0.44).normalize();
      keyCol = '#f4f6fa'; keyInt = 1.20; fillInt = 0.38; rimCol = PAL.cyan; rimInt = 0.90;
      skyCol = '#3b4b60'; skyInt = 0.42;
      sbScale = 0.016; sbPow = 1.8; sbOff.set(0.004, 0.010, 0.007); sbCol = '#eef4ff';
    } else if (sceneId === 'FINAL_MOULT_CATHEDRAL') {
      clearHex = 0x090d14;
      const monoDrain = smoothstep(CUES.moult_start_t - 0.3, CUES.vacuum_t0, t);
      keyCol = '#ffd8a8'; keyInt = lerp(1.85, 2.4, monoDrain);
      fillInt = 0.55;
      rimCol = PAL.coral; rimInt = lerp(0.85, 2.3, smoothstep(CUES.vacuum_t1, CUES.gears_vanish_t + 0.1, t));
      skyCol = '#26303f'; skyInt = 0.30;
      sbScale = 0.012; sbPow = lerp(2.0, 0.55, monoDrain) + 1.6 * smoothstep(CUES.vacuum_t1, CUES.gears_vanish_t, t);
      sbOff.set(0.003, 0.006, 0.005);
    } else if (sceneId === 'INSTAR_REGENERATION_VAULT') {
      clearHex = 0x0d131c;
      keyInt = 1.25; fillInt = 0.40; rimInt = 0.85; skyInt = 0.42;
      sbScale = 0.026; sbPow = 1.5; sbOff.set(0.008, 0.016, 0.012);
    } else if (sceneId === 'ARCHIVE_TO_MICROCT_TUNNEL') {
      const to2013 = smoothstep(CUES.year_2013_t - 0.45, CUES.year_2013_t + 0.15, t);
      clearHex = to2013 > 0.5 ? 0x08141a : 0x160e08;
      keyCol = to2013 > 0.5 ? '#d8fffa' : '#ffd8a0';
      keyInt = lerp(2.1, 1.65, to2013);
      fillInt = lerp(0.55, 0.45, to2013);
      rimCol = PAL.cyan; rimInt = lerp(0.55, 1.35, to2013);
      skyCol = to2013 > 0.5 ? '#1d4a52' : '#5a4028'; skyInt = 0.55;
      sbScale = 0.08; sbPow = lerp(2.6, 2.2, to2013); sbOff.set(0.04, 0.08, 0.06);
    }

    U.uKeyColor.value.set(keyCol).multiplyScalar(keyInt);
    U.uFillColor.value.set('#ffe4c4').multiplyScalar(fillInt);
    U.uRimLightCol.value.set(rimCol).multiplyScalar(rimInt);
    U.uSkyColor.value.set(skyCol).multiplyScalar(skyInt);
    U.uGroundColor.value.set(gndCol).multiplyScalar(gndInt);
    U.uShadowStrength.value = shadowStr;
    scene.userData.clearHex = clearHex;

    // --- V18 physical studio light sync (Y-up world) ---
    // Reset every frame so parallel chunk workers starting mid-film are bit-deterministic!
    v18Key.color.set('#fff2dc');
    v18Rim.color.set('#ffd2a0');
    v18KeyDirW.set(-0.484, 0.616, 0.622).normalize();
    v18BackDirW.set(-0.653, 0.375, -0.658).normalize();
    let kI = 1.55, rI = 1.85, fI = 0.22, envI = 1.0;
    v18KeyDirW.set(-0.484, 0.616, 0.622).normalize();
    v18BackDirW.set(-0.653, 0.375, -0.658).normalize();
    v18Key.color.set('#fff2dc'); v18Rim.color.set('#ffd2a0');
    if (sceneId === 'DEW_NETTLE_CANOPY') {
      kI = 1.85; rI = 2.15; fI = 0.22; envI = 0.95;
      v18KeyDirW.set(0.38, 0.76, -0.52).normalize();
      v18BackDirW.set(-0.72, 0.55, 0.42).normalize();
      v18Key.color.set('#fff3df'); v18Rim.color.set('#ffe0b8');
    } else if (sceneId === 'BALLISTIC_SCHLIEREN_BAY') {
      kI = 1.15; rI = 1.45; fI = 0.30; envI = 0.65;
      v18KeyDirW.set(0.35, 0.80, 0.48).normalize();
    } else if (sceneId === 'TENDON_REENACTMENT_BENCH') {
      kI = 1.55; rI = 1.80; fI = 0.32; envI = 0.85;
      v18KeyDirW.set(0.30, 0.85, 0.44).normalize();
      v18Rim.color.set('#c8fff6');
    } else if (sceneId === 'FINAL_MOULT_CATHEDRAL') {
      const shedMacro = shotId === 'S16';
      kI = shedMacro ? 1.20 : 1.70; rI = shedMacro ? 1.55 : 2.10; fI = 0.24; envI = shedMacro ? 0.68 : 0.85;
      v18Rim.color.set('#ffb59a');
    } else if (sceneId === 'INSTAR_REGENERATION_VAULT') {
      kI = 1.45; rI = 1.75; fI = 0.34; envI = 0.90;
    } else if (sceneId === 'ADULT_COXA_FRICTION_STAGE') {
      kI = 1.55; rI = 1.90; fI = 0.24; envI = 0.95;
      v18Rim.color.set('#d8fff8');
    } else if (sceneId === 'ARCHIVE_TO_MICROCT_TUNNEL') {
      const isCt = t >= CUES.year_2013_t - 0.25;
      kI = isCt ? 1.35 : 1.60; rI = isCt ? 1.80 : 1.40; fI = 0.36; envI = isCt ? 0.75 : 0.85;
      v18Key.color.set(isCt ? '#d8fffa' : '#ffd8a0');
      v18Rim.color.set(isCt ? '#7ff5e4' : '#ffc890');
    }
    v18Key.intensity = kI; v18Rim.intensity = rI; v18Fill.intensity = fI;
    v18Key.position.copy(v18KeyDirW).multiplyScalar(0.08);
    v18Rim.position.copy(v18BackDirW).multiplyScalar(0.08);
    scene.environmentIntensity = envI;
    for (const m of kit.allV18Mats) {
      const vu = m.userData?.v18Uniforms;
      if (!vu) continue;
      if (vu.uKeyDir) vu.uKeyDir.value.copy(v18KeyDirW);
      if (vu.uBackDir) vu.uBackDir.value.copy(v18BackDirW);
      if (vu.uBacklightDir) vu.uBacklightDir.value.copy(v18BackDirW);
      if (vu.uTime) vu.uTime.value = t;
    }

    for (const m of allMaterials) {
      if (!m.uniforms?.uSoftboxCenter) continue;
      m.uniforms.uSoftboxCenter.value.copy(sbOff);
      m.uniforms.uSoftboxRight.value.set(sbScale, 0, 0);
      m.uniforms.uSoftboxUp.value.set(0, sbScale * 0.45, 0);
      tmpSbColor.set(sbCol);
      m.uniforms.uSoftboxColor.value.set(tmpSbColor.r, tmpSbColor.g, tmpSbColor.b);
      m.uniforms.uSoftboxPower.value = sbPow;
      m.uniforms.uTime.value = t;
      m.uniforms.uCamPos.value.copy(camera.position);
    }
  }

  const tmpP = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const eulerTmp = new THREE.Euler();

  // =========================================================================
  // CLOSED-FORM SEEK-SAFE WORLD STATE (pure function of `time`!)
  // =========================================================================
  function updateWorldState({ frame, time, activeSet, shotId, shotU, audioSub = 0, audioTrans = 0, isLoopSeam = false }) {
    const t = isLoopSeam ? 0.0 : time;
    for (const id of setIds) sets[id].visible = (id === activeSet);
    applySetLighting(activeSet, t, shotId);

    // Sub-frame camera pos uniform update AFTER director positioned camera
    for (const m of allMaterials) {
      if (m.uniforms?.uCamPos) m.uniforms.uCamPos.value.copy(camera.position);
      if (m.uniforms?.uHighlightPulse) m.uniforms.uHighlightPulse.value = 0.0;
      if (m.uniforms?.uMonoMix) m.uniforms.uMonoMix.value = 0.0;
    }

    for (const r of [nymphBay, nymphVault, ctNymph]) {
      if (r?.root.visible) r.setPose({ ...r.getPose(), timeSec: t });
    }
    let shadowHalf = 0.01;
    const shadowFocus = new THREE.Vector3(0, 0, 0);

    if (activeSet === 'TROCHANTER_MICRON_STAGE') {
      shadowHalf = 0.00075;
      // Conjugate rolling gear angle:
      // - S01/S02 (hook): slow raking roll ±3.5 deg (periodic across loop!)
      // - S07-S09 (mechanism): 12 sequential tooth engagements synced to `teeth_count_t`!
      let meshAngleDeg = 2.8 * periodicSin(t, 6);
      let highlight = 0.0;
      let hiCol = PAL.gold;
      if (t >= CUES.gear_strips_t - 0.2 && t <= 27.0) {
        const uTeeth = clamp((t - CUES.teeth_count_t) / 0.90);
        const stepIdx = Math.min(11, Math.floor(uTeeth * 12));
        const frac = uTeeth * 12 - stepIdx;
        // Ratchet step: smooth critical engage into each tooth pitch (360/12 = 30 deg on pitch arc)
        const arcPitchDeg = THREE.MathUtils.radToDeg((380 * UM) / PIVOT_R / 12); // ~9.07 deg
        // Before count starts (S07): slow raking mesh around center so teeth are ALREADY interlocked on camera!
        const preRoll = 2.2 * Math.sin((t - CUES.gear_strips_t) * 2.4);
        const engage = t >= CUES.teeth_count_t ? (stepIdx + smoothstep(0.0, 0.35, frac)) : 0.0;
        // 12 sequential engagements sweep ±2.2 tooth pitches (±20 deg) -> arcs remain interlocked throughout!
        meshAngleDeg = t >= CUES.teeth_count_t ? (engage / 11.0 - 0.5) * 4.4 * arcPitchDeg : preRoll;
        // At "thirty microseconds" -> high-speed conjugate oscillation through mesh zone (always engaged!)
        const lockU = smoothstep(CUES.sync_30us_t - 0.05, CUES.sync_30us_t + 0.12, t);
        const fastRoll = 19.0 * Math.sin((t - CUES.sync_30us_t) * 34.0);
        meshAngleDeg = lerp(meshAngleDeg, fastRoll, lockU);
        highlight = 0.25 * Math.exp(-Math.pow(frac - 0.15, 2) / 0.012) + 0.85 * Math.exp(-Math.pow((t - CUES.sync_30us_t) / 0.18, 2));
        hiCol = t >= CUES.sync_30us_t - 0.1 ? PAL.cyan : PAL.gold;
      }
      const rad = THREE.MathUtils.degToRad(meshAngleDeg);
      v18Gears.pivotL.rotation.z = rad;
      v18Gears.pivotR.rotation.z = -rad; // exact 1:1 conjugate counter-rotation!

      // Hero single-tooth insert on S07 probe? Show paired mesh by default; show single tooth if shotId S08 close-up
      heroTooth.visible = false;
      micronBarGrp.visible = (shotId === 'S01' || shotId === 'S02' || shotId === 'S28') ? false : true;
      for (const m of gearMats) {
        m.uniforms.uHighlightPulse.value = highlight;
        m.uniforms.uHighlightColor.value.copy(hexToVec3(hiCol));
      }
      membL.material.uniforms.uEmissiveGain.value = 0.005 + 0.04 * highlight;
      membR.material.uniforms.uEmissiveGain.value = membL.material.uniforms.uEmissiveGain.value;
      // Raking amber glint sweep across tooth bevels (periodic at loop!)
      const sweep = periodicSin(t, 5, 0.6);
      SHARED_LIGHT_UNIFORMS.uKeyDir.value.set(0.45 + 0.18 * sweep, 0.62, 0.64).normalize();
      v18KeyDirW.set(-0.484 + 0.10 * sweep, 0.616, 0.622).normalize();
      v18Key.position.copy(v18KeyDirW).multiplyScalar(0.08);
      for (const m of v18Gears.mats) if (m.userData?.v18Uniforms?.uKeyDir) m.userData.v18Uniforms.uKeyDir.value.copy(v18KeyDirW);
      gearDust.material.uniforms.uTime.value = t;

      // --- PILLAR 6 FEA INSERTS (Guilbert 2025) ---
      const uL = v18Gears.cuticleL.userData.v18Uniforms;
      const uR = v18Gears.cuticleR.userData.v18Uniforms;
      let feaMix = 0.0, feaOver = 0.0, deflUm = 0.0;
      if (shotId === 'S08') {
        // Labeled FEA insert: 3-tooth sharing (190 MPa safe) -> 1-tooth overload comparison (570 MPa > 490 MPa)
        feaMix = smoothstep(21.45, 21.75, t) * (1.0 - smoothstep(23.35, 23.70, t)) * 0.88;
        feaOver = smoothstep(22.55, 22.80, t);
        // Physical 1.21 um (3-tooth) -> 3.63 um (1-tooth); displayed at 12x magnification inside FEA insert!
        deflUm = lerp(1.21, 3.63, feaOver) * 12.0 * feaMix;
      } else if (shotId === 'S09') {
        // True 1:1 physical 1.21 um flank compliance pulse during 30 us high-speed sync lock
        deflUm = 1.21 * Math.exp(-Math.pow((t - CUES.sync_30us_t - 0.15) / 0.35, 2));
      }
      for (const uu of [uL, uR]) {
        uu.uFeaStressMix.value = feaMix;
        uu.uFeaOverload.value = feaOver;
        uu.uFeaDeflectUm.value = deflUm;
      }
      stageFracture.update(-1); // healthy nymph: tooth #4 intact (seamless loop S28 == S01!)
    } else if (activeSet === 'DEW_NETTLE_CANOPY') {
      shadowHalf = 0.018;
      shadowFocus.set(0, 0, 0);
      // Breathing abdomen + pleural arch load before takeoff at `meter_jump_t`
      const breathe = 0.012 * periodicSin(t, 36);
      const canopyBugScale = (shotId === 'S05') ? 1.65 : (shotId === 'S26') ? 1.15 : 1.0;
      nymphCanopy.root.scale.setScalar(canopyBugScale);
      nymphCanopy.root.rotation.set(0, -0.28, 0); // deterministic seek-safe pose reset!
      let ext = 0.0;
      let posX = 0, posY = 0.12 * MM, posZ = 0;
      // Takeoff happens in S03 around `meter_jump_t` + 0.05 (last 0.45s of S03)
      const launchT = CUES.meter_jump_t + 0.05;
      if (t > launchT - 0.55 && t <= launchT) {
        // Load & cock femora slightly deeper before snap
        ext = -0.08 * smoothstep(launchT - 0.55, launchT, t);
      } else if (t > launchT) {
        const tau = t - launchT;
        if (tau < 0.00201) {
          const c = phys.sampleCatapult('dead_nymph_pull', tau);
          ext = clamp((32 - c.femur_deg) / 50);
        } else {
          ext = 1.0;
          phys.sample('dead_nymph_pull', tau - 0.00201, 0, tmpP, tmpQ);
          posX = tmpP.x * 0.006; posY = 0.12 * MM + tmpP.y * 0.008; posZ = tmpP.y * 0.004;
        }
      }
      // S05 "Both hind legs must fire together" — deterministic crouch re-enactment on petiole (bug already flew away after S03!)
      if (shotId === 'S05') {
        posX = 0; posY = 0.12 * MM; posZ = 0;
        ext = -0.09 - 0.035 * Math.sin((t - 13.5) * Math.PI * 1.4);
      }
      // S26/S27 B8 "Next time one jumps, look closer" — back on leaf in calm crouch, cocks at loop return!
      if (t > 75.0) {
        if (shotId === 'S26') {
          posX = 0; posY = 0.12 * MM; posZ = 0;
          nymphCanopy.root.rotation.set(0.04, -0.35, 0.0);
        } else {
          posX = 0; posY = 0.12 * MM; posZ = 0;
          nymphCanopy.root.rotation.set(0, -0.28, 0);
        }
        ext = 0.04 * smoothstep(80.0, 83.5, t);
      }
      if (shotId === 'S05' || shotId === 'S26') {
        // Locked Pillar 2 elastic crouch: planted tarsi, -62 um dip, +13.5 deg gear counter-roll
        const cDemo = shotId === 'S05'
          ? 0.55 + 0.45 * Math.sin((t - 13.5) * Math.PI * 1.2)
          : smoothstep(75.6, 78.8, t) * (1.0 - 0.35 * smoothstep(80.5, 83.5, t));
        nymphCanopy.setPose({ crouch: clamp(0.25 + 0.75 * cDemo, 0, 1), extL: 0, extR: 0, timeSec: t });
      } else {
        nymphCanopy.setPose({ crouch: ext <= 0 ? clamp(0.32 - ext * 7.5, 0, 1) : 0.85 * (1 - clamp(ext * 3, 0, 1)), extL: Math.max(0, ext), extR: Math.max(0, ext), timeSec: t });
      }
      nymphCanopy.root.position.set(posX, posY, posZ);
      ruler5.visible = (shotId === 'S03');
      canopyDust.material.uniforms.uTime.value = t;
    } else if (activeSet === 'BALLISTIC_SCHLIEREN_BAY') {
      shadowHalf = 0.14;
      shadowFocus.set(0, 0.06, 0);
      const isYawShot = (shotId === 'S04' || shotId === 'S06');
      const isCompareShot = (shotId === 'S21');
      const isDeadProofArc = (shotId === 'S13' || shotId === 'S14');

      // Fit compressed diorama into each shot's actual 9:16 frustum (S04 wide 376mm, S06 tight 88mm, S13/14 265mm, S21 110mm)
      let sx = 0.22, sy = 0.55, sz = 0.5, dy = -0.045, nSc = 8.5, aSc = 7.0;
      if (isDeadProofArc) { sx = 0.23; sy = 0.56; dy = -0.085; nSc = 11.5; }
      else if (shotId === 'S04') { sx = 0.40; sy = 0.95; dy = -0.085; nSc = 11.0; }
      else if (shotId === 'S06') { sx = 0.095; sy = 0.30; dy = -0.026; nSc = 4.2; }
      else if (isCompareShot) { sx = 0.082; sy = 0.22; dy = -0.014; nSc = 3.6; aSc = 3.0; }
      balDiorama.scale.set(sx, sy, sz);
      balDiorama.position.set(0, dy, 0);
      nymphBay.root.scale.setScalar(nSc);
      adultBay.root.scale.setScalar(aSc);
      for (const g of nymphGhosts) g.scale.setScalar(nSc);
      for (const g of coralGhosts) g.scale.setScalar(nSc);
      for (const g of adultGhosts) g.scale.setScalar(aSc);

      arcGold.visible = !isCompareShot && !isYawShot;
      fids.visible = true;
      launchLeaf.visible = !isYawShot;
      spiralMesh.visible = isYawShot;
      yawArrow.visible = isYawShot;
      nymphBay.root.visible = !isCompareShot;
      adultBay.root.visible = isCompareShot;
      cyanArc.visible = isCompareShot;

      const setGhosts = (list, visible, fn) => {
        for (let k = 0; k < list.length; k++) {
          const g = list[k];
          const gu = shotU - (k + 1) * 0.055;
          g.visible = visible && gu > 0.01;
          if (g.visible) fn(g, gu);
        }
      };

      if (isYawShot) {
        // Counterfactual WITHOUT GEARS: asymmetric leg fire -> violent yaw corkscrew across mid-frame!
        const yawPos = (obj, uu) => {
          const uC = clamp(uu);
          // Follow the coral spiral mesh in diorama coords, transformed into world space!
          const lx = -0.5 + uC * 0.72;
          const ly = 0.02 + 0.22 * Math.sin(uC * Math.PI * 0.8) + 0.035 * Math.sin(uC * 22);
          const lz = 0.04 * Math.cos(uC * 22);
          obj.position.set(lx * sx, ly * sy + dy + (shotId === 'S06' ? 0.002 : 0.02), lz * sz + 0.008);
          obj.rotation.set(uC * 18.0, uC * 26.0, Math.sin(uC * 20) * 0.8);
        };
        const uYaw = 0.08 + 0.84 * shotU;
        yawPos(nymphBay.root, uYaw);
        nymphBay.setExtension(1.0, 0.38); // visible left/right leg desync!
        yawArrow.position.copy(nymphBay.root.position).add(new THREE.Vector3(0, nSc * 0.0032, 0.008));
        yawArrow.scale.setScalar(nSc * 0.055);
        yawArrow.rotation.set(Math.PI / 2, 0, t * 5.0);
        setGhosts(coralGhosts, true, (g, gu) => yawPos(g, 0.08 + 0.84 * gu));
        setGhosts(nymphGhosts, false, () => {});
        setGhosts(adultGhosts, false, () => {});
      } else if (isDeadProofArc) {
        // 3.9 m/s / 200x body dead-nymph proof arc (bullet-time stroboscopic flight along gold 1 m arc)
        const arcPos = (obj, uu) => {
          const uC = clamp(uu);
          obj.position.set((-0.5 + uC * 1.01) * sx, 4 * 0.359 * uC * (1 - uC) * sy + dy + 0.004, 0.004);
          obj.rotation.set(0, 0, THREE.MathUtils.degToRad(50 - 95 * uC));
        };
        const uFly = 0.06 + 0.88 * shotU;
        arcPos(nymphBay.root, uFly);
        nymphBay.setExtension(1.0);
        setGhosts(nymphGhosts, true, (g, gu) => arcPos(g, 0.06 + 0.88 * gu));
        setGhosts(coralGhosts, false, () => {});
        setGhosts(adultGhosts, false, () => {});
      } else if (isCompareShot) {
        // Side-by-side 3.9 m/s amber nymph (lower/front) vs 5.5 m/s cyan adult (higher/back)!
        nymphBay.root.visible = true;
        const nPos = (obj, uu) => {
          const uC = clamp(uu);
          obj.position.set((-0.5 + uC * 0.92) * sx, 4 * 0.359 * uC * (1 - uC) * sy * 0.72 + dy + 0.002, 0.008);
          obj.rotation.set(0, 0, THREE.MathUtils.degToRad(50 - 90 * uC));
        };
        const aPos = (obj, uu) => {
          const uC = clamp(uu);
          obj.position.set((-0.5 + uC * 1.06) * sx, 4 * 0.359 * uC * (1 - uC) * sy + dy + 0.004, -0.006);
          obj.rotation.set(0, 0, THREE.MathUtils.degToRad(52 - 95 * uC));
        };
        const uCmp = 0.10 + 0.78 * shotU;
        nPos(nymphBay.root, uCmp);
        aPos(adultBay.root, uCmp);
        nymphBay.setExtension(1.0);
        adultBay.setExtension(1.0);
        setGhosts(nymphGhosts, true, (g, gu) => nPos(g, 0.10 + 0.78 * gu));
        setGhosts(adultGhosts, true, (g, gu) => aPos(g, 0.10 + 0.78 * gu));
        setGhosts(coralGhosts, false, () => {});
      } else {
        setGhosts(nymphGhosts, false, () => {});
        setGhosts(adultGhosts, false, () => {});
        setGhosts(coralGhosts, false, () => {});
      }
      schlierenGrid.material.uniforms.uTime.value = t;
    } else if (activeSet === 'TENDON_REENACTMENT_BENCH') {
      shadowHalf = 0.010;
      shadowFocus.set(0, 0, 0);
      const pullU = smoothstep(CUES.tendon_pull_t - 0.10, CUES.dead_jump_t - 0.04, t);
      const snapT = CUES.dead_jump_t - 0.02;
      let extL = 0, extR = 0;
      let liftY = 0, moveX = 0;
      if (t < snapT) {
        // Pulling ONLY left tendon: before gear engagement left femur flexes 4 deg while right stays cocked,
        // then gear strip catches at pullU > 0.35 and drives BOTH legs in perfect 1:1 mirror!
        const flexOnly = 0.10 * smoothstep(0.0, 0.35, pullU);
        extL = -flexOnly;
        extR = 0.0;
        forceps.position.y = -0.2 * MM + pullU * 1.8 * MM;
      } else {
        const tau = t - snapT;
        if (tau < 0.00201) {
          const c = phys.sampleCatapult('dead_nymph_pull', tau);
          extL = extR = clamp((32 - c.femur_deg) / 50);
          liftY = c.y_m; moveX = c.x_m;
        } else {
          extL = extR = 1.0;
          const ft = (tau - 0.00201) * 0.00045; // 1000 fps bullet-time: bug lifts ~2 mm off cork during S12!
          phys.sample('dead_nymph_pull', ft, 0, tmpP, tmpQ);
          liftY = tmpP.y; moveX = tmpP.x;
        }
        forceps.position.y = 1.6 * MM;
      }
      nymphLab.setPose({ crouch: 0.35 + 0.60 * pullU * (t < snapT ? 1 : 0), extL: Math.max(0, extL), extR: Math.max(0, extR), timeSec: t });
      if (nymphLab.gears) {
        const complianceUm = 1.21 * pullU * (1.0 - smoothstep(snapT, snapT + 0.00201, t));
        nymphLab.gears.cuticleL.userData.v18Uniforms.uFeaDeflectUm.value = complianceUm;
        nymphLab.gears.cuticleR.userData.v18Uniforms.uFeaDeflectUm.value = complianceUm;
      }
      nymphLab.root.position.set(moveX, 0.05 * MM + liftY, 0);
      tendonThread.scale.y = 1.0 + pullU * 0.28;
      tendonThread.traverse((o) => {
        if (o.isMesh) o.material.uniforms.uEmissiveGain.value = 1.2 + 0.9 * pullU + 1.5 * audioTrans;
      });
    } else if (activeSet === 'FINAL_MOULT_CATHEDRAL') {
      shadowHalf = 0.008;
      const inShedMacro = (shotId === 'S16');
      if (!inShedMacro) moultGearStage.visible = false;
      huskL.root.visible = !inShedMacro;
      huskR.root.visible = !inShedMacro;
      emergingAdult.root.visible = !inShedMacro;
      shedStage.visible = false; // V18 moultGearStage + Rapier shards replace V17 85 mm dome & white teeth
      if (!inShedMacro) {
        // Metamorphosis inside final moult: husk splits left/right as pale adult swells out
        const split = smoothstep(38.95, CUES.vacuum_t0 + 0.20, t);
        huskL.root.position.set(-split * 4.2 * MM, -split * 1.0 * MM, -2.2 * MM);
        huskR.root.position.set(split * 4.2 * MM, -split * 1.0 * MM, -2.2 * MM);
        huskL.root.rotation.set(0, 0.35 + split * 0.75, split * 0.45);
        huskR.root.rotation.set(0, -0.35 - split * 0.75, -split * 0.45);
        emergingAdult.root.rotation.set(-0.30, 2.35, 0.12);
        emergingAdult.root.position.set(0, lerp(-0.4 * MM, 0.5 * MM, split), lerp(-1.2 * MM, 0.6 * MM, split));
        emergingAdult.root.scale.setScalar(lerp(0.95, 1.18, easeOutQuart(split)));
        emergingAdult.setExtension(0.12);
        const mono = smoothstep(CUES.moult_start_t - 0.3, CUES.vacuum_t0, t);
        for (const m of allMaterials) if (m.uniforms?.uMonoMix) m.uniforms.uMonoMix.value = mono;
      } else {
        // 240 Hz cannon-es shed teeth playback! Center arc apex (x=0.20, y=-0.20) at origin!
        shadowHalf = 0.0022;
        shedStage.position.set(0, 0.0001, 0.0004);
        const tau = Math.max(0, t - (CUES.gears_vanish_t - 0.05));
        const bulletTau = tau * 0.22; // 240 Hz bullet-time!
        for (let k = 0; k < 12; k++) {
          phys.sample('shed_teeth', bulletTau, k, tmpP, tmpQ);
          shedTeethMeshes[k].position.copy(tmpP);
          shedTeethMeshes[k].quaternion.copy(tmpQ);
        }
        phys.sample('shed_teeth', bulletTau, 12, tmpP, tmpQ);
        coxaDome.position.copy(tmpP);
        const shedFlash = Math.exp(-Math.pow((t - CUES.gears_vanish_t - 0.12) / 0.35, 2));
        for (const holder of shedTeethMeshes) {
          holder.traverse((o) => {
            if (o.isMesh && o.material.uniforms?.uHighlightPulse) {
              o.material.uniforms.uHighlightPulse.value = 0.22 + 0.55 * shedFlash;
              o.material.uniforms.uHighlightColor.value.copy(hexToVec3(t < CUES.gears_vanish_t + 0.25 ? PAL.coral : '#eef3fa'));
            }
          });
        }
        shedBacking.visible = false; // V18 hero gear pair replaces V17 flat orange backing!
        moultGearStage.visible = true;
        // Pre-shed micro-tension roll, then at gears_vanish_t BOTH nymphal trochanter gears physically
        // unmesh, peel outward & gravity-drop out of frame -> smooth adult coxal condyles revealed!
        const preRoll = smoothstep(CUES.gears_vanish_t - 0.35, CUES.gears_vanish_t, t) * 0.08;
        const shedU = clamp((t - CUES.gears_vanish_t) / 1.12);
        const g = shedU * shedU; // gravity accel from rest at release
        for (const [piv, sx] of [[moultGearsV18.pivotL, -1], [moultGearsV18.pivotR, 1]]) {
          piv.position.set(sx * (200 * UM + 0.30 * MM * shedU), -0.08 * MM * shedU - 1.35 * MM * g, 0.14 * MM * shedU);
          piv.rotation.set(sx * -0.85 * g, sx * 0.55 * g, sx * -(preRoll + 0.26 * shedU + 1.25 * g));
          piv.visible = shedU < 0.995;
        }
        const revealU = smoothstep(0.04, 0.55, shedU);
        adultPivotL.scale.copy(adultPivotL.userData.baseScale).multiplyScalar(lerp(0.84, 1.0, revealU));
        adultPivotR.scale.copy(adultPivotR.userData.baseScale).multiplyScalar(lerp(0.84, 1.0, revealU));
        // Mid-flank 5th-tooth snap fires right as exuvia teeth release; snapped splinters ride the falling L gear
        moultFractV18.update(t - (CUES.gears_vanish_t - 0.12));
        if (shedU > 0) {
          moultFractV18.flyGrp.position.copy(moultGearsV18.pivotL.position);
          moultFractV18.flyGrp.quaternion.copy(moultGearsV18.pivotL.quaternion);
          moultFractV18.flyGrp.visible = shedU < 0.85;
        } else {
          moultFractV18.flyGrp.position.set(0, 0, 0);
          moultFractV18.flyGrp.quaternion.identity();
          moultFractV18.flyGrp.visible = true;
        }
        // EXACT audio-matched sim clock (13 contacts at 42.899 / 43.246 / 43.594 s) — zero AV-sync change!
        const shedTauSim = Math.min(0.014, Math.max(0, (t - (CUES.gears_vanish_t - 0.30)) * 0.012));
        const flakeFall = Math.max(0, t - (CUES.gears_vanish_t + 0.74)); // after final Rapier contact (43.594s), gravity takes flakes down
        for (let i = 0; i < moultShardsV18.length; i++) {
          moultShardsV18[i].visible = shedTauSim > 0 && shedU < 0.995;
          if (kit.sampleP6('moult_shed', shedTauSim, i, tmpP, tmpQ)) {
            moultShardsV18[i].position.copy(tmpP).sub(shedBakeOrigin).add(shedNipOrigin);
            moultShardsV18[i].position.x += (i - 3) * 0.045 * MM * flakeFall;
            moultShardsV18[i].position.y -= 1.9 * MM * flakeFall * flakeFall;
            moultShardsV18[i].quaternion.copy(tmpQ);
            if (flakeFall > 0) moultShardsV18[i].rotateX(flakeFall * (2.0 + i * 0.35));
          }
        }
        // Vacuum drains color to monochrome; once gears are thrown away, warm adult cuticle blooms back!
        const monoBack = lerp(0.85, 0.22, smoothstep(CUES.gears_vanish_t + 0.05, CUES.gears_vanish_t + 0.95, t));
        for (const m of allMaterials) if (m.uniforms?.uMonoMix) m.uniforms.uMonoMix.value = monoBack;
      }
      moultDust.material.uniforms.uTime.value = t;
    } else if (activeSet === 'ADULT_COXA_FRICTION_STAGE') {
      shadowHalf = 0.0008;
      adultClose.root.visible = (shotId === 'S17');
      coxaPair.visible = true;
      coxaPair.scale.setScalar(shotId === 'S17' ? 1.15 : 1.85);
      coxaPair.position.set(shotId === 'S17' ? 0.15 * MM : 0.0, shotId === 'S17' ? -0.25 * MM : 0.0, shotId === 'S17' ? 0.8 * MM : 0.0);
      // Cyan friction micro-ridges slide & lock under load!
      const lockU = smoothstep(CUES.friction_t - 0.15, CUES.friction_t + 0.35, t);
      const slide = Math.sin(clamp((t - CUES.adult_nogears_t) * 3.0, 0, Math.PI)) * 18 * UM;
      ridgeGrpL.position.x = slide * (1 - lockU);
      ridgeGrpR.position.x = -slide * (1 - lockU);
      for (const m of ridgeMats) {
        m.uniforms.uEmissiveGain.value = (shotId === 'S17' ? 0.06 : 0.25) + (shotId === 'S17' ? 0.25 : 1.05) * lockU + 0.25 * audioTrans;
      }
      adultClose.setExtension(0.15 + 0.25 * lockU);
    } else if (activeSet === 'INSTAR_REGENERATION_VAULT') {
      shadowHalf = 0.024;
      shadowFocus.set(0, 0.001, -0.004);
      const isTopDownRepair = (shotId === 'S19');
      if (isTopDownRepair) {
        nymphVault.root.rotation.y = 0.35;
        adultVault.root.rotation.y = -0.35;
        nymphVault.root.position.set(-1.18 * MM, 0.15 * MM, 0.2 * MM);
        nymphVault.root.scale.setScalar(0.58);
        adultVault.root.position.set(1.18 * MM, 0.15 * MM, 0.1 * MM);
        adultVault.root.scale.setScalar(0.46);
        brokenChip.position.set(-1.25 * MM, 2.2 * MM, 0.8 * MM);
        regenTooth.position.set(-2.0 * MM, 2.2 * MM, 0.6 * MM);
      } else {
        nymphVault.root.position.set(-3.4 * MM, 1.0 * MM, 0.5 * MM);
        nymphVault.root.scale.setScalar(1.62);
        nymphVault.root.rotation.y = 2.35; // face outward-left (versus pose!)
        adultVault.root.position.set(3.4 * MM, 1.0 * MM, 0.3 * MM);
        adultVault.root.scale.setScalar(1.26);
        adultVault.root.rotation.y = 0.75; // face camera-right 3/4
        brokenChip.position.set(-3.2 * MM, 3.4 * MM, 1.2 * MM);
        regenTooth.position.set(-4.6 * MM, 3.4 * MM, 1.0 * MM);
      }
      for (let k = 0; k < instarHusks.length; k++) {
        instarHusks[k].root.visible = !isTopDownRepair || k < 3;
      }
      nymphVault.setExtension(0.05);
      adultVault.setExtension(0.05);
      // Sequential moult regeneration glow sweeping across 5 instars at `broken_tooth_t`
      for (let k = 0; k < instarHusks.length; k++) {
        const ping = Math.exp(-Math.pow((t - (CUES.broken_tooth_t + 0.35 + k * 0.16)) / 0.14, 2));
        for (const m of Object.values(instarHusks[k].mats)) {
          if (m.uniforms?.uHighlightPulse) {
            m.uniforms.uHighlightPulse.value = 0.55 * ping;
            m.uniforms.uHighlightColor.value.copy(hexToVec3(PAL.gold));
          }
        }
      }
      brokenMat.uniforms.uEmissiveGain.value = 0.25 + 0.8 * Math.exp(-Math.pow((t - CUES.adult_cant_t) / 0.30, 2));
      brokenChip.rotation.y = 0.2 + periodicSin(t, 4) * 0.3;
      regenTooth.rotation.y = periodicSin(t, 4, 1.2) * 0.3;
      // Bar pillars grow in B6 speed compare
      const grow = shotId === 'S19' ? 0.35 : smoothstep(CUES.friction_t - 0.2, CUES.adult_55_t, t);
      barNymph.scale.y = Math.max(0.05, grow);
      barAdult.scale.y = Math.max(0.05, grow);
      barNymph.position.y = -1.35 * MM + (3.9 * MM * barNymph.scale.y) * 0.5;
      barAdult.position.y = -1.35 * MM + (5.5 * MM * barAdult.scale.y) * 0.5;
      barNymph.visible = !isTopDownRepair;
      barAdult.visible = !isTopDownRepair;
    } else if (activeSet === 'CHITIN_STEEL_MORPH_ATELIER') {
      shadowHalf = 0.0028;
      const morphU = smoothstep(CUES.one_way_t - 0.2, CUES.root_fillets_t + 0.4, t);
      steelGear.rotation.z = -t * 0.35;
      morphChitinStrip.rotation.z = Math.sin(t * 0.8) * 0.08;
      // As morph advances, steel takes on warm amber reflection & chitin gains metallic glint
      steelGear.traverse((o) => {
        if (o.isMesh) {
          o.material.uniforms.uBaseColor.value.set(lerp(0.55, 0.72, morphU), lerp(0.59, 0.64, morphU), lerp(0.65, 0.62, morphU));
        }
      });
      filletRibbon.visible = t >= CUES.root_fillets_t - 0.25;
      morphChitinMat.userData.v18Uniforms.uFeaStressMix.value = 0.85 * smoothstep(CUES.one_way_t - 0.1, CUES.root_fillets_t + 0.2, t);
      morphChitinMat.userData.v18Uniforms.uFeaOverload.value = 0.35;
      filletRibbon.traverse((o) => {
        if (o.isMesh) o.material.uniforms.uEmissiveGain.value = 0.8 + 1.4 * Math.exp(-Math.pow((t - CUES.root_fillets_t - 0.1) / 0.35, 2));
      });
    } else if (activeSet === 'ARCHIVE_TO_MICROCT_TUNNEL') {
      shadowHalf = 0.06;
      const to2013 = smoothstep(CUES.year_2013_t - 0.35, CUES.year_2013_t + 0.20, t);
      const is2013 = t >= CUES.year_2013_t - 0.25;
      brass1957.visible = !is2013;
      wood1957.visible = !is2013;
      plateMesh.visible = !is2013;
      plateMat.uniforms.uFade.value = 1.0 - to2013 * 0.6;
      ring2013.visible = is2013;
      pin2013.visible = is2013;
      ctNymph.root.visible = is2013;
      hsStrip.visible = is2013;
      ctGearSlice.visible = is2013;
      if (is2013) {
        ctGearSlice.rotation.z = Math.sin(t * 0.9) * 0.18;
        ring2013.rotation.z = t * 0.45;
        ring2013.rotation.y = Math.sin(t * 0.7) * 0.25;
        ctNymph.root.rotation.y = -0.4 + Math.sin(t * 0.8) * 0.35;
        ctNymph.setExtension(0.25 + 0.75 * smoothstep(0.2, 0.9, Math.sin(t * 1.4) * 0.5 + 0.5));
        // X-ray scan plane sweeping vertically
        for (const m of Object.values(ctNymph.mats)) {
          if (m.uniforms?.uHighlightPulse) {
            m.uniforms.uHighlightPulse.value = 0.15 + 0.35 * Math.exp(-Math.pow((t - CUES.year_2013_t) / 0.25, 2));
            m.uniforms.uHighlightColor.value.copy(hexToVec3(PAL.cyan));
          }
        }
      }
    }

    // Render scale-adaptive PCF shadow map for active set
    shadowRig.updateShadowMap(scene, shadowFocus, shadowHalf);
  }

  allMaterials.push(...kit.allV18Mats);
  return {
    scene,
    sets,
    phys,
    kit,
    allMaterials,
    updateWorldState,
  };
}
