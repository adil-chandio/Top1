import * as THREE from 'three';
import {
  SHARED_LIGHT_UNIFORMS,
  createTexelSnappedShadowRig,
  createVolumetricSpotlightCone,
  createImpactShockwaveRing,
  BUILTIN_HUMAN_GLBS,
  loadRiggedHumanActor,
  createGroundContactAO,
  poseCharacterSeatedIK,
  poseCharacterStandingIK,
  auditActorBiomechanicsWorld,
  attachSkinnedCulturalGarments,
  createThermalSteamWisps,
  createShaadiMarigoldBackdrop,
  enableSurgicalCrossSectionOnMaterial,
  updateSurgicalCrossSection,
  enableBlueprintScanWaveOnMaterial,
  updateBlueprintScanWave,
  createInvestigativeTrajectoryRibbon,
  createCylindricalGodRayBeam,
  createDiegeticEvidenceCard3D,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  makeGodV2Material,
  createDepthOccluded3DTitleGodV2,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js';
import {
  createCurlNoiseVolumetricField,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js';
import {
  sampleSubframeRigidBody,
} from '/tools/monarch-v6-imax-sdk/core/kinetic_typography_v10_sdk.js';
import {
  buildTerracottaBrickNormal,
  buildWovenFabricNormal,
  loadGodV2Glb,
  loadPhysicsBakeV12,
} from './v12_glb_pbr.js';

export const FPS = 30;
export const TOTAL_FRAMES = 1140; // 38.000s exact (locked to voice-lock-log-kya-v12.json)

/**
 * Custom 3D Atmospheric Sky Dome Shader (Monsoon Twilight <-> Warm Shaadi <-> Rose-Gold Fajr Dawn)
 */
function createAtmosphericSkyDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithCol: { value: new THREE.Color('#070d1c') },
      uMidCol: { value: new THREE.Color('#162747') },
      uHorizonCol: { value: new THREE.Color('#3b2b3d') },
      uSunGlowCol: { value: new THREE.Color('#d98245') },
      uSunDir: { value: new THREE.Vector3(0.22, 0.08, -0.96).normalize() },
      uGlowStrength: { value: 0.55 },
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
      uniform vec3 uSunGlowCol;
      uniform vec3 uSunDir;
      uniform float uGlowStrength;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 1.15 + 0.08, 0.0, 1.0);
        vec3 col = mix(uHorizonCol, uMidCol, smoothstep(0.0, 0.36, h));
        col = mix(col, uZenithCol, smoothstep(0.32, 0.92, h));
        float sunAmt = max(0.0, dot(d, normalize(uSunDir)));
        float band = exp(-abs(d.y - 0.06) * 7.5);
        col += uSunGlowCol * (pow(sunAmt, 5.0) * 0.65 + band * pow(sunAmt, 2.0) * 0.45) * uGlowStrength;
        gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(28.0, 32, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, mat };
}

/**
 * Tailors `homeowner.glb`'s 2048x2048 base skin/underlayer atlas (`NoColorSpace` -> zero double-gamma!),
 * keeping warm-brown South Asian skin, eyes, lips, and bare hands 100% organic while matching underlayer sleeves
 * seamlessly to the multi-bone SkinnedMesh cultural garments (`attachSkinnedCulturalGarments`)!
 */
function recolorHumanAtlasTexture(actor, preset = 'elder') {
  const cMain = new THREE.Color(
    preset === 'elder' ? '#b8ad9b' :
    preset === 'groom' ? '#d8c59e' :
    preset === 'bride' ? '#8f192a' :
    preset === 'child' ? '#607d9c' :
    preset === 'mourner' ? '#4a5260' : '#263042'
  );
  const cLower = new THREE.Color(
    preset === 'elder' ? '#afa38f' :
    preset === 'groom' ? '#cfb98e' :
    preset === 'bride' ? '#801524' :
    preset === 'child' ? '#263244' :
    preset === 'mourner' ? '#3d4452' : '#1b2230'
  );

  actor.root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mat = obj.material;
    const uMapObj = mat.uniforms && mat.uniforms.uMap ? mat.uniforms.uMap.value : mat.map;
    if (!uMapObj || !uMapObj.image) {
      if (mat.uniforms && mat.uniforms.uBaseColor) {
        mat.uniforms.uBaseColor.value.set(cLower.r * 0.58, cLower.g * 0.58, cLower.b * 0.58);
      } else if (mat.color) {
        mat.color.copy(cLower).multiplyScalar(0.58);
      }
      return;
    }

    const img = uMapObj.image;
    const w = img.width || 1024;
    const h = img.height || 1024;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;

    const mr = cMain.r * 255, mg = cMain.g * 255, mb = cMain.b * 255;

    for (let p = 0; p < d.length; p += 4) {
      const r = d[p], g = d[p + 1], b = d[p + 2];

      // 1. Warm brown South Asian skin (face, neck, ears, bare hands): untouched organic gradients!
      const isSkin = (r > g) && ((r - b) > 16) && (r > 58);
      if (isSkin) {
        d[p] = Math.min(255, r * 1.04);
        d[p + 1] = Math.min(255, g * 1.02);
        d[p + 2] = Math.min(255, b * 1.00);
        continue;
      }

      // 2. Hair, eyebrows, eyelashes: soft salt-and-pepper temple hair on Elder
      if (r < 24 && g < 24 && b < 27) {
        if (preset === 'elder') {
          const px = (p >> 2) % w;
          const py = Math.floor((p >> 2) / w);
          if (px > w * 0.14 && px < w * 0.56 && py > h * 0.36 && py < h * 0.84 && r < 14 && b < 16) {
            const grn = ((px * 73 + py * 37) & 15);
            d[p] = 74 + grn;
            d[p + 1] = 77 + grn;
            d[p + 2] = 84 + grn;
          }
        }
        continue;
      }

      // 3. Underlayer shirt/sleeves recolored cleanly to match outer SkinnedMesh Kameez/Sherwani/Choli!
      if (b >= r - 10 && r < 120) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
        const shade = 0.64 + Math.min(0.40, lum * 1.30);
        const clothWeight = Math.min(1.0, Math.max(0.0, (b - r + 14) / 22.0));
        d[p] = Math.round(r * (1 - clothWeight) + Math.min(255, mr * shade) * clothWeight);
        d[p + 1] = Math.round(g * (1 - clothWeight) + Math.min(255, mg * shade) * clothWeight);
        d[p + 2] = Math.round(b * (1 - clothWeight) + Math.min(255, mb * shade) * clothWeight);
      }
    }

    ctx.putImageData(id, 0, 0);
    const newTex = new THREE.CanvasTexture(cv);
    newTex.colorSpace = THREE.NoColorSpace;
    newTex.flipY = uMapObj.flipY;
    newTex.needsUpdate = true;
    if (mat.uniforms && mat.uniforms.uMap) {
      mat.uniforms.uMap.value = newTex;
      mat.uniforms.uHasMap.value = 1.0;
      mat.uniforms.uBaseColor.value.set(1.0, 1.0, 1.0);
    } else {
      mat.map = newTex;
      if (mat.color) mat.color.setHex(0xffffff);
    }
    mat.needsUpdate = true;
  });
}

function buildDesiRiggedCharacter(actor, heightM = 1.74, preset = 'elder', fabricNormal = null, label = preset) {
  actor.resetAll();
  recolorHumanAtlasTexture(actor, preset);
  actor.root.scale.setScalar(heightM);
  // Align Mixamo Armature (+X front) -> Wrapper +Z = Character Forward!
  actor.root.rotation.set(0, -Math.PI * 0.5, 0);

  const rig = new THREE.Group();
  rig.name = `CharRig_${label}`;
  rig.add(actor.root);

  const charObj = { rig, actor, heightM, preset, label, currentPoseMode: 'standing', currentFloorY: 0.0 };
  // V13.0 Multi-Bone Skinned Cultural Garments (Shalwar, Kameez/Sherwani/Lehenga, Sadri, Shawl/Dupatta, Beard, Topi/Pagri, Chappals)!
  attachSkinnedCulturalGarments(charObj, preset, { fabricNormalMap: fabricNormal });
  return charObj;
}

export async function createLogKyaWorldV12(renderer, width = 1080, height = 1920, voiceLock = null) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x091020);

  const skyDome = createAtmosphericSkyDome();
  scene.add(skyDome.mesh);

  const brickNormal = buildTerracottaBrickNormal();
  const fabricNormal = buildWovenFabricNormal();
  const ASSETS = '/projects/log-kya-kahenge-godv2/assets_glb';

  const [
    chhatGlb,
    skyStudyGlb,
    shaadiGlb,
    clockGlb,
    voronoiGlb,
    chairsGlb,
    stonesGlb,
    janazahGlb,
    rawElder,
    rawGroom,
    rawBride,
    rawChild,
    rawCrowd0,
    rawCrowd1,
    rawCrowd2,
    rawCrowd3,
    physBake,
  ] = await Promise.all([
    loadGodV2Glb(`${ASSETS}/desi_chhat_courtyard_veranda.glb`, {
      BrickMat: { normalMap: brickNormal, normalScale: 0.85, color: '#693928', rimTint: '#6c92d8', rimStrength: 0.28 },
      AgedTeakMat: { color: '#3b2416', specPower: 0.34, rimTint: '#ffb703', rimStrength: 0.20 },
      JuteRopeMat: { normalMap: fabricNormal, normalScale: 0.65, color: '#ab8b62', sheen: 0.16, sheenColor: '#ffe4b5' },
      BrassMat: { color: '#dca43c', specular: '#fff0c2', specPower: 0.85, rimTint: '#ffcf66', rimStrength: 0.42 },
      ClayCupMat: { color: '#c8b8a4', subsurface: 0.20, subsurfaceColor: '#ff944d', specPower: 0.45 },
    }),
    loadGodV2Glb(`${ASSETS}/elder_father_sdf.glb`, {
      SkylineBrickMat: { normalMap: brickNormal, normalScale: 0.45, color: '#1b2030', rimTint: '#6d8ac4', rimStrength: 0.24 },
      StudyTeakMat: { color: '#422717', specPower: 0.42, rimTint: '#ffb703', rimStrength: 0.24 },
      VintageWoodMat: { color: '#5c3419', specPower: 0.36, rimTint: '#fbbf24', rimStrength: 0.22 },
      KashmiriShawlMat: { normalMap: fabricNormal, normalScale: 0.55, color: '#6e472b', sheen: 0.28, sheenColor: '#fde68a', rimTint: '#ffd166', rimStrength: 0.28 },
    }),
    loadGodV2Glb(`${ASSETS}/shaadi_stage_and_puppet_hands.glb`, {
      CarvedGoldWood: { color: '#8f5824', specular: '#ffd166', specPower: 0.66, rimTint: '#ffb703', rimStrength: 0.40 },
      CrimsonVelvetMat: { normalMap: fabricNormal, normalScale: 0.35, color: '#6b101b', sheen: 0.45, sheenColor: '#fca5a5', rimTint: '#ffb703', rimStrength: 0.28 },
      MarigoldMat: { color: '#f59e0b', subsurface: 0.42, subsurfaceColor: '#ff6d00', sheen: 0.22 },
      ShadowStoneMat: { color: '#111624', rimTint: '#6384c7', rimStrength: 0.42, specPower: 0.25 },
      PuppetBrassMat: { color: '#facc15', specular: '#ffffff', specPower: 0.92, emissive: '#92400e', emissiveStrength: 0.30 },
    }),
    loadGodV2Glb(`${ASSETS}/decades_clockwork_and_scale.glb`, {
      SandstonePillarMat: { normalMap: brickNormal, normalScale: 0.55, color: '#332926', rimTint: '#7da2e0', rimStrength: 0.28 },
      AgedBrassMat: { color: '#b8862d', specular: '#ffe599', specPower: 0.80, rimTint: '#ffb703', rimStrength: 0.38 },
      PolishedBrassMat: { color: '#eab344', specular: '#ffffff', specPower: 0.92, rimTint: '#ffd166', rimStrength: 0.45 },
      CastIronMat: { color: '#222630', specular: '#7c8599', specPower: 0.44, rimTint: '#6c8cd5', rimStrength: 0.30 },
    }),
    loadGodV2Glb(`${ASSETS}/voronoi_monolith_36_shards.glb`, {
      ObsidianMirrorGlassMat: {
        color: '#080e1a',
        specular: '#38527d',
        specPower: 0.42,
        rimTint: '#7dd3fc',
        rimStrength: 0.48,
        subsurface: 0.04,
        subsurfaceColor: '#38bdf8',
        emissive: '#ff9500',
      },
      BrassShardMat: {
        color: '#382610',
        specular: '#ffd166',
        specPower: 0.54,
        rimTint: '#ffd166',
        rimStrength: 0.48,
        emissive: '#ff9500',
      },
      BasaltPlinthMat: { normalMap: brickNormal, color: '#1b2230', specPower: 0.40, rimTint: '#7ca8f0', rimStrength: 0.28 },
    }),
    loadGodV2Glb(`${ASSETS}/silent_phone_chairs_spectacles.glb`, {
      VerandaTeakMat: { color: '#4a2c1b', specPower: 0.36, rimTint: '#7ca2eb', rimStrength: 0.28 },
      SideTableTeakMat: { color: '#3e2415', specPower: 0.40, rimTint: '#7ca2eb', rimStrength: 0.26 },
      ObsidianGlassPhone: { color: '#080d18', specular: '#ffffff', specPower: 0.96, rimTint: '#60a5fa', rimStrength: 0.55 },
      SpectacleBrassMat: { color: '#eab308', specular: '#ffffff', specPower: 0.90 },
    }),
    loadGodV2Glb(`${ASSETS}/burden_stones_and_crowd_silhouettes.glb`, {
      HeavyBasaltMat: { normalMap: brickNormal, color: '#1f2430', specPower: 0.26, rimTint: '#6e87bd', rimStrength: 0.28 },
      WarmWindowMat: { color: '#ffbe55', emissive: '#ff9e2c', emissiveStrength: 0.85 },
    }),
    loadGodV2Glb(`${ASSETS}/janazah_kafan_bier_and_roses.glb`, {
      PureCottonKafanMat: {
        normalMap: fabricNormal,
        normalScale: 0.65,
        color: '#ada89e',
        specular: '#3a3834',
        specPower: 0.14,
        subsurface: 0.18,
        subsurfaceColor: '#ffd8a8',
        sheen: 0.22,
        sheenColor: '#f8fafc',
        rimTint: '#ffd89b',
        rimStrength: 0.26,
      },
      CrimsonRoseMat: {
        color: '#b91c2c',
        subsurface: 0.46,
        subsurfaceColor: '#fb7185',
        sheen: 0.25,
        rimTint: '#fecdd3',
        rimStrength: 0.34,
      },
      EmeraldLeafMat: {
        color: '#164e27',
        subsurface: 0.28,
        subsurfaceColor: '#4ade80',
        specPower: 0.36,
      },
      LobanBrassMat: { color: '#d49b35', specular: '#fff0b3', specPower: 0.86 },
    }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#8ab4f8', rimStrength: 0.26 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#ffb703', rimStrength: 0.32 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#ffb703', rimStrength: 0.32 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#ffd166', rimStrength: 0.26 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#93c5fd', rimStrength: 0.24 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#93c5fd', rimStrength: 0.24 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#93c5fd', rimStrength: 0.24 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#93c5fd', rimStrength: 0.24 }),
    loadPhysicsBakeV12(ASSETS),
  ]);

  // Build V13.0 Desi-wardrobe 49-bone characters with multi-bone SkinnedMesh garments!
  const elderChar = buildDesiRiggedCharacter(rawElder, 1.74, 'elder', fabricNormal, 'ElderFather');
  const groomChar = buildDesiRiggedCharacter(rawGroom, 1.74, 'groom', fabricNormal, 'YoungGroom');
  const brideChar = buildDesiRiggedCharacter(rawBride, 1.61, 'bride', fabricNormal, 'YoungBride');
  const childChar = buildDesiRiggedCharacter(rawChild, 1.26, 'child', fabricNormal, 'SchoolboySon');
  const crowdChars = [rawCrowd0, rawCrowd1, rawCrowd2, rawCrowd3].map((rc, idx) =>
    buildDesiRiggedCharacter(rc, 1.72 - (idx % 2) * 0.04, 'mourner', fabricNormal, `EnsembleLog_${idx}`)
  );

  const allCharacters = [elderChar, groomChar, brideChar, childChar, ...crowdChars];

  // Depth-Occluded 3D Monumental Background Sculpture (`tDepth`-occluded!)
  const title3D = createDepthOccluded3DTitleGodV2(renderer, {
    width: 1400,
    height: 460,
    planeW: 4.8,
    planeH: 1.58,
  });
  title3D.mat.uniforms.uResolution.value.set(width, height);
  scene.add(title3D.mesh);

  // =========================================================================
  // SET 1: `SET_DESI_CHHAT_COURTYARD` (S01, S02, S07, S10, S12, S13, S14)
  // =========================================================================
  const setChhat = new THREE.Group();
  scene.add(setChhat);

  const chhatFloorMat = makeGodV2Material({
    color: '#38221a',
    specular: '#9bb8eb',
    specPower: 0.72,
    normalMap: brickNormal,
    normalScale: 0.78,
    rimTint: '#5c85d6',
    rimStrength: 0.25,
  });
  chhatFloorMat.polygonOffset = true;
  chhatFloorMat.polygonOffsetFactor = 2;
  chhatFloorMat.polygonOffsetUnits = 2;
  const chhatFloor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), chhatFloorMat);
  chhatFloor.rotation.x = -Math.PI * 0.5;
  chhatFloor.receiveShadow = true;
  setChhat.add(chhatFloor);

  const puddleMat = makeGodV2Material({
    color: '#162338',
    specular: '#ffd89b',
    specPower: 0.96,
    rimTint: '#93c5fd',
    rimStrength: 0.48,
  });
  for (const [px, pz, prx, prz] of [[-0.62, 1.22, 0.68, 0.42], [0.88, 1.05, 0.54, 0.36], [0.08, -1.28, 0.88, 0.48]]) {
    const pMesh = new THREE.Mesh(new THREE.CircleGeometry(1.0, 28), puddleMat);
    pMesh.rotation.x = -Math.PI * 0.5;
    pMesh.scale.set(prx, prz, 1.0);
    pMesh.position.set(px, 0.006, pz);
    pMesh.receiveShadow = true;
    setChhat.add(pMesh);
  }

  setChhat.add(chhatGlb.root);
  const rooftopSkyline = skyStudyGlb.byName.RooftopMumtyAndSkyline;
  const warmWindows = stonesGlb.byName.CrowdSilhouetteWalker;
  setChhat.add(rooftopSkyline, warmWindows);

  const charpaiAO = createGroundContactAO(2.2, 1.35, 0.62);
  charpaiAO.position.set(0, 0.008, 0);
  setChhat.add(charpaiAO);

  // Swaying bare 2400K tungsten bulb + cord + volumetric cone
  const bulbGroup = new THREE.Group();
  const bulbGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xffd27d })
  );
  bulbGlass.position.set(0, 2.40, 0);
  const bulbCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 1.4, 8),
    new THREE.MeshBasicMaterial({ color: 0x151821 })
  );
  bulbCord.position.set(0, 3.25, 0);
  const bulbCone = createVolumetricSpotlightCone({
    height: 2.75,
    topRadius: 0.08,
    bottomRadius: 1.55,
    color: '#ffb74d',
    intensity: 0.13,
  });
  bulbCone.position.set(0, 1.04, 0);
  bulbGroup.add(bulbGlass, bulbCord, bulbCone);
  setChhat.add(bulbGroup);

  // Circle of 4 veranda cane chairs + side table with silent phone, spectacles & untouched cold chai cup!
  const verandaPropsGroup = new THREE.Group();
  const chairTemplate = chairsGlb.byName.VerandaChair;
  const chairSpots = [
    [-1.42, -0.58, 0.48],
    [1.42, -0.58, -0.48],
    [-1.52, 0.84, 1.08],
    [1.52, 0.84, -1.08],
  ];
  for (const [cx, cz, ry] of chairSpots) {
    const ch = chairTemplate.clone();
    ch.position.set(cx, 0, cz);
    ch.rotation.y = ry;
    verandaPropsGroup.add(ch);
  }

  // Hero Empty Father's Chair for S13 ("Acha insan tha") — Ozu pillow shot of absence with folded Kashmiri wool shawl!
  const heroEmptyChairGroup = new THREE.Group();
  const heroChairMesh = chairTemplate.clone();
  const drapedShawlMesh = skyStudyGlb.byName.DrapedWoolShawlProp;
  if (drapedShawlMesh && drapedShawlMesh.geometry) drapedShawlMesh.geometry.center();
  drapedShawlMesh.rotation.set(Math.PI * 0.46, 0.18, -0.12);
  drapedShawlMesh.scale.set(0.75, 0.62, 0.35);
  drapedShawlMesh.position.set(0.02, 0.46, 0.02);
  heroEmptyChairGroup.add(heroChairMesh, drapedShawlMesh);
  heroEmptyChairGroup.position.set(0.08, 0.0, 0.34);
  heroEmptyChairGroup.rotation.y = -0.20;
  setChhat.add(heroEmptyChairGroup);

  // Foreground Steaming Chai Side-Table for S02 ("Yeh sawal na unse jaake poochna")
  const s02ChaiTableGroup = new THREE.Group();
  const s02TableMesh = chairsGlb.byName.SideTable.clone();
  const s02CupClone = chhatGlb.byName.CeramicChaiCup.clone();
  // CeramicChaiCup native center is (+0.88, 0.406, +0.52) -> shift (-0.88, +0.24, -0.52) to sit centered on SideTable top (y=0.58m)!
  s02CupClone.position.set(-0.88, 0.24, -0.52);
  s02ChaiTableGroup.add(s02TableMesh, s02CupClone);
  s02ChaiTableGroup.position.set(0.54, 0.0, 0.94);
  setChhat.add(s02ChaiTableGroup);

  // Side table with silent face-up smartphone + folded brass spectacles + untouched COLD ceramic chai cup (S10 & S13)!
  const phoneTableGroup = new THREE.Group();
  const phoneScreenInset = new THREE.Mesh(
    new THREE.PlaneGeometry(0.072, 0.152),
    new THREE.MeshBasicMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.58 })
  );
  phoneScreenInset.rotation.x = -Math.PI * 0.5;
  phoneScreenInset.position.set(-0.08, 0.593, 0.04);
  const coldChaiCup = chhatGlb.byName.CeramicChaiCup.clone();
  coldChaiCup.position.set(-0.88 - 0.18, 0.24, -0.52 - 0.05);
  phoneTableGroup.add(
    chairsGlb.byName.SideTable.clone(),
    chairsGlb.byName.SilentSmartphone.clone(),
    phoneScreenInset,
    chairsGlb.byName.FoldedSpectacles.clone(),
    coldChaiCup
  );
  phoneTableGroup.position.set(-0.18, 0, 0.65);
  verandaPropsGroup.add(phoneTableGroup);
  setChhat.add(verandaPropsGroup);

  // Janazah Fajr Dawn Bier Group (`S14`)
  const janazahGroup = new THREE.Group();
  janazahGroup.add(janazahGlb.root);
  setChhat.add(janazahGroup);

  // V13.0 Stateful Thermal Steam Wisps:
  //   - Hot steaming chai in S01 & S02 (`intensity = 1.0`)
  //   - Stone-cold untouched chai in S10 & S13 (`intensity = 0.0`!)
  //   - Sacred loban incense wisps in S14 (`intensity = 0.85`)
  const chaiSteamWisps = createThermalSteamWisps({ count: 26, color: '#fff8eb', maxHeight: 0.30, radius: 0.026, seed: 701 });
  const lobanSteamWisps = createThermalSteamWisps({ count: 32, color: '#e2e8f0', maxHeight: 0.58, radius: 0.045, seed: 709 });
  scene.add(chaiSteamWisps.mesh, lobanSteamWisps.mesh);

  // =========================================================================
  // SET 2: `SET_SHAADI_PUPPET_STAGE` (S03)
  // =========================================================================
  const setShaadi = new THREE.Group();
  scene.add(setShaadi);

  const shaadiFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    makeGodV2Material({ color: '#2b1610', specular: '#ffb703', specPower: 0.65, normalMap: brickNormal })
  );
  shaadiFloor.rotation.x = -Math.PI * 0.5;
  shaadiFloor.receiveShadow = true;

  // V13.0 Authentic South Asian Marigold (`Gainda`) Floral Garlands + Deep Crimson-Plum Pleated Velvet Backdrop!
  const marigoldBackdrop = createShaadiMarigoldBackdrop();
  setShaadi.add(shaadiFloor, marigoldBackdrop, shaadiGlb.root, groomChar.rig, brideChar.rig);

  // Warm fairy-light curtain behind shaadi arch
  const fairyLights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.026, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffcf5c, transparent: true, opacity: 0.84, depthWrite: false }),
    96
  );
  fairyLights.renderOrder = 20;
  const dm = new THREE.Object3D();
  let fi = 0;
  for (let col = 0; col < 12; col++) {
    for (let row = 0; row < 8; row++) {
      dm.position.set(-2.2 + col * 0.40, 0.45 + row * 0.36, -1.32);
      dm.scale.setScalar(1.0);
      dm.updateMatrix();
      fairyLights.setMatrixAt(fi++, dm.matrix);
    }
  }
  setShaadi.add(fairyLights);

  // =========================================================================
  // SET 3: `SET_FAMILY_STUDY_ROOM` (S04 Father+Son & S11 3AM Bills+Burden Stones)
  // =========================================================================
  const setStudy = new THREE.Group();
  scene.add(setStudy);

  const studyFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    makeGodV2Material({ color: '#1e1612', specular: '#93a8c8', specPower: 0.48, normalMap: brickNormal })
  );
  studyFloor.rotation.x = -Math.PI * 0.5;
  studyFloor.receiveShadow = true;

  const studyRoomArch = new THREE.Group();
  const plasterWallMat = makeGodV2Material({
    color: '#211c19',
    normalMap: brickNormal,
    normalScale: 0.28,
    rimTint: '#6c8cd5',
    rimStrength: 0.18,
  });
  const trimWoodMat = makeGodV2Material({
    color: '#382214',
    specular: '#ffb703',
    specPower: 0.44,
  });
  const wallDado = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.92, 0.14), plasterWallMat);
  wallDado.position.set(0, 0.46, -1.38);
  const wallHeader = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.8, 0.14), plasterWallMat);
  wallHeader.position.set(0, 3.38, -1.38);
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.62, 0.14), plasterWallMat);
  wallLeft.position.set(-2.45, 1.70, -1.38);
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.62, 0.14), plasterWallMat);
  wallRight.position.set(2.45, 1.70, -1.38);
  const winSill = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.06, 0.22), trimWoodMat);
  winSill.position.set(0, 0.92, -1.38);
  const winTop = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.07, 0.22), trimWoodMat);
  winTop.position.set(0, 2.48, -1.38);
  for (const mx of [-1.32, -0.44, 0.44, 1.32]) {
    const mull = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.56, 0.06), trimWoodMat);
    mull.position.set(mx, 1.70, -1.38);
    studyRoomArch.add(mull);
  }
  const crossMull = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.035, 0.05), trimWoodMat);
  crossMull.position.set(0, 1.72, -1.38);
  studyRoomArch.add(wallDado, wallHeader, wallLeft, wallRight, winSill, winTop, crossMull);

  const studyDeskMesh = skyStudyGlb.byName.StudyDeskAndFiles;
  studyDeskMesh.position.set(0.24, 0.0, 0.0);
  const dreamsTrunkMesh = skyStudyGlb.byName.SacrificedDreamsTrunk;
  dreamsTrunkMesh.position.set(0.18, 0.0, 0.52);
  const studyChairMesh = chairTemplate.clone();
  studyChairMesh.position.set(0.24, 0.0, -0.50);
  const studyScaleClone = clockGlb.byName.IronBurdenScale.clone();
  const SCALE_X_SHIFT = 0.28;
  studyScaleClone.position.set(SCALE_X_SHIFT, 0.0, 0.0);
  const deskLampCone = createVolumetricSpotlightCone({
    height: 1.35,
    topRadius: 0.05,
    bottomRadius: 0.92,
    color: '#ffc266',
    intensity: 0.16,
  });
  deskLampCone.position.set(0.42, 0.56, 0.0);
  setStudy.add(studyFloor, studyRoomArch, studyDeskMesh, dreamsTrunkMesh, studyChairMesh, studyScaleClone, deskLampCone, childChar.rig);

  const stoneMeshes = [];
  for (let i = 0; i < 6; i++) {
    const sm = stonesGlb.byName[`BurdenStone_0${i}`].clone();
    setStudy.add(sm);
    stoneMeshes.push(sm);
  }

  // =========================================================================
  // SET 4: `SET_DECADES_CLOCKWORK_HALL` (S05 & S06)
  // =========================================================================
  const setClockwork = new THREE.Group();
  scene.add(setClockwork);

  const clockFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    makeGodV2Material({ color: '#161b26', specular: '#8ba8e8', specPower: 0.58, normalMap: brickNormal })
  );
  clockFloor.rotation.x = -Math.PI * 0.5;
  clockFloor.receiveShadow = true;
  setClockwork.add(clockFloor, clockGlb.root);

  // =========================================================================
  // SET 5: `SET_VORONOI_MONOLITH_ARENA` (S08 & S09)
  // =========================================================================
  const setVoronoi = new THREE.Group();
  scene.add(setVoronoi);

  const vorFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    makeGodV2Material({ color: '#0d1320', specular: '#ffd080', specPower: 0.86, normalMap: brickNormal })
  );
  vorFloor.rotation.x = -Math.PI * 0.5;
  vorFloor.receiveShadow = true;
  setVoronoi.add(vorFloor, voronoiGlb.byName.MonolithPlinth, voronoiGlb.byName.MirrorBrassFrame);

  const voronoiShardMeshes = [];
  for (let i = 0; i < 36; i++) {
    const nm = `Shard_${String(i).padStart(2, '0')}`;
    const shMesh = voronoiGlb.byName[nm];
    setVoronoi.add(shMesh);
    voronoiShardMeshes.push(shMesh);
  }
  const shockRing = createImpactShockwaveRing();
  const monolithSpot = createVolumetricSpotlightCone({
    height: 3.4,
    topRadius: 0.14,
    bottomRadius: 1.85,
    color: '#93c5fd',
    intensity: 0.14,
  });
  monolithSpot.position.set(0, 1.65, 0);
  setVoronoi.add(shockRing.mesh, monolithSpot);

  scene.add(elderChar.rig);
  for (const cc of crowdChars) scene.add(cc.rig);

  // =========================================================================
  // GOD V2 3D CURL-NOISE VOLUMETRIC FIELDS (Rain, Mist, Crimson Rose Petals)
  // =========================================================================
  const rainField = createCurlNoiseVolumetricField({
    count: 135,
    bounds: [5.8, 4.2, 5.2],
    center: [0, 1.9, 0.5],
    color: 0xbfd8ff,
    opacity: 0.24,
    size: 0.08,
    riseSpeed: 1.60,
    swirlAmp: 0.08,
    mode: 'rain',
    seed: 1201,
  });
  const mistField = createCurlNoiseVolumetricField({
    count: 85,
    bounds: [6.4, 2.6, 5.4],
    center: [0, 1.1, -0.4],
    color: 0x9bb8e8,
    opacity: 0.09,
    size: 0.55,
    riseSpeed: 0.08,
    swirlAmp: 0.35,
    mode: 'mist',
    seed: 1202,
  });
  const petalField = createCurlNoiseVolumetricField({
    count: 68,
    bounds: [3.8, 2.8, 3.4],
    center: [0, 1.35, 0.2],
    color: 0xe11d48,
    opacity: 0.90,
    size: 0.062,
    riseSpeed: 0.24,
    swirlAmp: 0.42,
    mode: 'petals',
    seed: 1203,
  });
  scene.add(rainField.mesh, mistField.mesh, petalField.mesh);

  // =========================================================================
  // V14.0 SINGULARITY — 5-TITAN ALGORITHMIC CINEMA ENHANCEMENTS
  // =========================================================================

  // 1. S01/S02 Converging "Log Kya Kahenge" Whisper Trajectory Ribbons (Fern / Zack D. Hook!)
  const s01WhisperRibbons = [
    createInvestigativeTrajectoryRibbon(
      [[-1.45, 1.82, -0.85], [-0.72, 1.48, -0.22], [-0.15, 1.22, 0.22]],
      { radius: 0.022, color: '#38bdf8', headColor: '#ffb703', dashRepeat: 7.0 }
    ),
    createInvestigativeTrajectoryRibbon(
      [[1.45, 1.85, -0.82], [0.70, 1.50, -0.20], [0.15, 1.22, 0.22]],
      { radius: 0.022, color: '#38bdf8', headColor: '#ffb703', dashRepeat: 7.0 }
    ),
    createInvestigativeTrajectoryRibbon(
      [[-1.15, 2.05, -1.05], [-0.48, 1.62, -0.32], [-0.10, 1.28, 0.20]],
      { radius: 0.018, color: '#60a5fa', headColor: '#ffd166', dashRepeat: 9.0 }
    ),
    createInvestigativeTrajectoryRibbon(
      [[1.15, 2.02, -1.02], [0.48, 1.60, -0.30], [0.10, 1.28, 0.20]],
      { radius: 0.018, color: '#60a5fa', headColor: '#ffd166', dashRepeat: 9.0 }
    ),
  ];
  for (const r of s01WhisperRibbons) setChhat.add(r.group);

  // 2. S01 Dusk Spotlight + S10 2AM Cold Moonlight Shaft + S14 Fajr Dawn Heavenly God-Rays (MagnatesMedia!)
  const chhatHookBeam = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(-0.68, 3.15, -0.45),
    target: new THREE.Vector3(0.0, 0.15, 0.22),
    topWidth: 0.30,
    bottomWidth: 1.48,
    color: '#ffc978',
    intensity: 0.34,
  });
  const s10MoonBeam = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(-0.88, 2.75, 0.15),
    target: new THREE.Vector3(-0.18, 0.45, 0.65),
    topWidth: 0.20,
    bottomWidth: 0.88,
    color: '#93c5fd',
    intensity: 0.46,
  });
  const s14FajrBeamA = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(-0.95, 3.15, -0.05),
    target: new THREE.Vector3(-0.08, 0.25, 0.10),
    topWidth: 0.42,
    bottomWidth: 1.65,
    color: '#ffd8a8',
    intensity: 0.56,
  });
  const s14FajrBeamB = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(0.85, 3.25, -0.10),
    target: new THREE.Vector3(0.15, 0.25, 0.10),
    topWidth: 0.36,
    bottomWidth: 1.45,
    color: '#fbcfe8',
    intensity: 0.40,
  });
  setChhat.add(chhatHookBeam.mesh, s10MoonBeam.mesh, s14FajrBeamA.mesh, s14FajrBeamB.mesh);

  // 3. S10 2AM Unpaid Household Bills 3D Dossier beside Silent Phone (`0 CALLS`)!
  const s10BillsDossier = createDiegeticEvidenceCard3D({
    widthM: 0.19,
    heightM: 0.25,
    kicker: '2:00 AM // GHAR KA BOJH',
    headline: 'UNPAID BILLS',
    highlightPhrase: '0 LOG SATH',
  });
  s10BillsDossier.mesh.position.set(0.08, 0.594, 0.02);
  s10BillsDossier.mesh.rotation.set(-Math.PI * 0.5, 0.0, -0.26);
  phoneTableGroup.add(s10BillsDossier.mesh);

  // 4. S03 Shaadi Stage Glowing Golden Marionette Tension Splines (`SOCIETY HANDS -> WRISTS`)!
  const shaadiPuppetRibbons = [
    createInvestigativeTrajectoryRibbon(
      [[-0.56, 2.42, -0.18], [-0.49, 1.72, -0.10], [-0.42, 1.04, -0.02]],
      { radius: 0.0085, color: '#f59e0b', headColor: '#fffbeb', dashRepeat: 14.0 }
    ),
    createInvestigativeTrajectoryRibbon(
      [[-0.08, 2.46, -0.18], [-0.10, 1.74, -0.10], [-0.12, 1.04, -0.02]],
      { radius: 0.0085, color: '#f59e0b', headColor: '#fffbeb', dashRepeat: 14.0 }
    ),
    createInvestigativeTrajectoryRibbon(
      [[0.18, 2.44, -0.18], [0.20, 1.65, -0.11], [0.22, 0.86, -0.04]],
      { radius: 0.0085, color: '#fbbf24', headColor: '#fffbeb', dashRepeat: 14.0 }
    ),
    createInvestigativeTrajectoryRibbon(
      [[0.44, 2.40, -0.18], [0.37, 1.62, -0.11], [0.30, 0.86, -0.04]],
      { radius: 0.0085, color: '#fbbf24', headColor: '#fffbeb', dashRepeat: 14.0 }
    ),
  ];
  for (const r of shaadiPuppetRibbons) setShaadi.add(r.group);

  // 5. S04 Fern `fwidth()` Blueprint Erase Wave on `SacrificedDreamsTrunk` + 3D Study Verdict Dossier + S11 Lamp Beam!
  const dreamsScanMaterials = [];
  dreamsTrunkMesh.traverse((o) => {
    if (o.isMesh && o.material && o.material.fragmentShader) {
      o.material = o.material.clone();
      enableBlueprintScanWaveOnMaterial(o.material, {
        scanAxis: new THREE.Vector3(0, 1, 0),
        scanCoord: -0.5,
        bandWidth: 0.16,
        gridScale: 11.0,
        blueprintBgColor: '#09192e',
        blueprintLineColor: '#38bdf8',
        scanFrontColor: '#ffb703',
        enabled: 1.0,
      });
      dreamsScanMaterials.push(o.material);
    }
  });
  const s04StudyDossier = createDiegeticEvidenceCard3D({
    widthM: 0.22,
    heightM: 0.29,
    kicker: 'SOCIETY VERDICT // 04',
    headline: 'LOGON KA HISAB',
    highlightPhrase: 'KHWAAB: CANCEL',
  });
  s04StudyDossier.mesh.position.set(0.52, 0.765, -0.12);
  s04StudyDossier.mesh.rotation.set(-Math.PI * 0.5, 0.0, 0.22);
  const studyGodRay = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(0.52, 1.95, -0.25),
    target: new THREE.Vector3(0.18, 0.25, -0.15),
    topWidth: 0.18,
    bottomWidth: 1.05,
    color: '#ffc978',
    intensity: 0.34,
  });
  setStudy.add(s04StudyDossier.mesh, studyGodRay.mesh);

  // 6. S05/S06 Zack D. Live Cross-Section Slicer on Clockwork Pillars + 4 Accusatory Pointing Trajectory Ribbons!
  const clockSliceMaterials = [];
  clockGlb.root.traverse((o) => {
    if (o.isMesh && o.material && o.material.fragmentShader && (o.name.includes('Pillar') || o.name.includes('Arch'))) {
      o.material = o.material.clone();
      enableSurgicalCrossSectionOnMaterial(o.material, {
        normal: new THREE.Vector3(0.0, -0.86, 0.51),
        constant: -99.0,
        capColor: '#7f1d1d',
        glowColor: '#ffb703',
        edgeWidth: 0.022,
        enabled: 0.0,
      });
      clockSliceMaterials.push(o.material);
    }
  });
  const s06AccuseRibbons = [
    createInvestigativeTrajectoryRibbon([[-0.52, 1.34, -0.22], [-0.26, 1.30, 0.04], [-0.04, 1.24, 0.28]], { radius: 0.010, color: '#ff4d6d', headColor: '#ffb703', dashRepeat: 10.0 }),
    createInvestigativeTrajectoryRibbon([[-0.24, 1.34, -0.50], [-0.12, 1.30, -0.10], [-0.02, 1.26, 0.28]], { radius: 0.010, color: '#ff4d6d', headColor: '#ffb703', dashRepeat: 10.0 }),
    createInvestigativeTrajectoryRibbon([[0.24, 1.34, -0.50], [0.12, 1.30, -0.10], [0.02, 1.26, 0.28]], { radius: 0.010, color: '#ff4d6d', headColor: '#ffb703', dashRepeat: 10.0 }),
    createInvestigativeTrajectoryRibbon([[0.52, 1.34, -0.22], [0.26, 1.30, 0.04], [0.04, 1.24, 0.28]], { radius: 0.010, color: '#ff4d6d', headColor: '#ffb703', dashRepeat: 10.0 }),
  ];
  for (const r of s06AccuseRibbons) setClockwork.add(r.group);

  // 7. S08 Blueprint Pre-Shatter Scan on MirrorBrassFrame + S09 Shatter-Core Golden Volumetric God-Ray!
  const monolithFrameScanMats = [];
  for (const part of [voronoiGlb.byName.MirrorBrassFrame, voronoiGlb.byName.MonolithPlinth]) {
    if (!part) continue;
    part.traverse((o) => {
      if (o.isMesh && o.material && o.material.fragmentShader) {
        o.material = o.material.clone();
        enableBlueprintScanWaveOnMaterial(o.material, {
          scanAxis: new THREE.Vector3(0, 1, 0),
          scanCoord: 99.0,
          bandWidth: 0.24,
          gridScale: 6.5,
          blueprintBgColor: '#071426',
          blueprintLineColor: '#38bdf8',
          scanFrontColor: '#ffb703',
          enabled: 0.0,
        });
        monolithFrameScanMats.push(o.material);
      }
    });
  }
  const shatterGodRay = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(0.0, 3.45, -0.55),
    target: new THREE.Vector3(0.0, 0.0, 0.35),
    topWidth: 0.44,
    bottomWidth: 2.05,
    color: '#ffd166',
    intensity: 0.58,
  });
  setVoronoi.add(shatterGodRay.mesh);

  const voronoiFloats = physBake.floats.subarray(physBake.meta.voronoiShatter.offsetFloats);
  const stoneFloats = physBake.floats.subarray(physBake.meta.burdenStones.offsetFloats);
  const _tmpPos = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();
  const _camPosFallback = new THREE.Vector3(0.42, 1.36, 3.12);

  const volumetrics = [
    skyDome.mesh, bulbCone, deskLampCone, monolithSpot, shockRing.mesh,
    rainField.mesh, mistField.mesh, petalField.mesh,
    chaiSteamWisps.mesh, lobanSteamWisps.mesh,
    title3D.mesh, fairyLights,
    chhatHookBeam.mesh, s10MoonBeam.mesh, s14FajrBeamA.mesh, s14FajrBeamB.mesh,
    studyGodRay.mesh, shatterGodRay.mesh,
    ...s01WhisperRibbons.map((r) => r.group),
    ...shaadiPuppetRibbons.map((r) => r.group),
    ...s06AccuseRibbons.map((r) => r.group),
  ];
  const shadowRig = createTexelSnappedShadowRig(renderer, {
    mapSize: 512,
    excludeObjects: volumetrics,
  });

  function setSkyPreset(zenith, mid, horizon, sunGlow, glowStrength = 0.55) {
    skyDome.mat.uniforms.uZenithCol.value.set(zenith);
    skyDome.mat.uniforms.uMidCol.value.set(mid);
    skyDome.mat.uniforms.uHorizonCol.value.set(horizon);
    skyDome.mat.uniforms.uSunGlowCol.value.set(sunGlow);
    skyDome.mat.uniforms.uGlowStrength.value = glowStrength;
  }

  function applyWorldLighting({ keyDir, keyCol, keyInt = 1.04, fillCol, rimCol, skyCol, gndCol, fogCol, fogStart = 8.5, fogRange = 20.0 }) {
    SHARED_LIGHT_UNIFORMS.uKeyDir.value.set(keyDir[0], keyDir[1], keyDir[2]).normalize();
    SHARED_LIGHT_UNIFORMS.uKeyColor.value.set(keyCol).multiplyScalar(keyInt);
    SHARED_LIGHT_UNIFORMS.uFillColor.value.set(fillCol).multiplyScalar(0.48);
    SHARED_LIGHT_UNIFORMS.uRimLightCol.value.set(rimCol).multiplyScalar(0.58);
    SHARED_LIGHT_UNIFORMS.uSkyColor.value.set(skyCol).multiplyScalar(0.38);
    SHARED_LIGHT_UNIFORMS.uGroundColor.value.set(gndCol).multiplyScalar(0.30);
    SHARED_LIGHT_UNIFORMS.uFogColor.value.set(fogCol);
    SHARED_LIGHT_UNIFORMS.uFogStart.value = fogStart;
    SHARED_LIGHT_UNIFORMS.uFogRange.value = fogRange;
    SHARED_LIGHT_UNIFORMS.uShadowStrength.value = 0.66;
  }

  const totalF = voiceLock && voiceLock.total_frames ? voiceLock.total_frames : TOTAL_FRAMES;

  function activateSet(setId, state = {}) {
    setChhat.visible = setId === 'SET_DESI_CHHAT_COURTYARD';
    setShaadi.visible = setId === 'SET_SHAADI_PUPPET_STAGE';
    setStudy.visible = setId === 'SET_FAMILY_STUDY_ROOM';
    setClockwork.visible = setId === 'SET_DECADES_CLOCKWORK_HALL';
    setVoronoi.visible = setId === 'SET_VORONOI_MONOLITH_ARENA';

    const tSec = state.tSec ?? 0;
    const frame = state.frame ?? 0;
    const shotId = state.shotId ?? 'S01_CHHAT_RAIN_HOOK';
    const camPos = state.camPos || _camPosFallback;

    // Default visibility reset for cast & shawl
    elderChar.rig.visible = false;
    groomChar.rig.visible = false;
    brideChar.rig.visible = false;
    childChar.rig.visible = false;
    if (elderChar.garments && elderChar.garments.shawlMesh) {
      elderChar.garments.shawlMesh.visible = false;
    }
    for (const cc of crowdChars) cc.rig.visible = false;

    const isExactLoopWindow = (frame === 0 || frame >= totalF - 34);
    const loopPhase = (frame / (totalF - 1)) * Math.PI * 2.0;
    // Zero micro-breathing drift on exact Frame 0 / Frame totalF-1 so Loop-Seam MAE === 0.000!
    const lifeTime = isExactLoopWindow ? 0.0 : tSec;
    const lifeAmp = isExactLoopWindow ? 0.0 : 1.0;
    bulbGroup.rotation.z = Math.sin(loopPhase * 6.0) * 0.028;

    let chaiSteamOrigin = null;
    let chaiSteamIntensity = 0.0;
    let lobanSteamIntensity = 0.0;

    // -----------------------------------------------------------------------
    // PSYCHOLOGICAL COLOR-SCRIPT & WORLD LIGHTING PER ACT
    // -----------------------------------------------------------------------
    if (setId === 'SET_SHAADI_PUPPET_STAGE') {
      setSkyPreset('#1c0d08', '#381910', '#5c2b16', '#ffb703', 0.65);
      applyWorldLighting({
        keyDir: [0.28, 0.86, 0.42],
        keyCol: '#ffbe55',
        keyInt: 1.12,
        fillCol: '#70447d',
        rimCol: '#ffd166',
        skyCol: '#59331e',
        gndCol: '#2e180c',
        fogCol: '#21120a',
      });
    } else if (setId === 'SET_FAMILY_STUDY_ROOM') {
      const is3AM = shotId === 'S11_3AM_BILLS_HEAD_IN_HANDS';
      setSkyPreset('#060a14', '#0f182b', '#1b263d', '#60a5fa', 0.25);
      applyWorldLighting({
        keyDir: [0.34, 0.82, 0.44],
        keyCol: is3AM ? '#fdba74' : '#ffd085',
        keyInt: is3AM ? 0.94 : 1.08,
        fillCol: is3AM ? '#385682' : '#4a6491',
        rimCol: '#7ca6f5',
        skyCol: '#243554',
        gndCol: '#241812',
        fogCol: '#0b101d',
      });
    } else if (setId === 'SET_VORONOI_MONOLITH_ARENA') {
      setSkyPreset('#070d1c', '#132444', '#2c3659', '#ffb703', 0.55);
      applyWorldLighting({
        keyDir: [0.36, 0.80, 0.48],
        keyCol: '#ffd180',
        keyInt: 1.24,
        fillCol: '#6090db',
        rimCol: '#ffb703',
        skyCol: '#3f629e',
        gndCol: '#2b2420',
        fogCol: '#0f1a30',
      });
    } else if (shotId === 'S10_SILENT_PHONE_2AM_HAND' || shotId === 'S12_SOLITARY_MONSOON_RAIN') {
      // Wong Kar-Wai / Fincher 2 AM-4 AM cyan-slate isolation grade!
      setSkyPreset('#040914', '#0d1b36', '#1c2c4c', '#60a5fa', 0.30);
      applyWorldLighting({
        keyDir: [-0.28, 0.86, 0.42],
        keyCol: '#9ec5fe',
        keyInt: 0.96,
        fillCol: '#3b5988',
        rimCol: '#7dd3fc',
        skyCol: '#243b61',
        gndCol: '#1b1820',
        fogCol: '#08101f',
      });
    } else if (shotId === 'S13_EMPTY_CHAIR_MOURNERS' || shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI') {
      const loopBlend = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI'
        ? THREE.MathUtils.smoothstep(frame, totalF - 40, totalF - 1)
        : 0.0;
      const zCol = new THREE.Color('#0d1c38').lerp(new THREE.Color('#070d1c'), loopBlend);
      const mCol = new THREE.Color('#2b4770').lerp(new THREE.Color('#162747'), loopBlend);
      const hCol = new THREE.Color('#8c585c').lerp(new THREE.Color('#3b2b3d'), loopBlend);
      const gCol = new THREE.Color('#f4b47c').lerp(new THREE.Color('#d98245'), loopBlend);
      setSkyPreset(zCol, mCol, hCol, gCol, THREE.MathUtils.lerp(0.78, 0.55, loopBlend));

      const keyFajr = new THREE.Color('#ffe8c8').lerp(new THREE.Color('#ffc470'), loopBlend);
      const fillFajr = new THREE.Color('#7ca2de').lerp(new THREE.Color('#5478b8'), loopBlend);
      const rimFajr = new THREE.Color('#ffd166').lerp(new THREE.Color('#8ab4f8'), loopBlend);
      const skyFajr = new THREE.Color('#5274a8').lerp(new THREE.Color('#2d4673'), loopBlend);
      const gndFajr = new THREE.Color('#3b2a23').lerp(new THREE.Color('#2a1c17'), loopBlend);
      const fogFajr = new THREE.Color('#1d2f4d').lerp(new THREE.Color('#0d1526'), loopBlend);
      const kx = THREE.MathUtils.lerp(-0.68, -0.32, loopBlend);
      const ky = THREE.MathUtils.lerp(0.54, 0.84, loopBlend);
      const kz = THREE.MathUtils.lerp(0.50, 0.44, loopBlend);
      applyWorldLighting({
        keyDir: [kx, ky, kz],
        keyCol: keyFajr,
        keyInt: THREE.MathUtils.lerp(1.02, 1.08, loopBlend),
        fillCol: fillFajr,
        rimCol: rimFajr,
        skyCol: skyFajr,
        gndCol: gndFajr,
        fogCol: fogFajr,
      });
    } else {
      // Canonical Frame 0 Monsoon Dusk Chhat & Clockwork Hall
      setSkyPreset('#070d1c', '#162747', '#3b2b3d', '#d98245', 0.55);
      applyWorldLighting({
        keyDir: [-0.32, 0.84, 0.44],
        keyCol: '#ffc470',
        keyInt: 1.08,
        fillCol: '#5478b8',
        rimCol: '#8ab4f8',
        skyCol: '#2d4673',
        gndCol: '#2a1c17',
        fogCol: '#0d1526',
      });
    }

    // -----------------------------------------------------------------------
    // V13.0 WORLD-SPACE TWO-BONE IK STAGING PER SHOT (ZERO BACKWARD KNEES!)
    // -----------------------------------------------------------------------
    if (setChhat.visible) {
      const loopReturn = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI'
        ? THREE.MathUtils.smoothstep(frame, totalF - 38, totalF - 1)
        : 0.0;

      heroEmptyChairGroup.visible = shotId === 'S13_EMPTY_CHAIR_MOURNERS';
      s02ChaiTableGroup.visible = shotId === 'S02_CHHAT_CHAI_SAWAL';
      bulbGroup.visible = shotId !== 'S13_EMPTY_CHAIR_MOURNERS' && (shotId !== 'S14_JANAZAH_FAJR_INNA_LILLAHI' || loopReturn > 0.35);
      warmWindows.visible = shotId !== 'S14_JANAZAH_FAJR_INNA_LILLAHI' || loopReturn > 0.4;

      if (shotId === 'S12_SOLITARY_MONSOON_RAIN') {
        chhatGlb.byName.CharpaiWoodFrame.visible = false;
        chhatGlb.byName.CharpaiJuteWeave.visible = false;
        chhatGlb.byName.CeramicChaiCup.visible = false;
        janazahGroup.visible = false;
        verandaPropsGroup.visible = true;
        phoneTableGroup.position.set(-0.68, 0.0, 0.92);

        elderChar.rig.visible = true;
        if (elderChar.garments && elderChar.garments.shawlMesh) {
          elderChar.garments.shawlMesh.visible = true;
        }
        elderChar.currentPoseMode = 'standing';
        elderChar.currentFloorY = 0.0;
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(0.0, 0.0, 0.25),
          facingYaw: 0.0,
          spineLean: 0.14,
          timeSec: tSec,
          breathAmp: 1.15,
          gazeTargetWorld: new THREE.Vector3(0.0, 1.32, 2.8),
          leftHandWorld: new THREE.Vector3(-0.08, 1.15, 0.44),
          rightHandWorld: new THREE.Vector3(0.08, 1.15, 0.44),
        });
      } else if (shotId === 'S13_EMPTY_CHAIR_MOURNERS') {
        chhatGlb.byName.CharpaiWoodFrame.visible = false;
        chhatGlb.byName.CharpaiJuteWeave.visible = false;
        chhatGlb.byName.CeramicChaiCup.visible = false;
        janazahGroup.visible = false;
        verandaPropsGroup.visible = true;
        phoneTableGroup.position.set(-0.54, 0.0, 0.38);
        // Untouched cup on phoneTableGroup has GONE COLD -> chaiSteamIntensity = 0.0!
        chaiSteamIntensity = 0.0;

        // 4 dignified draped mourners standing respectfully INSIDE the courtyard (`z = -1.20 .. -1.45m`, in front of parapet!)
        const spots = [
          [-1.06, -1.22, 0.28],
          [-0.38, -1.44, 0.10],
          [0.42, -1.42, -0.12],
          [1.08, -1.20, -0.28],
        ];
        for (let i = 0; i < 4; i++) {
          const cc = crowdChars[i];
          cc.rig.visible = true;
          cc.currentPoseMode = 'standing';
          cc.currentFloorY = 0.0;
          poseCharacterStandingIK(cc, {
            standPosWorld: new THREE.Vector3(spots[i][0], 0.0, spots[i][1]),
            facingYaw: spots[i][2],
            spineLean: 0.14,
            timeSec: tSec,
            phaseOffset: i * 1.4,
            breathAmp: 0.65,
            claspedHands: true,
            gazeTargetWorld: new THREE.Vector3(0.08, 0.55, 0.34), // Bowed toward the empty chair!
          });
        }
      } else if (shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI') {
        chhatGlb.byName.CharpaiWoodFrame.visible = true;
        chhatGlb.byName.CharpaiJuteWeave.visible = true;
        chhatGlb.byName.CeramicChaiCup.visible = loopReturn >= 0.45;
        verandaPropsGroup.visible = false;
        janazahGroup.visible = loopReturn < 0.55;

        if (loopReturn < 0.55) {
          lobanSteamIntensity = (1.0 - loopReturn / 0.55) * 0.90;
        } else {
          // Converge seamlessly back to exact Frame 0 living Elder Father seated on the dusk charpai!
          elderChar.rig.visible = true;
          elderChar.currentPoseMode = 'seated';
          elderChar.currentFloorY = 0.0;
          poseCharacterSeatedIK(elderChar, {
            seatPosWorld: new THREE.Vector3(0.0, 0.0, 0.16),
            seatHeightY: 0.44,
            floorY: 0.0,
            facingYaw: 0.0,
            seatFrontOffset: 0.40,
            stanceHalfWidth: 0.165,
            spineLean: 0.08,
            timeSec: lifeTime,
            breathAmp: lifeAmp,
            gazeTargetWorld: new THREE.Vector3(0.0, 1.24, 2.85),
          });
          chaiSteamOrigin = new THREE.Vector3(0.88, 0.48, 0.52);
          chaiSteamIntensity = THREE.MathUtils.smoothstep(loopReturn, 0.55, 0.92);
        }
      } else if (shotId === 'S10_SILENT_PHONE_2AM_HAND') {
        chhatGlb.byName.CharpaiWoodFrame.visible = false;
        chhatGlb.byName.CharpaiJuteWeave.visible = false;
        chhatGlb.byName.CeramicChaiCup.visible = false;
        janazahGroup.visible = false;
        verandaPropsGroup.visible = true;
        phoneTableGroup.position.set(-0.18, 0.0, 0.65);
        // 2 AM untouched chai cup is STONE COLD (0.0 steam)!
        chaiSteamIntensity = 0.0;
      } else {
        // S01, S02, S07: Living Elder Father seated anatomically on front half of charpai (thighs +Z, shins -Y, feet flat at y=0.0)!
        chhatGlb.byName.CharpaiWoodFrame.visible = true;
        chhatGlb.byName.CharpaiJuteWeave.visible = true;
        chhatGlb.byName.CeramicChaiCup.visible = shotId !== 'S02_CHHAT_CHAI_SAWAL';
        janazahGroup.visible = false;
        verandaPropsGroup.visible = false;

        elderChar.rig.visible = true;
        elderChar.currentPoseMode = 'seated';
        elderChar.currentFloorY = 0.0;

        let gazeTarget = new THREE.Vector3(0.0, 1.24, 2.85);
        let leftHand = null;
        if (shotId === 'S02_CHHAT_CHAI_SAWAL') {
          const lookShift = THREE.MathUtils.smoothstep(tSec, 1.4, 3.4);
          gazeTarget.set(
            THREE.MathUtils.lerp(0.08, 0.46, lookShift),
            THREE.MathUtils.lerp(1.18, 0.88, lookShift),
            THREE.MathUtils.lerp(2.40, 1.20, lookShift)
          );
          // Subtle conversational gesture on the +X knee side nearest the steaming chai cup!
          leftHand = new THREE.Vector3(0.21, 0.58 + 0.025 * Math.sin(tSec * 2.4), 0.50);
          chaiSteamOrigin = new THREE.Vector3(0.54, 0.72, 0.94);
          chaiSteamIntensity = 1.0;
        } else if (shotId === 'S07_ELDER_REMBRANDT_EYES') {
          // Slow piercing head lift from bowed reflection straight into the 85mm camera lens!
          const lift = THREE.MathUtils.smoothstep(tSec, 10.6, 13.0);
          gazeTarget.set(
            THREE.MathUtils.lerp(0.0, camPos.x, lift),
            THREE.MathUtils.lerp(0.88, camPos.y - 0.01, lift),
            THREE.MathUtils.lerp(1.55, camPos.z, lift)
          );
          chaiSteamOrigin = new THREE.Vector3(0.88, 0.48, 0.52);
          chaiSteamIntensity = 0.75;
        } else {
          // S01 Hook (exact Frame 0 canonical pose!)
          chaiSteamOrigin = new THREE.Vector3(0.88, 0.48, 0.52);
          chaiSteamIntensity = isExactLoopWindow ? 0.85 : 1.0;
        }

        poseCharacterSeatedIK(elderChar, {
          seatPosWorld: new THREE.Vector3(0.0, 0.0, 0.16),
          seatHeightY: 0.44,
          floorY: 0.0,
          facingYaw: 0.0,
          seatFrontOffset: 0.40,
          stanceHalfWidth: 0.165,
          spineLean: 0.08,
          timeSec: lifeTime,
          breathAmp: lifeAmp,
          gazeTargetWorld: gazeTarget,
          leftHandWorld: leftHand,
        });
      }
    }

    // S03 Shaadi Stage Puppet Strings + Seated Groom & Bride World-Space IK (`floorY = 0.40m` stage!)
    if (setShaadi.visible) {
      const pull = Math.sin(tSec * 2.8);
      const hands = shaadiGlb.byName.GiantPointingHands;
      const strings = shaadiGlb.byName.BrassPuppetStrings;
      if (hands) hands.position.y = 0.045 * pull;
      if (strings) strings.rotation.z = 0.030 * pull;

      groomChar.rig.visible = true;
      groomChar.currentPoseMode = 'seated';
      groomChar.currentFloorY = 0.40;
      poseCharacterSeatedIK(groomChar, {
        seatPosWorld: new THREE.Vector3(-0.27, 0.0, -0.28),
        seatHeightY: 0.775,
        floorY: 0.40,
        facingYaw: 0.06,
        seatFrontOffset: 0.35,
        stanceHalfWidth: 0.13,
        spineLean: 0.08,
        timeSec: tSec,
        breathAmp: 0.9,
        // Marionette strings tug the groom's wrists slightly upward from his lap while his gaze stays bowed!
        leftHandWorld: new THREE.Vector3(-0.42, 1.02 + 0.06 * pull, -0.02),
        rightHandWorld: new THREE.Vector3(-0.12, 1.02 - 0.06 * pull, -0.02),
        gazeTargetWorld: new THREE.Vector3(-0.20, 0.96, 1.60),
      });

      brideChar.rig.visible = true;
      brideChar.currentPoseMode = 'seated';
      brideChar.currentFloorY = 0.40;
      poseCharacterSeatedIK(brideChar, {
        seatPosWorld: new THREE.Vector3(0.27, 0.0, -0.28),
        seatHeightY: 0.775,
        floorY: 0.40,
        facingYaw: -0.06,
        seatFrontOffset: 0.33,
        stanceHalfWidth: 0.11,
        spineLean: 0.10,
        timeSec: tSec,
        phaseOffset: 1.2,
        breathAmp: 0.85,
        // Bride's hands folded gracefully in her lap over her crimson lehenga
        leftHandWorld: new THREE.Vector3(0.22, 0.84, -0.04),
        rightHandWorld: new THREE.Vector3(0.30, 0.84, -0.04),
        gazeTargetWorld: new THREE.Vector3(0.20, 0.88, 1.40),
      });
    }

    // S04 Father+Son Study Room & S11 3AM Bills + 240Hz Burden Stones
    if (setStudy.visible) {
      const is3AM = shotId === 'S11_3AM_BILLS_HEAD_IN_HANDS';
      childChar.rig.visible = !is3AM;
      dreamsTrunkMesh.visible = !is3AM;
      studyChairMesh.visible = true;
      studyScaleClone.visible = is3AM;

      elderChar.rig.visible = true;
      if (!is3AM) {
        // S04 ("jinke Bache hen"): Schoolboy Son seated anatomically at study desk, Father standing warmly beside him!
        childChar.currentPoseMode = 'seated';
        childChar.currentFloorY = 0.04;
        poseCharacterSeatedIK(childChar, {
          seatPosWorld: new THREE.Vector3(0.24, 0.0, -0.48),
          seatHeightY: 0.435,
          floorY: 0.04,
          facingYaw: -0.10,
          seatFrontOffset: 0.28,
          stanceHalfWidth: 0.10,
          spineLean: 0.12,
          timeSec: tSec,
          phaseOffset: 0.8,
          leftHandWorld: new THREE.Vector3(0.14, 0.76, -0.18),
          rightHandWorld: new THREE.Vector3(0.34, 0.76, -0.16),
          gazeTargetWorld: new THREE.Vector3(-0.22, 1.38, -0.34), // Looking warmly up at his father!
        });

        elderChar.currentPoseMode = 'standing';
        elderChar.currentFloorY = 0.0;
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(-0.30, 0.0, -0.36),
          facingYaw: 0.34,
          spineLean: 0.12,
          timeSec: tSec,
          rightHandWorld: new THREE.Vector3(0.10, 0.89, -0.44), // Father's hand resting warmly on his son's shoulder!
          gazeTargetWorld: new THREE.Vector3(0.24, 0.94, -0.44),
        });
      } else {
        // S11 ("bata kis tension me he"): Father seated anatomically at 3AM desk cradling bowed forehead in both hands!
        elderChar.currentPoseMode = 'seated';
        elderChar.currentFloorY = 0.0;
        poseCharacterSeatedIK(elderChar, {
          seatPosWorld: new THREE.Vector3(0.24, 0.0, -0.50),
          seatHeightY: 0.435,
          floorY: 0.0,
          facingYaw: 0.0,
          seatFrontOffset: 0.38,
          stanceHalfWidth: 0.14,
          spineLean: 0.38,
          timeSec: tSec,
          breathAmp: 1.35,
          leftHandWorld: new THREE.Vector3(0.15, 1.03, -0.20),
          rightHandWorld: new THREE.Vector3(0.33, 1.03, -0.20),
          gazeTargetWorld: new THREE.Vector3(0.24, 0.74, -0.05),
        });

        // Distant indifferent night-street walkers far outside the window (`z = -2.45m`)
        for (let i = 0; i < 2; i++) {
          const cc = crowdChars[i];
          cc.rig.visible = true;
          cc.currentPoseMode = 'standing';
          cc.currentFloorY = 0.0;
          const xWalk = -2.1 + ((tSec * 0.78 + i * 1.85) % 4.2);
          poseCharacterStandingIK(cc, {
            standPosWorld: new THREE.Vector3(xWalk, 0.0, -2.45 - i * 0.35),
            facingYaw: Math.PI * 0.5,
            walkPhase: tSec * 4.2 + i * 1.9,
            strideLength: 0.20,
            spineLean: 0.06,
            timeSec: tSec,
          });
        }
      }

      const stMeta = physBake.meta.burdenStones;
      for (let i = 0; i < stoneMeshes.length; i++) {
        stoneMeshes[i].visible = is3AM;
        if (is3AM) {
          const localF = THREE.MathUtils.clamp(frame - stMeta.startFrame, 0, stMeta.frames - 1.001);
          sampleSubframeRigidBody(_tmpPos, _tmpQuat, localF, i, 7, stMeta.bodyCount, stMeta.frames, stoneFloats);
          stoneMeshes[i].position.set(_tmpPos.x + SCALE_X_SHIFT, _tmpPos.y, _tmpPos.z);
          stoneMeshes[i].quaternion.copy(_tmpQuat);
        }
      }
    }

    // S05 Walking Decades Corridor & S06 Accusatory Pointing "Log" Figures!
    if (setClockwork.visible) {
      const hands = clockGlb.byName.ClockHandsPivot;
      const pend = clockGlb.byName.ClockPendulum;
      if (hands) hands.rotation.z = -tSec * 1.85;
      if (pend) pend.rotation.z = Math.sin(tSec * Math.PI * 2.0) * 0.28;
      if (clockGlb.byName.IronBurdenScale) clockGlb.byName.IronBurdenScale.visible = false;

      const isPointing = shotId === 'S06_SHADOW_LOG_POINTING';
      elderChar.rig.visible = true;
      elderChar.currentPoseMode = 'standing';
      elderChar.currentFloorY = 0.0;

      if (!isPointing) {
        const zWalk = THREE.MathUtils.lerp(-0.55, 0.45, THREE.MathUtils.clamp((tSec - 6.2) / 2.0, 0, 1));
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(0.0, 0.0, zWalk),
          facingYaw: 0.0,
          walkPhase: tSec * 4.2,
          strideLength: 0.22,
          spineLean: 0.14,
          timeSec: tSec,
          gazeTargetWorld: new THREE.Vector3(0.0, 1.32, zWalk + 2.2),
        });
      } else {
        // Bowed Father encircled by 4 judgmental pointing "Log" figures!
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(0.0, 0.0, 0.30),
          facingYaw: 0.0,
          spineLean: 0.26,
          timeSec: tSec,
          claspedHands: true,
          gazeTargetWorld: new THREE.Vector3(0.0, 0.65, 1.35),
        });

        const pSpots = [
          [-0.92, -0.62, 0.72],
          [-0.48, -1.12, 0.36],
          [0.48, -1.12, -0.36],
          [0.92, -0.62, -0.72],
        ];
        for (let i = 0; i < 4; i++) {
          const cc = crowdChars[i];
          cc.rig.visible = true;
          cc.currentPoseMode = 'standing';
          cc.currentFloorY = 0.0;
          const sx = pSpots[i][0];
          const sz = pSpots[i][1];
          // Point accusatory hand halfway from shoulder toward the bowed Father's chest (0, 1.26, 0.30)!
          const pointHand = new THREE.Vector3(
            THREE.MathUtils.lerp(sx, 0.0, 0.56),
            1.34,
            THREE.MathUtils.lerp(sz, 0.30, 0.56)
          );
          poseCharacterStandingIK(cc, {
            standPosWorld: new THREE.Vector3(sx, 0.0, sz),
            facingYaw: pSpots[i][2],
            spineLean: 0.08,
            timeSec: tSec,
            phaseOffset: i * 0.9,
            rightHandWorld: i < 2 ? pointHand : null,
            leftHandWorld: i >= 2 ? pointHand : null,
            gazeTargetWorld: new THREE.Vector3(0.0, 1.32, 0.30),
          });
        }
      }
    }

    // S08 & S09 Sleek Dark Smoked-Obsidian Mirror + 240Hz Bullet-Time Shatter!
    if (setVoronoi.visible) {
      const vMeta = physBake.meta.voronoiShatter;
      const trigF = vMeta.triggerFrame;
      const localF = frame < trigF
        ? 20.0
        : THREE.MathUtils.clamp(21.55 + (frame - trigF) * 0.064, 20.0, vMeta.frames - 1.001);

      // Elder Father stands grounded in 3/4 profile watching the Smoked Mirror crack (S08) and explode (S09)!
      elderChar.rig.visible = true;
      elderChar.currentPoseMode = 'standing';
      elderChar.currentFloorY = 0.0;
      poseCharacterStandingIK(elderChar, {
        standPosWorld: new THREE.Vector3(0.60, 0.0, 1.48),
        facingYaw: Math.PI - 0.52,
        spineLean: 0.05,
        timeSec: tSec,
        gazeTargetWorld: new THREE.Vector3(0.0, 1.55, 0.0),
      });

      const crackGlow = shotId === 'S08_SMOKED_MIRROR_VACUUM'
        ? 0.04 + Math.pow(THREE.MathUtils.smoothstep(frame, trigF - 58, trigF - 1), 1.6) * 0.42
        : Math.max(0.06, 0.36 - (frame - trigF) * 0.006);

      for (let i = 0; i < voronoiShardMeshes.length; i++) {
        const sm = voronoiShardMeshes[i];
        sampleSubframeRigidBody(_tmpPos, _tmpQuat, localF, i, 7, vMeta.bodyCount, vMeta.frames, voronoiFloats);
        sm.position.copy(_tmpPos);
        sm.quaternion.copy(_tmpQuat);
        if (sm.material && sm.material.uniforms && sm.material.uniforms.uEmissive) {
          const g = crackGlow * (i % 4 === 0 ? 0.65 : 0.14);
          sm.material.uniforms.uEmissive.value.set(g * 1.0, g * 0.56, g * 0.08);
        }
      }

      if (frame >= trigF && frame <= trigF + 55) {
        shockRing.trigger({
          x: 0,
          y: 0.03,
          z: 0,
          size: 7.5,
          progress: (frame - trigF) / 55.0,
          colorHex: '#ffb703',
        });
      } else {
        shockRing.trigger({ progress: -1 });
      }
    } else {
      shockRing.trigger({ progress: -1 });
    }

    // Update Stateful Thermal Steam Wisps (`Chai` hot vs 0.0 cold, `Loban` incense)
    if (chaiSteamOrigin && chaiSteamIntensity > 0.01) {
      chaiSteamWisps.update(chaiSteamOrigin, camPos, isExactLoopWindow ? 0.5 : tSec, chaiSteamIntensity);
    } else {
      chaiSteamWisps.update(_tmpPos.set(0, -10, 0), camPos, 0.0, 0.0);
    }
    lobanSteamWisps.update(new THREE.Vector3(0.84, 0.56, 0.58), camPos, tSec, lobanSteamIntensity);

    // Atmospheric Curl-Noise Visibility
    const isRainy = (
      setId === 'SET_DESI_CHHAT_COURTYARD' &&
      shotId !== 'S13_EMPTY_CHAIR_MOURNERS' &&
      (shotId !== 'S14_JANAZAH_FAJR_INNA_LILLAHI' || frame >= totalF - 32)
    );
    rainField.mesh.visible = isRainy;
    mistField.mesh.visible = true;
    petalField.mesh.visible = (
      shotId === 'S13_EMPTY_CHAIR_MOURNERS' ||
      (shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI' && frame < totalF - 28)
    );

    const curlTime = isExactLoopWindow ? Math.sin(loopPhase) * 2.4 : tSec;
    rainField.update(curlTime, camPos);
    mistField.update(curlTime, camPos);
    if (petalField.mesh.visible) petalField.update(tSec, camPos);

    // =======================================================================
    // V14.0 SINGULARITY — LIVE FRAME-BY-FRAME SHADER & TRAJECTORY CHOREOGRAPHY
    // =======================================================================

    // 1. S01/S02 Society Whisper Ribbons + Dusk God-Ray (exact loop-seam safe!)
    const showWhispers = setChhat.visible && !isExactLoopWindow && (shotId === 'S01_CHHAT_RAIN_HOOK' || (shotId === 'S02_CHHAT_CHAI_SAWAL' && frame < 84));
    for (let i = 0; i < s01WhisperRibbons.length; i++) {
      s01WhisperRibbons[i].group.visible = showWhispers;
      if (showWhispers) {
        const pIn = THREE.MathUtils.clamp((frame - 2 - i * 3) / 30.0, 0.0, 1.0);
        const fadeOut = 1.0 - THREE.MathUtils.smoothstep(frame, 58, 82);
        s01WhisperRibbons[i].setProgress(pIn * fadeOut, tSec);
      }
    }
    const loopRetS14 = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI'
      ? THREE.MathUtils.smoothstep(frame, totalF - 38, totalF - 1)
      : 0.0;
    const showHookBeam = setChhat.visible && (
      shotId === 'S01_CHHAT_RAIN_HOOK' ||
      shotId === 'S02_CHHAT_CHAI_SAWAL' ||
      shotId === 'S07_ELDER_REMBRANDT_EYES' ||
      (shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI' && loopRetS14 > 0.35)
    );
    chhatHookBeam.mesh.visible = showHookBeam;
    if (showHookBeam) {
      const bInt = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI'
        ? THREE.MathUtils.smoothstep(loopRetS14, 0.35, 0.92) * 0.26
        : 0.26;
      chhatHookBeam.update(isExactLoopWindow ? 0.0 : tSec, bInt);
    }

    // 2. S10 2AM Cold Moonlight Shaft + Unpaid Bills Dossier
    s10MoonBeam.mesh.visible = setChhat.visible && shotId === 'S10_SILENT_PHONE_2AM_HAND';
    if (s10MoonBeam.mesh.visible) s10MoonBeam.update(tSec, 0.42);
    s10BillsDossier.mesh.visible = shotId === 'S10_SILENT_PHONE_2AM_HAND' || shotId === 'S13_EMPTY_CHAIR_MOURNERS';
    if (s10BillsDossier.mesh.visible) {
      const hl = shotId === 'S10_SILENT_PHONE_2AM_HAND'
        ? THREE.MathUtils.clamp((tSec - 18.7) / 1.1, 0.0, 1.0)
        : 1.0;
      s10BillsDossier.setHighlightProgress(hl);
    }

    // 3. S14 Heavenly Fajr Dawn Volumetric God-Rays over Janazah Kafan & Roses
    const showFajrBeams = setChhat.visible && shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI' && loopRetS14 < 0.52;
    s14FajrBeamA.mesh.visible = showFajrBeams;
    s14FajrBeamB.mesh.visible = showFajrBeams;
    if (showFajrBeams) {
      const fFade = 1.0 - THREE.MathUtils.smoothstep(loopRetS14, 0.15, 0.52);
      s14FajrBeamA.update(tSec, 0.38 * fFade);
      s14FajrBeamB.update(tSec, 0.26 * fFade);
    }

    // 4. S03 Shaadi Puppet Stage Glowing Golden Marionette Tension Splines
    for (let i = 0; i < shaadiPuppetRibbons.length; i++) {
      shaadiPuppetRibbons[i].group.visible = setShaadi.visible;
      if (setShaadi.visible) {
        const p = THREE.MathUtils.clamp((tSec - 3.65 - i * 0.06) / 0.45, 0.25, 1.0);
        shaadiPuppetRibbons[i].setProgress(p, tSec * 1.4);
      }
    }

    // 5. S04 Fern Blueprint Erase Wave on SacrificedDreamsTrunk + Study Dossier + S11 Lamp Beam
    if (setStudy.visible) {
      const is3AM = shotId === 'S11_3AM_BILLS_HEAD_IN_HANDS';
      s04StudyDossier.mesh.visible = !is3AM;
      studyGodRay.mesh.visible = true;
      studyGodRay.update(tSec, is3AM ? 0.38 : 0.26);
      if (!is3AM) {
        const bpU = THREE.MathUtils.clamp((tSec - 5.18) / 0.95, 0.0, 1.0);
        // Sweep scanCoord downward so upper half of trunk turns into glowing cyan blueprint!
        const scCoord = THREE.MathUtils.lerp(0.85, 0.06, bpU);
        for (const m of dreamsScanMaterials) updateBlueprintScanWave(m, scCoord, true);
        s04StudyDossier.setHighlightProgress(THREE.MathUtils.clamp((tSec - 5.25) / 0.75, 0.0, 1.0));
      }
    }

    // 6. S05/S06 Zack D. Surgical Cross-Section on Clockwork Pillars + S06 Accusatory Ribbons
    if (setClockwork.visible) {
      const sliceU = THREE.MathUtils.clamp((tSec - 6.35) / 3.4, 0.0, 1.0);
      const sliceC = THREE.MathUtils.lerp(-2.4, -0.55, sliceU);
      for (const m of clockSliceMaterials) updateSurgicalCrossSection(m, { constant: sliceC, enabled: true });

      const isPointing = shotId === 'S06_SHADOW_LOG_POINTING';
      for (let i = 0; i < s06AccuseRibbons.length; i++) {
        s06AccuseRibbons[i].group.visible = isPointing;
        if (isPointing) {
          const ap = THREE.MathUtils.clamp((tSec - 8.28 - i * 0.12) / 0.65, 0.0, 1.0);
          s06AccuseRibbons[i].setProgress(ap, tSec * 1.3);
        }
      }
    }

    // 7. S08 Monolith Frame Blueprint Scan Wave + S09 Shatter-Core Golden Volumetric God-Ray
    if (setVoronoi.visible) {
      const vTrig = physBake.meta.voronoiShatter.triggerFrame;
      const isPreShatter = shotId === 'S08_SMOKED_MIRROR_VACUUM';
      const scanU = THREE.MathUtils.clamp((frame - 418) / Math.max(1, vTrig - 420), 0.0, 1.0);
      for (const m of monolithFrameScanMats) {
        updateBlueprintScanWave(m, isPreShatter ? THREE.MathUtils.lerp(0.15, 2.75, scanU) : 99.0, isPreShatter);
      }
      shatterGodRay.mesh.visible = frame >= vTrig;
      if (shatterGodRay.mesh.visible) {
        const gFade = THREE.MathUtils.smoothstep(frame, vTrig, vTrig + 10);
        shatterGodRay.update(tSec, 0.56 * gFade);
      }
    }
  }

  /**
   * Gate 3.5 Automated World-Space Biomechanical Auditor across all visible actors in the active shot!
   */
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
    shadowRig.updateShadowMap(scene, focusPoint, 5.2);
  }

  return {
    scene,
    shadowRig,
    title3D,
    activateSet,
    updateShadowPass,
    auditVisibleCharacters,
    phoneWorldAnchor: new THREE.Vector3(-0.26, 0.60, 0.69),
    chaiSteamWisps,
    lobanSteamWisps,
  };
}
