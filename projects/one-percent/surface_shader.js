/**
 * ONE PERCENT — surface material.
 * Shared light uniforms (so the shadow rig still works) plus what a flat box needs
 * to read as a real surface on camera: a bevelled edge that catches the key light,
 * two-octave value mottling, and three local practicals with cone falloff.
 */
import * as THREE from 'three';
import { SHARED_LIGHT_UNIFORMS } from '/tools/monarch-v6-imax-sdk/index.js';

export const POINT_LIGHTS = {
  uPoint0Pos: { value: new THREE.Vector3(0.90, 1.40, 1.66) },   // lamp bulb
  uPoint0Color: { value: new THREE.Vector3(0, 0, 0) },
  uPoint0Range: { value: 2.8 },
  uPoint0Down: { value: new THREE.Vector3(0, -1, 0) },
  uPoint1Pos: { value: new THREE.Vector3(0.46, 0.57, 1.30) },   // phone screen
  uPoint1Color: { value: new THREE.Vector3(0, 0, 0) },
  uPoint1Range: { value: 1.2 },
  uPoint1Down: { value: new THREE.Vector3(0, 1, 0) },
  uPoint2Pos: { value: new THREE.Vector3(-0.25, 1.30, 2.54) },  // window
  uPoint2Color: { value: new THREE.Vector3(0, 0, 0) },
  uPoint2Range: { value: 3.4 },
  uPoint2Down: { value: new THREE.Vector3(0, -0.4, -1) },
  uDetailGain: { value: 1.0 },
};

const VERT = /* glsl */ `
  #include <common>
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying vec4 vShadowCoord;
  uniform mat4 uShadowMatrix;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vShadowCoord = uShadowMatrix * wp;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAG = /* glsl */ `
  #include <packing>

  uniform vec3 uBaseColor, uEmissive, uSpecColor, uRimTint;
  uniform float uRimStrength, uTranslucent, uSpecPower, uNormalScale;
  uniform float uOpacity, uReceiveShadow, uHasMap, uHasNormal, uDetailGain;
  uniform float uBevelWidth, uTint2Mix;
  uniform vec2 uMapRepeat;
  uniform vec3 uTint2;
  uniform sampler2D uMap, uNormalMap;

  uniform vec3 uKeyDir, uKeyColor, uFillDir, uFillColor, uRimDir, uRimLightCol;
  uniform vec3 uSkyColor, uGroundColor, uFogColor;
  uniform float uFogStart, uFogRange, uShadowStrength;
  uniform sampler2D uShadowTex;

  uniform vec3 uPoint0Pos, uPoint0Color, uPoint1Pos, uPoint1Color, uPoint2Pos, uPoint2Color;
  uniform vec3 uPoint0Down, uPoint1Down, uPoint2Down;
  uniform float uPoint0Range, uPoint1Range, uPoint2Range;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying vec4 vShadowCoord;

  float lobe(float x, float p) { return pow(clamp(x, 0.0, 1.0), p); }
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float sampleSoftShadow(vec4 sc, float ndl) {
    vec3 proj = sc.xyz / max(0.0001, sc.w);
    vec2 suv = proj.xy * 0.5 + 0.5;
    float curZ = proj.z * 0.5 + 0.5;
    float bx = smoothstep(0.02, 0.12, suv.x) * (1.0 - smoothstep(0.88, 0.98, suv.x));
    float by = smoothstep(0.02, 0.12, suv.y) * (1.0 - smoothstep(0.88, 0.98, suv.y));
    float bz = step(0.001, curZ) * (1.0 - smoothstep(0.95, 0.998, curZ));
    float m = bx * by * bz;
    if (m <= 0.001) return 1.0;
    float bias = mix(0.0042, 0.0015, clamp(ndl, 0.0, 1.0));
    float texel = 1.0 / 512.0;
    float lit = 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv))) ? 0.36 : 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv + vec2( 0.92 * texel,  0.38 * texel)))) ? 0.16 : 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv + vec2(-0.38 * texel,  0.92 * texel)))) ? 0.16 : 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv + vec2(-0.92 * texel, -0.38 * texel)))) ? 0.16 : 0.0;
    lit += (curZ - bias <= unpackRGBAToDepth(texture2D(uShadowTex, suv + vec2( 0.38 * texel, -0.92 * texel)))) ? 0.16 : 0.0;
    return mix(1.0, lit, uShadowStrength * m);
  }

  vec3 practicalOne(vec3 p, vec3 c, float r, vec3 down, vec3 N) {
    vec3 L = p - vWorldPos;
    float d = length(L);
    L /= max(d, 1e-4);
    vec3 dir = normalize(vWorldPos - p);
    float cone = clamp(dot(dir, normalize(down)) * 0.5 + 0.5, 0.0, 1.0);
    float att = pow(clamp(1.0 - d / r, 0.0, 1.0), 1.7) * (d < r * 0.07 ? 0.0 : 1.0);
    float ndl = max(dot(N, L), 0.0);
    return c * att * pow(cone, 1.5) * (ndl * 0.88 + 0.12);
  }

  void main() {
    vec2 uv = vUv * uMapRepeat;
    vec3 albedo = uBaseColor;
    if (uHasMap > 0.5) {
      vec4 t = texture2D(uMap, uv);
      albedo *= (t.rgb * t.rgb * 1.05);
    }

    float mott = vnoise(vWorldPos.xz * 9.0 + vWorldPos.y * 4.0) * 0.6 + vnoise(vWorldPos.xz * 26.0) * 0.4;
    albedo = mix(albedo, albedo * uTint2, uTint2Mix * mott);
    albedo *= (0.90 + 0.20 * vnoise(vWorldPos.xy * 120.0 + vWorldPos.z * 90.0)) * uDetailGain;

    vec3 N = normalize(vWorldNormal);
    if (uHasNormal > 0.5) {
      vec3 nm = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;
      vec3 upRef = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 T = normalize(cross(upRef, N));
      vec3 B = cross(N, T);
      N = normalize(N + (T * nm.x + B * nm.y) * uNormalScale);
    }

    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = max(dot(N, V), 0.0);

    // bevel: this face's distance to its own border
    float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float bev = smoothstep(0.0, uBevelWidth, edge);
    float bevBand = 1.0 - smoothstep(0.0, uBevelWidth * 1.6, edge);

    float ndlKey = max(dot(N, uKeyDir), 0.0);
    float shadow = (uReceiveShadow > 0.5) ? sampleSoftShadow(vShadowCoord, ndlKey) : 1.0;

    float hemi = N.y * 0.5 + 0.5;
    vec3 diff = mix(uGroundColor, uSkyColor, hemi);
    float wrapKey = max(dot(N, uKeyDir) * 0.55 + 0.45, 0.0);
    diff += uKeyColor * mix(ndlKey, wrapKey, uTranslucent * 0.5) * shadow;

    vec3 prac = practicalOne(uPoint0Pos, uPoint0Color, uPoint0Range, uPoint0Down, N)
              + practicalOne(uPoint1Pos, uPoint1Color, uPoint1Range, uPoint1Down, N)
              + practicalOne(uPoint2Pos, uPoint2Color, uPoint2Range, uPoint2Down, N);
    diff += prac;
    // the screen is an emitter: let it light its own bezel and the hand above it
    float selfLight = 0.0;
    if (uEmissive.x + uEmissive.y + uEmissive.z > 0.001) {
      vec3 dl = uPoint1Pos - vWorldPos;
      float dd = length(dl);
      selfLight = uPoint1Color.x * pow(clamp(1.0 - dd / max(0.02, uPoint1Range), 0.0, 1.0), 1.4);
    }

    vec3 Hk = normalize(uKeyDir + V);
    float nh = max(dot(N, Hk), 0.0);
    vec3 spec = uSpecColor * uKeyColor * mix(lobe(nh, 8.0) * 0.20, lobe(nh, 48.0), uSpecPower) * shadow;
    spec += uSpecColor * (uKeyColor * 0.5 + prac * 1.8) * bevBand * 0.5;
    diff *= mix(0.55, 1.0, bev);

    float ndlFill = max(dot(N, uFillDir), 0.0);
    diff += uFillColor * ndlFill;
    vec3 Hf = normalize(uFillDir + V);
    spec += uSpecColor * uFillColor * lobe(max(dot(N, Hf), 0.0), 8.0) * 0.14 * uSpecPower;

    float ndlRim = max(dot(N, uRimDir), 0.0);
    diff += uRimLightCol * (ndlRim * 0.5);
    vec3 Hr = normalize(uRimDir + V);
    spec += uRimLightCol * lobe(max(dot(N, Hr), 0.0), 48.0) * 0.32 * uSpecPower;

    float fres = pow(1.0 - ndv, 3.0);
    float back = max(dot(-V, uKeyDir), 0.0) * uTranslucent * shadow;

    vec3 color = albedo * diff + spec + uEmissive * (0.05 + 2.6 * albedo) * (1.0 + selfLight * 2.2);
    color += uRimTint * (fres * uRimStrength * 0.55 + back * 0.30);

    float dist = length(cameraPosition - vWorldPos);
    float fogF = clamp((dist - uFogStart) / max(1.0, uFogRange), 0.0, 0.9);
    color = mix(color, uFogColor, fogF * fogF);

    // soft print transfer: lifts the toe without washing the blacks
    color = pow(clamp(color, 0.0, 1.0), vec3(0.78));
    gl_FragColor = vec4(color, uOpacity);
  }
`;

export function makeSurfaceMaterial({
  color = '#5b220d',
  emissive = '#000000',
  specular = '#e8aa6e',
  specPower = 0.85,
  map = null,
  normalMap = null,
  normalScale = 0.45,
  rimTint = [0.92, 0.44, 0.14],
  rimStrength = 0.36,
  translucent = 0.15,
  transparent = false,
  opacity = 1.0,
  receiveShadow = true,
  side = THREE.FrontSide,
  bevelWidth = 0.012,
  tint2 = null,
  tint2Mix = 0.35,
} = {}) {
  const c = new THREE.Color(color);
  const em = new THREE.Color(emissive);
  const sp = new THREE.Color(specular);
  const t2 = tint2 ? new THREE.Color(tint2) : c.clone();
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent,
    depthWrite: !transparent,
    side,
    uniforms: {
      ...SHARED_LIGHT_UNIFORMS,
      ...POINT_LIGHTS,
      uBaseColor: { value: new THREE.Vector3(c.r, c.g, c.b) },
      uEmissive: { value: new THREE.Vector3(em.r, em.g, em.b) },
      uSpecColor: { value: new THREE.Vector3(sp.r, sp.g, sp.b) },
      uRimTint: { value: new THREE.Vector3(...rimTint) },
      uRimStrength: { value: rimStrength },
      uTranslucent: { value: translucent },
      uSpecPower: { value: specPower },
      uNormalScale: { value: normalScale },
      uOpacity: { value: opacity },
      uReceiveShadow: { value: receiveShadow && !transparent ? 1.0 : 0.0 },
      uMapRepeat: { value: new THREE.Vector2(1, 1) },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uHasNormal: { value: normalMap ? 1.0 : 0.0 },
      uMap: { value: map },
      uNormalMap: { value: normalMap },
      uBevelWidth: { value: bevelWidth },
      uTint2: { value: new THREE.Vector3(t2.r, t2.g, t2.b) },
      uTint2Mix: { value: tint2Mix },
      uDetailGain: { value: 1.0 },
    },
  });
}
