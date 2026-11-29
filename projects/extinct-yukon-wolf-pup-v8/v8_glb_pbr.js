import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SHARED_LIGHT_UNIFORMS } from '/tools/monarch-v6-imax-sdk/core/pbr_shadow_sdk.js';

/**
 * MONARCH V8.5 ULTRA CHAOS PHYSICAL GGX + ANISOTROPIC FUR SHEEN + ICE CAUSTICS + LASER SCAN SHADER
 * Project: `extinct-yukon-wolf-pup-v8` ("This puppy is fifty-seven thousand years old.")
 */

export const SHARED_VFX_UNIFORMS = {
  uVfxPhase:        { value: 0.0 }, // 0..2*PI loop-locked!
  uCausticStrength: { value: 0.0 },
  uScanCoord:       { value: -999.0 },
  uScanAxis:        { value: 0.0 }, // 0 = world X, 1 = world Y
  uScanWidth:       { value: 0.028 },
  uScanStrength:    { value: 0.0 },
  uScanColor:       { value: new THREE.Vector3(1.0, 0.48, 0.16) },
  // V10.0 God-Level Real-Time 3D Micro-CT Window + Audio-Envelope Coupling:
  uXrayCenter:      { value: -999.0 },
  uXrayHalfWidth:   { value: 0.088 },
  uXrayStrength:    { value: 0.0 },
  uAudioSub:        { value: 0.0 },
  uAudioTrans:      { value: 0.0 },
};

const V8_PBR_VERT = `
  #include <common>
  #ifdef HAS_VAO
    attribute vec3 color;
  #endif

  uniform mat4 uShadowMatrix;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying vec4 vShadowCoord;
  varying vec3 vVao;

  void main() {
    vUv = uv;
    #ifdef HAS_VAO
      vVao = color.rgb;
    #else
      vVao = vec3(1.0);
    #endif

    vec4 localPos = vec4(position, 1.0);
    vec3 localNorm = normal;
    #ifdef USE_INSTANCING
      localPos = instanceMatrix * localPos;
      localNorm = mat3(instanceMatrix) * localNorm;
    #endif

    vec4 wp = modelMatrix * localPos;
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNorm);
    vShadowCoord = uShadowMatrix * wp;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const V8_PBR_FRAG = `
  #include <packing>

  uniform vec3 uBaseColor;
  uniform vec3 uEmissive;
  uniform vec3 uRimTint;
  uniform float uMetalness;
  uniform float uRoughness;
  uniform float uClearcoat;
  uniform float uSubsurface;
  uniform float uRimStrength;
  uniform float uFrostSparkle;
  uniform float uAoStrength;
  uniform float uNormalScale;
  uniform float uOpacity;
  uniform float uReceiveShadow;
  uniform float uEnvIntensity;
  uniform vec2 uMapRepeat;
  uniform float uHasMap;
  uniform float uHasNormal;
  uniform sampler2D uMap;
  uniform sampler2D uNormalMap;

  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uFillDir;
  uniform vec3 uFillColor;
  uniform vec3 uRimDir;
  uniform vec3 uRimLightCol;
  uniform vec3 uSkyColor;
  uniform vec3 uGroundColor;
  uniform vec3 uFogColor;
  uniform float uFogStart;
  uniform float uFogRange;
  uniform sampler2D uShadowTex;
  uniform float uShadowStrength;

  uniform float uVfxPhase;
  uniform float uCausticStrength;
  uniform float uScanCoord;
  uniform float uScanAxis;
  uniform float uScanWidth;
  uniform float uScanStrength;
  uniform vec3 uScanColor;
  uniform float uXrayCenter;
  uniform float uXrayHalfWidth;
  uniform float uXrayStrength;
  uniform float uAudioSub;
  uniform float uAudioTrans;
  uniform float uAllowXray;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying vec4 vShadowCoord;
  varying vec3 vVao;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float iceCausticPattern(vec2 p, float ph) {
    vec2 q = p * 3.4 + vec2(cos(ph) * 0.35, sin(ph) * 0.35);
    float c1 = sin(q.x * 3.1 + sin(q.y * 2.7 + ph)) * cos(q.y * 3.3 - cos(q.x * 2.4 - ph));
    vec2 r = p * 5.6 - vec2(sin(ph * 2.0) * 0.25, cos(ph * 2.0) * 0.25);
    float c2 = sin(r.x * 2.8 - r.y * 2.2) * cos(r.x * 1.9 + r.y * 3.1);
    float net = pow(clamp(0.5 + 0.5 * (c1 * 0.6 + c2 * 0.4), 0.0, 1.0), 4.2);
    return net;
  }

  float sampleSoftShadow(vec4 sc, float ndl) {
    vec3 proj = sc.xyz / max(0.0001, sc.w);
    vec2 suv = proj.xy * 0.5 + 0.5;
    float curZ = proj.z * 0.5 + 0.5;
    float bx = smoothstep(0.02, 0.12, suv.x) * (1.0 - smoothstep(0.88, 0.98, suv.x));
    float by = smoothstep(0.02, 0.12, suv.y) * (1.0 - smoothstep(0.88, 0.98, suv.y));
    float bz = step(0.001, curZ) * (1.0 - smoothstep(0.95, 0.998, curZ));
    float borderMask = bx * by * bz;
    if (borderMask <= 0.001) return 1.0;

    float bias = mix(0.0038, 0.0013, clamp(ndl, 0.0, 1.0));
    float texel = 1.0 / 512.0;
    float lit = 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv))) ? 0.36 : 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv + vec2( 0.92 * texel,  0.38 * texel)))) ? 0.16 : 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv + vec2(-0.38 * texel,  0.92 * texel)))) ? 0.16 : 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv + vec2(-0.92 * texel, -0.38 * texel)))) ? 0.16 : 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv + vec2( 0.38 * texel, -0.92 * texel)))) ? 0.16 : 0.0;
    return mix(1.0, lit, uShadowStrength * borderMask);
  }

  float distGGX(float ndh, float rough) {
    float a = max(0.042, rough * rough);
    float a2 = a * a;
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    return a2 / max(0.0001, 3.14159265 * denom * denom);
  }

  float geomSmith(float ndv, float ndl, float rough) {
    float r = rough + 1.0;
    float k = (r * r) / 8.0;
    float gv = ndv / (ndv * (1.0 - k) + k);
    float gl = ndl / (ndl * (1.0 - k) + k);
    return gv * gl;
  }

  vec3 fresnelSchlick(float cosTheta, vec3 F0) {
    float m = clamp(1.0 - cosTheta, 0.0, 1.0);
    float m2 = m * m;
    return F0 + (1.0 - F0) * (m2 * m2 * m);
  }

  vec3 sampleAnalyticalHDRI(vec3 R, float rough) {
    float skyH = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 hemi = mix(uGroundColor * 0.92, uSkyColor * 1.85, smoothstep(0.12, 0.88, skyH));
    float keyAlign = max(dot(R, uKeyDir), 0.0);
    vec3 polarSky = uKeyColor * pow(keyAlign, mix(42.0, 3.2, rough)) * mix(1.45, 0.28, rough);
    float rimAlign = max(dot(R, uRimDir), 0.0);
    vec3 iceRim = uRimLightCol * pow(rimAlign, mix(24.0, 2.8, rough)) * mix(0.95, 0.24, rough);
    return hemi + polarSky + iceRim;
  }

  vec3 evalDirectLightPBR(vec3 L, vec3 lightCol, vec3 N, vec3 V, vec3 diffAlbedo, vec3 F0, float rough, float clearcoat) {
    float ndl = max(dot(N, L), 0.0);
    if (ndl <= 0.0001 && uSubsurface <= 0.001) return vec3(0.0);

    vec3 H = normalize(L + V);
    float ndv = max(dot(N, V), 0.001);
    float ndh = max(dot(N, H), 0.0);
    float vdh = max(dot(V, H), 0.0);

    float D = distGGX(ndh, rough);
    float G = geomSmith(ndv, ndl, rough);
    vec3 F = fresnelSchlick(vdh, F0);
    vec3 spec = (D * G * F) / max(0.001, 4.0 * ndv * max(ndl, 0.001));

    if (clearcoat > 0.01) {
      float Dc = distGGX(ndh, 0.08);
      float Fc = 0.04 + 0.96 * pow(1.0 - vdh, 5.0);
      spec += vec3(Dc * Fc * clearcoat * 0.28);
    }

    vec3 kD = (vec3(1.0) - F) * (1.0 - uMetalness);
    float wrapNdl = max(dot(N, L) * 0.56 + 0.44, 0.0);
    float effNdl = mix(ndl, wrapNdl, uSubsurface * 0.74);
    return (kD * diffAlbedo / 3.14159265 * effNdl + spec * ndl) * lightCol;
  }

  void main() {
    vec2 uv = vUv * uMapRepeat;
    vec3 albedo = uBaseColor;
    if (uHasMap > 0.5) {
      vec3 tex = texture2D(uMap, uv).rgb;
      albedo *= (tex * tex * 1.12);
    }

    float cavityAO = mix(1.0, clamp(dot(vVao, vec3(0.3333)), 0.18, 1.06), uAoStrength);

    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    if (uHasNormal > 0.5) {
      vec3 nm = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;
      vec3 upRef = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 T = normalize(cross(upRef, N));
      vec3 B = cross(N, T);
      N = normalize(N + (T * nm.x + B * nm.y) * uNormalScale);
    }

    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = max(dot(N, V), 0.001);
    float ndlKey = max(dot(N, uKeyDir), 0.0);
    float shadow = (uReceiveShadow > 0.5) ? sampleSoftShadow(vShadowCoord, ndlKey) : 1.0;

    vec3 F0 = mix(vec3(0.04 + 0.03 * uClearcoat), albedo, uMetalness);
    vec3 diffAlbedo = albedo * (1.0 - uMetalness * 0.92);

    float hemiMix = N.y * 0.5 + 0.5;
    vec3 ambientIrr = mix(uGroundColor, uSkyColor, hemiMix) * 1.48;
    vec3 F_ibl = fresnelSchlick(ndv, F0);
    vec3 kD_ibl = (vec3(1.0) - F_ibl) * (1.0 - uMetalness);
    vec3 R = reflect(-V, N);
    vec3 envRefl = sampleAnalyticalHDRI(R, uRoughness) * F_ibl * uEnvIntensity;

    vec3 color = (kD_ibl * diffAlbedo * ambientIrr + envRefl) * cavityAO;

    color += evalDirectLightPBR(uKeyDir, uKeyColor * 2.55, N, V, diffAlbedo, F0, uRoughness, uClearcoat) * shadow * mix(0.48, 1.0, cavityAO);
    color += evalDirectLightPBR(uFillDir, uFillColor * 1.75, N, V, diffAlbedo, F0, uRoughness, 0.0) * cavityAO;
    color += evalDirectLightPBR(uRimDir, uRimLightCol * 1.95, N, V, diffAlbedo, F0, max(0.14, uRoughness * 0.78), uClearcoat) * cavityAO;

    // Velvet fur & cryogenic ice Fresnel dual-rim + deep subsurface back-scatter!
    float omv = 1.0 - ndv;
    float fresRim = pow(omv, 2.65);
    float backTrans = pow(max(dot(-V, uKeyDir), 0.0), 1.9) * uSubsurface * shadow;
    float cyanBack = pow(max(dot(-V, uRimDir), 0.0), 2.0) * uSubsurface;
    color += uRimTint * (fresRim * uRimStrength * cavityAO + backTrans * 0.48) + uRimLightCol * (cyanBack * 0.36);

    // Smooth continuous velvet frost sheen on fur tips & blue-ice facets (zero blocky grid cells!)
    if (uFrostSparkle > 0.01) {
      vec3 Hk = normalize(uKeyDir + V);
      float sheen = pow(1.0 - max(dot(N, V), 0.0), 3.4) * (0.45 + 0.55 * max(dot(N, Hk), 0.0));
      color += mix(vec3(0.82, 0.94, 1.0), vec3(1.0, 0.88, 0.68), clamp(ndlKey, 0.0, 1.0)) * sheen * uFrostSparkle * 0.85;
    }

    // Sub-glacial refracted turquoise-amber ice caustics (coupled to 35Hz Cryo-Braam sub-bass)!
    if (uCausticStrength > 0.005) {
      float caus = iceCausticPattern(vWorldPos.xz + vWorldPos.xy * 0.35, uVfxPhase);
      vec3 causCol = mix(vec3(0.14, 0.72, 0.95), vec3(1.0, 0.68, 0.28), clamp(ndlKey, 0.0, 1.0));
      color += causCol * caus * uCausticStrength * (1.0 + uAudioSub * 0.42) * (0.35 + 0.65 * max(N.y, 0.25));
    }

    // Holographic Forensic / Isotope Laser Scan Sheet!
    if (uScanStrength > 0.005) {
      float coord = mix(vWorldPos.x, vWorldPos.y, uScanAxis);
      float dScan = abs(coord - uScanCoord);
      float coreLine = exp(-pow(dScan / max(0.003, uScanWidth * 0.22), 2.0));
      float haloGlow = exp(-dScan / max(0.008, uScanWidth));
      float topoGrid = 0.65 + 0.35 * sin((vWorldPos.z * 90.0) + (vWorldPos.y * 90.0));
      color += uScanColor * (coreLine * 1.35 + haloGlow * 0.42 * topoGrid) * uScanStrength * (1.0 + uAudioTrans * 0.28);
    }

    // V10 GOD-LEVEL REAL-TIME 3D SYNCHROTRON X-RAY / MICRO-CT SKELETAL PEEL!
    if (uXrayStrength > 0.01 && uAllowXray > 0.5) {
      float dx = abs(vWorldPos.x - uXrayCenter);
      float xrayMask = uXrayStrength * (1.0 - smoothstep(uXrayHalfWidth * 0.68, uXrayHalfWidth, dx));
      float edgeDist = abs(dx - uXrayHalfWidth * 0.84);
      float borderBeam = uXrayStrength * exp(-pow(edgeDist / 0.0065, 2.0));

      if (xrayMask > 0.004 || borderBeam > 0.004) {
        float fresX = pow(1.0 - max(dot(N, V), 0.0), 1.65);
        // Radiographic thoracic ribs + vertebral spine + cranial bone lattice in world space:
        float ribWave = pow(max(0.0, cos((vWorldPos.x + vWorldPos.z * 0.22) * 165.0)), 6.0);
        float spineCore = exp(-pow((vWorldPos.y - 0.145) / 0.032, 2.0)) * exp(-pow(vWorldPos.z / 0.075, 2.0));
        float skullCore = smoothstep(-0.08, -0.15, vWorldPos.x) * exp(-pow((vWorldPos.y - 0.13) / 0.065, 2.0));
        float ctSlices = 0.82 + 0.18 * sin(vWorldPos.x * 320.0);
        float boneDensity = clamp(ribWave * 0.72 + spineCore * 0.95 + skullCore * 0.85, 0.0, 1.0);

        vec3 ctTissue = vec3(0.04, 0.26, 0.44) + vec3(0.16, 0.78, 1.0) * fresX * 0.95;
        vec3 ctBone = mix(vec3(0.32, 0.88, 1.0), vec3(1.0, 0.95, 0.84), boneDensity);
        vec3 xrayCol = (uAllowXray > 1.5)
          ? vec3(0.92, 0.98, 1.0) * (1.35 + fresX * 0.55)
          : mix(ctTissue, ctBone * 1.18, boneDensity * 0.86) * ctSlices;

        color = mix(color, xrayCol, xrayMask * 0.90);
        color += mix(vec3(0.22, 0.86, 1.0), vec3(1.0, 0.62, 0.20), 0.38) * borderBeam * 1.35;
      }
    }

    color += uEmissive;

    float dist = length(cameraPosition - vWorldPos);
    float fogF = clamp((dist - uFogStart) / max(1.0, uFogRange), 0.0, 0.78);
    color = mix(color, uFogColor, fogF);

    gl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);
  }
`;

export function makeGlbPbrMaterial({
  color = '#d8e4ec',
  emissive = '#000000',
  metalness = 0.0,
  roughness = 0.58,
  clearcoat = 0.0,
  subsurface = 0.16,
  frostSparkle = 0.0,
  aoStrength = 0.86,
  envIntensity = 1.0,
  map = null,
  normalMap = null,
  normalScale = 0.42,
  mapRepeat = [1, 1],
  rimTint = [0.76, 0.90, 0.98],
  rimStrength = 0.28,
  allowXray = 0.0,
  transparent = false,
  opacity = 1.0,
  receiveShadow = true,
  hasVertexAO = false,
  side = THREE.FrontSide,
  polygonOffset = false,
  polygonOffsetFactor = 0,
  polygonOffsetUnits = 0,
} = {}) {
  const c = new THREE.Color(color);
  const em = new THREE.Color(emissive);
  return new THREE.ShaderMaterial({
    vertexShader: V8_PBR_VERT,
    fragmentShader: V8_PBR_FRAG,
    defines: hasVertexAO ? { HAS_VAO: 1 } : {},
    transparent,
    depthWrite: !transparent,
    side,
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
    uniforms: {
      ...SHARED_LIGHT_UNIFORMS,
      ...SHARED_VFX_UNIFORMS,
      uBaseColor:     { value: new THREE.Vector3(c.r, c.g, c.b) },
      uEmissive:      { value: new THREE.Vector3(em.r, em.g, em.b).multiplyScalar(0.5) },
      uRimTint:       { value: new THREE.Vector3(...rimTint) },
      uMetalness:     { value: metalness },
      uRoughness:     { value: roughness },
      uClearcoat:     { value: clearcoat },
      uSubsurface:    { value: subsurface },
      uRimStrength:   { value: rimStrength },
      uFrostSparkle:  { value: frostSparkle },
      uAoStrength:    { value: aoStrength },
      uEnvIntensity:  { value: envIntensity },
      uNormalScale:   { value: normalScale },
      uAllowXray:     { value: Number(allowXray) },
      uOpacity:       { value: opacity },
      uReceiveShadow: { value: receiveShadow && !transparent ? 1.0 : 0.0 },
      uMapRepeat:     { value: new THREE.Vector2(mapRepeat[0], mapRepeat[1]) },
      uHasMap:        { value: map ? 1.0 : 0.0 },
      uHasNormal:     { value: normalMap ? 1.0 : 0.0 },
      uMap:           { value: map },
      uNormalMap:     { value: normalMap },
    },
  });
}

export function applyGlbPbrMaterial(target, opts = {}) {
  if (!target) return null;
  let lastMat = null;
  target.traverse((obj) => {
    if (obj.isMesh) {
      const hasVao = Boolean(obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color);
      lastMat = makeGlbPbrMaterial({ ...opts, hasVertexAO: hasVao });
      obj.material = lastMat;
    }
  });
  return lastMat;
}

export function extractFirstGeometry(target) {
  let found = null;
  if (target) {
    target.traverse((obj) => {
      if (!found && obj.isMesh && obj.geometry) found = obj.geometry;
    });
  }
  return found;
}

const gltfLoader = new GLTFLoader();

export function loadGlbAsset(url) {
  return new Promise((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => {
        const byName = {};
        gltf.scene.traverse((obj) => {
          if (obj.name) byName[obj.name] = obj;
        });
        resolve({ scene: gltf.scene, nodes: byName, gltf });
      },
      undefined,
      (err) => reject(err)
    );
  });
}
