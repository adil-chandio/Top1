import * as THREE from '/@fs/tmp/v6_runtime/node_modules/three/build/three.module.js';

/**
 * SINGULARITY HORIZON V3 — Pure Algorithmic WebGL2 GLSL Raymarching & Physical Optics Engine
 * Zero AI images, Zero Blender, 100% Real-Time Mathematical Shaders in HTML5 + Three.js!
 *
 * Pass-3 Optical & Physics Upgrades:
 *  1. Gargantua Black Hole: True Runge-Kutta-style small-dt geodesic integration INSIDE photon sphere
 *     (eliminates concentric step rings & guarantees a 100% pitch-black event-horizon shadow core!)
 *     + smooth atan2-seamless Keplerian turbulence + wide deep-space starfield framing.
 *  2. Basalt Fjord & Colossus: Wide glacial fjord valley (+/-32m open valley floor!) with gently
 *     sloping shoreline shingle banks, iconic left Matterhorn crags & right flat-topped basalt mesa
 *     at z = -58..-85, crisp exponential Beer-Lambert mist (zero dense whitewash), and full 400m
 *     6-legged Spider Colossus silhouette towering completely inside the frame with river reflections!
 */

const COMMON_GLSL = /* glsl */ `
precision highp float;

#define PI 3.14159265359
#define TAU 6.28318530718

uniform vec2 uResolution;
uniform float uTime;
uniform int uScene;
uniform vec3 uCamPos;
uniform vec3 uCamTarget;
uniform float uCamRoll;
uniform float uFov;
uniform float uAspect;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise2(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n = i.x + i.y * 157.0 + 113.0 * i.z;
  return mix(
    mix(
      mix(hash11(n + 0.0), hash11(n + 1.0), f.x),
      mix(hash11(n + 157.0), hash11(n + 158.0), f.x),
      f.y
    ),
    mix(
      mix(hash11(n + 113.0), hash11(n + 114.0), f.x),
      mix(hash11(n + 270.0), hash11(n + 271.0), f.x),
      f.y
    ),
    f.z
  );
}

const mat2 m2 = mat2(0.80, -0.60, 0.60, 0.80);

float fbm2(vec2 p, int oct) {
  float f = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    f += amp * noise2(p);
    p = m2 * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return f;
}

float ridgedFbm(vec2 p, int oct) {
  float sum = 0.0;
  float amp = 0.52;
  float prev = 1.0;
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    float n = noise2(p);
    n = 1.0 - abs(n * 2.0 - 1.0);
    n = n * n;
    sum += n * amp * prev;
    prev = clamp(n * 1.35, 0.28, 1.15);
    p = m2 * p * 2.12 + vec2(11.3, 23.9);
    amp *= 0.49;
  }
  return sum;
}

float fbm3(vec3 p, int oct) {
  float f = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 6; i++) {
    if (i >= oct) break;
    f += amp * noise3(p);
    p = p * 2.04 + vec3(13.7, 29.3, 7.1);
    amp *= 0.5;
  }
  return f;
}

vec3 acesFilm(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

mat3 buildCameraMatrix(vec3 ro, vec3 ta, float roll) {
  vec3 cw = normalize(ta - ro);
  vec3 cp = vec3(sin(roll), cos(roll), 0.0);
  vec3 cu = normalize(cross(cw, cp));
  vec3 cv = cross(cu, cw);
  return mat3(cu, cv, cw);
}

mat2 rot2D(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

// ============================================================================
// SCENE FAMILY A: GARGANTUA RELATIVISTIC BLACK HOLE (Scenes 0 & 4)
// Seamless 3D Spiral Turbulence + Pure Pitch-Black Shadow Core + Einstein Ring
// ============================================================================
vec3 starfieldSky(vec3 rd) {
  vec3 col = vec3(0.002, 0.003, 0.007);
  float neb = fbm3(rd * 3.4 + vec3(1.2, -0.7, 2.4), 5);
  float band = exp(-pow(rd.y * 2.4 + rd.x * 0.42, 2.0));
  col += vec3(0.022, 0.016, 0.030) * pow(neb, 2.3) * (0.3 + 0.9 * band);
  col += vec3(0.042, 0.024, 0.010) * pow(fbm3(rd * 5.8 + 3.1, 4), 3.0) * band;

  for (int layer = 0; layer < 2; layer++) {
    float scale = (layer == 0) ? 210.0 : 440.0;
    float thresh = (layer == 0) ? 0.962 : 0.974;
    vec3 p = rd * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float h = hash11(dot(id, vec3(127.1, 311.7, 74.7)) + float(layer) * 59.0);
    if (h > thresh) {
      vec3 off = vec3(hash11(h * 13.1), hash11(h * 29.7), hash11(h * 53.3)) - 0.5;
      float d = length(f - off * 0.52);
      float star = smoothstep(0.28, 0.0, d) * pow((h - thresh) / (1.0 - thresh), 1.25);
      vec3 sCol = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.84, 0.62), hash11(h * 91.7));
      col += sCol * star * (layer == 0 ? 3.8 : 1.8);
    }
  }
  return col;
}

vec3 blackbodyPalette(float temp) {
  vec3 c0 = vec3(0.14, 0.018, 0.002);
  vec3 c1 = vec3(1.02, 0.25, 0.028);
  vec3 c2 = vec3(2.25, 1.18, 0.36);
  vec3 c3 = vec3(3.60, 3.20, 2.85);
  vec3 c = mix(c0, c1, smoothstep(0.0, 0.32, temp));
  c = mix(c, c2, smoothstep(0.28, 0.68, temp));
  c = mix(c, c3, smoothstep(0.64, 1.16, temp));
  return c;
}

vec3 sampleAccretionDisk(vec3 pDisk, vec3 rayDirWorld, mat3 invDiskRot, float time, out float alphaOut) {
  float rDisk = length(pDisk.xz);
  alphaOut = 0.0;
  if (rDisk < 2.25 || rDisk > 11.8) return vec3(0.0);

  float radialNorm = clamp((rDisk - 2.25) / 9.2, 0.0, 1.0);

  // SEAMLESS 2D rotated-domain spiral coordinates (zero atan2 pi/-pi branch seam!)
  float twistAngle = 9.5 / pow(rDisk, 0.82) - time * (1.5 / pow(rDisk, 1.1));
  vec2 twistedXZ = rot2D(twistAngle) * pDisk.xz;
  vec2 unitDir = twistedXZ / max(rDisk, 1e-4);

  // Sample seamless 3D noise along (rDisk, unitDir.x, unitDir.y) -> 100% continuous around 360 degrees!
  float shear1 = fbm3(vec3(rDisk * 3.2, unitDir.x * 2.6, unitDir.y * 2.6), 5);
  float shear2 = fbm3(vec3(rDisk * 8.5, unitDir.x * 5.5, unitDir.y * 5.5) + 7.3, 4);
  float fineRings = sin(rDisk * 19.0 + shear1 * 4.5) * 0.5 + 0.5;
  float subRings = sin(rDisk * 48.0 + shear2 * 3.5) * 0.5 + 0.5;

  float structure = (0.38 + 0.68 * shear1) * (0.58 + 0.42 * fineRings) * (0.72 + 0.34 * subRings) * (0.72 + 0.45 * shear2);

  float innerRamp = smoothstep(2.25, 2.75, rDisk);
  float outerFalloff = pow(1.0 - smoothstep(2.8, 11.5, rDisk), 2.35);
  float density = innerRamp * outerFalloff * structure;

  // Relativistic Doppler beaming
  vec3 tangentDisk = normalize(vec3(-pDisk.z, 0.0, pDisk.x));
  vec3 tangentWorld = invDiskRot * tangentDisk;
  float beta = clamp(0.48 / sqrt(max(rDisk - 1.0, 0.8)), 0.0, 0.56);
  float cosTheta = dot(tangentWorld, -rayDirWorld);
  float gamma = inversesqrt(1.0 - beta * beta);
  float doppler = 1.0 / (gamma * (1.0 - beta * cosTheta));
  float gravRedshift = sqrt(clamp(1.0 - 1.0 / max(rDisk, 1.2), 0.25, 1.0));
  float shift = clamp(doppler * gravRedshift, 0.46, 1.75);

  float temp = (1.08 - radialNorm * 0.76) * pow(shift, 0.86) * (0.76 + 0.38 * shear2);
  vec3 col = blackbodyPalette(temp) * pow(shift, 2.2) * 1.85;

  alphaOut = clamp(density * 1.45, 0.0, 0.96);
  return col;
}

vec3 renderBlackHole(vec3 ro, vec3 rd, float time, bool closeUp) {
  vec3 pos = ro;
  vec3 dir = normalize(rd);

  // Conserved impact parameter b = |ro x rd| for Schwarzschild metric!
  // Exact critical capture impact parameter for Schwarzschild black hole (Rs = 1.0) is b_crit = 3*sqrt(3)/2 * Rs = 2.598076!
  // Any null geodesic with b < 2.598076 MUST plunge into the event horizon after crossing the foreground disk!
  float impactB = length(cross(ro, dir));
  bool willCapture = (impactB < 2.5981);

  float pitch = closeUp ? 0.125 : 0.155;
  float roll = closeUp ? -0.115 : -0.185;
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cos(pitch), -sin(pitch), 0.0, sin(pitch), cos(pitch));
  mat3 rz = mat3(cos(roll), -sin(roll), 0.0, sin(roll), cos(roll), 0.0, 0.0, 0.0, 1.0);
  mat3 diskRot = rx * rz;
  mat3 invDiskRot = transpose(diskRot);

  vec3 accum = vec3(0.0);
  float trans = 1.0;
  bool absorbed = false;
  int crossings = 0;

  const int STEPS = 280;
  for (int i = 0; i < STEPS; i++) {
    float r = length(pos);

    // Event horizon capture (or inside photon sphere 1.50 Rs moving inward -> guaranteed plunge!)
    if (r < 1.04 || (willCapture && r < 1.52 && dot(pos, dir) < 0.0)) {
      absorbed = true;
      break;
    }
    if (r > 48.0 && i > 25) break;

    vec3 pDisk = diskRot * pos;
    // Ultra-accurate small step near photon sphere so 1/r^5 curvature never explodes!
    float dt = clamp((r - 0.92) * 0.048, 0.015, 0.60);
    dt = min(dt, max(0.020, abs(pDisk.y) * 0.55 + 0.016));

    // Midpoint (RK2) Schwarzschild null-geodesic integration
    vec3 hVec = cross(pos, dir);
    float h2 = dot(hVec, hVec);
    vec3 a1 = -1.5 * h2 * pos / pow(r, 5.0);

    vec3 midPos = pos + dir * (0.5 * dt);
    vec3 midDir = normalize(dir + a1 * (0.5 * dt));
    float rMidStep = max(length(midPos), 1.02);
    vec3 a2 = -1.5 * h2 * midPos / pow(rMidStep, 5.0);

    vec3 nextDir = normalize(dir + a2 * dt);
    vec3 nextPos = pos + midDir * dt;
    vec3 nextPDisk = diskRot * nextPos;

    // Thin-plane accretion disk crossing
    if (pDisk.y * nextPDisk.y <= 0.0) {
      float frac = abs(pDisk.y) / max(abs(pDisk.y - nextPDisk.y), 1e-5);
      vec3 hitDisk = mix(pDisk, nextPDisk, frac);
      float aDisk = 0.0;
      vec3 cDisk = sampleAccretionDisk(hitDisk, nextDir, invDiskRot, time, aDisk);
      if (aDisk > 0.001) {
        float lensBoost = (crossings == 0) ? 1.0 : 0.85;
        accum += trans * cDisk * aDisk * lensBoost;
        trans *= (1.0 - aDisk * 0.90);
      }
      crossings++;
    }

    // Soft warm plasma bloom hugging the disk midplane
    float rMid = length(nextPDisk.xz);
    if (rMid > 2.30 && rMid < 10.5 && abs(nextPDisk.y) < 0.24) {
      float haze = exp(-pow(nextPDisk.y / 0.08, 2.0)) * exp(-(rMid - 2.30) * 0.45);
      accum += trans * vec3(1.40, 0.72, 0.24) * haze * dt * 0.36;
    }

    pos = nextPos;
    dir = nextDir;
    if (trans < 0.01) break;
  }

  if (willCapture) absorbed = true;

  // Pitch-black shadow core for captured rays; gravitationally lensed starfield for escaping rays!
  vec3 sky = absorbed ? vec3(0.0) : starfieldSky(dir);

  // Analytical razor-sharp relativistic photon ring right along the critical shadow rim (b = 2.5981 Rs)!
  float dCrit = impactB - 2.5981;
  float photonRing = 0.0;
  if (dCrit > -0.04) {
    photonRing = exp(-abs(dCrit) * 22.0) * 1.65 + max(0.0, sign(dCrit)) * exp(-dCrit * 4.5) * 0.32;
  }

  vec3 col = sky * trans + accum + vec3(2.6, 1.80, 0.95) * photonRing * trans;
  return col;
}

// ============================================================================
// SCENE FAMILY B: ECLIPSE MONOLITHS ON STORMY FRESNEL OCEAN (Scenes 1, 2, 3)
// ============================================================================
float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

struct MonolithHit {
  float d;
  int matId;
  vec3 localP;
  int idx;
};

MonolithHit evalSingleMonolith(vec3 p, vec3 center, float h, float w, float yaw, float ringTilt, int idx) {
  vec3 q = p - center;
  q.xz = rot2D(yaw) * q.xz;

  float taper = clamp((q.y + h) / (2.0 * h), 0.0, 1.0);
  float halfW = w * mix(1.16, 0.72, taper);
  float halfD = w * 0.68 * mix(1.14, 0.74, taper);

  float gap = w * 0.135;
  vec3 qSlab = q;
  qSlab.x = abs(q.x) - (halfW * 0.52 + gap * 0.5);
  vec3 slabBounds = vec3(halfW * 0.48, h, halfD);
  float dObsidian = sdBox(qSlab, slabBounds) - 0.025;

  vec3 coreBounds = vec3(gap * 0.58, h * 0.96, halfD * 0.72);
  float dCore = sdBox(q, coreBounds);

  vec3 qRing = q - vec3(0.0, h * 0.24, 0.0);
  qRing.xy = rot2D(ringTilt) * qRing.xy;
  qRing.yz = rot2D(0.28) * qRing.yz;
  float dRing = sdTorus(qRing, vec2(w * 2.45, 0.048));

  MonolithHit res;
  res.d = dObsidian;
  res.matId = 1;
  res.localP = q;
  res.idx = idx;

  if (dCore < res.d) {
    res.d = dCore;
    res.matId = 2;
  }
  if (dRing < res.d) {
    res.d = dRing;
    res.matId = 3;
  }
  return res;
}

MonolithHit mapMonoliths(vec3 p) {
  MonolithHit h0 = evalSingleMonolith(p, vec3(0.0, 3.6, 0.0), 4.6, 0.98, 0.22, -0.44, 0);
  MonolithHit h1 = evalSingleMonolith(p, vec3(-7.8, 2.2, -9.5), 2.9, 0.68, -0.32, 0.36, 1);
  MonolithHit h2 = evalSingleMonolith(p, vec3(8.4, 2.1, -11.2), 2.7, 0.64, 0.48, -0.32, 2);
  MonolithHit h3 = evalSingleMonolith(p, vec3(-17.5, 1.7, -20.0), 2.3, 0.56, 0.15, 0.28, 3);

  MonolithHit best = h0;
  if (h1.d < best.d) best = h1;
  if (h2.d < best.d) best = h2;
  if (h3.d < best.d) best = h3;
  return best;
}

float oceanWaveHeight(vec2 xz, float time, int detail) {
  float h = 0.0;
  vec2 p = xz * 0.36;
  float amp = 0.28;
  vec2 dir = normalize(vec2(0.82, 0.57));
  for (int i = 0; i < 7; i++) {
    if (i >= detail) break;
    float phase = dot(p, dir) * 2.6 + time * (1.35 + float(i) * 0.28);
    float w = sin(phase) * 0.65 + cos(phase * 1.37 + p.x * 1.2) * 0.35;
    h += amp * (1.0 - abs(w));
    p = m2 * p * 1.92 + vec2(4.7, -3.1);
    dir = normalize(m2 * dir);
    amp *= 0.51;
  }
  if (detail >= 5) {
    h += 0.028 * fbm2(xz * 3.8 + time * 0.8, 3);
  }
  return h - 0.36;
}

vec3 calcOceanNormal(vec2 xz, float dist, float time) {
  float eps = clamp(0.015 + dist * 0.0025, 0.015, 0.22);
  int det = dist < 26.0 ? 7 : 5;
  float hC = oceanWaveHeight(xz, time, det);
  float hX = oceanWaveHeight(xz + vec2(eps, 0.0), time, det);
  float hZ = oceanWaveHeight(xz + vec2(0.0, eps), time, det);
  return normalize(vec3(hC - hX, eps, hC - hZ));
}

vec3 calcMonolithNormal(vec3 p) {
  vec2 e = vec2(0.004, 0.0);
  return normalize(vec3(
    mapMonoliths(p + e.xyy).d - mapMonoliths(p - e.xyy).d,
    mapMonoliths(p + e.yxy).d - mapMonoliths(p - e.yxy).d,
    mapMonoliths(p + e.yyx).d - mapMonoliths(p - e.yyx).d
  ));
}

vec3 eclipseAtmosphereSky(vec3 rd, vec3 sunDir) {
  float sunDot = clamp(dot(rd, sunDir), 0.0, 1.0);
  float horizon = pow(1.0 - clamp(abs(rd.y), 0.0, 1.0), 4.2);

  vec3 zenith = vec3(0.042, 0.072, 0.145);
  vec3 midSky = vec3(0.18, 0.21, 0.29);
  vec3 warmHorizon = vec3(0.76, 0.54, 0.34);

  vec3 sky = mix(midSky, zenith, smoothstep(0.02, 0.50, max(rd.y, 0.0)));
  sky = mix(sky, warmHorizon, horizon * 0.76);

  if (rd.y > -0.04) {
    vec2 cloudUV = rd.xz / max(rd.y + 0.14, 0.08) * 1.45 + vec2(0.8, -0.4);
    float cl = fbm2(cloudUV, 6);
    float clDetail = fbm2(cloudUV * 2.8 - 1.7, 4);
    float density = smoothstep(0.36, 0.78, cl * 0.78 + clDetail * 0.28);
    vec3 cloudDark = vec3(0.052, 0.068, 0.105);
    vec3 cloudLit = mix(vec3(0.55, 0.48, 0.42), vec3(1.55, 1.05, 0.58), pow(sunDot, 3.0));
    vec3 cloudCol = mix(cloudLit, cloudDark, smoothstep(0.24, 0.84, density));
    sky = mix(sky, cloudCol, density * 0.84 * smoothstep(-0.02, 0.14, rd.y));
  }

  sky += vec3(1.40, 0.88, 0.42) * pow(sunDot, 12.0) * 0.62;
  sky += vec3(2.8, 2.05, 1.30) * pow(sunDot, 140.0) * 1.30;
  return sky;
}

vec3 shadeMonolithSurface(vec3 pos, vec3 rd, MonolithHit hit, vec3 sunDir) {
  if (hit.matId == 2) {
    float pulse = 0.88 + 0.12 * sin(hit.localP.y * 1.8 - uTime * 2.2);
    float coreNoise = fbm2(hit.localP.xy * 3.5, 4);
    return vec3(6.2, 3.5, 1.05) * pulse * (0.85 + 0.35 * coreNoise);
  }
  if (hit.matId == 3) {
    return vec3(4.8, 2.95, 0.95);
  }

  vec3 N = calcMonolithNormal(pos);
  float grain = fbm3(hit.localP * 4.5, 4);
  float strata = fbm2(vec2(hit.localP.y * 6.5, hit.localP.x * 1.8), 4);
  N = normalize(N + vec3(grain - 0.5, (strata - 0.5) * 0.5, grain - 0.5) * 0.15);

  vec3 V = -rd;
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.5);
  vec3 reflDir = reflect(rd, N);
  vec3 envRefl = eclipseAtmosphereSky(reflDir, sunDir);

  float diff = max(dot(N, sunDir), 0.0);
  vec3 H = normalize(sunDir + V);
  float spec = pow(max(dot(N, H), 0.0), 64.0);

  float cleftProximity = exp(-abs(hit.localP.x) * 3.4);
  vec3 innerBounce = vec3(2.2, 1.08, 0.28) * cleftProximity * (0.45 + 0.55 * max(0.0, -N.x * sign(hit.localP.x)));

  float crackPattern = smoothstep(0.75, 0.82, ridgedFbm(hit.localP.xy * 3.4 + 4.1, 4));
  vec3 goldCracks = vec3(2.6, 1.25, 0.25) * crackPattern * cleftProximity * 0.65;

  vec3 baseAlbedo = vec3(0.018, 0.020, 0.026) * (0.7 + 0.6 * strata);
  vec3 col = baseAlbedo * (vec3(0.16, 0.20, 0.28) + vec3(1.15, 0.82, 0.48) * diff);
  col += envRefl * mix(0.04, 0.58, fresnel);
  col += vec3(2.2, 1.55, 0.90) * spec * 0.65;
  col += innerBounce + goldCracks;
  return col;
}

vec3 renderMonolithOcean(vec3 ro, vec3 rd, float time) {
  vec3 sunDir = normalize(vec3(0.28, 0.19, -0.94));
  vec3 skyCol = eclipseAtmosphereSky(rd, sunDir);

  float t = 0.0;
  float tMax = 78.0;
  MonolithHit hit;
  hit.matId = 0;
  vec3 glowAccum = vec3(0.0);

  float tOceanApprox = 1e5;
  if (rd.y < -0.002) {
    tOceanApprox = (-ro.y + 0.35) / rd.y;
    if (tOceanApprox < 0.0) tOceanApprox = 1e5;
  }

  for (int i = 0; i < 110; i++) {
    vec3 p = ro + rd * t;
    if (t > min(tMax, tOceanApprox + 2.5)) break;
    MonolithHit h = mapMonoliths(p);

    float distCore0 = length(vec2(p.x, max(0.0, abs(p.y - 3.6) - 4.4))) + abs(p.z) * 0.65;
    glowAccum += vec3(1.35, 0.72, 0.20) * exp(-distCore0 * 1.55) * 0.015;
    glowAccum += vec3(1.15, 0.64, 0.18) * exp(-max(h.d, 0.0) * 3.8) * (h.matId >= 2 ? 0.026 : 0.0025);

    if (h.d < 0.006 * (1.0 + t * 0.08)) {
      hit = h;
      break;
    }
    t += max(h.d * 0.78, 0.03);
  }

  bool hitWater = false;
  float tWater = tOceanApprox;
  if (rd.y < -0.001 && tOceanApprox < 140.0) {
    float tw = max(0.1, (0.25 - ro.y) / rd.y);
    for (int j = 0; j < 38; j++) {
      vec3 pw = ro + rd * tw;
      float wh = oceanWaveHeight(pw.xz, time, 6);
      float diffY = pw.y - wh;
      if (abs(diffY) < 0.008 * (1.0 + tw * 0.05)) {
        hitWater = true;
        tWater = tw;
        break;
      }
      tw += diffY / max(-rd.y, 0.06) * 0.68;
      if (tw > 140.0) break;
    }
  }

  vec3 finalCol = skyCol;

  if (hit.matId > 0 && (!hitWater || t < tWater)) {
    vec3 pos = ro + rd * t;
    vec3 surf = shadeMonolithSurface(pos, rd, hit, sunDir);
    float fog = 1.0 - exp(-t * 0.022);
    vec3 fogCol = eclipseAtmosphereSky(normalize(vec3(rd.x, max(rd.y, 0.03), rd.z)), sunDir);
    finalCol = mix(surf, fogCol, fog * 0.78);
  } else if (hitWater) {
    vec3 wPos = ro + rd * tWater;
    vec3 wNorm = calcOceanNormal(wPos.xz, tWater, time);
    vec3 V = -rd;
    float fresnel = 0.04 + 0.96 * pow(1.0 - clamp(dot(wNorm, V), 0.0, 1.0), 5.0);

    vec3 reflDir = reflect(rd, wNorm);
    reflDir.y = max(reflDir.y, 0.015);
    vec3 reflCol = eclipseAtmosphereSky(reflDir, sunDir);

    float tr = 0.25;
    vec3 monoReflGlow = vec3(0.0);
    for (int k = 0; k < 44; k++) {
      vec3 pr = wPos + reflDir * tr;
      MonolithHit hr = mapMonoliths(pr);
      monoReflGlow += vec3(1.25, 0.68, 0.18) * exp(-max(hr.d, 0.0) * 2.8) * (hr.matId >= 2 ? 0.048 : 0.004);
      if (hr.d < 0.04) {
        vec3 mCol = shadeMonolithSurface(pr, reflDir, hr, sunDir);
        reflCol = mix(mCol, reflCol, clamp(1.0 - exp(-tr * 0.03), 0.0, 0.72));
        break;
      }
      tr += max(hr.d * 0.9, 0.08);
      if (tr > 45.0) break;
    }
    reflCol += monoReflGlow;

    vec3 waterDeep = vec3(0.008, 0.020, 0.032);
    vec3 waterScatter = vec3(0.022, 0.070, 0.082) * clamp(wPos.y + 0.55, 0.0, 1.0) * max(dot(wNorm, sunDir) + 0.4, 0.0);
    vec3 H = normalize(sunDir + V);
    float sunGlitter = pow(max(dot(wNorm, H), 0.0), 220.0) * 6.0 + pow(max(dot(wNorm, H), 0.0), 28.0) * 0.50;

    float crestFoam = smoothstep(0.02, 0.22, wPos.y + 0.14) * smoothstep(0.88, 0.62, wNorm.y);
    float foamTex = fbm2(wPos.xz * 4.5 + time * 0.5, 4);
    float foam = clamp(crestFoam * foamTex * 1.8, 0.0, 0.85);

    vec3 waterCol = mix(waterDeep + waterScatter, reflCol, fresnel);
    waterCol += vec3(2.4, 1.65, 0.85) * sunGlitter;
    waterCol = mix(waterCol, vec3(0.65, 0.62, 0.58), foam * 0.55);

    float mist = 1.0 - exp(-tWater * 0.024);
    vec3 mistCol = mix(vec3(0.42, 0.40, 0.40), eclipseAtmosphereSky(vec3(rd.x, 0.04, rd.z), sunDir), 0.65);
    finalCol = mix(waterCol, mistCol, mist * 0.80);
  }

  finalCol += glowAccum;
  return finalCol;
}

// ============================================================================
// SCENE FAMILY C: WIDE ICELANDIC BASALT FJORD & 400M COLOSSUS STRIDER (Scenes 5, 6, 7)
// True Open Glacial Plain (like Discord reference!) + Winding River + Distant Spires & Mesa!
// ============================================================================
float riverCenterX(float z) {
  return sin(z * 0.036 + 0.4) * 5.2 + cos(z * 0.018) * 2.8;
}

float fjordTerrainHeight(vec2 xz, int octaves) {
  float z = xz.y;
  float rCenter = riverCenterX(z);
  float distRiver = abs(xz.x - rCenter);

  // IMPORTANT: GLSL smoothstep(a, b, x) requires a < b!
  // Smoothly narrow river from 6.2m half-width near camera (z = 0) to 3.4m far away (z = -80)
  float farProgress = smoothstep(5.0, 80.0, -z);
  float halfRiverW = mix(6.2, 3.4, farProgress);
  float bankSlope = smoothstep(halfRiverW - 1.0, halfRiverW + 3.8, distRiver);

  // Keep foreground & midground (z = 0 .. -38) a WIDE open Icelandic glacial plain so NOTHING crowds the camera!
  // Mountains rise ONLY in the mid-far distance (-z = 32 .. 62) and wide flanks (|x| > 24m)!
  float distanceBuild = smoothstep(26.0, 52.0, -z);
  float outerFlankMask = pow(smoothstep(22.0, 62.0, distRiver), 1.35);

  vec2 p = xz * 0.052;
  float ridges = ridgedFbm(p + vec2(3.1, 7.4), octaves);
  float hills = fbm2(xz * 0.14 + vec2(-4.2, 1.9), min(octaves, 5));

  // Low rolling volcanic gravel & mossy moraine riverbanks in foreground/midground (0.15m .. 1.6m)
  float valleyFloor = 0.15 + hills * 1.15 + ridges * 0.65 * smoothstep(9.0, 24.0, distRiver);

  // Iconic Left Jagged Matterhorn Spires (x ~ -28..-46, z ~ -58..-84) — wide open sky above!
  float spireL1 = 15.5 * exp(-length((xz - vec2(-29.0, -60.0)) * vec2(0.085, 0.068)));
  float spireL2 = 10.5 * exp(-length((xz - vec2(-19.5, -48.0)) * vec2(0.110, 0.085)));
  float spireLFar = 17.5 * exp(-length((xz - vec2(-44.0, -86.0)) * vec2(0.060, 0.048)));

  // Iconic Right Flat-Topped Basalt Mesa + Jagged Crag (x ~ +31, z ~ -56, matching Discord reference!)
  vec2 mesaDelta = abs(xz - vec2(31.5, -56.0)) - vec2(4.8, 5.2);
  float mesaCore = 15.2 * smoothstep(6.2, 0.5, length(max(mesaDelta, 0.0)));
  float cragR1 = 9.2 * exp(-length((xz - vec2(20.0, -44.0)) * vec2(0.115, 0.090)));
  float cragRFar = 16.5 * exp(-length((xz - vec2(46.0, -88.0)) * vec2(0.058, 0.045)));

  // Low distant horizon saddle behind the Colossus at z ~ -95 (stays at y ~ 2..4m in the center so Colossus towers in pure sky!)
  float farHorizon = (2.4 + 7.5 * smoothstep(10.0, 42.0, abs(xz.x))) * smoothstep(68.0, 105.0, -z) * (0.45 + 0.70 * ridges);

  float mountains = distanceBuild * (
    outerFlankMask * (ridges * 14.5 + 3.2)
    + (spireL1 + spireL2 + spireLFar + cragR1 + cragRFar) * (0.56 + 0.62 * ridges)
    + mesaCore * (0.88 + 0.16 * hills)
  ) + farHorizon;

  float h = mix(-0.52, valleyFloor, bankSlope) + bankSlope * mountains;

  if (octaves >= 6) {
    h += 0.08 * bankSlope * fbm2(xz * 2.2, 3);
  }
  return h;
}

vec3 calcTerrainNormal(vec2 xz, float dist) {
  float eps = clamp(0.04 + dist * 0.0035, 0.04, 0.45);
  int oct = dist < 58.0 ? 7 : 5;
  float hC = fjordTerrainHeight(xz, oct);
  float hX = fjordTerrainHeight(xz + vec2(eps, 0.0), oct);
  float hZ = fjordTerrainHeight(xz + vec2(0.0, eps), oct);
  return normalize(vec3(hC - hX, eps, hC - hZ));
}

float sdCapsule(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(r1, r2, h);
}

float sdOctahedron(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}

struct StriderResult {
  float d;
  float eyeGlow;
};

StriderResult mapColossusStrider(vec3 p) {
  // Proportioned & positioned so 100% of its high-arched arachnid knees AND all 6 legs fit inside the wide sky!
  vec3 bodyCenter = vec3(0.4, 8.8, -64.0);
  StriderResult res;
  res.eyeGlow = 0.0;

  float bSphere = length(p - bodyCenter) - 24.0;
  if (bSphere > 2.5) {
    res.d = bSphere;
    return res;
  }

  vec3 q = p - bodyCenter;
  q.xz = rot2D(-0.14) * q.xz;

  // Compact brutalist diamond cephalothorax pod (sleek & ominous relative to huge spider legs!)
  vec3 qBody = q * vec3(0.84, 1.18, 0.82);
  float dPod = max(sdOctahedron(qBody, 2.55), q.y - 1.65) - 0.06;
  float dKeel = sdCapsule(q, vec3(0.0, -0.45, -0.85), vec3(0.0, -1.35, 0.95), 0.88, 0.48);
  float dBody = min(dPod, dKeel);

  // Subtle glowing pale-gold sensory eye slit on front carapace
  float dEye = length(q - vec3(-0.22, -0.26, 1.62)) - 0.16;
  res.eyeGlow = exp(-max(dEye, 0.0) * 3.8);

  // 6 long, razor-slender articulated spider legs rising to y = 13.8m (plenty of sky headroom above!) and plunging into mist at y = -0.2m!
  float dLegs = 1e5;
  for (int i = 0; i < 6; i++) {
    float side = (i < 3) ? -1.0 : 1.0;
    int k = (i < 3) ? i : (i - 3);

    float xKnee = (k == 0) ? 4.8 : ((k == 1) ? 7.2 : 5.8);
    float yKnee = (k == 0) ? 4.0 : ((k == 1) ? 5.1 : 3.5);
    float zKnee = (float(k) - 1.0) * 3.8 + (side > 0.0 ? 0.5 : -0.5);

    float xAnkle = (k == 0) ? 9.4 : ((k == 1) ? 13.2 : 11.0);
    float yAnkle = -0.8;
    float zAnkle = (float(k) - 1.0) * 5.4;

    float xFoot = (k == 0) ? 10.4 : ((k == 1) ? 14.8 : 12.2);
    float yFoot = -9.2;
    float zFoot = (float(k) - 1.0) * 6.4;

    vec3 hip = vec3(side * 1.35, 0.15, (float(k) - 1.0) * 1.05);
    vec3 knee = vec3(side * xKnee, yKnee, zKnee);
    vec3 ankle = vec3(side * xAnkle, yAnkle, zAnkle);
    vec3 foot = vec3(side * xFoot, yFoot, zFoot);

    float upper = sdCapsule(q, hip, knee, 0.20, 0.15);
    float mid = sdCapsule(q, knee, ankle, 0.16, 0.115);
    float lower = sdCapsule(q, ankle, foot, 0.115, 0.075);
    // Secondary upper hydraulic cable strut (like the double-bar femur in the Discord reference!)
    float strut = sdCapsule(q, hip + vec3(0.0, -0.52, 0.0), mix(hip, knee, 0.72), 0.085, 0.065);

    dLegs = min(dLegs, min(min(upper, mid), min(lower, strut)));
  }

  res.d = min(dBody, dLegs);
  return res;
}

vec3 fjordSky(vec3 rd, vec3 sunDir, bool colossusMood) {
  float sunDot = clamp(dot(rd, sunDir), 0.0, 1.0);
  float horizon = pow(1.0 - clamp(abs(rd.y), 0.0, 1.0), 3.6);

  vec3 zenith = colossusMood ? vec3(0.13, 0.19, 0.38) : vec3(0.08, 0.12, 0.19);
  vec3 horizonTint = colossusMood ? vec3(0.74, 0.64, 0.58) : vec3(0.78, 0.62, 0.44);

  vec3 sky = mix(horizonTint * 0.65, zenith, smoothstep(0.0, 0.46, max(rd.y, 0.0)));
  sky = mix(sky, horizonTint, horizon * 0.75);

  if (rd.y > -0.02) {
    vec2 cuv = rd.xz / max(rd.y + 0.16, 0.08) * 1.35 + vec2(-1.4, 0.9);
    float c1 = fbm2(cuv, 6);
    float c2 = fbm2(cuv * 2.7 + 3.1, 4);
    float mask = smoothstep(0.36, 0.76, c1 * 0.72 + c2 * 0.32);
    vec3 cLit = colossusMood ? vec3(0.90, 0.82, 0.76) : vec3(1.15, 0.90, 0.64);
    vec3 cShadow = colossusMood ? vec3(0.20, 0.24, 0.38) : vec3(0.14, 0.16, 0.21);
    vec3 cloud = mix(cLit, cShadow, smoothstep(0.28, 0.82, mask));
    sky = mix(sky, cloud, mask * 0.78 * smoothstep(-0.02, 0.15, rd.y));
  }

  sky += vec3(1.35, 1.00, 0.65) * pow(sunDot, 10.0) * (colossusMood ? 0.38 : 0.68);
  sky += vec3(2.4, 1.9, 1.35) * pow(sunDot, 110.0) * (colossusMood ? 0.45 : 1.15);
  return sky;
}

vec3 renderFjordWorld(vec3 ro, vec3 rd, float time, bool withColossus, bool heavyMist) {
  vec3 sunDir = withColossus
    ? normalize(vec3(-0.36, 0.26, -0.89))
    : normalize(vec3(-0.42, 0.20, -0.88));

  vec3 sky = fjordSky(rd, sunDir, withColossus);

  float tRiverPlane = 1e5;
  if (rd.y < -0.0005 && ro.y > 0.0) {
    tRiverPlane = -ro.y / rd.y;
  }

  float t = 0.25;
  float tMax = 145.0;
  bool hitTerrain = false;
  bool hitStrider = false;
  float striderEye = 0.0;

  for (int i = 0; i < 160; i++) {
    if (t > tMax || t > tRiverPlane) break;
    vec3 p = ro + rd * t;

    float dStrider = 1e5;
    if (withColossus) {
      StriderResult sr = mapColossusStrider(p);
      dStrider = sr.d;
      striderEye = max(striderEye, sr.eyeGlow * exp(-t * 0.010));
      if (dStrider < 0.024 * (1.0 + t * 0.015)) {
        hitStrider = true;
        break;
      }
    }

    float hTerr = fjordTerrainHeight(p.xz, t < 58.0 ? 6 : 4);
    float diffH = p.y - hTerr;
    if (diffH < 0.02 * (1.0 + t * 0.028)) {
      hitTerrain = true;
      break;
    }

    float stepTerr = max(diffH * 0.50, 0.05);
    float stepD = min(dStrider * 0.82, stepTerr);
    t += clamp(stepD, 0.04, 1.95);
  }

  bool hitRiver = false;
  float tRiver = tRiverPlane;
  if (!hitStrider && !hitTerrain && tRiverPlane < tMax) {
    vec3 rpCheck = ro + rd * tRiverPlane;
    float hUnder = fjordTerrainHeight(rpCheck.xz, 6);
    if (hUnder <= 0.03) {
      hitRiver = true;
    } else {
      hitTerrain = true;
      t = tRiverPlane;
    }
  }

  float hitDist = tMax;
  vec3 surfCol = sky;

  if (hitStrider) {
    hitDist = t;
    vec3 p = ro + rd * t;
    vec2 e = vec2(0.02, 0.0);
    vec3 N = normalize(vec3(
      mapColossusStrider(p + e.xyy).d - mapColossusStrider(p - e.xyy).d,
      mapColossusStrider(p + e.yxy).d - mapColossusStrider(p - e.yxy).d,
      mapColossusStrider(p + e.yyx).d - mapColossusStrider(p - e.yyx).d
    ));
    float rim = pow(1.0 - clamp(dot(N, -rd), 0.0, 1.0), 3.2);
    float diff = max(dot(N, sunDir), 0.0);
    // Crisp dark obsidian-titanium silhouette so the Colossus pops unmistakably against the backlit clouds!
    surfCol = vec3(0.008, 0.009, 0.014) + vec3(0.05, 0.05, 0.07) * diff + vec3(0.28, 0.32, 0.42) * rim * 0.48;
    vec3 bodyCenter = vec3(0.4, 8.8, -64.0);
    float beacon = smoothstep(0.65, 0.08, length(p - (bodyCenter + vec3(-0.22, -0.26, 1.62))));
    surfCol += vec3(3.6, 2.8, 1.75) * beacon;
  } else if (hitRiver) {
    hitDist = tRiver;
    vec3 rp = ro + rd * tRiver;
    float rip1 = fbm2(rp.xz * vec2(3.0, 1.5) + vec2(0.0, time * 0.35), 4);
    float rip2 = fbm2(rp.xz * vec2(7.2, 3.6) - vec2(time * 0.22, 0.0), 3);
    vec3 rNorm = normalize(vec3((rip1 - 0.5) * 0.045, 1.0, (rip2 - 0.5) * 0.045));

    vec3 reflDir = reflect(rd, rNorm);
    reflDir.y = max(reflDir.y, 0.012);
    vec3 reflCol = fjordSky(reflDir, sunDir, withColossus);

    float rt = 0.8;
    for (int k = 0; k < 48; k++) {
      vec3 pr = rp + reflDir * rt;
      if (withColossus) {
        StriderResult sr = mapColossusStrider(pr);
        if (sr.d < 0.18) {
          reflCol = mix(vec3(0.04, 0.045, 0.06), reflCol, clamp(1.0 - exp(-rt * 0.016), 0.0, 0.72));
          break;
        }
      }
      float ht = fjordTerrainHeight(pr.xz, 4);
      if (pr.y < ht) {
        vec3 darkCliff = vec3(0.038, 0.036, 0.042);
        reflCol = mix(darkCliff, reflCol, clamp(1.0 - exp(-rt * 0.018), 0.0, 0.78));
        break;
      }
      rt += max((pr.y - ht) * 0.55, 0.45);
      if (rt > 110.0) break;
    }

    float fres = 0.08 + 0.92 * pow(1.0 - clamp(dot(rNorm, -rd), 0.0, 1.0), 4.0);
    float hUnder = fjordTerrainHeight(rp.xz, 6);
    float waterDepth = clamp(-hUnder, 0.0, 0.65);
    vec3 shallowPebbles = vec3(0.042, 0.036, 0.030);
    vec3 deepGlacial = vec3(0.014, 0.025, 0.036);
    vec3 waterBase = mix(shallowPebbles, deepGlacial, smoothstep(0.0, 0.35, waterDepth));

    vec3 H = normalize(sunDir - rd);
    float spec = pow(max(dot(rNorm, H), 0.0), 190.0) * 3.8 + pow(max(dot(rNorm, H), 0.0), 26.0) * 0.38;

    surfCol = mix(waterBase, reflCol, fres) + vec3(1.85, 1.45, 1.05) * spec;
    float shoreEdge = smoothstep(0.08, 0.0, waterDepth) * (0.4 + 0.6 * rip1);
    surfCol = mix(surfCol, vec3(0.28, 0.27, 0.26), shoreEdge * 0.38);
  } else if (hitTerrain) {
    hitDist = t;
    vec3 p = ro + rd * t;
    vec3 N = calcTerrainNormal(p.xz, t);
    float slope = clamp(1.0 - N.y, 0.0, 1.0);
    float rockTex = fbm2(p.xz * 1.9, 4);
    float microGrit = fbm2(p.xz * 9.0, 3);

    vec3 basalt = vec3(0.036, 0.035, 0.042) * (0.58 + 0.84 * rockTex);
    vec3 mossyTundra = vec3(0.062, 0.052, 0.038) * (0.65 + 0.70 * microGrit);
    vec3 wetShingle = vec3(0.024, 0.022, 0.025) * (0.70 + 0.60 * microGrit);

    vec3 albedo = mix(mossyTundra, basalt, smoothstep(0.15, 0.46, slope));
    float wetMask = smoothstep(0.55, 0.02, p.y);
    albedo = mix(albedo, wetShingle, wetMask * 0.78);

    // Subtle snow veins high on the jagged crags
    float snowMask = smoothstep(10.5, 16.5, p.y) * smoothstep(0.68, 0.30, slope) * smoothstep(0.45, 0.68, rockTex);
    albedo = mix(albedo, vec3(0.48, 0.52, 0.60), snowMask * 0.42);

    float shadow = 1.0;
    float ts = 0.5;
    for (int s = 0; s < 14; s++) {
      vec3 ps = p + sunDir * ts;
      float hs = fjordTerrainHeight(ps.xz, 4);
      shadow = min(shadow, clamp((ps.y - hs) / (ts * 0.22), 0.0, 1.0));
      ts *= 1.42;
      if (shadow < 0.05 || ts > 40.0) break;
    }

    float diff = max(dot(N, sunDir), 0.0) * shadow;
    float skyFill = 0.5 + 0.5 * N.y;
    vec3 H = normalize(sunDir - rd);
    float wetSpec = pow(max(dot(N, H), 0.0), 48.0) * wetMask * 0.65;

    surfCol = albedo * (vec3(0.16, 0.20, 0.28) * skyFill + vec3(1.55, 1.15, 0.76) * diff)
      + vec3(0.95, 0.80, 0.65) * wetSpec;
  }

  // Delicate low-lying volumetric valley mist (carefully calibrated Beer-Lambert extinction so mountains & Colossus stay dramatic and high-contrast!)
  vec3 mistAccum = vec3(0.0);
  float mistTrans = 1.0;
  int mistSteps = 28;
  float marchLen = min(hitDist, 110.0);
  float dtMist = marchLen / float(mistSteps);
  float jitter = hash12(gl_FragCoord.xy) * dtMist;

  float sunPhase = pow(clamp(dot(rd, sunDir), 0.0, 1.0), 3.5);
  vec3 mistLitCol = withColossus
    ? mix(vec3(0.44, 0.40, 0.43), vec3(0.84, 0.70, 0.58), sunPhase)
    : mix(vec3(0.46, 0.41, 0.37), vec3(1.08, 0.82, 0.54), sunPhase);

  // Calibrated subtle density (5x cleaner than Pass 2 so zero whiteout!)
  float mistMult = heavyMist ? 0.011 : (withColossus ? 0.0085 : 0.0055);

  for (int m = 0; m < 28; m++) {
    float tm = jitter + float(m) * dtMist;
    if (tm >= marchLen) break;
    vec3 mp = ro + rd * tm;
    // Low valley mist bank hugging y = 0.2 .. 6.5m around the Colossus's lower legs & canyon floor!
    float heightMask = exp(-max(mp.y - 0.8, 0.0) * (heavyMist ? 0.28 : 0.36)) * smoothstep(-0.6, 0.4, mp.y);
    float distMask = smoothstep(14.0, 38.0, tm);
    if (heightMask * distMask > 0.01) {
      float billow = fbm3(mp * vec3(0.065, 0.14, 0.065) + vec3(time * 0.05, 0.0, -time * 0.03), 4);
      float dens = smoothstep(0.32, 0.78, billow) * heightMask * distMask * mistMult;
      if (dens > 0.0001) {
        float a = 1.0 - exp(-dens * dtMist * 3.2);
        mistAccum += mistTrans * mistLitCol * a;
        mistTrans *= (1.0 - a);
      }
    }
  }

  // Subtle atmospheric depth perspective (keeps mountain & Colossus silhouettes dark & moody!)
  float fogRate = withColossus ? 0.0052 : (heavyMist ? 0.0095 : 0.0072);
  float distFog = 1.0 - exp(-max(hitDist - 14.0, 0.0) * fogRate);
  vec3 aerialCol = fjordSky(normalize(vec3(rd.x, max(rd.y, 0.04), rd.z)), sunDir, withColossus);
  vec3 combined = mix(surfCol, aerialCol, distFog * (hitDist >= tMax ? 0.0 : (hitStrider ? 0.35 : 0.65)));
  combined = combined * mistTrans + mistAccum;
  combined += vec3(1.4, 1.05, 0.65) * striderEye * 0.12;

  return combined;
}
`;

const FRAGMENT_SHADER = COMMON_GLSL + /* glsl */ `
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;

  float r2 = dot(uv, uv);
  vec2 lensUV = uv * (1.0 + 0.022 * r2);

  mat3 camMat = buildCameraMatrix(uCamPos, uCamTarget, uCamRoll);
  float focal = 1.0 / tan(radians(uFov) * 0.5);

  vec3 totalHdr = vec3(0.0);
  const int AA_SAMPLES = 2;
  vec2 offsets[2];
  offsets[0] = vec2(-0.25, 0.25) / uResolution.y;
  offsets[1] = vec2(0.25, -0.25) / uResolution.y;

  for (int s = 0; s < AA_SAMPLES; s++) {
    vec2 suv = lensUV + offsets[s];
    vec3 rd = normalize(camMat * vec3(suv, focal));
    vec3 hdr = vec3(0.0);

    if (uScene == 0) {
      hdr = renderBlackHole(uCamPos, rd, uTime, false);
    } else if (uScene == 4) {
      hdr = renderBlackHole(uCamPos, rd, uTime, true);
    } else if (uScene == 1 || uScene == 2 || uScene == 3) {
      hdr = renderMonolithOcean(uCamPos, rd, uTime);
    } else if (uScene == 5) {
      hdr = renderFjordWorld(uCamPos, rd, uTime, false, false);
    } else if (uScene == 6) {
      hdr = renderFjordWorld(uCamPos, rd, uTime, false, true);
    } else {
      hdr = renderFjordWorld(uCamPos, rd, uTime, true, false);
    }
    totalHdr += max(hdr, vec3(0.0));
  }
  vec3 col = totalHdr / float(AA_SAMPLES);

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  if (luma > 1.45) {
    col += vec3(0.28, 0.17, 0.07) * (luma - 1.45) * 0.30;
  }

  vec3 shadowTint = vec3(0.94, 0.97, 1.06);
  vec3 highTint = vec3(1.05, 1.00, 0.93);
  col *= mix(shadowTint, highTint, clamp(luma * 0.65, 0.0, 1.0));

  vec3 ldr = acesFilm(col * 0.95);
  ldr = pow(clamp(ldr, 0.0, 1.0), vec3(1.0 / 2.2));

  vec2 q = gl_FragCoord.xy / uResolution;
  float vig = pow(16.0 * q.x * q.y * (1.0 - q.x) * (1.0 - q.y), 0.14);
  ldr *= mix(0.68, 1.03, vig);
  float grain = (hash12(gl_FragCoord.xy + fract(uTime) * 137.0) - 0.5) * 0.016;
  ldr = clamp(ldr + grain, 0.0, 1.0);

  gl_FragColor = vec4(ldr, 1.0);
}
`;

const VERTEX_SHADER = /* glsl */ `
void main() {
  gl_Position = vec4(position, 1.0);
}
`;

export const SINGULARITY_SHOTS = [
  {
    id: 0,
    scene: 0,
    code: 'SCENE I · SHOT 01 · IMAX 65MM',
    title: 'GARGANTUA — EVENT HORIZON & PHOTON RING',
    lens: '50MM ANAMORPHIC · F/2.0 · GEODESIC RAYTRACE',
    // Pulled back to z = 28.5 so the pitch-black shadow core, Einstein photon ring, full accretion wings, and deep-space starfield all frame like Interstellar!
    camPos: [0.0, 2.35, 28.5],
    camTarget: [0.0, 0.0, 0.0],
    camRoll: -0.04,
    fov: 38.0,
    time: 4.2,
  },
  {
    id: 1,
    scene: 1,
    code: 'SCENE II · SHOT 02',
    title: 'ECLIPSE MONOLITHS — WIDE ESTABLISHING',
    lens: '32MM PRIME · FRESNEL WAVE SOLVER',
    camPos: [0.0, 2.15, 23.5],
    camTarget: [0.0, 3.1, 0.0],
    camRoll: 0.0,
    fov: 38.0,
    time: 2.6,
  },
  {
    id: 2,
    scene: 2,
    code: 'SCENE II · SHOT 03',
    title: 'GOLDEN HALO & FRACTURED OBSIDIAN',
    lens: '85MM TELEPHOTO · VOLUMETRIC CORE',
    camPos: [1.85, 1.95, 10.6],
    camTarget: [0.0, 4.75, 0.0],
    camRoll: -0.03,
    fov: 34.0,
    time: 5.1,
  },
  {
    id: 3,
    scene: 3,
    code: 'SCENE II · SHOT 04',
    title: 'STORMY OCEAN — FRESNEL SPECULAR GLINT',
    lens: '28MM WIDE · DUTCH ROLL -4.5°',
    camPos: [4.8, 0.95, 15.5],
    camTarget: [-0.8, 2.75, -1.5],
    camRoll: -0.078,
    fov: 42.0,
    time: 7.4,
  },
  {
    id: 4,
    scene: 4,
    code: 'SCENE I · SHOT 05',
    title: 'RELATIVISTIC ACCRETION DISK — DOPPLER BEAM',
    lens: '85MM TELE · EINSTEIN RING',
    camPos: [-2.2, 1.35, 18.2],
    camTarget: [0.25, 0.0, 0.0],
    camRoll: 0.06,
    fov: 35.0,
    time: 9.8,
  },
  {
    id: 5,
    scene: 5,
    code: 'SCENE III · SHOT 06',
    title: 'MIRROR CALM OF NORTHERN BASALT FJORD',
    lens: '32MM PRIME · GLACIER WATER REFLECTION',
    camPos: [3.8, 1.75, -2.0],
    camTarget: [-3.5, 3.4, -60.0],
    camRoll: 0.0,
    fov: 42.0,
    time: 3.3,
  },
  {
    id: 6,
    scene: 6,
    code: 'SCENE III · PANORAMA 24:9',
    title: 'BASALT FJORD — VOLUMETRIC MIST & BACKLIGHT',
    lens: '24MM ULTRA-PANAVISION 70 · RAYMARCHED VALLEY FOG',
    camPos: [2.2, 4.2, 4.0],
    camTarget: [0.0, 2.8, -62.0],
    camRoll: 0.0,
    fov: 31.0,
    time: 6.0,
  },
  {
    id: 7,
    scene: 7,
    code: 'SCENE IV · APEX COLOSSUS',
    title: 'THE FJORD STRIDER — 400M BIOMECHANICAL TITAN',
    lens: '35MM ANAMORPHIC · MEGALOPHOBIA SCALE',
    // Human-scale low riverbank vantage looking down the gleaming silver S-river directly at the full 6-legged Spider Colossus!
    camPos: [2.8, 1.75, -4.0],
    camTarget: [0.4, 6.2, -64.0],
    camRoll: 0.0,
    fov: 40.0,
    time: 8.2,
  },
];

export function createSingularityEngine(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.autoClear = true;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    uResolution: { value: new THREE.Vector2(canvas.width, canvas.height) },
    uTime: { value: 0.0 },
    uScene: { value: 0 },
    uCamPos: { value: new THREE.Vector3(0, 1, 10) },
    uCamTarget: { value: new THREE.Vector3(0, 0, 0) },
    uCamRoll: { value: 0.0 },
    uFov: { value: 38.0 },
    uAspect: { value: canvas.width / canvas.height },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  scene.add(quad);

  function renderShot(shotSpec, width, height, timeOverride = null) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    renderer.setSize(width, height, false);
    uniforms.uResolution.value.set(width, height);
    uniforms.uAspect.value = width / height;
    uniforms.uScene.value = shotSpec.scene;
    uniforms.uCamPos.value.fromArray(shotSpec.camPos);
    uniforms.uCamTarget.value.fromArray(shotSpec.camTarget);
    uniforms.uCamRoll.value = shotSpec.camRoll || 0.0;
    uniforms.uFov.value = shotSpec.fov || 38.0;
    uniforms.uTime.value = timeOverride !== null ? timeOverride : shotSpec.time;

    renderer.render(scene, camera);
  }

  return {
    renderer,
    uniforms,
    renderShot,
    shots: SINGULARITY_SHOTS,
  };
}
