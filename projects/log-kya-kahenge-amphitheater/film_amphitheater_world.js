import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  poseCharacterSeatedIK,
  poseCharacterStandingIK,
  auditActorBiomechanicsWorld,
  loadV15PrestigeDesiActor,
  createThermalSteamWisps,
  enableSurgicalCrossSectionOnMaterial,
  updateSurgicalCrossSection,
  enableBlueprintScanWaveOnMaterial,
  updateBlueprintScanWave,
  createInvestigativeTrajectoryRibbon,
  createCylindricalGodRayBeam,
  createDiegeticEvidenceCard3D,
  createImpactShockwaveRing,
  evalAnalyticSpring,
  mulberry32,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  createDepthOccluded3DTitleGodV2,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js';
import {
  createCurlNoiseVolumetricField,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js';
import {
  sampleSubframeRigidBody,
} from '/tools/monarch-v6-imax-sdk/core/kinetic_typography_v10_sdk.js';
import {
  buildObsidianMarbleMaps,
  buildWetSlateMaps,
  buildWalnutNormal,
  buildWovenFabricNormal,
  loadAmphitheaterGlb,
  loadRawPbrGlb,
  loadAmphitheaterPhysics,
} from './amphitheater_pbr_loader.js';

export const FPS = 30;
export const TOTAL_FRAMES = 1140; // 38.000s exact (locked to untouched Urdu/Arabic VO)

const AMPH_ASSETS = '/projects/log-kya-kahenge-amphitheater/assets_glb';
const SHARED_ASSETS = '/projects/log-kya-kahenge-godv2/assets_glb';
const RIG_URL = `${SHARED_ASSETS}/actor_desi_rig_v15.glb`;

/**
 * Stark W20 Caravaggio Chiaroscuro Void Dome (#030304 obsidian zenith with subtle oculus glow)
 */
function createChiaroscuroVoidDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithCol: { value: new THREE.Color('#020203') },
      uMidCol: { value: new THREE.Color('#060608') },
      uHorizonCol: { value: new THREE.Color('#120d10') },
      uOculusGlowCol: { value: new THREE.Color('#d4af37') },
      uOculusStrength: { value: 0.18 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithCol;
      uniform vec3 uMidCol;
      uniform vec3 uHorizonCol;
      uniform vec3 uOculusGlowCol;
      uniform float uOculusStrength;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 1.15 + 0.08, 0.0, 1.0);
        vec3 col = mix(uHorizonCol, uMidCol, smoothstep(0.0, 0.35, h));
        col = mix(col, uZenithCol, smoothstep(0.35, 0.92, h));
        float topCone = pow(max(0.0, d.y), 12.0);
        col += uOculusGlowCol * topCone * uOculusStrength;
        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(32.0, 32, 20), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, mat };
}

/**
 * Builds 144 glowing ivory spectacle-eyes perched along the 3 curved amphitheater tiers!
 * Visible in darkness (S01, S02, S07, S08), INSTANTLY GONE in S09 when stadium floodlights reveal empty benches!
 */
function buildThousandWatchingEyes() {
  const pairCount = 72;
  const totalEyes = pairCount * 2;
  const geo = new THREE.SphereGeometry(0.034, 10, 8);
  geo.scale(1.35, 0.72, 0.55);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.4, 2.05, 1.45),
  });
  const inst = new THREE.InstancedMesh(geo, mat, totalEyes);
  const dummy = new THREE.Object3D();
  const tierRadii = [4.42, 5.34, 6.38];
  const tierHeights = [1.46, 2.46, 3.58];
  const th0 = 0.40 * Math.PI;
  const th1 = 1.60 * Math.PI;

  let idx = 0;
  for (let t = 0; t < 3; t++) {
    const pairsOnTier = 24;
    for (let p = 0; p < pairsOnTier; p++) {
      const u = (p + 0.5 + (t % 2) * 0.25) / pairsOnTier;
      const th = th0 + (th1 - th0) * u;
      const rad = tierRadii[t];
      const cx = rad * Math.sin(th);
      const cz = rad * Math.cos(th);
      const cy = tierHeights[t] + 0.04 * Math.sin(p * 1.9 + t);
      const tangentX = Math.cos(th);
      const tangentZ = -Math.sin(th);
      for (const side of [-1, 1]) {
        dummy.position.set(cx + tangentX * side * 0.055, cy, cz + tangentZ * side * 0.055);
        dummy.lookAt(0, 1.25, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.frustumCulled = false;
  return inst;
}

/**
 * Bespoke Sculpted 3D Folded 24K Gold Spectacles (for S10 Bedside Table & S13 Empty Armchair)
 */
function createStopped24KRolex3D() {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: '#e6be44',
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.55,
    transmission: 0.0,
  });
  const dialMat = new THREE.MeshPhysicalMaterial({
    color: '#0a0c12',
    metalness: 0.25,
    roughness: 0.18,
    clearcoat: 0.85,
    transmission: 0.0,
  });
  // Case + fluted 24K bezel lying flat on cushion
  const watchCase = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.012, 32), goldMat);
  watchCase.position.y = 0.008;
  g.add(watchCase);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0045, 14, 36), goldMat);
  bezel.rotation.x = Math.PI * 0.5;
  bezel.position.y = 0.014;
  g.add(bezel);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.002, 32), dialMat);
  dial.position.y = 0.0142;
  g.add(dial);
  // Frozen 24K hands stopped at 03:12
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.0018, 0.0032), goldMat);
  hourHand.position.set(0.007, 0.016, 0.001);
  hourHand.rotation.y = -0.15;
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.0018, 0.0024), goldMat);
  minHand.position.set(0.005, 0.0165, -0.009);
  minHand.rotation.y = 1.05;
  g.add(hourHand, minHand);
  // 24K Jubilee gold bracelet links extending fore & aft along the cushion
  for (const sgn of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const link = new THREE.Mesh(new THREE.BoxGeometry(0.030 - k * 0.0015, 0.0055, 0.014), goldMat);
      link.position.set(0, 0.006 - k * 0.0008, sgn * (0.044 + k * 0.0155));
      link.rotation.x = sgn * (0.06 * k);
      g.add(link);
    }
  }
  return g;
}

function createFolded24KSpectacles3D() {
  const grp = new THREE.Group();
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: '#e6be44',
    metalness: 0.95,
    roughness: 0.16,
    clearcoat: 0.4,
    transmission: 0.0,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: '#dce8f5',
    metalness: 0.08,
    roughness: 0.06,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    transmission: 0.0,
  });

  for (const sx of [-0.036, 0.036]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0028, 10, 28), goldMat);
    rim.rotation.x = -Math.PI * 0.46;
    rim.position.set(sx, 0.006, 0.0);
    grp.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.023, 24), lensMat);
    lens.rotation.x = -Math.PI * 0.46;
    lens.position.set(sx, 0.006, 0.0);
    grp.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.024, 8), goldMat);
  bridge.rotation.z = Math.PI * 0.5;
  bridge.position.set(0.0, 0.007, -0.004);
  grp.add(bridge);

  // Folded temple arms lying neatly behind the rims
  const armA = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.0018, 0.115, 8), goldMat);
  armA.rotation.z = Math.PI * 0.5;
  armA.rotation.y = 0.08;
  armA.position.set(0.0, 0.008, -0.026);
  const armB = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.0018, 0.115, 8), goldMat);
  armB.rotation.z = Math.PI * 0.5;
  armB.rotation.y = -0.08;
  armB.position.set(0.0, 0.011, -0.034);
  grp.add(armA, armB);
  return grp;
}

/**
 * Live 2 AM Clinical Hospital ECG Vital-Signs Waveform Screen (`S10`)
 */
function createLiveEcgScreenMesh() {
  const W = 512;
  const H = 356;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.23), mat);

  function ecgSample(phase) {
    const p = ((phase % 1.0) + 1.0) % 1.0;
    const g = (mu, sig, amp) => amp * Math.exp(-0.5 * ((p - mu) / sig) ** 2);
    return (
      g(0.18, 0.025, 0.16)
      - g(0.27, 0.010, 0.20)
      + g(0.30, 0.012, 0.92)
      - g(0.33, 0.012, 0.32)
      + g(0.48, 0.038, 0.26)
    );
  }

  function update(timeSec) {
    ctx.fillStyle = '#050b09';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(20, 90, 62, 0.28)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    ctx.fillStyle = '#34d399';
    ctx.font = '700 22px monospace';
    ctx.fillText('ICU WARD // 02:14 AM', 18, 34);
    ctx.fillStyle = '#f87171';
    ctx.font = '700 21px monospace';
    ctx.fillText('VISITORS: 0', 342, 34);

    ctx.fillStyle = '#10b981';
    ctx.font = '800 50px monospace';
    ctx.fillText('58', 416, 108);
    ctx.font = '600 18px monospace';
    ctx.fillText('BPM', 424, 130);

    const sweepX = ((timeSec * 0.62) % 1.0) * W;
    ctx.lineWidth = 4.0;
    ctx.strokeStyle = '#34d399';
    ctx.shadowColor = '#10b981';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    for (let x = 16; x < W - 112; x += 3) {
      const distBehind = ((sweepX - x + W) % W) / W;
      if (distBehind < 0.06) continue;
      const val = ecgSample(x / 175.0);
      const yy = 198 - val * 92;
      if (x === 16 || Math.abs(x - sweepX) < 5) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(16, 298);
    ctx.lineTo(W - 24, 298);
    ctx.stroke();
    ctx.fillStyle = '#fca5a5';
    ctx.font = '700 19px monospace';
    ctx.fillText('INCOMING CALLS: 0', 20, 332);

    tex.needsUpdate = true;
  }

  update(0.0);
  return { mesh, update };
}

export async function createAmphitheaterWorldV15(renderer, W, H, voiceLock) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#030304');
  scene.fog = new THREE.FogExp2('#040406', 0.030);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envRT = pmrem.fromScene(envScene, 0.04);
  const envTexture = envRT.texture;
  envScene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  pmrem.dispose();

  const voidDome = createChiaroscuroVoidDome();
  scene.add(voidDome.mesh);

  // =========================================================================
  // 16:1 CARAVAGGIO CHIAROSCURO LIGHTING RIG
  // =========================================================================
  const keyLight = new THREE.DirectionalLight('#ffd7a6', 3.15);
  keyLight.position.set(-1.35, 5.8, 2.45);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 18.5;
  const shBounds = 3.8;
  keyLight.shadow.camera.left = -shBounds;
  keyLight.shadow.camera.right = shBounds;
  keyLight.shadow.camera.top = shBounds;
  keyLight.shadow.camera.bottom = -shBounds;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const snootSpot = new THREE.SpotLight('#ffcf91', 24.0, 14.0, Math.PI * 0.19, 0.62, 1.45);
  snootSpot.position.set(-0.25, 5.85, 0.55);
  snootSpot.target.position.set(0.0, 0.85, 0.0);
  scene.add(snootSpot, snootSpot.target);

  const areaKey = new THREE.RectAreaLight('#ffe3ba', 2.4, 2.0, 2.6);
  areaKey.position.set(1.85, 2.65, 2.65);
  areaKey.lookAt(0, 1.15, 0);
  scene.add(areaKey);

  const rimLight = new THREE.DirectionalLight('#9ec5ff', 1.45);
  rimLight.position.set(2.4, 3.2, -3.8);
  scene.add(rimLight);

  const hemiLight = new THREE.HemisphereLight('#242938', '#080708', 0.22);
  scene.add(hemiLight);

  // Stadium Floodlights (OFF = 0.0 until S09 `f = 494` when they SLAM ON across the empty marble benches!)
  const stadiumFloodLeft = new THREE.PointLight('#dceaff', 0.0, 22.0, 1.35);
  stadiumFloodLeft.position.set(-4.2, 5.2, 1.2);
  const stadiumFloodRight = new THREE.PointLight('#dceaff', 0.0, 22.0, 1.35);
  stadiumFloodRight.position.set(4.2, 5.2, 1.2);
  const stadiumFloodRear = new THREE.DirectionalLight('#e8f1ff', 0.0);
  stadiumFloodRear.position.set(0.0, 6.2, 4.8);
  stadiumFloodRear.target.position.set(0.0, 1.8, -5.5);
  scene.add(stadiumFloodLeft, stadiumFloodRight, stadiumFloodRear, stadiumFloodRear.target);

  const practicalPoint = new THREE.PointLight('#d4af37', 1.0, 5.5, 1.8);
  practicalPoint.position.set(0.82, 1.25, -0.15);
  scene.add(practicalPoint);

  // =========================================================================
  // LOAD BESPOKE AMPHITHEATER GLBs + SHARED V15 PRESTIGE RIGS & PROPS
  // =========================================================================
  const marbleMaps = buildObsidianMarbleMaps();
  const slateMaps = buildWetSlateMaps();
  const walnutNormal = buildWalnutNormal();
  const fabricNormal = buildWovenFabricNormal();

  const [
    amphGlb,
    hourglassGlb,
    shacklesGlb,
    ribcageGlb,
    masksGlb,
    atelierWardGlb,
    janazahGlb,
    stonesGlb,
    scaleClockGlb,
    chairGlb,
    rolexGlb,
    elderChar,
    elderCoatChar,
    groomChar,
    brideChar,
    childChar,
    phantom0,
    phantom1,
    phantom2,
    phantom3,
    phantom4,
    phantom5,
    mourner0,
    mourner1,
    mourner2,
    mourner3,
    physBake,
  ] = await Promise.all([
    loadAmphitheaterGlb(`${AMPH_ASSETS}/amphitheater_coliseum_v15.glb`, {
      ObsidianMarbleFloor: {
        color: '#0b0b0e',
        normalMap: marbleMaps.normalMap,
        roughnessMap: marbleMaps.roughnessMap,
        roughness: 0.24,
        metalness: 0.10,
        clearcoat: 0.45,
        clearcoatRoughness: 0.20,
      },
      ObsidianDaisMarble: {
        color: '#141318',
        normalMap: marbleMaps.normalMap,
        roughness: 0.26,
        metalness: 0.12,
        clearcoat: 0.38,
      },
      Burnished24KBrass: {
        color: '#d4af37',
        metalness: 0.94,
        roughness: 0.20,
        clearcoat: 0.30,
      },
      DarkTribunalMarble: {
        color: '#17161b',
        normalMap: marbleMaps.normalMap,
        roughness: 0.40,
        metalness: 0.08,
      },
      WarmIvoryStoneBench: {
        color: '#dfd4be',
        normalMap: marbleMaps.normalMap,
        roughness: 0.44,
        metalness: 0.04,
      },
      ShadowedMarbleColumns: {
        color: '#1c1a20',
        normalMap: marbleMaps.normalMap,
        roughness: 0.42,
        metalness: 0.08,
      },
    }),
    loadAmphitheaterGlb(`${AMPH_ASSETS}/life_hourglass_v15.glb`, {
      Burnished24KBrass: { color: '#d4af37', metalness: 0.94, roughness: 0.18, clearcoat: 0.35 },
      QuartzGlassShell: {
        color: '#e8eff8',
        metalness: 0.08,
        roughness: 0.08,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        clearcoat: 0.9,
      },
      GoldenHourglassSand: {
        color: '#eab338',
        metalness: 0.32,
        roughness: 0.38,
        emissive: '#8a5a0a',
        emissiveIntensity: 0.25,
      },
    }),
    loadAmphitheaterGlb(`${AMPH_ASSETS}/golden_shackles_altar_v15.glb`, {
      ObsidianDaisMarble: { color: '#111015', normalMap: marbleMaps.normalMap, roughness: 0.26, metalness: 0.12, clearcoat: 0.35 },
      CrimsonVelvetRunner: { color: '#8f141b', normalMap: fabricNormal, roughness: 0.72, sheen: 0.85, sheenColor: '#ff6b78' },
      Shackle24KGold: { color: '#e6be44', metalness: 0.96, roughness: 0.15, clearcoat: 0.40 },
    }),
    loadAmphitheaterGlb(`${AMPH_ASSETS}/anatomical_ribcage_clockwork_v15.glb`, {
      ObsidianDaisMarble: { color: '#121116', normalMap: marbleMaps.normalMap, roughness: 0.28, metalness: 0.12 },
      AlabasterSculptureShell: { color: '#e8dec8', roughness: 0.36, metalness: 0.03, doubleSided: true },
      AnatomicalIvoryBone: { color: '#efe6d2', roughness: 0.38, metalness: 0.05, clearcoat: 0.15 },
    }),
    loadAmphitheaterGlb(`${AMPH_ASSETS}/tribunal_masks_36_v15.glb`, {
      Burnished24KBrass: { color: '#d4af37', metalness: 0.92, roughness: 0.21 },
      IvoryPorcelainMask: { color: '#ece3cf', roughness: 0.18, metalness: 0.06, clearcoat: 0.75, clearcoatRoughness: 0.12 },
      ObsidianPorcelainMask: { color: '#1f1d24', roughness: 0.16, metalness: 0.18, clearcoat: 0.82, clearcoatRoughness: 0.10 },
    }),
    loadAmphitheaterGlb(`${AMPH_ASSETS}/atelier_and_ward_props_v15.glb`, {
      WarmCedarGuitar: { color: '#c4742c', normalMap: walnutNormal, roughness: 0.32, clearcoat: 0.48 },
      Burnished24KBrass: { color: '#d4af37', metalness: 0.92, roughness: 0.20 },
      DarkWalnutWood: { color: '#3b2416', normalMap: walnutNormal, roughness: 0.48 },
      ClinicalChrome: { color: '#dce3ec', metalness: 0.92, roughness: 0.18 },
      ClinicalSalineBag: { color: '#cbe4f5', transparent: true, opacity: 0.16, depthWrite: false, roughness: 0.12 },
      ObsidianDaisMarble: { color: '#15161c', normalMap: marbleMaps.normalMap, roughness: 0.28, metalness: 0.12 },
      ClinicalMonitorBody: { color: '#1f232a', roughness: 0.42, metalness: 0.24 },
    }),
    loadAmphitheaterGlb(`${SHARED_ASSETS}/janazah_kafan_bier_and_roses.glb`, {
      WhiteCottonKafanMat: { color: '#f3efe6', normalMap: fabricNormal, roughness: 0.82, sheen: 0.45, sheenColor: '#ffffff' },
      CrimsonRosePetalMat: { color: '#b81d24', roughness: 0.48, sheen: 0.78, sheenColor: '#ff758f' },
      EmeraldLeafMat: { color: '#163d22', roughness: 0.56 },
      LobanBrassMat: { color: '#d4af37', metalness: 0.90, roughness: 0.22 },
    }),
    loadAmphitheaterGlb(`${SHARED_ASSETS}/burden_stones_and_crowd_silhouettes.glb`, {
      BasaltStoneMat: { color: '#262830', roughness: 0.72, metalness: 0.12 },
    }),
    loadAmphitheaterGlb(`${SHARED_ASSETS}/decades_clockwork_and_scale.glb`, {
      CastIronMat: { color: '#23252c', metalness: 0.76, roughness: 0.38 },
      AntiqueBrassMat: { color: '#d4af37', metalness: 0.90, roughness: 0.24 },
    }),
    loadRawPbrGlb(`${SHARED_ASSETS}/carved_chair_v15.glb`),
    loadRawPbrGlb(`${SHARED_ASSETS}/rolex_movement_v15.glb`),
    loadV15PrestigeDesiActor(RIG_URL, 'elder', { heightM: 1.74, withSpectacles: true }),
    loadV15PrestigeDesiActor(RIG_URL, 'elder', { heightM: 1.74, withShawl: true, withSpectacles: true }),
    loadV15PrestigeDesiActor(RIG_URL, 'groom', { heightM: 1.75, withPuppetCuffs: false }),
    loadV15PrestigeDesiActor(RIG_URL, 'bride', { heightM: 1.62, withPuppetCuffs: false }),
    loadV15PrestigeDesiActor(RIG_URL, 'child', { heightM: 1.44 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.82 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.80 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.83 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.81 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.79 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.82 }),
    loadV15PrestigeDesiActor(RIG_URL, 'mourner', { heightM: 1.72 }),
    loadV15PrestigeDesiActor(RIG_URL, 'mourner', { heightM: 1.70 }),
    loadV15PrestigeDesiActor(RIG_URL, 'mourner', { heightM: 1.73 }),
    loadV15PrestigeDesiActor(RIG_URL, 'mourner', { heightM: 1.69 }),
    loadAmphitheaterPhysics(AMPH_ASSETS),
  ]);

  // Re-upholster `carved_chair_v15.glb` from textured purple damask to W20 Caravaggio Charcoal-Crimson Velvet & Dark Walnut!
  const chairCrimsonVelvet = new THREE.MeshPhysicalMaterial({
    color: '#2c1318',
    normalMap: fabricNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.72,
    metalness: 0.04,
    sheen: 0.80,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color('#9e2028'),
    transmission: 0.0,
  });
  const chairDarkWalnut = new THREE.MeshPhysicalMaterial({
    color: '#23160f',
    normalMap: walnutNormal,
    roughness: 0.42,
    metalness: 0.06,
    clearcoat: 0.25,
    transmission: 0.0,
  });
  let chairMeshIdx = 0;
  chairGlb.scene.traverse((o) => {
    if (o.isMesh) {
      const mName = ((o.material && o.material.name) || o.name || '').toLowerCase();
      const hasTex = !!(o.material && o.material.map);
      if (mName.includes('fabric') || mName.includes('cushion') || mName.includes('seat') || mName.includes('velvet') || (hasTex && chairMeshIdx === 0)) {
        o.material = chairCrimsonVelvet;
      } else {
        o.material = chairDarkWalnut;
      }
      chairMeshIdx++;
    }
  });

  elderChar.label = 'ElderFather';
  elderCoatChar.label = 'ElderFatherRain';
  groomChar.label = 'ShackledGroom';
  brideChar.label = 'CrimsonBride';
  childChar.label = 'SchoolboySon';
  const phantomChars = [phantom0, phantom1, phantom2, phantom3, phantom4, phantom5];
  phantomChars.forEach((c, i) => { c.label = `TribunalJudge_${i}`; });
  const mournerChars = [mourner0, mourner1, mourner2, mourner3];
  mournerChars.forEach((c, i) => { c.label = `JanazahMourner_${i}`; });

  const allCharacters = [
    elderChar, elderCoatChar, groomChar, brideChar, childChar,
    ...phantomChars, ...mournerChars,
  ];
  for (const ch of allCharacters) {
    scene.add(ch.rig);
    ch.rig.visible = false;
  }

  // Stateful 2.2m Brass Life-Hourglass (`sandRemaining` in [0..1])
  const hgRoot = hourglassGlb.scene;
  const hgUpper = hourglassGlb.byName.Hourglass_Upper_Sand;
  const hgLower = hourglassGlb.byName.Hourglass_Lower_Sand;
  const hgStream = hourglassGlb.byName.Hourglass_Stream;
  scene.add(hgRoot);
  hgRoot.visible = false;

  function setHourglassState(sandRemaining, visible = true) {
    hgRoot.visible = visible;
    if (!visible) return;
    const s = THREE.MathUtils.clamp(sandRemaining, 0.0, 1.0);
    if (hgUpper) {
      hgUpper.visible = s > 0.015;
      const us = Math.pow(Math.max(0.001, s), 0.45);
      hgUpper.scale.set(us, Math.max(0.02, s), us);
    }
    if (hgLower) {
      const filled = 1.0 - s;
      hgLower.visible = filled > 0.015;
      const ls = Math.pow(Math.max(0.001, filled), 0.45);
      hgLower.scale.set(ls, Math.max(0.02, filled), ls);
    }
    if (hgStream) {
      hgStream.visible = s > 0.02 && s < 0.995;
    }
  }

  // =========================================================================
  // SET 1: `SET_TRIBUNAL_AMPHITHEATER` (S01, S02, S07, S08, S09, S14)
  // =========================================================================
  const setAmphitheater = new THREE.Group();
  setAmphitheater.add(amphGlb.scene);

  const watchingEyesMesh = buildThousandWatchingEyes();
  setAmphitheater.add(watchingEyesMesh);

  const crimsonSightlines = [
    createInvestigativeTrajectoryRibbon([[-3.4, 2.55, -3.2], [-1.5, 1.85, -1.4], [-0.14, 1.32, 0.02]], { radius: 0.009, color: '#b81d24', headColor: '#ff4d5a' }),
    createInvestigativeTrajectoryRibbon([[3.5, 2.60, -3.1], [1.6, 1.88, -1.35], [0.15, 1.34, 0.02]], { radius: 0.009, color: '#b81d24', headColor: '#ff4d5a' }),
    createInvestigativeTrajectoryRibbon([[-2.1, 3.60, -4.8], [-0.9, 2.25, -2.0], [-0.08, 1.42, 0.0]], { radius: 0.008, color: '#b81d24', headColor: '#d4af37' }),
    createInvestigativeTrajectoryRibbon([[2.2, 3.62, -4.7], [0.95, 2.28, -1.95], [0.09, 1.40, 0.0]], { radius: 0.008, color: '#b81d24', headColor: '#d4af37' }),
    createInvestigativeTrajectoryRibbon([[0.0, 3.70, -5.6], [0.0, 2.35, -2.4], [0.0, 1.48, -0.04]], { radius: 0.008, color: '#d4af37', headColor: '#ffffff' }),
  ];
  for (const r of crimsonSightlines) setAmphitheater.add(r.group);

  const daisSpotlightBeam = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(-0.12, 6.2, 0.15),
    target: new THREE.Vector3(0.0, 0.15, 0.0),
    topWidth: 0.52,
    bottomWidth: 2.15,
    color: '#ffe2b0',
    intensity: 0.24,
  });
  setAmphitheater.add(daisSpotlightBeam.mesh);

  const masksGroup = new THREE.Group();
  masksGroup.position.set(0.0, 0.155, 0.0);
  masksGroup.add(masksGlb.scene);
  const maskMeshes = [];
  const maskMaterials = [];
  for (let i = 0; i < 36; i++) {
    const m = masksGlb.byName[`Mask_${String(i).padStart(2, '0')}`];
    if (m) {
      maskMeshes.push(m);
      if (m.material) maskMaterials.push(m.material);
    }
  }
  const maskFloats = physBake.floats.subarray(
    physBake.meta.masksShatter.offsetFloats,
    physBake.meta.masksShatter.offsetFloats + physBake.meta.masksShatter.frames * physBake.meta.masksShatter.bodyCount * 7
  );

  const splinterCount = 140;
  const splinterInst = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.022, 0),
    new THREE.MeshPhysicalMaterial({ color: '#f5efe2', metalness: 0.15, roughness: 0.14, clearcoat: 0.85, transmission: 0.0 }),
    splinterCount
  );
  const splinterSeeds = [];
  const rngSp = mulberry32(4940);
  for (let i = 0; i < splinterCount; i++) {
    splinterSeeds.push({
      x0: (rngSp() - 0.5) * 1.5,
      y0: 0.55 + rngSp() * 1.85,
      z0: -0.35 + (rngSp() - 0.5) * 0.15,
      vx: (rngSp() - 0.5) * 6.4,
      vy: 1.4 + rngSp() * 3.8,
      vz: 1.2 + rngSp() * 4.5,
      rx: rngSp() * 9.0,
      ry: rngSp() * 9.0,
    });
  }
  masksGroup.add(splinterInst);
  setAmphitheater.add(masksGroup);

  const shatterShockRing = createImpactShockwaveRing({ maxRadius: 6.5, colorHex: '#d4af37' });
  setAmphitheater.add(shatterShockRing.mesh);

  const floodBeamL = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(-4.5, 6.2, -1.2),
    target: new THREE.Vector3(-1.2, 0.5, -4.6),
    topWidth: 0.65,
    bottomWidth: 3.6,
    color: '#dceaff',
    intensity: 0.22,
  });
  const floodBeamR = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(4.5, 6.2, -1.2),
    target: new THREE.Vector3(1.2, 0.5, -4.6),
    topWidth: 0.65,
    bottomWidth: 3.6,
    color: '#dceaff',
    intensity: 0.22,
  });
  setAmphitheater.add(floodBeamL.mesh, floodBeamR.mesh);

  const janazahGroup = new THREE.Group();
  janazahGroup.position.set(0.0, 0.155, 0.08);
  janazahGroup.add(janazahGlb.scene);
  setAmphitheater.add(janazahGroup);

  const oculusFajrBeam = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(0.0, 6.6, -0.05),
    target: new THREE.Vector3(0.0, 0.15, 0.08),
    topWidth: 0.85,
    bottomWidth: 2.35,
    color: '#fff0cc',
    intensity: 0.36,
  });
  setAmphitheater.add(oculusFajrBeam.mesh);

  scene.add(setAmphitheater);

  // =========================================================================
  // SET 2: `SET_SHACKLED_ALTAR_STAGE` (S03 — 24K Golden Shackles)
  // =========================================================================
  const setAltar = new THREE.Group();
  const altarFloor = new THREE.Mesh(
    new THREE.CircleGeometry(8.5, 48),
    new THREE.MeshPhysicalMaterial({
      color: '#09090c',
      normalMap: marbleMaps.normalMap,
      roughness: 0.24,
      metalness: 0.10,
      clearcoat: 0.4,
      transmission: 0.0,
    })
  );
  altarFloor.rotation.x = -Math.PI * 0.5;
  altarFloor.receiveShadow = true;
  setAltar.add(altarFloor);
  setAltar.add(shacklesGlb.scene);

  const shackleLeftPivot = new THREE.Group();
  const shackleRightPivot = new THREE.Group();
  const cuffLA = shacklesGlb.byName.Shackle_Left_CuffA;
  const cuffLB = shacklesGlb.byName.Shackle_Left_CuffB;
  const cuffRA = shacklesGlb.byName.Shackle_Right_CuffA;
  const cuffRB = shacklesGlb.byName.Shackle_Right_CuffB;
  if (cuffLA && cuffLB) shackleLeftPivot.add(cuffLA, cuffLB);
  if (cuffRA && cuffRB) shackleRightPivot.add(cuffRA, cuffRB);
  setAltar.add(shackleLeftPivot, shackleRightPivot);

  const altarSpotBeam = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(0.15, 5.8, 0.25),
    target: new THREE.Vector3(0.0, 0.27, 0.0),
    topWidth: 0.55,
    bottomWidth: 2.45,
    color: '#ffdcb0',
    intensity: 0.24,
  });
  setAltar.add(altarSpotBeam.mesh);
  scene.add(setAltar);

  // =========================================================================
  // SET 3: `SET_PETRIFIED_DREAMS_ATELIER` (S04 Stone Wave & S11 Bills)
  // =========================================================================
  const setAtelier = new THREE.Group();
  const atelierFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshPhysicalMaterial({ color: '#0c0b0e', normalMap: marbleMaps.normalMap, roughness: 0.34, metalness: 0.08, transmission: 0.0 })
  );
  atelierFloor.rotation.x = -Math.PI * 0.5;
  atelierFloor.receiveShadow = true;
  setAtelier.add(atelierFloor);

  const deskGroup = new THREE.Group();
  const walnutMat = new THREE.MeshPhysicalMaterial({ color: '#2b1a10', normalMap: walnutNormal, roughness: 0.38, clearcoat: 0.28, transmission: 0.0 });
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.055, 0.68), walnutMat);
  deskTop.position.set(0.18, 0.71, 0.0);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  deskGroup.add(deskTop);
  for (const [lx, lz] of [[-0.44, -0.28], [0.80, -0.28], [-0.44, 0.28], [0.80, 0.28]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.69, 0.06), walnutMat);
    leg.position.set(lx, 0.345, lz);
    leg.castShadow = true;
    deskGroup.add(leg);
  }
  setAtelier.add(deskGroup);

  const atelierChair = chairGlb.scene.clone(true);
  atelierChair.position.set(0.24, 0.0, -0.60);
  setAtelier.add(atelierChair);

  // S04 Dreams Props (Guitar + Telescope) with Fern Blueprint-to-Stone Petrification Scan Wave!
  const s04DreamsGroup = new THREE.Group();
  const dreamGuitar = atelierWardGlb.byName.Dream_Guitar;
  const dreamTelTube = atelierWardGlb.byName.Dream_Telescope_Tube;
  const dreamTelTripod = atelierWardGlb.byName.Dream_Telescope_Tripod;
  const petrifyScanMaterials = [];

  if (dreamGuitar) {
    dreamGuitar.position.set(-0.56, 0.26, 0.36);
    dreamGuitar.rotation.set(-0.22, 0.42, -0.18);
    s04DreamsGroup.add(dreamGuitar);
    if (dreamGuitar.material) {
      enableBlueprintScanWaveOnMaterial(dreamGuitar.material, {
        scanAxis: new THREE.Vector3(1, 0.35, 0).normalize(),
        scanCoord: -2.0,
        bandWidth: 0.20,
        gridScale: 10.0,
        blueprintBgColor: '#26282e',
        blueprintLineColor: '#94a3b8',
        scanFrontColor: '#b81d24',
        enabled: 1.0,
      });
      petrifyScanMaterials.push(dreamGuitar.material);
    }
  }
  if (dreamTelTube && dreamTelTripod) {
    const telGrp = new THREE.Group();
    telGrp.position.set(0.50, 0.0, 0.32);
    telGrp.rotation.y = -0.55;
    telGrp.add(dreamTelTube, dreamTelTripod);
    s04DreamsGroup.add(telGrp);
    for (const mObj of [dreamTelTube, dreamTelTripod]) {
      if (mObj.material) {
        enableBlueprintScanWaveOnMaterial(mObj.material, {
          scanAxis: new THREE.Vector3(1, 0.35, 0).normalize(),
          scanCoord: -2.0,
          bandWidth: 0.20,
          gridScale: 10.0,
          blueprintBgColor: '#26282e',
          blueprintLineColor: '#94a3b8',
          scanFrontColor: '#b81d24',
          enabled: 1.0,
        });
        petrifyScanMaterials.push(mObj.material);
      }
    }
  }
  setAtelier.add(s04DreamsGroup);

  const s04VerdictCard = createDiegeticEvidenceCard3D({
    widthM: 0.38,
    heightM: 0.48,
    kicker: 'SOCIETY VERDICT // CASE 04',
    headline: 'ART & MUSIC FORBIDDEN',
    highlightPhrase: 'CONFORM TO LOG',
    paperHex: '#e8dec8',
    inkHex: '#141316',
    highlightHex: '#b81d24',
  });
  s04VerdictCard.mesh.position.set(0.24, 0.745, 0.02);
  s04VerdictCard.mesh.rotation.set(-Math.PI * 0.48, 0.0, -0.10);
  setAtelier.add(s04VerdictCard.mesh);

  // S11 Overdue Bills Dossier + Iron Burden Scale + 6 Crashing 240Hz Basalt Boulders!
  const s11BurdenGroup = new THREE.Group();
  const s11BillsDossier = createDiegeticEvidenceCard3D({
    widthM: 0.44,
    heightM: 0.56,
    kicker: 'FINAL OVERDUE NOTICE // 03:12 AM',
    headline: 'TOTAL DEBT: UNPAID',
    highlightPhrase: '0 HELP FROM SOCIETY',
    paperHex: '#e8dec8',
    inkHex: '#141316',
    highlightHex: '#b81d24',
  });
  s11BillsDossier.mesh.position.set(0.32, 0.748, 0.06);
  s11BillsDossier.mesh.rotation.set(-Math.PI * 0.47, 0.0, 0.12);
  s11BurdenGroup.add(s11BillsDossier.mesh);

  const ironScaleMesh = scaleClockGlb.byName.IronBurdenScale;
  if (ironScaleMesh) {
    const scClone = ironScaleMesh.clone(true);
    scClone.position.set(0.30, 0.0, 0.0); // Shifts pan from -0.82 to -0.52 cleanly inside 9:16!
    s11BurdenGroup.add(scClone);
  }
  const stoneMeshes = [];
  for (let i = 0; i < 6; i++) {
    const st = stonesGlb.byName[`BurdenStone_${i}`] || stonesGlb.scene.children[i];
    if (st) {
      const cl = st.clone(true);
      s11BurdenGroup.add(cl);
      stoneMeshes.push(cl);
    }
  }
  const stoneFloats = physBake.floats.subarray(
    physBake.meta.burdenStones.offsetFloats,
    physBake.meta.burdenStones.offsetFloats + physBake.meta.burdenStones.frames * physBake.meta.burdenStones.bodyCount * 7
  );
  setAtelier.add(s11BurdenGroup);
  scene.add(setAtelier);

  // =========================================================================
  // SET 4: `SET_CLOCKWORK_RIBCAGE_CORRIDOR` (S05 Surgical Cutaway & S06 Judges)
  // =========================================================================
  const setCorridor = new THREE.Group();
  const corrFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 22),
    new THREE.MeshPhysicalMaterial({ color: '#09090c', normalMap: marbleMaps.normalMap, roughness: 0.25, metalness: 0.12, clearcoat: 0.35, transmission: 0.0 })
  );
  corrFloor.rotation.x = -Math.PI * 0.5;
  corrFloor.receiveShadow = true;
  setCorridor.add(corrFloor);

  const ribSculptureGrp = new THREE.Group();
  ribSculptureGrp.position.set(0.56, 0.0, -0.95);
  ribSculptureGrp.rotation.y = -0.26;
  ribSculptureGrp.add(ribcageGlb.scene);

  const heartClockworkGrp = new THREE.Group();
  const rolexClone = rolexGlb.scene.clone(true);
  const rBox = new THREE.Box3().setFromObject(rolexClone);
  const rSize = rBox.getSize(new THREE.Vector3());
  const rCenter = rBox.getCenter(new THREE.Vector3());
  const rScale = 0.68 / Math.max(0.01, Math.max(rSize.x, rSize.y, rSize.z));
  rolexClone.scale.setScalar(rScale);
  rolexClone.position.set(-rCenter.x * rScale, -rCenter.y * rScale, -rCenter.z * rScale);
  heartClockworkGrp.add(rolexClone);
  heartClockworkGrp.position.set(0.05, 1.54, 0.06);
  heartClockworkGrp.rotation.set(Math.PI * 0.5, -0.28, 0.0);
  ribSculptureGrp.add(heartClockworkGrp);
  setCorridor.add(ribSculptureGrp);

  const outerShellMesh = ribcageGlb.byName.Outer_Alabaster_Torso_Shell;
  const torsoSliceMat = outerShellMesh ? outerShellMesh.material : null;
  if (torsoSliceMat) {
    enableSurgicalCrossSectionOnMaterial(torsoSliceMat, {
      normal: new THREE.Vector3(0.32, 0.06, 1.0).normalize(),
      constant: 9.0,
      capColor: '#8c161c',
      glowColor: '#ffb703',
      edgeWidth: 0.022,
      enabled: 1.0,
    });
  }

  const s06PodiumsGroup = new THREE.Group();
  const judgeSpots = [
    [-1.45, -0.75, 0.72],
    [-0.92, -1.42, 0.44],
    [-0.32, -1.78, 0.16],
    [0.32, -1.78, -0.16],
    [0.92, -1.42, -0.44],
    [1.45, -0.75, -0.72],
  ];
  const podiumMat = new THREE.MeshPhysicalMaterial({ color: '#141318', normalMap: marbleMaps.normalMap, roughness: 0.30, metalness: 0.12, transmission: 0.0 });
  const s06LaserRibbons = [];
  for (let i = 0; i < 6; i++) {
    const [jx, jz] = judgeSpots[i];
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.42, 20), podiumMat);
    ped.position.set(jx, 0.21, jz);
    ped.castShadow = true;
    ped.receiveShadow = true;
    s06PodiumsGroup.add(ped);

    const laser = createInvestigativeTrajectoryRibbon(
      [
        [jx * 0.72, 1.66, jz * 0.72],
        [jx * 0.36, 1.44, THREE.MathUtils.lerp(jz, 0.32, 0.55)],
        [0.0, 1.24, 0.32],
      ],
      { radius: 0.011, color: '#b81d24', headColor: '#ffb703' }
    );
    s06PodiumsGroup.add(laser.group);
    s06LaserRibbons.push(laser);
  }
  setCorridor.add(s06PodiumsGroup);
  scene.add(setCorridor);

  // =========================================================================
  // SET 5: `SET_ISOLATION_WARD_NIGHT` (S10 — 2 AM ECG + Silent Phone)
  // =========================================================================
  const setWard = new THREE.Group();
  const wardFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshPhysicalMaterial({ color: '#07080b', roughness: 0.32, metalness: 0.10, transmission: 0.0 })
  );
  wardFloor.rotation.x = -Math.PI * 0.5;
  setWard.add(wardFloor);

  const ivStand = atelierWardGlb.byName.Hospital_IV_Stand;
  const ivBag = atelierWardGlb.byName.Hospital_IV_Bag;
  const bedTable = atelierWardGlb.byName.Hospital_Bedside_Table;
  const ecgBody = atelierWardGlb.byName.Hospital_ECG_Monitor_Body;

  if (ivStand) { ivStand.position.set(-0.48, 0.0, -0.24); setWard.add(ivStand); }
  if (ivBag) { ivBag.position.set(-0.48, 0.0, -0.24); setWard.add(ivBag); }
  if (bedTable) { bedTable.position.set(0.0, 0.0, 0.12); setWard.add(bedTable); }

  const ecgScreen = createLiveEcgScreenMesh();
  if (ecgBody) {
    const ecgGrp = new THREE.Group();
    ecgGrp.position.set(0.12, 0.01, -0.04);
    ecgGrp.rotation.y = -0.22;
    ecgGrp.add(ecgBody);
    ecgScreen.mesh.position.set(0.0, 0.88, 0.058);
    ecgGrp.add(ecgScreen.mesh);
    setWard.add(ecgGrp);
  }

  // Unlit silent smartphone + sculpted 24K gold folded spectacles on bedside slate table
  const wardPhoneAnchor = new THREE.Vector3(-0.14, 0.715, 0.24);
  const phoneGrp = new THREE.Group();
  phoneGrp.position.copy(wardPhoneAnchor);
  phoneGrp.rotation.y = 0.22;
  const phoneBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.082, 0.010, 0.168),
    new THREE.MeshPhysicalMaterial({ color: '#181c24', metalness: 0.85, roughness: 0.22, clearcoat: 0.45, envMapIntensity: 0.35, transmission: 0.0 })
  );
  const phoneGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.074, 0.156),
    new THREE.MeshPhysicalMaterial({ color: '#020305', metalness: 0.08, roughness: 0.08, clearcoat: 0.90, envMapIntensity: 0.12, transmission: 0.0 })
  );
  phoneGlass.rotation.x = -Math.PI * 0.5;
  phoneGlass.position.y = 0.0056;
  phoneGrp.add(phoneBody, phoneGlass);
  setWard.add(phoneGrp);

  const specWard = createFolded24KSpectacles3D();
  specWard.position.set(0.08, 0.706, 0.26);
  specWard.rotation.y = -0.35;
  setWard.add(specWard);
  scene.add(setWard);

  // =========================================================================
  // SET 6: `SET_RAIN_CIRCLE_OF_EMPTY_CHAIRS` (S12 Rain Ring & S13 Stopped Rolex)
  // =========================================================================
  const setRainCircle = new THREE.Group();
  const rainSlateFloor = new THREE.Mesh(
    new THREE.CircleGeometry(10.0, 56),
    new THREE.MeshPhysicalMaterial({
      color: '#090a0d',
      normalMap: slateMaps.normalMap,
      roughnessMap: slateMaps.roughnessMap,
      roughness: 0.22,
      metalness: 0.10,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
      transmission: 0.0,
    })
  );
  rainSlateFloor.rotation.x = -Math.PI * 0.5;
  rainSlateFloor.receiveShadow = true;
  setRainCircle.add(rainSlateFloor);

  const ringChairsGroup = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2.0 + 0.22;
    const ch = chairGlb.scene.clone(true);
    const rad = 1.92;
    ch.position.set(Math.sin(ang) * rad, 0.0, Math.cos(ang) * rad);
    ch.rotation.y = ang + Math.PI;
    ringChairsGroup.add(ch);
  }
  setRainCircle.add(ringChairsGroup);

  const rainSpotlightBeam = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(0.0, 6.0, 0.0),
    target: new THREE.Vector3(0.0, 0.0, 0.0),
    topWidth: 0.48,
    bottomWidth: 2.35,
    color: '#ffd9a6',
    intensity: 0.28,
  });
  setRainCircle.add(rainSpotlightBeam.mesh);

  // S13 Center Empty Carved Armchair + Stopped 24K Gold Rolex + Folded 24K Gold Spectacles!
  const s13EmptyChairGroup = new THREE.Group();
  const centerChair = chairGlb.scene.clone(true);
  centerChair.position.set(0.0, 0.0, 0.0);
  centerChair.rotation.y = 0.20;
  s13EmptyChairGroup.add(centerChair);

  const seatSurfaceY = 0.365;
  const stoppedRolex = createStopped24KRolex3D();
  stoppedRolex.scale.setScalar(1.38);
  stoppedRolex.position.set(-0.14, seatSurfaceY, 0.13);
  stoppedRolex.rotation.set(0.14, 0.38, -0.06);
  s13EmptyChairGroup.add(stoppedRolex);

  const specChair = createFolded24KSpectacles3D();
  specChair.scale.setScalar(1.32);
  specChair.position.set(0.11, seatSurfaceY + 0.025, 0.14);
  specChair.rotation.y = -0.28;
  s13EmptyChairGroup.add(specChair);

  setRainCircle.add(s13EmptyChairGroup);
  scene.add(setRainCircle);

  // =========================================================================
  // VOLUMETRIC RAIN, DUST MOTES, CRIMSON PETALS & LOBAN INCENSE WISPS
  // =========================================================================
  const dustField = createCurlNoiseVolumetricField({
    count: 220,
    bounds: [5.5, 4.5, 5.5],
    size: 0.022,
    colorHex: '#ffe3b3',
    opacity: 0.34,
    fallSpeed: 0.08,
  });
  const rainField = createCurlNoiseVolumetricField({
    count: 520,
    bounds: [6.0, 5.2, 6.0],
    size: 0.032,
    colorHex: '#cbd5e1',
    opacity: 0.42,
    fallSpeed: 5.4,
    streakStretch: 7.5,
  });
  const petalField = createCurlNoiseVolumetricField({
    count: 95,
    bounds: [4.2, 4.2, 4.2],
    size: 0.036,
    colorHex: '#b81d24',
    opacity: 0.65,
    fallSpeed: 0.35,
  });
  scene.add(dustField.mesh, rainField.mesh, petalField.mesh);

  const lobanWisps = createThermalSteamWisps({ count: 38, baseColor: '#f3efe6', maxRise: 1.45 });
  scene.add(lobanWisps.mesh);

  const title3D = createDepthOccluded3DTitleGodV2(W, H);
  scene.add(title3D.mesh);

  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if ('transmission' in m) m.transmission = 0.0;
      if ((m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && ((m.metalness ?? 0) >= 0.22 || (m.roughness ?? 1) <= 0.32 || (m.clearcoat ?? 0) >= 0.25)) {
        m.envMap = envTexture;
        m.envMapIntensity = m.envMapIntensity ?? 0.58;
        m.needsUpdate = true;
      }
    }
  });

  const allSets = {
    SET_TRIBUNAL_AMPHITHEATER: setAmphitheater,
    SET_SHACKLED_ALTAR_STAGE: setAltar,
    SET_PETRIFIED_DREAMS_ATELIER: setAtelier,
    SET_CLOCKWORK_RIBCAGE_CORRIDOR: setCorridor,
    SET_ISOLATION_WARD_NIGHT: setWard,
    SET_RAIN_CIRCLE_OF_EMPTY_CHAIRS: setRainCircle,
  };

  const _tmpPos = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();
  const _dummy = new THREE.Object3D();

  // =========================================================================
  // FRAME-DETERMINISTIC SCENE & BIOMECHANICS STATE ACTIVATOR
  // =========================================================================
  function activateSet(setId, { frame, tSec, shotId, camPos }) {
    for (const [k, grp] of Object.entries(allSets)) {
      grp.visible = k === setId;
    }
    for (const ch of allCharacters) {
      ch.rig.visible = false;
    }
    hgRoot.visible = false;

    const isLoopEdge = frame === 0 || frame >= TOTAL_FRAMES - 36;
    const loopReturn = shotId === 'S14'
      ? THREE.MathUtils.smoothstep(frame, TOTAL_FRAMES - 36, TOTAL_FRAMES - 1)
      : 0.0;
    const lifeTime = isLoopEdge ? 0.0 : tSec;
    const lifeBreath = isLoopEdge ? 0.0 : 0.022;

    const isS09Flood = shotId === 'S09' && frame >= physBake.meta.masksShatter.triggerFrame;
    const floodRamp = isS09Flood
      ? THREE.MathUtils.smoothstep(frame, physBake.meta.masksShatter.triggerFrame, physBake.meta.masksShatter.triggerFrame + 5)
      : 0.0;
    stadiumFloodLeft.intensity = 28.0 * floodRamp;
    stadiumFloodRight.intensity = 28.0 * floodRamp;
    stadiumFloodRear.intensity = 2.85 * floodRamp;

    keyLight.color.set('#ffd7a6');
    keyLight.intensity = 3.10;
    keyLight.position.set(-1.35, 5.8, 2.45);
    snootSpot.color.set('#ffcf91');
    snootSpot.intensity = 24.0;
    areaKey.intensity = 2.35;
    rimLight.color.set('#9ec5ff');
    rimLight.intensity = 1.45;
    hemiLight.intensity = 0.22 + floodRamp * 0.55;
    practicalPoint.intensity = 0.0;
    voidDome.mat.uniforms.uOculusStrength.value = 0.18;

    let lobanIntensity = 0.0;

    // -----------------------------------------------------------------------
    // 1. `SET_TRIBUNAL_AMPHITHEATER` (S01, S02, S07, S08, S09, S14)
    // -----------------------------------------------------------------------
    if (setId === 'SET_TRIBUNAL_AMPHITHEATER') {
      const DAIS_Y = 0.155;
      const showMasks = shotId === 'S08' || shotId === 'S09';
      masksGroup.visible = showMasks;
      shatterShockRing.mesh.visible = shotId === 'S09';
      floodBeamL.mesh.visible = isS09Flood;
      floodBeamR.mesh.visible = isS09Flood;
      if (isS09Flood) {
        floodBeamL.update(tSec, 0.26 * floodRamp);
        floodBeamR.update(tSec, 0.26 * floodRamp);
      }

      watchingEyesMesh.visible = (
        shotId === 'S01' ||
        shotId === 'S02' ||
        shotId === 'S07' ||
        (shotId === 'S08' && frame < physBake.meta.masksShatter.triggerFrame) ||
        (shotId === 'S14' && loopReturn > 0.45)
      );

      const showSightlines = shotId === 'S01' || shotId === 'S02' || (shotId === 'S14' && loopReturn > 0.45);
      for (let i = 0; i < crimsonSightlines.length; i++) {
        crimsonSightlines[i].group.visible = showSightlines;
        if (showSightlines) {
          const prog = (frame === 0 || loopReturn > 0.45)
            ? (loopReturn > 0.45 ? THREE.MathUtils.smoothstep(loopReturn, 0.45, 0.96) : 1.0)
            : THREE.MathUtils.clamp(0.45 + (frame - i * 2) / 24.0, 0.45, 1.0);
          crimsonSightlines[i].setProgress(prog, lifeTime);
        }
      }

      if (shotId === 'S02') {
        hgRoot.position.set(-0.78, DAIS_Y, 0.36);
        const drain = THREE.MathUtils.lerp(0.88, 0.80, THREE.MathUtils.clamp((tSec - 1.3) / 2.4, 0, 1));
        setHourglassState(drain, true);
        practicalPoint.color.set('#d4af37');
        practicalPoint.position.set(-0.78, DAIS_Y + 1.1, 0.45);
        practicalPoint.intensity = 1.45;
      }

      if (showMasks) {
        const mMeta = physBake.meta.masksShatter;
        const trigF = mMeta.triggerFrame;
        const fissureGlow = shotId === 'S08'
          ? THREE.MathUtils.smoothstep(frame, 435, trigF - 1)
          : Math.max(0.0, 1.0 - (frame - trigF) / 18.0);
        for (const mm of maskMaterials) {
          mm.emissive.set('#b81d24');
          mm.emissiveIntensity = fissureGlow * 0.85;
        }

        const rawLocalF = frame - mMeta.startFrame;
        let sampleLocalF = rawLocalF;
        if (frame >= trigF) {
          const post = frame - trigF;
          sampleLocalF = (trigF - mMeta.startFrame) + post * 0.42;
        }
        sampleLocalF = THREE.MathUtils.clamp(sampleLocalF, 0, mMeta.frames - 1.001);

        for (let i = 0; i < maskMeshes.length; i++) {
          sampleSubframeRigidBody(_tmpPos, _tmpQuat, sampleLocalF, i, 7, mMeta.bodyCount, mMeta.frames, maskFloats);
          maskMeshes[i].position.copy(_tmpPos);
          maskMeshes[i].quaternion.copy(_tmpQuat);
        }

        splinterInst.visible = frame >= trigF;
        if (splinterInst.visible) {
          const dtS = ((frame - trigF) * 0.42) / FPS;
          for (let i = 0; i < splinterCount; i++) {
            const sp = splinterSeeds[i];
            _dummy.position.set(
              sp.x0 + sp.vx * dtS,
              Math.max(0.04, sp.y0 + sp.vy * dtS - 4.9 * dtS * dtS),
              sp.z0 + sp.vz * dtS
            );
            _dummy.rotation.set(sp.rx * dtS, sp.ry * dtS, (sp.rx + sp.ry) * 0.5 * dtS);
            _dummy.updateMatrix();
            splinterInst.setMatrixAt(i, _dummy.matrix);
          }
          splinterInst.instanceMatrix.needsUpdate = true;
        }

        if (shotId === 'S09' && frame >= trigF && frame < trigF + 50) {
          shatterShockRing.trigger({
            x: 0.0,
            y: DAIS_Y + 0.02,
            z: -0.25,
            size: 6.2,
            progress: (frame - trigF) / 48.0,
            colorHex: '#d4af37',
          });
        } else {
          shatterShockRing.trigger({ progress: -1 });
        }
      }

      janazahGroup.visible = shotId === 'S14' && loopReturn < 0.52;
      oculusFajrBeam.mesh.visible = shotId === 'S14' && loopReturn < 0.58;
      daisSpotlightBeam.mesh.visible = shotId !== 'S14' || loopReturn > 0.38;

      if (shotId === 'S14') {
        const fajrWeight = 1.0 - THREE.MathUtils.smoothstep(loopReturn, 0.25, 0.65);
        keyLight.color.lerpColors(new THREE.Color('#ffd7a6'), new THREE.Color('#fff3d6'), fajrWeight);
        snootSpot.color.lerpColors(new THREE.Color('#ffcf91'), new THREE.Color('#fff5dc'), fajrWeight);
        voidDome.mat.uniforms.uOculusStrength.value = THREE.MathUtils.lerp(0.18, 0.65, fajrWeight);

        if (oculusFajrBeam.mesh.visible) {
          oculusFajrBeam.update(tSec, 0.36 * fajrWeight);
        }
        if (daisSpotlightBeam.mesh.visible) {
          daisSpotlightBeam.update(lifeTime, 0.24 * THREE.MathUtils.smoothstep(loopReturn, 0.38, 1.0));
        }

        if (loopReturn < 0.52) {
          lobanIntensity = (1.0 - loopReturn / 0.52) * 0.88;
          const mSpots = [
            [-1.72, -0.88, 0.42],
            [-0.78, -1.68, 0.18],
            [0.78, -1.68, -0.18],
            [1.72, -0.88, -0.42],
          ];
          for (let i = 0; i < 4; i++) {
            const mc = mournerChars[i];
            mc.rig.visible = true;
            mc.currentPoseMode = 'standing';
            mc.currentFloorY = 0.0;
            poseCharacterStandingIK(mc, {
              standPosWorld: new THREE.Vector3(mSpots[i][0], 0.0, mSpots[i][1]),
              floorY: 0.0,
              facingYaw: mSpots[i][2],
              spineLean: 0.16,
              timeSec: tSec,
              phaseOffset: i * 1.1,
              breathAmp: 0.014,
              claspedHands: true,
              gazeTargetWorld: new THREE.Vector3(0.0, 0.55, 0.08),
            });
          }
        } else {
          // Exact Canonical Frame 0 Living Elder on Judgment Dais!
          elderChar.rig.visible = true;
          elderChar.currentPoseMode = 'standing';
          elderChar.currentFloorY = DAIS_Y;
          poseCharacterStandingIK(elderChar, {
            standPosWorld: new THREE.Vector3(0.0, DAIS_Y, 0.0),
            floorY: DAIS_Y,
            facingYaw: 0.0,
            spineLean: 0.05,
            timeSec: 0.0,
            breathAmp: 0.0,
            claspedHands: true,
            gazeTargetWorld: new THREE.Vector3(0.12, 1.56, 3.20),
          });
        }
      } else {
        daisSpotlightBeam.update(lifeTime, shotId === 'S09' ? 0.16 : 0.24);
        elderChar.rig.visible = true;
        elderChar.currentPoseMode = 'standing';
        elderChar.currentFloorY = DAIS_Y;

        let standX = 0.0;
        let standZ = 0.0;
        let yaw = 0.0;
        let gaze = new THREE.Vector3(0.12, 1.56, 3.20);

        if (shotId === 'S02') {
          standX = 0.18;
          yaw = -0.22;
          gaze.set(-0.65, 1.38, 1.85);
        } else if (shotId === 'S07') {
          standX = 0.0;
          standZ = 0.0;
          yaw = 0.06;
          gaze.set(camPos.x, camPos.y - 0.02, camPos.z);
        } else if (shotId === 'S08' || shotId === 'S09') {
          standX = 0.68;
          standZ = 0.82;
          yaw = Math.PI * 0.86;
          gaze.set(0.0, 1.55, -0.35);
        }

        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(standX, DAIS_Y, standZ),
          floorY: DAIS_Y,
          facingYaw: yaw,
          spineLean: 0.05,
          timeSec: lifeTime,
          breathAmp: lifeBreath,
          claspedHands: true,
          gazeTargetWorld: gaze,
        });
      }
    }

    // -----------------------------------------------------------------------
    // 2. `SET_SHACKLED_ALTAR_STAGE` (S03 — 24K Gold Wrist Shackles Slam)
    // -----------------------------------------------------------------------
    if (setId === 'SET_SHACKLED_ALTAR_STAGE') {
      const ALTAR_Y = 0.268;
      altarSpotBeam.update(tSec, 0.25);
      practicalPoint.color.set('#e6be44');
      practicalPoint.position.set(-0.32, 1.45, 0.48);
      practicalPoint.intensity = 1.45;

      const lockElapsed = Math.max(0.0, tSec - 4.00);
      const springLock = tSec >= 4.00
        ? evalAnalyticSpring(lockElapsed, { stiffness: 260, damping: 18 })
        : 0.0;
      const pullDown = 0.045 * THREE.MathUtils.clamp(springLock, 0.0, 1.15);

      groomChar.rig.visible = true;
      groomChar.currentPoseMode = 'standing';
      groomChar.currentFloorY = ALTAR_Y;
      // Facing +Z (0.0): +X is Groom's LEFT (-0.14), -X is Groom's RIGHT (-0.50) — cleanly inside 9:16!
      const groomLeftTarget = new THREE.Vector3(-0.14, 1.38 - pullDown, 0.16);
      const groomRightTarget = new THREE.Vector3(-0.50, 1.38 - pullDown, 0.16);
      poseCharacterStandingIK(groomChar, {
        standPosWorld: new THREE.Vector3(-0.32, ALTAR_Y, -0.06),
        floorY: ALTAR_Y,
        facingYaw: 0.04,
        spineLean: 0.06 + 0.04 * THREE.MathUtils.clamp(springLock, 0, 1),
        timeSec: tSec,
        leftHandWorld: groomLeftTarget,
        rightHandWorld: groomRightTarget,
        gazeTargetWorld: new THREE.Vector3(-0.18, 1.48, 2.8),
      });

      brideChar.rig.visible = true;
      brideChar.currentPoseMode = 'standing';
      brideChar.currentFloorY = ALTAR_Y;
      poseCharacterStandingIK(brideChar, {
        standPosWorld: new THREE.Vector3(0.36, ALTAR_Y, -0.08),
        floorY: ALTAR_Y,
        facingYaw: -0.08,
        spineLean: 0.07,
        timeSec: tSec,
        phaseOffset: 1.1,
        claspedHands: true,
        gazeTargetWorld: new THREE.Vector3(0.16, 1.42, 2.6),
      });

      scene.updateMatrixWorld(true);
      const wL = groomChar.actor.bones.LeftHand.getWorldPosition(new THREE.Vector3());
      const wR = groomChar.actor.bones.RightHand.getWorldPosition(new THREE.Vector3());
      shackleLeftPivot.position.copy(wL);
      shackleRightPivot.position.copy(wR);
      const openGap = Math.max(0.0, 1.0 - springLock) * 0.075;
      const openAng = Math.max(0.0, 1.0 - springLock) * 0.55;
      if (cuffLA && cuffLB) {
        cuffLA.position.set(0, 0, openGap);
        cuffLB.position.set(0, 0, -openGap);
        cuffLA.rotation.set(-openAng, 0, 0);
        cuffLB.rotation.set(openAng, 0, 0);
      }
      if (cuffRA && cuffRB) {
        cuffRA.position.set(0, 0, openGap);
        cuffRB.position.set(0, 0, -openGap);
        cuffRA.rotation.set(-openAng, 0, 0);
        cuffRB.rotation.set(openAng, 0, 0);
      }
    }

    // -----------------------------------------------------------------------
    // 3. `SET_PETRIFIED_DREAMS_ATELIER` (S04 Stone Petrification & S11 Bills)
    // -----------------------------------------------------------------------
    if (setId === 'SET_PETRIFIED_DREAMS_ATELIER') {
      const isS11 = shotId === 'S11';
      s04DreamsGroup.visible = !isS11;
      s04VerdictCard.mesh.visible = !isS11;
      s11BurdenGroup.visible = isS11;
      childChar.rig.visible = !isS11;
      elderChar.rig.visible = true;

      if (!isS11) {
        const scanU = THREE.MathUtils.clamp((tSec - 5.20) / 0.92, 0.0, 1.0);
        const scanCoord = THREE.MathUtils.lerp(1.15, -1.15, scanU);
        for (const m of petrifyScanMaterials) {
          updateBlueprintScanWave(m, scanCoord, true);
        }
        s04VerdictCard.setHighlightProgress(THREE.MathUtils.clamp((tSec - 5.25) / 0.72, 0.0, 1.0));

        childChar.currentPoseMode = 'seated';
        childChar.currentFloorY = 0.0;
        poseCharacterSeatedIK(childChar, {
          seatPosWorld: new THREE.Vector3(0.24, 0.0, -0.60),
          seatHeightY: 0.47,
          floorY: 0.0,
          facingYaw: -0.06,
          seatFrontOffset: 0.28,
          stanceHalfWidth: 0.11,
          spineLean: 0.10,
          timeSec: tSec,
          leftHandWorld: new THREE.Vector3(0.36, 0.77, -0.18),
          rightHandWorld: new THREE.Vector3(0.12, 0.77, -0.18),
          gazeTargetWorld: new THREE.Vector3(0.24, 0.73, 0.08),
        });

        elderChar.currentPoseMode = 'standing';
        elderChar.currentFloorY = 0.0;
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(-0.46, 0.0, -0.52),
          floorY: 0.0,
          facingYaw: 0.28,
          spineLean: 0.10,
          timeSec: tSec,
          leftHandWorld: new THREE.Vector3(0.06, 0.98, -0.52),
          gazeTargetWorld: new THREE.Vector3(0.22, 0.92, -0.48),
        });
      } else {
        s11BillsDossier.setHighlightProgress(THREE.MathUtils.clamp((tSec - 20.55) / 1.15, 0.0, 1.0));
        practicalPoint.color.set('#ffdcb0');
        practicalPoint.position.set(0.32, 1.22, 0.28);
        practicalPoint.intensity = 0.85;

        elderChar.currentPoseMode = 'seated';
        elderChar.currentFloorY = 0.0;
        poseCharacterSeatedIK(elderChar, {
          seatPosWorld: new THREE.Vector3(0.24, 0.0, -0.60),
          seatHeightY: 0.46,
          floorY: 0.0,
          facingYaw: 0.0,
          seatFrontOffset: 0.36,
          stanceHalfWidth: 0.14,
          spineLean: 0.30,
          timeSec: tSec,
          breathAmp: 0.030,
          leftHandWorld: new THREE.Vector3(0.37, 1.08, -0.28),
          rightHandWorld: new THREE.Vector3(0.11, 1.08, -0.28),
          gazeTargetWorld: new THREE.Vector3(0.24, 0.74, 0.02),
        });

        const stMeta = physBake.meta.burdenStones;
        const localF = THREE.MathUtils.clamp(frame - stMeta.startFrame, 0, stMeta.frames - 1.001);
        for (let i = 0; i < stoneMeshes.length; i++) {
          sampleSubframeRigidBody(_tmpPos, _tmpQuat, localF, i, 7, stMeta.bodyCount, stMeta.frames, stoneFloats);
          stoneMeshes[i].position.set(_tmpPos.x + 0.30, _tmpPos.y, _tmpPos.z);
          stoneMeshes[i].quaternion.copy(_tmpQuat);
        }
      }
    }

    // -----------------------------------------------------------------------
    // 4. `SET_CLOCKWORK_RIBCAGE_CORRIDOR` (S05 Surgical Heart & S06 6 Judges)
    // -----------------------------------------------------------------------
    if (setId === 'SET_CLOCKWORK_RIBCAGE_CORRIDOR') {
      const isS06 = shotId === 'S06';
      s06PodiumsGroup.visible = isS06;
      ribSculptureGrp.visible = !isS06;

      heartClockworkGrp.rotation.z = tSec * 2.4;
      if (!isS06) {
        practicalPoint.color.set('#ffb703');
        practicalPoint.position.set(0.56, 1.56, -0.62);
        practicalPoint.intensity = 1.05;
      }

      if (torsoSliceMat && !isS06) {
        const sliceU = THREE.MathUtils.clamp((tSec - 6.30) / 1.15, 0.0, 1.0);
        const sliceC = THREE.MathUtils.lerp(-0.28, -0.72, sliceU);
        updateSurgicalCrossSection(torsoSliceMat, { constant: sliceC, enabled: true });
      }

      elderChar.rig.visible = true;
      elderChar.currentPoseMode = 'standing';
      elderChar.currentFloorY = 0.0;

      if (!isS06) {
        hgRoot.position.set(-0.92, 0.0, -0.75);
        setHourglassState(0.48, true);

        const zWalk = THREE.MathUtils.lerp(-0.42, 0.42, THREE.MathUtils.clamp((tSec - 6.267) / 1.93, 0, 1));
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(-0.26, 0.0, zWalk),
          floorY: 0.0,
          facingYaw: 0.06,
          walkPhase: tSec * 4.2,
          strideLength: 0.22,
          spineLean: 0.11,
          timeSec: tSec,
          gazeTargetWorld: new THREE.Vector3(-0.12, 1.34, zWalk + 2.2),
        });
      } else {
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(0.0, 0.0, 0.32),
          floorY: 0.0,
          facingYaw: 0.0,
          spineLean: 0.24,
          timeSec: tSec,
          claspedHands: true,
          gazeTargetWorld: new THREE.Vector3(0.0, 0.72, 1.45),
        });

        for (let i = 0; i < 6; i++) {
          const ph = phantomChars[i];
          const [jx, jz, jYaw] = judgeSpots[i];
          ph.rig.visible = true;
          ph.currentPoseMode = 'standing';
          ph.currentFloorY = 0.42;
          const pointHand = new THREE.Vector3(
            THREE.MathUtils.lerp(jx, 0.0, 0.46),
            1.68,
            THREE.MathUtils.lerp(jz, 0.32, 0.46)
          );
          poseCharacterStandingIK(ph, {
            standPosWorld: new THREE.Vector3(jx, 0.42, jz),
            floorY: 0.42,
            facingYaw: jYaw,
            spineLean: 0.05,
            timeSec: tSec,
            phaseOffset: i * 0.7,
            leftHandWorld: i < 3 ? pointHand : null,
            rightHandWorld: i >= 3 ? pointHand : null,
            gazeTargetWorld: new THREE.Vector3(0.0, 1.28, 0.32),
          });

          const lp = THREE.MathUtils.clamp((tSec - 8.26 - i * 0.10) / 0.65, 0.0, 1.0);
          s06LaserRibbons[i].setProgress(lp, tSec * 1.4);
        }
      }
    }

    // -----------------------------------------------------------------------
    // 5. `SET_ISOLATION_WARD_NIGHT` (S10 — 2 AM ECG + Silent Phone)
    // -----------------------------------------------------------------------
    if (setId === 'SET_ISOLATION_WARD_NIGHT') {
      keyLight.color.set('#9ec5ff');
      keyLight.intensity = 1.65;
      snootSpot.color.set('#b8d4ff');
      snootSpot.intensity = 12.0;
      practicalPoint.color.set('#10b981');
      practicalPoint.position.set(0.12, 0.92, 0.18);
      practicalPoint.intensity = 1.35;
      ecgScreen.update(tSec);
    }

    // -----------------------------------------------------------------------
    // 6. `SET_RAIN_CIRCLE_OF_EMPTY_CHAIRS` (S12 Rain Ring & S13 Stopped Rolex)
    // -----------------------------------------------------------------------
    if (setId === 'SET_RAIN_CIRCLE_OF_EMPTY_CHAIRS') {
      const isS13 = shotId === 'S13';
      ringChairsGroup.visible = !isS13;
      s13EmptyChairGroup.visible = isS13;
      rainSpotlightBeam.mesh.visible = true;
      rainSpotlightBeam.update(tSec, isS13 ? 0.22 : 0.30);

      if (!isS13) {
        elderCoatChar.rig.visible = true;
        elderCoatChar.currentPoseMode = 'standing';
        elderCoatChar.currentFloorY = 0.0;
        poseCharacterStandingIK(elderCoatChar, {
          standPosWorld: new THREE.Vector3(0.0, 0.0, 0.0),
          floorY: 0.0,
          facingYaw: 0.0,
          spineLean: 0.12,
          timeSec: tSec,
          breathAmp: 0.026,
          claspedHands: true,
          gazeTargetWorld: new THREE.Vector3(-0.18, 1.38, 2.8),
        });
      } else {
        practicalPoint.color.set('#ffdca8');
        practicalPoint.position.set(0.0, 0.82, 0.34);
        practicalPoint.intensity = 1.15;
        hgRoot.position.set(0.74, 0.0, -0.18);
        setHourglassState(0.0, true);

        const s13Mourners = [
          [-0.64, -1.62, 0.22],
          [0.52, -1.72, -0.18],
        ];
        for (let i = 0; i < 2; i++) {
          const mc = mournerChars[i];
          mc.rig.visible = true;
          mc.currentPoseMode = 'standing';
          mc.currentFloorY = 0.0;
          poseCharacterStandingIK(mc, {
            standPosWorld: new THREE.Vector3(s13Mourners[i][0], 0.0, s13Mourners[i][1]),
            floorY: 0.0,
            facingYaw: s13Mourners[i][2],
            spineLean: 0.16,
            timeSec: tSec,
            phaseOffset: i * 1.3,
            breathAmp: 0.015,
            claspedHands: true,
            gazeTargetWorld: new THREE.Vector3(0.0, 0.55, 0.0),
          });
        }
      }
    }

    const showRain = setId === 'SET_RAIN_CIRCLE_OF_EMPTY_CHAIRS' && shotId === 'S12';
    const showPetals = shotId === 'S14' && loopReturn < 0.48;
    rainField.mesh.visible = showRain;
    petalField.mesh.visible = showPetals;
    dustField.mesh.visible = !showRain;

    if (showRain) rainField.update(tSec, camPos);
    if (showPetals) petalField.update(tSec, camPos);
    dustField.update(lifeTime, camPos);
    lobanWisps.update(new THREE.Vector3(0.68, 0.62, 0.46), camPos, tSec, lobanIntensity);
  }

  function auditVisibleCharacters(shotId = '') {
    scene.updateMatrixWorld(true);
    const reports = [];
    for (const ch of allCharacters) {
      const parentVisible = !ch.rig.parent || ch.rig.parent.visible;
      if (!ch.rig.visible || !parentVisible) continue;
      const rep = auditActorBiomechanicsWorld(
        ch,
        ch.currentPoseMode || 'standing',
        ch.currentFloorY ?? 0.0
      );
      reports.push({
        shotId,
        character: ch.label,
        preset: ch.preset,
        ...rep,
      });
    }
    return reports;
  }

  function updateShadowPass(focusPoint) {
    if (focusPoint) {
      keyLight.target.position.copy(focusPoint);
      keyLight.target.updateMatrixWorld(true);
    }
  }

  return {
    scene,
    title3D,
    activateSet,
    updateShadowPass,
    auditVisibleCharacters,
    wardPhoneAnchor,
  };
}
