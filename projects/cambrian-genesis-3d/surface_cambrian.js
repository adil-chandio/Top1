/**
 * CAMBRIAN SURFACE — 100% procedural cinematic material system (`surface_cambrian.js`)
 *
 * A compact custom GLSL lighting model with:
 *   · Half-lambert wrap + cool abyssal key light + warm hydrothermal rim
 *   · Procedural chitin striations, pore fields, mineral strata & micro-speckle
 *   · Fresnel iridescent rim separation (the teal halo that sells the deep-sea look)
 *   · Exponential-squared depth fog matched to the water column
 *   · Per-material bioluminescent photophore glow
 *
 * API-compatible with `makeImaxMaterial` so any object can be swapped in place.
 */
import * as THREE from 'three';

const VERT = `
  varying vec3 vN;
  varying vec3 vW;
  varying vec3 vL;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vL = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAG = `
  precision highp float;

  varying vec3 vN;
  varying vec3 vW;
  varying vec3 vL;
  varying vec2 vUv;

  uniform vec3 uBase;
  uniform vec3 uAccent;
  uniform vec3 uRimCol;
  uniform vec3 uDeepCol;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uTime;
  uniform float uBandFreq;
  uniform float uPoreScale;
  uniform float uSpecPower;
  uniform float uSpecAmt;
  uniform float uRimAmt;
  uniform float uGlowAmt;
  uniform float uTranslucency;
  uniform float uStrata;
  uniform float uDetail;
  uniform float uOpacity;
  uniform float uHasMap;
  uniform float uInvert;

  uniform sampler2D uMap;
  uniform vec2 uMapRepeat;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i);
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }
  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p *= 2.07;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vW);
    float dist = length(cameraPosition - vW);

    vec3 Lkey = normalize(vec3(0.18, 0.90, 0.40));
    vec3 Lrim = normalize(vec3(-0.55, 0.28, -0.78));

    vec3 texCol = vec3(1.0);
    if (uHasMap > 0.5) {
      vec2 baseUv = vUv * uMapRepeat;
      texCol = texture2D(uMap, baseUv).rgb;
      vec3 tx = texture2D(uMap, baseUv + vec2(0.0018, 0.0)).rgb;
      vec3 ty = texture2D(uMap, baseUv + vec2(0.0, 0.0018)).rgb;
      vec2 grad = vec2(dot(tx - texCol, vec3(0.3333)), dot(ty - texCol, vec3(0.3333)));
      N = normalize(N + vec3(grad.x, 0.0, grad.y) * 26.0);
    }

    float ndl = max(dot(N, Lkey), 0.0);
    float wrap = ndl * 0.62 + 0.38;

    vec3 p = vL * uPoreScale;
    float pores = fbm3(p);
    float fine = vnoise(vL * uPoreScale * 6.0);
    float bands = sin(vL.y * uBandFreq + fbm3(vL * 1.3) * 2.4) * 0.5 + 0.5;
    float strata = smoothstep(0.25, 0.85, sin(vL.y * uBandFreq * 0.55 + vL.z * 0.7) * 0.5 + 0.5);

    float mixAmt = clamp(0.22 + pores * 0.55 + (1.0 - bands) * 0.18, 0.0, 1.0);
    vec3 albedo = mix(uBase, uAccent, mixAmt * uDetail);
    albedo *= 0.78 + fine * 0.5;
    albedo = mix(albedo, uDeepCol, strata * uStrata * 0.45);

    if (uHasMap > 0.5) {
      albedo = mix(albedo, albedo * texCol * 2.6, 0.85);
    }

    // Key light (cool abyssal daylight filtered through 40 m of water)
    vec3 keyCol = vec3(0.52, 0.78, 0.86);
    vec3 col = albedo * keyCol * wrap * 1.55;

    // Subsurface / translucent backscatter through membranes
    float back = max(dot(-V, Lrim), 0.0);
    col += albedo * uAccent * back * uTranslucency * 2.2;
    col += albedo * 0.55;

    // Blinn specular from the key + tight wet highlight
    vec3 H = normalize(Lkey + V);
    float spec = pow(max(dot(N, H), 0.0), uSpecPower);
    col += vec3(0.86, 0.96, 1.0) * spec * uSpecAmt * 0.55;
    vec3 H2 = normalize(Lrim + V);
    col += uRimCol * pow(max(dot(N, H2), 0.0), uSpecPower * 1.6) * uSpecAmt * 0.35;

    // Fresnel rim separation — the volumetric halo
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
    col += uRimCol * fres * uRimAmt;

    // Bioluminescent photophores
    float photo = pow(fine, 14.0) * uGlowAmt;
    col += uAccent * photo * 3.2;

    // Rim/back light haze
    col += uRimCol * pow(back, 3.0) * 0.22 * uRimAmt;

    // Depth fog
    float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fogF, 0.0, 0.94));

    // Soft filmic shoulder: no clipped white-hot membranes
    col = col / (1.0 + col * 0.62);
    col = min(col, vec3(5.0));
    gl_FragColor = vec4(col, uOpacity);
  }
`;

const DEFAULTS = {
  color: '#3a2a1a',
  emissive: '#1a0a04',
  specular: '#cfe8ee',
  specPower: 42.0,
  specAmt: 0.55,
  map: null,
  mapRepeat: [1, 1],
  rimTint: [0.36, 0.84, 1.0],
  rimStrength: 0.5,
  translucent: 0.2,
  transparent: false,
  opacity: 1.0,
  side: THREE.FrontSide,
  bandFreq: 6.0,
  poreScale: 2.4,
  glowAmt: 0.35,
  strata: 0.0,
  detail: 1.0,
  invert: 0.0,
  fogDensity: 0.020,
  fogColor: [0.010, 0.045, 0.058],
};

export function makeSurfaceMaterial(opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const base = new THREE.Color(o.color);
  const accent = new THREE.Color(o.emissive);
  const spec = new THREE.Color(o.specular);
  const deep = new THREE.Color(o.emissive).multiplyScalar(0.35);

  const accentLum = 0.2126 * accent.r + 0.7152 * accent.g + 0.0722 * accent.b;
  if (accentLum < 0.05) {
    accent.copy(base).multiplyScalar(2.2);
  }
  const specPower = o.specPower < 8 ? 10 + o.specPower * 92 : o.specPower;

  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: o.transparent,
    depthWrite: !o.transparent,
    side: o.side,
    uniforms: {
      uBase: { value: new THREE.Vector3(base.r, base.g, base.b) },
      uAccent: { value: new THREE.Vector3(accent.r, accent.g, accent.b) },
      uRimCol: { value: new THREE.Vector3(...o.rimTint).multiplyScalar(o.rimStrength) },
      uDeepCol: { value: new THREE.Vector3(deep.r, deep.g, deep.b) },
      uFogColor: { value: new THREE.Vector3(...o.fogColor) },
      uFogDensity: { value: o.fogDensity },
      uTime: { value: 0 },
      uBandFreq: { value: o.bandFreq },
      uPoreScale: { value: o.poreScale },
      uSpecPower: { value: specPower },
      uSpecAmt: { value: o.specAmt * (0.4 + spec.getHSL({}).l) },
      uRimAmt: { value: o.rimStrength },
      uGlowAmt: { value: o.glowAmt },
      uTranslucency: { value: o.translucent },
      uStrata: { value: o.strata },
      uDetail: { value: o.detail },
      uOpacity: { value: o.opacity },
      uHasMap: { value: o.map ? 1 : 0 },
      uInvert: { value: o.invert },
      uMap: { value: o.map },
      uMapRepeat: { value: new THREE.Vector2(o.mapRepeat[0], o.mapRepeat[1]) },
    },
  });
}
