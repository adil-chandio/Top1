/**
 * Monarch V16.2 — Material Lab (`material_lab_v16.js`)
 * ===================================================
 * Procedural PBR maps, generated in-browser from noise (no image files, no downloads, deterministic).
 *
 * Why: every set in this repo was a `MeshStandardMaterial` with one flat colour, which is exactly why the
 * frames read as "boxes". A surface starts to look real when it has three things — aggregate/breakup in the
 * albedo, variation in roughness, and a normal map that catches the key light. This module generates all
 * three at 512² from seeded value noise + fBm, so a re-render is bit-identical.
 *
 * Public API
 * ----------
 *   createConcreteMaps({ size, seed, tone, stain, wet }) -> { albedo, roughness, normal }
 *   makeConcreteMaterial({ repeat, ... })                -> THREE.MeshStandardMaterial
 *   makeWetAsphaltMaterial({...})                        -> THREE.MeshStandardMaterial
 *   makeSteelMaterial({...})                             -> THREE.MeshStandardMaterial
 *
 * All maps use `SRGBColorSpace` for albedo and linear for roughness/normal, `RepeatWrapping`, and
 * anisotropy where the renderer allows it.
 */
import * as THREE from 'three';

// ------------------------------------------------------------------ deterministic noise
function hash2(x, y, seed) {
  let h = x * 374761393 + y * 668265263 + seed * 2147483647;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) { return t * t * (3 - 2 * t); }

function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  const u = smooth(xf), v = smooth(yf);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x, y, seed, octaves = 5, lacunarity = 2.0, gain = 0.5) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 101);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

function dataTexture(pixels, size, { srgb = false, repeat = [1, 1] } = {}) {
  const tex = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Height field -> tangent-space normal map (sobel). */
function heightToNormal(height, size, strength = 2.2) {
  const out = new Uint8Array(size * size * 4);
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx, ny = -dy, nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const i = (y * size + x) * 4;
      out[i] = Math.round((nx * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return out;
}

/**
 * Concrete: aggregate speckle + large-scale staining + vertical water streaks + optional wetness.
 * `tone` is the base grey (0..1), `stain` and `wet` are 0..1 masks strength.
 */
export function createConcreteMaps({
  size = 512,
  seed = 7,
  tone = 0.62,
  stain = 0.55,
  wet = 0.35,
  repeat = [3, 3],
} = {}) {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      // aggregate: fine speckle, medium clumps, coarse blotches
      const fine = fbm(u * 96, v * 96, seed, 3, 2.0, 0.55);
      const med = fbm(u * 22, v * 22, seed + 31, 4, 2.1, 0.5);
      const coarse = fbm(u * 5, v * 5, seed + 77, 4, 2.0, 0.5);
      // vertical water streaks (run downward)
      const streak = Math.pow(fbm(u * 34, v * 3.2, seed + 133, 3, 2.0, 0.55), 3.0);
      // patches of polished/worn stone
      const wear = Math.pow(fbm(u * 9, v * 9, seed + 211, 3, 2.0, 0.5), 2.0);

      let g = tone * (0.62 + 0.30 * coarse + 0.16 * med + 0.10 * fine);
      g -= stain * 0.20 * Math.pow(med, 1.6);
      g -= stain * 0.16 * streak;
      g += 0.05 * (fine - 0.5);          // aggregate sparkle
      g -= wet * 0.18 * Math.pow(coarse, 2.0);
      g = Math.max(0.03, Math.min(0.98, g));

      const i = (y * size + x) * 4;
      // warm-grey concrete, slightly cooler in the wet patches
      albedo[i] = Math.round(255 * Math.min(1, g * 1.06));
      albedo[i + 1] = Math.round(255 * Math.min(1, g * 1.00));
      albedo[i + 2] = Math.round(255 * Math.min(1, g * 0.93));
      albedo[i + 3] = 255;

      // roughness: wet/streaked areas are smoother, aggregate is rougher
      const r = 0.94 - 0.45 * streak - 0.30 * Math.pow(coarse, 1.5) + 0.10 * fine;
      rough[i] = rough[i + 1] = rough[i + 2] = Math.round(255 * Math.max(0.08, Math.min(0.98, r)));
      rough[i + 3] = 255;

      height[y * size + x] = 0.55 * fine + 0.35 * med + 0.10 * coarse - 0.25 * streak + 0.2 * wear;
    }
  }

  const normal = heightToNormal(height, size, 3.0);
  return {
    albedo: dataTexture(albedo, size, { srgb: true, repeat }),
    roughness: dataTexture(rough, size, { repeat }),
    normal: dataTexture(normal, size, { repeat }),
  };
}

/** Convenience: a ready concrete material (uses the maps above). */
export function makeConcreteMaterial(opts = {}) {
  const maps = createConcreteMaps(opts);
  const mat = new THREE.MeshStandardMaterial({
    map: maps.albedo,
    roughnessMap: maps.roughness,
    normalMap: maps.normal,
    roughness: 1.0,
    metalness: opts.metalness ?? 0.03,
    color: new THREE.Color(opts.tint ?? 0xffffff),
    normalScale: new THREE.Vector2(opts.normalScale ?? 1.0, opts.normalScale ?? 1.0),
  });
  mat.userData.maps = maps;
  return mat;
}

/** Wet asphalt / river-bank mud: darker, glossier, with pooled-water variation. */
export function makeWetAsphaltMaterial({ seed = 19, repeat = [6, 6], size = 512 } = {}) {
  return makeConcreteMaterial({
    seed, repeat, size, tone: 0.26, stain: 0.85, wet: 0.95,
    metalness: 0.18, tint: 0x9aa3ad, normalScale: 0.8,
  });
}

/** Painted steel (girders, rebar): fine grain, high metalness, tight roughness band. */
export function makeSteelMaterial({ seed = 41, repeat = [2, 2], tint = 0x2b3440, size = 512 } = {}) {
  const maps = createConcreteMaps({ seed, repeat, size, tone: 0.4, stain: 0.9, wet: 0.2 });
  return new THREE.MeshStandardMaterial({
    map: maps.albedo,
    roughnessMap: maps.roughness,
    normalMap: maps.normal,
    color: new THREE.Color(tint),
    metalness: 0.9,
    roughness: 0.42,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
}

export default { createConcreteMaps, makeConcreteMaterial, makeWetAsphaltMaterial, makeSteelMaterial };
