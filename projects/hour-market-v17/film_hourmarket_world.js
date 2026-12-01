// V17 'THE HOUR MARKET' — world engine (written from zero for this production).
//
// A 3:12 AM fluorescent hypermarket where human hours are shelved in glass jars.
// Six bespoke V17 GLB sets + 150 analytically-driven suction jars + a shattering hero
// jar + a 3.4 m inverted ceiling clock. No V15/V16 set, mesh, camera block or world
// function is imported: only the studio's shared actor rig library and generic SDK tools.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  poseCharacterStandingIK,
  auditActorBiomechanicsWorld,
  loadV15PrestigeDesiActor,
  createThermalSteamWisps,
  mulberry32,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  createDepthOccluded3DTitleGodV2,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js';
import {
  createCurlNoiseVolumetricField,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js';
import {
  loadHourMarketGlb,
  findNodeByName,
  buildLinoScuffMaps,
  buildBrushedSteelNormal,
  buildReceiptPrintMap,
  buildPriceTagTexture,
} from './hourmarket_pbr_loader.js';

export const FPS = 30;
export const TOTAL_FRAMES = 1080; // 36.000 s locked to the approved English VO

const ASSETS = '/projects/hour-market-v17/assets_glb';
const SHARED_ASSETS = '/projects/log-kya-kahenge-godv2/assets_glb';
const RIG_URL = `${SHARED_ASSETS}/actor_desi_rig_v15.glb`;

const PHONE_MOUTH = new THREE.Vector3(0.0, 2.16, -4.02);
const HERO_JAR_POS = new THREE.Vector3(0.12, 1.02, 0.10);
const LAST_JAR_POS = new THREE.Vector3(0.0, 0.135, -1.40);

const SHATTER_F = 466;

// ------------------------------------------------------------------------------
// Procedural micro-props
// ------------------------------------------------------------------------------
const JAR_PROFILE = [
  [0.001, 0.000], [0.062, 0.004], [0.075, 0.020], [0.075, 0.150],
  [0.070, 0.168], [0.040, 0.182], [0.036, 0.232], [0.046, 0.244],
  [0.046, 0.258], [0.030, 0.266], [0.001, 0.268],
];

function makeJarGeometry(scale = 1.0) {
  const pts = JAR_PROFILE.map(([r, y]) => new THREE.Vector2(Math.max(r * scale, 1e-4), y * scale));
  return new THREE.LatheGeometry(pts, 14);
}

function makeShardGeometry() {
  const g = new THREE.TetrahedronGeometry(0.028, 0);
  g.scale(1.0, 0.78, 1.0);
  return g;
}

function fakeInstancedJarField(count, material) {
  const geo = makeJarGeometry(1.0);
  const mesh = new THREE.InstancedMesh(geo, material, count);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}

// ------------------------------------------------------------------------------
// WORLD FACTORY
// ------------------------------------------------------------------------------
export async function createHourMarketWorldV17(renderer, W, H, voiceLock) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1012');
  scene.fog = new THREE.FogExp2('#0a1113', 0.030);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envRT = pmrem.fromScene(envScene, 0.05);
  scene.environment = envRT.texture;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.42;
  envScene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  pmrem.dispose();

  const linoMaps = buildLinoScuffMaps();
  const steelNormal = buildBrushedSteelNormal();
  const receiptPrint = buildReceiptPrintMap();

  // ===========================================================================
  // LIGHTING — flat overhead fluorescent wash, no romantic key
  // ===========================================================================
  const hemi = new THREE.HemisphereLight('#b8d2cf', '#050809', 0.26);
  scene.add(hemi);

  const ceilingWash = new THREE.DirectionalLight('#e8fbf6', 1.85);
  ceilingWash.position.set(0.0, 6.4, 1.2);
  ceilingWash.castShadow = true;
  ceilingWash.shadow.mapSize.set(2048, 2048);
  ceilingWash.shadow.camera.near = 0.5;
  ceilingWash.shadow.camera.far = 26.0;
  const sb = 6.2;
  ceilingWash.shadow.camera.left = -sb;
  ceilingWash.shadow.camera.right = sb;
  ceilingWash.shadow.camera.top = sb;
  ceilingWash.shadow.camera.bottom = -sb;
  ceilingWash.shadow.bias = -0.0006;
  scene.add(ceilingWash, ceilingWash.target);

  const tubeLights = [];
  for (let i = 0; i < 6; i++) {
    const p = new THREE.PointLight('#dcf4ef', 5.0, 9.5, 1.85);
    p.position.set(i % 2 === 0 ? -1.0 : 1.0, 2.86, 2.4 - i * 3.2);
    scene.add(p);
    tubeLights.push(p);
  }

  const shelfBounceL = new THREE.PointLight('#b9d8d2', 1.2, 6.5, 2.0);
  shelfBounceL.position.set(-1.85, 1.35, 0.6);
  const shelfBounceR = new THREE.PointLight('#b9d8d2', 1.2, 6.5, 2.0);
  shelfBounceR.position.set(1.85, 1.35, 0.6);
  scene.add(shelfBounceL, shelfBounceR);

  // cool rims peeling the actors off the shelving
  const rimLeft = new THREE.PointLight('#8fd8ff', 2.4, 7.0, 2.0);
  rimLeft.position.set(-2.35, 1.90, -1.9);
  const rimRight = new THREE.PointLight('#8fd8ff', 2.4, 7.0, 2.0);
  rimRight.position.set(2.35, 1.90, -1.9);
  scene.add(rimLeft, rimRight);

  // the inverted clock dial needs its own light — it faces straight down the aisle
  const clockFill = new THREE.PointLight('#fff2dc', 0.0, 9.0, 1.6);
  clockFill.position.set(0.0, 1.55, -0.60);
  scene.add(clockFill);

  const amberPractical = new THREE.PointLight('#ff9e2c', 0.0, 2.4, 2.2);
  scene.add(amberPractical);

  const dawnLight = new THREE.DirectionalLight('#7ba7ff', 0.0);
  dawnLight.position.set(0.0, 2.10, -21.0);
  dawnLight.target.position.set(0.0, 0.9, 2.0);
  scene.add(dawnLight, dawnLight.target);

  const dawnFill = new THREE.PointLight('#4f7bff', 0.0, 20.0, 1.5);
  dawnFill.position.set(0.0, 1.30, -3.5);
  scene.add(dawnFill);

  const clockSpot = new THREE.SpotLight('#e9fffb', 0.0, 9.0, Math.PI * 0.34, 0.55, 1.6);
  clockSpot.position.set(0.0, 4.05, 0.30);
  clockSpot.target.position.set(0.0, 0.0, -0.85);
  scene.add(clockSpot, clockSpot.target);

  // ===========================================================================
  // ASSET LOAD
  // ===========================================================================
  const [aisleGlb, phoneGlb, counterGlb, receiptGlb, clockGlb, boyChar, tycoonChar] = await Promise.all([
    loadHourMarketGlb(`${ASSETS}/hour_market_aisle_v17.glb`, {
      RetailLinoleum: {
        color: '#828a80',
        map: linoMaps.map,
        roughnessMap: linoMaps.roughnessMap,
        roughness: 0.34,
        metalness: 0.06,
        clearcoat: 0.62,
        clearcoatRoughness: 0.28,
      },
      RetailCeilingTile: { color: '#101416', roughness: 0.92, metalness: 0.0 },
      FluoroTubeEmit: { color: '#eefaf6', emissive: '#cfeee7', emissiveIntensity: 1.15, roughness: 0.34 },
      SteelShelving: { color: '#6f7a7b', metalness: 0.82, roughness: 0.38, normalMap: steelNormal, normalScale: 0.35 },
      GlassHourJar: { color: '#ffb15c', emissive: '#ff8a1a', emissiveIntensity: 1.15, metalness: 0.28, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.05 },
      AmberHourLiquid: { color: '#a84a0c', emissive: '#c25a00', emissiveIntensity: 0.45, roughness: 0.22 },
      LimePriceTag: { color: '#c8ff1e', emissive: '#a8e000', emissiveIntensity: 0.55, roughness: 0.42 },
      SignFaceGraphite: { color: '#0a0e10', metalness: 0.45, roughness: 0.48 },
    }),
    loadHourMarketGlb(`${ASSETS}/phone_monolith_v17.glb`, {
      PhoneBezelGraphite: { color: '#14181b', metalness: 0.86, roughness: 0.30, normalMap: steelNormal, normalScale: 0.18 },
      PhoneVoidGlass: { color: '#03060a', metalness: 0.30, roughness: 0.05, clearcoat: 0.7, emissive: '#0a1626', emissiveIntensity: 0.35 },
      SteelShelving: { color: '#7c8788', metalness: 0.85, roughness: 0.34 },
    }),
    loadHourMarketGlb(`${ASSETS}/hour_scale_counter_v17.glb`, {
      BrushedCounterSteel: { color: '#c3cbc8', metalness: 0.92, roughness: 0.26, normalMap: steelNormal, normalScale: 0.28 },
      CounterBodyPaint: { color: '#7d8a84', metalness: 0.16, roughness: 0.55 },
      BrassScaleBeam: { color: '#e0b463', metalness: 0.96, roughness: 0.22 },
      NickelChain: { color: '#9aa4ac', metalness: 0.92, roughness: 0.30 },
      GlassHourJar: { color: '#ffb15c', emissive: '#ff8a1a', emissiveIntensity: 1.15, metalness: 0.28, roughness: 0.08, clearcoat: 1.0 },
      AmberHourLiquid: { color: '#a84a0c', emissive: '#c25a00', emissiveIntensity: 0.45, roughness: 0.22 },
      LimePriceTag: { color: '#c8ff1e', emissive: '#a8e000', emissiveIntensity: 0.45 },
      ReceiptThermalPaper: { color: '#f2efe6', roughness: 0.66, map: receiptPrint },
      PhoneBezelGraphite: { color: '#161a1d', metalness: 0.8, roughness: 0.32 },
      PhoneVoidGlass: { color: '#05090f', metalness: 0.3, roughness: 0.06 },
      RetailCeilingTile: { color: '#1b2023', roughness: 0.86 },
      SteelShelving: { color: '#77817f', metalness: 0.8, roughness: 0.36 },
    }),
    loadHourMarketGlb(`${ASSETS}/receipt_hall_v17.glb`, {
      ReceiptThermalPaper: { color: '#f4f1e8', roughness: 0.62, map: receiptPrint, side: THREE.DoubleSide },
      RetailCeilingTile: { color: '#12171a', roughness: 0.9 },
      PhoneVoidGlass: { color: '#05090f', metalness: 0.28, roughness: 0.08 },
    }),
    loadHourMarketGlb(`${ASSETS}/ceiling_clock_v17.glb`, {
      ClockIvoryDial: { color: '#f0ece0', roughness: 0.48, metalness: 0.04 },
      ClockBrassHand: { color: '#dcb063', metalness: 0.95, roughness: 0.24 },
      NickelChain: { color: '#9fa8b0', metalness: 0.9, roughness: 0.32 },
    }),
    loadV15PrestigeDesiActor(RIG_URL, 'child', { heightM: 1.62 }),
    loadV15PrestigeDesiActor(RIG_URL, 'elder', { heightM: 1.90 }),
  ]);

  boyChar.label = 'HourMarketBoy';
  tycoonChar.label = 'HourMarketTycoon';

  // slate hoodie for the boy (override the child preset's pale blue)
  boyChar.rig.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = o.material.clone();
    const tag = `${o.name || ''} ${m.name || ''}`.toLowerCase();
    if (tag.includes('sherwanicoat') || tag.includes('coat')) { m.color = new THREE.Color('#33414e'); m.roughness = 0.78; m.metalness = 0.03; }
    else if (tag.includes('shirt')) { m.color = new THREE.Color('#1d242c'); m.roughness = 0.72; }
    else if (tag.includes('waistcoat')) { m.color = new THREE.Color('#161c23'); m.roughness = 0.7; o.visible = false; }
    else if (tag.includes('buttons')) { m.color = new THREE.Color('#0f1317'); m.metalness = 0.5; }
    else if (tag.includes('outfit_bottom') || tag.includes('bottom')) { m.color = new THREE.Color('#171d23'); m.roughness = 0.8; }
    else if (tag.includes('footwear') || tag.includes('shoe')) { m.color = new THREE.Color('#0e1114'); m.roughness = 0.55; }
    else if (tag.includes('headwear') || tag.includes('hair')) { m.color = new THREE.Color('#14100e'); m.roughness = 0.78; }
    m.transmission = 0.0;
    o.material = m;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
  });
  tycoonChar.rig.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = o.material.clone();
    const tag = `${o.name || ''} ${m.name || ''}`.toLowerCase();
    if (tag.includes('sherwanicoat') || tag.includes('coat')) { m.color = new THREE.Color('#14181c'); m.roughness = 0.62; m.metalness = 0.10; }
    else if (tag.includes('shirt')) { m.color = new THREE.Color('#cfc8b8'); m.roughness = 0.66; }
    else if (tag.includes('waistcoat')) { m.color = new THREE.Color('#0f1316'); m.roughness = 0.6; }
    else if (tag.includes('buttons')) { m.color = new THREE.Color('#b08a3e'); m.metalness = 0.9; m.roughness = 0.3; }
    else if (tag.includes('outfit_bottom') || tag.includes('bottom')) { m.color = new THREE.Color('#0e1114'); m.roughness = 0.7; }
    else if (tag.includes('footwear') || tag.includes('shoe')) { m.color = new THREE.Color('#080a0c'); m.roughness = 0.45; }
    else if (tag.includes('headwear') || tag.includes('hair')) { m.color = new THREE.Color('#0d0b0a'); m.roughness = 0.8; }
    m.transmission = 0.0;
    o.material = m;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
  });

  const allCharacters = [boyChar, tycoonChar];
  for (const ch of allCharacters) {
    scene.add(ch.rig);
    ch.rig.visible = false;
    ch.currentPoseMode = 'standing';
    ch.currentFloorY = 0.0;
  }

  // ===========================================================================
  // SET GROUPS
  // ===========================================================================
  const aisleGroup = new THREE.Group();
  aisleGroup.name = 'Set_HourAisle';
  scene.add(aisleGroup);
  aisleGroup.add(aisleGlb.scene);

  const phoneGroup = new THREE.Group();
  phoneGroup.name = 'Set_PhoneMonolith';
  phoneGroup.add(phoneGlb.scene);
  phoneGroup.position.set(0.0, 0.0, -4.2);
  scene.add(phoneGroup);

  const counterGroup = new THREE.Group();
  counterGroup.name = 'Set_ScaleCounter';
  counterGroup.add(counterGlb.scene);
  scene.add(counterGroup);

  const receiptGroup = new THREE.Group();
  receiptGroup.name = 'Set_ReceiptHall';
  receiptGroup.add(receiptGlb.scene);
  scene.add(receiptGroup);

  const receiptChildren = receiptGlb.scene.children.slice();
  const receiptBaseY = receiptChildren.map((c) => c.rotation.y);

  // the ribbons are round tubes in the GLB — flatten them into hanging paper
  for (const nm of ['ReceiptRibbons_L', 'ReceiptRibbons_R']) {
    const n = findNodeByName(receiptGlb.scene, nm);
    if (n) {
      n.scale.set(4.6, 1.0, 0.30);
      n.rotation.y = nm.endsWith('_L') ? 0.34 : -0.34;
    }
  }
  for (const nm of ['ReceiptFloor']) {
    const n = findNodeByName(receiptGlb.scene, nm);
    if (n && n.material) {
      n.material = n.material.clone();
      n.material.color = new THREE.Color('#b9b1a0');
      n.material.roughness = 0.82;
    }
  }

  const clockGroup = new THREE.Group();
  clockGroup.name = 'Set_CeilingClock';
  clockGroup.add(clockGlb.scene);
  clockGroup.position.set(0.0, 3.16, -0.86);
  scene.add(clockGroup);

  // the dial is a downward-facing lathe: force double-sided ivory + a soft self-light
  for (const nm of ['ClockDial']) {
    const nd = findNodeByName(clockGlb.scene, nm);
    if (nd && nd.material) {
      nd.material = nd.material.clone();
      nd.material.side = THREE.DoubleSide;
      nd.material.color = new THREE.Color('#efe9d8');
      nd.material.emissive = new THREE.Color('#6a6250');
      nd.material.emissiveIntensity = 0.55;
      nd.material.roughness = 0.62;
    }
  }
  const handMinute = findNodeByName(clockGlb.scene, 'HandMinute');
  const handHour = findNodeByName(clockGlb.scene, 'HandHour');
  const gearsNode = findNodeByName(clockGlb.scene, 'ClockGears');

  // shutter glow at the near end of the aisle (dawn source)
  const glowCnv = document.createElement('canvas');
  glowCnv.width = 256; glowCnv.height = 256;
  const gctx = glowCnv.getContext('2d');
  const grad = gctx.createRadialGradient(128, 150, 8, 128, 150, 150);
  grad.addColorStop(0.0, 'rgba(150,190,255,0.95)');
  grad.addColorStop(0.45, 'rgba(96,140,235,0.45)');
  grad.addColorStop(1.0, 'rgba(40,70,160,0.0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 256, 256);
  const glowTex = new THREE.CanvasTexture(glowCnv);
  const shutterGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 3.6),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.0, depthWrite: false })
  );
  shutterGlow.position.set(0.0, 1.40, -21.35);
  shutterGlow.rotation.y = 0.0;
  aisleGroup.add(shutterGlow);

  // ===========================================================================
  // DIEGETIC HERO PRICE TAG (readable beat in S08)
  // ===========================================================================
  const tagTex = buildPriceTagTexture();
  const heroTag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.17),
    new THREE.MeshBasicMaterial({ map: tagTex, transparent: true, opacity: 0.0, side: THREE.DoubleSide })
  );
  heroTag.position.set(1.90, 1.14, 0.50);
  heroTag.rotation.set(-0.06, -0.72, 0.02);
  aisleGroup.add(heroTag);
  const heroTagGlow = new THREE.PointLight('#c8ff1e', 0.0, 1.5, 2.2);
  heroTagGlow.position.set(1.80, 1.14, 0.60);
  aisleGroup.add(heroTagGlow);

  // hanging receipt for the "one hour" beat (S11)
  const receiptScrollMap = receiptPrint.clone();
  receiptScrollMap.wrapT = THREE.RepeatWrapping;
  receiptScrollMap.repeat.set(1.0, 2.6);
  receiptScrollMap.needsUpdate = true;
  const receiptScroll = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 2.55, 8, 24),
    new THREE.MeshStandardMaterial({
      map: receiptScrollMap, color: '#f4efe2', roughness: 0.78, metalness: 0.0,
      side: THREE.DoubleSide, emissive: '#3a2f1e', emissiveIntensity: 0.18,
    })
  );
  {
    const pos = receiptScroll.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, Math.sin(y * 2.4) * 0.035 + Math.sin(x * 9.0 + y * 1.4) * 0.012);
    }
    pos.needsUpdate = true;
    receiptScroll.geometry.computeVertexNormals();
  }
  receiptScroll.position.set(0.92, 1.52, -0.55);
  receiptScroll.rotation.set(0.02, -0.42, 0.015);
  receiptScroll.visible = false;
  aisleGroup.add(receiptScroll);

  // ===========================================================================
  // HOURLY STOCK — 700 instanced hour-jars on the shelving
  // ===========================================================================
  const SHELF_JAR_COUNT = 700;
  const shelfJarGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#a8500a', emissive: '#ff7c14', emissiveIntensity: 0.55,
    metalness: 0.10, roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.08,
  });
  const shelfJarLiquidMat = new THREE.MeshPhysicalMaterial({
    color: '#7d3200', emissive: '#ff5f00', emissiveIntensity: 0.75, roughness: 0.34, metalness: 0.0,
  });
  const shelfJarsGlass = new THREE.InstancedMesh(makeJarGeometry(1.0), shelfJarGlassMat, SHELF_JAR_COUNT);
  const shelfJarsLiquid = new THREE.InstancedMesh(makeJarGeometry(0.88), shelfJarLiquidMat, SHELF_JAR_COUNT);
  shelfJarsGlass.frustumCulled = false;
  shelfJarsLiquid.frustumCulled = false;
  aisleGroup.add(shelfJarsGlass, shelfJarsLiquid);

  const shelfRnd = mulberry32(70707);
  const shelfSeed = [];
  {
    const tierYs = [0.34, 0.79, 1.24, 1.69, 2.14];
    const rowsX = [0.205, 0.455];
    let i = 0;
    const perTier = Math.floor(SHELF_JAR_COUNT / (tierYs.length * 2 * rowsX.length));
    for (const side of [-1.0, 1.0]) {
      for (const ty of tierYs) {
        for (let r = 0; r < rowsX.length; r++) {
          for (let k = 0; k < perTier && i < SHELF_JAR_COUNT; k++, i++) {
            const z = 3.1 - (k / perTier) * 24.2 - r * 0.16;
            const x = side * (2.05 + rowsX[r] + (shelfRnd() - 0.5) * 0.03);
            shelfSeed.push({
              home: new THREE.Vector3(x, ty + 0.002, z + (shelfRnd() - 0.5) * 0.05),
              scale: 0.90 + shelfRnd() * 0.26,
              yaw: shelfRnd() * Math.PI,
              phase: shelfRnd() * 6.28,
              delay: shelfRnd() * 0.5,
              swirl: 0.6 + shelfRnd() * 1.4,
            });
          }
        }
      }
    }
    while (shelfSeed.length < SHELF_JAR_COUNT) {
      shelfSeed.push({ home: new THREE.Vector3(0, -50, 0), scale: 0.01, yaw: 0, phase: 0, delay: 0, swirl: 1 });
    }
  }

  function updateShelfJars(tSec, suction, lift) {
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    for (let i = 0; i < SHELF_JAR_COUNT; i++) {
      const sd = shelfSeed[i];
      pos.copy(sd.home);
      const local = THREE.MathUtils.clamp((suction - sd.delay) / Math.max(0.05, 1.0 - sd.delay), 0.0, 1.0);
      if (local > 0.001) {
        const ease = local * local * (3.0 - 2.0 * local);
        pos.lerp(PHONE_MOUTH, ease * 0.96);
        const swirlR = 0.42 * sd.swirl * (1.0 - ease);
        pos.x += Math.sin(tSec * 1.6 + sd.phase) * swirlR;
        pos.y += Math.cos(tSec * 1.2 + sd.phase) * swirlR * 0.7;
      }
      if (lift > 0.001) {
        pos.y += Math.sin(tSec * 1.1 + sd.phase) * 0.012 * lift;
      }
      e.set(0, sd.yaw + (suction > 0.001 ? tSec * 1.4 * sd.swirl : 0.0), 0);
      q.setFromEuler(e);
      scl.setScalar(sd.scale * (1.0 - local * 0.35));
      m4.compose(pos, q, scl);
      shelfJarsGlass.setMatrixAt(i, m4);
      shelfJarsLiquid.setMatrixAt(i, m4);
    }
    shelfJarsGlass.instanceMatrix.needsUpdate = true;
    shelfJarsLiquid.instanceMatrix.needsUpdate = true;
  }
  updateShelfJars(0, 0, 0);

  // ===========================================================================
  // HERO JAR (shatters at f=466) + LAST JAR (dawn loop)
  // ===========================================================================
  const jarGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#a04008', metalness: 0.08, roughness: 0.14, clearcoat: 1.0,
    clearcoatRoughness: 0.06, emissive: '#ff6c10', emissiveIntensity: 0.42,
    transparent: false, opacity: 1.0,
  });
  const jarLiquidMat = new THREE.MeshStandardMaterial({
    color: '#ffa233', emissive: '#ff7d10', emissiveIntensity: 0.95, roughness: 0.26, metalness: 0.0,
  });

  const heroJar = new THREE.Group();
  const heroJarShell = new THREE.Mesh(makeJarGeometry(1.16), jarGlassMat);
  const heroJarLiquid = new THREE.Mesh(makeJarGeometry(1.02), jarLiquidMat);
  heroJarLiquid.scale.set(1.0, 0.82, 1.0);
  heroJarLiquid.position.y = 0.014;
  heroJar.add(heroJarShell, heroJarLiquid);
  heroJar.position.copy(HERO_JAR_POS);
  heroJar.visible = false;
  aisleGroup.add(heroJar);
  const heroJarCard = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 1.10),
    new THREE.MeshBasicMaterial({ color: '#05090a' })
  );
  heroJarCard.position.set(2.60, 1.30, 0.62);
  heroJarCard.rotation.y = -Math.PI / 2;
  heroJarCard.visible = false;
  aisleGroup.add(heroJarCard);

  const lastJar = new THREE.Group();
  lastJar.add(new THREE.Mesh(makeJarGeometry(1.18), jarGlassMat), (() => {
    const m = new THREE.Mesh(makeJarGeometry(1.03), jarLiquidMat);
    m.scale.set(1.0, 0.84, 1.0);
    return m;
  })());
  lastJar.position.copy(LAST_JAR_POS);
  lastJar.scale.setScalar(0.95);
  lastJar.visible = false;
  aisleGroup.add(lastJar);
  const lastJarPractical = new THREE.PointLight('#ff9e2c', 0.0, 2.2, 2.0);
  lastJarPractical.position.copy(LAST_JAR_POS).add(new THREE.Vector3(0.0, 0.22, 0.12));
  aisleGroup.add(lastJarPractical);

  // shatter shards
  const SHARD_COUNT = 64;
  const shardMat = new THREE.MeshBasicMaterial({
    color: '#ff9420', transparent: true, opacity: 0.72,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const shardField = new THREE.InstancedMesh(makeShardGeometry(), shardMat, SHARD_COUNT);
  shardField.frustumCulled = false;
  shardField.visible = false;
  aisleGroup.add(shardField);
  const shardRnd = mulberry32(1717);
  const shardSeed = Array.from({ length: SHARD_COUNT }, () => ({
    vx: (shardRnd() - 0.5) * 2.6,
    vy: 0.9 + shardRnd() * 2.4,
    vz: (shardRnd() - 0.5) * 2.2,
    spin: (shardRnd() - 0.5) * 12.0,
    scale: 0.55 + shardRnd() * 1.05,
  }));

  const spillPool = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 36),
    new THREE.MeshPhysicalMaterial({
      color: '#5d1f02', emissive: '#a83c00', emissiveIntensity: 0.10,
      roughness: 0.05, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.02,
      transparent: true, opacity: 0.95,
    })
  );
  spillPool.rotation.x = -Math.PI / 2;
  spillPool.position.set(0.10, 0.006, 0.12);
  spillPool.visible = false;
  aisleGroup.add(spillPool);

  // ===========================================================================
  // SUCTION JAR FIELD (150 analytical jars -> phone void)
  // ===========================================================================
  const SUCTION_COUNT = 150;
  const suctionField = fakeInstancedJarField(SUCTION_COUNT, jarGlassMat);
  suctionField.visible = false;
  aisleGroup.add(suctionField);
  const suctionRnd = mulberry32(24680);
  const suctionSeed = Array.from({ length: SUCTION_COUNT }, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const tier = i % 5;
    const z = 2.4 - (i / SUCTION_COUNT) * 11.0 - suctionRnd() * 0.4;
    return {
      start: new THREE.Vector3(side * (1.72 + suctionRnd() * 0.18), 0.42 + tier * 0.45, z),
      phase: suctionRnd() * 6.28,
      delay: suctionRnd() * 0.45,
      swirl: 0.5 + suctionRnd() * 1.6,
      spin: (suctionRnd() - 0.5) * 6.0,
    };
  });

  // dust / cold haze fields
  const hashField = createCurlNoiseVolumetricField({
    count: 420, bounds: [5.6, 3.0, 17.0], center: [0.0, 1.5, -4.0],
    color: 0xcfe6e2, opacity: 0.10, size: 0.035, riseSpeed: 0.10, seed: 91,
  });
  scene.add(hashField.mesh);
  const coldWisps = createThermalSteamWisps({ count: 26, color: '#cfe6ff', maxHeight: 0.5, radius: 0.035, seed: 313 });
  scene.add(coldWisps.mesh);
  const DAWN_ORIGIN = new THREE.Vector3(0.0, 0.06, 3.35);

  // ===========================================================================
  // 3D DEPTH-OCCLUDED MONUMENT
  // ===========================================================================
  const title3D = createDepthOccluded3DTitleGodV2(renderer, { width: 1400, height: 460, planeW: 4.8, planeH: 1.58 });
  title3D.mesh.visible = false;
  scene.add(title3D.mesh);

  // ===========================================================================
  // PER-SHOT STAGING
  // ===========================================================================
  const STAGE = {
    S01: { boy: null, tycoon: [0.30, -6.30, 0.0], tycoonGaze: [0.4, 1.5, 3.4] },
    S02: { boy: null, tycoon: [0.10, -1.15, 0.06], tycoonGaze: [0.30, 1.5, 3.20] },
    S03: { boy: [0.44, 0.10, 0.10], tycoon: null, boyGaze: [2.4, 1.55, 0.55] },
    S04: { boy: [0.50, 0.16, 0.02], tycoon: null, boyGaze: [2.2, 1.50, 0.45] },
    S05: { boy: [0.58, 0.36, 0.20], tycoon: null, boyGaze: [0.56, 1.28, 0.40] },
    S06: { boy: null, tycoon: [0.02, -0.34, 0.04], tycoonGaze: [0.30, 1.20, 2.40] },
    S07: { boy: [0.66, 1.30, 3.10], tycoon: [-0.92, 0.55, 0.55], boyGaze: [0.0, 2.2, -4.2], tycoonGaze: [0.0, 2.2, -4.2] },
    S08: { boy: [0.90, 1.90, -1.15], tycoon: [-0.62, 0.55, 1.9], boyGaze: [1.86, 1.14, 0.52], tycoonGaze: [1.86, 1.14, 0.52] },
    S09: { boy: null, tycoon: null },
    S10: { boy: [0.0, -0.72, 0.0], tycoon: null, boyGaze: [0.0, 3.05, -0.70] },
    S11: { boy: [-1.05, -2.15, 3.14], tycoon: null, boyGaze: [-0.3, 1.2, -14.0] },
    S12: { boy: [0.22, -3.10, 2.95], tycoon: [-1.24, 0.40, 0.55], boyGaze: [0.0, 2.2, -4.2], tycoonGaze: [0.0, 2.2, -4.2] },
    S13: { boy: [0.0, 0.22, 0.0], tycoon: null, boyGaze: [0.0, 1.5, 2.4] },
    S14: { boy: null, tycoon: null },
  };

  function stageCharacter(ch, pos, gaze, tSec, phase = 0.0, opts = {}) {
    ch.rig.visible = true;
    ch.currentPoseMode = 'standing';
    ch.currentFloorY = 0.0;
    ch.rig.position.set(0, 0, 0);
    poseCharacterStandingIK(ch, {
      standPosWorld: new THREE.Vector3(pos[0], 0.0, pos[1]),
      floorY: 0.0,
      facingYaw: pos[2],
      spineLean: opts.lean ?? 0.07,
      timeSec: tSec,
      phaseOffset: phase,
      breathAmp: opts.breath ?? 0.024,
      claspedHands: !!opts.clasped,
      gazeTargetWorld: new THREE.Vector3(gaze[0], gaze[1], gaze[2]),
    });
  }

  function hideCharacter(ch) {
    ch.rig.visible = false;
  }

  // ===========================================================================
  // SET ACTIVATION + PER-FRAME ANIMATION
  // ===========================================================================
  let lastSetId = '';
  let lastShotId = '';

  function setJarShelvesVisible(v) {
    for (const nm of ['HourJars_L', 'HourJars_R', 'HourLiquid_L', 'HourLiquid_R', 'JarLids_L', 'JarLids_R']) {
      const n = findNodeByName(aisleGlb.scene, nm);
      if (n) n.visible = v;
    }
  }

  function setFluoroIntensity(k) {
    for (const p of tubeLights) p.intensity = 5.0 * k;
    hemi.intensity = 0.26 * (0.22 + 0.78 * k);
    ceilingWash.intensity = 1.85 * (0.16 + 0.84 * k);
    shelfBounceL.intensity = 1.2 * k;
    shelfBounceR.intensity = 1.2 * k;
    rimLeft.intensity = 2.4 * k;
    rimRight.intensity = 2.4 * k;
    for (const nm of ['AisleFluoroTubes']) {
      const n = findNodeByName(aisleGlb.scene, nm);
      if (n && n.material) {
        n.material.emissiveIntensity = 1.15 * k + 0.015;
      }
    }
  }

  function activateSet(setId, ctx = {}) {
    const frame = ctx.frame ?? 0;
    const tSec = ctx.tSec ?? frame / FPS;
    const shotId = ctx.shotId || '';
    const dawnShot = shotId === 'S13' || shotId === 'S14';
    let dawnK = dawnShot ? 1.0 : 0.0;
    // S14 cranes back to the exact opening composition: dawn drains out to night by the seam
    if (shotId === 'S14') dawnK = 1.0 - THREE.MathUtils.smoothstep(frame, 1006, 1072);
    const isDawn = dawnK > 0.45;

    const AISLE_SETS = ['SET_HOUR_AISLE', 'SET_PHONE_MONOLITH', 'SET_CEILING_CLOCK'];
    aisleGroup.visible = AISLE_SETS.includes(setId);
    phoneGroup.visible = shotId === 'S07' || shotId === 'S12';
    counterGroup.visible = setId === 'SET_SCALE_COUNTER';
    receiptGroup.visible = false;
    receiptScroll.visible = shotId === 'S11';
    clockGroup.visible = setId === 'SET_CEILING_CLOCK';

    // light state (night fluorescent <-> 5:40 AM dawn)
    setJarShelvesVisible(dawnK < 0.45);
    setFluoroIntensity(1.0 - 0.92 * dawnK);
    dawnLight.intensity = 3.40 * dawnK;
    dawnFill.intensity = 2.10 * dawnK;
    const nightFog = new THREE.Color('#0a1113');
    const dawnFog = new THREE.Color('#241a12');
    scene.fog.color.copy(nightFog).lerp(dawnFog, dawnK);
    scene.fog.density = THREE.MathUtils.lerp(0.030, 0.046, dawnK);
    scene.background.copy(nightFog).lerp(dawnFog, dawnK);
    shutterGlow.material.opacity = 0.55 * dawnK;
    clockSpot.intensity = shotId === 'S10' ? 8.0 : 0.0;
    clockFill.intensity = shotId === 'S10' ? 4.6 : 0.0;

    // hero price tag only inside S08 (and faintly in S07 as a distant lime chip)
    const tagOn = shotId === 'S08';
    heroTag.material.opacity = tagOn ? 1.0 : 0.0;
    heroTagGlow.intensity = tagOn ? 0.55 : 0.0;

    // hero jar (dropped + shattered at f=466)
    const heroVisible = shotId === 'S05' || shotId === 'S09';
    let jarY = HERO_JAR_POS.y;
    if (shotId === 'S09') {
      const fallU = THREE.MathUtils.clamp((frame - (SHATTER_F - 6)) / 6.0, 0.0, 1.0);
      jarY = THREE.MathUtils.lerp(1.02, 0.035, fallU * fallU);
    }
    heroJar.position.set(HERO_JAR_POS.x, jarY, HERO_JAR_POS.z);
    heroJar.visible = heroVisible && frame < SHATTER_F && shotId !== 'S09' ? true : (shotId === 'S09' && frame < SHATTER_F);
    if (shotId === 'S05') {
      heroJar.position.set(2.26, 1.24, 0.62);
      heroJar.visible = true;
      heroJar.rotation.z = 0.22;
    } else {
      heroJar.rotation.z = 0.0;
    }
    amberPractical.position.copy(heroJar.position).add(new THREE.Vector3(0.0, 0.22, 0.16));
    amberPractical.intensity = heroJar.visible ? (shotId === 'S05' ? 0.30 : 0.40) : 0.0;
    heroJarCard.visible = heroJar.visible && shotId === 'S05';
    heroJarCard.position.set(2.60, heroJar.position.y + 0.18, heroJar.position.z);

    // shatter
    const shatterT = (frame - SHATTER_F) / FPS;
    const showShards = frame >= SHATTER_F && frame <= SHATTER_F + 54 && (shotId === 'S09' || shotId === 'S10');
    shardField.visible = showShards;
    if (showShards) {
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();
      for (let i = 0; i < SHARD_COUNT; i++) {
        const s = shardSeed[i];
        const t = Math.max(0.0, shatterT);
        pos.set(
          HERO_JAR_POS.x + s.vx * t * 0.55,
          Math.max(0.02, 0.90 + s.vy * t - 4.9 * t * t * 0.5),
          HERO_JAR_POS.z + s.vz * t * 0.55
        );
        e.set(s.spin * t, s.spin * 1.3 * t, s.spin * 0.7 * t);
        q.setFromEuler(e);
        scl.setScalar(s.scale);
        m4.compose(pos, q, scl);
        shardField.setMatrixAt(i, m4);
      }
      shardField.instanceMatrix.needsUpdate = true;
    }

    // amber pool spreading from the break
    const poolT = THREE.MathUtils.clamp((frame - SHATTER_F) / 24.0, 0.0, 1.0);
    spillPool.visible = frame >= SHATTER_F && frame <= SHATTER_F + 150
      && (shotId === 'S09' || shotId === 'S10' || shotId === 'S11');
    if (spillPool.visible) {
      spillPool.position.set(HERO_JAR_POS.x - 0.02, 0.006, HERO_JAR_POS.z + 0.02);
      spillPool.scale.setScalar(0.18 + poolT * 0.62);
    }

    // suction field (S07 ramp, S12 full vortex)
    let suction = 0.0;
    if (shotId === 'S07') {
      suction = THREE.MathUtils.clamp((frame - 300) / 86.0, 0.0, 1.0);
    } else if (shotId === 'S12') {
      suction = 1.0;
    }
    // shelved stock reacts to the same suction beat, and empties out at dawn
    const stockVisible = dawnK < 0.45;
    shelfJarsGlass.visible = stockVisible;
    shelfJarsLiquid.visible = stockVisible;
    if (stockVisible) updateShelfJars(tSec % 36, suction, suction > 0.01 ? 1.0 : 0.0);

    suctionField.visible = suction > 0.01 && !isDawn;
    if (suctionField.visible) {
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3(1, 1, 1);
      const t = tSec;
      for (let i = 0; i < SUCTION_COUNT; i++) {
        const s = suctionSeed[i];
        const local = THREE.MathUtils.clamp((suction - s.delay) / Math.max(0.05, 1.0 - s.delay), 0.0, 1.0);
        const ease = local * local * (3.0 - 2.0 * local);
        pos.lerpVectors(s.start, PHONE_MOUTH, ease * 0.98);
        const swirlR = 0.55 * s.swirl * (1.0 - ease);
        pos.x += Math.sin(t * 1.7 + s.phase) * swirlR;
        pos.y += Math.cos(t * 1.3 + s.phase) * swirlR * 0.6;
        if (shotId === 'S12') {
          pos.y -= Math.pow(suction, 2) * 0.35;
        }
        e.set(t * s.spin * 0.4, t * s.spin * 0.7 + s.phase, t * s.spin * 0.3);
        q.setFromEuler(e);
        scl.setScalar(1.0 - ease * 0.45);
        m4.compose(pos, q, scl);
        suctionField.setMatrixAt(i, m4);
      }
      suctionField.instanceMatrix.needsUpdate = true;
    }

    // ceiling clock sweep
    if (handMinute) handMinute.rotation.y = -((frame - 527) / 30.0) * (Math.PI / 6.0);
    if (handHour) handHour.rotation.y = -((frame - 527) / 30.0) * (Math.PI / 72.0);
    if (gearsNode) gearsNode.rotation.y = (tSec * 0.9) % (Math.PI * 2);

    // receipt ribbon sway
    if (receiptGroup.visible) {
      receiptChildren.forEach((c, i) => {
        c.rotation.y = (receiptBaseY[i] || 0) + Math.sin(tSec * 0.7 + i * 0.9) * 0.012;
      });
    }

    // last jar + dawn practical
    lastJar.visible = dawnK > 0.35 && (shotId === 'S14' || shotId === 'S13');
    const lastPulse = 0.55 + 0.45 * Math.sin(tSec * 2.1);
    lastJarPractical.intensity = lastJar.visible ? 1.25 * lastPulse : 0.0;

    // characters
    const st = STAGE[shotId];
    const seamClean = (shotId === 'S01' && frame < 3) || (shotId === 'S14' && dawnK <= 0.25);
    if (st && !seamClean) {
      if (st.boy) {
        stageCharacter(boyChar, st.boy, st.boyGaze || [0, 1.5, 2.0], tSec, 0.0, {
          lean: shotId === 'S13' ? 0.02 : 0.07,
          breath: shotId === 'S13' ? 0.014 : 0.024,
          clasped: false,
        });
      } else {
        hideCharacter(boyChar);
      }
      if (st.tycoon) {
        stageCharacter(tycoonChar, st.tycoon, st.tycoonGaze || [0, 1.4, 2.0], tSec, 1.1, {
          lean: 0.05, breath: 0.017, clasped: true,
        });
      } else {
        hideCharacter(tycoonChar);
      }
    } else {
      hideCharacter(boyChar);
      hideCharacter(tycoonChar);
    }

    // atmosphere
    const camPos = ctx.camPos || new THREE.Vector3(0.0, 1.5, 3.0);
    hashField.mesh.visible = !isDawn;
    if (hashField.mesh.visible) hashField.update(tSec, camPos);
    coldWisps.mesh.visible = isDawn;
    if (isDawn) coldWisps.update(DAWN_ORIGIN, camPos, tSec, 0.85);

    lastSetId = setId;
    lastShotId = shotId;
  }

  // ===========================================================================
  // AUDIT + SHADOW
  // ===========================================================================
  function auditVisibleCharacters(shotId = '') {
    scene.updateMatrixWorld(true);
    const reports = [];
    for (const ch of allCharacters) {
      const parentVisible = !ch.rig.parent || ch.rig.parent.visible;
      if (!ch.rig.visible || !parentVisible) continue;
      const rep = auditActorBiomechanicsWorld(ch, ch.currentPoseMode || 'standing', ch.currentFloorY ?? 0.0);
      reports.push({ shotId, character: ch.label, preset: ch.preset, ...rep });
    }
    return reports;
  }

  function updateShadowPass(focusPoint) {
    if (focusPoint) {
      ceilingWash.target.position.copy(focusPoint);
      ceilingWash.target.updateMatrixWorld(true);
    }
  }

  return {
    scene,
    title3D,
    activateSet,
    updateShadowPass,
    auditVisibleCharacters,
    jarAnchor: heroJar.position,
    getState: () => ({ lastSetId, lastShotId }),
  };
}
