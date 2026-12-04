import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  solveTwoBoneIKPositions,
  createCylindricalGodRayBeam,
  createImpactShockwaveRing,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  ATMOSPHERE_UNIFORMS,
  createGargantuaSkyRenderer,
  enhanceKairosMaterial,
  setKairosScan,
  createRiverWaterMaterial,
  createRiverMistField,
} from './kairos_shaders.js';

export const FPS = 30;
export const DURATION_S = 16.0;
export const TOTAL_FRAMES = Math.round(FPS * DURATION_S); // 480

const ASSET_BASE = '/projects/kairos-singularity-v15/assets_glb';
const UP_Y = new THREE.Vector3(0, 1, 0);

function smoothstep(a, b, x) {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function fract(x) {
  return x - Math.floor(x);
}

function makeKaptonCrinkleNormal() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  let seed = 1337;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const crease = Math.abs(Math.sin(x * 0.11 + Math.sin(y * 0.07) * 2.4)) * 0.4
        + Math.abs(Math.sin(y * 0.13 + Math.cos(x * 0.09) * 2.0)) * 0.4;
      h[y * S + x] = crease + rnd() * 0.35;
    }
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)];
      const dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
      const n = new THREE.Vector3(-dx * 2.2, -dy * 2.2, 1.0).normalize();
      const i = (y * S + x) * 4;
      img.data[i] = Math.round((n.x * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((n.y * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((n.z * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

export async function createKairosWorld(renderer, W, H, { skyScale = 0.5, reflectScale = 0.33, geodesicSteps = 56 } = {}) {
  const manifest = await fetch(`${ASSET_BASE}/world_manifest.json`).then((r) => r.json());
  const heightBuf = new Float32Array(await fetch(`${ASSET_BASE}/canyon_height.bin`).then((r) => r.arrayBuffer()));

  const draco = new DRACOLoader();
  draco.setDecoderPath('/tools/monarch-v6-imax-sdk/draco/');
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(draco);

  const texLoader = new THREE.TextureLoader();
  const [albedoTex, rockNormal, rockGrain, chassisGlb, legsGlb, monolithGlb, probeGlb, mesasGlb] = await Promise.all([
    texLoader.loadAsync(`${ASSET_BASE}/canyon_albedo.jpg`),
    texLoader.loadAsync(`${ASSET_BASE}/rock_detail_normal.jpg`),
    texLoader.loadAsync(`${ASSET_BASE}/rock_grain.jpg`),
    gltfLoader.loadAsync(`${ASSET_BASE}/walker_chassis.glb`),
    gltfLoader.loadAsync(`${ASSET_BASE}/walker_leg_parts.glb`),
    gltfLoader.loadAsync(`${ASSET_BASE}/monolith_halo.glb`),
    gltfLoader.loadAsync(`${ASSET_BASE}/orbital_probe.glb`),
    gltfLoader.loadAsync(`${ASSET_BASE}/canyon_mesas.glb`),
  ]);

  albedoTex.flipY = false;
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = 4;
  rockNormal.wrapS = rockNormal.wrapT = THREE.RepeatWrapping;
  rockGrain.wrapS = rockGrain.wrapT = THREE.RepeatWrapping;
  rockGrain.colorSpace = THREE.SRGBColorSpace;

  // Selective HDR PMREM environment for polished metals only (V15 SwiftShader guard)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const sky = createGargantuaSkyRenderer(renderer, W, H, { scale: skyScale, steps: geodesicSteps });
  const bhDir = new THREE.Vector3(0.085, 0.37, -0.925).normalize();
  ATMOSPHERE_UNIFORMS.uSunDirWorld.value.copy(bhDir);

  // ===========================================================================
  // CANYON SCENE
  // ===========================================================================
  const canyonScene = new THREE.Scene();
  canyonScene.background = null;

  const N = manifest.terrain.grid_n;
  const { x_min, x_max, z_min, z_max } = manifest.terrain;
  const dxGrid = (x_max - x_min) / (N - 1);
  const dzGrid = (z_max - z_min) / (N - 1);

  function sampleHeight(x, z) {
    const fx = THREE.MathUtils.clamp((x - x_min) / dxGrid, 0, N - 1.001);
    const fz = THREE.MathUtils.clamp((z - z_min) / dzGrid, 0, N - 1.001);
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const tx = fx - ix, tz = fz - iz;
    const h00 = heightBuf[iz * N + ix];
    const h10 = heightBuf[iz * N + ix + 1];
    const h01 = heightBuf[(iz + 1) * N + ix];
    const h11 = heightBuf[(iz + 1) * N + ix + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  // Build terrain BufferGeometry directly from Python Float32 heightfield
  const tPos = new Float32Array(N * N * 3);
  const tNrm = new Float32Array(N * N * 3);
  const tUv = new Float32Array(N * N * 2);
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const idx = iz * N + ix;
      const x = x_min + ix * dxGrid;
      const z = z_min + iz * dzGrid;
      tPos[idx * 3] = x;
      tPos[idx * 3 + 1] = heightBuf[idx];
      tPos[idx * 3 + 2] = z;
      const hL = heightBuf[iz * N + Math.max(0, ix - 1)];
      const hR = heightBuf[iz * N + Math.min(N - 1, ix + 1)];
      const hD = heightBuf[Math.max(0, iz - 1) * N + ix];
      const hU = heightBuf[Math.min(N - 1, iz + 1) * N + ix];
      const nrm = new THREE.Vector3(-(hR - hL) / (2 * dxGrid), 1.0, -(hU - hD) / (2 * dzGrid)).normalize();
      tNrm[idx * 3] = nrm.x; tNrm[idx * 3 + 1] = nrm.y; tNrm[idx * 3 + 2] = nrm.z;
      tUv[idx * 2] = ix / (N - 1);
      tUv[idx * 2 + 1] = iz / (N - 1);
    }
  }
  const tIdx = new Uint32Array((N - 1) * (N - 1) * 6);
  let ptr = 0;
  for (let iz = 0; iz < N - 1; iz++) {
    for (let ix = 0; ix < N - 1; ix++) {
      const a = iz * N + ix;
      const b = a + 1;
      const c = a + N;
      const d = c + 1;
      // Counter-clockwise seen from +Y: (a->c->b) gives cross(+Z, +X) = +Y upward!
      tIdx[ptr++] = a; tIdx[ptr++] = c; tIdx[ptr++] = b;
      tIdx[ptr++] = b; tIdx[ptr++] = c; tIdx[ptr++] = d;
    }
  }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  terrainGeo.setAttribute('normal', new THREE.BufferAttribute(tNrm, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(tUv, 1));
  terrainGeo.setIndex(new THREE.BufferAttribute(tIdx, 1));
  terrainGeo.computeBoundingSphere();

  const terrainNormal = rockNormal.clone();
  terrainNormal.needsUpdate = true;
  terrainNormal.repeat.set(24, 26);
  const terrainMat = enhanceKairosMaterial(new THREE.MeshStandardMaterial({
    map: albedoTex,
    normalMap: terrainNormal,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.88,
    metalness: 0.02,
  }));
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  terrain.name = 'Canyon_Terrain';
  canyonScene.add(terrain);

  // Planar reflection target (HDR)
  const rw = Math.max(160, Math.round(W * reflectScale));
  const rh = Math.max(90, Math.round(H * reflectScale));
  const reflRT = new THREE.WebGLRenderTarget(rw, rh, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: true,
  });
  const reflCam = new THREE.PerspectiveCamera();

  const waterNormal = rockNormal.clone();
  waterNormal.needsUpdate = true;
  waterNormal.repeat.set(30, 30);
  const waterMat = createRiverWaterMaterial({ skyTexture: sky.rt.texture, reflectTexture: reflRT.texture, rockNormal: waterNormal });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(300, 320, 1, 1), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.0, -70);
  water.receiveShadow = false;
  water.name = 'River_Water';
  canyonScene.add(water);

  // Lighting: warm grazing accretion-disk key + cool silver sky fill + riverbank bounce
  const sunKey = new THREE.DirectionalLight(new THREE.Color(1.0, 0.74, 0.50), 2.8);
  sunKey.position.copy(bhDir).multiplyScalar(140);
  sunKey.target.position.set(0, 4, -12);
  sunKey.castShadow = true;
  sunKey.shadow.mapSize.set(2048, 2048);
  sunKey.shadow.camera.left = -42;
  sunKey.shadow.camera.right = 42;
  sunKey.shadow.camera.top = 45;
  sunKey.shadow.camera.bottom = -25;
  sunKey.shadow.camera.near = 20;
  sunKey.shadow.camera.far = 260;
  sunKey.shadow.bias = -0.0006;
  sunKey.shadow.normalBias = 0.08;
  canyonScene.add(sunKey, sunKey.target);

  const hemi = new THREE.HemisphereLight(new THREE.Color(0.48, 0.53, 0.68), new THREE.Color(0.20, 0.12, 0.10), 0.45);
  canyonScene.add(hemi);
  const rimFill = new THREE.DirectionalLight(new THREE.Color(0.70, 0.78, 0.95), 0.32);
  rimFill.position.set(25, 18, 60);
  canyonScene.add(rimFill);

  const monolithGlowLight = new THREE.PointLight(new THREE.Color(1.0, 0.62, 0.22), 0.0, 55, 1.6);
  monolithGlowLight.position.set(-3.5, 12.0, -14.0);
  canyonScene.add(monolithGlowLight);

  // ===========================================================================
  // Material upgrader for Python GLBs
  // ===========================================================================
  function upgradeGlbMaterials(root, overrides = {}, { scan = false, envGlossy = true } = {}) {
    const mats = {};
    const byName = {};
    root.traverse((obj) => {
      if (obj.name) byName[obj.name] = obj;
      if (!obj.isMesh) return;
      const src = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const mName = ((src && src.name) || obj.name).replace(/_\d+$/, '');
      const ov = overrides[mName] || overrides[obj.name] || {};
      const colAttr = obj.geometry.getAttribute('color');
      const useVCol = !!colAttr && ov.ignoreVertexColors !== true;
      if (useVCol && !obj.geometry.userData._aoSoft) {
        for (let i = 0; i < colAttr.count; i++) {
          colAttr.setXYZ(
            i,
            THREE.MathUtils.lerp(1.0, colAttr.getX(i), 0.55),
            THREE.MathUtils.lerp(1.0, colAttr.getY(i), 0.55),
            THREE.MathUtils.lerp(1.0, colAttr.getZ(i), 0.55)
          );
        }
        colAttr.needsUpdate = true;
        obj.geometry.userData._aoSoft = true;
      }
      const isMetal = (ov.metalness ?? src?.metalness ?? 0.1) >= 0.25;
      const nrm = rockNormal.clone();
      nrm.needsUpdate = true;
      nrm.repeat.set(ov.normalRepeat ?? 3, ov.normalRepeat ?? 3);
      const mat = new THREE.MeshPhysicalMaterial({
        color: ov.color !== undefined ? new THREE.Color(ov.color) : (src?.color?.clone() ?? new THREE.Color(0.5, 0.5, 0.5)),
        map: ov.map ?? null,
        normalMap: ov.normalMap !== undefined ? ov.normalMap : (ov.useRockNormal ? nrm : null),
        normalScale: new THREE.Vector2(ov.normalScale ?? 0.5, ov.normalScale ?? 0.5),
        metalness: ov.metalness ?? src?.metalness ?? 0.1,
        roughness: ov.roughness ?? src?.roughness ?? 0.5,
        clearcoat: ov.clearcoat ?? 0.0,
        clearcoatRoughness: ov.clearcoatRoughness ?? 0.25,
        sheen: ov.sheen ?? 0.0,
        emissive: new THREE.Color(ov.emissive ?? '#000000'),
        emissiveIntensity: ov.emissiveIntensity ?? 0.0,
        vertexColors: useVCol,
        envMap: envGlossy && (isMetal || (ov.roughness ?? 1) < 0.32) ? envTex : null,
        envMapIntensity: ov.envMapIntensity ?? 0.65,
      });
      enhanceKairosMaterial(mat, { scan: scan || !!ov.scan });
      obj.material = mat;
      obj.castShadow = ov.castShadow !== undefined ? ov.castShadow : true;
      obj.receiveShadow = ov.receiveShadow !== undefined ? ov.receiveShadow : true;
      mats[mName] = mat;
    });
    return { byName, mats };
  }

  // ===========================================================================
  // Mesas & Riverbank Boulders (shared geometry clones, deterministic placement)
  // ===========================================================================
  const mesaLib = {};
  mesasGlb.scene.traverse((o) => { if (o.isMesh) mesaLib[o.name] = o; });
  const mesaGroup = new THREE.Group();
  const mesaPlacements = [
    // [proto, x, z, scaleXZ, scaleY, yawDeg] — wide open central sky notch so Gargantua reads fully!
    ['Mesa_B', -66, -34, 1.15, 1.05, 20],
    ['Mesa_A', -52, 16, 1.05, 0.85, 140],
    ['Mesa_C', -40, 58, 1.20, 1.10, 75],
    ['Mesa_A', -78, -82, 1.35, 1.15, 220],
    ['Mesa_B', -46, -118, 1.10, 0.95, 310],
    ['Mesa_C', -92, -136, 1.80, 1.30, 45],
    ['Mesa_B', 70, -30, 1.20, 0.98, 190],
    ['Mesa_A', 56, 18, 1.10, 0.88, 300],
    ['Mesa_C', 42, 60, 1.25, 1.05, 12],
    ['Mesa_A', 80, -80, 1.30, 1.12, 95],
    ['Mesa_B', 52, -122, 1.15, 1.00, 160],
    ['Mesa_C', 96, -142, 1.90, 1.35, 260],
    ['Mesa_A', -22, -185, 1.50, 0.50, 10],
    ['Mesa_B', 30, -192, 1.40, 0.46, 80],
  ];
  const mesaMatCache = {};
  for (const [proto, x, z, sxz, sy, yaw] of mesaPlacements) {
    const src = mesaLib[proto];
    if (!src) continue;
    if (!mesaMatCache[proto]) {
      const holder = new THREE.Group();
      const clone0 = src.clone();
      holder.add(clone0);
      const rockN = rockNormal.clone();
      rockN.needsUpdate = true;
      rockN.repeat.set(5, 5);
      upgradeGlbMaterials(holder, {
        canyon_strata: { map: rockGrain, normalMap: rockN, normalScale: 0.9, roughness: 0.88, metalness: 0.02, castShadow: false },
      });
      mesaMatCache[proto] = clone0.material;
    }
    const m = new THREE.Mesh(src.geometry, mesaMatCache[proto]);
    const groundY = Math.min(sampleHeight(x, z), 6.0);
    m.position.set(x, groundY - 2.5, z);
    m.scale.set(sxz, sy, sxz);
    m.rotation.y = THREE.MathUtils.degToRad(yaw);
    m.receiveShadow = true;
    m.castShadow = false;
    mesaGroup.add(m);
  }
  // Boulders along banks
  let bSeed = 77;
  const bRnd = () => { bSeed = (bSeed * 1664525 + 1013904223) >>> 0; return bSeed / 4294967296; };
  for (let i = 0; i < 46; i++) {
    const src = mesaLib[`boulder_${i % 5}`];
    if (!src) continue;
    if (!mesaMatCache.boulder) {
      const holder = new THREE.Group();
      const c0 = src.clone(); holder.add(c0);
      upgradeGlbMaterials(holder, { canyon_basalt_boulder: { useRockNormal: true, normalScale: 0.8, roughness: 0.58, metalness: 0.08 } });
      mesaMatCache.boulder = c0.material;
    }
    const z = -70 + bRnd() * 108;
    const riverX = 3.2 * Math.sin(z * 0.024);
    const side = i % 2 === 0 ? -1 : 1;
    const x = riverX + side * (9.5 + bRnd() * 9.5);
    // Keep monolith base & walker talon path clean
    if (Math.hypot(x - (-3.5), z - (-18)) < 7.5 || Math.hypot(x - 4.2, z - (-4)) < 8.5) continue;
    const m = new THREE.Mesh(src.geometry, mesaMatCache.boulder);
    const s = 0.55 + bRnd() * 1.55;
    m.scale.set(s * (0.8 + bRnd() * 0.5), s * (0.7 + bRnd() * 0.5), s);
    m.position.set(x, sampleHeight(x, z) - 0.25 * s, z);
    m.rotation.set(bRnd() * 0.4, bRnd() * Math.PI * 2, bRnd() * 0.3);
    m.castShadow = true;
    m.receiveShadow = true;
    mesaGroup.add(m);
  }
  canyonScene.add(mesaGroup);

  // ===========================================================================
  // Monolith + Gyroscopic Halo + God-Ray Beam + Resonance Shockwave
  // ===========================================================================
  const monolithRoot = new THREE.Group();
  monolithRoot.position.fromArray(manifest.staging.monolith_pos);
  const monoUp = upgradeGlbMaterials(monolithGlb.scene, {
    monolith_basalt: { useRockNormal: false, color: '#131014', metalness: 0.04, roughness: 0.80, clearcoat: 0.0, scan: true },
    monolith_glyphs: { color: '#000000', emissive: '#ffb347', emissiveIntensity: 0.0, metalness: 0.0, roughness: 1.0, envMapIntensity: 0.0, castShadow: false },
    halo_alloy: { color: '#8c7258', metalness: 0.88, roughness: 0.28, envMapIntensity: 0.65, castShadow: false },
    halo_glow: { color: '#442200', emissive: '#ffc26b', emissiveIntensity: 0.25, castShadow: false },
  });
  monolithRoot.add(monolithGlb.scene);

  const haloPivot = new THREE.Group();
  haloPivot.position.fromArray(manifest.staging.halo_local_center);
  monolithRoot.add(haloPivot);
  const haloSpin = new THREE.Group();
  haloPivot.add(haloSpin);
  if (monoUp.byName.Halo_Outer) haloSpin.add(monoUp.byName.Halo_Outer);
  if (monoUp.byName.Halo_Glow) haloSpin.add(monoUp.byName.Halo_Glow);

  // Counter-rotating inner gyroscopic ring (scaled 0.76 -> radius 4.86 m still clears slab corner 3.38 m!)
  const haloInnerPivot = new THREE.Group();
  haloPivot.add(haloInnerPivot);
  if (monoUp.byName.Halo_Outer && monoUp.byName.Halo_Glow) {
    const innerRing = monoUp.byName.Halo_Outer.clone();
    const innerGlow = monoUp.byName.Halo_Glow.clone();
    innerRing.scale.setScalar(0.76);
    innerGlow.scale.setScalar(0.76);
    haloInnerPivot.add(innerRing, innerGlow);
  }

  const godBeam = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(-3.5, 23.6, -18.0),
    target: new THREE.Vector3(-6.0, 135.0, -175.0),
    topWidth: 0.55,
    bottomWidth: 3.2,
    color: '#ffc478',
    intensity: 0.0,
  });
  canyonScene.add(godBeam.mesh);

  const shockRing = createImpactShockwaveRing();
  canyonScene.add(shockRing.mesh);
  canyonScene.add(monolithRoot);

  // ===========================================================================
  // Hexapod Walker — World-Space Analytical Two-Bone IK + Alternating Tripod Gait
  // ===========================================================================
  const walkerRoot = new THREE.Group();
  const walkerBody = new THREE.Group();
  walkerRoot.add(walkerBody);
  const chassisUp = upgradeGlbMaterials(chassisGlb.scene, {
    walker_titanium: { color: '#2c3038', metalness: 0.80, roughness: 0.32, clearcoat: 0.20, envMapIntensity: 0.65 },
    walker_dark_alloy: { color: '#121418', metalness: 0.85, roughness: 0.38, envMapIntensity: 0.55 },
    walker_visor_glow: { color: '#2a1504', emissive: '#ffb347', emissiveIntensity: 4.5, castShadow: false },
    walker_lens: { color: '#ffd58a', emissive: '#ff9d2e', emissiveIntensity: 2.2, metalness: 0.9, roughness: 0.08, castShadow: false },
    walker_reactor_glow: { color: '#2a1504', emissive: '#ff9f38', emissiveIntensity: 3.6, castShadow: false },
  });
  walkerBody.add(chassisGlb.scene);

  const legParts = {};
  legsGlb.scene.traverse((o) => { if (o.isMesh) legParts[o.name] = o; });
  const legMatHolder = new THREE.Group();
  for (const k of Object.keys(legParts)) legMatHolder.add(legParts[k].clone());
  const legUp = upgradeGlbMaterials(legMatHolder, {
    walker_titanium: { color: '#2c3038', metalness: 0.80, roughness: 0.32, clearcoat: 0.20, envMapIntensity: 0.65 },
    walker_dark_alloy: { color: '#121418', metalness: 0.85, roughness: 0.38, envMapIntensity: 0.55 },
    walker_chrome: { color: '#b8c0cc', metalness: 0.98, roughness: 0.14, envMapIntensity: 0.85 },
  });
  const legMatBySource = {};
  legMatHolder.traverse((o) => { if (o.isMesh) legMatBySource[o.name] = o.material; });

  const UPPER = manifest.walker.upper_len;
  const LOWER = manifest.walker.lower_len;
  const hipsLocal = manifest.walker.hips_local.map((a) => new THREE.Vector3().fromArray(a));
  // Neutral foot offsets in body frame (+X forward, +Z starboard)
  const neutralFeetLocal = [
    new THREE.Vector3(5.6, -12.2, 6.8),
    new THREE.Vector3(5.6, -12.2, -6.8),
    new THREE.Vector3(0.2, -12.2, 8.2),
    new THREE.Vector3(0.2, -12.2, -8.2),
    new THREE.Vector3(-5.4, -12.2, 6.8),
    new THREE.Vector3(-5.4, -12.2, -6.8),
  ];
  const legPhaseOffset = [0.0, 0.5, 0.5, 0.0, 0.0, 0.5]; // alternating tripod {0,3,4} vs {1,2,5}
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const femur = new THREE.Group();
    for (const nm of ['Femur_Shell', 'Femur_Joints', 'Femur_PistonRod']) {
      const m = new THREE.Mesh(legParts[nm].geometry, legMatBySource[nm]);
      m.castShadow = true; m.receiveShadow = true;
      femur.add(m);
    }
    const tibia = new THREE.Group();
    for (const nm of ['Tibia_Blade', 'Tibia_Joints', 'Tibia_PistonRods']) {
      const m = new THREE.Mesh(legParts[nm].geometry, legMatBySource[nm]);
      m.castShadow = true; m.receiveShadow = true;
      tibia.add(m);
    }
    const foot = new THREE.Group();
    const fm = new THREE.Mesh(legParts.Foot_Talon.geometry, legMatBySource.Foot_Talon);
    fm.castShadow = true; fm.receiveShadow = true;
    foot.add(fm);
    canyonScene.add(femur, tibia, foot);
    legs.push({ femur, tibia, foot, lastImpact: -100, footWorld: new THREE.Vector3() });
  }
  canyonScene.add(walkerRoot);

  // Ballistic water splash droplets (InstancedMesh, Newtonian parabolic trajectories)
  const splashCount = 120;
  const splashMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.075, 0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.78, 0.72), transparent: true, opacity: 0.48, depthWrite: false }),
    splashCount
  );
  splashMesh.frustumCulled = false;
  splashMesh.renderOrder = 18;
  splashMesh.visible = false;
  canyonScene.add(splashMesh);

  const mist = createRiverMistField({ count: 14, zMin: -95, zMax: 30 });
  canyonScene.add(mist.group);

  // ===========================================================================
  // ORBITAL SCENE (S04): Gold-Kapton Probe in Hard Vacuum
  // ===========================================================================
  const orbitScene = new THREE.Scene();
  const kaptonNormal = makeKaptonCrinkleNormal();
  const probeUp = upgradeGlbMaterials(probeGlb.scene, {
    probe_kapton: { color: '#d99a28', normalMap: kaptonNormal, normalScale: 0.85, metalness: 0.88, roughness: 0.24, envMapIntensity: 0.22 },
    probe_dish: { color: '#e8e2d6', metalness: 0.55, roughness: 0.26, envMapIntensity: 0.20 },
    probe_solar: { color: '#07153c', metalness: 0.65, roughness: 0.22, clearcoat: 0.4, envMapIntensity: 0.18 },
    probe_alloy: { color: '#8a929e', metalness: 0.85, roughness: 0.30, envMapIntensity: 0.22 },
  });
  // Vacuum: disable atmosphere fog on probe materials!
  const probeMats = Object.values(probeUp.mats);
  const probeRoot = new THREE.Group();
  probeRoot.add(probeGlb.scene);
  orbitScene.add(probeRoot);

  const orbitSun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.97, 0.92), 4.6);
  orbitSun.position.set(-6, 5, 6);
  orbitScene.add(orbitSun);
  const diskBounce = new THREE.DirectionalLight(new THREE.Color(1.0, 0.46, 0.14), 2.4);
  diskBounce.position.set(1, -3, -8);
  orbitScene.add(diskBounce);
  const orbitRim = new THREE.DirectionalLight(new THREE.Color(0.55, 0.72, 1.0), 1.1);
  orbitRim.position.set(6, 1, -4);
  orbitScene.add(orbitRim);

  // ===========================================================================
  // Walker Pose Evaluator (pure deterministic function of local shot time)
  // ===========================================================================
  const _hipW = new THREE.Vector3();
  const _pole = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _qBase = new THREE.Quaternion();
  const _m = new THREE.Matrix4();
  const _dummy = new THREE.Object3D();

  /**
   * Poses the walker at `walkT` seconds of gait time.
   * `strideMeters` controls forward travel along heading; `stationary` holds feet planted.
   */
  function poseWalker(walkT, { advance = true, x0 = 7.8, z0 = -2.5, yawDeg = -22.0, timeOffset = 0.0 } = {}) {
    const yaw = THREE.MathUtils.degToRad(yawDeg);
    const cycleT = 2.4; // 2.4 s full gait cycle (1.2 s per tripod step)
    const speed = advance ? 1.35 : 0.0; // m/s ground speed
    const travel = advance ? (walkT - 1.2) * speed : 0.0;
    const fwdX = Math.cos(yaw), fwdZ = -Math.sin(yaw);
    const bob = advance ? Math.sin(walkT * (Math.PI * 2 / cycleT) * 2) * 0.14 : Math.sin(walkT * 1.3) * 0.05;
    const roll = advance ? Math.sin(walkT * (Math.PI * 2 / cycleT)) * 0.022 : 0.0;
    const pitch = advance ? Math.cos(walkT * (Math.PI * 2 / cycleT) * 2) * 0.014 : 0.0;

    const bodyPos = new THREE.Vector3(x0 + fwdX * travel, 12.2 + bob, z0 + fwdZ * travel);
    walkerBody.position.copy(bodyPos);
    walkerBody.rotation.set(pitch, yaw, roll, 'YXZ');
    walkerBody.updateMatrixWorld(true);

    const strideLen = speed * cycleT; // metres per full cycle
    let newestImpact = { t: -100, pos: new THREE.Vector3() };

    for (let i = 0; i < 6; i++) {
      const leg = legs[i];
      _hipW.copy(hipsLocal[i]).applyMatrix4(walkerBody.matrixWorld);

      // Neutral foot position rotated into world at current body origin (without bob)
      const nf = neutralFeetLocal[i].clone();
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const baseX = x0 + nf.x * cosY + nf.z * sinY;
      const baseZ = z0 - nf.x * sinY + nf.z * cosY;

      let fx, fz, lift = 0;
      let lastTouch = -100;
      if (advance) {
        const rawPhase = walkT / cycleT + legPhaseOffset[i];
        const cyc = Math.floor(rawPhase);
        const u = fract(rawPhase);
        // Stance occupies u in [0.35..1.0]; swing occupies u in [0.0..0.35]
        const swingShare = 0.35;
        const stepCenter = cyc * strideLen + strideLen * 0.25;
        let stepFrom = stepCenter - strideLen * 0.5;
        let stepTo = stepCenter + strideLen * 0.5;
        if (u < swingShare) {
          const s = u / swingShare;
          const ease = s * s * (3 - 2 * s);
          const along = THREE.MathUtils.lerp(stepFrom, stepTo, ease) - speed * 0.6;
          fx = baseX + fwdX * along;
          fz = baseZ + fwdZ * along;
          lift = Math.sin(s * Math.PI) * 2.3;
          lastTouch = (cyc + swingShare - legPhaseOffset[i]) * cycleT;
        } else {
          const s = (u - swingShare) / (1.0 - swingShare);
          const along = THREE.MathUtils.lerp(stepTo, stepFrom, s) - speed * 0.6;
          fx = baseX + fwdX * along;
          fz = baseZ + fwdZ * along;
          lift = 0.0;
          lastTouch = (cyc + swingShare - legPhaseOffset[i]) * cycleT;
        }
      } else {
        fx = baseX;
        fz = baseZ;
        lift = 0.0;
      }

      const groundY = Math.max(sampleHeight(fx, fz), -0.45);
      const ankleY = groundY + 0.78 + lift;
      const footTarget = new THREE.Vector3(fx, ankleY, fz);

      // Pole vector: high & outward so knees arch above hull like a colossal spider/tripod
      const outward = new THREE.Vector3(nf.x * 0.55, 9.5, nf.z * 1.15);
      outward.applyAxisAngle(UP_Y, yaw);
      _pole.copy(_hipW).add(outward);

      const ik = solveTwoBoneIKPositions(_hipW, footTarget, UPPER, LOWER, _pole);
      leg.femur.position.copy(ik.rootPos);
      leg.femur.quaternion.setFromUnitVectors(UP_Y, ik.upperDir);
      leg.tibia.position.copy(ik.midPos);
      leg.tibia.quaternion.setFromUnitVectors(UP_Y, ik.lowerDir);
      leg.foot.position.copy(ik.endPos);
      leg.foot.rotation.set(0, yaw + (i % 2 === 0 ? 0.3 : -0.3), 0);
      leg.footWorld.set(fx, groundY, fz);
      leg.lastImpact = lastTouch;

      // Feed water ripple uniform (x, z, impactTime in global film seconds passed via offset)
      waterMat.userData.waterUniforms.uFeet.value[i].set(fx, fz, lastTouch + timeOffset);
      if (lastTouch <= walkT && walkT - lastTouch < 1.3) {
        const age = walkT - lastTouch;
        if (age > newestImpact.t && groundY < 0.15) {
          newestImpact = { t: age, pos: new THREE.Vector3(fx, 0.05, fz) };
        }
      }
    }

    // Animate ballistic water droplets for freshest foot impact
    if (newestImpact.t >= 0 && newestImpact.t < 1.15) {
      splashMesh.visible = true;
      const tau = newestImpact.t;
      for (let k = 0; k < splashCount; k++) {
        const a = k * 2.39996323;
        const spd = 2.5 + (k % 9) * 0.55;
        const vy = 4.5 + (k % 7) * 0.75;
        const px = newestImpact.pos.x + Math.cos(a) * spd * tau;
        const pz = newestImpact.pos.z + Math.sin(a) * spd * tau;
        const py = Math.max(-0.2, vy * tau - 0.5 * 9.81 * tau * tau);
        _dummy.position.set(px, py, pz);
        const sc = py > 0.02 ? (0.65 + (k % 4) * 0.22) : 0.0;
        _dummy.scale.set(sc * 0.7, sc * 1.5, sc * 0.7);
        _dummy.updateMatrix();
        splashMesh.setMatrixAt(k, _dummy.matrix);
      }
      splashMesh.instanceMatrix.needsUpdate = true;
    } else {
      splashMesh.visible = false;
    }
  }

  // ===========================================================================
  // Planar Reflection Pass (oblique near-plane clipping — zero shader recompiles)
  // ===========================================================================
  const _reflPlane = new THREE.Plane();
  const _clipVec = new THREE.Vector4();
  const _qProj = new THREE.Vector4();
  const _biasM = new THREE.Matrix4().set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0
  );
  const _rotM = new THREE.Matrix4();
  const _lookAt = new THREE.Vector3();
  const _target = new THREE.Vector3();
  const _normal = new THREE.Vector3(0, 1, 0);

  function renderReflection(camera, skyParams) {
    // Mirror camera across y = 0 plane using Reflector-style handedness-preserving lookAt
    reflCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    _rotM.extractRotation(camera.matrixWorld);
    _lookAt.set(0, 0, -1).applyMatrix4(_rotM).add(camera.position);
    _target.set(_lookAt.x, -_lookAt.y, _lookAt.z);
    reflCam.up.set(0, 1, 0).applyMatrix4(_rotM).reflect(_normal);
    reflCam.lookAt(_target);
    reflCam.near = camera.near;
    reflCam.far = camera.far;
    reflCam.fov = camera.fov;
    reflCam.aspect = camera.aspect;
    reflCam.updateProjectionMatrix();
    reflCam.updateMatrixWorld();

    // Oblique near-plane clip at water surface y=0 so submerged terrain never leaks into reflection
    _reflPlane.setFromNormalAndCoplanarPoint(_normal, new THREE.Vector3(0, -0.03, 0));
    _reflPlane.applyMatrix4(reflCam.matrixWorldInverse);
    _clipVec.set(_reflPlane.normal.x, _reflPlane.normal.y, _reflPlane.normal.z, _reflPlane.constant);
    const pm = reflCam.projectionMatrix.elements;
    _qProj.x = (Math.sign(_clipVec.x) + pm[8]) / pm[0];
    _qProj.y = (Math.sign(_clipVec.y) + pm[9]) / pm[5];
    _qProj.z = -1.0;
    _qProj.w = (1.0 + pm[10]) / pm[14];
    _clipVec.multiplyScalar(2.0 / _clipVec.dot(_qProj));
    pm[2] = _clipVec.x;
    pm[6] = _clipVec.y;
    pm[10] = _clipVec.z + 1.0;
    pm[14] = _clipVec.w;

    waterMat.userData.waterUniforms.uReflectMatrix.value
      .copy(_biasM)
      .multiply(reflCam.projectionMatrix)
      .multiply(reflCam.matrixWorldInverse);

    water.visible = false;
    mist.group.visible = false;
    sky.render(reflCam, skyParams);
    renderer.setRenderTarget(reflRT);
    renderer.clear();
    sky.blitToActiveTarget();
    renderer.render(canyonScene, reflCam);
    water.visible = true;
    mist.group.visible = true;
  }

  return {
    manifest,
    sky,
    canyonScene,
    orbitScene,
    sampleHeight,
    monolith: {
      root: monolithRoot,
      mats: monoUp.mats,
      haloPivot,
      haloSpin,
      haloInnerPivot,
      glowLight: monolithGlowLight,
      godBeam,
      shockRing,
    },
    walker: {
      root: walkerRoot,
      body: walkerBody,
      legs,
      mats: chassisUp.mats,
      pose: poseWalker,
      setVisible(v) {
        walkerBody.visible = v;
        for (const l of legs) {
          l.femur.visible = v;
          l.tibia.visible = v;
          l.foot.visible = v;
        }
        if (!v) splashMesh.visible = false;
      },
    },
    water,
    waterMat,
    mist,
    splashMesh,
    probe: { root: probeRoot, mats: probeMats },
    setAtmosphereEnabled(on) {
      ATMOSPHERE_UNIFORMS.uAtmoEnabled.value = on ? 1.0 : 0.0;
    },
    updateCanyon(tSec, shotId) {
      ATMOSPHERE_UNIFORMS.uAtmoEnabled.value = 1.0;
      waterMat.userData.waterUniforms.uTime.value = tSec;
      mist.update(tSec, shotId === 'S03' ? 0.45 : 1.0);

      // Monolith awakening envelope (dim in S01, scan in S02, blazing in S03, warm resolve in S05)
      let glyphE = 0.15;
      let haloE = 0.35;
      let scanOn = 0.0;
      let scanY = -10.0;
      let beamI = 0.0;
      let glowI = 4.0;
      if (shotId === 'S02') {
        const u = THREE.MathUtils.clamp((tSec - 3.2) / 3.2, 0, 1);
        const e = u * u * (3 - 2 * u);
        scanY = -2.0 + e * 29.0;
        scanOn = smoothstep(0.02, 0.10, u) * (1.0 - smoothstep(0.88, 1.0, u));
        glyphE = 0.2 + smoothstep(0.18, 0.82, u) * 2.4;
        haloE = 0.4 + smoothstep(0.25, 0.9, u) * 2.6;
        glowI = 6.0 + e * 55.0;
      } else if (shotId === 'S03') {
        const u = THREE.MathUtils.clamp((tSec - 6.4) / 3.2, 0, 1);
        glyphE = 2.6;
        haloE = 3.0;
        beamI = smoothstep(0.08, 0.55, u) * 0.65;
        glowI = 60.0;
        const sp = THREE.MathUtils.clamp((tSec - 6.6) / 1.6, 0, 1);
        if (sp > 0 && sp < 1) shockRing.trigger({ x: -3.5, y: 0.18, z: -18.0, size: 72.0, progress: sp, colorHex: '#ffbe6b' });
        else shockRing.trigger({ progress: -1 });
      } else if (shotId === 'S05') {
        const u = THREE.MathUtils.clamp((tSec - 12.8) / 3.2, 0, 1);
        // Loop-locked decay of monolith energy back to S01 dim baseline!
        const settle = 1.0 - smoothstep(0.35, 1.0, u);
        glyphE = 0.15 + 1.75 * settle;
        haloE = 0.35 + 1.9 * settle;
        beamI = 0.24 * settle;
        glowI = 4.0 + 32.0 * settle;
        shockRing.trigger({ progress: -1 });
      } else {
        shockRing.trigger({ progress: -1 });
      }

      setKairosScan(monoUp.mats.monolith_basalt, scanY, scanOn);
      monoUp.mats.monolith_glyphs.emissiveIntensity = glyphE;
      monoUp.mats.halo_glow.emissiveIntensity = haloE;
      monolithGlowLight.intensity = glowI;
      godBeam.update(tSec, beamI);

      // Gyroscopic precession — BOTH rings stay 14°–28° from horizontal so they NEVER slice the slab!
      const tilt = THREE.MathUtils.degToRad(20 + 5 * Math.sin(tSec * 0.55));
      const precessYaw = 0.45 * Math.sin(tSec * 0.45);
      haloPivot.rotation.set(Math.PI / 2 - tilt, precessYaw, 0.06 * Math.sin(tSec * 0.4), 'YXZ');
      haloSpin.rotation.z = tSec * 0.42;
      haloInnerPivot.rotation.set(0.0, 0.0, -tSec * 0.58);
    },
    updateOrbit(tSec) {
      ATMOSPHERE_UNIFORMS.uAtmoEnabled.value = 0.0;
      const u = (tSec - 9.6) / 3.2;
      probeRoot.position.set(THREE.MathUtils.lerp(-1.15, 0.65, u), -0.42 + Math.sin(u * Math.PI) * 0.10, 0.0);
      probeRoot.rotation.set(0.12 + u * 0.18, -0.45 + u * 0.38, 0.06 * Math.sin(u * 4.0));
    },
    renderReflection,
  };
}
