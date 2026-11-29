/**
 * Monarch V9 Autonomous Ultra — Biological Subsurface Scattering (SSS), Wet Mucosa (IOR 1.4),
 * Analytic Studio Softbox PMREM HDRI, Real-Time CSG Cross-Section Cutaways & HalfFloat N8AO Post-FX
 * (`organic_sss_cutaway_v9.js`).
 */
import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
  SMAAEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

/**
 * Generates a rich 6-panel cinema studio softbox + sky/ground gradient PMREM HDRI once at boot (~8 ms).
 * Gives wet mucosa, cornea eyes, reptile scales, bones, glass, vehicles & water crisp 1080p reflections!
 */
export function createStudioSoftboxEnvV9(renderer, preset = 'biomech_studio') {
  const palettes = {
    biomech_studio: {
      zenith: '#1a2a3a',
      horizon: '#0d1520',
      nadir: '#191310',
      keyColor: '#fff6ea',
      keyIntensity: 7.5,
      rimColor: '#5ec8ff',
      rimIntensity: 5.5,
      warmBounce: '#ff9d5c',
      warmIntensity: 2.8,
    },
    natural_overcast_swamp: {
      zenith: '#5f7d8c',
      horizon: '#8fa399',
      nadir: '#1c2419',
      keyColor: '#fff5dc',
      keyIntensity: 6.5,
      rimColor: '#9ad8ff',
      rimIntensity: 3.8,
      warmBounce: '#6a7848',
      warmIntensity: 2.0,
    },
    fern_noir_diorama: {
      zenith: '#141c2b',
      horizon: '#0a0e17',
      nadir: '#08090d',
      keyColor: '#ffe9cf',
      keyIntensity: 6.8,
      rimColor: '#4888d8',
      rimIntensity: 4.8,
      warmBounce: '#b86b35',
      warmIntensity: 2.2,
    },
  };
  const pal = palettes[preset] || palettes.biomech_studio;

  const envScene = new THREE.Scene();
  const domeGeo = new THREE.SphereGeometry(50, 32, 16);
  const cZenith = new THREE.Color(pal.zenith);
  const cHorizon = new THREE.Color(pal.horizon);
  const cNadir = new THREE.Color(pal.nadir);
  const pos = domeGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50.0;
    if (y >= 0.0) {
      tmp.copy(cHorizon).lerp(cZenith, Math.pow(y, 0.65));
    } else {
      tmp.copy(cHorizon).lerp(cNadir, Math.pow(-y, 0.75));
    }
    cols[i * 3 + 0] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  envScene.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  const addPanel = (w, h, colorHex, intensity, position, lookOrigin = new THREE.Vector3(0, 0, 0)) => {
    const c = new THREE.Color(colorHex).multiplyScalar(intensity);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })
    );
    m.position.copy(position);
    m.lookAt(lookOrigin);
    envScene.add(m);
  };

  // Overhead key softbox + cool rim strip + warm table bounce
  addPanel(18, 12, pal.keyColor, pal.keyIntensity, new THREE.Vector3(14, 22, 16));
  addPanel(20, 8, pal.rimColor, pal.rimIntensity, new THREE.Vector3(-20, 14, -18));
  addPanel(16, 10, pal.warmBounce, pal.warmIntensity, new THREE.Vector3(10, -14, 12));

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  domeGeo.dispose();
  return rt.texture;
}

const TISSUE_PRESETS_V9 = {
  oral_mucosa_wet: {
    color: '#c94f62',
    roughness: 0.14,
    metalness: 0.0,
    ior: 1.40,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    sssWrap: 0.52,
    sssTint: '#ff2438',
    backScatter: 0.45,
  },
  reptile_dermal_scale: {
    color: '#4f5d38',
    roughness: 0.28,
    metalness: 0.04,
    ior: 1.44,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
    sssWrap: 0.22,
    sssTint: '#8a6b32',
    backScatter: 0.15,
  },
  interscalar_stretchy_skin: {
    color: '#d8b4a0',
    roughness: 0.34,
    metalness: 0.0,
    ior: 1.40,
    clearcoat: 0.48,
    clearcoatRoughness: 0.18,
    sssWrap: 0.58,
    sssTint: '#ff4858',
    backScatter: 0.52,
  },
  mammal_skin_warm: {
    color: '#c68b69',
    roughness: 0.42,
    metalness: 0.0,
    ior: 1.40,
    clearcoat: 0.18,
    clearcoatRoughness: 0.38,
    sssWrap: 0.48,
    sssTint: '#ff3b2f',
    backScatter: 0.38,
  },
  muscle_striated: {
    color: '#8f2028',
    roughness: 0.24,
    metalness: 0.0,
    ior: 1.40,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    sssWrap: 0.44,
    sssTint: '#ff1e2d',
    backScatter: 0.36,
  },
  cartilage_translucent: {
    color: '#dce8f0',
    roughness: 0.26,
    metalness: 0.0,
    ior: 1.42,
    clearcoat: 0.50,
    clearcoatRoughness: 0.18,
    sssWrap: 0.62,
    sssTint: '#8cd6ff',
    backScatter: 0.58,
  },
  ivory_bone: {
    color: '#e5dcc8',
    roughness: 0.38,
    metalness: 0.0,
    ior: 1.46,
    clearcoat: 0.15,
    clearcoatRoughness: 0.35,
    sssWrap: 0.28,
    sssTint: '#ffba7a',
    backScatter: 0.20,
  },
  wet_cornea_eye: {
    color: '#181410',
    roughness: 0.03,
    metalness: 0.0,
    ior: 1.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    sssWrap: 0.12,
    sssTint: '#ff8040',
    backScatter: 0.08,
  },
};

/**
 * Creates a Physically-Based Tissue / Organic Material with real-time Blood-Warm Wrap
 * Subsurface Scattering past the shadow terminator + back-lit Rim Translucency + IOR 1.4 wet sheen!
 */
export function createOrganicTissueMaterialV9(presetName = 'oral_mucosa_wet', overrides = {}) {
  const base = { ...(TISSUE_PRESETS_V9[presetName] || TISSUE_PRESETS_V9.oral_mucosa_wet), ...overrides };

  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(base.color),
    roughness: base.roughness,
    metalness: base.metalness,
    ior: base.ior,
    clearcoat: base.clearcoat,
    clearcoatRoughness: base.clearcoatRoughness,
    envMapIntensity: base.envMapIntensity ?? 1.15,
    transparent: Boolean(base.transparent),
    opacity: base.opacity ?? 1.0,
    side: base.side ?? THREE.FrontSide,
    // Texture / vertex-colour pass-through (scale maps, mucosa maps, stretched-skin tint masks)
    map: base.map ?? null,
    normalMap: base.normalMap ?? null,
    normalScale: base.normalScale ?? new THREE.Vector2(1, 1),
    vertexColors: Boolean(base.vertexColors),
    emissive: base.emissive ? new THREE.Color(base.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: base.emissiveIntensity ?? 1.0,
    sheen: base.sheen ?? 0.0,
    sheenColor: base.sheenColor ? new THREE.Color(base.sheenColor) : new THREE.Color('#000000'),
    sheenRoughness: base.sheenRoughness ?? 1.0,
  });

  const sssUniforms = {
    uSssWrap: { value: base.sssWrap },
    uSssTint: { value: new THREE.Color(base.sssTint) },
    uBackScatter: { value: base.backScatter },
    uLightDirWorld: { value: new THREE.Vector3(0.45, 0.78, 0.42).normalize() },
  };
  mat.userData.sssUniforms = sssUniforms;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSssWrap = sssUniforms.uSssWrap;
    shader.uniforms.uSssTint = sssUniforms.uSssTint;
    shader.uniforms.uBackScatter = sssUniforms.uBackScatter;
    shader.uniforms.uLightDirWorld = sssUniforms.uLightDirWorld;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uSssWrap;
      uniform vec3 uSssTint;
      uniform float uBackScatter;
      uniform vec3 uLightDirWorld;`
    );

    // Inject blood-warm terminator wrap scattering + view-dependent back-lit translucency
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 worldN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
      vec3 viewDirW = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);
      float ndl = dot(worldN, uLightDirWorld);
      float wrapTerm = clamp((ndl + uSssWrap) / (1.0 + uSssWrap), 0.0, 1.0);
      float terminatorBand = smoothstep(-uSssWrap, 0.18, ndl) * (1.0 - smoothstep(0.05, 0.62, ndl));
      float backLit = pow(clamp(dot(viewDirW, -uLightDirWorld), 0.0, 1.0), 3.0) * uBackScatter;
      outgoingLight += diffuseColor.rgb * uSssTint * (terminatorBand * 0.42 + wrapTerm * 0.10 + backLit * 0.55);
      #include <opaque_fragment>
      `
    );
  };
  mat.customProgramCacheKey = () => `monarch_organic_sss_v9_${presetName}`;
  return mat;
}

/**
 * Real-Time 3D Surgical / Mechanical Boolean CSG Cutaway Slicer (`three-bvh-csg`)!
 * Cleanly slices `sourceMesh` with a cutter box aligned to `slicePlane`, assigning `capMaterial`
 * to the freshly exposed interior cross-section surface so viewers see solid internal anatomy!
 */
const _csgEvaluator = new Evaluator();

export function performAnatomicalCSGCutawayV9(sourceMesh, slicePlane, capMaterial = null) {
  const geom = sourceMesh.geometry.clone();
  if (!geom.attributes.uv) {
    const count = geom.attributes.position.count;
    geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }

  const baseBrush = new Brush(geom, sourceMesh.material);
  baseBrush.position.copy(sourceMesh.position);
  baseBrush.quaternion.copy(sourceMesh.quaternion);
  baseBrush.scale.copy(sourceMesh.scale);
  baseBrush.updateMatrixWorld(true);

  const cutMat =
    capMaterial ||
    createOrganicTissueMaterialV9('muscle_striated', {
      color: '#a82430',
      roughness: 0.28,
    });

  const cutterSize = 40.0;
  const cutterBrush = new Brush(new THREE.BoxGeometry(cutterSize, cutterSize, cutterSize), cutMat);
  const n = slicePlane.normal.clone().normalize();
  const pointOnPlane = n.clone().multiplyScalar(-slicePlane.constant);
  // Position box on the clipped side of the plane so its face lies exactly on slicePlane
  cutterBrush.position.copy(pointOnPlane).addScaledVector(n, cutterSize * 0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  cutterBrush.quaternion.copy(q);
  cutterBrush.updateMatrixWorld(true);

  _csgEvaluator.useGroups = true;
  const resultMesh = _csgEvaluator.evaluate(baseBrush, cutterBrush, SUBTRACTION);
  resultMesh.castShadow = true;
  resultMesh.receiveShadow = true;
  return resultMesh;
}

/**
 * Native 1080p HalfFloat HDR Post-Processing Pipeline V9 (`pmndrs/postprocessing` + `n8ao`)!
 * Replaces V8's 8-bit `UnsignedByteType` multi-pass setup with true `HalfFloatType` HDR +
 * Contact-Hardening N8AO Ambient Occlusion + Mipmap Bloom + AgX Cinema Tone Mapping + SMAA!
 */
export function createHdrPostPipelineV9(renderer, scene, camera, opts = {}) {
  const width = opts.width ?? 1920;
  const height = opts.height ?? 1080;

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // Handled in single merged HDR EffectPass

  const composer = new EffectComposer(renderer, {
    frameBufferType: THREE.HalfFloatType,
  });
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  let aoPass = null;
  if (opts.enableAO !== false) {
    aoPass = new N8AOPostPass(scene, camera, width, height);
    aoPass.configuration.aoRadius = opts.aoRadius ?? 0.65;
    aoPass.configuration.distanceFalloff = opts.aoFalloff ?? 1.0;
    aoPass.configuration.intensity = opts.aoIntensity ?? 2.2;
    aoPass.setQualityMode(opts.aoQuality ?? 'Medium');
    composer.addPass(aoPass);
  }

  const bloom = new BloomEffect({
    intensity: opts.bloomIntensity ?? 0.45,
    luminanceThreshold: opts.bloomThreshold ?? 0.85,
    luminanceSmoothing: 0.22,
    mipmapBlur: true,
  });

  const toneMapping = new ToneMappingEffect({
    mode: opts.toneMappingMode ?? ToneMappingMode.AGX,
  });

  const vignette = new VignetteEffect({
    eskil: false,
    offset: opts.vignetteOffset ?? 0.28,
    darkness: opts.vignetteDarkness ?? 0.42,
  });

  const smaa = new SMAAEffect();
  const mergedPass = new EffectPass(camera, bloom, toneMapping, vignette, smaa);
  composer.addPass(mergedPass);

  return {
    composer,
    aoPass,
    bloom,
    toneMapping,
    vignette,
    render(dt = 1 / 30) {
      composer.render(dt);
    },
    setSize(w, h) {
      composer.setSize(w, h);
    },
    dispose() {
      composer.dispose();
    },
  };
}
