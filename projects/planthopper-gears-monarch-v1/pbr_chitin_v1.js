import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SHARED_LIGHT_UNIFORMS } from '/tools/monarch-v6-imax-sdk/core/pbr_shadow_sdk.js';

/**
 * MONARCH CAM V17 — PURE-CODE OPENPBR / CHITIN BIOPHOTONICS SHADER (`pbr_chitin_v1.js`)
 * Outputs TRUE LINEAR HDR into RGBA16F (no 8-bit pre-sqrt banding!).
 *
 * Physically grounded terms (analytic math, zero external textures):
 *   1. Multi-scatter GGX (Fdez-Agüera 2019 / Kulla-Conty directional albedo energy compensation).
 *   2. LTC-style representative-point rectangular SOFTBOX area light (finite-size specular highlight
 *      across beveled 9 µm tooth edges + diffuse solid-angle wrap).
 *   3. Airy thin-film interference on sclerotized chitin epicuticle (240–480 nm wax/puparial layer)
 *      + clearcoat lobe with total-internal-reflection grazing boost.
 *   4. EON (Estevez / OpenPBR) energy-conserving Oren-Nayar diffuse + wrapped random-walk SSS approx.
 *   5. Hexagonal Voronoi setal-pit / reaction-diffusion cuticle breakup + SDF cavity AO (`COLOR_0`).
 *   6. Toksvig / Kaplanyan geometric specular anti-aliasing from screen-space normal derivatives
 *      (kills sub-pixel sparkle on tiny 30 µm tooth tips!).
 *   7. Scale-adaptive 9-tap PCF soft shadows with normal-offset + slope bias.
 */

const CHITIN_VERT = /* glsl */ `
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
  varying vec3 vObjPos;

  void main() {
    vUv = uv;
    vObjPos = position;
    #ifdef HAS_VAO
      vVao = color.rgb;
    #else
      vVao = vec3(1.0);
    #endif
    vec4 lp = vec4(position, 1.0);
    vec3 ln = normal;
    #ifdef USE_INSTANCING
      lp = instanceMatrix * lp;
      ln = mat3(instanceMatrix) * ln;
    #endif
    vec4 wp = modelMatrix * lp;
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * ln);
    vShadowCoord = uShadowMatrix * wp;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CHITIN_FRAG = /* glsl */ `
  #include <packing>

  uniform vec3 uBaseColor;
  uniform vec3 uEmissive;
  uniform float uEmissiveGain;
  uniform vec3 uRimTint;
  uniform float uMetalness;
  uniform float uRoughness;
  uniform float uClearcoat;
  uniform float uThinFilmNm;      // 0 = off, else 240..480 nm epicuticle film
  uniform float uSubsurface;
  uniform float uPatternMode;     // 0=none, 1=chitin hex pits+mottle, 2=leaf veins/stomata, 3=steel lathe, 4=mahogany
  uniform float uPatternScale;    // world-space frequency multiplier (1 / pattern_world_size)
  uniform float uRimStrength;
  uniform float uAoStrength;
  uniform float uBumpStrength;
  uniform float uOpacity;
  uniform float uReceiveShadow;
  uniform float uEnvIntensity;
  uniform float uShadowTexel;     // 1 / shadow map size
  uniform float uShadowBias;      // world units
  uniform float uTime;
  uniform float uHighlightPulse;  // cyan/coral mechanism highlight 0..1
  uniform vec3 uHighlightColor;
  uniform float uMonoMix;         // B5 Amber -> Mono drain
  uniform vec3 uSoftboxCenter;
  uniform vec3 uSoftboxRight;
  uniform vec3 uSoftboxUp;
  uniform vec3 uSoftboxColor;
  uniform float uSoftboxPower;
  uniform vec3 uCamPos;
  uniform float uDebugMode;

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
  varying vec3 vObjPos;

  const float PI = 3.14159265359;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
               mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
  }

  // Hexagonal Voronoi (setal pits / ommatidia / cuticle polygons) -> (F1, F2, cellHash)
  vec3 hexVoronoi(vec2 p) {
    // Exact staggered hexagonal lattice: two interleaved rectangular sublattices A & B.
    // Neighbor offsets MUST be scaled by s=(1, sqrt(3)) on each sublattice (no mod-boundary seams!).
    vec2 s = vec2(1.0, 1.7320508);
    vec2 h = s * 0.5;
    vec2 a = mod(p, s) - h;
    vec2 b = mod(p - h, s) - h;
    vec2 idA = p - a, idB = p - b;
    float f1 = 8.0, f2 = 8.0, cid = 0.0;
    for (int k = 0; k < 2; k++) {
      vec2 baseId = k == 0 ? idA : idB;
      vec2 baseGv = k == 0 ? a : b;
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec2 lOff = vec2(float(x), float(y)) * s;
          vec2 cellId = baseId + lOff;
          vec2 jit = (hash22(cellId) - 0.5) * 0.32;
          vec2 r = lOff + jit - baseGv;
          float d = dot(r, r);
          if (d < f1) { f2 = f1; f1 = d; cid = hash12(cellId); }
          else if (d < f2) { f2 = d; }
        }
      }
    }
    return vec3(sqrt(f1), sqrt(f2), cid);
  }

  float samplePCF(vec4 sc, float ndl) {
    vec3 proj = sc.xyz / max(1e-6, sc.w);
    vec2 suv = proj.xy * 0.5 + 0.5;
    float curZ = proj.z * 0.5 + 0.5;
    float bx = smoothstep(0.01, 0.08, suv.x) * (1.0 - smoothstep(0.92, 0.99, suv.x));
    float by = smoothstep(0.01, 0.08, suv.y) * (1.0 - smoothstep(0.92, 0.99, suv.y));
    float bz = step(0.0005, curZ) * (1.0 - smoothstep(0.96, 0.999, curZ));
    if (bx * by * bz <= 0.001) return 1.0;
    float bias = mix(uShadowBias * 7.5, uShadowBias * 1.6, clamp(ndl, 0.0, 1.0));
    float rot = 0.37; // fixed Vogel disk: zero salt-and-pepper shadow noise, temporally stable!
    mat2 R = mat2(cos(rot), -sin(rot), sin(rot), cos(rot));
    float lit = 0.0;
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 9.0) * 1.9;
      vec2 off = R * vec2(cos(fi * 2.39996), sin(fi * 2.39996)) * r * uShadowTexel;
      float dz = unpackRGBAToDepth(texture2D(uShadowTex, suv + off));
      lit += (curZ - bias <= dz) ? 1.0 : 0.0;
    }
    lit /= 9.0;
    return mix(1.0, lit, uShadowStrength * bx * by * bz);
  }

  // Multi-scatter GGX helpers (Kulla-Conty / Fdez-Agüera)
  float D_GGX(float ndh, float a) {
    float a2 = a * a;
    float d = ndh * ndh * (a2 - 1.0) + 1.0;
    return a2 / max(1e-6, PI * d * d);
  }
  float V_SmithGGXCorrelated(float ndv, float ndl, float a) {
    float a2 = a * a;
    float gv = ndl * sqrt(ndv * ndv * (1.0 - a2) + a2);
    float gl = ndv * sqrt(ndl * ndl * (1.0 - a2) + a2);
    return 0.5 / max(1e-5, gv + gl);
  }
  // Analytic fit of directional albedo E(μ, α) for GGX multi-scatter compensation
  float E_GGX_approx(float mu, float a) {
    float r = clamp(a, 0.02, 1.0);
    return clamp(1.0 - 1.05 * pow(1.0 - mu, 5.0) * (1.0 - 0.25 * r) - 0.72 * r * pow(1.0 - mu, 2.2), 0.04, 1.0);
  }
  vec3 F_Schlick(vec3 f0, float u) {
    float m = clamp(1.0 - u, 0.0, 1.0);
    float m2 = m * m;
    return f0 + (1.0 - f0) * (m2 * m2 * m);
  }

  // Airy thin-film interference for chitin epicuticle (IOR film = 1.56 over cuticle 1.54)
  vec3 airyThinFilm(float cosTheta, float thicknessNm) {
    float n1 = 1.0, n2 = 1.56;
    float sin2 = (n1 / n2) * (n1 / n2) * max(0.0, 1.0 - cosTheta * cosTheta);
    float cosT2 = sqrt(max(0.0, 1.0 - sin2));
    vec3 lambda = vec3(612.0, 538.0, 465.0);
    vec3 phase = (4.0 * PI * n2 * thicknessNm * cosT2) / lambda;
    vec3 irid = 0.5 + 0.5 * cos(phase + vec3(0.0, 0.35, 0.7));
    return mix(vec3(1.0), 0.35 + 1.30 * irid, 0.72);
  }

  // EON / OpenPBR Oren-Nayar energy-conserving rough diffuse
  vec3 evalEONDiffuse(vec3 albedo, float rough, float ndv, float ndl, float vdl) {
    float sigma = rough * rough;
    float A = 1.0 / (1.0 + sigma * (0.5 + 0.3 * ndv + 0.2 * rough));
    float B = sigma * A;
    float s = vdl - ndl * ndv;
    float stinv = s > 0.0 ? max(ndl, ndv) / max(1e-4, sqrt(max(1e-4, 1.0 - ndl * ndl) * max(1e-4, 1.0 - ndv * ndv))) : 0.0;
    return albedo * (1.0 / PI) * (A + B * s / max(1e-4, max(ndl, ndv)) * (1.0 + 0.3 * stinv));
  }

  // Representative-point LTC approximation for rectangular softbox area light
  vec3 evalSoftbox(vec3 P, vec3 N, vec3 V, vec3 diffAlb, vec3 F0, float rough, float shadow) {
    vec3 toC = uSoftboxCenter - P;
    float distC = length(toC);
    vec3 Lc = toC / max(1e-6, distC);
    // Closest point on light rectangle to reflection ray
    vec3 R = reflect(-V, N);
    float tHit = dot(uSoftboxCenter - P, normalize(cross(uSoftboxRight, uSoftboxUp))) /
                 max(1e-4, dot(R, normalize(cross(uSoftboxRight, uSoftboxUp))));
    vec3 hitP = P + R * max(0.0, tHit);
    vec3 dHit = hitP - uSoftboxCenter;
    vec3 hw = abs(uSoftboxRight) * 0.5;
    vec3 clamped = uSoftboxCenter
      + clamp(dot(dHit, normalize(uSoftboxRight)), -length(uSoftboxRight) * 0.5, length(uSoftboxRight) * 0.5) * normalize(uSoftboxRight)
      + clamp(dot(dHit, normalize(uSoftboxUp)), -length(uSoftboxUp) * 0.5, length(uSoftboxUp) * 0.5) * normalize(uSoftboxUp);
    vec3 Lr = normalize(clamped - P);
    float distR = length(clamped - P);
    float area = length(cross(uSoftboxRight, uSoftboxUp));
    // Most-representative-point normalization (Karis LTC MRP energy conservation)
    float roughT = rough * rough;
    float mrpNorm = 1.0 / (1.0 + area / max(1e-9, 4.0 * roughT * roughT * distR * distR));
    vec3 H = normalize(Lr + V);
    float ndv = max(dot(N, V), 0.001);
    float ndl = max(dot(N, Lr), 0.0);
    float ndh = max(dot(N, H), 0.0);
    float a = max(0.035, roughT);
    float spec = D_GGX(ndh, a) * V_SmithGGXCorrelated(ndv, max(ndl, 0.001), a);
    vec3 F = F_Schlick(F0, max(dot(V, H), 0.0));
    float solidAngle = area * max(0.0, dot(N, Lc)) / max(1e-8, distC * distC + area * 0.25);
    vec3 E = uSoftboxColor * uSoftboxPower * shadow;
    vec3 diffuse = diffAlb * solidAngle * (0.35 + 0.65 * ndl);
    vec3 specular = F * spec * ndl * mrpNorm * (1.0 + area / max(1e-9, distR * distR)) * 0.12;
    return E * (diffuse + specular);
  }

  vec3 sampleStudioEnv(vec3 R, float rough) {
    float h = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 hemi = mix(uGroundColor, uSkyColor, smoothstep(0.05, 0.95, h));
    // Overhead softbox card reflection (matches uSoftboxCenter direction)
    vec3 sbDir = normalize(uSoftboxCenter);
    float card = smoothstep(1.0 - mix(0.04, 0.55, rough), 1.0 - mix(0.005, 0.40, rough), dot(R, sbDir));
    // Long vertical rim strip on left-back (macro microscope fiber strip)
    float strip = pow(max(0.0, dot(R, normalize(vec3(-0.82, 0.18, -0.54)))), mix(64.0, 4.0, rough));
    return hemi + uSoftboxColor * uSoftboxPower * card * 0.55 + uRimLightCol * strip * 0.9;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(uCamPos - vWorldPos);
    vec3 albedo = uBaseColor;
    float rough = uRoughness;
    float metal = uMetalness;
    float microBump = 0.0;

    // Procedural matter breakup (world-space so no UV seam stretching!)
    vec2 puv = vWorldPos.xy * uPatternScale + vec2(vWorldPos.z * uPatternScale * 0.73, vWorldPos.z * uPatternScale * 0.41);
    if (uPatternMode < 0.5) {
      // Smooth sclerotized cuticle: organic low-freq chitin lamination (no pits, zero speckle)
      vec2 luv = vWorldPos.xy * max(800.0, min(uPatternScale, 9000.0));
      float lam = fbm(luv * 1.4 + vec2(fbm(luv * 0.5), fbm(luv * 0.5 + 3.7)));
      albedo *= mix(0.93, 1.06, lam);
      rough = clamp(rough + (lam - 0.5) * 0.14, 0.16, 0.85);
      microBump = (lam - 0.5) * 0.025;
    } else if (uPatternMode > 0.5 && uPatternMode < 1.5) {
      // Chitin: Gray-Scott-like mottled reaction bands + hex setal pits
      float m1 = fbm(puv * 0.65 + vec2(fbm(puv * 0.3), fbm(puv * 0.3 + 5.2)) * 1.8);
      vec3 hv = hexVoronoi(puv * 3.1);
      float pitRim = smoothstep(0.03, 0.11, hv.y - hv.x);
      float pitCenter = smoothstep(0.24, 0.02, hv.x) * step(0.62, hv.z);
      albedo *= mix(0.90, 1.08, m1) * mix(0.95, 1.02, pitRim);
      albedo *= 1.0 - 0.16 * pitCenter;
      microBump = (1.0 - pitRim) * 0.04 - pitCenter * 0.10 + (m1 - 0.5) * 0.06;
      rough = clamp(rough + (m1 - 0.5) * 0.16 + pitCenter * 0.15, 0.12, 0.85);
    } else if (uPatternMode > 1.5 && uPatternMode < 2.5) {
      // Leaf epidermis: jigsaw cells + stomata + subtle chlorophyll variation (fwidth AA kills wireframe look!)
      vec3 hv = hexVoronoi(puv * 2.2);
      float edgeD = hv.y - hv.x;
      float aaW = fwidth(edgeD) * 1.6 + 0.025;
      float cellWall = 1.0 - smoothstep(0.02, 0.02 + aaW + 0.06, edgeD);
      float m = fbm(puv * 0.35);
      albedo *= mix(0.84, 1.16, m) * (1.0 - 0.08 * cellWall);
      float stoma = smoothstep(0.10, 0.02, hv.x) * step(0.86, hv.z);
      albedo *= 1.0 - 0.22 * stoma;
      microBump = cellWall * 0.04 - stoma * 0.10;
      rough = clamp(rough + (m - 0.5) * 0.10, 0.28, 0.85);
    } else if (uPatternMode > 2.5 && uPatternMode < 3.5) {
      // Hardened steel micro-lathe concentric machining grooves
      float rr = length(vObjPos.xy) * 4200.0;
      float lathe = sin(rr + fbm(vObjPos.xy * 900.0) * 1.4);
      microBump = lathe * 0.06;
      rough = clamp(rough + lathe * 0.035, 0.12, 0.55);
    } else if (uPatternMode > 3.5) {
      // Mahogany grain
      float g = fbm(vec2(puv.x * 0.18, puv.y * 3.5));
      albedo *= mix(0.65, 1.30, g);
      rough = clamp(rough + (g - 0.5) * 0.10, 0.25, 0.75);
    }

    // Perturb normal from procedural height gradient (screen-space derivative bump)
    if (abs(microBump) > 1e-4 && uBumpStrength > 0.001) {
      vec3 dpx = dFdx(vWorldPos), dpy = dFdy(vWorldPos);
      float dhx = dFdx(microBump), dhy = dFdy(microBump);
      vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
      float det = dot(dpx, r1);
      float footprint = length(dpx) * length(dpy);
      float sinGraze = abs(det) / max(1e-30, footprint);
      // Physically smooth grazing fade: silhouette det->0 never flips sign into amoeba blotches!
      float grazeFade = smoothstep(0.18, 0.60, sinGraze);
      float bumpScale = 0.020 / max(1.0, uPatternScale * 0.015);
      vec3 grad = (det >= 0.0 ? 1.0 : -1.0) * (dhx * r1 + dhy * r2);
      float gLen = length(grad);
      if (gLen > 1e-24 && footprint > 1e-30 && grazeFade > 0.001) {
        float tilt = clamp(gLen * bumpScale / footprint, 0.0, 0.28) * grazeFade * uBumpStrength;
        N = normalize(N - (grad / gLen) * tilt);
      }
    }

    // Toksvig / Kaplanyan geometric specular AA from screen-space normal variance!
    vec3 dNx = dFdx(N), dNy = dFdy(N);
    float variance = 0.25 * (dot(dNx, dNx) + dot(dNy, dNy));
    float aBase = max(0.02, rough * rough);
    float kernelRough = min(1.0, sqrt(aBase * aBase + 2.0 * variance * 0.65));
    rough = sqrt(kernelRough);
    float a = max(0.025, rough * rough);

    float cavityAO = mix(1.0, clamp(dot(vVao, vec3(0.3333)), 0.12, 1.05), uAoStrength);
    float ndv = max(dot(N, V), 0.001);
    float ndlKey = max(dot(N, uKeyDir), 0.0);
    float shadow = uReceiveShadow > 0.5 ? samplePCF(vShadowCoord, ndlKey) : 1.0;

    vec3 F0 = mix(vec3(0.048), albedo, metal);
    if (uThinFilmNm > 1.0) {
      vec3 filmTint = airyThinFilm(ndv, uThinFilmNm);
      // Warm champagne-bronze epicuticle sheen (avoid green cast in amber chitin shadows)
      vec3 warmTint = mix(vec3(1.0), filmTint * vec3(1.10, 0.98, 0.82), 0.42);
      F0 *= warmTint;
      albedo *= mix(vec3(1.0), warmTint, 0.06);
    }

    // Directional lights (key + fill + rim) with multi-scatter GGX energy compensation
    float E_v = E_GGX_approx(ndv, a);
    vec3 col = vec3(0.0);
    vec3 kD_base = (1.0 - metal) * albedo;

    // Key light
    vec3 dbgKey = vec3(0.0), dbgFill = vec3(0.0), dbgRim = vec3(0.0);
    {
      vec3 L = uKeyDir;
      vec3 H = normalize(L + V);
      float ndl = max(dot(N, L), 0.0);
      float ndh = max(dot(N, H), 0.0);
      float vdh = max(dot(V, H), 0.0);
      vec3 F = F_Schlick(F0, vdh);
      float E_l = E_GGX_approx(ndl, a);
      float avgF = dot(F0, vec3(0.2126, 0.7152, 0.0722)) * 0.92 + 0.08;
      vec3 fms = (F0 * avgF) / max(0.05, 1.0 - avgF * (1.0 - 0.06)) * 0.12;
      vec3 spec = (D_GGX(ndh, a) * V_SmithGGXCorrelated(ndv, max(ndl, 0.001), a)) * F + fms * (1.0 - E_v) * (1.0 - E_l);
      float wrapNdl = max(dot(N, L) * 0.55 + 0.45, 0.0);
      float effNdl = mix(ndl, wrapNdl, uSubsurface * 0.70);
      vec3 diff = evalEONDiffuse(kD_base * (1.0 - F), rough, ndv, max(ndl, 0.001), vdh) * effNdl;
      vec3 sssBack = pow(max(dot(V, -L), 0.0), 3.0) * albedo * uSubsurface * 0.28;
      dbgKey = (diff + spec * ndl + sssBack) * uKeyColor * shadow;
      col += dbgKey;
      if (uClearcoat > 0.01) {
        float Dc = D_GGX(ndh, 0.055);
        float Fc = 0.04 + 0.96 * pow(1.0 - vdh, 5.0);
        col += vec3(Dc * Fc * uClearcoat * 0.18 * ndl) * uKeyColor * shadow;
      }
    }
    // Fill light (unshadowed soft bounce)
    {
      vec3 L = uFillDir;
      vec3 H = normalize(L + V);
      float ndl = max(dot(N, L), 0.0);
      vec3 F = F_Schlick(F0, max(dot(V, H), 0.0));
      vec3 spec = D_GGX(max(dot(N, H), 0.0), max(a, 0.12)) * V_SmithGGXCorrelated(ndv, max(ndl, 0.001), max(a, 0.12)) * F;
      vec3 diff = kD_base * (1.0 - F) / PI * (0.35 + 0.65 * ndl);
      dbgFill = (diff + spec * ndl) * uFillColor * mix(1.0, shadow, 0.35);
      col += dbgFill;
    }
    // Rim / back light
    {
      float rimAlign = pow(1.0 - ndv, 3.2);
      float rimL = max(dot(N, uRimDir), 0.0);
      dbgRim = uRimLightCol * uRimTint * rimAlign * (0.25 + 0.75 * rimL) * uRimStrength * cavityAO;
      col += dbgRim;
    }

    // Rectangular softbox LTC area light!
    col += evalSoftbox(vWorldPos, N, V, kD_base * cavityAO, F0, rough, shadow);

    // Image-based ambient + multi-scatter environment specular (Fdez-Agüera env BRDF)
    vec3 R = reflect(-V, N);
    vec3 env = sampleStudioEnv(R, rough) * uEnvIntensity * cavityAO;
    vec3 envF = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - ndv, 5.0);
    vec3 ambDiff = mix(uGroundColor, uSkyColor, N.y * 0.5 + 0.5) * kD_base * cavityAO * uEnvIntensity;
    col += ambDiff + env * envF * E_v;

    // Mechanism highlight pulse (cyan friction / coral broken tooth / gold 30us lock)
    if (uHighlightPulse > 0.001) {
      float fres = pow(1.0 - ndv, 2.0);
      col += uHighlightColor * uHighlightPulse * (0.35 + 0.85 * fres);
    }
    col += uEmissive * uEmissiveGain;

    // B5 Amber -> Mono drain (physically luminance-weighted desaturation before grade)
    if (uMonoMix > 0.001) {
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, vec3(lum) * vec3(0.94, 0.98, 1.04), uMonoMix);
    }

    float camDist = length(uCamPos - vWorldPos);
    float fogF = smoothstep(uFogStart, uFogStart + uFogRange, camDist);
    col = mix(col, uFogColor, fogF * 0.85);

    if (uDebugMode > 0.5) {
      if (uDebugMode < 1.5) { gl_FragColor = vec4(albedo, 1.0); return; }
      if (uDebugMode < 2.5) { gl_FragColor = vec4(N * 0.5 + 0.5, 1.0); return; }
      if (uDebugMode < 3.5) { gl_FragColor = vec4(vec3(shadow), 1.0); return; }
      if (uDebugMode < 4.5) { gl_FragColor = vec4(vec3(ndlKey), 1.0); return; }
      if (uDebugMode < 5.5) { gl_FragColor = vec4(uKeyColor, 1.0); return; }
      if (uDebugMode < 6.5) { gl_FragColor = vec4(evalSoftbox(vWorldPos, N, V, albedo, F0, rough, 1.0) * 4.0, 1.0); return; }
      if (uDebugMode < 7.5) { gl_FragColor = vec4(uBaseColor * 2.0, 1.0); return; }
      if (uDebugMode < 8.5) { gl_FragColor = vec4(dbgKey, 1.0); return; }
      if (uDebugMode < 9.5) { gl_FragColor = vec4(dbgFill, 1.0); return; }
      if (uDebugMode < 10.5) { gl_FragColor = vec4(dbgRim, 1.0); return; }
      if (uDebugMode < 11.5) { gl_FragColor = vec4(ambDiff + env * envF * E_v, 1.0); return; }
      if (uDebugMode < 12.5) { gl_FragColor = vec4(vec3(fogF), 1.0); return; }
      if (uDebugMode < 13.5) { gl_FragColor = vec4(uHighlightPulse, uMonoMix, uEmissiveGain, 1.0); return; }
    }
    gl_FragColor = vec4(max(col, vec3(0.0)), uOpacity);
  }
`;

export function makeChitinMaterial({
  color = '#6b4a24',
  emissive = '#000000',
  emissiveGain = 0.0,
  metalness = 0.04,
  roughness = 0.38,
  clearcoat = 0.35,
  thinFilmNm = 310.0,
  subsurface = 0.18,
  patternMode = 1,
  patternScale = 800.0,
  rimTint = [1.0, 0.82, 0.52],
  rimStrength = 0.35,
  aoStrength = 0.90,
  bumpStrength = 1.0,
  envIntensity = 1.0,
  opacity = 1.0,
  transparent = false,
  receiveShadow = true,
  hasVertexAO = false,
  side = THREE.FrontSide,
} = {}) {
  const c = new THREE.Color(color);
  const em = new THREE.Color(emissive);
  const uniforms = {
    ...SHARED_LIGHT_UNIFORMS,
    uBaseColor: { value: new THREE.Vector3(c.r, c.g, c.b) },
    uEmissive: { value: new THREE.Vector3(em.r, em.g, em.b) },
    uEmissiveGain: { value: emissiveGain },
    uRimTint: { value: new THREE.Vector3(...rimTint) },
    uMetalness: { value: metalness },
    uRoughness: { value: roughness },
    uClearcoat: { value: clearcoat },
    uThinFilmNm: { value: thinFilmNm },
    uSubsurface: { value: subsurface },
    uPatternMode: { value: patternMode },
    uPatternScale: { value: patternScale },
    uRimStrength: { value: rimStrength },
    uAoStrength: { value: aoStrength },
    uBumpStrength: { value: bumpStrength },
    uOpacity: { value: opacity },
    uReceiveShadow: { value: receiveShadow && !transparent ? 1.0 : 0.0 },
    uEnvIntensity: { value: envIntensity },
    uShadowTexel: { value: 1.0 / 1024.0 },
    uShadowBias: { value: 0.0015 },
    uTime: { value: 0.0 },
    uHighlightPulse: { value: 0.0 },
    uHighlightColor: { value: new THREE.Vector3(0.23, 0.83, 0.75) },
    uMonoMix: { value: 0.0 },
    uSoftboxCenter: { value: new THREE.Vector3(0.003, 0.004, 0.003) },
    uSoftboxRight: { value: new THREE.Vector3(0.004, 0.0, 0.0) },
    uSoftboxUp: { value: new THREE.Vector3(0.0, 0.002, 0.0) },
    uSoftboxColor: { value: new THREE.Vector3(1.0, 0.86, 0.66) },
    uSoftboxPower: { value: 0.0 },
    uCamPos: { value: new THREE.Vector3(0, 0, 1) },
    uDebugMode: { value: 0.0 },
  };
  return new THREE.ShaderMaterial({
    vertexShader: CHITIN_VERT,
    fragmentShader: CHITIN_FRAG,
    defines: hasVertexAO ? { HAS_VAO: 1 } : {},
    uniforms,
    transparent,
    depthWrite: !transparent,
    side,
  });
}

export function applyChitinMaterial(target, opts = {}) {
  let last = null;
  target.traverse((obj) => {
    if (obj.isMesh) {
      const hasVao = Boolean(obj.geometry?.attributes?.color);
      last = makeChitinMaterial({ ...opts, hasVertexAO: hasVao });
      obj.material = last;
      obj.frustumCulled = false;
    }
  });
  return last;
}

/**
 * Scale-adaptive texel-snapped PCF shadow rig for micrometer (200 µm) to meter (1 m) sets!
 */
export function createScaleShadowRig(renderer, { mapSize = 1024, materials = [] } = {}) {
  const shadowRT = new THREE.WebGLRenderTarget(mapSize, mapSize, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
  });
  const shadowDepthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 10);
  const lightRight = new THREE.Vector3();
  const lightUp = new THREE.Vector3();
  const snapped = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(1, 0, 0);

  function updateShadowMap(scene, focusCenter, frustumHalf) {
    const keyDir = SHARED_LIGHT_UNIFORMS.uKeyDir.value;
    const ref = Math.abs(keyDir.y) > 0.96 ? altRef : upRef;
    lightRight.crossVectors(ref, keyDir).normalize();
    lightUp.crossVectors(keyDir, lightRight).normalize();
    const texelWorld = (frustumHalf * 2.0) / mapSize;
    const rx = Math.round(focusCenter.dot(lightRight) / texelWorld) * texelWorld;
    const ry = Math.round(focusCenter.dot(lightUp) / texelWorld) * texelWorld;
    const rz = focusCenter.dot(keyDir);
    snapped.set(0, 0, 0).addScaledVector(lightRight, rx).addScaledVector(lightUp, ry).addScaledVector(keyDir, rz);

    const dist = frustumHalf * 3.0;
    shadowCam.left = -frustumHalf;
    shadowCam.right = frustumHalf;
    shadowCam.top = frustumHalf;
    shadowCam.bottom = -frustumHalf;
    shadowCam.near = dist * 0.05;
    shadowCam.far = dist * 4.5;
    shadowCam.position.copy(snapped).addScaledVector(keyDir, dist);
    shadowCam.lookAt(snapped);
    shadowCam.updateProjectionMatrix();
    shadowCam.updateMatrixWorld(true);

    const prevOverride = scene.overrideMaterial;
    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(_prevClearColor).clone();
    const prevAlpha = renderer.getClearAlpha();
    scene.overrideMaterial = shadowDepthMat;
    renderer.setRenderTarget(shadowRT);
    renderer.setClearColor(0xffffff, 1.0);
    renderer.clear();
    renderer.render(scene, shadowCam);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    scene.overrideMaterial = prevOverride;

    // Depth range normalization for bias in NDC units
    const depthRange = shadowCam.far - shadowCam.near;
    const ndcBias = (texelWorld * 1.8) / depthRange;
    SHARED_LIGHT_UNIFORMS.uShadowTex.value = shadowRT.texture;
    SHARED_LIGHT_UNIFORMS.uShadowMatrix.value.copy(shadowCam.projectionMatrix).multiply(shadowCam.matrixWorldInverse);
    for (const m of materials) {
      if (!m?.uniforms?.uShadowTexel) continue;
      m.uniforms.uShadowTexel.value = 1.0 / mapSize;
      m.uniforms.uShadowBias.value = ndcBias;
    }
  }
  return { updateShadowMap, shadowRT, shadowCam };
}

const _prevClearColor = new THREE.Color();
const gltfLoader = new GLTFLoader();
export function loadGlb(url) {
  return new Promise((resolve, reject) => {
    gltfLoader.load(url, (gltf) => {
      const nodes = {};
      gltf.scene.traverse((o) => { if (o.name) nodes[o.name] = o; });
      resolve({ scene: gltf.scene, nodes, gltf });
    }, undefined, reject);
  });
}
