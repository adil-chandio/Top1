import * as THREE from 'three';
import {
  mulberry32,
  buildNormalFromCanvas,
  GLM,
  createGroundContactAO,
  createTexelSnappedShadowRig,
  createVolumetricSpotlightCone,
  createLoopLockedDustMotes,
  createImpactShockwaveRing,
  BUILTIN_HUMAN_GLBS,
  loadRiggedHumanActor,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  SHARED_VFX_UNIFORMS,
  makeGlbPbrMaterial,
  applyGlbPbrMaterial,
  extractFirstGeometry,
  loadGlbAsset,
} from './v8_glb_pbr.js';
import VOICE_LOCK from './voice-lock-zhur-wolf-v8.json';

/**
 * MONARCH V8.5 ULTRA CHAOS `.glb` + `240 Hz` NEWTONIAN PHYSICS + CUSTOM GLSL WORLD
 * Project: `extinct-yukon-wolf-pup-v8` ("This puppy is fifty-seven thousand years old.")
 */

export const FPS = VOICE_LOCK.fps || 30;
export const DURATION = VOICE_LOCK.duration_s || 37.5;
export const TOTAL_FRAMES = VOICE_LOCK.total_frames || 1125;

const S02_START_F = VOICE_LOCK.shots.find((s) => s.id === 'S02')?.f0 ?? 113;
const S05_START_F = VOICE_LOCK.shots.find((s) => s.id === 'S05')?.f0 ?? 323;
const S08_START_F = VOICE_LOCK.shots.find((s) => s.id === 'S08')?.f0 ?? 583;
const S11_START_F = VOICE_LOCK.shots.find((s) => s.id === 'S11')?.f0 ?? 818;

// =============================================================================
// 1. PROCEDURAL HIGH-RES TEXTURES & SOBEL NORMAL MAPS
// =============================================================================
function buildWolfPelageTextures(seed = 5701, baseHex = '#7c5d41', frostAmt = 0.34) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 4800; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const len = 10 + rng() * 26;
    const ang = (rng() - 0.5) * 0.32;
    const v = rng();
    if (v > 1.0 - frostAmt * 0.58) {
      ctx.strokeStyle = `rgba(232, 246, 255, ${0.22 + rng() * 0.30})`;
    } else if (v > 0.42) {
      ctx.strokeStyle = `rgba(176, 136, 94, ${0.25 + rng() * 0.30})`;
    } else {
      ctx.strokeStyle = `rgba(42, 29, 20, ${0.28 + rng() * 0.32})`;
    }
    ctx.lineWidth = 0.8 + rng() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const albedo = new THREE.CanvasTexture(cv);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const normal = buildNormalFromCanvas(cv, 2.7, 512);
  return { albedo, normal };
}

function buildGlacialIceTextures(seed = 7200) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(seed);

  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0.0, '#bef0ff');
  g.addColorStop(0.48, '#55b6de');
  g.addColorStop(1.0, '#1f648a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 110; i++) {
    const y = rng() * S;
    ctx.strokeStyle = rng() > 0.36 ? 'rgba(236, 252, 255, 0.28)' : 'rgba(14, 48, 72, 0.24)';
    ctx.lineWidth = 1.0 + rng() * 4.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(S * 0.33, y + (rng() - 0.5) * 32, S * 0.66, y + (rng() - 0.5) * 32, S, y + (rng() - 0.5) * 16);
    ctx.stroke();
  }
  for (let i = 0; i < 1100; i++) {
    ctx.fillStyle = 'rgba(244, 253, 255, 0.34)';
    ctx.beginPath();
    ctx.arc(rng() * S, rng() * S, 0.6 + rng() * 2.0, 0, Math.PI * 2);
    ctx.fill();
  }

  const albedo = new THREE.CanvasTexture(cv);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const normal = buildNormalFromCanvas(cv, 2.4, 512);
  return { albedo, normal };
}

function buildPermafrostMuckTextures(seed = 2016) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(seed);

  ctx.fillStyle = '#3c3026';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 1.2 + rng() * 5.5;
    const c = rng();
    ctx.fillStyle = c > 0.85
      ? 'rgba(182, 228, 248, 0.28)'
      : (c > 0.44 ? 'rgba(92, 72, 54, 0.32)' : 'rgba(22, 16, 12, 0.36)');
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.4, r * 0.7, rng() * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const albedo = new THREE.CanvasTexture(cv);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const normal = buildNormalFromCanvas(cv, 2.7, 512);
  return { albedo, normal };
}

function buildChinookSalmonTextures(seed = 909) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(seed);

  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0.0, '#27423a');
  g.addColorStop(0.32, '#e04f2e');
  g.addColorStop(0.72, '#f26a44');
  g.addColorStop(1.0, '#d6dde3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = 'rgba(255, 240, 228, 0.22)';
  ctx.lineWidth = 1.0;
  for (let y = 0; y < S; y += 12) {
    for (let x = 0; x < S; x += 12) {
      ctx.strokeRect(x + (y % 24 === 0 ? 0 : 6), y, 10, 10);
    }
  }
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = 'rgba(16, 22, 20, 0.58)';
    ctx.beginPath();
    ctx.arc(rng() * S, rng() * S * 0.42, 1.5 + rng() * 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  const albedo = new THREE.CanvasTexture(cv);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const normal = buildNormalFromCanvas(cv, 2.0, 512);
  return { albedo, normal };
}

// =============================================================================
// 2. CUSTOM GLSL PLEISTOCENE SKY, TURBULENT WATER JET & BRAIDED YUKON RIVER SHADERS
// =============================================================================
function createPleistoceneAuroraSkyDome() {
  const geo = new THREE.SphereGeometry(68, 40, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0.0 },
      uGoldenAmt: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uGoldenAmt;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.15, 1.0);
        // Boreal golden-amber sunset horizon -> deep polar twilight -> sapphire zenith
        vec3 horizonGold = mix(vec3(0.32, 0.52, 0.68), vec3(0.98, 0.66, 0.36), uGoldenAmt);
        vec3 midSky = mix(vec3(0.12, 0.26, 0.42), vec3(0.18, 0.36, 0.56), uGoldenAmt);
        vec3 zenith = vec3(0.05, 0.11, 0.22);

        vec3 col = mix(horizonGold, midSky, smoothstep(-0.04, 0.28, h));
        col = mix(col, zenith, smoothstep(0.26, 0.82, h));

        // Subtle solar glow near (-0.38, 0.18, -0.90)
        vec3 sunDir = normalize(vec3(-0.34, 0.17, -0.92));
        float sunDot = max(dot(normalize(vDir), sunDir), 0.0);
        col += vec3(1.0, 0.78, 0.46) * pow(sunDot, 16.0) * 0.58 * uGoldenAmt;
        col += vec3(1.0, 0.92, 0.76) * pow(sunDot, 140.0) * 0.85 * uGoldenAmt;

        // Shimmering Pleistocene emerald-violet Aurora Borealis curtains in upper sky (h = 0.08..0.62)!
        float aurBand = smoothstep(0.06, 0.24, h) * (1.0 - smoothstep(0.46, 0.78, h));
        float wave1 = sin(vDir.x * 7.5 + uTime * 0.55 + sin(vDir.z * 4.0)) * 0.5 + 0.5;
        float wave2 = sin(vDir.x * 14.0 - uTime * 0.38 + vDir.y * 8.0) * 0.5 + 0.5;
        float curtain = pow(wave1 * wave2, 1.5) * aurBand;
        vec3 aurCol = mix(vec3(0.14, 0.92, 0.72), vec3(0.46, 0.42, 0.98), wave2);
        col += aurCol * curtain * 0.62;

        gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -5;
  mesh.frustumCulled = false;
  return mesh;
}

function createBraidedYukonRiverMesh() {
  const geo = new THREE.PlaneGeometry(42, 22, 64, 32);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0.0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float ripple = sin(p.x * 2.4 + uTime * 3.8) * cos(p.y * 3.2 - uTime * 2.6) * 0.018;
        p.z += ripple;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vec2 flowUv = vWorldPos.xz * 0.55 + vec2(uTime * 0.48, sin(vWorldPos.x * 0.4) * 0.08);
        float w1 = sin(flowUv.x * 6.2 + sin(flowUv.y * 4.5 + uTime * 1.8));
        float w2 = cos(flowUv.x * 11.4 - flowUv.y * 8.2 + uTime * 2.5);
        float rapids = clamp(0.5 + 0.5 * (w1 * 0.55 + w2 * 0.45), 0.0, 1.0);

        vec3 deepGlacial = vec3(0.05, 0.24, 0.36);
        vec3 turquoise = vec3(0.12, 0.52, 0.68);
        vec3 col = mix(deepGlacial, turquoise, smoothstep(0.25, 0.80, rapids));

        // Whitewater foam veins & golden sunset specular glints!
        float foam = pow(rapids, 5.5);
        float sunTrack = exp(-pow((vWorldPos.x + 1.2) * 0.28, 2.0));
        vec3 goldGlint = vec3(1.0, 0.78, 0.42) * pow(rapids, 7.0) * sunTrack * 1.35;
        col += vec3(0.82, 0.94, 1.0) * foam * 0.45 + goldGlint;

        float distFade = clamp((length(vWorldPos.xz) - 10.0) / 18.0, 0.0, 0.65);
        col = mix(col, vec3(0.45, 0.58, 0.68), distFade);

        gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), 0.90);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0.0, -0.05, -9.5);
  mesh.renderOrder = 11;
  mesh.frustumCulled = false;
  return mesh;
}

function createTurbulentWaterCannonBeam() {
  // Tapered cylinder aligned along +Z in local space so `.lookAt(target)` aims nozzle->cliff!
  const geo = new THREE.CylinderGeometry(0.022, 0.145, 1.0, 20, 24, true);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, 0.5);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
      uPower: { value: 1.0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float flare = vUv.y * 0.025 * sin(vUv.y * 28.0 - uTime * 36.0 + p.x * 18.0);
        p.x += flare;
        p.y += flare * 0.8;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPower;
      varying vec2 vUv;
      void main() {
        float streak1 = 0.5 + 0.5 * sin(vUv.x * 36.0 + sin(vUv.y * 18.0 - uTime * 42.0) * 2.5);
        float streak2 = 0.5 + 0.5 * cos(vUv.x * 22.0 - vUv.y * 32.0 + uTime * 54.0);
        float core = (1.0 - smoothstep(0.0, 0.92, vUv.y)) * 0.65 + 0.35;
        float endFade = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
        float alpha = (0.32 + 0.55 * streak1 * streak2) * core * endFade * uPower;
        vec3 col = mix(vec3(0.38, 0.82, 1.0), vec3(0.95, 0.99, 1.0), streak1 * core);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 17;
  mesh.frustumCulled = false;
  return mesh;
}

// =============================================================================
// 3. MASTER V8.5 ULTRA CHAOS WORLD BUILDER
// =============================================================================
export async function createZhurWolfWorldV8(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#07131f');

  const excludedFromShadow = [];
  const shadowRig = createTexelSnappedShadowRig(renderer, { mapSize: 1024, excludeObjects: excludedFromShadow });

  const baseUrl = '/projects/extinct-yukon-wolf-pup-v8/assets_glb';
  const [
    glbMummy,
    glbMacro,
    glbMonitor,
    glbCliffDen,
    glbLivingPup,
    glbHairRig,
    glbSalmonBison,
    glbRiverWolf,
    physMeta,
    physBuf,
    minerActor,
  ] = await Promise.all([
    loadGlbAsset(`${baseUrl}/zhur_mummified_pup_sdf.glb`),
    loadGlbAsset(`${baseUrl}/zhur_muzzle_macro_sdf.glb`),
    loadGlbAsset(`${baseUrl}/klondike_hydraulic_monitor.glb`),
    loadGlbAsset(`${baseUrl}/permafrost_cliff_and_den.glb`),
    loadGlbAsset(`${baseUrl}/living_wolf_pup_sdf.glb`),
    loadGlbAsset(`${baseUrl}/keratin_hair_isotope_rig.glb`),
    loadGlbAsset(`${baseUrl}/chinook_salmon_and_bison_foil.glb`),
    loadGlbAsset(`${baseUrl}/klondike_river_and_modern_wolf.glb`),
    fetch(`${baseUrl}/physics_bake_v8.json`).then((r) => r.json()),
    fetch(`${baseUrl}/physics_bake_v8.bin`).then((r) => r.arrayBuffer()),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, {
      scale: 1.0,
      fallbackColor: '#3a464e',
      rimTint: [0.98, 0.82, 0.56],
      rimStrength: 0.34,
    }),
  ]);

  const physFloats = new Float32Array(physBuf);

  const mummyFurTex = buildWolfPelageTextures(5701, '#78573b', 0.42);
  const livingPupFurTex = buildWolfPelageTextures(5702, '#96785a', 0.16);
  const modernWolfFurTex = buildWolfPelageTextures(5703, '#9a9288', 0.24);
  const blueIceTex = buildGlacialIceTextures(7200);
  const muckTex = buildPermafrostMuckTextures(2016);
  const salmonTex = buildChinookSalmonTextures(909);

  const markSolidShadow = (obj, cast = true, receive = true) => {
    if (!obj) return;
    obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = cast;
        o.receiveShadow = receive;
        o.frustumCulled = false;
      }
    });
  };

  function makeRadialSpriteTex(innerRgba, midRgba, outerRgba = 'rgba(0,0,0,0)') {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const g = cv.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0.0, innerRgba);
    gr.addColorStop(0.48, midRgba);
    gr.addColorStop(1.0, outerRgba);
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const tx = new THREE.CanvasTexture(cv);
    tx.needsUpdate = true;
    return tx;
  }

  const shardGeo = extractFirstGeometry(glbRiverWolf.nodes.BlueIceShard);
  const clodGeo = extractFirstGeometry(glbCliffDen.nodes.PermafrostCollapseBlockA);

  // ===========================================================================
  // SET 1: `alcoveRoot` — GOLDEN-AMBER & TURQUOISE-CYAN ICE CATHEDRAL (`S01`, `S04`, `S13`)
  // ===========================================================================
  const alcoveRoot = new THREE.Group();
  scene.add(alcoveRoot);

  const alcoveFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    makeGlbPbrMaterial({
      color: '#172634',
      map: muckTex.albedo,
      normalMap: muckTex.normal,
      normalScale: 0.24,
      mapRepeat: [38, 38],
      roughness: 0.52,
      clearcoat: 0.34,
      frostSparkle: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    })
  );
  alcoveFloor.rotation.x = -Math.PI / 2;
  alcoveFloor.position.y = -0.028;
  alcoveFloor.receiveShadow = true;
  alcoveRoot.add(alcoveFloor);

  const alcoveAO = createGroundContactAO({ width: 0.72, depth: 0.52, opacity: 0.58, floorY: -0.025 });
  alcoveAO.position.y = 0.0168;
  alcoveRoot.add(alcoveAO);

  // Zhur Mummy: Warm golden-amber preserved Pleistocene coat + glistening frost rim + V10 Micro-CT X-Ray!
  applyGlbPbrMaterial(glbMummy.nodes.ZhurMummyBodySDF, {
    color: '#bd8d60',
    emissive: '#241509',
    map: mummyFurTex.albedo,
    normalMap: mummyFurTex.normal,
    normalScale: 0.78,
    mapRepeat: [3.5, 3.5],
    roughness: 0.76,
    clearcoat: 0.12,
    subsurface: 0.46,
    frostSparkle: 0.48,
    rimTint: [1.0, 0.80, 0.48], // Warm golden rim!
    rimStrength: 0.56,
    allowXray: 1.0,
  });
  applyGlbPbrMaterial(glbMummy.nodes.ZhurMummyTeethAndClaws, {
    color: '#fff6e3',
    emissive: '#261e12',
    roughness: 0.16,
    clearcoat: 0.82,
    subsurface: 0.25,
    allowXray: 2.0,
  });
  applyGlbPbrMaterial(glbMummy.nodes.PermafrostSlateSlab, {
    color: '#22313f',
    map: muckTex.albedo,
    normalMap: muckTex.normal,
    normalScale: 0.55,
    mapRepeat: [2, 2],
    roughness: 0.44,
    clearcoat: 0.42,
    rimTint: [0.42, 0.84, 1.0],
    rimStrength: 0.32,
  });
  applyGlbPbrMaterial(glbMummy.nodes.MetricScaleBar10cm, {
    color: '#edf5fc',
    metalness: 0.90,
    roughness: 0.18,
    envIntensity: 1.45,
  });
  markSolidShadow(glbMummy.scene, true, true);
  alcoveRoot.add(glbMummy.scene);

  // Bioluminescent Subsurface Klondike Blue-Ice Cathedral Wall
  const alcoveIceWall = glbCliffDen.nodes.BlueIceWedgeWalls.clone(true);
  applyGlbPbrMaterial(alcoveIceWall, {
    color: '#5ec8f2',
    emissive: '#0c344d',
    map: blueIceTex.albedo,
    normalMap: blueIceTex.normal,
    normalScale: 0.62,
    mapRepeat: [2.5, 2.0],
    roughness: 0.16,
    clearcoat: 0.86,
    subsurface: 0.72,
    frostSparkle: 0.35,
    rimTint: [0.58, 0.94, 1.0],
    rimStrength: 0.58,
    side: THREE.DoubleSide,
  });
  markSolidShadow(alcoveIceWall, false, true);
  alcoveRoot.add(alcoveIceWall);

  // 10 Crystalline Ice Cathedral Pillars & Stalactites framing Zhur cleanly in left/right/upper periphery!
  const alcoveCrystalInst = new THREE.InstancedMesh(
    shardGeo,
    makeGlbPbrMaterial({
      color: '#76dbff',
      emissive: '#103e5c',
      map: blueIceTex.albedo,
      normalMap: blueIceTex.normal,
      roughness: 0.12,
      clearcoat: 0.92,
      subsurface: 0.78,
      rimTint: [0.75, 0.97, 1.0],
      rimStrength: 0.62,
      hasVertexAO: true,
    }),
    10
  );
  const crystalLayout = [
    [-0.58, 0.26, -0.22, 1.8, 2.8, 1.6, 0.08, 0.4, -0.14],
    [ 0.56, 0.28, -0.25, 1.7, 3.0, 1.6, -0.06, -0.5, 0.15],
    [-0.76, 0.38,  0.14, 1.5, 3.4, 1.5, 0.10, 0.8, -0.18],
    [ 0.74, 0.36,  0.12, 1.5, 3.2, 1.5, -0.08, -0.7, 0.18],
    [-0.36, 0.96, -0.18, 1.2, 2.4, 1.2, 3.05, 0.3, 0.15], // overhead ice stalactites!
    [ 0.34, 0.98, -0.20, 1.2, 2.5, 1.2, 3.08, -0.4, -0.14],
    [-0.12, 1.05, -0.32, 1.1, 2.2, 1.1, 3.12, 0.2, 0.05],
    [ 0.16, 1.04, -0.30, 1.1, 2.1, 1.1, 3.10, -0.2, -0.06],
    [-0.46, 0.06,  0.34, 1.1, 0.9, 1.1, 0.22, 0.6, -0.28],
    [ 0.44, 0.06,  0.32, 1.1, 0.85,1.1, 0.20, -0.5, 0.26],
  ];
  const initDummy = new THREE.Object3D();
  crystalLayout.forEach(([x, y, z, sx, sy, sz, rx, ry, rz], idx) => {
    initDummy.position.set(x, y, z);
    initDummy.rotation.set(rx, ry, rz);
    initDummy.scale.set(sx, sy, sz);
    initDummy.updateMatrix();
    alcoveCrystalInst.setMatrixAt(idx, initDummy.matrix);
  });
  alcoveCrystalInst.instanceMatrix.needsUpdate = true;
  alcoveCrystalInst.castShadow = false;
  alcoveCrystalInst.receiveShadow = true;
  alcoveRoot.add(alcoveCrystalInst);

  // Twin Volumetric God-Ray Cones (Warm Golden Discovery Key + Glacial Cyan Sky Shaft!)
  const polarLightBlade = createVolumetricSpotlightCone({
    color: '#5ad4ff',
    intensity: 0.14,
    topRadius: 0.32,
    bottomRadius: 1.35,
    height: 3.4,
    renderOrder: 24,
  });
  polarLightBlade.position.set(0.32, 1.38, -0.28);
  polarLightBlade.rotation.z = 0.26;
  alcoveRoot.add(polarLightBlade);

  const goldenKeyCone = createVolumetricSpotlightCone({
    color: '#ffbe6b',
    intensity: 0.13,
    topRadius: 0.22,
    bottomRadius: 0.95,
    height: 2.8,
    renderOrder: 25,
  });
  goldenKeyCone.position.set(-0.34, 1.18, 0.12);
  goldenKeyCone.rotation.z = -0.28;
  alcoveRoot.add(goldenKeyCone);

  // ===========================================================================
  // SET 2: `macroRoot` — S03 65mm ULTRA-MACRO MUZZLE, LIPS, MILK TEETH & FUR
  // ===========================================================================
  const macroRoot = new THREE.Group();
  scene.add(macroRoot);

  applyGlbPbrMaterial(glbMacro.nodes.MacroSnoutAndLipsSDF, {
    color: '#4e3930',
    emissive: '#140c09',
    normalMap: muckTex.normal,
    normalScale: 0.42,
    mapRepeat: [3, 3],
    roughness: 0.34,
    clearcoat: 0.62,
    subsurface: 0.32,
    rimTint: [1.0, 0.78, 0.48],
    rimStrength: 0.44,
    allowXray: 1.0,
  });
  applyGlbPbrMaterial(glbMacro.nodes.MacroDeciduousTeeth, {
    color: '#fff9eb',
    emissive: '#2b2316',
    roughness: 0.12,
    clearcoat: 0.90,
    subsurface: 0.35,
    rimTint: [1.0, 0.96, 0.86],
    rimStrength: 0.52,
    allowXray: 2.0,
  });
  applyGlbPbrMaterial(glbMacro.nodes.MacroFurLocks, {
    color: '#ad825b',
    emissive: '#1e130a',
    map: mummyFurTex.albedo,
    normalMap: mummyFurTex.normal,
    normalScale: 0.68,
    mapRepeat: [2, 2],
    roughness: 0.62,
    subsurface: 0.42,
    frostSparkle: 0.52,
    rimTint: [1.0, 0.82, 0.52],
    rimStrength: 0.58,
    allowXray: 1.0,
  });
  markSolidShadow(glbMacro.scene, true, true);
  macroRoot.add(glbMacro.scene);

  const macroIceBackdrop = glbCliffDen.nodes.BlueIceWedgeWalls.clone(true);
  macroIceBackdrop.position.set(0.0, -0.25, -0.52);
  applyGlbPbrMaterial(macroIceBackdrop, {
    color: '#4eb8e6',
    emissive: '#0c3048',
    map: blueIceTex.albedo,
    normalMap: blueIceTex.normal,
    roughness: 0.18,
    clearcoat: 0.78,
    subsurface: 0.65,
  });
  macroRoot.add(macroIceBackdrop);

  // ===========================================================================
  // SET 3: `hydraulicRoot` — S02 KLONDIKE MINER, TURBULENT WATER JET & 72-CLOD AVALANCHE
  // ===========================================================================
  const hydraulicRoot = new THREE.Group();
  scene.add(hydraulicRoot);

  const gravelBench = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 20),
    makeGlbPbrMaterial({
      color: '#3d332a',
      map: muckTex.albedo,
      normalMap: muckTex.normal,
      normalScale: 0.68,
      mapRepeat: [8, 8],
      roughness: 0.52,
      clearcoat: 0.48, // wet hydraulic flood sheen!
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    })
  );
  gravelBench.rotation.x = -Math.PI / 2;
  gravelBench.receiveShadow = true;
  hydraulicRoot.add(gravelBench);

  const muckCliff = glbCliffDen.nodes.KlondikeMuckCliff;
  applyGlbPbrMaterial(muckCliff, {
    color: '#4e3c2e',
    emissive: '#120c08',
    map: muckTex.albedo,
    normalMap: muckTex.normal,
    normalScale: 0.78,
    mapRepeat: [4, 3],
    roughness: 0.58,
    clearcoat: 0.42,
    rimTint: [0.58, 0.88, 1.0],
    rimStrength: 0.34,
    side: THREE.DoubleSide,
  });
  markSolidShadow(muckCliff, true, true);
  hydraulicRoot.add(muckCliff);

  const cliffIceVein = glbCliffDen.nodes.BlueIceWedgeWalls.clone(true);
  cliffIceVein.position.set(0.18, 1.48, -0.88);
  cliffIceVein.scale.set(1.90, 0.82, 0.50);
  applyGlbPbrMaterial(cliffIceVein, {
    color: '#6fd4fa',
    emissive: '#103852',
    map: blueIceTex.albedo,
    normalMap: blueIceTex.normal,
    roughness: 0.16,
    clearcoat: 0.82,
    subsurface: 0.68,
    side: THREE.DoubleSide,
  });
  hydraulicRoot.add(cliffIceVein);

  // Glowing golden-cyan recess spotlight revealing Zhur inside the cliff pocket!
  const thawPocketGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.15),
    new THREE.MeshBasicMaterial({
      map: makeRadialSpriteTex('rgba(255,196,110,0.68)', 'rgba(72,196,255,0.26)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  thawPocketGlow.position.set(0.35, 1.02, -0.78);
  thawPocketGlow.renderOrder = 12;
  hydraulicRoot.add(thawPocketGlow);

  const zhurInWall = glbMummy.nodes.ZhurMummyBodySDF.clone(true);
  zhurInWall.position.set(0.35, 0.98, -0.68);
  zhurInWall.rotation.set(0.42, 0.18, -0.12);
  zhurInWall.scale.setScalar(1.34);
  hydraulicRoot.add(zhurInWall);

  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(-0.42, 0.0, 1.85);
  monitorGroup.rotation.y = Math.PI - 0.32;
  hydraulicRoot.add(monitorGroup);

  applyGlbPbrMaterial(glbMonitor.nodes.MonitorTripodAndPipe, {
    color: '#2c353d',
    metalness: 0.86,
    roughness: 0.34,
    envIntensity: 1.25,
  });
  const brassBarrel = glbMonitor.nodes.BrassMonitorBarrel;
  applyGlbPbrMaterial(brassBarrel, {
    color: '#f0b854',
    emissive: '#241604',
    metalness: 0.90,
    roughness: 0.20,
    envIntensity: 1.45,
  });
  const sluiceBox = glbMonitor.nodes.TimberSluiceRiffleBox;
  applyGlbPbrMaterial(sluiceBox, {
    color: '#634730',
    roughness: 0.72,
  });
  sluiceBox.position.set(-1.35, 0.0, 0.55);
  sluiceBox.rotation.y = 0.25;
  markSolidShadow(glbMonitor.scene, true, true);
  monitorGroup.add(glbMonitor.nodes.MonitorTripodAndPipe);
  monitorGroup.add(brassBarrel);
  hydraulicRoot.add(sluiceBox);

  // Warm Golden Work-Lamp Volumetric Beam illuminating the hydraulic operation!
  const minerWorkBeam = createVolumetricSpotlightCone({
    color: '#ffca78',
    intensity: 0.14,
    topRadius: 0.25,
    bottomRadius: 1.65,
    height: 4.2,
    renderOrder: 22,
  });
  minerWorkBeam.position.set(-1.45, 2.85, 0.45);
  minerWorkBeam.rotation.z = -0.45;
  hydraulicRoot.add(minerWorkBeam);

  minerActor.resetAll();
  minerActor.setBoneDelta('Spine', 0.14, 0.08, 0.0);
  minerActor.setBoneDelta('Spine1', 0.10, 0.06, 0.0);
  minerActor.setBoneDelta('Head', -0.12, -0.10, 0.0);
  minerActor.setBoneDelta('LeftArm', 0.96, 0.26, 0.14);
  minerActor.setBoneDelta('LeftForeArm', 0.0, 0.0, 0.58);
  minerActor.setBoneDelta('RightArm', 0.98, -0.22, -0.14);
  minerActor.setBoneDelta('RightForeArm', 0.0, 0.0, -0.56);
  minerActor.setBoneDelta('LeftUpLeg', -0.14, 0.0, -0.05);
  minerActor.setBoneDelta('LeftLeg', 0.22, 0.0, 0.0);
  minerActor.setBoneDelta('RightUpLeg', 0.10, 0.0, 0.05);
  minerActor.setBoneDelta('RightLeg', 0.14, 0.0, 0.0);
  minerActor.root.updateMatrixWorld(true);
  const rawMinerBox = new THREE.Box3().setFromObject(minerActor.root);
  const rawMinerH = Math.max(0.001, rawMinerBox.max.y - rawMinerBox.min.y);
  minerActor.root.scale.multiplyScalar(1.76 / rawMinerH);
  minerActor.root.updateMatrixWorld(true);
  const scaledMinerBox = new THREE.Box3().setFromObject(minerActor.root);
  minerActor.root.position.set(-0.68, -scaledMinerBox.min.y, 2.52);
  minerActor.root.rotation.y = Math.PI - 0.34;
  hydraulicRoot.add(minerActor.root);

  // 72 Instanced Permafrost Mud & Ice Clods (`s02HydraulicThaw`)
  const clodMat = makeGlbPbrMaterial({
    color: '#5c4635',
    map: muckTex.albedo,
    normalMap: muckTex.normal,
    roughness: 0.58,
    clearcoat: 0.38,
    rimTint: [0.65, 0.90, 1.0],
    rimStrength: 0.28,
    hasVertexAO: true,
  });
  const s02ClodCount = physMeta.s02HydraulicThaw.clodCount;
  const s02ClodInst = new THREE.InstancedMesh(clodGeo, clodMat, s02ClodCount);
  s02ClodInst.castShadow = true;
  s02ClodInst.receiveShadow = true;
  s02ClodInst.frustumCulled = false;
  hydraulicRoot.add(s02ClodInst);

  // Turbulent Foaming Water Cannon Beam + 240 Ballistic Water Spray Droplets!
  const waterBeamMesh = createTurbulentWaterCannonBeam();
  hydraulicRoot.add(waterBeamMesh);

  const JET_N = 240;
  const jetInst = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.026, 1),
    new THREE.MeshBasicMaterial({
      color: '#ccf2ff',
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    JET_N
  );
  jetInst.renderOrder = 18;
  jetInst.frustumCulled = false;
  hydraulicRoot.add(jetInst);

  // Impact Mist Cloud Sprites at cliff blast zone
  const MIST_N = 18;
  const cliffMistInst = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.88, 0.88),
    new THREE.MeshBasicMaterial({
      map: makeRadialSpriteTex('rgba(210,242,255,0.42)', 'rgba(130,200,235,0.14)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    MIST_N
  );
  cliffMistInst.renderOrder = 19;
  cliffMistInst.frustumCulled = false;
  hydraulicRoot.add(cliffMistInst);

  // ===========================================================================
  // HELPER: ARTICULATED LIVING 7-WEEK-OLD WOLF PUP RIG
  // ===========================================================================
  function createLivingWolfPupRig() {
    const clone = glbLivingPup.scene.clone(true);
    const nodes = {};
    clone.traverse((o) => {
      if (o.name) nodes[o.name] = o;
    });
    for (const partName of [
      'PupTorsoSDF', 'PupHeadSDF', 'PupJawLowerSDF',
      'PupForeLegL', 'PupForeLegR', 'PupHindLegL', 'PupHindLegR', 'PupTailSDF',
    ]) {
      applyGlbPbrMaterial(nodes[partName], {
        color: '#ad8968',
        emissive: '#1e140b',
        map: livingPupFurTex.albedo,
        normalMap: livingPupFurTex.normal,
        normalScale: 0.62,
        mapRepeat: [2.5, 2.5],
        roughness: 0.70,
        subsurface: 0.40,
        rimTint: [1.0, 0.85, 0.62],
        rimStrength: 0.52,
      });
    }
    applyGlbPbrMaterial(nodes.PupEyesAndNose, {
      color: '#141518',
      roughness: 0.08,
      clearcoat: 0.96,
      envIntensity: 1.6,
    });
    if (nodes.PupHeadSDF && nodes.PupEyesAndNose) {
      nodes.PupEyesAndNose.position.set(0, 0, 0);
      nodes.PupHeadSDF.add(nodes.PupEyesAndNose);
    }
    if (nodes.PupHeadSDF && nodes.PupJawLowerSDF) {
      nodes.PupJawLowerSDF.position.set(0.045, -0.012, 0.0);
      nodes.PupHeadSDF.add(nodes.PupJawLowerSDF);
    }
    markSolidShadow(clone, true, true);
    return { root: clone, nodes };
  }

  // ===========================================================================
  // SET 4: `denRoot` — SUBTERRANEAN DEN (`S05` 96-BOULDER COLLAPSE & `S12` ALONE)
  // ===========================================================================
  const denRoot = new THREE.Group();
  scene.add(denRoot);

  const denChamber = glbCliffDen.nodes.SubterraneanDenChamber;
  applyGlbPbrMaterial(denChamber, {
    color: '#544030',
    emissive: '#140e0a',
    map: muckTex.albedo,
    normalMap: muckTex.normal,
    normalScale: 0.72,
    mapRepeat: [5, 4],
    roughness: 0.80,
    rimTint: [0.55, 0.84, 1.0],
    rimStrength: 0.24,
    side: THREE.DoubleSide,
  });
  const denRoots = glbCliffDen.nodes.BurrowCeilingRoots;
  applyGlbPbrMaterial(denRoots, {
    color: '#6e5238',
    roughness: 0.74,
  });
  markSolidShadow(denChamber, false, true);
  markSolidShadow(denRoots, true, true);
  denRoot.add(denChamber);
  denRoot.add(denRoots);

  const tunnelSkyDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.95, 1.60),
    new THREE.MeshBasicMaterial({
      map: makeRadialSpriteTex('rgba(195,238,255,0.96)', 'rgba(92,188,240,0.48)'),
      transparent: true,
      depthWrite: false,
    })
  );
  tunnelSkyDisc.position.set(-0.38, 0.54, -2.72);
  tunnelSkyDisc.renderOrder = 10;
  denRoot.add(tunnelSkyDisc);

  // Glowing Ceiling Stress-Crack Fissure Plane right before cave-in!
  const ceilingCrackGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.2),
    new THREE.MeshBasicMaterial({
      map: makeRadialSpriteTex('rgba(255,148,66,0.78)', 'rgba(255,90,38,0.22)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ceilingCrackGlow.rotation.x = Math.PI / 2;
  ceilingCrackGlow.position.set(0.0, 1.12, 0.35);
  ceilingCrackGlow.renderOrder = 15;
  denRoot.add(ceilingCrackGlow);

  const denLightShaft = createVolumetricSpotlightCone({
    color: '#8cd8ff',
    intensity: 0.11,
    topRadius: 0.44,
    bottomRadius: 1.25,
    height: 3.3,
    renderOrder: 23,
  });
  denLightShaft.position.set(-0.22, 0.54, -1.32);
  denLightShaft.rotation.set(1.18, 0.0, -0.14);
  denRoot.add(denLightShaft);

  const denWarmRimCone = createVolumetricSpotlightCone({
    color: '#ffb464',
    intensity: 0.09,
    topRadius: 0.25,
    bottomRadius: 0.90,
    height: 2.2,
    renderOrder: 24,
  });
  denWarmRimCone.position.set(0.18, 0.95, 0.05);
  denWarmRimCone.rotation.z = 0.18;
  denRoot.add(denWarmRimCone);

  const denPup = createLivingWolfPupRig();
  denRoot.add(denPup.root);

  const denLoneCurledPup = glbMummy.nodes.ZhurMummyBodySDF.clone(true);
  applyGlbPbrMaterial(denLoneCurledPup, {
    color: '#b88c64',
    emissive: '#1e140b',
    map: livingPupFurTex.albedo,
    normalMap: livingPupFurTex.normal,
    normalScale: 0.62,
    mapRepeat: [3, 3],
    roughness: 0.74,
    clearcoat: 0.08,
    subsurface: 0.40,
    rimTint: [0.72, 0.92, 1.0],
    rimStrength: 0.48,
  });
  markSolidShadow(denLoneCurledPup, true, true);
  denRoot.add(denLoneCurledPup);

  // 96 Fractured Permafrost Roof Collapse Blocks (`s05DenCollapse`)
  const s05BlockCount = physMeta.s05DenCollapse.blockCount;
  const blockGeoB = extractFirstGeometry(glbCliffDen.nodes.PermafrostCollapseBlockB);
  const s05BlockInst = new THREE.InstancedMesh(
    blockGeoB,
    makeGlbPbrMaterial({
      color: '#5e4736',
      emissive: '#140d08',
      map: muckTex.albedo,
      normalMap: muckTex.normal,
      roughness: 0.76,
      rimTint: [0.95, 0.72, 0.48],
      rimStrength: 0.28,
      hasVertexAO: true,
    }),
    s05BlockCount
  );
  s05BlockInst.castShadow = true;
  s05BlockInst.receiveShadow = true;
  s05BlockInst.frustumCulled = false;
  denRoot.add(s05BlockInst);

  const DUST_PUFF_N = 48;
  const collapseDustInst = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.78, 0.78),
    new THREE.MeshBasicMaterial({
      map: makeRadialSpriteTex('rgba(176,142,108,0.48)', 'rgba(112,88,68,0.18)'),
      transparent: true,
      depthWrite: false,
    }),
    DUST_PUFF_N
  );
  collapseDustInst.castShadow = false;
  collapseDustInst.renderOrder = 20;
  collapseDustInst.frustumCulled = false;
  denRoot.add(collapseDustInst);

  // ===========================================================================
  // SET 5: `isotopeRoot` — S06/S07 LASER ISOTOPE SPECTROMETER & HELIX VORTEX
  // ===========================================================================
  const isotopeRoot = new THREE.Group();
  scene.add(isotopeRoot);

  const isoFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    makeGlbPbrMaterial({
      color: '#102130',
      normalMap: blueIceTex.normal,
      normalScale: 0.30,
      mapRepeat: [5, 5],
      roughness: 0.28,
      clearcoat: 0.65,
      metalness: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    })
  );
  isoFloor.rotation.x = -Math.PI / 2;
  isoFloor.position.y = -0.32;
  isoFloor.receiveShadow = true;
  isotopeRoot.add(isoFloor);

  applyGlbPbrMaterial(glbHairRig.nodes.MicroForcepsSteel, {
    color: '#e8f2fa',
    metalness: 0.92,
    roughness: 0.16,
    envIntensity: 1.5,
  });
  applyGlbPbrMaterial(glbHairRig.nodes.KeratinGuardHairShaft, {
    color: '#c29668',
    emissive: '#28190d',
    roughness: 0.28,
    clearcoat: 0.62,
    subsurface: 0.56,
    rimTint: [1.0, 0.84, 0.58],
    rimStrength: 0.58,
  });
  const matHairBand = applyGlbPbrMaterial(glbHairRig.nodes.IsotopeGlowingCortexBand, {
    color: '#ff5e2b',
    emissive: '#ff5e2b',
    roughness: 0.18,
    clearcoat: 0.78,
    subsurface: 0.68,
  });
  applyGlbPbrMaterial(glbHairRig.nodes.GlacialPrismBackdrop, {
    color: '#2e6f96',
    emissive: '#0c283d',
    map: blueIceTex.albedo,
    normalMap: blueIceTex.normal,
    roughness: 0.16,
    clearcoat: 0.82,
    subsurface: 0.62,
  });
  markSolidShadow(glbHairRig.scene, true, true);
  isotopeRoot.add(glbHairRig.scene);

  // 3D Glowing Horizontal Laser-Spectrometer Ring sweeping up the guard hair!
  const laserScanRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.0045, 12, 48),
    new THREE.MeshBasicMaterial({
      color: '#ff7a3d',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  laserScanRing.rotation.x = Math.PI / 2;
  laserScanRing.renderOrder = 26;
  isotopeRoot.add(laserScanRing);

  // 180-Particle 3D Double-Helix Isotope Vortex orbiting the Keratin Hair!
  const HELIX_N = 180;
  const helixInst = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.0065, 1),
    new THREE.MeshBasicMaterial({
      color: '#5ad8ff',
      transparent: true,
      opacity: 0.80,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    HELIX_N
  );
  helixInst.renderOrder = 23;
  helixInst.frustumCulled = false;
  isotopeRoot.add(helixInst);

  // Left: Glistening Iridescent Spawning Chinook Salmon + Holographic Target Lock Ring!
  const isoSalmon = glbSalmonBison.nodes.ChinookSalmonBodySDF.clone(true);
  const matIsoSalmon = applyGlbPbrMaterial(isoSalmon, {
    color: '#f05a32',
    emissive: '#381106',
    map: salmonTex.albedo,
    normalMap: salmonTex.normal,
    normalScale: 0.48,
    roughness: 0.18,
    clearcoat: 0.88,
    rimTint: [1.0, 0.78, 0.52],
    rimStrength: 0.58,
  });
  isoSalmon.position.set(-0.34, 0.27, 0.08);
  isoSalmon.rotation.set(0.08, 0.24, 0.08);
  isoSalmon.scale.setScalar(0.92);
  markSolidShadow(isoSalmon, true, true);
  isotopeRoot.add(isoSalmon);

  const salmonTargetRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.004, 10, 48),
    new THREE.MeshBasicMaterial({
      color: '#ff6e38',
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  salmonTargetRing.position.set(-0.34, 0.27, 0.08);
  salmonTargetRing.renderOrder = 25;
  isotopeRoot.add(salmonTargetRing);

  // Right: Pleistocene Steppe Bison Skull Foil
  const isoBison = glbSalmonBison.nodes.SteppeBisonSkullFoilSDF;
  const matIsoBison = applyGlbPbrMaterial(isoBison, {
    color: '#88837b',
    emissive: '#0e0f10',
    roughness: 0.64,
    rimTint: [0.48, 0.68, 0.86],
    rimStrength: 0.24,
  });
  isoBison.position.set(0.35, 0.29, -0.02);
  isoBison.rotation.set(0.06, -0.46, 0.0);
  isoBison.scale.setScalar(0.76);
  markSolidShadow(isoBison, true, true);
  isotopeRoot.add(isoBison);

  // 200 Blazing Marine Delta-15N Ion Stream Particles arcing from Hair -> Chinook Salmon!
  const ISO_ION_N = 200;
  const isoStreamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.26, 0.02),
    new THREE.Vector3(-0.12, 0.41, 0.14),
    new THREE.Vector3(-0.24, 0.37, 0.14),
    new THREE.Vector3(-0.33, 0.27, 0.09),
  ]);
  const isoIonInst = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.0095, 1),
    new THREE.MeshBasicMaterial({
      color: '#ff824d',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    ISO_ION_N
  );
  isoIonInst.renderOrder = 24;
  isoIonInst.frustumCulled = false;
  isotopeRoot.add(isoIonInst);

  const hairLockRing = createImpactShockwaveRing();
  hairLockRing.mesh.renderOrder = 27;
  isotopeRoot.add(hairLockRing.mesh);

  // ===========================================================================
  // SET 6: `yukonRoot` — S08-S11 AURORA GOLDEN-HOUR YUKON RIVER & GLACIAL RIDGE
  // ===========================================================================
  const yukonRoot = new THREE.Group();
  scene.add(yukonRoot);

  const yukonSkyDome = createPleistoceneAuroraSkyDome();
  yukonRoot.add(yukonSkyDome);

  const mountains = glbRiverWolf.nodes.YukonMountainRange;
  applyGlbPbrMaterial(mountains, {
    color: '#c8dff0',
    emissive: '#1b2e42',
    map: blueIceTex.albedo,
    normalMap: blueIceTex.normal,
    normalScale: 0.55,
    mapRepeat: [6, 3],
    roughness: 0.48,
    frostSparkle: 0.22,
    rimTint: [1.0, 0.84, 0.58], // Boreal golden-hour mountain ridge rim!
    rimStrength: 0.42,
    side: THREE.DoubleSide,
  });
  mountains.position.y = -0.75;
  mountains.scale.set(1.05, 0.76, 1.0);
  yukonRoot.add(mountains);

  const riverSubGroup = new THREE.Group();
  yukonRoot.add(riverSubGroup);

  const gravelBar = glbRiverWolf.nodes.BraidedGravelAndDriftwood;
  applyGlbPbrMaterial(gravelBar, {
    color: '#5e5348',
    emissive: '#14100c',
    map: muckTex.albedo,
    normalMap: muckTex.normal,
    normalScale: 0.72,
    mapRepeat: [6, 6],
    roughness: 0.48,
    clearcoat: 0.44,
    side: THREE.DoubleSide,
  });
  markSolidShadow(gravelBar, true, true);
  riverSubGroup.add(gravelBar);

  const riverWater = createBraidedYukonRiverMesh();
  riverSubGroup.add(riverWater);

  // Foreground Physics-Driven Chinook Salmon (`s08SalmonRiver` body #0)
  const riverSalmonGroup = new THREE.Group();
  const riverSalmonBody = glbSalmonBison.nodes.ChinookSalmonBodySDF.clone(true);
  applyGlbPbrMaterial(riverSalmonBody, {
    color: '#eb5630',
    emissive: '#2d0d05',
    map: salmonTex.albedo,
    normalMap: salmonTex.normal,
    roughness: 0.18,
    clearcoat: 0.88,
    rimTint: [1.0, 0.80, 0.52],
    rimStrength: 0.44,
  });
  const riverSalmonMeat = glbSalmonBison.nodes.ChinookSalmonFilletMeat.clone(true);
  applyGlbPbrMaterial(riverSalmonMeat, {
    color: '#ff5e36',
    emissive: '#421206',
    roughness: 0.24,
    clearcoat: 0.72,
  });
  riverSalmonGroup.add(riverSalmonBody);
  riverSalmonGroup.add(riverSalmonMeat);
  markSolidShadow(riverSalmonGroup, true, true);
  riverSubGroup.add(riverSalmonGroup);

  // 3 Background Leaping Spawning Chinook Salmon arcing out of the Yukon rapids!
  const leapingSalmons = [];
  for (let ls = 0; ls < 3; ls++) {
    const lFish = glbSalmonBison.nodes.ChinookSalmonBodySDF.clone(true);
    applyGlbPbrMaterial(lFish, {
      color: '#eb5630',
      emissive: '#240b04',
      map: salmonTex.albedo,
      normalMap: salmonTex.normal,
      roughness: 0.16,
      clearcoat: 0.90,
      rimTint: [1.0, 0.86, 0.58],
      rimStrength: 0.55,
    });
    lFish.scale.setScalar(1.05);
    markSolidShadow(lFish, false, false);
    riverSubGroup.add(lFish);
    leapingSalmons.push(lFish);
  }

  // 44 Wet River Cobbles (`s08SalmonRiver`)
  const s08CobbleCount = physMeta.s08SalmonRiver.cobbleCount;
  const cobbleInst = new THREE.InstancedMesh(
    clodGeo,
    makeGlbPbrMaterial({
      color: '#5e5850',
      map: muckTex.albedo,
      normalMap: muckTex.normal,
      roughness: 0.32,
      clearcoat: 0.62,
      hasVertexAO: true,
    }),
    s08CobbleCount
  );
  cobbleInst.castShadow = true;
  cobbleInst.receiveShadow = true;
  cobbleInst.frustumCulled = false;
  riverSubGroup.add(cobbleInst);

  const SPLASH_N = 96;
  const splashInst = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.008, 1),
    new THREE.MeshBasicMaterial({
      color: '#fff4e0',
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    SPLASH_N
  );
  splashInst.renderOrder = 18;
  splashInst.frustumCulled = false;
  riverSubGroup.add(splashInst);

  const riverPup = createLivingWolfPupRig();
  riverSubGroup.add(riverPup.root);

  // Ridge Sub-group (`S10`, `S11`: Twin Cliffs + Glowing Crevasse Abyss + 56-Shard Cleave!)
  const ridgeSubGroup = new THREE.Group();
  yukonRoot.add(ridgeSubGroup);

  const leftSpur = glbRiverWolf.nodes.LeftBeringianSpur;
  applyGlbPbrMaterial(leftSpur, {
    color: '#62ccf5',
    emissive: '#0e3652',
    map: blueIceTex.albedo,
    normalMap: blueIceTex.normal,
    roughness: 0.18,
    clearcoat: 0.80,
    subsurface: 0.65,
    rimTint: [0.68, 0.96, 1.0],
    rimStrength: 0.52,
  });
  const rightRidge = glbRiverWolf.nodes.RightModernWolfRidge;
  applyGlbPbrMaterial(rightRidge, {
    color: '#566473',
    emissive: '#121820',
    map: muckTex.albedo,
    normalMap: muckTex.normal,
    roughness: 0.56,
    clearcoat: 0.24,
    rimTint: [1.0, 0.82, 0.52],
    rimStrength: 0.38,
  });
  markSolidShadow(leftSpur, true, true);
  markSolidShadow(rightRidge, true, true);
  ridgeSubGroup.add(leftSpur);
  ridgeSubGroup.add(rightRidge);

  // Bioluminescent Sub-Glacial Abyss Mist between the two evolutionary cliffs!
  const chasmMistGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 4.2),
    new THREE.MeshBasicMaterial({
      map: makeRadialSpriteTex('rgba(72,212,255,0.56)', 'rgba(24,116,178,0.18)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  chasmMistGlow.position.set(-0.08, -0.35, -0.55);
  chasmMistGlow.renderOrder = 14;
  ridgeSubGroup.add(chasmMistGlow);

  const ridgePup = createLivingWolfPupRig();
  ridgePup.root.position.set(-0.88, 1.068, -0.10);
  ridgePup.root.rotation.y = -0.35;
  ridgeSubGroup.add(ridgePup.root);

  const modernWolf = glbRiverWolf.nodes.ModernGrayWolfSDF;
  applyGlbPbrMaterial(modernWolf, {
    color: '#c29e7a',
    emissive: '#22170e',
    map: modernWolfFurTex.albedo,
    normalMap: modernWolfFurTex.normal,
    normalScale: 0.68,
    mapRepeat: [3, 3],
    roughness: 0.68,
    subsurface: 0.36,
    rimTint: [1.0, 0.84, 0.56], // Heroic golden-sunset silhouette rim!
    rimStrength: 0.65,
  });
  modernWolf.position.set(0.85, 1.262, -0.38);
  modernWolf.rotation.y = Math.PI + 0.42;
  markSolidShadow(modernWolf, true, true);
  ridgeSubGroup.add(modernWolf);

  // 56 Fracturing Crystalline Blue-Ice Monoliths (`s11IceCladeCleave`)
  const s11ShardCount = physMeta.s11IceCladeCleave.shardCount;
  const shardInst = new THREE.InstancedMesh(
    shardGeo,
    makeGlbPbrMaterial({
      color: '#88e2ff',
      emissive: '#144466',
      map: blueIceTex.albedo,
      normalMap: blueIceTex.normal,
      roughness: 0.12,
      clearcoat: 0.90,
      subsurface: 0.68,
      rimTint: [0.82, 0.98, 1.0],
      rimStrength: 0.58,
      hasVertexAO: true,
    }),
    s11ShardCount
  );
  shardInst.castShadow = true;
  shardInst.receiveShadow = true;
  shardInst.frustumCulled = false;
  ridgeSubGroup.add(shardInst);

  const BREATH_N = 24;
  const breathInst = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.036, 1),
    new THREE.MeshBasicMaterial({
      color: '#fff6e8',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    BREATH_N
  );
  breathInst.renderOrder = 21;
  breathInst.frustumCulled = false;
  ridgeSubGroup.add(breathInst);

  // Global Loop-Locked Katabatic Frost & Golden Ice Motes (`Frame 0 === Frame N` exact!)
  const frostMotes = createLoopLockedDustMotes({
    count: 110,
    radius: 0.030,
    color: '#d8f3ff',
    loopDurationS: DURATION,
    bounds: { x0: -8.0, xSpan: 16.0, y0: 0.3, ySpan: 9.0, z0: -7.0, zSpan: 9.0 },
    renderOrder: 20,
  });
  frostMotes.mesh.scale.setScalar(0.12);
  scene.add(frostMotes.mesh);

  // Exclude ALL sky domes, volumetrics, AO decals, water planes & additive VFX from shadow depth override!
  excludedFromShadow.push(
    alcoveAO,
    alcoveCrystalInst,
    polarLightBlade,
    goldenKeyCone,
    thawPocketGlow,
    minerWorkBeam,
    waterBeamMesh,
    jetInst,
    cliffMistInst,
    tunnelSkyDisc,
    ceilingCrackGlow,
    denLightShaft,
    denWarmRimCone,
    collapseDustInst,
    laserScanRing,
    helixInst,
    salmonTargetRing,
    isoIonInst,
    hairLockRing.mesh,
    yukonSkyDome,
    riverWater,
    splashInst,
    chasmMistGlow,
    breathInst,
    frostMotes.mesh
  );

  const dummy = new THREE.Object3D();
  const nozzleWorld = new THREE.Vector3();
  const cliffTarget = new THREE.Vector3();

  const _posA = new THREE.Vector3();
  const _posB = new THREE.Vector3();
  const _quatA = new THREE.Quaternion();
  const _quatB = new THREE.Quaternion();

  /**
   * V10 GOD-LEVEL CONTINUOUS SUB-FRAME SLERP PHYSICS INTERPOLATOR:
   * Allows `0.04x` Matrix Bullet-Time Freeze-Orbits & `3.0x` Speed-Ramp Slams with zero frame-stepping!
   */
  function applyBakedInstancedPoses(instMesh, metaBlock, localFrameFloat, scaleFn = null) {
    const maxF = metaBlock.frames - 1;
    const fClamped = GLM.clamp(localFrameFloat, 0, maxF);
    const f0 = Math.floor(fClamped);
    const f1 = Math.min(maxF, f0 + 1);
    const alpha = fClamped - f0;
    const base0 = metaBlock.floatOffset + f0 * metaBlock.floatsPerFrame;
    const base1 = metaBlock.floatOffset + f1 * metaBlock.floatsPerFrame;
    const count = instMesh.count;
    for (let i = 0; i < count; i++) {
      const idx0 = base0 + i * 7;
      const idx1 = base1 + i * 7;
      _posA.set(physFloats[idx0], physFloats[idx0 + 1], physFloats[idx0 + 2]);
      _posB.set(physFloats[idx1], physFloats[idx1 + 1], physFloats[idx1 + 2]);
      _quatA.set(physFloats[idx0 + 3], physFloats[idx0 + 4], physFloats[idx0 + 5], physFloats[idx0 + 6]);
      _quatB.set(physFloats[idx1 + 3], physFloats[idx1 + 4], physFloats[idx1 + 5], physFloats[idx1 + 6]);
      dummy.position.lerpVectors(_posA, _posB, alpha);
      dummy.quaternion.slerpQuaternions(_quatA, _quatB, alpha);
      const sc = scaleFn ? scaleFn(i, fClamped) : 1.0;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      instMesh.setMatrixAt(i, dummy.matrix);
    }
    instMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Piecewise C1-continuous Bullet-Time Speed-Ramp Curve:
   * Launches fast -> freezes in `slowRate` (e.g. `0.06x` slow-mo) inside `[u0, u1]` -> slams out at `2.6x`!
   */
  function warpBulletTimeFrame(shotU, shotFrameSpan, u0, u1, targetPhysUAtFreeze = 0.44, slowSpanU = 0.04) {
    const u = GLM.clamp(shotU, 0.0, 1.0);
    let mappedU;
    if (u <= u0) {
      const s = u / Math.max(0.01, u0);
      mappedU = targetPhysUAtFreeze * (1.0 - Math.pow(1.0 - s, 1.65));
    } else if (u <= u1) {
      const s = (u - u0) / Math.max(0.01, u1 - u0);
      mappedU = targetPhysUAtFreeze + slowSpanU * s;
    } else {
      const s = (u - u1) / Math.max(0.01, 1.0 - u1);
      const startPost = targetPhysUAtFreeze + slowSpanU;
      mappedU = startPost + (1.0 - startPost) * Math.pow(s, 1.55);
    }
    return mappedU * shotFrameSpan;
  }

  function animateLivingPup(pupRig, time, mode = 'stand', tugIntensity = 0.0, panicAmt = 0.0) {
    const { root, nodes } = pupRig;
    const breathFreq = mode === 'den_alert' ? 6.8 : 4.2;
    const breath = (0.026 + panicAmt * 0.018) * Math.sin(time * breathFreq);
    if (nodes.PupTorsoSDF) {
      nodes.PupTorsoSDF.scale.set(1.0, 1.0 + breath, 1.0 + breath * 0.8);
    }
    if (mode === 'den_alert') {
      // Pup looks up in sudden alarm, then crouches low as the ceiling caves in!
      const crouch = panicAmt * 0.055;
      root.position.set(0.02, 0.20 - crouch, -0.28 - panicAmt * 0.06);
      root.rotation.set(panicAmt * 0.14, -1.32 + 0.08 * Math.sin(time * 4.5), 0.0);
      if (nodes.PupHeadSDF) {
        nodes.PupHeadSDF.rotation.set(
          0.06 * Math.sin(time * 7.5),
          0.18 * Math.sin(time * 3.8),
          0.38 - panicAmt * 0.26 + 0.10 * Math.sin(time * 5.2)
        );
      }
      if (nodes.PupJawLowerSDF) {
        nodes.PupJawLowerSDF.rotation.z = -0.08 - 0.10 * (0.5 + 0.5 * Math.sin(time * 8.0));
      }
      if (nodes.PupTailSDF) {
        nodes.PupTailSDF.rotation.y = 0.24 * Math.sin(time * 6.5);
        nodes.PupTailSDF.rotation.z = -0.22 * panicAmt; // tucked tail in alarm!
      }
    } else if (mode === 'river_feed') {
      const pullBack = tugIntensity * 0.065;
      root.position.set(-0.26 - pullBack, 0.21, 0.16);
      root.rotation.set(0.0, 0.08 + 0.04 * Math.sin(time * 3.2), -0.08 - tugIntensity * 0.12);
      if (nodes.PupHeadSDF) {
        nodes.PupHeadSDF.rotation.set(
          0.18 * Math.sin(time * 8.5) * tugIntensity,
          -0.06 + 0.08 * Math.cos(time * 5.0),
          -0.36 + tugIntensity * 0.30
        );
      }
      if (nodes.PupJawLowerSDF) {
        nodes.PupJawLowerSDF.rotation.z = -0.20 - 0.22 * (0.5 + 0.5 * Math.sin(time * 11.0));
      }
      if (nodes.PupForeLegL) nodes.PupForeLegL.rotation.z = 0.24 + tugIntensity * 0.16;
      if (nodes.PupForeLegR) nodes.PupForeLegR.rotation.z = -0.16 - tugIntensity * 0.08;
      if (nodes.PupTailSDF) {
        nodes.PupTailSDF.rotation.y = 0.48 * Math.sin(time * 10.5); // vigorous joyful puppy tail wag!
        nodes.PupTailSDF.rotation.z = 0.32;
      }
    } else if (mode === 'ridge_stand') {
      if (nodes.PupHeadSDF) {
        nodes.PupHeadSDF.rotation.set(0.0, 0.18 * Math.sin(time * 2.2), 0.14 + 0.06 * Math.sin(time * 1.6));
      }
      if (nodes.PupTailSDF) nodes.PupTailSDF.rotation.y = 0.22 * Math.sin(time * 3.2);
    }
  }

  // ===========================================================================
  // 4. DETERMINISTIC FRAME-EXACT WORLD UPDATE (`updateWorldState`)
  // ===========================================================================
  function updateWorldState({ frame, time, activeSet, shotId, shotU, audioSub = 0.0, audioTrans = 0.0, coverMode = false }) {
    alcoveRoot.visible = (activeSet === 'ALCOVE');
    macroRoot.visible = (activeSet === 'MACRO');
    hydraulicRoot.visible = (activeSet === 'HYDRAULIC');
    denRoot.visible = (activeSet === 'DEN' || activeSet === 'DEN_LONE');
    isotopeRoot.visible = (activeSet === 'ISOTOPE');
    yukonRoot.visible = (activeSet === 'RIVER' || activeSet === 'RIDGE');

    // Loop-locked global shader phase (`0.0` at t=0 and `2*PI` at t=DURATION -> exact `0.000` loop seam!)
    SHARED_VFX_UNIFORMS.uVfxPhase.value = (time / DURATION) * Math.PI * 2.0 * 3.0;
    SHARED_VFX_UNIFORMS.uCausticStrength.value = (activeSet === 'ALCOVE' || activeSet === 'MACRO') ? 0.28 : 0.0;
    SHARED_VFX_UNIFORMS.uAudioSub.value = coverMode ? 0.0 : audioSub;
    SHARED_VFX_UNIFORMS.uAudioTrans.value = coverMode ? 0.0 : audioTrans;

    // V10 GOD-LEVEL REAL-TIME 3D SYNCHROTRON X-RAY / MICRO-CT SKELETAL PEEL (`S04` "All still there.")!
    if (!coverMode && shotId === 'S04') {
      const xrayEnv = GLM.smoothstep(0.04, 0.20, shotU) * (1.0 - GLM.smoothstep(0.80, 0.96, shotU));
      SHARED_VFX_UNIFORMS.uXrayCenter.value = GLM.mix(-0.22, 0.20, shotU);
      SHARED_VFX_UNIFORMS.uXrayHalfWidth.value = 0.118;
      SHARED_VFX_UNIFORMS.uXrayStrength.value = xrayEnv;
    } else {
      SHARED_VFX_UNIFORMS.uXrayStrength.value = 0.0;
    }

    // Holographic Forensic / Isotope Laser Scan Sheet!
    if (!coverMode && shotId === 'S01' && shotU > 0.08 && shotU < 0.86) {
      const scanFade = GLM.smoothstep(0.08, 0.18, shotU) * (1.0 - GLM.smoothstep(0.74, 0.86, shotU));
      SHARED_VFX_UNIFORMS.uScanAxis.value = 0.0; // X-axis sweep across Zhur!
      SHARED_VFX_UNIFORMS.uScanCoord.value = GLM.mix(-0.28, 0.28, (shotU - 0.08) / 0.78);
      SHARED_VFX_UNIFORMS.uScanWidth.value = 0.026;
      SHARED_VFX_UNIFORMS.uScanColor.value.set(1.0, 0.58, 0.18);
      SHARED_VFX_UNIFORMS.uScanStrength.value = scanFade * 0.72;
    } else if (shotId === 'S03') {
      const scanFade = GLM.smoothstep(0.04, 0.16, shotU) * (1.0 - GLM.smoothstep(0.58, 0.72, shotU));
      SHARED_VFX_UNIFORMS.uScanAxis.value = 0.0; // Sweeps fur -> lips, clears cleanly before teeth loupe!
      SHARED_VFX_UNIFORMS.uScanCoord.value = GLM.mix(-0.06, -0.18, Math.min(1.0, shotU / 0.72));
      SHARED_VFX_UNIFORMS.uScanWidth.value = 0.012;
      SHARED_VFX_UNIFORMS.uScanColor.value.set(0.28, 0.86, 1.0);
      SHARED_VFX_UNIFORMS.uScanStrength.value = scanFade * 0.52;
    } else if (shotId === 'S06') {
      const scanFade = GLM.smoothstep(0.06, 0.22, shotU) * (1.0 - GLM.smoothstep(0.84, 0.98, shotU));
      SHARED_VFX_UNIFORMS.uScanAxis.value = 1.0; // Vertical Y-axis electron-microscope scan up hair!
      SHARED_VFX_UNIFORMS.uScanCoord.value = GLM.mix(-0.02, 0.54, shotU);
      SHARED_VFX_UNIFORMS.uScanWidth.value = 0.028;
      SHARED_VFX_UNIFORMS.uScanColor.value.set(1.0, 0.36, 0.15);
      SHARED_VFX_UNIFORMS.uScanStrength.value = scanFade * 0.95;
    } else {
      SHARED_VFX_UNIFORMS.uScanStrength.value = 0.0;
    }

    frostMotes.mesh.visible = (activeSet === 'ALCOVE' || activeSet === 'RIDGE' || activeSet === 'RIVER');
    frostMotes.update(time);

    // --- S02: KLONDIKE HYDRAULIC MONITOR + BULLET-TIME 0.06x CLOD BLAST FREEZE-ORBIT! ---
    if (activeSet === 'HYDRAULIC') {
      const maxF02 = physMeta.s02HydraulicThaw.frames - 1;
      const fFloat = warpBulletTimeFrame(shotU, Math.min(maxF02, 106), 0.36, 0.64, 0.44, 0.032);
      const f0 = Math.floor(GLM.clamp(fFloat, 0, maxF02));
      const f1 = Math.min(maxF02, f0 + 1);
      const al = GLM.clamp(fFloat, 0, maxF02) - f0;
      const stride02 = physMeta.s02HydraulicThaw.floatsPerFrame;
      const b0 = physMeta.s02HydraulicThaw.floatOffset + f0 * stride02;
      const b1 = physMeta.s02HydraulicThaw.floatOffset + f1 * stride02;
      const yaw = GLM.mix(physFloats[b0], physFloats[b1], al);
      const pitch = GLM.mix(physFloats[b0 + 1], physFloats[b1 + 1], al);
      brassBarrel.rotation.set(pitch, yaw - 0.22, 0.0);
      minerActor.setBoneDelta('Spine1', 0.10 + pitch * 0.28, 0.06 + (yaw - 0.24) * 0.38, 0.0);

      for (let i = 0; i < s02ClodCount; i++) {
        const idx0 = b0 + 2 + i * 7;
        const idx1 = b1 + 2 + i * 7;
        _posA.set(physFloats[idx0], physFloats[idx0 + 1], physFloats[idx0 + 2]);
        _posB.set(physFloats[idx1], physFloats[idx1 + 1], physFloats[idx1 + 2]);
        _quatA.set(physFloats[idx0 + 3], physFloats[idx0 + 4], physFloats[idx0 + 5], physFloats[idx0 + 6]);
        _quatB.set(physFloats[idx1 + 3], physFloats[idx1 + 4], physFloats[idx1 + 5], physFloats[idx1 + 6]);
        dummy.position.lerpVectors(_posA, _posB, al);
        dummy.quaternion.slerpQuaternions(_quatA, _quatB, al);
        dummy.scale.setScalar(0.82 + (i % 5) * 0.16);
        dummy.updateMatrix();
        s02ClodInst.setMatrixAt(i, dummy.matrix);
      }
      s02ClodInst.instanceMatrix.needsUpdate = true;

      const jetValve = 1.0 - GLM.smoothstep(0.70, 0.94, shotU);
      nozzleWorld.set(-0.08, 1.02, 0.92);
      cliffTarget.set(0.36 + (yaw - 0.24) * 1.4, 1.06 - pitch * 1.3, -0.68);
      waterBeamMesh.visible = jetValve > 0.02;
      waterBeamMesh.position.copy(nozzleWorld);
      waterBeamMesh.lookAt(cliffTarget);
      waterBeamMesh.scale.set(1.0, 1.0, nozzleWorld.distanceTo(cliffTarget));
      waterBeamMesh.material.uniforms.uTime.value = time;
      waterBeamMesh.material.uniforms.uPower.value = jetValve;

      for (let i = 0; i < JET_N; i++) {
        const uJet = ((i / JET_N) + time * 4.2) % 1.0;
        if (jetValve < 0.03) {
          dummy.scale.setScalar(0.0001);
        } else {
          const tFlight = uJet * 0.26;
          const spread = uJet * (0.04 + 0.16 * uJet);
          const ang = i * 2.39996 + time * 5.0;
          const x = GLM.mix(nozzleWorld.x, cliffTarget.x, uJet) + Math.cos(ang) * spread;
          const y = GLM.mix(nozzleWorld.y, cliffTarget.y + 0.14, uJet) - 0.5 * 9.81 * tFlight * tFlight + Math.sin(ang) * spread;
          const z = GLM.mix(nozzleWorld.z, cliffTarget.z, uJet);
          dummy.position.set(x, Math.max(0.03, y), z);
          dummy.rotation.set(0.18, -0.28, 0.0);
          dummy.scale.set(0.55 + uJet * 1.35, 0.55 + uJet * 1.35, (2.8 + uJet * 2.4) * jetValve);
        }
        dummy.updateMatrix();
        jetInst.setMatrixAt(i, dummy.matrix);
      }
      jetInst.instanceMatrix.needsUpdate = true;

      // Swirling hydraulic mist spray around cliff impact!
      for (let i = 0; i < MIST_N; i++) {
        const cyc = (time * 1.5 + i / MIST_N) % 1.0;
        const ang = i * 1.9 + time * 0.8;
        dummy.position.set(
          0.35 + Math.cos(ang) * (0.18 + cyc * 0.55),
          0.75 + Math.sin(ang) * 0.35 + cyc * 0.35,
          -0.45 + cyc * 0.45
        );
        dummy.rotation.set(0, 0, ang);
        dummy.scale.setScalar(Math.sin(cyc * Math.PI) * (0.75 + cyc * 0.85) * (0.35 + 0.65 * jetValve));
        dummy.updateMatrix();
        cliffMistInst.setMatrixAt(i, dummy.matrix);
      }
      cliffMistInst.instanceMatrix.needsUpdate = true;
    }

    // --- S05 & S12: SUBTERRANEAN PERMAFROST DEN ---
    if (activeSet === 'DEN') {
      denPup.root.visible = true;
      denLoneCurledPup.visible = false;
      s05BlockInst.visible = true;
      collapseDustInst.visible = true;
      ceilingCrackGlow.visible = true;

      const panicAmt = GLM.smoothstep(0.18, 0.55, shotU);
      animateLivingPup(denPup, time, 'den_alert', 0.0, panicAmt);

      const crackPulse = GLM.smoothstep(0.08, 0.28, shotU) * (1.0 - GLM.smoothstep(0.45, 0.68, shotU));
      ceilingCrackGlow.material.opacity = crackPulse * (0.75 + 0.25 * Math.sin(time * 28.0));

      const maxF05 = physMeta.s05DenCollapse.frames - 1;
      const fLoc = warpBulletTimeFrame(shotU, Math.min(maxF05, 86), 0.34, 0.58, 0.28, 0.025);
      applyBakedInstancedPoses(s05BlockInst, physMeta.s05DenCollapse, fLoc, (i) => (i < 8 ? 0.34 : 0.94 + (i % 4) * 0.18));

      const dustBuild = GLM.smoothstep(0.26, 0.78, shotU);
      for (let i = 0; i < DUST_PUFF_N; i++) {
        const row = Math.floor(i / 12);
        const col = (i % 12) / 11 - 0.5;
        const x = col * 1.95 + 0.12 * Math.sin(i * 2.1 + time * 1.8);
        const y = 0.10 + row * 0.24 * dustBuild + 0.06 * Math.sin(time * 2.5 + i);
        const z = 0.38 + (i % 4) * 0.22;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0.0, 0.0, i * 0.8 + time * 0.32);
        dummy.scale.setScalar(dustBuild * (0.95 + (i % 4) * 0.32));
        dummy.updateMatrix();
        collapseDustInst.setMatrixAt(i, dummy.matrix);
      }
      collapseDustInst.instanceMatrix.needsUpdate = true;
      denLightShaft.material.uniforms.uIntensity.value = 0.11 * (1.0 - 0.88 * dustBuild);
      denWarmRimCone.material.uniforms.uIntensity.value = 0.09 * (1.0 - 0.75 * dustBuild);
    } else if (activeSet === 'DEN_LONE') {
      denPup.root.visible = false;
      denLoneCurledPup.visible = true;
      s05BlockInst.visible = false;
      collapseDustInst.visible = false;
      ceilingCrackGlow.visible = false;
      const slowBreath = 1.0 + 0.018 * Math.sin(time * 2.4);
      denLoneCurledPup.position.set(0.0, 0.004, 0.02);
      denLoneCurledPup.scale.set(1.0, slowBreath, slowBreath);
      denLightShaft.material.uniforms.uIntensity.value = 0.12;
      denWarmRimCone.material.uniforms.uIntensity.value = 0.08;
    }

    // --- S06 & S07: LASER ISOTOPE SPECTROMETER + DOUBLE HELIX + SALMON TARGET LOCK ---
    if (activeSet === 'ISOTOPE') {
      const bandPulse = shotId === 'S06'
        ? GLM.smoothstep(0.06, 0.48, shotU) * (0.95 + 0.30 * Math.sin(time * 12.0))
        : 1.05;
      matHairBand.uniforms.uEmissive.value.set(0.92 * bandPulse, 0.32 * bandPulse, 0.14 * bandPulse);

      laserScanRing.visible = (shotId === 'S06');
      if (shotId === 'S06') {
        laserScanRing.position.set(0.0, GLM.mix(-0.02, 0.54, shotU), 0.0);
        laserScanRing.scale.setScalar(0.85 + 0.25 * Math.sin(shotU * Math.PI));
      }

      // 3D Double-Helix Isotope Vortex orbiting the Keratin Hair!
      for (let i = 0; i < HELIX_N; i++) {
        const strand = i % 2;
        const uH = Math.floor(i / 2) / (HELIX_N / 2);
        const ang = uH * Math.PI * 6.0 + time * 3.4 + strand * Math.PI;
        const rad = 0.11 + 0.03 * Math.sin(uH * Math.PI * 2.0 + time * 2.0);
        dummy.position.set(Math.cos(ang) * rad, -0.05 + uH * 0.65, Math.sin(ang) * rad);
        dummy.scale.setScalar(0.75 + 0.45 * Math.sin(uH * Math.PI));
        dummy.updateMatrix();
        helixInst.setMatrixAt(i, dummy.matrix);
      }
      helixInst.instanceMatrix.needsUpdate = true;

      const showComp = (shotId === 'S07');
      isoSalmon.visible = showComp;
      salmonTargetRing.visible = false;
      isoBison.visible = showComp;
      isoIonInst.visible = showComp;

      if (shotId === 'S06') {
        const ringP = (shotU >= 0.16 && shotU <= 0.76) ? (shotU - 0.16) / 0.60 : -1.0;
        hairLockRing.trigger({ x: 0.0, y: 0.26, z: 0.04, size: 0.48, progress: ringP, colorHex: '#ff5e2b' });
      } else {
        hairLockRing.trigger({ x: 0, y: 0, z: 0, size: 0.1, progress: -1.0, colorHex: '#ff5e2b' });
        const salmonWin = GLM.smoothstep(0.14, 0.62, shotU);
        matIsoSalmon.uniforms.uEmissive.value.set(0.14 + 0.36 * salmonWin, 0.04 + 0.12 * salmonWin, 0.02 + 0.05 * salmonWin);
        const bisonDim = GLM.mix(0.46, 0.15, salmonWin);
        matIsoBison.uniforms.uBaseColor.value.set(bisonDim, bisonDim * 0.98, bisonDim * 0.95);
        isoSalmon.position.y = 0.28 + 0.015 * Math.sin(time * 3.2);
        isoSalmon.rotation.y = 0.24 + 0.08 * Math.sin(time * 2.2);
        salmonTargetRing.position.y = isoSalmon.position.y;
        salmonTargetRing.rotation.z = time * 1.8;
        salmonTargetRing.scale.setScalar(0.92 + 0.08 * Math.sin(time * 6.0));

        for (let i = 0; i < ISO_ION_N; i++) {
          const uArc = (((shotU * 2.4) - (i / ISO_ION_N) * 0.95) % 1.0 + 1.0) % 1.0;
          if (shotU > (i / ISO_ION_N) * 0.28) {
            const pt = isoStreamCurve.getPointAt(uArc);
            const swirl = 0.024 * Math.sin(uArc * Math.PI);
            dummy.position.set(
              pt.x,
              pt.y + Math.sin(i * 2.4 + time * 12.0) * swirl,
              pt.z + Math.cos(i * 2.4 + time * 12.0) * swirl
            );
            dummy.scale.setScalar(0.80 + 0.65 * Math.sin(uArc * Math.PI));
          } else {
            dummy.scale.setScalar(0.0001);
          }
          dummy.updateMatrix();
          isoIonInst.setMatrixAt(i, dummy.matrix);
        }
        isoIonInst.instanceMatrix.needsUpdate = true;
      }
    } else {
      hairLockRing.trigger({ x: 0, y: 0, z: 0, size: 0.1, progress: -1.0, colorHex: '#ff5e2b' });
    }

    // --- S08-S11: AURORA YUKON SALMON RIVER & GLACIAL CREVASSE WOLF RIDGE ---
    if (activeSet === 'RIVER' || activeSet === 'RIDGE') {
      yukonSkyDome.material.uniforms.uTime.value = time;
      yukonSkyDome.material.uniforms.uGoldenAmt.value = activeSet === 'RIVER' ? 1.0 : 0.62;
    }

    if (activeSet === 'RIVER') {
      riverSubGroup.visible = true;
      ridgeSubGroup.visible = false;
      riverWater.material.uniforms.uTime.value = time;

      const fLoc = GLM.clamp(frame - S08_START_F, 0, physMeta.s08SalmonRiver.frames - 1);
      const stride = physMeta.s08SalmonRiver.floatsPerFrame;
      const base = physMeta.s08SalmonRiver.floatOffset + fLoc * stride;

      riverSalmonGroup.position.set(physFloats[base], physFloats[base + 1], physFloats[base + 2]);
      riverSalmonGroup.quaternion.set(physFloats[base + 3], physFloats[base + 4], physFloats[base + 5], physFloats[base + 6]);

      for (let i = 0; i < s08CobbleCount; i++) {
        const idx = base + (1 + i) * 7;
        dummy.position.set(physFloats[idx], physFloats[idx + 1], physFloats[idx + 2]);
        dummy.quaternion.set(physFloats[idx + 3], physFloats[idx + 4], physFloats[idx + 5], physFloats[idx + 6]);
        dummy.scale.set(0.36, 0.24, 0.32);
        dummy.updateMatrix();
        cobbleInst.setMatrixAt(i, dummy.matrix);
      }
      cobbleInst.instanceMatrix.needsUpdate = true;

      // 3 Background Leaping Spawning Chinook Salmon arcing out of the Yukon rapids in S09 wide vista!
      const leapAnchors = [
        [-1.45, -3.65, 0.0],
        [ 1.25, -4.55, 0.36],
        [-0.35, -5.85, 0.68],
      ];
      leapingSalmons.forEach((lFish, idx) => {
        if (shotId !== 'S09') {
          lFish.visible = false;
          return;
        }
        const [lx0, lz0, phOff] = leapAnchors[idx];
        const cyc = (time * 0.52 + phOff) % 1.0;
        if (cyc < 0.58) {
          const uL = cyc / 0.58;
          const arcY = -0.14 + Math.sin(uL * Math.PI) * 0.58;
          lFish.visible = true;
          lFish.scale.setScalar(0.76);
          lFish.position.set(lx0 + (uL - 0.5) * 0.78, arcY, lz0);
          lFish.rotation.set(0.0, 0.15, Math.cos(uL * Math.PI) * 0.85);
        } else {
          lFish.visible = false;
        }
      });

      let tugEnv = 0.0;
      for (const ev of physMeta.s08SalmonRiver.collisions) {
        const dt = time - ev.tGlobal;
        if (dt >= -0.05 && dt <= 0.40) {
          tugEnv = Math.max(tugEnv, Math.sin(GLM.clamp((dt + 0.05) / 0.45, 0, 1) * Math.PI));
        }
      }
      animateLivingPup(riverPup, time, 'river_feed', tugEnv, 0.0);

      for (let i = 0; i < SPLASH_N; i++) {
        const cyc = ((time * 1.65 + (i / SPLASH_N)) % 1.0);
        if (cyc < 0.52) {
          const ts = cyc / 0.52;
          const ang = -1.2 + (i % 11) * 0.24;
          const rad = 0.05 + ts * 0.30;
          const y = 0.04 + 0.46 * ts - 0.62 * ts * ts;
          dummy.position.set(0.08 + Math.cos(ang) * rad, Math.max(0.01, y), 0.16 + Math.sin(ang) * rad);
          dummy.scale.setScalar((1.0 - ts) * 1.10);
        } else {
          dummy.scale.setScalar(0.0001);
        }
        dummy.updateMatrix();
        splashInst.setMatrixAt(i, dummy.matrix);
      }
      splashInst.instanceMatrix.needsUpdate = true;
    } else if (activeSet === 'RIDGE') {
      riverSubGroup.visible = false;
      ridgeSubGroup.visible = true;

      animateLivingPup(ridgePup, time, 'ridge_stand', 0.0, 0.0);

      const maxF11 = physMeta.s11IceCladeCleave.frames - 1;
      const s11Loc = shotId === 'S11' ? warpBulletTimeFrame(shotU, Math.min(maxF11, 108), 0.16, 0.42, 0.28, 0.05) : 0;
      applyBakedInstancedPoses(shardInst, physMeta.s11IceCladeCleave, s11Loc, (i) => 0.92 + (i % 4) * 0.16);

      const vanishFade = shotId === 'S11' ? GLM.smoothstep(0.10, 0.70, shotU) : 0.0;
      ridgePup.root.position.y = 1.068 - vanishFade * 0.38;
      ridgePup.root.scale.setScalar(Math.max(0.001, 1.0 - vanishFade * 0.999));
      leftSpur.position.y = -vanishFade * 0.65;
      chasmMistGlow.material.opacity = 0.65 + 0.35 * vanishFade;

      // Enduring North American Gray Wolf lifts head nobly with rising warm polar breath!
      modernWolf.scale.set(1.0, 1.0 + 0.014 * Math.sin(time * 2.5), 1.0);
      modernWolf.rotation.z = shotId === 'S11' ? 0.04 * GLM.smoothstep(0.15, 0.75, shotU) : 0.0;
      for (let i = 0; i < BREATH_N; i++) {
        const uB = ((time * 0.72 + i / BREATH_N) % 1.0);
        const mx = 0.25 - uB * 0.25 + 0.035 * Math.sin(i + time * 2.2);
        const my = 2.10 + uB * 0.42;
        const mz = -0.12 + uB * 0.16;
        dummy.position.set(mx, my, mz);
        dummy.scale.setScalar(Math.sin(uB * Math.PI) * (0.62 + uB * 1.55));
        dummy.updateMatrix();
        breathInst.setMatrixAt(i, dummy.matrix);
      }
      breathInst.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    scene,
    shadowRig,
    alcoveRoot,
    macroRoot,
    hydraulicRoot,
    denRoot,
    isotopeRoot,
    yukonRoot,
    polarLightBlade,
    denLightShaft,
    frostMotes,
    updateWorldState,
  };
}
