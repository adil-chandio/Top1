/**
 * V16 CINE FINISH — deterministic cinematic grade module for the GodV2 composer.
 *
 * Grade math (soft S-curve, lifted blacks, saturation, luma-weighted grain,
 * 1-LSB anti-banding dither) is adapted from `three-look` `src/look.js`
 * (MIT License, Copyright (c) 2026 zhaoyilun, https://github.com/zhaoyilun/three-look).
 * Split-tone + vignette + CA already live in the GodV2 final shader — this module
 * only adds what is missing, so there is exactly one source of truth per effect.
 *
 * Determinism: grain seed = uTime (film passes tSec, pinned 0 at loop seam) and
 * dither = pure function of gl_FragCoord. No wall-clock, no auto-exposure flicker.
 *
 * A/B contract: uGradeStrength defaults to 0.0 → shader is pixel-identical to the
 * ungraded GodV2 path (all mixes collapse, grain weight = 1.0, dither = 0).
 * V16 film passes `grade: 1.0`; V15 passes nothing → perfect baseline.
 */

export const CINE_GRADE_DEFAULTS = {
  grade: 0.0, // off unless the film opts in
  gradeSCurve: 0.18, // soft S-curve contrast mix
  gradeLift: [0.006, 0.008, 0.011], // lifted blacks (cool)
  gradeSat: 1.08, // gentle saturation
  grainLuma: 1.0, // luma-weighted grain (1 = full film-like weighting)
};

// Replaces the GodV2 tail (uniform grain + clamp) with the graded tail.
// Anchor must match god_v2_postfx_sdk.js finalMat fragmentShader exactly.
const GRADE_ANCHOR =
  '        float g = (hash12(baseUv * uResolution + fract(uTime * 37.0) * 100.0) - 0.5) * uGrain;\n' +
  '        outSrgb = clamp(outSrgb + vec3(g), 0.0, 1.0);';

const GRADE_BLOCK = `
        // ---- V16 CINE GRADE (three-look math, MIT zhaoyilun 2026; deterministic) ----
        float cgL = dot(outSrgb, vec3(0.2126, 0.7152, 0.0722));
        vec3 cgSC = outSrgb * outSrgb * (3.0 - 2.0 * outSrgb);
        outSrgb = mix(outSrgb, cgSC, uGradeSCurve * uGradeStrength);
        outSrgb = outSrgb * (1.0 - 0.012 * uGradeStrength) + uGradeLift * uGradeStrength;
        float cgL2 = dot(outSrgb, vec3(0.2126, 0.7152, 0.0722));
        outSrgb = mix(vec3(cgL2), outSrgb, mix(1.0, uGradeSat, uGradeStrength));
        float cgW = mix(1.0, mix(1.0, 0.3, smoothstep(0.25, 0.9, cgL2)), uGrainLuma * uGradeStrength);
        float g = (hash12(baseUv * uResolution + fract(uTime * 37.0) * 100.0) - 0.5) * uGrain * (1.0 + uGradeStrength) * cgW;
        outSrgb = clamp(outSrgb + vec3(g), 0.0, 1.0);
        outSrgb += (hash12(gl_FragCoord.xy * 1.37 + 11.0) - 0.5) * (2.0 / 255.0) * uGradeStrength;`;

export function injectCineGrade(finalMat) {
  if (finalMat.userData.cineGradeInjected) return;
  if (!finalMat.fragmentShader.includes(GRADE_ANCHOR)) {
    throw new Error('[CINE-GRADE] anchor not found in finalMat.fragmentShader — GodV2 shader drifted');
  }
  finalMat.fragmentShader = finalMat.fragmentShader.replace(GRADE_ANCHOR, GRADE_BLOCK);
  finalMat.fragmentShader = finalMat.fragmentShader.replace(
    'uniform float uScopeCrop;',
    `uniform float uScopeCrop;
      uniform float uGradeStrength;
      uniform float uGradeSCurve;
      uniform vec3 uGradeLift;
      uniform float uGradeSat;
      uniform float uGrainLuma;`
  );
  finalMat.uniforms.uGradeStrength = { value: CINE_GRADE_DEFAULTS.grade };
  finalMat.uniforms.uGradeSCurve = { value: CINE_GRADE_DEFAULTS.gradeSCurve };
  finalMat.uniforms.uGradeLift = { value: CINE_GRADE_DEFAULTS.gradeLift.slice() };
  finalMat.uniforms.uGradeSat = { value: CINE_GRADE_DEFAULTS.gradeSat };
  finalMat.uniforms.uGrainLuma = { value: CINE_GRADE_DEFAULTS.grainLuma };
  finalMat.userData.cineGradeInjected = true;
}

export function applyCineGradeOpts(u, opts = {}) {
  if (u.uGradeStrength === undefined) return; // composer without grade injection
  if (opts.grade !== undefined) u.uGradeStrength.value = opts.grade;
  if (opts.gradeSCurve !== undefined) u.uGradeSCurve.value = opts.gradeSCurve;
  if (opts.gradeLift !== undefined) u.uGradeLift.value = opts.gradeLift.slice
    ? opts.gradeLift.slice()
    : opts.gradeLift;
  if (opts.gradeSat !== undefined) u.uGradeSat.value = opts.gradeSat;
  if (opts.grainLuma !== undefined) u.uGrainLuma.value = opts.grainLuma;
}
