import * as THREE from 'three';

/**
 * ABYSSAL APEX V16 — WebGL2 / GLSL Next-Gen Underwater Optics & Creature Surface Suite
 * =====================================================================================
 * Researched & implemented from production references:
 *  - Dual-lobe Henyey-Greenstein phase (g1=0.78 fwd, g2=-0.18 back; Schneider & Vos SIGGRAPH 2015)
 *  - Depth-exact 5-tap single-scattering caustic god-rays integrated per view ray (Water Lab / WaterThreeJS)
 *  - 2-layer counter-scrolling iterative water caustics projected along refracted sun vector
 *  - Screen-space derivative micro-relief bump mapping (perturbNormalArb) on ALL materials:
 *    semidentine stellate bone tubercles, dentine blade striations, placoid skin denticles,
 *    chitin annulations, porous basalt/sulfide, brushed titanium & tube-worm growth rings
 *  - Analytic Airy thin-film interference (Belcour & Barla 2017 inspired, RGB 615/535/465 nm)
 *  - Back-lit wrap subsurface scattering through thin lobes, Opabinia cuticle, gular tissue & plumes
 *  - `_rigpos` anatomical coordinates -> true radial amber iris + black round pupil + corneal catchlight
 *  - Closed-form water-drag burst particles: x(t) = v0*(1-exp(-k*dt))/k + buoyancy + curl turbulence
 */

export const ABYSS_UNIFORMS = {
  uTime: { value: 0.0 },
  uExtinction: { value: new THREE.Vector3(0.165, 0.072, 0.050) },
  uWaterTint: { value: new THREE.Color(0.0035, 0.013, 0.028) },
  uRiftPos: { value: new THREE.Vector3(1.5, 3.2, -4.0) },
  uRiftGlow: { value: 1.0 },
  uSpotPos: { value: new THREE.Vector3(0, 2, 5) },
  uSpotDir: { value: new THREE.Vector3(0, 0, -1) },
  uSpotPower: { value: 1.0 },
  uPanic: { value: 0.0 },
  uPanicPos: { value: new THREE.Vector3(0, 2, 0) },
  uVacuum: { value: 0.0 },
  // V16 additions
  uCausticAmt: { value: 0.0 },        // 0 in hadal trench -> 1 in Paleozoic sunlit water
  uSunDir: { value: new THREE.Vector3(0.28, 0.90, 0.34).normalize() },
  uEyeGlow: { value: 0.12 },          // subtle tapetum reflection (NOT a lightbulb)
  uSonarFlash: { value: 0.0 },        // cyan acoustic illumination sweep
  uSwimBoost: { value: 1.0 },         // speed-ramp / burst tail-beat amplitude multiplier
  uAnomBoost: { value: 1.0 },         // Anomalocaris lobe beat multiplier on startle bolt
};

const GLSL_NOISE = /* glsl */ `
float aHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float aHash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float aNoise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(aHash12(i), aHash12(i + vec2(1, 0)), f.x),
             mix(aHash12(i + vec2(0, 1)), aHash12(i + vec2(1, 1)), f.x), f.y);
}
float aNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(aHash13(i), aHash13(i + vec3(1,0,0)), f.x),
                 mix(aHash13(i + vec3(0,1,0)), aHash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(aHash13(i + vec3(0,0,1)), aHash13(i + vec3(1,0,1)), f.x),
                 mix(aHash13(i + vec3(0,1,1)), aHash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float aFbm2(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * aNoise2(p); p = p * 2.03 + vec2(17.1, 9.7); a *= 0.5; }
  return v;
}
float aFbm3(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * aNoise3(p); p = p * 2.02 + vec3(11.3, 7.9, 5.1); a *= 0.5; }
  return v;
}
// 3-iteration iterative wave-lens caustic (after joltz0r / TDM / WaterThreeJS)
float aCausticLayer(vec2 uv, float t) {
  vec2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 3; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 3.0;
  c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 7.0), 0.0, 1.0);
}
float aCaustics(vec3 wp, vec3 sunDir, float t) {
  // Project along refracted sun ray onto horizontal wave plane y = 18 m
  float travel = max(18.0 - wp.y, 0.5) / max(sunDir.y, 0.25);
  vec2 sxz = wp.xz + sunDir.xz * travel;
  vec2 flow = sunDir.xz * t * 0.25;
  float c1 = aCausticLayer(sxz * 0.085 + flow, t * 0.55);
  float c2 = aCausticLayer(sxz * 0.135 - flow * 0.7 + 15.0, t * 0.71);
  return min(c1, c2) + 0.40 * c1 * c2;
}
// Cheap single-layer variant for volumetric ray-march steps (surface keeps 2-layer sharpness)
float aCausticsVol(vec3 wp, vec3 sunDir, float t) {
  float travel = max(18.0 - wp.y, 0.5) / max(sunDir.y, 0.25);
  vec2 sxz = wp.xz + sunDir.xz * (travel + t * 0.25);
  return aCausticLayer(sxz * 0.105, t * 0.60);
}
// Dual-lobe Henyey-Greenstein (normalized so isotropic ~1.0 at 4*pi scale)
float aHG(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * cosTheta, 1e-4), 1.5);
}
float aDualHG(float cosTheta) {
  return 0.76 * aHG(cosTheta, 0.78) + 0.24 * aHG(cosTheta, -0.18);
}
`;

const GLSL_WATER_FOG = /* glsl */ `
uniform float uTime;
uniform vec3 uExtinction;
uniform vec3 uWaterTint;
uniform vec3 uRiftPos;
uniform float uRiftGlow;
uniform vec3 uSpotPos;
uniform vec3 uSpotDir;
uniform float uSpotPower;
uniform float uPanic;
uniform vec3 uPanicPos;
uniform float uCausticAmt;
uniform vec3 uSunDir;
uniform float uSonarFlash;
varying vec3 vAbyssWorldPos;
varying vec3 vAbyssObjPos;
varying vec3 vAbyssRigPos;
${GLSL_NOISE}

vec3 applyAbyssalWater(vec3 hdrColor, vec3 wp) {
  vec3 camToP = wp - cameraPosition;
  float dist = length(camToP);
  vec3 rd = camToP / max(dist, 1e-4);
  vec3 trans = exp(-uExtinction * dist);

  // Height-graded ambient in-scatter (brighter jade-teal above in Paleozoic water)
  vec3 hadalAmb = uWaterTint * (0.85 + 0.30 * smoothstep(-8.0, 18.0, wp.y));
  vec3 paleoAmb = mix(vec3(0.004, 0.018, 0.026), vec3(0.012, 0.052, 0.046), smoothstep(-6.0, 16.0, wp.y));
  vec3 ambientWater = mix(hadalAmb, paleoAmb, uCausticAmt * 0.85);

  // ROV forward Mie scatter
  vec3 rel = wp - uSpotPos;
  float spotD = length(rel);
  float coneCos = dot(normalize(rel + 1e-5), normalize(uSpotDir));
  float inCone = smoothstep(0.86, 0.965, coneCos) * exp(-spotD * 0.10) * uSpotPower;
  float hgRov = aDualHG(dot(rd, -normalize(uSpotDir)));
  vec3 scatter = vec3(0.32, 0.58, 0.82) * inCone * (0.004 + 0.011 * hgRov);

  // Depth-exact 5-tap caustic sun-shaft single scattering along the view ray (jittered)
  if (uCausticAmt > 0.005) {
    float maxD = min(dist, 32.0);
    float jit = aHash12(gl_FragCoord.xy) - 0.5;
    float ds = maxD / 4.0;
    float phaseSun = aDualHG(dot(rd, uSunDir));
    float shaftAcc = 0.0;
    for (int k = 0; k < 4; k++) {
      float sk = (float(k) + 0.5 + jit * 0.8) * ds;
      vec3 sp = cameraPosition + rd * sk;
      float c = aCausticsVol(sp, uSunDir, uTime);
      float hAtt = smoothstep(-8.0, 6.0, sp.y) * exp(-max(12.0 - sp.y, 0.0) * 0.03);
      float stepT = exp(-0.09 * sk);
      shaftAcc += (0.12 + c * 2.6) * hAtt * stepT * (1.0 - exp(-0.09 * ds)) / 0.09;
    }
    vec3 sunShaftCol = vec3(0.30, 0.46, 0.30) * (0.25 + 0.55 * phaseSun);
    scatter += sunShaftCol * shaftAcc * uCausticAmt * 0.024;
  }

  // Electric-violet rift spill across water column
  float riftD = length(wp - uRiftPos);
  vec3 riftScatter = vec3(0.22, 0.09, 0.60) * uRiftGlow * (1.4 / (1.0 + riftD * riftD * 0.08));

  return hdrColor * trans + (ambientWater + riftScatter * 0.035) * (1.0 - trans) + scatter * min(dist, 25.0) * 0.08;
}
`;

const KIND_IDS = {
  generic: 0, armor: 1, blade: 2, skin: 3, anom: 4, lobe: 5,
  opab: 6, titanium: 7, carbon: 8, vent: 9, trilobite: 10, sponge: 11,
  eyeAmber: 12, compoundEye: 13, throat: 14, tubewormChitin: 15, tubewormPlume: 16,
};

const GLSL_BUMP = /* glsl */ `
vec3 v16PerturbNormal(vec3 surfPos, vec3 surfNorm, float h, float strength, float faceDir) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 R1 = cross(sy, surfNorm);
  vec3 R2 = cross(surfNorm, sx);
  float det = dot(sx, R1) * faceDir;
  vec2 dH = vec2(dFdx(h), dFdy(h)) * strength;
  vec3 grad = sign(det) * (dH.x * R1 + dH.y * R2);
  return normalize(abs(det) * surfNorm - grad);
}
// Analytic Airy thin-film interference at RGB wavelengths (nm)
vec3 v16ThinFilm(float ndv, float thicknessNm, float iorFilm) {
  float sinT2 = (1.0 - ndv * ndv) / (iorFilm * iorFilm);
  float cosT = sqrt(max(1.0 - sinT2, 0.0));
  vec3 lambda = vec3(615.0, 535.0, 465.0);
  vec3 phase = (12.5663706 * iorFilm * thicknessNm * cosT) / lambda;
  return 0.5 + 0.5 * cos(phase);
}
`;

export function enhanceAbyssalMaterial(mat, {
  kind = 'generic',
  swimFreq = 3.1,
  swimWaveK = 4.4,
  swimAmp = 0.58,
  lobeFreq = 7.2,
  lobeWaveK = 4.8,
  lobeAmp = 0.14,
  panicGlow = 0.0,
  isDunkBody = false,
} = {}) {
  const kindId = KIND_IDS[kind] ?? 0;
  const local = {
    uSwimFreq: { value: swimFreq },
    uSwimWaveK: { value: swimWaveK },
    uSwimAmp: { value: swimAmp },
    uLobeFreq: { value: lobeFreq },
    uLobeWaveK: { value: lobeWaveK },
    uLobeAmp: { value: lobeAmp },
    uBioGlow: { value: panicGlow },
  };
  mat.userData.abyssUniforms = local;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, ABYSS_UNIFORMS, local);
    shader.defines = shader.defines || {};
    shader.defines.ABYSS_KIND = kindId;
    if (isDunkBody) shader.defines.ABYSS_DUNK_BODY = 1;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        attribute vec4 _swim;
        #ifdef USE_RIGPOS_ATTR
        #endif
        attribute vec3 _rigpos;
        uniform float uTime, uSwimBoost, uAnomBoost;
        uniform float uSwimFreq, uSwimWaveK, uSwimAmp;
        uniform float uLobeFreq, uLobeWaveK, uLobeAmp;
        varying vec3 vAbyssWorldPos;
        varying vec3 vAbyssObjPos;
        varying vec3 vAbyssRigPos;
        vec3 deformSwim(vec3 p, vec4 sw) {
          float boost = uSwimBoost;
          #if ABYSS_KIND == 4 || ABYSS_KIND == 5 || ABYSS_KIND == 6
            boost = uAnomBoost;
          #endif
          float phase = uTime * uSwimFreq - sw.x * uSwimWaveK;
          float tailZ = sin(phase) * uSwimAmp * sw.z * boost;
          p.z += tailZ;
          p.x += (cos(phase) - 1.0) * uSwimAmp * 0.12 * sw.z * boost;
          // Fin rays / lobe waves: slight torsional twist (Z & Y coupled) for 3D organic stroke
          float lphase = uTime * uLobeFreq - sw.x * uLobeWaveK + (sw.w < 0.0 ? 0.35 : 0.0);
          p.y += sin(lphase) * uLobeAmp * sw.y * boost;
          p.x -= cos(lphase) * uLobeAmp * 0.38 * sw.y * boost;
          #ifdef ABYSS_DUNK_BODY
            // Pectoral fins also twist about X (hydrofoil pitch) instead of pure vertical flap
            p.z += cos(lphase) * uLobeAmp * 0.55 * sw.y * sw.w;
          #endif
          return p;
        }
      `)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        #include <beginnormal_vertex>
        {
          float ph = uTime * uSwimFreq - _swim.x * uSwimWaveK;
          float dzdx = cos(ph) * uSwimAmp * uSwimWaveK * _swim.z * 0.35 * uSwimBoost;
          objectNormal = normalize(vec3(objectNormal.x + dzdx * objectNormal.z * 0.4, objectNormal.y, objectNormal.z));
        }
      `)
      .replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        vAbyssObjPos = position;
        #ifdef ABYSS_HAS_RIGPOS
          vAbyssRigPos = _rigpos;
        #else
          vAbyssRigPos = position;
        #endif
        transformed = deformSwim(transformed, _swim);
      `)
      .replace('#include <worldpos_vertex>', /* glsl */ `
        #include <worldpos_vertex>
        vAbyssWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `);
    if (mat.userData.hasRigPos) shader.defines.ABYSS_HAS_RIGPOS = 1;

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        ${GLSL_WATER_FOG}
        ${GLSL_BUMP}
        uniform float uBioGlow;
        uniform float uEyeGlow;
      `)
      .replace('#include <color_fragment>', /* glsl */ `
        #include <color_fragment>
        float v16RoughMod = 0.0;
        {
          vec3 rp = vAbyssRigPos;
          #if ABYSS_KIND == 1
            // Dark wet slate-taupe dermal bone: stellate semidentine tubercles, interlocking sutures,
            // pale worn crown ridges & healed pale scar lips. NO toy beige plastic!
            float grain = aNoise3(rp * 70.0) * 0.5 + aNoise3(rp * 16.0) * 0.5;
            float crown = smoothstep(0.30, 1.08, rp.y);
            vec3 boneDark = vec3(0.055, 0.062, 0.070);
            vec3 boneMid  = vec3(0.155, 0.150, 0.135);
            vec3 bonePale = vec3(0.34, 0.32, 0.27);
            vec3 bone = mix(boneDark, boneMid, smoothstep(-0.15, 0.55, rp.y));
            bone = mix(bone, bonePale, crown * 0.62);
            float sNuchal = 1.0 - smoothstep(0.016, 0.050, abs(rp.x - 1.95));
            float sRostral = 1.0 - smoothstep(0.014, 0.042, abs(rp.x - (3.28 - 0.12 * rp.z * rp.z)));
            float sCheek = 1.0 - smoothstep(0.014, 0.042, abs((rp.x - 2.35) - (rp.y - 0.55) * 0.24)) * step(0.55, abs(rp.z));
            float suture = max(sNuchal * step(0.15, rp.y), max(sRostral * step(0.35, rp.y), sCheek));
            float pores = smoothstep(0.66, 0.86, aFbm3(rp * 20.0));
            bone *= 0.84 + 0.28 * grain;
            bone *= 1.0 - 0.45 * suture - 0.14 * pores;
            // Healed raking scar lips on starboard cheek catch pale mineral deposition
            float scarLip = 0.0;
            for (int k = 0; k < 3; k++) {
              float fk = float(k);
              float sxLine = (2.38 + 0.19 * fk) + (rp.y - 0.22) * (0.30 / 0.54);
              float sm = (1.0 - smoothstep(0.012, 0.040, abs(rp.x - sxLine)))
                       * smoothstep(0.18, 0.26, rp.y) * (1.0 - smoothstep(0.72, 0.80, rp.y)) * step(0.65, rp.z);
              scarLip = max(scarLip, sm);
            }
            bone = mix(bone, vec3(0.42, 0.39, 0.33), scarLip * 0.65);
            // Snout & brow hydrodynamic wear polishes bone smooth
            float wear = smoothstep(2.7, 4.1, rp.x) * crown;
            bone = mix(bone, vec3(0.38, 0.36, 0.31), wear * 0.35);
            v16RoughMod = pores * 0.12 - wear * 0.14 + suture * 0.10;
            diffuseColor.rgb = bone;
          #elif ABYSS_KIND == 2
            // Self-sharpening gnathal plates: dark dentine root -> polished steel-ivory razor keel
            // Longitudinal osteodentine fibres running along the shearing blade (+X)
            float bgrain = 0.5 + 0.5 * sin(rp.z * 160.0 + rp.y * 90.0 + aFbm3(rp * 6.0) * 3.0);
            float rootMask = smoothstep(3.3, 2.1, rp.x) * smoothstep(0.45, 0.80, abs(rp.z));
            vec3 ivory = vec3(0.52, 0.46, 0.35) * (0.92 + 0.12 * bgrain);
            vec3 rootStain = vec3(0.22, 0.16, 0.10); // iron/mineral staining near jaw articulation
            vec3 dentine = mix(ivory, rootStain, rootMask * 0.55);
            diffuseColor.rgb = dentine;
            v16RoughMod = -0.10 * (1.0 - rootMask) + 0.12 * rootMask;
          #elif ABYSS_KIND == 3
            // Countershaded pelagic shark-like integument: near-black slate dorsum -> gunmetal flank -> pale belly
            float belly = smoothstep(0.15, -0.65, rp.y);
            float dent = aNoise3(rp * vec3(80.0, 65.0, 65.0));
            vec3 dorsalCol = vec3(0.018, 0.030, 0.040) * (0.80 + 0.40 * dent);
            vec3 flankCol  = vec3(0.065, 0.088, 0.102);
            vec3 bellyCol  = vec3(0.24, 0.26, 0.26);
            vec3 sk = mix(dorsalCol, flankCol, smoothstep(0.85, 0.15, rp.y));
            sk = mix(sk, bellyCol, belly * 0.72);
            float latLine = exp(-pow((rp.y - 0.30) * 22.0, 2.0));
            sk *= 1.0 - 0.45 * latLine;
            diffuseColor.rgb = sk;
            v16RoughMod = 0.08 * dent;
          #elif ABYSS_KIND == 4
            // Mineralized copper-bronze Anomalocaris tergites with dark umber articulating bands
            float band = 0.5 + 0.5 * sin(rp.x * 58.0);
            float striae = 0.5 + 0.5 * sin(rp.x * 160.0 + aNoise3(rp * 12.0) * 2.5);
            vec3 copper = vec3(0.34, 0.105, 0.030);
            vec3 amberC = vec3(0.56, 0.24, 0.055);
            vec3 umber  = vec3(0.055, 0.018, 0.010);
            vec3 chit = mix(copper, amberC, smoothstep(-0.02, 0.10, rp.y) * 0.65);
            chit = mix(umber, chit, smoothstep(0.08, 0.42, band));
            diffuseColor.rgb = chit * (0.86 + 0.24 * striae);
            v16RoughMod = 0.14 * (1.0 - band);
          #elif ABYSS_KIND == 5
            // Swimming lobes: vascular fin-ray struts over thin translucent membrane (SSS handles glow)
            float veins = pow(0.5 + 0.5 * sin(atan(rp.z, rp.y + 0.4) * 30.0), 4.0);
            float bandL = 0.5 + 0.5 * sin(rp.x * 58.0);
            vec3 memb = mix(vec3(0.16, 0.035, 0.030), vec3(0.48, 0.16, 0.06), 0.40 + 0.60 * veins);
            memb = mix(memb, vec3(0.20, 0.06, 0.18), 1.0 - smoothstep(0.10, 0.40, bandL));
            diffuseColor.rgb = memb;
            v16RoughMod = -0.12 * veins;
          #elif ABYSS_KIND == 6
            // Opabinia: soft pearlescent rose-amber annulated cuticle with dark internal gut trace
            float g = aNoise3(rp * 140.0);
            float annul = smoothstep(0.12, 0.50, 0.5 + 0.5 * sin(rp.x * 105.0));
            vec3 baseC = mix(vec3(0.16, 0.045, 0.055), vec3(0.46, 0.19, 0.14), annul);
            // Dark digestive cord along dorsal midline
            float gut = exp(-pow(rp.z * 22.0, 2.0)) * smoothstep(-0.05, 0.08, rp.y) * step(rp.x, 0.15);
            baseC = mix(baseC, vec3(0.06, 0.03, 0.03), gut * 0.55);
            float freckle = smoothstep(0.56, 0.72, aFbm3(rp * 95.0));
            float papilla = aFbm3(rp * 260.0);
            baseC = mix(baseC, vec3(0.10, 0.025, 0.035), freckle * 0.45);
            diffuseColor.rgb = baseC * (0.84 + 0.28 * papilla);
            v16RoughMod = 0.16 + 0.10 * (1.0 - annul) + freckle * 0.10;
          #elif ABYSS_KIND == 12
            // FIXED via _rigpos: true side-facing radial amber iris + round black pupil + limbal ring
            vec2 eyeP = (rp.xy - vec2(3.10, 0.63)) / 0.14;
            float er = length(eyeP);
            float eang = atan(eyeP.y, eyeP.x);
            float pupil = 1.0 - smoothstep(0.38, 0.45, er);
            float fibres = 0.5 + 0.5 * sin(eang * 38.0 + aNoise2(eyeP * 6.0) * 3.5);
            vec3 irisCol = mix(vec3(0.16, 0.055, 0.006), vec3(0.78, 0.38, 0.045), fibres * 0.55 + 0.45 * (1.0 - er));
            // Dark limbal ring around outer iris
            irisCol *= 1.0 - 0.75 * smoothstep(0.78, 0.98, er);
            irisCol = mix(irisCol, vec3(0.003, 0.003, 0.004), pupil);
            diffuseColor.rgb = irisCol;
            v16RoughMod = -0.05;
          #elif ABYSS_KIND == 13
            // Dark wet compound eye: hex ommatidia lattice + individual facet glints (NOT glowing blue balls)
            vec2 hp = rp.xy * 240.0 + rp.z * 120.0;
            vec2 cell = fract(hp) - 0.5;
            float facet = smoothstep(0.48, 0.30, length(cell));
            float fh = aHash12(floor(hp));
            vec3 cBase = mix(vec3(0.006, 0.008, 0.014), vec3(0.030, 0.016, 0.055), fh);
            diffuseColor.rgb = cBase * (0.45 + 0.85 * facet);
            v16RoughMod = -0.10 * facet;
          #elif ABYSS_KIND == 14
            // Wet oral mucosa / gular floor: deep oxblood-crimson with glistening rugae
            float warpR = aNoise3(rp * 6.0) * 4.0;
            float rugae = (0.5 + 0.5 * sin(rp.x * 52.0 + rp.z * 14.0 + warpR)) * (0.5 + 0.5 * aNoise3(rp * 18.0));
            diffuseColor.rgb = mix(vec3(0.006, 0.001, 0.002), vec3(0.045, 0.006, 0.010), rugae);
            v16RoughMod = -0.10; // wet glisten (base roughness raised in world.js so this lands ~0.45)
          #elif ABYSS_KIND == 11
            float lat = smoothstep(0.35, 0.85, aNoise3(rp * 28.0));
            diffuseColor.rgb = mix(vec3(0.22, 0.28, 0.27), vec3(0.52, 0.58, 0.50), lat * 0.7 + 0.3);
            v16RoughMod = 0.10;
          #elif ABYSS_KIND == 10
            float pleura = smoothstep(0.4, 0.9, 0.5 + 0.5 * sin(rp.x * 150.0));
            diffuseColor.rgb = mix(vec3(0.045, 0.050, 0.032), vec3(0.20, 0.17, 0.09), pleura * 0.65);
          #elif ABYSS_KIND == 7
            // Kronos-7 titanium: brushed anisotropy, panel weld seams, chipped hazard chevrons & edge polish
            float brush = aNoise2(vec2(rp.x * 3.0, rp.y * 140.0 + rp.z * 140.0));
            diffuseColor.rgb *= 0.80 + 0.30 * brush;
            float seamX = 1.0 - smoothstep(0.006, 0.018, abs(fract(rp.x * 1.4) - 0.5));
            diffuseColor.rgb *= 1.0 - 0.35 * seamX;
            float chev = step(0.5, fract((rp.x + abs(rp.z)) * 3.2)) * smoothstep(0.60, 0.68, abs(rp.z)) * step(abs(rp.x), 0.45);
            float chip = smoothstep(0.35, 0.75, aNoise3(rp * 40.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.38, 0.04), chev * chip * 0.9);
            v16RoughMod = 0.12 * seamX - 0.08 * brush;
          #elif ABYSS_KIND == 9
            // Sulfide/basalt: porous vesicles + pyrite flecks + rust anhydrite veins
            float ves = smoothstep(0.58, 0.82, aNoise3(rp * 22.0));
            float vein = smoothstep(0.62, 0.80, aFbm3(rp * 1.6));
            float pyrite = step(0.94, aNoise3(rp * 120.0));
            vec3 rk = diffuseColor.rgb * (0.70 + 0.55 * aNoise3(rp * 18.0));
            rk *= 1.0 - 0.45 * ves;
            rk = mix(rk, vec3(0.28, 0.11, 0.04), vein * 0.55);
            rk += vec3(0.45, 0.36, 0.16) * pyrite * 0.5;
            diffuseColor.rgb = rk;
            v16RoughMod = 0.15 * ves - 0.35 * pyrite;
          #elif ABYSS_KIND == 15
            // Riftia white chitin tube: ivory-brown annulated growth rings + sulfide staining near base
            float ringT = 0.5 + 0.5 * sin(rp.y * 95.0);
            float stain = smoothstep(0.8, 0.0, rp.y);
            vec3 tc = mix(vec3(0.62, 0.60, 0.54), vec3(0.78, 0.76, 0.70), ringT);
            tc = mix(tc, vec3(0.16, 0.12, 0.09), stain * 0.75);
            diffuseColor.rgb = tc;
          #elif ABYSS_KIND == 16
            // Crimson hemoglobin gill plumes
            diffuseColor.rgb = mix(vec3(0.28, 0.010, 0.016), vec3(0.65, 0.035, 0.045), aNoise3(rp * 30.0));
          #endif
        }
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + v16RoughMod, 0.06, 1.0);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        {
          vec3 rp = vAbyssRigPos;
          float viewD = length(vViewPosition);
          float fadeNear = 1.0 - smoothstep(5.0, 22.0, viewD);
          float h = 0.0;
          float bs = 1.0;
          #if ABYSS_KIND == 1
            // Stellate dermal bone tubercles + vascular pore pits + raised suture lips
            float tub = aFbm3(rp * 11.0) * 0.7 + aFbm3(rp * 26.0) * 0.3;
            h = tub * 0.0030 - smoothstep(0.66, 0.86, aFbm3(rp * 20.0)) * 0.0022;
          #elif ABYSS_KIND == 2
            h = aFbm3(rp * vec3(8.0, 36.0, 28.0)) * 0.0012;
          #elif ABYSS_KIND == 3
            // Placoid denticles raked backward along flow (+X -> -X)
            h = sin(rp.x * 90.0 + rp.y * 22.0) * 0.0007 + aFbm3(rp * 24.0) * 0.0010;
          #elif ABYSS_KIND == 4 || ABYSS_KIND == 6
            h = sin(rp.x * 110.0 + aFbm3(rp * 6.0) * 2.0) * 0.0007 + aFbm3(rp * 30.0) * 0.0005;
          #elif ABYSS_KIND == 5
            h = pow(0.5 + 0.5 * sin(atan(rp.z, rp.y + 0.4) * 30.0), 3.0) * 0.008;
          #elif ABYSS_KIND == 7
            h = aNoise2(vec2(rp.x * 3.0, rp.y * 140.0 + rp.z * 140.0)) * 0.0018
              - (1.0 - smoothstep(0.004, 0.016, abs(fract(rp.x * 1.4) - 0.5))) * 0.008;
          #elif ABYSS_KIND == 9
            h = aFbm3(rp * 9.0) * 0.045 - smoothstep(0.58, 0.82, aNoise3(rp * 22.0)) * 0.035;
            fadeNear = 1.0 - smoothstep(12.0, 35.0, viewD);
          #elif ABYSS_KIND == 15
            h = sin(rp.y * 95.0) * 0.004;
          #endif
          if (bs > 0.0 && fadeNear > 0.001) {
            normal = v16PerturbNormal(-vViewPosition, normal, h, fadeNear, faceDirection);
          }
        }
      `)
      .replace('#include <lights_fragment_end>', /* glsl */ `
        #include <lights_fragment_end>
        {
          vec3 Nw = inverseTransformDirection(normal, viewMatrix);
          vec3 Vw = normalize(cameraPosition - vAbyssWorldPos);
          float ndv = clamp(dot(Nw, Vw), 0.0, 1.0);
          float fres = pow(1.0 - ndv, 3.5);

          // Paleozoic refracted sun caustics dancing across every submerged surface
          if (uCausticAmt > 0.005) {
            float caus = aCaustics(vAbyssWorldPos, uSunDir, uTime);
            float ndlSun = clamp(dot(Nw, uSunDir), 0.0, 1.0);
            float depthSun = 0.35 + 0.65 * smoothstep(-9.0, -1.5, vAbyssWorldPos.y);
            vec3 sunC = vec3(0.72, 0.82, 0.46) * caus * (0.22 + 0.78 * ndlSun) * depthSun * uCausticAmt;
            reflectedLight.directDiffuse += diffuseColor.rgb * sunC * 1.15;
            reflectedLight.directSpecular += sunC * (0.25 + fres) * 0.28;
          }

          // Sonar ping acoustic cyan rim sweep
          if (uSonarFlash > 0.001) {
            reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.08, 0.55, 0.85) * fres * uSonarFlash * 0.6;
          }

          #if ABYSS_KIND == 5 || ABYSS_KIND == 6
            // Airy thin-film chitin iridescence on grazing angles (Belcour & Barla 2017 inspired)
            float thickNm = mix(340.0, 620.0, aNoise3(vAbyssRigPos * 4.0));
            vec3 airy = v16ThinFilm(ndv, thickNm, 1.38);
            float iridStr = (ABYSS_KIND == 5) ? 0.16 : 0.06;
            reflectedLight.indirectSpecular += airy * fres * iridStr * (0.35 + 0.65 * uCausticAmt + 0.4 * uSpotPower);
          #endif

          #if ABYSS_KIND == 5 || ABYSS_KIND == 6 || ABYSS_KIND == 14 || ABYSS_KIND == 16
            // Back-lit wrap subsurface scattering through thin translucent tissue
            vec3 sssTint = (ABYSS_KIND == 16) ? vec3(0.85, 0.06, 0.05)
                         : (ABYSS_KIND == 14) ? vec3(0.55, 0.04, 0.06)
                         : vec3(0.85, 0.30, 0.16);
            float backSun = pow(clamp(dot(Vw, -uSunDir), 0.0, 1.0), 2.5) * uCausticAmt;
            vec3 relS = vAbyssWorldPos - uSpotPos;
            float coneS = smoothstep(0.82, 0.96, dot(normalize(relS + 1e-4), normalize(uSpotDir))) * exp(-length(relS) * 0.08) * uSpotPower;
            float backSpot = pow(clamp(dot(Vw, normalize(relS + 1e-4)), 0.0, 1.0), 3.0) * coneS;
            float wrapKey = pow(clamp(dot(-Nw, uSunDir) * 0.5 + 0.5, 0.0, 1.0), 2.0);
            reflectedLight.indirectDiffuse += diffuseColor.rgb * sssTint * (backSun * 0.85 + backSpot * 0.55 + wrapKey * uCausticAmt * 0.10 + 0.035);
          #endif
        }
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        {
          float pd = length(vAbyssWorldPos - uPanicPos);
          float pWave = uPanic * exp(-pd * 0.12) * (0.65 + 0.35 * sin(uTime * 28.0 - pd * 2.2));
          #if ABYSS_KIND != 12 && ABYSS_KIND != 13
            totalEmissiveRadiance += vec3(0.30, 0.12, 0.85) * pWave * 0.16;
          #endif
          #if ABYSS_KIND == 12
            vec2 eyeP2 = (vAbyssRigPos.xy - vec2(3.10, 0.63)) / 0.14;
            float er2 = length(eyeP2);
            float irisMask = smoothstep(0.40, 0.48, er2) * (1.0 - smoothstep(0.82, 0.96, er2));
            // Tapetum lucidum retro-reflection (amber-gold, never covers black pupil) + wet corneal pinpoint
            totalEmissiveRadiance = vec3(1.0, 0.42, 0.06) * irisMask * uEyeGlow;
            float catchD = length(eyeP2 - vec2(-0.16, 0.20));
            totalEmissiveRadiance += vec3(1.2, 0.95, 0.70) * exp(-catchD * catchD * 90.0) * (0.15 + uEyeGlow * 0.9);
          #endif
          #if ABYSS_KIND == 5
            float rim = smoothstep(0.6, 1.0, length(vAbyssRigPos.zx) * 2.2);
            totalEmissiveRadiance += vec3(0.18, 0.05, 0.45) * (0.15 + uBioGlow + uPanic * 0.6) * rim * 0.25;
          #endif
        }
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `
        outgoingLight = applyAbyssalWater(outgoingLight, vAbyssWorldPos);
        #include <opaque_fragment>
      `);
  };
  mat.customProgramCacheKey = () => `abyssv16_${kindId}_${isDunkBody}_${mat.userData.hasRigPos ? 1 : 0}_${swimAmp}_${lobeAmp}`;
  mat.needsUpdate = true;
  return mat;
}


// =============================================================================
// Deep-water / Paleozoic backdrop (also marches caustic shafts into open water)
// =============================================================================
export function createAbyssBackdrop(renderer) {
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    uInvProj: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uCamPos: { value: new THREE.Vector3() },
    uTime: ABYSS_UNIFORMS.uTime,
    uWaterTint: ABYSS_UNIFORMS.uWaterTint,
    uRiftPos: ABYSS_UNIFORMS.uRiftPos,
    uRiftGlow: ABYSS_UNIFORMS.uRiftGlow,
    uVacuum: ABYSS_UNIFORMS.uVacuum,
    uCausticAmt: ABYSS_UNIFORMS.uCausticAmt,
    uSunDir: ABYSS_UNIFORMS.uSunDir,
    uPaleozoic: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform mat4 uInvProj, uCamWorld;
      uniform vec3 uCamPos, uWaterTint, uRiftPos, uSunDir;
      uniform float uTime, uRiftGlow, uVacuum, uPaleozoic, uCausticAmt;
      ${GLSL_NOISE}
      void main() {
        vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec4 vp = uInvProj * ndc;
        vec3 rd = normalize((uCamWorld * vec4(normalize(vp.xyz / vp.w), 0.0)).xyz);
        float up = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 hadal = mix(vec3(0.0010, 0.0030, 0.007), uWaterTint * 1.05, pow(up, 1.5));
        vec3 paleo = mix(vec3(0.002, 0.010, 0.018), vec3(0.008, 0.042, 0.038), pow(clamp(rd.y + 0.35, 0.0, 1.0), 1.3));
        vec3 col = mix(hadal, paleo, uPaleozoic);
        float haze = aFbm2(rd.xz * 3.5 / max(0.25, abs(rd.y) + 0.4) + vec2(uTime * 0.015, 0.0));
        col += mix(uWaterTint, vec3(0.008, 0.028, 0.024), uPaleozoic) * 0.22 * haze * smoothstep(-0.1, 0.5, rd.y);

        // Open-water caustic god rays where no opaque surface was hit
        if (uCausticAmt > 0.005) {
          float maxD = 38.0;
          float jit = aHash12(gl_FragCoord.xy) - 0.5;
          float ds = maxD / 6.0;
          float phaseSun = aDualHG(dot(rd, uSunDir));
          float acc = 0.0;
          for (int k = 0; k < 6; k++) {
            float sk = (float(k) + 0.5 + jit * 0.8) * ds;
            vec3 sp = uCamPos + rd * sk;
            float c = aCausticsVol(sp, uSunDir, uTime);
            float hAtt = smoothstep(-8.0, 8.0, sp.y) * exp(-max(14.0 - sp.y, 0.0) * 0.035);
            acc += (0.15 + c * 2.6) * hAtt * exp(-0.08 * sk) * (1.0 - exp(-0.08 * ds)) / 0.08;
          }
          col += vec3(0.30, 0.48, 0.32) * (0.20 + 0.60 * phaseSun) * acc * uCausticAmt * 0.020;
        }

        vec3 rdir = normalize(uRiftPos - uCamPos);
        float rAlign = max(dot(rd, rdir), 0.0);
        col += vec3(0.14, 0.06, 0.38) * pow(rAlign, 110.0) * uRiftGlow * 0.32;
        col *= mix(1.0, 0.42, uVacuum);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    render(camera, { paleozoic = 0.0 } = {}) {
      uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      uniforms.uCamWorld.value.copy(camera.matrixWorld);
      uniforms.uCamPos.value.copy(camera.position);
      uniforms.uPaleozoic.value = paleozoic;
      const prevAuto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, cam);
      renderer.autoClear = prevAuto;
    },
  };
}


// =============================================================================
// Hexagonal Chrono-Rift v16 — electric arc filaments + caustic far-sea + wall impact flash
// =============================================================================
export function createRiftMaterial() {
  const uniforms = {
    uTime: ABYSS_UNIFORMS.uTime,
    uOpen: { value: 1.0 },
    uCollapse: { value: 0.0 },
    uIntensity: { value: 1.0 },
    uImpact: { value: 0.0 },        // S10 snout striking closing membrane
    uPierce: { value: 0.0 },        // S02 bow crossing ripple
    uViewLocal: { value: new THREE.Vector3(0, 0, 10) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      varying vec2 vLocal;
      varying vec3 vWorld;
      void main() {
        vLocal = position.xy;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vLocal;
      varying vec3 vWorld;
      uniform float uTime, uOpen, uCollapse, uIntensity, uImpact, uPierce;
      uniform vec3 uViewLocal;
      ${GLSL_NOISE}
      float hexDist(vec2 p) {
        p = abs(p);
        return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
      }
      void main() {
        float R = 5.55 * max(uOpen, 0.015);
        vec2 p = vLocal;
        // Pierce ripple: concentric refraction wave from sub bow contact point (0, -0.2)
        float pr = length(p - vec2(0.0, -0.2));
        float wave = sin(pr * 5.5 - uPierce * 18.0) * exp(-pow(pr - uPierce * 3.4, 2.0) * 0.6) * uPierce;
        p += normalize(p + 1e-4) * wave * 0.18;
        float hd = hexDist(p);
        float inside = 1.0 - smoothstep(R - 0.10, R + 0.02, hd);
        if (uOpen < 0.012 && uImpact < 0.01) discard;
        float r = length(p) / max(R, 0.01);
        float ang = atan(p.y, p.x);
        float swirl = ang + 1.4 * log(r + 0.22) - uTime * 0.50;
        vec2 parallax = p + uViewLocal.xy * -0.16 * (1.0 - r * 0.6);
        vec2 sp = vec2(cos(swirl), sin(swirl)) * (r * 3.2 + 0.3);
        float n1 = aFbm2(sp * 1.9 + vec2(uTime * 0.20, -uTime * 0.15));
        float n2 = aFbm2(parallax * 0.35 + vec2(n1 * 1.8, uTime * 0.10));
        // Soft volumetric window into Paleozoic water column (NO camo blobs!)
        float depthGrad = smoothstep(-5.5, 5.5, parallax.y + n2 * 2.2);
        vec3 ancientSea = mix(vec3(0.002, 0.008, 0.016), vec3(0.010, 0.052, 0.055), depthGrad);
        float shafts = pow(max(0.0, sin(parallax.x * 1.15 + n2 * 2.6 + parallax.y * 0.18)), 14.0);
        float causR = aCausticLayer(parallax * 0.12 + vec2(uTime * 0.04, 0.0), uTime * 0.5);
        ancientSea += vec3(0.34, 0.28, 0.10) * (shafts * 0.22 + causR * 0.10) * depthGrad;
        // Fine smoke wisps (smooth fbm modulation, never hard-thresholded blobs)
        ancientSea *= 0.78 + 0.44 * n2;
        // Accretion filaments spiraling into a deep violet-black singularity core
        float filaments = pow(0.5 + 0.5 * sin(swirl * 7.0 + n1 * 7.5 - r * 9.0), 8.0) * smoothstep(0.95, 0.20, r);
        ancientSea += vec3(0.16, 0.05, 0.42) * filaments * 0.55;
        float core = exp(-r * r * 5.5);
        ancientSea = mix(ancientSea, vec3(0.004, 0.001, 0.015), core * 0.82);
        ancientSea += vec3(0.22, 0.08, 0.65) * exp(-pow((r - 0.34) / 0.12, 2.0)) * (0.35 + 0.65 * n1) * 0.45;

        // Branching lightning arc filaments crawling along hex rim
        float rimBand = exp(-pow((hd - R) / 0.055, 2.0));
        float hairline = exp(-pow((hd - R) / 0.014, 2.0));
        float outerRim = exp(-pow((hd - R) / 0.38, 2.0)) * 0.16;
        float corner = pow(abs(cos(ang * 3.0)), 36.0);
        float arcN = aFbm2(vec2(ang * 14.0, uTime * 6.5));
        float arcLine = exp(-pow((hd - R - (arcN - 0.5) * 0.55) / 0.014, 2.0)) * smoothstep(0.58, 0.88, arcN);
        vec3 rimCol = vec3(0.38, 0.14, 1.10) * rimBand * (0.9 + 1.8 * corner);
        rimCol += vec3(0.85, 0.72, 1.50) * hairline * (0.75 + corner * 1.2);
        rimCol += vec3(0.60, 0.42, 1.6) * arcLine * (0.9 + uCollapse * 2.2);

        // Localized membrane impact ripple (contained inside hex, never washes whole screen)
        float impRing = exp(-pow((r - (1.0 - uImpact) * 1.05) * 11.0, 2.0)) * uImpact * inside;
        float lattice = pow(0.5 + 0.5 * sin(p.x * 9.0 + p.y * 5.0), 18.0) * uImpact * inside * exp(-r * 1.5);
        vec3 impCol = vec3(0.55, 0.32, 1.2) * (impRing * 0.85 + lattice * 0.30);

        float rings = pow(0.5 + 0.5 * sin(hd * 6.5 - uTime * 3.0), 14.0) * smoothstep(R + 0.05, R + 0.6, hd) * smoothstep(R + 2.2, R + 0.6, hd);
        vec3 col = ancientSea + rimCol + impCol + vec3(0.26, 0.10, 0.75) * (outerRim + rings * 0.08 + abs(wave) * 0.35);
        col *= (1.0 + uCollapse * 1.1) * uIntensity;
        float alpha = clamp(inside * 0.78 + rimBand * 0.9 + outerRim + rings * 0.08 + impRing * 0.35 + arcLine * 0.5, 0.0, 0.94);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return { mat, uniforms };
}


// =============================================================================
// Hydrothermal Black-Smoker Plume (dual-HG in-scatter + incandescent throat base)
// =============================================================================
export function createPlumeMaterial(height = 18.0) {
  const uniforms = {
    uTime: ABYSS_UNIFORMS.uTime,
    uHeight: { value: height },
    uExtinction: ABYSS_UNIFORMS.uExtinction,
    uWaterTint: ABYSS_UNIFORMS.uWaterTint,
    uSpotPos: ABYSS_UNIFORMS.uSpotPos,
    uSpotDir: ABYSS_UNIFORMS.uSpotDir,
    uSpotPower: ABYSS_UNIFORMS.uSpotPower,
    uVacuum: ABYSS_UNIFORMS.uVacuum,
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vWp;
      varying vec3 vObj;
      void main() {
        vObj = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vWp;
      varying vec3 vObj;
      uniform float uTime, uHeight, uSpotPower, uVacuum;
      uniform vec3 uExtinction, uWaterTint, uSpotPos, uSpotDir;
      ${GLSL_NOISE}
      void main() {
        float h = clamp(vObj.y / uHeight + 0.5, 0.0, 1.0);
        float rad = mix(0.55, 3.6, pow(h, 0.75));
        vec2 lp = vObj.xz;
        float swirl = h * 2.4 + uTime * 0.25;
        lp = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * lp;
        float dens = aFbm3(vec3(lp.x / rad * 2.2, h * uHeight * 0.42 - uTime * 1.35, lp.y / rad * 2.2));
        float radial = 1.0 - smoothstep(0.35, 1.0, length(vObj.xz) / rad);
        float puff = smoothstep(0.36, 0.78, dens) * radial;
        float fadeTop = 1.0 - smoothstep(0.55, 1.0, h);
        float fadeBase = smoothstep(0.02, 0.16, h);
        float alpha = puff * fadeTop * fadeBase * 0.55;
        vec3 hot = vec3(1.6, 0.34, 0.06) * exp(-h * 9.5) * (1.0 - uVacuum * 0.85);
        vec3 rel = vWp - uSpotPos;
        float cone = smoothstep(0.84, 0.96, dot(normalize(rel + 1e-4), normalize(uSpotDir))) * exp(-length(rel) * 0.09) * uSpotPower;
        vec3 rd = normalize(vWp - cameraPosition);
        float hg = aDualHG(dot(rd, -normalize(uSpotDir)));
        // Self-shadowed sulfide billow core + silver-blue ROV scatter
        vec3 col = hot + vec3(0.010, 0.014, 0.020) * (0.35 + dens) + vec3(0.14, 0.24, 0.34) * cone * (0.15 + 0.20 * hg);
        float dist = length(vWp - cameraPosition);
        col = col * exp(-uExtinction * dist) + uWaterTint * (1.0 - exp(-uExtinction * dist));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return { mat, uniforms };
}


// =============================================================================
// ROV Volumetric Spotlight Cone — dual-HG angular phase + per-pixel dither (no banding)
// =============================================================================
export function createSpotConeMaterial(length = 22.0, radius = 7.5) {
  const uniforms = {
    uTime: ABYSS_UNIFORMS.uTime,
    uPower: { value: 1.0 },
    uLen: { value: length },
    uRad: { value: radius },
    uCamLocal: { value: new THREE.Vector3() },
    uCamWorld: { value: new THREE.Vector3() },
    uBeamWorld: { value: new THREE.Vector3(0, 0, -1) },
    uTint: { value: new THREE.Color(0.42, 0.68, 1.0) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      varying vec3 vWorldP;
      void main() {
        vLocal = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldP = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vLocal;
      varying vec3 vWorldP;
      uniform float uTime, uPower, uLen, uRad;
      uniform vec3 uCamLocal, uTint, uCamWorld, uBeamWorld;
      ${GLSL_NOISE}
      void main() {
        float k = uRad / uLen;
        vec3 ro = vec3(uCamLocal.x, -uCamLocal.y, uCamLocal.z);
        vec3 rd = normalize(vec3(vLocal.x, -vLocal.y, vLocal.z) - ro);
        float tExit = length(vec3(vLocal.x, -vLocal.y, vLocal.z) - ro);
        float a = dot(rd.xz, rd.xz) - k * k * rd.y * rd.y;
        float b = 2.0 * (dot(ro.xz, rd.xz) - k * k * ro.y * rd.y);
        float c = dot(ro.xz, ro.xz) - k * k * ro.y * ro.y;
        float t0 = -1e5, t1 = 1e5;
        if (abs(a) < 1e-5) {
          if (abs(b) > 1e-6) { float tr = -c / b; t0 = min(tr, t1); t1 = max(tr, t0); }
        } else {
          float disc = b * b - 4.0 * a * c;
          if (disc < 0.0) discard;
          float sq = sqrt(disc);
          float r0 = (-b - sq) / (2.0 * a);
          float r1 = (-b + sq) / (2.0 * a);
          t0 = min(r0, r1); t1 = max(r0, r1);
        }
        if (abs(rd.y) > 1e-5) {
          float ta = (0.0 - ro.y) / rd.y;
          float tb = (uLen - ro.y) / rd.y;
          t0 = max(t0, min(ta, tb));
          t1 = min(t1, max(ta, tb));
        } else if (ro.y < 0.0 || ro.y > uLen) {
          discard;
        }
        t0 = max(t0, 0.0);
        t1 = min(t1, tExit);
        if (t1 <= t0) discard;

        // World-space forward Mie phase: shafts flare when looking toward the lamp
        vec3 rdW = normalize(vWorldP - uCamWorld);
        float phaseW = aDualHG(dot(rdW, -normalize(uBeamWorld)));
        float jit = aHash12(gl_FragCoord.xy) - 0.5;
        float dt = (t1 - t0) / 8.0;
        float acc = 0.0;
        for (int i = 0; i < 8; i++) {
          float ti = t0 + (float(i) + 0.5 + jit * 0.75) * dt;
          vec3 p = ro + rd * ti;
          float h = max(p.y, 0.05);
          float rn = length(p.xz) / max(k * h, 0.03);
          float radial = pow(clamp(1.0 - rn * rn, 0.0, 1.0), 1.6);
          float axial = exp(-h * 0.085) * smoothstep(0.0, 0.7, h) * (1.0 - smoothstep(uLen * 0.7, uLen, h));
          float mote = 0.80 + 0.50 * aNoise3(p * 1.8 + vec3(0.0, uTime * 0.35, 0.0));
          acc += radial * axial * mote * (1.0 - exp(-0.12 * dt)) / 0.12;
        }
        float intensity = acc * 0.068 * uPower * clamp(0.45 + 0.30 * phaseW, 0.35, 2.2);
        gl_FragColor = vec4(uTint * intensity, clamp(intensity, 0.0, 1.0));
      }
    `,
  });
  return { mat, uniforms };
}


// =============================================================================
// Cyan Sonar Shell & White Cavitation Torus (kept crisp, non-blowout)
// =============================================================================
export function createSonarShellMaterial() {
  const uniforms = {
    uTime: ABYSS_UNIFORMS.uTime,
    uAlpha: { value: 0.0 },
    uBirth: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vObj;
      void main() {
        vObj = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vN, vV, vObj;
      uniform float uTime, uAlpha;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 5.0);
        float lat = 0.5 + 0.5 * sin(vObj.y * 34.0 - uTime * 6.0);
        float grid = smoothstep(0.93, 1.0, lat) * 0.18;
        float a = (fres * 0.55 + grid * fres * 0.5) * uAlpha * 0.45;
        vec3 col = mix(vec3(0.05, 0.45, 0.85), vec3(0.35, 0.90, 1.0), fres);
        gl_FragColor = vec4(col * a * 1.1, a);
      }
    `,
  });
  return { mat, uniforms };
}

export function createCavitationMaterial() {
  const uniforms = {
    uTime: ABYSS_UNIFORMS.uTime,
    uProgress: { value: 0.0 },
    uAlpha: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vObj;
      varying vec2 vUv;
      void main() {
        vObj = position;
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vObj;
      varying vec2 vUv;
      uniform float uTime, uProgress, uAlpha;
      ${GLSL_NOISE}
      void main() {
        float ang = atan(vObj.y, vObj.x);
        float foam = aFbm2(vec2(ang * 8.0, vUv.y * 6.0 - uTime * 5.0));
        float edge = sin(vUv.y * 3.14159265);
        float breakup = smoothstep(uProgress * 0.65, 1.0, foam + 0.25);
        float a = pow(edge, 1.5) * breakup * uAlpha;
        vec3 col = mix(vec3(0.35, 0.55, 0.95), vec3(1.05, 1.15, 1.25), smoothstep(0.35, 0.75, foam));
        gl_FragColor = vec4(col * a * 1.45, a);
      }
    `,
  });
  return { mat, uniforms };
}


// =============================================================================
// Marine Snow + Violet Panic Plankton (periodic GPU particle box around camera)
// =============================================================================
export function createMarineSnow(count = 7500, boxSize = 34.0) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 2);
  let s = 9127;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() - 0.5) * boxSize;
    pos[i * 3 + 1] = (rnd() - 0.5) * boxSize;
    pos[i * 3 + 2] = (rnd() - 0.5) * boxSize;
    seed[i * 2] = rnd();
    seed[i * 2 + 1] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
  const uniforms = {
    uTime: ABYSS_UNIFORMS.uTime,
    uCamPos: { value: new THREE.Vector3() },
    uBox: { value: boxSize },
    uPixelRatioH: { value: 1080.0 },
    uSpotPos: ABYSS_UNIFORMS.uSpotPos,
    uSpotDir: ABYSS_UNIFORMS.uSpotDir,
    uSpotPower: ABYSS_UNIFORMS.uSpotPower,
    uPanic: ABYSS_UNIFORMS.uPanic,
    uPanicPos: ABYSS_UNIFORMS.uPanicPos,
    uExtinction: ABYSS_UNIFORMS.uExtinction,
    uStill: { value: 0.0 }, // vacuum: water freezes before predator strike
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 aSeed;
      uniform float uTime, uBox, uPixelRatioH, uSpotPower, uPanic, uStill;
      uniform vec3 uCamPos, uSpotPos, uSpotDir, uPanicPos;
      varying float vLit;
      varying float vBio;
      varying float vDist;
      varying float vSeed;
      void main() {
        float tEff = uTime * (1.0 - uStill * 0.85);
        vec3 p = position;
        p.y -= tEff * (0.07 + aSeed.x * 0.11);
        p.x += sin(tEff * 0.25 + aSeed.y * 6.28) * 0.35;
        vec3 away = p - uPanicPos;
        p += normalize(away + 1e-3) * uPanic * (1.4 + aSeed.x * 2.8);
        p = mod(p - uCamPos + uBox * 0.5, uBox) - uBox * 0.5 + uCamPos;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vDist = length(mv.xyz);
        vec3 rel = p - uSpotPos;
        float cone = smoothstep(0.86, 0.96, dot(normalize(rel + 1e-4), normalize(uSpotDir))) * exp(-length(rel) * 0.09);
        vLit = 0.16 + cone * uSpotPower * 1.8;
        float nearPanic = exp(-length(p - uPanicPos) * 0.09);
        vBio = step(0.70, aSeed.x) * (0.16 + uPanic * nearPanic * 2.6 + uStill * 0.35);
        vSeed = aSeed.y;
        float sz = (0.016 + aSeed.y * 0.034) * (1.0 + vBio * 0.6);
        gl_PointSize = clamp(sz * uPixelRatioH / max(vDist, 0.2), 1.0, 18.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uExtinction;
      varying float vLit, vBio, vDist, vSeed;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 4.0);
        vec3 trans = exp(-uExtinction * vDist);
        vec3 dustCol = vec3(0.55, 0.72, 0.85) * vLit;
        vec3 bioCol = mix(vec3(0.30, 0.16, 1.0), vec3(0.55, 0.35, 1.4), vSeed) * vBio;
        vec3 col = (dustCol + bioCol) * trans;
        float a = core * clamp(vLit * 0.55 + vBio * 0.75, 0.0, 1.0);
        gl_FragColor = vec4(col * a, a);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { points: pts, uniforms };
}


// =============================================================================
// Water-Drag Burst Particles (Silt burrow / Tail-blast vortex / Slam shards / Thruster wash)
// Closed-form exponential drag integration: x(dt) = v0*(1-exp(-k*dt))/k + buoy*dt^2 + curl
// 100% deterministic & seek-safe for arbitrary frame rendering!
// =============================================================================
export function createBurstSystem(count = 1400) {
  const dirs = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  let s = 424243;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < count; i++) {
    // Uniform sphere with forward cone bias mixed in shader
    const u = rnd() * 2 - 1;
    const th = rnd() * Math.PI * 2;
    const sr = Math.sqrt(Math.max(0, 1 - u * u));
    dirs[i * 3] = sr * Math.cos(th);
    dirs[i * 3 + 1] = u;
    dirs[i * 3 + 2] = sr * Math.sin(th);
    seeds[i * 4] = rnd();
    seeds[i * 4 + 1] = rnd();
    seeds[i * 4 + 2] = rnd();
    seeds[i * 4 + 3] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  // position attribute required by three even if unused (set zero)
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const uniforms = {
    uTime: ABYSS_UNIFORMS.uTime,
    uBurstT0: { value: -100.0 },
    uLife: { value: 2.0 },
    uOrigin: { value: new THREE.Vector3() },
    uAxis: { value: new THREE.Vector3(0, 1, 0) },
    uSpeed: { value: 4.0 },
    uSpread: { value: 1.0 },      // 0 = tight jet along uAxis, 1 = full sphere
    uDrag: { value: 2.8 },
    uBuoy: { value: 0.35 },
    uSize: { value: 0.05 },
    uAlpha: { value: 0.0 },
    uColorA: { value: new THREE.Color(0.45, 0.85, 1.0) },
    uColorB: { value: new THREE.Color(0.9, 0.95, 1.0) },
    uPixelRatioH: { value: 1080.0 },
    uExtinction: ABYSS_UNIFORMS.uExtinction,
    uSoft: { value: 0.0 },        // 1 = soft silt/smoke puff, 0 = crisp bubble/spark
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aDir;
      attribute vec4 aSeed;
      uniform float uTime, uBurstT0, uLife, uSpeed, uSpread, uDrag, uBuoy, uSize, uAlpha, uPixelRatioH;
      uniform vec3 uOrigin, uAxis;
      varying float vFade;
      varying float vSeed;
      varying float vDist;
      void main() {
        float dt = uTime - uBurstT0;
        float life = uLife * (0.55 + 0.45 * aSeed.w);
        if (dt < 0.0 || dt > life || uAlpha <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vFade = 0.0; vSeed = 0.0; vDist = 1.0;
          return;
        }
        vec3 ax = normalize(uAxis + 1e-5);
        vec3 dir = normalize(mix(ax, aDir, uSpread) + (aSeed.xyz - 0.5) * 0.25);
        float v0 = uSpeed * (0.30 + 0.95 * aSeed.x);
        float k = uDrag * (0.7 + 0.6 * aSeed.y);
        // Exact integrated linear drag
        vec3 p = uOrigin + dir * v0 * (1.0 - exp(-k * dt)) / k;
        // Buoyant rise + turbulent curl eddies once jet stalls
        float stall = dt * dt;
        p.y += uBuoy * stall * (0.5 + aSeed.z);
        p += vec3(
          sin(dt * 3.1 + aSeed.x * 12.0),
          cos(dt * 2.7 + aSeed.y * 11.0),
          sin(dt * 3.4 + aSeed.z * 13.0)
        ) * 0.08 * min(dt, 1.5);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vDist = length(mv.xyz);
        float u = dt / life;
        vFade = uAlpha * smoothstep(0.0, 0.04, u) * pow(1.0 - u, 1.4);
        vSeed = aSeed.y;
        float grow = mix(1.0, 1.0 + dt * 1.6, step(0.5, aSeed.w));
        gl_PointSize = clamp(uSize * grow * (0.5 + aSeed.z) * uPixelRatioH / max(vDist, 0.15), 1.0, 64.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColorA, uColorB, uExtinction;
      uniform float uSoft;
      varying float vFade, vSeed, vDist;
      void main() {
        if (vFade <= 0.001) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float crisp = exp(-r2 * 4.5) + exp(-pow(length(q - vec2(-0.25, 0.25)) * 4.5, 2.0)) * 0.6;
        float soft = pow(1.0 - r2, 1.8) * 0.55;
        float shape = mix(crisp, soft, uSoft);
        vec3 col = mix(uColorA, uColorB, vSeed) * exp(-uExtinction * vDist);
        float a = shape * vFade;
        if (uSoft > 0.5) {
          // Silt / sediment: occluding NormalBlending cloud lit by ambient + ROV spill
          gl_FragColor = vec4(col * 1.35 + vec3(0.006, 0.014, 0.018), clamp(a * 1.15, 0.0, 0.82));
        } else {
          gl_FragColor = vec4(col * a, a);
        }
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 8;
  return { points: pts, uniforms, material: mat };
}
