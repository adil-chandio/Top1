import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SHARED_LIGHT_UNIFORMS } from '/tools/monarch-v6-imax-sdk/core/pbr_shadow_sdk.js';

/**
 * MONARCH V8.0 PHYSICAL GGX METALLIC-ROUGHNESS + HDRI REFLECTION + BAKED VERTEX-AO SHADER & `.glb` LOADER
 *
 * Compatible 1:1 with:
 *   - `SHARED_LIGHT_UNIFORMS` (`createTexelSnappedShadowRig` 30 Hz PCF shadows)
 *   - `createImaxOpticalPass` (`postfx_imax_sdk.js` expects `sqrt(clamp(linearColor, 0.0, 1.0))`)
 *   - `THREE.InstancedMesh` (`#ifdef USE_INSTANCING`)
 *   - Binary glTF 2.0 `.glb` `COLOR_0` baked Cavity & Ground Ambient Occlusion (`#ifdef HAS_VAO`)
 */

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

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying vec4 vShadowCoord;
  varying vec3 vVao;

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

  // Trowbridge-Reitz GGX normal distribution
  float distGGX(float ndh, float rough) {
    float a = max(0.045, rough * rough);
    float a2 = a * a;
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    return a2 / max(0.0001, 3.14159265 * denom * denom);
  }

  // Schlick-GGX geometry occlusion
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

  // Analytical 3-Zone Studio / Sunlit Barn Clerestory HDRI Reflection
  vec3 sampleAnalyticalHDRI(vec3 R, float rough) {
    float skyH = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 hemi = mix(uGroundColor * 0.85, uSkyColor * 1.65, smoothstep(0.15, 0.85, skyH));

    // Warm sunlit morning barn window softbox reflection
    float winAlign = max(dot(R, uKeyDir), 0.0);
    float winSharp = pow(winAlign, mix(42.0, 3.5, rough));
    vec3 windowLight = uKeyColor * winSharp * mix(1.35, 0.28, rough);

    // Cool/golden back-rim reflector strip
    float rimAlign = max(dot(R, uRimDir), 0.0);
    vec3 rimCard = uRimLightCol * pow(rimAlign, mix(24.0, 3.0, rough)) * mix(0.85, 0.22, rough);

    return hemi + windowLight + rimCard;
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

    // Optional wet biological / sapphire crystal clearcoat lobe
    if (clearcoat > 0.01) {
      float Dc = distGGX(ndh, 0.10);
      float Fc = 0.04 + 0.96 * pow(1.0 - vdh, 5.0);
      spec += vec3(Dc * Fc * clearcoat * 0.22);
    }

    vec3 kD = (vec3(1.0) - F) * (1.0 - uMetalness);
    // Subsurface wrap scatter for feathers, comb, yolk, mucosa & warm calcite shell
    float wrapNdl = max(dot(N, L) * 0.58 + 0.42, 0.0);
    float effNdl = mix(ndl, wrapNdl, uSubsurface * 0.65);

    return (kD * diffAlbedo / 3.14159265 * effNdl + spec * ndl) * lightCol;
  }

  void main() {
    vec2 uv = vUv * uMapRepeat;
    vec3 albedo = uBaseColor;
    if (uHasMap > 0.5) {
      vec3 tex = texture2D(uMap, uv).rgb;
      albedo *= (tex * tex * 1.06);
    }

    float cavityAO = mix(1.0, clamp(dot(vVao, vec3(0.3333)), 0.14, 1.05), uAoStrength);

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

    // 1. Ambient Hemisphere Diffuse + Analytical HDRI Specular IBL (modulated by baked Cavity AO!)
    float hemiMix = N.y * 0.5 + 0.5;
    vec3 ambientIrr = mix(uGroundColor, uSkyColor, hemiMix) * 1.35;
    vec3 F_ibl = fresnelSchlick(ndv, F0);
    vec3 kD_ibl = (vec3(1.0) - F_ibl) * (1.0 - uMetalness);
    vec3 R = reflect(-V, N);
    vec3 envRefl = sampleAnalyticalHDRI(R, uRoughness) * F_ibl * uEnvIntensity;

    vec3 color = (kD_ibl * diffAlbedo * ambientIrr + envRefl) * cavityAO;

    // 2. Key, Fill & Rim Direct Cook-Torrance GGX Lights
    color += evalDirectLightPBR(uKeyDir, uKeyColor * 2.35, N, V, diffAlbedo, F0, uRoughness, uClearcoat) * shadow * mix(0.45, 1.0, cavityAO);
    color += evalDirectLightPBR(uFillDir, uFillColor * 1.65, N, V, diffAlbedo, F0, uRoughness, 0.0) * cavityAO;
    color += evalDirectLightPBR(uRimDir, uRimLightCol * 1.75, N, V, diffAlbedo, F0, max(0.18, uRoughness * 0.8), uClearcoat) * cavityAO;

    // 3. Grazing Fresnel Silhouette Rim & Subsurface Back-Translucency
    float omv = 1.0 - ndv;
    float fresRim = omv * omv * omv;
    float backTrans = pow(max(dot(-V, uKeyDir), 0.0), 2.2) * uSubsurface * shadow;
    color += uRimTint * (fresRim * uRimStrength * cavityAO + backTrans * 0.38);
    color += uEmissive;

    // 4. Atmospheric Depth Aerial Perspective
    float dist = length(cameraPosition - vWorldPos);
    float fogF = clamp((dist - uFogStart) / max(1.0, uFogRange), 0.0, 0.82);
    color = mix(color, uFogColor, fogF);

    gl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);
  }
`;

export function makeGlbPbrMaterial({
  color = '#d8cfc0',
  emissive = '#000000',
  metalness = 0.0,
  roughness = 0.55,
  clearcoat = 0.0,
  subsurface = 0.15,
  aoStrength = 0.88,
  envIntensity = 1.0,
  map = null,
  normalMap = null,
  normalScale = 0.45,
  mapRepeat = [1, 1],
  rimTint = [1.0, 0.84, 0.58],
  rimStrength = 0.28,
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
      uBaseColor:     { value: new THREE.Vector3(c.r, c.g, c.b) },
      uEmissive:      { value: new THREE.Vector3(em.r, em.g, em.b).multiplyScalar(0.5) },
      uRimTint:       { value: new THREE.Vector3(...rimTint) },
      uMetalness:     { value: metalness },
      uRoughness:     { value: roughness },
      uClearcoat:     { value: clearcoat },
      uSubsurface:    { value: subsurface },
      uRimStrength:   { value: rimStrength },
      uAoStrength:    { value: aoStrength },
      uEnvIntensity:  { value: envIntensity },
      uNormalScale:   { value: normalScale },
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
