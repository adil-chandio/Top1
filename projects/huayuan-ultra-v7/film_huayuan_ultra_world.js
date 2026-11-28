import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildNormalFromCanvas } from '/tools/monarch-v6-imax-sdk/index.js';

export const FPS = 30;
export const DURATION = 60.0;
export const TOTAL_FRAMES = 1800;

/**
 * Deterministic PRNG for 100% frame-reproducible seabed, boulder, sponge & particle placement.
 */
function makeRng(seed = 5122026) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Deterministic Terrain Height Functions (used for real Terrain-Locked IK & Sediment Physics)
 */
export function shallowReefHeight(x, z) {
  return (
    -1.62 +
    0.18 * Math.sin(x * 0.42 + z * 0.28) +
    0.09 * Math.cos(x * 0.95 - z * 0.72) +
    0.032 * Math.sin(x * 3.4 + z * 2.1)
  );
}

export function slopeHeight(x, z) {
  // Continental slope dipping downward from back-left (-x, -z) toward front-right (+x, +z)
  const down = -0.34 * x - 0.24 * z;
  const chute = -0.22 * Math.exp(-0.18 * (z - 0.25 * x) * (z - 0.25 * x));
  const ripple = 0.06 * Math.sin(x * 1.4 + z * 1.1) + 0.025 * Math.cos(x * 3.8 - z * 2.6);
  return -0.78 + down + chute + ripple;
}

export function outerShelfHeight(x, z) {
  return (
    -1.08 +
    0.22 * Math.sin(x * 0.31 - z * 0.24) +
    0.11 * Math.cos(x * 0.78 + z * 0.64) +
    0.026 * Math.sin(x * 4.2 + z * 1.6)
  );
}

function terrainNormal(heightFn, x, z, eps = 0.04) {
  const hL = heightFn(x - eps, z);
  const hR = heightFn(x + eps, z);
  const hD = heightFn(x, z - eps);
  const hU = heightFn(x, z + eps);
  return new THREE.Vector3(hL - hR, 2.0 * eps, hD - hU).normalize();
}

/**
 * Build animated procedural underwater caustic map + seabed sediment PBR textures.
 */
function createCausticTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  const rng = makeRng(9912);
  // Cellular Voronoi-like caustic web arcs
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 150; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const r = 28 + rng() * 68;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.52, cx + ox, cy + oy, r);
        g.addColorStop(0.0, 'rgba(0,0,0,0)');
        g.addColorStop(0.72, 'rgba(95,225,245,0.13)');
        g.addColorStop(0.88, 'rgba(215,250,255,0.28)');
        g.addColorStop(1.0, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSeabedMaterial(baseHex, tintHex, repeat = 9) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  const rng = makeRng(baseHex.charCodeAt(1) * 733 + 19);

  // Fine current-rippled marine silt + shell/mineral flecks
  for (let y = 0; y < size; y += 2) {
    const wave = 0.5 + 0.5 * Math.sin((y / size) * Math.PI * 24.0);
    ctx.fillStyle = `rgba(210, 228, 224, ${(0.04 * wave).toFixed(3)})`;
    ctx.fillRect(0, y, size, 1.5);
  }
  for (let i = 0; i < 24000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = rng() > 0.48 ? 'rgba(225,232,218,0.11)' : 'rgba(18,28,34,0.15)';
    ctx.fillRect(x, y, 0.8 + rng() * 2.4, 0.8 + rng() * 1.8);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);

  const nrm = buildNormalFromCanvas(c, 1.35, 512);
  nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping;
  nrm.repeat.set(repeat, repeat);

  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(tintHex),
    map,
    normalMap: nrm,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.92,
    metalness: 0.03,
  });
}

function createSoftParticleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.35, 'rgba(240,248,255,0.45)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createBubbleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 6, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(200,240,255,0.08)');
  g.addColorStop(0.72, 'rgba(210,245,255,0.52)');
  g.addColorStop(0.90, 'rgba(255,255,255,0.95)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  // Specular glint
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.arc(22, 21, 5.5, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildTerrainMesh(width, depth, segsX, segsZ, heightFn, mat) {
  const geo = new THREE.PlaneGeometry(width, depth, segsX, segsZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightFn(x, z));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Normalize a loaded glTF scene so its center (or base) aligns cleanly and scales to target meters.
 * For marine creatures whose canonical head faces -X (`MarineCanonical_X_headNegativeX`),
 * rotating inner Y by +PI/2 aligns the head directly with +Z (`Object3D.lookAt` forward!).
 */
function normalizeStaticGlb(gltfScene, targetSpanM = 1.0, alignBottom = false) {
  const clone = gltfScene.clone(true);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone, true);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(1e-5, size.x, size.y, size.z);
  const s = targetSpanM / maxDim;

  const inner = new THREE.Group();
  inner.position.set(-center.x, alignBottom ? -box.min.y : -center.y, -center.z);
  inner.add(clone);

  const outer = new THREE.Group();
  outer.scale.setScalar(s);
  outer.add(inner);
  return outer;
}

function createRiggedMarineCreature(gltf, targetLengthM, headAxisRotY = -Math.PI * 0.5, tint = null) {
  const skinned = cloneSkinned(gltf.scene);
  const mixer = new THREE.AnimationMixer(skinned);
  for (const clip of gltf.animations) {
    const act = mixer.clipAction(clip);
    act.play();
  }
  // Evaluate animated pose at t=0 FIRST so Box3 captures true animated world center (critical for Hallucigenia!)
  mixer.setTime(0);
  skinned.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(skinned, true);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(1e-5, size.x, size.y, size.z);
  const scale = targetLengthM / maxDim;

  skinned.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false;
      if (o.material) {
        o.material = o.material.clone();
        o.material.roughness = 0.62;
        o.material.metalness = 0.08;
        if (tint) {
          o.material.color.multiply(new THREE.Color(tint));
        }
        if (o.material.map) {
          o.material.emissive = new THREE.Color('#426872');
          o.material.emissiveMap = o.material.map;
          o.material.emissiveIntensity = 0.28;
        }
      }
    }
  });

  const centerPivot = new THREE.Group();
  centerPivot.position.set(-center.x, -center.y, -center.z);
  centerPivot.add(skinned);

  const orientGroup = new THREE.Group();
  orientGroup.scale.setScalar(scale);
  orientGroup.rotation.y = headAxisRotY;
  orientGroup.add(centerPivot);

  const bankGroup = new THREE.Group();
  bankGroup.add(orientGroup);

  const root = new THREE.Group();
  root.add(bankGroup);

  return { root, bankGroup, orientGroup, skinned, mixer };
}

/**
 * Build soft alpha-feathered volumetric underwater sun-shaft planes (zero hard edges!).
 */
function createSunbeamGradientTexture() {
  const w = 128, h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const vFade = Math.sin(Math.min(1.0, v * 3.2) * Math.PI * 0.5) * Math.pow(1.0 - v, 1.45);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const hFade = Math.pow(Math.sin(u * Math.PI), 2.8);
      const f = hFade * vFade;
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.round(165 * f);
      img.data[idx + 1] = Math.round(238 * f);
      img.data[idx + 2] = Math.round(255 * f);
      img.data[idx + 3] = Math.round(255 * f);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCausticGodRays(count = 9, spanX = 14, colorHex = '#7CE8F8') {
  const group = new THREE.Group();
  const rng = makeRng(4410);
  const beamTex = createSunbeamGradientTexture();
  const rays = [];
  for (let i = 0; i < count; i++) {
    const beamW = 1.55 + rng() * 1.65;
    const h = 11.0;
    const geo = new THREE.PlaneGeometry(beamW, h);
    const mat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const x = (i / (count - 1) - 0.5) * spanX + (rng() - 0.5) * 1.1;
    const z = -1.0 - rng() * 7.5;
    mesh.position.set(x, 2.8, z);
    mesh.rotation.z = 0.26 + (rng() - 0.5) * 0.06;
    group.add(mesh);
    rays.push({ mesh, mat, baseX: x, phase: rng() * Math.PI * 2, baseOp: 0.30 + rng() * 0.14 });
  }
  return { group, rays };
}

/**
 * Main World Factory: Loads all 12 real 3D .glb assets and constructs the 4 physical sets.
 */
export async function createHuayuanUltraWorldV7(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#092838');
  scene.fog = new THREE.FogExp2('#0B2F42', 0.068);

  // Master cinema lighting rig (dynamically graded per world & beat)
  const hemiLight = new THREE.HemisphereLight('#9CE8F6', '#162834', 1.85);
  const keyLight = new THREE.DirectionalLight('#D8F7FF', 3.4);
  keyLight.position.set(-6.0, 14.0, 6.5);
  const rimLight = new THREE.DirectionalLight('#5AC8E8', 1.75);
  rimLight.position.set(8.0, 6.0, -9.0);
  const macroSpot = new THREE.SpotLight('#FFF1D6', 0.0, 6.0, Math.PI * 0.28, 0.45, 1.2);
  macroSpot.position.set(0.25, 1.85, 0.55);
  macroSpot.target.position.set(0.0, 0.88, 0.0);
  scene.add(hemiLight, keyLight, rimLight, macroSpot, macroSpot.target);

  // Configure GLTF + Meshopt + KTX2 loaders
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const ktx2 = new KTX2Loader()
    .setTranscoderPath('/@fs/tmp/v6_runtime/node_modules/three/examples/jsm/libs/basis/')
    .detectSupport(renderer);
  loader.setKTX2Loader(ktx2);

  const repoAssetDir = '/tools/extinct-channel/projects/huayuan/assets/';
  const customAssetDir = '/exports/huayuan-ultra-v7/assets/';

  const [
    glbRock01,
    glbRock03,
    glbRock07,
    glbRadiodont,
    glbOpabinia,
    glbHallucigenia,
    glbResearcher,
    glbQuarryPavilion,
    glbFossilSlab,
    glbMicroscopeRig,
    glbSpongeCluster,
    glbTrilobite,
  ] = await Promise.all([
    loader.loadAsync(repoAssetDir + 'coast_rocks_01.glb'),
    loader.loadAsync(repoAssetDir + 'coast_rocks_03.glb'),
    loader.loadAsync(repoAssetDir + 'rock_07.glb'),
    loader.loadAsync(repoAssetDir + 'radiodont.glb'),
    loader.loadAsync(repoAssetDir + 'opabinia.glb'),
    loader.loadAsync(repoAssetDir + 'hallucigenia.glb'),
    loader.loadAsync('/tools/monarch-cockroach/v4/assets/researcher.glb'),
    loader.loadAsync(customAssetDir + 'huayuan_shale_quarry_pavilion.glb'),
    loader.loadAsync(customAssetDir + 'huayuan_fossil_slab_split.glb'),
    loader.loadAsync(customAssetDir + 'field_stereomicroscope_rig.glb'),
    loader.loadAsync(customAssetDir + 'cambrian_sponge_reef_cluster.glb'),
    loader.loadAsync(customAssetDir + 'cambrian_trilobite_arthropod.glb'),
  ]);

  // Prepare normalized photoscanned boulder prototypes
  const rockProtos = [glbRock01, glbRock03, glbRock07].map((g) => {
    const wrap = normalizeStaticGlb(g.scene, 1.0, false);
    wrap.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        o.material.roughness = 0.94;
        o.material.metalness = 0.02;
        if (o.material.map) {
          o.material.emissive = new THREE.Color('#273B42');
          o.material.emissiveMap = o.material.map;
          o.material.emissiveIntensity = 0.22;
        }
      }
    });
    return wrap;
  });

  const spongeProto = normalizeStaticGlb(glbSpongeCluster.scene, 0.85, true);
  const trilobiteProto = normalizeStaticGlb(glbTrilobite.scene, 0.16, true);
  const causticTex = createCausticTexture();
  causticTex.repeat.set(5.5, 5.5);
  const softMoteTex = createSoftParticleTexture();
  const bubbleTex = createBubbleTexture();

  // Create 4 Scene Stage Groups matching `director-plan.json`
  const stages = {
    CAMBRIAN_SHALLOW_REEF: new THREE.Group(),
    CONTINENTAL_SLOPE_AVALANCHE: new THREE.Group(),
    HUAYUAN_QUARRY_SITE: new THREE.Group(),
    OUTER_SHELF_DEEP_BIOME: new THREE.Group(),
  };
  Object.values(stages).forEach((g) => scene.add(g));

  // ===========================================================================
  // STAGE 1: CAMBRIAN_SHALLOW_REEF (Shots S01, S02, S10 — Seamless 60s Loop!)
  // ===========================================================================
  const rngReef = makeRng(101512);
  const reefMat = createSeabedMaterial('#6B7A72', '#8FA49C', 8);
  const reefFloor = buildTerrainMesh(34, 34, 96, 96, shallowReefHeight, reefMat);
  stages.CAMBRIAN_SHALLOW_REEF.add(reefFloor);

  // Projected animated caustic overlay across shallow seabed
  const causticFloorGeo = reefFloor.geometry.clone();
  const causticFloorMat = new THREE.MeshBasicMaterial({
    map: causticTex,
    color: new THREE.Color('#92F2FF'),
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const causticFloorMesh = new THREE.Mesh(causticFloorGeo, causticFloorMat);
  causticFloorMesh.position.y = 0.012;
  stages.CAMBRIAN_SHALLOW_REEF.add(causticFloorMesh);

  // Photoscanned reef boulders framing foreground left/right & background ridge
  const reefRockSpecs = [
    [-3.4, -1.2, 2.5, 0.6], [3.6, -1.6, 2.8, 2.1], [-1.8, -4.8, 3.8, 1.2],
    [2.4, -5.4, 4.2, 3.9], [-5.8, -6.5, 5.2, 0.4], [5.9, -7.2, 5.6, 2.7],
    [0.2, -8.8, 6.4, 1.8], [-2.1, 1.8, 1.35, 4.2], [2.2, 1.9, 1.25, 0.9],
  ];
  for (let i = 0; i < 26; i++) {
    const spec = reefRockSpecs[i] || [
      (rngReef() - 0.5) * 22.0,
      -1.5 - rngReef() * 12.0,
      1.1 + rngReef() * 3.2,
      rngReef() * Math.PI * 2,
    ];
    const r = rockProtos[i % 3].clone(true);
    const [rx, rz, rScale, rRot] = spec;
    r.scale.multiplyScalar(rScale);
    r.position.set(rx, shallowReefHeight(rx, rz) - 0.18 * rScale, rz);
    r.rotation.y = rRot;
    stages.CAMBRIAN_SHALLOW_REEF.add(r);
  }

  // Living Cambrian sponge clusters bending with traveling hydrodynamic bottom current
  const reefSponges = [];
  for (let i = 0; i < 28; i++) {
    const sx = (i < 6 ? (i % 2 === 0 ? -1.45 - 0.6 * i : 1.35 + 0.55 * i) : (rngReef() - 0.5) * 15.0);
    const sz = i < 6 ? 2.6 - 0.55 * i : 2.8 - rngReef() * 11.5;
    const sp = spongeProto.clone(true);
    const sc = 0.68 + rngReef() * 0.72;
    // Clone materials on reef sponges so S02 crisis can bleach them cleanly
    const mats = [];
    sp.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        o.material.userData.baseColor = o.material.color.clone();
        mats.push(o.material);
      }
    });
    sp.scale.multiplyScalar(sc);
    sp.position.set(sx, shallowReefHeight(sx, sz) - 0.03, sz);
    sp.rotation.y = rngReef() * Math.PI * 2;
    stages.CAMBRIAN_SHALLOW_REEF.add(sp);
    reefSponges.push({ obj: sp, x: sx, z: sz, phase: rngReef() * Math.PI * 2, mats });
  }

  // Crawling Reef Trilobites (.glb)
  const reefTrilobites = [];
  for (let i = 0; i < 7; i++) {
    const tr = trilobiteProto.clone(true);
    const sc = 0.9 + rngReef() * 0.5;
    tr.scale.multiplyScalar(sc);
    stages.CAMBRIAN_SHALLOW_REEF.add(tr);
    reefTrilobites.push({
      obj: tr,
      cx: (rngReef() - 0.5) * 4.6,
      cz: 2.2 - rngReef() * 5.2,
      rx: 0.55 + rngReef() * 0.75,
      rz: 0.42 + rngReef() * 0.65,
      phase: rngReef() * Math.PI * 2,
      freq: 1 + (i % 2), // integer harmonic of 60s loop!
    });
  }

  // Hero Anomalocaris + Wingman Anomalocaris + 2 Reef Opabinia (.glb — headAxisRotY = -PI/2 -> 100% HEAD-FIRST!)
  const heroAnomalocaris = createRiggedMarineCreature(glbRadiodont, 1.38, -Math.PI * 0.5);
  const wingAnomalocaris = createRiggedMarineCreature(glbRadiodont, 0.96, -Math.PI * 0.5, '#C8DCE2');
  const reefOpabiniaA = createRiggedMarineCreature(glbOpabinia, 0.58, -Math.PI * 0.5);
  const reefOpabiniaB = createRiggedMarineCreature(glbOpabinia, 0.48, -Math.PI * 0.5);
  stages.CAMBRIAN_SHALLOW_REEF.add(
    heroAnomalocaris.root,
    wingAnomalocaris.root,
    reefOpabiniaA.root,
    reefOpabiniaB.root
  );

  // Closed periodic 3D hydrodynamic reef loop for Hero Anomalocaris (exact 60.0s closure!)
  const heroReefCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.32, -0.58, 1.65), // t = 0.0s / 60.0s hero foreground caustic shaft!
      new THREE.Vector3(0.68, -0.44, 2.35),  // t ~ 3.5s banking close past 24mm subsea housing!
      new THREE.Vector3(2.35, -0.32, 0.15),  // t ~ 12s sweeping wide
      new THREE.Vector3(1.45, -0.48, -3.20),
      new THREE.Vector3(-1.85, -0.40, -3.45),
      new THREE.Vector3(-2.45, -0.68, -0.45), // t ~ 56s re-entering from left reef!
    ],
    true,
    'catmullrom',
    0.5
  );

  const reefGodRays = createCausticGodRays(10, 13.5, '#8EF0FF');
  stages.CAMBRIAN_SHALLOW_REEF.add(reefGodRays.group);

  // Reef Marine Snow + Crisis Anoxic Flocculent Plume
  function createMoteField(parent, count, spanX, spanY, spanZ, size, hex, seed) {
    const r = makeRng(seed);
    const base = new Float32Array(count * 3);
    const pos = new Float32Array(count * 3);
    const ph = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      base[i * 3] = (r() - 0.5) * spanX;
      base[i * 3 + 1] = -1.8 + r() * spanY;
      base[i * 3 + 2] = 4.2 - r() * spanZ;
      ph[i] = r() * Math.PI * 2;
    }
    pos.set(base);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(hex),
      map: softMoteTex,
      size,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    parent.add(pts);
    return { pts, geo, mat, base, pos, ph, spanY };
  }

  const reefSnow = createMoteField(stages.CAMBRIAN_SHALLOW_REEF, 1100, 16, 5.5, 14, 0.055, '#D8F6FA', 7101);
  const crisisAsh = createMoteField(stages.CAMBRIAN_SHALLOW_REEF, 1800, 14, 5.0, 12, 0.14, '#8A846E', 7102);
  crisisAsh.mat.opacity = 0.0;

  // ===========================================================================
  // STAGE 2: CONTINENTAL_SLOPE_AVALANCHE (Shot S03: Gravity Turbidity Burial!)
  // ===========================================================================
  const rngSlope = makeRng(203512);
  const slopeMat = createSeabedMaterial('#6B7A7E', '#90A6AC', 7);
  const slopeFloor = buildTerrainMesh(26, 26, 88, 88, slopeHeight, slopeMat);
  stages.CONTINENTAL_SLOPE_AVALANCHE.add(slopeFloor);

  const slopeFillLight = new THREE.PointLight('#8CE2F8', 11.5, 18.0, 1.3);
  slopeFillLight.position.set(0.5, 2.2, 2.8);
  stages.CONTINENTAL_SLOPE_AVALANCHE.add(slopeFillLight);

  for (let i = 0; i < 16; i++) {
    const sx = -6.5 + rngSlope() * 12.0;
    const sz = -7.5 + rngSlope() * 11.0;
    if (Math.abs(sx) < 2.2 && Math.abs(sz) < 2.0) continue; // keep avalanche chute clear
    const rk = rockProtos[i % 3].clone(true);
    const sc = 1.4 + rngSlope() * 2.8;
    rk.scale.multiplyScalar(sc);
    rk.position.set(sx, slopeHeight(sx, sz) - 0.22 * sc, sz);
    rk.rotation.set((rngSlope() - 0.5) * 0.3, rngSlope() * 6.28, -0.25);
    stages.CONTINENTAL_SLOPE_AVALANCHE.add(rk);
  }

  // Soft-bodied Cambrian carcasses resting on the slope awaiting rapid fine-silt burial!
  const slopeSpecimens = [
    { actor: createRiggedMarineCreature(glbRadiodont, 1.12, -0.65, '#DED6C4'), x: -0.18, z: 0.38, roll: 0.42 },
    { actor: createRiggedMarineCreature(glbOpabinia, 0.64, 0.55, '#DFD4C0'), x: 0.52, z: 0.72, roll: -0.58 },
    { actor: createRiggedMarineCreature(glbHallucigenia, 0.48, -0.85, '#E4DAC6'), x: 0.16, z: -0.14, roll: 0.35 },
  ];
  for (const sp of slopeSpecimens) {
    const hy = slopeHeight(sp.x, sp.z);
    sp.actor.root.position.set(sp.x, hy + 0.09, sp.z);
    sp.actor.bankGroup.rotation.z = sp.roll;
    sp.actor.bankGroup.rotation.x = 0.24;
    stages.CONTINENTAL_SLOPE_AVALANCHE.add(sp.actor.root);
  }

  // 3D Tumbling .glb Rock Clasts + Volumetric Billowing Turbidity Plume Sprites (ZERO plastic spheres!)
  const turbidityGroup = new THREE.Group();
  stages.CONTINENTAL_SLOPE_AVALANCHE.add(turbidityGroup);

  const mudLobes = [];
  for (let i = 0; i < 22; i++) {
    const r = 0.16 + rngSlope() * 0.36;
    const clast = rockProtos[i % 3].clone(true);
    clast.scale.multiplyScalar(r);
    turbidityGroup.add(clast);
    mudLobes.push({
      mesh: clast,
      laneOffset: (rngSlope() - 0.5) * 3.6,
      lag: rngSlope() * 2.6,
      rad: r,
      spin: 2.2 + rngSlope() * 2.8,
    });
  }

  // Volumetric multi-layer billowing sediment plume clouds (2,400 fine soft-feathered mud puffs)
  const plumeCount = 2400;
  const plumePos = new Float32Array(plumeCount * 3);
  const plumeSeeds = [];
  for (let i = 0; i < plumeCount; i++) {
    plumeSeeds.push({
      lag: rngSlope() * 4.8,
      lane: (rngSlope() - 0.5) * 4.8,
      loft: 0.08 + rngSlope() * 1.15,
      ph: rngSlope() * Math.PI * 2,
    });
  }
  const plumeGeo = new THREE.BufferGeometry();
  plumeGeo.setAttribute('position', new THREE.BufferAttribute(plumePos, 3));
  const plumeMat = new THREE.PointsMaterial({
    color: new THREE.Color('#847A6C'),
    map: softMoteTex,
    size: 0.68,
    transparent: true,
    opacity: 0.30,
    depthWrite: false,
  });
  const plumePoints = new THREE.Points(plumeGeo, plumeMat);
  plumePoints.frustumCulled = false;
  stages.CONTINENTAL_SLOPE_AVALANCHE.add(plumePoints);

  // Settling horizontal mud blanket that rises smoothly over the carcasses as silt compacts
  const mudBlanketGeo = new THREE.PlaneGeometry(14, 14, 64, 64);
  mudBlanketGeo.rotateX(-Math.PI / 2);
  const mudBlanketMat = createSeabedMaterial('#565E64', '#727C84', 6);
  const mudBlanket = new THREE.Mesh(mudBlanketGeo, mudBlanketMat);
  stages.CONTINENTAL_SLOPE_AVALANCHE.add(mudBlanket);

  // Turbulent Silt Cloud Points (2,600 particles)
  const siltCount = 2600;
  const siltPos = new Float32Array(siltCount * 3);
  const siltSeeds = [];
  for (let i = 0; i < siltCount; i++) {
    siltSeeds.push({
      u0: rngSlope(),
      lane: (rngSlope() - 0.5) * 5.2,
      loft: rngSlope() * 1.45,
      ph: rngSlope() * Math.PI * 2,
    });
  }
  const siltGeo = new THREE.BufferGeometry();
  siltGeo.setAttribute('position', new THREE.BufferAttribute(siltPos, 3));
  const siltMat = new THREE.PointsMaterial({
    color: new THREE.Color('#C4B6A0'),
    map: softMoteTex,
    size: 0.38,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const siltPoints = new THREE.Points(siltGeo, siltMat);
  siltPoints.frustumCulled = false;
  stages.CONTINENTAL_SLOPE_AVALANCHE.add(siltPoints);

  // Escaping Pore-Water Minnaert Micro-Bubbles (180 bubbles)
  const bubCount = 180;
  const bubPos = new Float32Array(bubCount * 3);
  const bubSeeds = [];
  for (let i = 0; i < bubCount; i++) {
    bubSeeds.push({
      x: -1.8 + rngSlope() * 3.8,
      z: -1.6 + rngSlope() * 3.6,
      tStart: 14.3 + rngSlope() * 3.8,
      speed: 0.55 + rngSlope() * 0.75,
      wobble: rngSlope() * Math.PI * 2,
    });
  }
  const bubGeo = new THREE.BufferGeometry();
  bubGeo.setAttribute('position', new THREE.BufferAttribute(bubPos, 3));
  const bubMat = new THREE.PointsMaterial({
    color: new THREE.Color('#D8F6FF'),
    map: bubbleTex,
    size: 0.075,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const bubPoints = new THREE.Points(bubGeo, bubMat);
  bubPoints.frustumCulled = false;
  stages.CONTINENTAL_SLOPE_AVALANCHE.add(bubPoints);

  // ===========================================================================
  // STAGE 3: HUAYUAN_QUARRY_SITE (Shots S04 & S08 — Misty Hunan Shale Quarry!)
  // ===========================================================================
  const rngQuarry = makeRng(304512);
  const quarryGroundMat = createSeabedMaterial('#2E3236', '#3E4348', 10);
  const quarryGround = buildTerrainMesh(
    28,
    28,
    48,
    48,
    (x, z) => 0.018 * Math.sin(x * 0.9 + z * 0.7) + (z < -3.0 ? (-3.0 - z) * 0.14 : 0.0),
    quarryGroundMat
  );
  stages.HUAYUAN_QUARRY_SITE.add(quarryGround);

  // Custom PBR Quarry Pavilion, Heavy Oak Bench & Terraced Black-Shale Outcrops (.glb)
  const quarryPavilion = glbQuarryPavilion.scene.clone(true);
  // Lift canopy roof slightly higher so 50mm lens has unobstructed view of researcher & misty hills!
  const canopyNode = quarryPavilion.getObjectByName('Quarry_Canvas_Canopy');
  if (canopyNode) canopyNode.position.y += 0.65;
  stages.HUAYUAN_QUARRY_SITE.add(quarryPavilion);

  // Additional wet-slate mountain boulders flanking the quarry bench
  for (let i = 0; i < 12; i++) {
    const rk = rockProtos[i % 3].clone(true);
    rk.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        o.material.color.set('#3A4046');
        o.material.roughness = 0.78;
      }
    });
    const side = i % 2 === 0 ? -1 : 1;
    const qx = side * (2.6 + rngQuarry() * 4.2);
    const qz = -1.2 - rngQuarry() * 6.5;
    const qs = 1.2 + rngQuarry() * 2.4;
    // CRITICAL: multiply existing normalized scale (do NOT overwrite with .set()!)
    rk.scale.multiply(new THREE.Vector3(qs * 1.2, qs * 0.85, qs));
    rk.position.set(qx, 0.15 * qs, qz);
    rk.rotation.y = rngQuarry() * 6.28;
    stages.HUAYUAN_QUARRY_SITE.add(rk);
  }

  // Splitting Huayuan Black-Shale Fossil Slab (.glb) centered on the oak bench (y = 0.868m)
  const fossilSlabRoot = glbFossilSlab.scene.clone(true);
  fossilSlabRoot.position.set(0.0, 0.868, 0.04);
  stages.HUAYUAN_QUARRY_SITE.add(fossilSlabRoot);

  const slabUpperNode = fossilSlabRoot.getObjectByName('Slab_Upper_Counterpart');
  const fossilOpticNode = fossilSlabRoot.getObjectByName('Fossil_Optic_Neuropils');
  const fossilVncNode = fossilSlabRoot.getObjectByName('Fossil_Ventral_Nerve_Cord');

  // Clone nerve-trace materials so we can animate sequential #F4B942 mineral illumination in S08!
  const opticMats = [];
  const vncMats = [];
  if (fossilOpticNode) {
    fossilOpticNode.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        o.material.emissive = new THREE.Color('#F4B942');
        o.material.emissiveIntensity = 0.05;
        opticMats.push(o.material);
      }
    });
  }
  if (fossilVncNode) {
    fossilVncNode.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        o.material.emissive = new THREE.Color('#F4B942');
        o.material.emissiveIntensity = 0.05;
        vncMats.push(o.material);
      }
    });
  }

  // Field Stereomicroscope + Steel Chisel + Hammer + Sable Brush + 10mm Scale Bar (.glb)
  const toolsScene = glbMicroscopeRig.scene.clone(true);
  const stereoScope = toolsScene.getObjectByName('Stereomicroscope');
  const chiselNode = toolsScene.getObjectByName('Chisel_Node');
  const hammerNode = toolsScene.getObjectByName('Hammer_Node');
  const brushNode = toolsScene.getObjectByName('Brush_Node');
  const scaleBarNode = toolsScene.getObjectByName('Metric_Scale_Bar_10mm');

  if (stereoScope) {
    stereoScope.position.set(-0.46, 0.868, 0.10);
    stereoScope.rotation.y = 0.48;
    stages.HUAYUAN_QUARRY_SITE.add(stereoScope);
  }
  if (scaleBarNode) {
    scaleBarNode.position.set(-0.04, 0.905, 0.125);
    scaleBarNode.rotation.y = 0.04;
    stages.HUAYUAN_QUARRY_SITE.add(scaleBarNode);
  }
  if (chiselNode) {
    stages.HUAYUAN_QUARRY_SITE.add(chiselNode);
  }
  if (hammerNode) {
    stages.HUAYUAN_QUARRY_SITE.add(hammerNode);
  }
  if (brushNode) {
    stages.HUAYUAN_QUARRY_SITE.add(brushNode);
  }

  // Rigged Human Paleontologist Researcher (.glb — use glbResearcher.scene directly, NEVER cloneSkinned!)
  const researcherDirect = glbResearcher.scene;
  const rBones = {};
  researcherDirect.traverse((o) => {
    if (o.isBone && o.name) {
      const clean = o.name.replace(/^mixamorig:?/, '');
      rBones[clean] = { bone: o, restQuat: o.quaternion.clone() };
    }
    if (o.isMesh) {
      o.frustumCulled = false;
      if (o.material) {
        o.material = o.material.clone();
        o.material.roughness = 0.78;
        o.material.metalness = 0.04;
      }
    }
  });

  const researcherRoot = new THREE.Group();
  researcherDirect.scale.setScalar(1.66);
  researcherRoot.rotation.y = -Math.PI * 0.5;
  researcherRoot.position.set(0.06, -0.22, -0.68);
  researcherRoot.add(researcherDirect);
  stages.HUAYUAN_QUARRY_SITE.add(researcherRoot);

  // Dedicated warm expedition bench fill + misty Hunan shale cliff key so quarry depth reads clearly!
  const quarryBenchLight = new THREE.PointLight('#FFF3DE', 12.0, 14.0, 1.3);
  quarryBenchLight.position.set(-0.2, 2.35, 1.85);
  const quarryCliffLight = new THREE.PointLight('#B8D8EE', 16.0, 22.0, 1.2);
  quarryCliffLight.position.set(1.5, 3.6, -1.8);
  stages.HUAYUAN_QUARRY_SITE.add(quarryBenchLight, quarryCliffLight);

  function setBoneEulerOffset(name, rx, ry, rz, order = 'XYZ') {
    const clean = name.replace(/^mixamorig:?/, '');
    const entry = rBones[clean];
    if (!entry) return;
    const qOff = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, order));
    entry.bone.quaternion.copy(entry.restQuat).multiply(qOff);
  }

  // Quarry cleavage rock-dust burst + misty Hunan mountain fog motes
  const quarryMist = createMoteField(stages.HUAYUAN_QUARRY_SITE, 650, 14, 4.5, 12, 0.22, '#CBD6DC', 8101);
  quarryMist.mat.opacity = 0.16;

  const cleaveDustCount = 160;
  const cleaveDustPos = new Float32Array(cleaveDustCount * 3);
  const cleaveSeeds = [];
  for (let i = 0; i < cleaveDustCount; i++) {
    const ang = rngQuarry() * Math.PI * 2;
    const spd = 0.18 + rngQuarry() * 0.55;
    cleaveSeeds.push({
      vx: Math.cos(ang) * spd,
      vy: 0.16 + rngQuarry() * 0.34,
      vz: Math.sin(ang) * spd,
    });
  }
  const cleaveGeo = new THREE.BufferGeometry();
  cleaveGeo.setAttribute('position', new THREE.BufferAttribute(cleaveDustPos, 3));
  const cleaveMat = new THREE.PointsMaterial({
    color: new THREE.Color('#AEB6BC'),
    map: softMoteTex,
    size: 0.028,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const cleavePoints = new THREE.Points(cleaveGeo, cleaveMat);
  cleavePoints.frustumCulled = false;
  stages.HUAYUAN_QUARRY_SITE.add(cleavePoints);

  // ===========================================================================
  // STAGE 4: OUTER_SHELF_DEEP_BIOME (Shots S05, S06, S07, S09 — 512 Ma Refuge!)
  // ===========================================================================
  const rngDeep = makeRng(405512);
  const deepFloorMat = createSeabedMaterial('#3E4D56', '#5F7784', 9);
  const deepFloor = buildTerrainMesh(36, 36, 96, 96, outerShelfHeight, deepFloorMat);
  stages.OUTER_SHELF_DEEP_BIOME.add(deepFloor);

  const deepCausticMesh = new THREE.Mesh(
    deepFloor.geometry.clone(),
    new THREE.MeshBasicMaterial({
      map: causticTex,
      color: new THREE.Color('#4BA8D8'),
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  deepCausticMesh.position.y = 0.012;
  stages.OUTER_SHELF_DEEP_BIOME.add(deepCausticMesh);

  // Tiered outer-shelf rock outcrops
  for (let i = 0; i < 30; i++) {
    const dx = (rngDeep() - 0.5) * 26.0;
    const dz = 3.2 - rngDeep() * 18.0;
    if (Math.hypot(dx, dz) < 1.85) continue; // Keep hero Hallucigenia / guild clearing unobstructed!
    const rk = rockProtos[i % 3].clone(true);
    const sc = 1.2 + rngDeep() * 3.6;
    rk.scale.multiplyScalar(sc);
    rk.position.set(dx, outerShelfHeight(dx, dz) - 0.2 * sc, dz);
    rk.rotation.y = rngDeep() * 6.28;
    stages.OUTER_SHELF_DEEP_BIOME.add(rk);
  }

  // 36 Outer-Shelf Sponge & Chancelloriid Colonies swaying in traveling current wave
  const deepSponges = [];
  for (let i = 0; i < 36; i++) {
    const sx = i < 8 ? -2.4 + i * 0.72 + (rngDeep() - 0.5) * 0.25 : (rngDeep() - 0.5) * 18.0;
    const sz = i < 8 ? -0.6 - (i % 3) * 0.85 : 3.2 - rngDeep() * 14.0;
    if (Math.hypot(sx, sz) < 0.65) continue;
    const sp = spongeProto.clone(true);
    const sc = 0.62 + rngDeep() * 0.88;
    sp.scale.multiplyScalar(sc);
    sp.position.set(sx, outerShelfHeight(sx, sz) - 0.03, sz);
    sp.rotation.y = rngDeep() * 6.28;
    stages.OUTER_SHELF_DEEP_BIOME.add(sp);
    deepSponges.push({ obj: sp, x: sx, z: sz, phase: rngDeep() * Math.PI * 2 });
  }

  // 14 Terrain-IK Crawling Outer-Shelf Trilobites (.glb)
  const deepTrilobites = [];
  for (let i = 0; i < 14; i++) {
    const tr = trilobiteProto.clone(true);
    const sc = 0.85 + rngDeep() * 0.65;
    tr.scale.multiplyScalar(sc);
    stages.OUTER_SHELF_DEEP_BIOME.add(tr);
    deepTrilobites.push({
      obj: tr,
      x0: i < 5 ? -1.1 + i * 0.55 : (rngDeep() - 0.5) * 8.5,
      z0: i < 5 ? 0.85 - (i % 2) * 0.55 : 2.6 - rngDeep() * 7.5,
      dirAngle: rngDeep() * Math.PI * 2,
      speed: 0.08 + rngDeep() * 0.07,
      phase: rngDeep() * Math.PI * 2,
    });
  }

  // Multi-species rigged outer-shelf animals: 2 Anomalocaris, 2 Opabinia, 2 Hallucigenia!
  const deepAnomalocarisHero = createRiggedMarineCreature(glbRadiodont, 1.45, Math.PI * 0.5);
  const deepAnomalocarisB = createRiggedMarineCreature(glbRadiodont, 1.05, Math.PI * 0.5, '#AFCAD8');
  const deepOpabiniaHero = createRiggedMarineCreature(glbOpabinia, 0.64, Math.PI * 0.5);
  const deepOpabiniaB = createRiggedMarineCreature(glbOpabinia, 0.52, Math.PI * 0.5);
  const deepHallucigeniaHero = createRiggedMarineCreature(glbHallucigenia, 0.44, Math.PI * 0.5);
  const deepHallucigeniaB = createRiggedMarineCreature(glbHallucigenia, 0.34, Math.PI * 0.5);

  stages.OUTER_SHELF_DEEP_BIOME.add(
    deepAnomalocarisHero.root,
    deepAnomalocarisB.root,
    deepOpabiniaHero.root,
    deepOpabiniaB.root,
    deepHallucigeniaHero.root,
    deepHallucigeniaB.root
  );

  const deepGodRays = createCausticGodRays(8, 16.0, '#5EC2F5');
  stages.OUTER_SHELF_DEEP_BIOME.add(deepGodRays.group);
  const deepSeafloorFill = new THREE.PointLight('#7CE0FF', 9.5, 14.0, 1.35);
  deepSeafloorFill.position.set(0.0, 0.85, 1.65);
  stages.OUTER_SHELF_DEEP_BIOME.add(deepSeafloorFill);
  const deepSnow = createMoteField(stages.OUTER_SHELF_DEEP_BIOME, 1350, 18, 7.0, 16, 0.05, '#B8E0F2', 9101);

  // ===========================================================================
  // REAL-TIME FRAME EVALUATOR: EXACT HYDRODYNAMICS, GRAVITY TURBIDITY & IK!
  // ===========================================================================
  const tmpVecA = new THREE.Vector3();
  const tmpVecB = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const upAxis = new THREE.Vector3(0, 1, 0);

  function updateWorldAtFrame(frame, activeSceneId) {
    // Seamless 60.0s periodic phase uLoop in [0, 1]: f=0 and f=1799 evaluate identical phase!
    const t = frame / FPS;
    const uLoop = frame >= TOTAL_FRAMES - 1 ? 0.0 : frame / (TOTAL_FRAMES - 1);
    const twoPiLoop = uLoop * Math.PI * 2.0;

    for (const [id, grp] of Object.entries(stages)) {
      grp.visible = id === activeSceneId;
    }

    // Animate underwater caustic UV phase (periodic over 60s!)
    causticTex.offset.set(
      0.35 * Math.cos(twoPiLoop * 3.0),
      0.35 * Math.sin(twoPiLoop * 2.0)
    );

    // -------------------------------------------------------------------------
    // 1. SHALLOW REEF PHYSICS (S01, S02, S10)
    // -------------------------------------------------------------------------
    if (activeSceneId === 'CAMBRIAN_SHALLOW_REEF') {
      // Crisis progress: 0.0 during S01 & S10, ramps smoothly [6.80s .. 13.40s] in S02!
      const isCrisisShot = t >= 6.58 && t < 13.62;
      const crisisP = isCrisisShot ? THREE.MathUtils.clamp((t - 6.80) / 5.4, 0.0, 1.0) : 0.0;
      const vacDim = t >= 6.45 && t < 6.84 ? THREE.MathUtils.smoothstep(t, 6.45, 6.72) : 0.0;

      const bgHealthy = new THREE.Color('#0B3B4B');
      const bgCrisis = new THREE.Color('#232722');
      scene.background.copy(bgHealthy).lerp(bgCrisis, Math.max(crisisP, vacDim * 0.45));
      scene.fog.color.copy(scene.background);
      scene.fog.density = 0.062 + 0.088 * crisisP;

      hemiLight.color.set(crisisP > 0.3 ? '#8C9482' : '#A8F2FF');
      hemiLight.groundColor.set('#182A30');
      hemiLight.intensity = 1.95 * (1.0 - 0.48 * crisisP - 0.30 * vacDim);
      keyLight.color.set('#E2FAFF');
      keyLight.position.set(-5.5, 14.0, 6.2);
      keyLight.intensity = 3.55 * (1.0 - 0.72 * crisisP - 0.45 * vacDim);
      rimLight.color.set('#64D8EE');
      rimLight.intensity = 1.85 * (1.0 - 0.50 * crisisP);
      macroSpot.intensity = 0.0;

      causticFloorMat.opacity = 0.34 * (1.0 - 0.92 * crisisP - 0.55 * vacDim);
      for (const ray of reefGodRays.rays) {
        ray.mat.opacity =
          ray.baseOp *
          (0.75 + 0.25 * Math.sin(twoPiLoop * 4.0 + ray.phase)) *
          (1.0 - 0.94 * crisisP - 0.50 * vacDim);
        ray.mesh.position.x = ray.baseX + 0.18 * Math.sin(twoPiLoop * 2.0 + ray.phase);
      }

      // Hydrodynamic thrust-glide propulsion along closed periodic Catmull-Rom curve!
      // 6 periodic fin-thrust surges around the 60s loop: s(u) = u + surgeMod / (2*pi*6)
      const uArc = (uLoop + 0.011 * Math.sin(twoPiLoop * 6.0) + 1.0) % 1.0;
      const uAhead = (uArc + 0.004) % 1.0;
      const uBehind = (uArc - 0.004 + 1.0) % 1.0;
      heroReefCurve.getPointAt(uArc, tmpVecA);
      heroReefCurve.getPointAt(uAhead, tmpVecB);
      const pPrev = heroReefCurve.getPointAt(uBehind);

      // Centripetal turn curvature -> realistic hydrodynamic roll banking!
      const v1x = tmpVecA.x - pPrev.x;
      const v1z = tmpVecA.z - pPrev.z;
      const v2x = tmpVecB.x - tmpVecA.x;
      const v2z = tmpVecB.z - tmpVecA.z;
      const crossY = v1x * v2z - v1z * v2x;
      const bankRoll = THREE.MathUtils.clamp(-crossY * 145.0, -0.42, 0.42);

      heroAnomalocaris.root.position.copy(tmpVecA);
      heroAnomalocaris.root.lookAt(tmpVecB);
      heroAnomalocaris.bankGroup.rotation.z = bankRoll;
      // Exact periodic mixer time (integer multiple of clip cycle feel, phase=0 at f=0 & f=1800!)
      const flapPhase = 22.0 * uLoop + 0.18 * Math.sin(twoPiLoop * 6.0);
      heroAnomalocaris.mixer.setTime(flapPhase);
      heroAnomalocaris.root.visible = !isCrisisShot;

      // Wingman Anomalocaris cruising deeper background ridge
      const uWing = (uLoop + 0.44) % 1.0;
      heroReefCurve.getPointAt(uWing, tmpVecA);
      heroReefCurve.getPointAt((uWing + 0.005) % 1.0, tmpVecB);
      wingAnomalocaris.root.position.set(tmpVecA.x * 1.35 - 1.2, tmpVecA.y + 0.55, tmpVecA.z - 2.6);
      wingAnomalocaris.root.lookAt(tmpVecB.x * 1.35 - 1.2, tmpVecB.y + 0.55, tmpVecB.z - 2.6);
      wingAnomalocaris.mixer.setTime(20.0 * uLoop);
      wingAnomalocaris.root.visible = !isCrisisShot;

      // Reef Opabinia A & B (settle lifelessly onto silt during S02 crisis!)
      const opaX = -0.85 + 0.95 * Math.sin(twoPiLoop * 2.0);
      const opaZ = 1.55 + 0.65 * Math.cos(twoPiLoop * 2.0);
      const floorY = shallowReefHeight(opaX, opaZ);
      const swimY = floorY + 0.48 + 0.10 * Math.sin(twoPiLoop * 5.0);
      reefOpabiniaA.root.position.set(
        opaX,
        THREE.MathUtils.lerp(swimY, floorY + 0.06, crisisP),
        opaZ
      );
      reefOpabiniaA.root.rotation.y = Math.atan2(
        0.95 * Math.cos(twoPiLoop * 2.0),
        -0.65 * Math.sin(twoPiLoop * 2.0)
      );
      reefOpabiniaA.bankGroup.rotation.z = crisisP * 0.78;
      reefOpabiniaA.mixer.setTime(18.0 * uLoop * (1.0 - 0.85 * crisisP));

      const opaBX = 1.05 + 0.75 * Math.cos(twoPiLoop * 2.0);
      const opaBZ = 0.65 + 0.55 * Math.sin(twoPiLoop * 2.0);
      const floorBY = shallowReefHeight(opaBX, opaBZ);
      reefOpabiniaB.root.position.set(
        opaBX,
        THREE.MathUtils.lerp(floorBY + 0.62, floorBY + 0.06, crisisP),
        opaBZ
      );
      reefOpabiniaB.root.rotation.y = -0.8 + 0.4 * Math.sin(twoPiLoop * 2.0);
      reefOpabiniaB.bankGroup.rotation.z = -crisisP * 0.68;
      reefOpabiniaB.mixer.setTime(16.0 * uLoop * (1.0 - 0.85 * crisisP));

      // Traveling hydrodynamic bottom-current wave across sponges + S02 bleaching!
      const bleachCol = new THREE.Color('#8A887E');
      for (const sp of reefSponges) {
        const wave = Math.sin(twoPiLoop * 4.0 - sp.x * 0.65 + sp.phase);
        sp.obj.rotation.z = 0.065 * wave * (1.0 - 0.65 * crisisP) + 0.14 * crisisP;
        sp.obj.rotation.x = 0.04 * Math.cos(twoPiLoop * 3.0 - sp.z * 0.5 + sp.phase);
        for (const m of sp.mats) {
          m.color.copy(m.userData.baseColor).lerp(bleachCol, crisisP * 0.78);
        }
      }

      // Terrain-IK Reef Trilobites
      for (const tr of reefTrilobites) {
        const ang = twoPiLoop * tr.freq * (1.0 - 0.7 * crisisP) + tr.phase;
        const tx = tr.cx + Math.cos(ang) * tr.rx;
        const tz = tr.cz + Math.sin(ang) * tr.rz;
        const ty = shallowReefHeight(tx, tz);
        const nrm = terrainNormal(shallowReefHeight, tx, tz);
        tr.obj.position.set(tx, ty + 0.005, tz);
        tmpQuat.setFromUnitVectors(upAxis, nrm);
        tr.obj.quaternion.copy(tmpQuat);
        tr.obj.rotateY(Math.atan2(-Math.sin(ang) * tr.rx, Math.cos(ang) * tr.rz));
      }

      // Periodic marine snow + crisis ash
      for (let i = 0; i < reefSnow.ph.length; i++) {
        const ph = reefSnow.ph[i];
        reefSnow.pos[i * 3] = reefSnow.base[i * 3] + 0.22 * Math.sin(twoPiLoop * 3.0 + ph);
        reefSnow.pos[i * 3 + 1] = reefSnow.base[i * 3 + 1] + 0.16 * Math.cos(twoPiLoop * 2.0 + ph);
        reefSnow.pos[i * 3 + 2] = reefSnow.base[i * 3 + 2] + 0.14 * Math.sin(twoPiLoop * 2.0 + ph * 1.3);
      }
      reefSnow.geo.attributes.position.needsUpdate = true;

      crisisAsh.pts.visible = isCrisisShot;
      if (isCrisisShot) {
        crisisAsh.mat.opacity = 0.52 * crisisP;
        for (let i = 0; i < crisisAsh.ph.length; i++) {
          const ph = crisisAsh.ph[i];
          crisisAsh.pos[i * 3] = crisisAsh.base[i * 3] - 0.85 * crisisP + 0.18 * Math.sin(t * 1.4 + ph);
          crisisAsh.pos[i * 3 + 1] = crisisAsh.base[i * 3 + 1] - 1.35 * crisisP;
          crisisAsh.pos[i * 3 + 2] = crisisAsh.base[i * 3 + 2];
        }
        crisisAsh.geo.attributes.position.needsUpdate = true;
      }
    }

    // -------------------------------------------------------------------------
    // 2. CONTINENTAL SLOPE GRAVITY TURBIDITY AVALANCHE (S03: t = 13.60..19.87s)
    // -------------------------------------------------------------------------
    if (activeSceneId === 'CONTINENTAL_SLOPE_AVALANCHE') {
      const pAval = THREE.MathUtils.clamp((t - 13.75) / 5.75, 0.0, 1.0);
      // Reduced-gravity acceleration curve -> viscous deceleration & compaction
      const frontDist = -5.6 + 11.4 * (1.0 - Math.pow(1.0 - pAval, 2.05));

      scene.background.set('#1C465C');
      scene.fog.color.set('#224C60');
      scene.fog.density = 0.048 + 0.028 * Math.sin(pAval * Math.PI);

      hemiLight.color.set('#B4EAFA');
      hemiLight.groundColor.set('#3A3630');
      hemiLight.intensity = 3.15;
      keyLight.color.set('#ECFAFF');
      keyLight.position.set(-4.5, 14.0, 6.5);
      keyLight.intensity = 4.65;
      rimLight.color.set('#86D8F2');
      rimLight.intensity = 2.65;
      macroSpot.intensity = 0.0;

      // Tumbling 3D .glb rock clasts rolling down the continental slope ahead of the mudflow!
      const settle = THREE.MathUtils.smoothstep(t, 18.1, 19.75);
      for (const lb of mudLobes) {
        const d = Math.min(2.25, frontDist - lb.lag);
        const lx = d * 0.72 - lb.laneOffset * 0.35;
        const lz = Math.min(2.05, d * 0.52 + lb.laneOffset * 0.68);
        const groundY = slopeHeight(lx, lz);
        const bounce = Math.abs(Math.sin(t * lb.spin * 1.4 + lb.lag)) * lb.rad * 0.45 * (1.0 - settle);
        lb.mesh.position.set(lx, groundY + lb.rad * 0.25 + bounce - 0.14 * settle, lz);
        lb.mesh.rotation.set(t * lb.spin * (1.0 - 0.8 * settle), lb.lag, -t * lb.spin * 0.7 * (1.0 - 0.8 * settle));
      }

      // Volumetric billowing sediment plume clouds sweeping downslope and compacting!
      for (let i = 0; i < plumeCount; i++) {
        const ps = plumeSeeds[i];
        const d = Math.min(2.35, frontDist - ps.lag);
        const px = d * 0.75 - ps.lane * 0.35 + 0.28 * Math.sin(t * 1.8 + ps.ph);
        const pz = Math.min(2.15, d * 0.55 + ps.lane * 0.78 + 0.25 * Math.cos(t * 1.6 + ps.ph));
        const activeHead = THREE.MathUtils.clamp(1.0 - Math.max(0.0, ps.lag - (frontDist + 5.6)) * 0.6, 0.0, 1.0);
        const py =
          activeHead > 0.02
            ? slopeHeight(px, pz) + ps.loft * (1.0 - 0.84 * settle)
            : -25.0;
        plumePos[i * 3] = px;
        plumePos[i * 3 + 1] = py;
        plumePos[i * 3 + 2] = pz;
      }
      plumeGeo.attributes.position.needsUpdate = true;
      plumeMat.opacity = 0.44 * (1.0 - 0.62 * settle);

      // Rising compacted fine-sediment blanket physically burying the soft-bodied carcasses!
      const buryLift = THREE.MathUtils.smoothstep(t, 15.1, 18.85);
      for (const sp of slopeSpecimens) {
        const hy = slopeHeight(sp.x, sp.z);
        sp.actor.root.position.set(sp.x, hy + 0.09 - 0.26 * buryLift, sp.z);
      }
      const posArr = mudBlanketGeo.attributes.position;
      for (let i = 0; i < posArr.count; i++) {
        const bx = posArr.getX(i);
        const bz = posArr.getZ(i);
        const gh = slopeHeight(bx, bz);
        // Flatten progressively toward calm horizontal laminae for match-cut into Hunan shale!
        const flatTarget = -0.76 + 0.015 * Math.sin(bx * 2.5 + bz * 1.8);
        const covered = gh - 0.14 + 0.42 * buryLift;
        posArr.setY(i, THREE.MathUtils.lerp(covered, Math.max(covered, flatTarget), buryLift * 0.65));
      }
      posArr.needsUpdate = true;
      mudBlanketGeo.computeVertexNormals();

      // Turbulent billowing silt cloud
      for (let i = 0; i < siltCount; i++) {
        const sd = siltSeeds[i];
        const d = frontDist - sd.u0 * 5.8;
        const sx = d * 0.78 - sd.lane * 0.35 + 0.22 * Math.sin(t * 2.8 + sd.ph);
        const sz = d * 0.58 + sd.lane * 0.85 + 0.22 * Math.cos(t * 2.4 + sd.ph);
        const settle = THREE.MathUtils.smoothstep(t, 18.2, 19.8);
        const sy = slopeHeight(sx, sz) + sd.loft * (1.0 - 0.82 * settle) * Math.max(0.0, 1.0 - Math.abs(d - frontDist) * 0.16);
        siltPos[i * 3] = sx;
        siltPos[i * 3 + 1] = sy;
        siltPos[i * 3 + 2] = sz;
      }
      siltGeo.attributes.position.needsUpdate = true;
      siltMat.opacity = 0.72 * (1.0 - 0.55 * THREE.MathUtils.smoothstep(t, 18.6, 19.85));

      // Rising Minnaert pore-water bubbles escaping the compacting mud!
      for (let i = 0; i < bubCount; i++) {
        const bb = bubSeeds[i];
        const dtB = Math.max(0.0, t - bb.tStart);
        const bx = bb.x + 0.05 * Math.sin(t * 5.2 + bb.wobble);
        const bz = bb.z + 0.05 * Math.cos(t * 4.7 + bb.wobble);
        const by = dtB > 0.0 ? slopeHeight(bb.x, bb.z) + dtB * bb.speed : -25.0;
        bubPos[i * 3] = bx;
        bubPos[i * 3 + 1] = by;
        bubPos[i * 3 + 2] = bz;
      }
      bubGeo.attributes.position.needsUpdate = true;
    }

    // -------------------------------------------------------------------------
    // 3. HUAYUAN QUARRY & 105MM MACRO FOSSIL PROOF (Shots S04 & S08)
    // -------------------------------------------------------------------------
    if (activeSceneId === 'HUAYUAN_QUARRY_SITE') {
      const isMacroShot = t >= 43.35 && t < 49.65;
      scene.background.set(isMacroShot ? '#14181D' : '#7C8E9B');
      scene.fog.color.set(isMacroShot ? '#161B20' : '#8596A2');
      scene.fog.density = isMacroShot ? 0.022 : 0.036;

      hemiLight.color.set('#EBF2F7');
      hemiLight.groundColor.set('#3E4246');
      hemiLight.intensity = isMacroShot ? 1.35 : 2.95;
      keyLight.color.set('#FFF8EE');
      keyLight.position.set(5.2, 11.5, 7.2);
      keyLight.intensity = isMacroShot ? 2.35 : 4.10;
      rimLight.color.set('#B4D4E8');
      rimLight.intensity = isMacroShot ? 1.45 : 1.95;
      macroSpot.intensity = isMacroShot ? 7.8 : 2.6;

      // Exact Chisel Strike (t = 21.10s) -> Upper Counterpart Lift (21.25..22.35s) -> Brush Sweep (22.35..25.40s)!
      if (slabUpperNode) {
        if (isMacroShot) {
          slabUpperNode.visible = false;
        } else {
          slabUpperNode.visible = true;
          const crackJump = THREE.MathUtils.smoothstep(t, 21.08, 21.18);
          const liftP = THREE.MathUtils.smoothstep(t, 21.25, 22.35);
          const easeLift = liftP * liftP * (3.0 - 2.0 * liftP);
          slabUpperNode.position.set(
            0.34 * easeLift,
            0.0045 * crackJump + 0.055 * Math.sin(easeLift * Math.PI) - 0.012 * easeLift,
            -0.06 * easeLift
          );
          slabUpperNode.rotation.set(-0.12 * easeLift, 0.24 * easeLift, -0.32 * Math.sin(easeLift * Math.PI * 0.65));
        }
      }

      // Chisel & Hammer animation in S04 (hidden cleanly during S08 105mm macro!)
      if (chiselNode && hammerNode && brushNode) {
        if (isMacroShot) {
          chiselNode.visible = false;
          hammerNode.visible = false;
          brushNode.visible = false;
        } else {
          const strikeWindow = t < 21.55;
          chiselNode.visible = true;
          hammerNode.visible = true;
          const hitRecoil = Math.exp(-Math.pow((t - 21.10) / 0.075, 2.0));
          if (strikeWindow) {
            chiselNode.position.set(-0.205, 0.904 - 0.006 * hitRecoil, 0.04);
            chiselNode.rotation.set(0.12, 0.0, -1.08);
            const swingDown =
              t < 21.10
                ? THREE.MathUtils.smoothstep(t, 20.65, 21.10)
                : 1.0 - 0.65 * THREE.MathUtils.smoothstep(t, 21.10, 21.45);
            hammerNode.position.set(-0.34, 1.12 - 0.09 * swingDown, -0.02);
            hammerNode.rotation.set(0.25, 0.35, -0.55 - 0.68 * swingDown);
          } else {
            // Set chisel & hammer neatly on oak bench beside slab
            const park = THREE.MathUtils.smoothstep(t, 21.55, 22.15);
            chiselNode.position.set(
              THREE.MathUtils.lerp(-0.205, -0.34, park),
              THREE.MathUtils.lerp(0.904, 0.876, park),
              THREE.MathUtils.lerp(0.04, 0.24, park)
            );
            chiselNode.rotation.set(0.0, 0.45 * park, -Math.PI * 0.48);
            hammerNode.position.set(0.46, 0.882, 0.20);
            hammerNode.rotation.set(Math.PI * 0.5, 0.0, -0.35);
          }

          // Fine Sable Brush sweeps across the exposed 3D fossil from t = 22.35s .. 25.40s!
          const brushActive = t >= 22.30 && t <= 25.80;
          brushNode.visible = true;
          if (brushActive) {
            const bp = THREE.MathUtils.clamp((t - 22.35) / 3.05, 0.0, 1.0);
            const sweepX = -0.11 + 0.22 * bp + 0.035 * Math.sin(bp * Math.PI * 5.0);
            const sweepZ = 0.04 + 0.032 * Math.cos(bp * Math.PI * 5.0);
            brushNode.position.set(sweepX, 0.909, sweepZ);
            brushNode.rotation.set(0.38, 0.2 * Math.sin(bp * Math.PI * 5.0), -0.45);
          } else {
            brushNode.position.set(0.32, 0.876, 0.22);
            brushNode.rotation.set(Math.PI * 0.48, 0.0, 0.28);
          }
        }
      }

      quarryBenchLight.intensity = isMacroShot ? 1.5 : 12.0;
      quarryCliffLight.intensity = isMacroShot ? 0.0 : 16.0;

      // Rigged Paleontologist Researcher proven V5 ergonomic posture & brushing motion!
      researcherRoot.visible = !isMacroShot;
      if (!isMacroShot) {
        const breath = 0.02 * Math.sin(t * 2.1);
        const brushReach = t >= 22.2 ? THREE.MathUtils.smoothstep(t, 22.2, 22.6) : 0.45;
        const wristSpin = 0.22 * Math.sin((t - 22.35) * 5.2) * brushReach;
        setBoneEulerOffset('Spine1', 0.12 + breath, 0.0, 0.0);
        setBoneEulerOffset('Spine2', 0.14, 0.0, 0.0);
        setBoneEulerOffset('Neck', 0.14, 0.05 * Math.sin(t * 0.9), 0.0);
        setBoneEulerOffset('Head', 0.16, 0.04 * Math.cos(t * 1.1), 0.0);
        // Mathematically verified Mixamo arm chain: rx=+1.15 drops upper arms along ribs, ForeArm rz=±1.05 reaches forward over bench!
        setBoneEulerOffset('LeftArm', 1.15, 0.0, 0.30, 'XYZ');
        setBoneEulerOffset('LeftForeArm', 0.24, 0.0, 1.02, 'XYZ');
        setBoneEulerOffset('RightArm', 1.12, 0.0, -0.34 - 0.10 * brushReach, 'XYZ');
        setBoneEulerOffset('RightForeArm', 0.26, wristSpin, -1.06 - 0.08 * brushReach, 'XYZ');
        setBoneEulerOffset('RightHand', 0.12, wristSpin, 0.0, 'XYZ');
      }

      // Rock cleavage dust puff at t = 21.10s
      const dtCleave = t - 21.10;
      if (dtCleave >= 0.0 && dtCleave < 2.2) {
        cleaveMat.opacity = 0.58 * (1.0 - dtCleave / 2.2);
        for (let i = 0; i < cleaveDustCount; i++) {
          const cs = cleaveSeeds[i];
          cleaveDustPos[i * 3] = -0.12 + cs.vx * dtCleave;
          cleaveDustPos[i * 3 + 1] = 0.91 + cs.vy * dtCleave - 0.38 * dtCleave * dtCleave;
          cleaveDustPos[i * 3 + 2] = 0.04 + cs.vz * dtCleave;
        }
        cleaveGeo.attributes.position.needsUpdate = true;
      } else {
        cleaveMat.opacity = 0.0;
      }

      // Sequential #F4B942 mineral nerve-trace glow in S08 (t = 45.60s optic lobes, t = 46.75s ventral nerve cord!)
      const opticGlow = isMacroShot
        ? 0.12 + 1.55 * THREE.MathUtils.smoothstep(t, 45.50, 46.05)
        : 0.06;
      const vncGlow = isMacroShot
        ? 0.12 + 1.55 * THREE.MathUtils.smoothstep(t, 46.65, 47.45)
        : 0.06;
      for (const m of opticMats) m.emissiveIntensity = opticGlow;
      for (const m of vncMats) m.emissiveIntensity = vncGlow;

      for (let i = 0; i < quarryMist.ph.length; i++) {
        const ph = quarryMist.ph[i];
        quarryMist.pos[i * 3] = quarryMist.base[i * 3] + 0.35 * Math.sin(t * 0.25 + ph);
        quarryMist.pos[i * 3 + 1] = quarryMist.base[i * 3 + 1] + 2.2;
        quarryMist.pos[i * 3 + 2] = quarryMist.base[i * 3 + 2] - 2.5;
      }
      quarryMist.geo.attributes.position.needsUpdate = true;
    }

    // -------------------------------------------------------------------------
    // 4. OUTER-SHELF DEEP BIOME (Shots S05, S06, S07, S09 — 153 Species Refuge!)
    // -------------------------------------------------------------------------
    if (activeSceneId === 'OUTER_SHELF_DEEP_BIOME') {
      scene.background.set('#0A2B44');
      scene.fog.color.set('#0D3350');
      scene.fog.density = 0.046;

      hemiLight.color.set('#8AD8F5');
      hemiLight.groundColor.set('#162B3D');
      hemiLight.intensity = 2.45;
      keyLight.color.set('#C4ECFF');
      keyLight.position.set(3.8, 15.0, 5.8);
      keyLight.intensity = 3.95;
      rimLight.color.set('#62C0F0');
      rimLight.intensity = 2.35;
      macroSpot.intensity = 0.0;

      for (const ray of deepGodRays.rays) {
        ray.mat.opacity = ray.baseOp * 0.82 * (0.75 + 0.25 * Math.sin(t * 0.9 + ray.phase));
      }

      // Hero Deep Anomalocaris gliding smoothly across outer-shelf terrace (rises upward at end of S09!)
      const riseS09 = t >= 53.2 ? THREE.MathUtils.smoothstep(t, 53.2, 55.85) : 0.0;
      const az = -0.65 + 0.85 * Math.sin(t * 0.42);
      const ay = -0.18 + 0.16 * Math.sin(t * 0.65) + 0.75 * riseS09;
      if (t >= 39.3 && t < 43.45) {
        // S07: Cruise majestically behind spiny Hallucigenia in background bokeh!
        const s07x = -0.95 + (t - 39.3) * 0.44;
        deepAnomalocarisHero.root.position.set(s07x, -0.32, -0.75);
        deepAnomalocarisHero.root.lookAt(s07x + 1.0, -0.32, -0.75);
      } else {
        const px0 = 0.45 * Math.sin(t * 0.38) * 2.6;
        const px1 = 0.45 * Math.sin((t + 0.05) * 0.38) * 2.6;
        const pz1 = -0.65 + 0.85 * Math.sin((t + 0.05) * 0.42);
        deepAnomalocarisHero.root.position.set(px0, ay, az);
        deepAnomalocarisHero.root.lookAt(px1, ay + 0.03 * riseS09, pz1);
      }
      deepAnomalocarisHero.bankGroup.rotation.z = 0.18 * Math.sin(t * 0.38);
      deepAnomalocarisHero.mixer.setTime(t * 0.88);

      const bx0 = -2.2 + 2.4 * Math.cos(t * 0.28);
      const bz0 = -3.4 + 1.2 * Math.sin(t * 0.28);
      const bx1 = -2.2 + 2.4 * Math.cos((t + 0.05) * 0.28);
      const bz1 = -3.4 + 1.2 * Math.sin((t + 0.05) * 0.28);
      deepAnomalocarisB.root.position.set(bx0, 0.55 + 0.22 * Math.sin(t * 0.5), bz0);
      deepAnomalocarisB.root.lookAt(bx1, 0.55 + 0.22 * Math.sin((t + 0.05) * 0.5), bz1);
      deepAnomalocarisB.mixer.setTime(t * 0.76);

      // Probing Outer-Shelf Opabinia guild (featured prominently in S06 & S09!)
      const opx = 0.22 + 0.75 * Math.sin(t * 0.44);
      const opz = 0.15 + 0.55 * Math.cos(t * 0.44);
      const opxNext = 0.22 + 0.75 * Math.sin((t + 0.05) * 0.44);
      const opzNext = 0.15 + 0.55 * Math.cos((t + 0.05) * 0.44);
      deepOpabiniaHero.root.position.set(opx, outerShelfHeight(opx, opz) + 0.34 + 0.06 * Math.sin(t * 1.4), opz);
      deepOpabiniaHero.root.lookAt(opxNext, outerShelfHeight(opxNext, opzNext) + 0.34, opzNext);
      deepOpabiniaHero.mixer.setTime(t * 0.92);

      deepOpabiniaB.root.position.set(-1.35 + 0.55 * Math.cos(t * 0.36), -0.45, -1.45 + 0.45 * Math.sin(t * 0.36));
      deepOpabiniaB.root.rotation.y = 0.9 + 0.35 * Math.sin(t * 0.36);
      deepOpabiniaB.mixer.setTime(t * 0.82);

      // Terrain-Locked Spiny Hallucigenia walking across rippled silt (S07 hero MCU dead-center!)
      const clampHx = t >= 39.0 && t < 43.5 ? -0.14 + (t - 39.3) * 0.065 : -0.15 + 0.25 * Math.sin(t * 0.22);
      const hz = 0.42 + 0.03 * Math.sin(t * 0.8);
      const hy = outerShelfHeight(clampHx, hz);
      const hNrm = terrainNormal(outerShelfHeight, clampHx, hz);
      deepHallucigeniaHero.root.position.set(clampHx, hy + 0.14, hz);
      tmpQuat.setFromUnitVectors(upAxis, hNrm);
      deepHallucigeniaHero.root.quaternion.copy(tmpQuat);
      deepHallucigeniaHero.root.rotateY(Math.PI * 0.48); // Head facing +X across frame!
      deepHallucigeniaHero.mixer.setTime(t * 1.15);

      const hbx = 0.62;
      const hbz = -0.42;
      deepHallucigeniaB.root.position.set(hbx, outerShelfHeight(hbx, hbz) + 0.09, hbz);
      deepHallucigeniaB.root.rotation.y = -0.75;
      deepHallucigeniaB.mixer.setTime(t * 0.90);

      // Traveling bottom-current wave across all 36 outer-shelf sponges
      for (const sp of deepSponges) {
        const w = Math.sin(t * 1.35 - sp.x * 0.55 + sp.phase);
        sp.obj.rotation.z = 0.075 * w;
        sp.obj.rotation.x = 0.035 * Math.cos(t * 1.05 - sp.z * 0.45 + sp.phase);
      }

      // Terrain-IK Crawling Outer-Shelf Trilobites
      for (const tr of deepTrilobites) {
        const ang = tr.dirAngle + 0.35 * Math.sin(t * 0.3 + tr.phase);
        const tx = tr.x0 + Math.cos(ang) * (t * tr.speed % 1.4);
        const tz = tr.z0 + Math.sin(ang) * (t * tr.speed % 1.4);
        const ty = outerShelfHeight(tx, tz);
        const nrm = terrainNormal(outerShelfHeight, tx, tz);
        tr.obj.position.set(tx, ty + 0.005, tz);
        tmpQuat.setFromUnitVectors(upAxis, nrm);
        tr.obj.quaternion.copy(tmpQuat);
        tr.obj.rotateY(Math.atan2(Math.cos(ang), Math.sin(ang)));
      }

      for (let i = 0; i < deepSnow.ph.length; i++) {
        const ph = deepSnow.ph[i];
        deepSnow.pos[i * 3] = deepSnow.base[i * 3] + 0.24 * Math.sin(t * 0.35 + ph);
        deepSnow.pos[i * 3 + 1] = deepSnow.base[i * 3 + 1] - ((t * 0.06) % 1.2);
        deepSnow.pos[i * 3 + 2] = deepSnow.base[i * 3 + 2] + 0.16 * Math.cos(t * 0.30 + ph);
      }
      deepSnow.geo.attributes.position.needsUpdate = true;
    }
  }

  return {
    scene,
    stages,
    updateWorldAtFrame,
  };
}
