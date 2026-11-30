import * as THREE from 'three';
import {
  SHARED_LIGHT_UNIFORMS,
  createTexelSnappedShadowRig,
  createVolumetricSpotlightCone,
  createImpactShockwaveRing,
  BUILTIN_HUMAN_GLBS,
  loadRiggedHumanActor,
  createGroundContactAO,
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
 * Eliminates flat black void backgrounds and creates genuine cinematic horizon depth.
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
 * Smoothly tailors `homeowner.glb`'s 2048x2048 civilian texture (`NoColorSpace` -> zero double-gamma!),
 * preserving 100% of bare warm-brown South Asian skin, eyes, lips, hands, and organic dark hairline,
 * while recoloring ONLY the navy-charcoal garment pixels into seamless Desi kurtas & sherwanis!
 */
function recolorHumanAtlasTexture(actor, preset = 'elder') {
  const cMain = new THREE.Color(
    preset === 'elder' ? '#635345' :
    preset === 'groom' ? '#c99e48' :
    preset === 'bride' ? '#8f192a' :
    preset === 'child' ? '#7c9ab8' :
    preset === 'mourner' ? '#c8c3b8' : '#263042'
  );
  const cLower = new THREE.Color(
    preset === 'elder' ? '#57493c' :
    preset === 'groom' ? '#bf9542' :
    preset === 'bride' ? '#801524' :
    preset === 'child' ? '#2c3648' :
    preset === 'mourner' ? '#bfbab0' : '#1b2230'
  );

  actor.root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mat = obj.material;
    const uMapObj = mat.uniforms && mat.uniforms.uMap ? mat.uniforms.uMap.value : mat.map;
    if (!uMapObj || !uMapObj.image) {
      // Match `IMAX_PBR_FRAG`'s `tex * tex` squared intensity (~0.58x linear) so waist seam is 100% invisible!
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

      // 1. Warm brown South Asian skin (face, neck, ears, bare hands): 100% untouched organic gradients!
      const isSkin = (r > g) && ((r - b) > 16) && (r > 58);
      if (isSkin) {
        d[p] = Math.min(255, r * 1.05);
        d[p + 1] = Math.min(255, g * 1.03);
        d[p + 2] = Math.min(255, b * 1.01);
        continue;
      }

      // 2. Deep jet-black hair, eyebrows, eyelashes (`r,g,b < 24`): keep natural hairline (soft charcoal-silver on Elder)!
      if (r < 24 && g < 24 && b < 27) {
        if (preset === 'elder') {
          const px = (p >> 2) % w;
          const py = Math.floor((p >> 2) / w);
          // Only soften scalp hair islands inside center face region, keeping eyebrows/eyes crisp dark
          if (px > w * 0.14 && px < w * 0.56 && py > h * 0.36 && py < h * 0.84 && r < 14 && b < 16) {
            const grn = ((px * 73 + py * 37) & 15);
            d[p] = 56 + grn;
            d[p + 1] = 59 + grn;
            d[p + 2] = 65 + grn;
          }
        }
        continue;
      }

      // 3. Navy-charcoal shirt & trousers (`b >= r - 8 && r < 115`): smooth luminance-preserving garment recolor!
      if (b >= r - 10 && r < 120) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
        // Map original dark navy [0.08..0.34] smoothly to [0.68..1.04] so cloth folds look rich and soft!
        const shade = 0.66 + Math.min(0.42, lum * 1.35);
        // Smooth blend near skin boundary so collar/wrist edges have zero jagged pixels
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

function buildDesiRiggedCharacter(actor, heightM = 1.74, preset = 'elder') {
  actor.resetAll();
  recolorHumanAtlasTexture(actor, preset);
  actor.root.scale.setScalar(heightM);
  // Correct Mixamo Hips +90deg Y rest rotation so wrapper +Z = Character Forward!
  actor.root.rotation.set(0, -Math.PI * 0.5, 0);

  const rig = new THREE.Group();
  rig.add(actor.root);
  return { rig, actor, heightM };
}

function poseElderSeated(charObj, breath = 0, headPitch = 0.14, headYaw = 0.0) {
  const a = charObj.actor;
  a.resetAll();
  a.setBoneDelta('Spine', 0.10 + breath * 0.4, 0.0, 0.0);
  a.setBoneDelta('Spine1', 0.08 + breath * 0.4, 0.0, 0.0);
  a.setBoneDelta('Neck', headPitch * 0.45, headYaw * 0.4, 0.0);
  a.setBoneDelta('Head', headPitch * 0.55, headYaw * 0.6, 0.0);
  // Natural seated forearms resting clasped over lap (ZERO T-pose!)
  a.setBoneDelta('LeftArm', 1.16, 0.22, 0.18);
  a.setBoneDelta('RightArm', 1.16, -0.22, -0.18);
  a.setBoneDelta('LeftForeArm', 0.15, 0.0, 0.72);
  a.setBoneDelta('RightForeArm', 0.15, 0.0, -0.72);
  // Exact 82-deg seated knee bend: thighs horizontal on charpai (y=0.43m), soles flat on floor (y=0.00m)!
  a.setBoneDelta('LeftUpLeg', -1.42, 0.06, -0.04);
  a.setBoneDelta('RightUpLeg', -1.42, -0.06, 0.04);
  a.setBoneDelta('LeftLeg', 1.42, 0.0, 0.0);
  a.setBoneDelta('RightLeg', 1.42, 0.0, 0.0);
  a.setBoneDelta('LeftFoot', -0.08, 0.0, 0.0);
  a.setBoneDelta('RightFoot', -0.08, 0.0, 0.0);
  // Exact kinematic hip drop so thighs rest cleanly ON TOP OF the charpai jute weave (y=0.44m)!
  a.root.position.set(0, -0.37, 0);
}

function poseElderStanding(charObj, breath = 0, walkPhase = null, headPitch = 0.16) {
  const a = charObj.actor;
  a.resetAll();
  const stride = walkPhase !== null ? Math.sin(walkPhase) : 0.0;
  const kneeL = walkPhase !== null ? Math.max(0, -Math.cos(walkPhase)) * 0.45 : 0.05;
  const kneeR = walkPhase !== null ? Math.max(0, Math.cos(walkPhase)) * 0.45 : 0.05;

  a.setBoneDelta('Spine', 0.12 + breath * 0.3, 0.0, 0.0);
  a.setBoneDelta('Spine1', 0.10, 0.0, 0.0);
  a.setBoneDelta('Neck', headPitch * 0.45, 0.0, 0.0);
  a.setBoneDelta('Head', headPitch * 0.55, 0.0, 0.0);
  a.setBoneDelta('LeftArm', 1.22, 0.04, -0.06 + stride * 0.24);
  a.setBoneDelta('RightArm', 1.22, -0.04, 0.06 - stride * 0.24);
  a.setBoneDelta('LeftForeArm', 0.18, 0.0, 0.22);
  a.setBoneDelta('RightForeArm', 0.18, 0.0, -0.22);
  a.setBoneDelta('LeftUpLeg', stride * 0.34, 0.0, -0.02);
  a.setBoneDelta('RightUpLeg', -stride * 0.34, 0.0, 0.02);
  a.setBoneDelta('LeftLeg', kneeL, 0.0, 0.0);
  a.setBoneDelta('RightLeg', kneeR, 0.0, 0.0);
  a.root.position.set(0, 0.0, 0); // Soles planted firmly at y = 0.000m!
}

function poseHeadInHandsDesk(charObj, breath = 0) {
  const a = charObj.actor;
  a.resetAll();
  // Deeply bowed 3 AM grief over bills: elbows on desk (y=0.72m), hands cradling forehead!
  a.setBoneDelta('Spine', 0.36 + breath * 0.5, 0.0, 0.0);
  a.setBoneDelta('Spine1', 0.28, 0.0, 0.0);
  a.setBoneDelta('Neck', 0.24, 0.0, 0.0);
  a.setBoneDelta('Head', 0.32, 0.0, 0.0);
  a.setBoneDelta('LeftArm', 0.42, 0.38, 0.72);
  a.setBoneDelta('RightArm', 0.42, -0.38, -0.72);
  a.setBoneDelta('LeftForeArm', 0.28, 0.0, 1.48);
  a.setBoneDelta('RightForeArm', 0.28, 0.0, -1.48);
  a.setBoneDelta('LeftUpLeg', -1.42, 0.05, -0.03);
  a.setBoneDelta('RightUpLeg', -1.42, -0.05, 0.03);
  a.setBoneDelta('LeftLeg', 1.42, 0.0, 0.0);
  a.setBoneDelta('RightLeg', 1.42, 0.0, 0.0);
  a.root.position.set(0, -0.46, 0);
}

export async function createLogKyaWorldV12(renderer, width = 1080, height = 1920) {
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
        color: '#09111f',
        specular: '#e0f2fe',
        specPower: 0.96,
        rimTint: '#93c5fd',
        rimStrength: 0.52,
        subsurface: 0.08,
        subsurfaceColor: '#38bdf8',
        emissive: '#ff9500',
      },
      BrassShardMat: {
        color: '#a16814',
        specular: '#fffbeb',
        specPower: 0.92,
        rimTint: '#ffe28a',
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
      // Properly toned cotton shroud (#ada89e) so grazing Fajr dawn shadows carve crisp 3D pleats without white blowout!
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
    // Real 49-joint anatomical South Asian human cast (`homeowner.glb` = bare brown hands, zero surgical gloves!)
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#8ab4f8', rimStrength: 0.26 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#ffb703', rimStrength: 0.32 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#ffb703', rimStrength: 0.32 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#ffd166', rimStrength: 0.26 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#93c5fd', rimStrength: 0.26 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#93c5fd', rimStrength: 0.26 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#93c5fd', rimStrength: 0.26 }),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.homeowner, { scale: 1.0, rimTint: '#93c5fd', rimStrength: 0.26 }),
    loadPhysicsBakeV12(ASSETS),
  ]);

  // Build Desi-wardrobe 49-bone characters (zero primitive cylinders/spheres — 100% skinned glTF meshes!)
  const elderChar = buildDesiRiggedCharacter(rawElder, 1.74, 'elder');
  const groomChar = buildDesiRiggedCharacter(rawGroom, 1.74, 'groom');
  const brideChar = buildDesiRiggedCharacter(rawBride, 1.61, 'bride');
  const childChar = buildDesiRiggedCharacter(rawChild, 1.24, 'child');
  const crowdChars = [rawCrowd0, rawCrowd1, rawCrowd2, rawCrowd3].map((rc, idx) =>
    buildDesiRiggedCharacter(rc, 1.73 - (idx % 2) * 0.04, 'mourner')
  );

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
  // Rooftop mumty stairwell + water tank + city & mosque skyline + warm apartment window panes!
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

  // Circle of 4 veranda cane chairs + side table with silent phone, spectacles & water glass
  const verandaPropsGroup = new THREE.Group();
  const chairTemplate = chairsGlb.byName.VerandaChair;
  const chairSpots = [
    [-1.38, -0.52, 0.48],
    [1.38, -0.52, -0.48],
    [-1.48, 0.82, 1.08],
    [1.48, 0.82, -1.08],
  ];
  for (const [cx, cz, ry] of chairSpots) {
    const ch = chairTemplate.clone();
    ch.position.set(cx, 0, cz);
    ch.rotation.y = ry;
    verandaPropsGroup.add(ch);
  }

  // Hero Empty Father's Chair for S13 ("Acha insan tha") with naturally folded Kashmiri wool shawl on seat!
  const heroEmptyChairGroup = new THREE.Group();
  const heroChairMesh = chairTemplate.clone();
  const drapedShawlMesh = skyStudyGlb.byName.DrapedWoolShawlProp;
  if (drapedShawlMesh && drapedShawlMesh.geometry) drapedShawlMesh.geometry.center();
  drapedShawlMesh.rotation.set(Math.PI * 0.46, 0.18, -0.12);
  drapedShawlMesh.scale.set(0.75, 0.62, 0.35);
  drapedShawlMesh.position.set(0.02, 0.46, 0.02);
  heroEmptyChairGroup.add(heroChairMesh, drapedShawlMesh);
  heroEmptyChairGroup.position.set(0.06, 0.0, 0.28);
  heroEmptyChairGroup.rotation.y = -0.22;
  setChhat.add(heroEmptyChairGroup);

  // Foreground Steaming Chai Side-Table for S02 ("Yeh sawal na unse jaake poochna")
  const s02ChaiTableGroup = new THREE.Group();
  const s02TableMesh = chairsGlb.byName.SideTable.clone();
  const s02CupClone = chhatGlb.byName.CeramicChaiCup.clone();
  // CeramicChaiCup native coords are around (0.84, 0.30, 0.58) — center on SideTable top (y=0.59m)!
  s02CupClone.position.set(-0.84, 0.295, -0.58);
  s02ChaiTableGroup.add(s02TableMesh, s02CupClone);
  s02ChaiTableGroup.position.set(0.56, 0.0, 0.96);
  setChhat.add(s02ChaiTableGroup);

  // Side table with smartphone + faint cool lockscreen bezel + folded spectacles + water glass
  const phoneTableGroup = new THREE.Group();
  const phoneScreenInset = new THREE.Mesh(
    new THREE.PlaneGeometry(0.072, 0.152),
    new THREE.MeshBasicMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.58 })
  );
  phoneScreenInset.rotation.x = -Math.PI * 0.5;
  phoneScreenInset.position.set(-0.08, 0.593, 0.04);
  phoneTableGroup.add(
    chairsGlb.byName.SideTable.clone(),
    chairsGlb.byName.SilentSmartphone.clone(),
    phoneScreenInset,
    chairsGlb.byName.FoldedSpectacles.clone()
  );
  phoneTableGroup.position.set(-0.18, 0, 0.65);
  verandaPropsGroup.add(phoneTableGroup);
  setChhat.add(verandaPropsGroup);

  // Janazah Fajr Dawn Bier Group (`S14`)
  const janazahGroup = new THREE.Group();
  janazahGroup.add(janazahGlb.root);
  setChhat.add(janazahGroup);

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
  setShaadi.add(shaadiFloor, shaadiGlb.root);

  // Seat Groom & Bride side-by-side on the crimson velvet bridal sofa (seat y=0.58m, stage y=0.20m)!
  groomChar.rig.position.set(-0.32, 0.0, -0.24);
  groomChar.rig.rotation.y = 0.08;
  brideChar.rig.position.set(0.32, 0.0, -0.26);
  brideChar.rig.rotation.y = -0.10;
  brideChar.actor.resetAll();
  brideChar.actor.setBoneDelta('Spine', 0.08, 0.0, 0.0);
  brideChar.actor.setBoneDelta('Head', 0.22, -0.08, 0.0);
  brideChar.actor.setBoneDelta('LeftArm', 1.18, 0.24, 0.20);
  brideChar.actor.setBoneDelta('RightArm', 1.18, -0.24, -0.20);
  brideChar.actor.setBoneDelta('LeftForeArm', 0.16, 0.0, 0.78);
  brideChar.actor.setBoneDelta('RightForeArm', 0.16, 0.0, -0.78);
  brideChar.actor.setBoneDelta('LeftUpLeg', -1.38, 0.04, -0.03);
  brideChar.actor.setBoneDelta('RightUpLeg', -1.38, -0.04, 0.03);
  brideChar.actor.setBoneDelta('LeftLeg', 1.38, 0.0, 0.0);
  brideChar.actor.setBoneDelta('RightLeg', 1.38, 0.0, 0.0);
  brideChar.actor.root.position.set(0, -0.20, 0);
  setShaadi.add(groomChar.rig, brideChar.rig);

  // Hanging warm fairy-light curtain behind shaadi arch
  const fairyLights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.028, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffcf5c, transparent: true, opacity: 0.86, depthWrite: false }),
    96
  );
  fairyLights.renderOrder = 20;
  const dm = new THREE.Object3D();
  let fi = 0;
  for (let col = 0; col < 12; col++) {
    for (let row = 0; row < 8; row++) {
      dm.position.set(-2.2 + col * 0.40, 0.45 + row * 0.36, -1.55);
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

  // Authentic Desi Interior Study Room Walls + Framed Night Street Window (`z = -1.38`)!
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
  // Lower wainscot wall below window (y = 0..0.92m), upper header above window (y = 2.48..4.2m), left/right pillars
  const wallDado = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.92, 0.14), plasterWallMat);
  wallDado.position.set(0, 0.46, -1.38);
  const wallHeader = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.8, 0.14), plasterWallMat);
  wallHeader.position.set(0, 3.38, -1.38);
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.62, 0.14), plasterWallMat);
  wallLeft.position.set(-2.45, 1.70, -1.38);
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.62, 0.14), plasterWallMat);
  wallRight.position.set(2.45, 1.70, -1.38);
  // Teak window frame & Desi iron grille mullions across the 2.6m x 1.56m night street window!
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
  studyDeskMesh.position.set(0.22, 0.0, 0.0);
  const dreamsTrunkMesh = skyStudyGlb.byName.SacrificedDreamsTrunk;
  dreamsTrunkMesh.position.set(0.18, 0.0, 0.48); // Foreground-left boxed guitar & dreams trunk!
  const studyChairMesh = chairTemplate.clone();
  studyChairMesh.position.set(0.22, 0.0, -0.44);
  const studyScaleClone = clockGlb.byName.IronBurdenScale.clone();
  const SCALE_X_SHIFT = 0.28; // Shifts scale tray from x=-0.82 to x=-0.54 inside 9:16 frame!
  studyScaleClone.position.set(SCALE_X_SHIFT, 0.0, 0.0);
  const deskLampCone = createVolumetricSpotlightCone({
    height: 1.35,
    topRadius: 0.05,
    bottomRadius: 0.92,
    color: '#ffc266',
    intensity: 0.16,
  });
  deskLampCone.position.set(0.40, 0.56, 0.0);
  setStudy.add(studyFloor, studyRoomArch, studyDeskMesh, dreamsTrunkMesh, studyChairMesh, studyScaleClone, deskLampCone, childChar.rig);

  // Pose Schoolboy Son seated naturally at study desk in S04 (`height = 1.24m`)
  childChar.rig.position.set(0.22, 0.0, -0.34);
  childChar.rig.rotation.y = -0.18;
  childChar.actor.resetAll();
  childChar.actor.setBoneDelta('Spine', 0.12, 0.0, 0.0);
  childChar.actor.setBoneDelta('Head', -0.14, -0.22, 0.0); // Looking warmly toward his father!
  childChar.actor.setBoneDelta('LeftArm', 0.85, 0.18, 0.25);
  childChar.actor.setBoneDelta('RightArm', 0.85, -0.18, -0.25);
  childChar.actor.setBoneDelta('LeftForeArm', 0.22, 0.0, 0.72);
  childChar.actor.setBoneDelta('RightForeArm', 0.22, 0.0, -0.72);
  childChar.actor.setBoneDelta('LeftUpLeg', -1.40, 0.04, -0.03);
  childChar.actor.setBoneDelta('RightUpLeg', -1.40, -0.04, 0.03);
  childChar.actor.setBoneDelta('LeftLeg', 1.40, 0.0, 0.0);
  childChar.actor.setBoneDelta('RightLeg', 1.40, 0.0, 0.0);
  childChar.actor.root.position.set(0, -0.28, 0);

  // 6 Dynamic 240Hz Basalt Burden Stones inside Study/3AM set (`S11`)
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

  // Shared hero & ensemble actors placed directly on scene so they seamlessly inhabit active sets!
  scene.add(elderChar.rig);
  for (const cc of crowdChars) scene.add(cc.rig);

  // =========================================================================
  // GOD V2 3D CURL-NOISE VOLUMETRIC FIELDS (Rain, Chai/Loban Incense Wisps, Mist, Rose Petals)
  // =========================================================================
  const rainField = createCurlNoiseVolumetricField({
    count: 135,
    bounds: [5.8, 4.2, 5.2],
    center: [0, 1.9, 0.5],
    color: 0xbfd8ff,
    opacity: 0.25,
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
    opacity: 0.10,
    size: 0.55,
    riseSpeed: 0.08,
    swirlAmp: 0.35,
    mode: 'mist',
    seed: 1202,
  });
  const incenseField = createCurlNoiseVolumetricField({
    count: 42,
    bounds: [0.55, 1.15, 0.55],
    center: [0.84, 0.78, 0.58],
    color: 0xe2e8f0,
    opacity: 0.20,
    size: 0.16,
    riseSpeed: 0.26,
    swirlAmp: 0.14,
    mode: 'incense',
    seed: 1209,
  });
  const petalField = createCurlNoiseVolumetricField({
    count: 64,
    bounds: [3.8, 2.8, 3.4],
    center: [0, 1.35, 0.2],
    color: 0xe11d48,
    opacity: 0.88,
    size: 0.062,
    riseSpeed: 0.24,
    swirlAmp: 0.42,
    mode: 'petals',
    seed: 1203,
  });
  scene.add(rainField.mesh, mistField.mesh, incenseField.mesh, petalField.mesh);

  const voronoiFloats = physBake.floats.subarray(physBake.meta.voronoiShatter.offsetFloats);
  const stoneFloats = physBake.floats.subarray(physBake.meta.burdenStones.offsetFloats);
  const _tmpPos = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();

  const volumetrics = [
    skyDome.mesh, bulbCone, deskLampCone, monolithSpot, shockRing.mesh,
    rainField.mesh, mistField.mesh, incenseField.mesh, petalField.mesh,
    title3D.mesh, fairyLights,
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

  function activateSet(setId, state = {}) {
    setChhat.visible = setId === 'SET_DESI_CHHAT_COURTYARD';
    setShaadi.visible = setId === 'SET_SHAADI_PUPPET_STAGE';
    setStudy.visible = setId === 'SET_FAMILY_STUDY_ROOM';
    setClockwork.visible = setId === 'SET_DECADES_CLOCKWORK_HALL';
    setVoronoi.visible = setId === 'SET_VORONOI_MONOLITH_ARENA';

    const tSec = state.tSec ?? 0;
    const frame = state.frame ?? 0;
    const shotId = state.shotId ?? 'S01_CHHAT_RAIN_HOOK';

    // Default hide ensemble actors unless used by active shot
    elderChar.rig.visible = false;
    for (const cc of crowdChars) cc.rig.visible = false;

    const loopPhase = (frame / (TOTAL_FRAMES - 1)) * Math.PI * 2.0;
    const breath = Math.sin(loopPhase * 12.0) * 0.025;
    bulbGroup.rotation.z = Math.sin(loopPhase * 6.0) * 0.030;

    // -----------------------------------------------------------------------
    // LIGHTING & SKY DOME CHOREOGRAPHY PER WORLD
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
        keyCol: is3AM ? '#ffb35c' : '#ffd085',
        keyInt: is3AM ? 0.98 : 1.08,
        fillCol: '#3f5d8a',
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
    } else if (shotId === 'S13_EMPTY_CHAIR_MOURNERS' || shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI') {
      const loopBlend = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI'
        ? THREE.MathUtils.smoothstep(frame, TOTAL_FRAMES - 40, TOTAL_FRAMES - 1)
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
      // Grazing Fajr dawn key direction [-0.68, 0.54, 0.50] converging to exact Frame 0 [-0.32, 0.84, 0.44]!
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
      // Monsoon Dusk Chhat & Clockwork Hall (`Frame 0` canonical state!)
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
    // SHOT-SPECIFIC ACTOR & PROP STAGING (ZERO FLOATING / ZERO CLIPPING!)
    // -----------------------------------------------------------------------
    if (setChhat.visible) {
      const loopReturn = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI'
        ? THREE.MathUtils.smoothstep(frame, TOTAL_FRAMES - 38, TOTAL_FRAMES - 1)
        : 0.0;

      heroEmptyChairGroup.visible = shotId === 'S13_EMPTY_CHAIR_MOURNERS';
      s02ChaiTableGroup.visible = shotId === 'S02_CHHAT_CHAI_SAWAL';
      bulbGroup.visible = shotId !== 'S13_EMPTY_CHAIR_MOURNERS' && (shotId !== 'S14_JANAZAH_FAJR_INNA_LILLAHI' || loopReturn > 0.35);
      warmWindows.visible = shotId !== 'S14_JANAZAH_FAJR_INNA_LILLAHI' || loopReturn > 0.4;

      if (shotId === 'S12_SOLITARY_MONSOON_RAIN') {
        // Real standing upright pose with feet planted at y=0.00m!
        chhatGlb.byName.CharpaiWoodFrame.visible = false;
        chhatGlb.byName.CharpaiJuteWeave.visible = false;
        chhatGlb.byName.CeramicChaiCup.visible = false;
        janazahGroup.visible = false;
        verandaPropsGroup.visible = true;
        phoneTableGroup.position.set(-0.65, 0.0, 0.92);

        elderChar.rig.visible = true;
        elderChar.rig.position.set(0.0, 0.0, 0.25);
        elderChar.rig.rotation.y = 0.0;
        poseElderStanding(elderChar, breath, null, 0.20);
      } else if (shotId === 'S13_EMPTY_CHAIR_MOURNERS') {
        chhatGlb.byName.CharpaiWoodFrame.visible = false;
        chhatGlb.byName.CharpaiJuteWeave.visible = false;
        chhatGlb.byName.CeramicChaiCup.visible = false;
        janazahGroup.visible = false;
        verandaPropsGroup.visible = true;
        phoneTableGroup.position.set(-0.56, 0.0, 0.36);

        // 4 solemn white-kurta neighbors standing respectfully further back ("Acha insan tha")
        const spots = [[-1.12, -1.78, 0.28], [-0.38, -2.05, 0.10], [0.44, -2.02, -0.12], [1.14, -1.75, -0.28]];
        for (let i = 0; i < 4; i++) {
          const cc = crowdChars[i];
          cc.rig.visible = true;
          cc.rig.position.set(spots[i][0], 0.0, spots[i][1]);
          cc.rig.rotation.y = spots[i][2];
          poseElderStanding(cc, 0.0, null, 0.26);
          cc.actor.setBoneDelta('LeftArm', 1.12, 0.26, 0.22);
          cc.actor.setBoneDelta('RightArm', 1.12, -0.26, -0.22);
          cc.actor.setBoneDelta('LeftForeArm', 0.20, 0.0, 0.92);
          cc.actor.setBoneDelta('RightForeArm', 0.20, 0.0, -0.92);
        }
      } else if (shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI') {
        chhatGlb.byName.CharpaiWoodFrame.visible = true;
        chhatGlb.byName.CharpaiJuteWeave.visible = true;
        chhatGlb.byName.CeramicChaiCup.visible = loopReturn >= 0.45;
        verandaPropsGroup.visible = false;
        janazahGroup.visible = loopReturn < 0.55;

        // Open Fajr mosque horizon behind the rose-covered Janazah bier, then seamless Frame 0 convergence!
        if (loopReturn >= 0.55) {
          elderChar.rig.visible = true;
          elderChar.rig.position.set(0.0, 0.0, 0.26);
          elderChar.rig.rotation.y = 0.0;
          poseElderSeated(elderChar, breath, 0.16, 0.0);
        }
      } else if (shotId === 'S10_SILENT_PHONE_2AM_HAND') {
        chhatGlb.byName.CharpaiWoodFrame.visible = false;
        chhatGlb.byName.CharpaiJuteWeave.visible = false;
        chhatGlb.byName.CeramicChaiCup.visible = false;
        janazahGroup.visible = false;
        verandaPropsGroup.visible = true;
        phoneTableGroup.position.set(-0.18, 0.0, 0.65);
      } else {
        // S01, S02, S07: Living Elder Father seated on front half of charpai (z=+0.26 -> knees drape cleanly over front rail!)
        chhatGlb.byName.CharpaiWoodFrame.visible = true;
        chhatGlb.byName.CharpaiJuteWeave.visible = true;
        chhatGlb.byName.CeramicChaiCup.visible = shotId !== 'S02_CHHAT_CHAI_SAWAL';
        janazahGroup.visible = false;
        verandaPropsGroup.visible = false;

        elderChar.rig.visible = true;
        elderChar.rig.position.set(0.0, 0.0, 0.26);
        elderChar.rig.rotation.y = 0.0;

        let headPitch = 0.16;
        let headYaw = 0.0;
        if (shotId === 'S02_CHHAT_CHAI_SAWAL') {
          headYaw = 0.16 * THREE.MathUtils.smoothstep(tSec, 1.5, 3.6);
          headPitch = 0.10;
        } else if (shotId === 'S07_ELDER_REMBRANDT_EYES') {
          // Slow piercing head lift from bowed (0.22) to direct eye contact (-0.04)!
          headPitch = THREE.MathUtils.lerp(0.22, -0.04, THREE.MathUtils.smoothstep(tSec, 11.1, 13.5));
        }
        poseElderSeated(elderChar, breath, headPitch, headYaw);
      }
    }

    // S03 Shaadi Stage Puppet Strings Choreography
    if (setShaadi.visible) {
      const pull = Math.sin(tSec * 2.8);
      const hands = shaadiGlb.byName.GiantPointingHands;
      const strings = shaadiGlb.byName.BrassPuppetStrings;
      if (hands) hands.position.y = 0.05 * pull;
      if (strings) strings.rotation.z = 0.035 * pull;

      groomChar.actor.resetAll();
      groomChar.actor.setBoneDelta('Spine', 0.06, 0.0, 0.0);
      groomChar.actor.setBoneDelta('Head', 0.14 + 0.05 * Math.cos(tSec * 2.2), 0.05, 0.0);
      groomChar.actor.setBoneDelta('LeftArm', 0.88 - 0.12 * pull, 0.16, 0.18);
      groomChar.actor.setBoneDelta('RightArm', 0.88 + 0.12 * pull, -0.16, -0.18);
      groomChar.actor.setBoneDelta('LeftForeArm', 0.25, 0.0, 0.88 + 0.16 * pull);
      groomChar.actor.setBoneDelta('RightForeArm', 0.25, 0.0, -0.88 + 0.16 * pull);
      groomChar.actor.setBoneDelta('LeftUpLeg', -1.38, 0.05, -0.04);
      groomChar.actor.setBoneDelta('RightUpLeg', -1.38, -0.05, 0.04);
      groomChar.actor.setBoneDelta('LeftLeg', 1.38, 0.0, 0.0);
      groomChar.actor.setBoneDelta('RightLeg', 1.38, 0.0, 0.0);
      groomChar.actor.root.position.set(0, -0.21, 0);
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
        // S04 ("jinke Bache hen"): Father standing warmly right beside his seated son at the study desk!
        elderChar.rig.position.set(-0.26, 0.0, -0.34);
        elderChar.rig.rotation.y = 0.28;
        poseElderStanding(elderChar, breath, null, 0.18);
        elderChar.actor.setBoneDelta('RightArm', 0.78, -0.22, -0.42);
        elderChar.actor.setBoneDelta('RightForeArm', 0.18, 0.0, -0.48);
      } else {
        // S11 ("bata kis tension me he"): Seated at 3AM desk (x=+0.22) clutching forehead next to crashing scale (x=-0.54)!
        elderChar.rig.position.set(0.22, 0.0, -0.36);
        elderChar.rig.rotation.y = 0.0;
        poseHeadInHandsDesk(elderChar, breath);

        // Indifferent real rigged human walkers strolling past outside the night window (`z = -1.85m`) without looking!
        for (let i = 0; i < 3; i++) {
          const cc = crowdChars[i];
          cc.rig.visible = true;
          const xWalk = -1.9 + ((tSec * 0.85 + i * 1.35) % 3.8);
          cc.rig.position.set(xWalk, 0.0, -1.88 - (i % 2) * 0.34);
          cc.rig.rotation.y = Math.PI * 0.5;
          poseElderStanding(cc, 0.0, tSec * 4.6 + i * 1.7, 0.06);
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

    // S05 Walking Decades Corridor & S06 Shadowy Pointing "Log" Figures!
    if (setClockwork.visible) {
      const hands = clockGlb.byName.ClockHandsPivot;
      const pend = clockGlb.byName.ClockPendulum;
      if (hands) hands.rotation.z = -tSec * 1.85;
      if (pend) pend.rotation.z = Math.sin(tSec * Math.PI * 2.0) * 0.28;
      if (clockGlb.byName.IronBurdenScale) clockGlb.byName.IronBurdenScale.visible = false;

      const isPointing = shotId === 'S06_SHADOW_LOG_POINTING';
      elderChar.rig.visible = true;
      elderChar.rig.rotation.y = 0.0;
      if (!isPointing) {
        // S05: Walking forward down the colonnade as decades race behind him!
        const zWalk = THREE.MathUtils.lerp(-0.55, 0.45, THREE.MathUtils.clamp((tSec - 6.5) / 2.1, 0, 1));
        elderChar.rig.position.set(0.0, 0.0, zWalk);
        poseElderStanding(elderChar, breath, tSec * 4.4, 0.18);
      } else {
        // S06: Bowed under 4 judgmental "Log" figures arranged in an accusatory semi-circle inside 9:16!
        elderChar.rig.position.set(0.0, 0.0, 0.28);
        poseElderStanding(elderChar, breath, null, 0.34);

        const pSpots = [
          [-0.86, -0.58, 0.72],
          [-0.44, -1.05, 0.35],
          [0.44, -1.05, -0.35],
          [0.86, -0.58, -0.72],
        ];
        for (let i = 0; i < 4; i++) {
          const cc = crowdChars[i];
          cc.rig.visible = true;
          cc.rig.position.set(pSpots[i][0], 0.0, pSpots[i][1]);
          cc.rig.rotation.y = pSpots[i][2];
          poseElderStanding(cc, 0.0, null, 0.12);
          // Raised accusatory arm pointing straight inward at the bowed father!
          if (i < 2) {
            cc.actor.setBoneDelta('RightArm', 0.25, -0.15, -1.15);
            cc.actor.setBoneDelta('RightForeArm', 0.05, 0.0, -0.08);
          } else {
            cc.actor.setBoneDelta('LeftArm', 0.25, 0.15, 1.15);
            cc.actor.setBoneDelta('LeftForeArm', 0.05, 0.0, 0.08);
          }
        }
      }
    }

    // S08 & S09 Sleek Thin Dark Smoked-Obsidian Mirror + 240Hz Bullet-Time Shatter!
    if (setVoronoi.visible) {
      const vMeta = physBake.meta.voronoiShatter;
      const trigF = vMeta.triggerFrame;
      const localF = frame < trigF
        ? 20.0
        : THREE.MathUtils.clamp(21.55 + (frame - trigF) * 0.064, 20.0, vMeta.frames - 1.001);

      // In S08 (pre-shatter), Elder Father stands backlit on the wet marble gazing up at the giant Smoked Mirror!
      if (shotId === 'S08_SMOKED_MIRROR_VACUUM' && frame < trigF - 2) {
        elderChar.rig.visible = true;
        elderChar.rig.position.set(0.46, 0.0, 1.45);
        elderChar.rig.rotation.y = Math.PI - 0.26;
        poseElderStanding(elderChar, breath, null, -0.08);
      }

      const crackGlow = shotId === 'S08_SMOKED_MIRROR_VACUUM'
        ? 0.04 + Math.pow(THREE.MathUtils.smoothstep(frame, trigF - 58, trigF - 1), 1.6) * 0.42
        : Math.max(0.06, 0.36 - (frame - trigF) * 0.006);

      for (let i = 0; i < voronoiShardMeshes.length; i++) {
        const sm = voronoiShardMeshes[i];
        sampleSubframeRigidBody(_tmpPos, _tmpQuat, localF, i, 7, vMeta.bodyCount, vMeta.frames, voronoiFloats);
        sm.position.copy(_tmpPos);
        sm.quaternion.copy(_tmpQuat);
        if (sm.material && sm.material.uniforms && sm.material.uniforms.uEmissive) {
          // Subtle glowing fracture veins only on accent shards so dark mirror stays deep obsidian!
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

    // Atmospheric Curl-Noise Visibility
    const isRainy = (
      setId === 'SET_DESI_CHHAT_COURTYARD' &&
      shotId !== 'S13_EMPTY_CHAIR_MOURNERS' &&
      (shotId !== 'S14_JANAZAH_FAJR_INNA_LILLAHI' || frame >= TOTAL_FRAMES - 32)
    );
    rainField.mesh.visible = isRainy;
    mistField.mesh.visible = true;
    incenseField.mesh.visible = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI' && frame < TOTAL_FRAMES - 30;
    petalField.mesh.visible = (
      shotId === 'S13_EMPTY_CHAIR_MOURNERS' ||
      (shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI' && frame < TOTAL_FRAMES - 28)
    );

    const isExactLoopWindow = (frame === 0 || frame >= TOTAL_FRAMES - 32);
    const curlTime = isExactLoopWindow ? Math.sin(loopPhase) * 2.4 : tSec;
    rainField.update(curlTime, state.camPos);
    mistField.update(curlTime, state.camPos);
    if (incenseField.mesh.visible) incenseField.update(tSec, state.camPos);
    if (petalField.mesh.visible) petalField.update(tSec, state.camPos);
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
    phoneWorldAnchor: new THREE.Vector3(-0.26, 0.60, 0.69),
  };
}
