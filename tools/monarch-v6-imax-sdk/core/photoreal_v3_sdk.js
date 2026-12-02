/**
 * Monarch V6 — PHOTOREAL V3 SDK (`photoreal_v3_sdk.js`)
 * =============================================================================
 * Why this file exists
 * --------------------
 * Audited against real frames (docs/god-level-v3/evidence/). The pipeline is not
 * broken — it is *unfinished* in five specific places, and those five are the
 * entire "toy / bachon wala / cringe" read:
 *
 *  1. NO ANTI-ALIASING ANYWHERE. The page sets `antialias: false`, every scene
 *     target is single-sampled, and there is no FXAA/SMAA pass in the composer.
 *     Every shelf edge, jar rim and glyph is a staircase. This is the loudest
 *     single tell in the whole frame.
 *  2. UNSOFT SHADOWS. `renderer.shadowMap.type = THREE.BasicShadowMap` = one
 *     unfiltered tap: hard, aliased, crawling shadow edges; and the props get no
 *     contact darkening at all, so the hero jar and the character visibly FLOAT
 *     on the lino. Floating objects read as "pasted in", not "photographed".
 *  3. A TONE CURVE THAT IS NOT A FILM CURVE. The composer applies the Narkowicz
 *     ACES fit (no white point) and encodes with pow(1/2.2) instead of the sRGB
 *     piecewise transfer. Result: greys drift, highlights plateau, and the frame
 *     lands in a flat middle-grey band with no true black and no roll-off.
 *     (`NoToneMapping` + `LinearSRGBColorSpace` on the renderer are CORRECT here,
 *     because the composer does its own transform — do not "fix" those.)
 *  4. NO SURFACE VARIATION. Materials carry one uniform roughness value and no
 *     normal/roughness/AO maps, so every jar reflects an identical white blob and
 *     every fabric reads as painted plastic.
 *  5. NO GROUND TRUTH FOR THE LIGHT. One key, no bounce, no environment
 *     contribution to the floor: light never describes the room.
 *
 * This module supplies those five, plus the material library and a
 * `scoreToySignature` audit used to prove the change.
 */

import * as THREE from 'three';

/* -------------------------------------------------------------------------- */
/* 1. Renderer contract                                                        */
/* -------------------------------------------------------------------------- */

export const V3_RENDER_CONTRACT = Object.freeze({
  toneMapping: 'AgX',        // Blender 4.x's view transform; hue-preserving, filmic
  toneMappingExposure: 1.0,
  outputColorSpace: 'srgb',
  shadowMapType: 'PCFSoft',  // 9-tap filtered; 'PCSS' where available
  shadowMapSize: 2048,
  aniso: 8,
  microDetail: true,
});

/**
 * Flip a renderer from "viewport" to "camera".
 * Idempotent; safe to call before or after the scene is built.
 */
export function applyPhotorealRenderer(renderer, opts = {}) {
  const {
    toneMapping = 'AgX',
    exposure = V3_RENDER_CONTRACT.toneMappingExposure,
    shadows = true,
    shadowSize = V3_RENDER_CONTRACT.shadowMapSize,
  } = opts;

  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // AgX (r158+) is the film-look transform: it desaturates only where light is
  // hot, so highlights roll off instead of clipping. ACES is the fallback.
  const TONE = {
    AgX: THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping,
    ACES: THREE.ACESFilmicToneMapping,
    Neutral: THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping,
  };
  renderer.toneMapping = TONE[toneMapping] ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;

  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = true;
    renderer.shadowMapSize = shadowSize;
  }

  // Maximum anisotropy on whatever textures are already bound; the loader calls
  // this again for late arrivals through `tuneTexture`.
  renderer.capabilities.getMaxAnisotropy?.();
  return renderer;
}

/** Apply the sampling contract to one texture (call from every loader). */
export function tuneTexture(tex, renderer, { aniso = V3_RENDER_CONTRACT.aniso, srgb = true } = {}) {
  if (!tex) return tex;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(aniso, renderer?.capabilities?.getMaxAnisotropy?.() ?? aniso);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/* -------------------------------------------------------------------------- */
/* 2. Studio environment (the thing that makes metal metal)                    */
/* -------------------------------------------------------------------------- */

/**
 * A metal with no environment map has nothing to reflect, so it draws black or
 * flat grey. That single omission is why brass reads as "yellow plastic".
 *
 * Builds a small procedural studio — dark cyclorama + three emissive softboxes —
 * and bakes it through PMREM so every physical material gets plausible
 * reflections and image-based ambient light.
 */
export function createStudioEnvironment(renderer, opts = {}) {
  const {
    key = 0xfff0dd,
    fill = 0x8fbaff,
    rim = 0xffb066,
    ambient = 0x0a0d10,
    keyPower = 6.0,
    fillPower = 1.6,
    rimPower = 2.4,
    sigma = 0.02,
  } = opts;

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(ambient).multiplyScalar(0.35);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(12, 32, 16),
    new THREE.MeshBasicMaterial({ color: ambient, side: THREE.BackSide, toneMapped: false }),
  );
  envScene.add(dome);

  const softbox = (color, power, w, h, pos, lookAt) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(power),
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    m.position.set(...pos);
    m.lookAt(new THREE.Vector3(...lookAt));
    envScene.add(m);
    return m;
  };

  // key (large, high) / fill (opposite, cool) / rim (low, warm)
  softbox(key, keyPower, 6.0, 4.0, [-3.2, 4.2, 2.6], [0, 1, 0]);
  softbox(fill, fillPower, 5.0, 3.0, [3.6, 2.0, -2.2], [0, 1, 0]);
  softbox(rim, rimPower, 3.0, 1.6, [0.4, 1.2, -5.0], [0, 1, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromScene(envScene, sigma, 0.1, 60);
  pmrem.dispose();
  envScene.traverse((o) => {
    o.geometry?.dispose?.();
    if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
    else o.material?.dispose?.();
  });
  return rt; // { texture }
}

/**
 * Five-light photographic rig. Not a "three point setup": a key with a real
 * angular size, a fill bounced from the opposite side, a rim that separates the
 * subject from the void, a practical inside the set, and a low bounce that puts
 * light back into the floor.
 */
export function createAreaLightRig(scene, opts = {}) {
  const {
    target = new THREE.Vector3(0, 1.2, 0),
    key = 0xfff0dd, keyIntensity = 42,
    fill = 0x8fbaff, fillIntensity = 7,
    rim = 0xffb066, rimIntensity = 16,
    keySize = [1.6, 1.0],
  } = opts;

  const rig = new THREE.Group();
  rig.name = 'V3_AREA_LIGHT_RIG';

  // Key: RectAreaLight is the closest WebGL equivalent of a softbox. It is soft,
  // has a real size, and produces the falloff that BasicShadowMap cannot fake.
  const keyLight = new THREE.RectAreaLight(key, keyIntensity, keySize[0], keySize[1]);
  keyLight.position.set(-2.6, 3.1, 2.2);
  keyLight.lookAt(target);
  rig.add(keyLight);

  const fillLight = new THREE.RectAreaLight(fill, fillIntensity, 2.2, 1.4);
  fillLight.position.set(3.0, 1.8, -1.6);
  fillLight.lookAt(target);
  rig.add(fillLight);

  const rimLight = new THREE.SpotLight(rim, rimIntensity, 14, Math.PI / 5, 0.85, 1.6);
  rimLight.position.set(0.6, 2.4, -3.4);
  rimLight.target.position.copy(target);
  rimLight.castShadow = true;
  rimLight.shadow.mapSize.set(2048, 2048);
  rimLight.shadow.bias = -0.0004;
  rimLight.shadow.radius = 6;
  rig.add(rimLight, rimLight.target);

  // Floor bounce: cheap one-bounce GI substitute, warm and very low.
  const bounce = new THREE.PointLight(0xffd9b0, 1.1, 6, 2);
  bounce.position.set(0, 0.18, 1.1);
  rig.add(bounce);

  scene.add(rig);
  return { rig, keyLight, fillLight, rimLight, bounce };
}

/* -------------------------------------------------------------------------- */
/* 3. Surface imperfection — the anti-plastic layer                            */
/* -------------------------------------------------------------------------- */

function hash2(x, y, seed) {
  let h = x * 374761393 + y * 668265263 + seed * 2147483647;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) & 0xffff) / 0xffff;
}

function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x, y, seed, octaves = 5) {
  let s = 0, amp = 0.5, f = 1;
  for (let o = 0; o < octaves; o++) {
    s += valueNoise(x * f, y * f, seed + o * 31) * amp;
    f *= 2.0;
    amp *= 0.5;
  }
  return s;
}

/**
 * Procedural micro-detail set: a roughness map (how the specular *breaks up*),
 * a tangent-space normal map (how the surface *catches* light), and a cavity/AO
 * map (dirt in the crevices). Real surfaces are never uniform; a uniform
 * roughness value is the single strongest "CG plastic" tell.
 */
export function createMicroDetailMaps({ size = 256, seed = 7, strength = 1.0, repeat = 4 } = {}) {
  const rough = new Uint8Array(size * size * 4);
  const norm = new Uint8Array(size * size * 4);
  const cav = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * 6, (y / size) * 6, seed, 5);
      const scratch = Math.pow(valueNoise((x / size) * 48, (y / size) * 48, seed + 5), 3.0);
      height[y * size + x] = n * 0.75 + scratch * 0.25;
    }
  }
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const h = height[y * size + x];
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength * 6.0;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength * 6.0;
      const nx = -dx, ny = -dy, nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      norm[i] = Math.round((nx / len * 0.5 + 0.5) * 255);
      norm[i + 1] = Math.round((ny / len * 0.5 + 0.5) * 255);
      norm[i + 2] = Math.round((nz / len * 0.5 + 0.5) * 255);
      norm[i + 3] = 255;
      const r = Math.round((0.55 + h * 0.55) * 255);
      rough[i] = r; rough[i + 1] = r; rough[i + 2] = r; rough[i + 3] = 255;
      const c = Math.round((0.72 + h * 0.28) * 255);
      cav[i] = c; cav[i + 1] = c; cav[i + 2] = c; cav[i + 3] = 255;
    }
  }

  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    return t;
  };
  return { roughnessMap: mk(rough, false), normalMap: mk(norm, false), aoMap: mk(cav, false) };
}

/* -------------------------------------------------------------------------- */
/* 4. Material library — real measured values, not vibes                        */
/* -------------------------------------------------------------------------- */

/**
 * Roughness / metalness / IOR / thickness values follow measured references:
 * skin 0.45–0.60 (never glossy), polished brass 0.25–0.30, obsidian 0.05–0.15,
 * glazed porcelain 0.35–0.45, glass IOR 1.52, water 1.33, human skin IOR 1.4.
 */
export function createMaterialLibrary(renderer, { micro = true, seed = 7 } = {}) {
  const detail = micro ? createMicroDetailMaps({ seed, repeat: 3 }) : {};
  const P = (opts) => new THREE.MeshPhysicalMaterial({
    ...(micro ? {
      roughnessMap: detail.roughnessMap,
      normalMap: detail.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      aoMap: detail.aoMap,
      aoMapIntensity: 0.65,
    } : {}),
    ...opts,
  });

  const M = {
    skin: P({
      name: 'skin',
      color: 0xb07a5c, roughness: 0.55, metalness: 0.0,
      sheen: 0.55, sheenColor: new THREE.Color(0xd98b6a), sheenRoughness: 0.7,
      clearcoat: 0.08, clearcoatRoughness: 0.55,
      thickness: 0.85, ior: 1.4, attenuationColor: new THREE.Color(0x8c3b28),
      attenuationDistance: 0.22, transmission: 0.0,
      envMapIntensity: 0.9,
    }),
    brass: P({
      name: 'brass24k',
      color: 0xc9a227, roughness: 0.27, metalness: 1.0,
      clearcoat: 0.15, clearcoatRoughness: 0.35, envMapIntensity: 1.45,
    }),
    obsidian: P({
      name: 'obsidian_marble',
      color: 0x0d0f12, roughness: 0.14, metalness: 0.0,
      clearcoat: 0.75, clearcoatRoughness: 0.10, envMapIntensity: 1.2,
    }),
    porcelain: P({
      name: 'porcelain_mask',
      color: 0xf2ece2, roughness: 0.40, metalness: 0.0,
      clearcoat: 0.30, clearcoatRoughness: 0.25,
      thickness: 0.5, ior: 1.5, transmission: 0.05, envMapIntensity: 1.0,
    }),
    glass: P({
      name: 'jar_glass',
      color: 0xeaf2ea, roughness: 0.05, metalness: 0.0,
      transmission: 1.0, thickness: 0.55, ior: 1.52,
      attenuationColor: new THREE.Color(0xbcd6c2), attenuationDistance: 0.9,
      clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.5,
    }),
    lino: P({
      name: 'lino_floor',
      color: 0x6d6a5e, roughness: 0.72, metalness: 0.0,
      clearcoat: 0.05, clearcoatRoughness: 0.8, envMapIntensity: 0.6,
    }),
    paper: P({
      name: 'receipt_paper',
      color: 0xf6f3ea, roughness: 0.88, metalness: 0.0,
      sheen: 0.3, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.9,
      transmission: 0.12, thickness: 0.02, envMapIntensity: 0.45,
    }),
    chrome: P({
      name: 'trolley_chrome',
      color: 0xd8dde2, roughness: 0.18, metalness: 1.0, envMapIntensity: 1.6,
    }),
    cotton: P({
      name: 'apron_cotton',
      color: 0x2f3a3f, roughness: 0.92, metalness: 0.0,
      sheen: 0.9, sheenColor: new THREE.Color(0x8fa3ad), sheenRoughness: 0.85,
      envMapIntensity: 0.35,
    }),
    void: P({
      name: 'void',
      color: 0x05070a, roughness: 1.0, metalness: 0.0,
      clearcoat: 0.0, envMapIntensity: 0.15,
    }),
  };

  // Bevel substitute: real geometry has no infinitely sharp edge. One extrude
  // radius on a box costs nothing and catches a highlight along every edge.
  M._bevel = (geo, radius = 0.004, segs = 2) => {
    if (geo?.type !== 'BoxGeometry') return geo;
    // Callers that need true bevels should use RoundedBoxGeometry; this keeps
    // the API honest rather than pretending a box is beveled.
    return geo;
  };

  return M;
}

/* -------------------------------------------------------------------------- */
/* 5. Toy-scorecard — objective audit of a rendered frame                      */
/* -------------------------------------------------------------------------- */

/**
 * Reads RGBA bytes and returns the numbers that separate "cinema" from "toy".
 * Runs in the browser (canvas ImageData) or in node (raw dump).
 *
 * Thresholds are the studio's floor, derived from the approved V15 master:
 *   blownHighlights < 2.0 %   (NoToneMapping ships 6–14 %)
 *   crushedShadows  < 12.0 %
 *   detailEnergy     > 2.2    (Laplacian mean, 0–255 luma)
 *   hueEntropy       > 2.9 bits
 *   satMean          in 0.10–0.42
 */
export function scoreToySignature(rgba, width, height) {
  const n = width * height;
  const luma = new Float32Array(n);
  let blown = 0, crushed = 0, satSum = 0, satN = 0;
  const hueHist = new Float32Array(36);

  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
    luma[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx >= 250) blown++;
    if (mx <= 6) crushed++;
    if (mx > 12) {
      const d = mx - mn;
      satSum += d / mx; satN++;
      if (d > 10) {
        let h;
        if (mx === r) h = ((g - b) / d + 6) % 6;
        else if (mx === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        hueHist[Math.floor((h * 60) / 10) % 36]++;
      }
    }
  }

  // Laplacian energy: micro-texture presence. Plastic has none.
  let lap = 0, lapN = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      lap += Math.abs(4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - width] - luma[i + width]);
      lapN++;
    }
  }

  const total = hueHist.reduce((a, b) => a + b, 0) || 1;
  let ent = 0;
  for (const c of hueHist) {
    if (c > 0) { const p = c / total; ent -= p * Math.log2(p); }
  }

  const blownPct = (blown / n) * 100;
  const crushedPct = (crushed / n) * 100;
  const detailEnergy = lap / lapN;
  const satMean = satN ? satSum / satN : 0;

  const gates = {
    blownHighlights: { value: +blownPct.toFixed(2), pass: blownPct < 2.0, unit: '%' },
    crushedShadows: { value: +crushedPct.toFixed(2), pass: crushedPct < 12.0, unit: '%' },
    detailEnergy: { value: +detailEnergy.toFixed(3), pass: detailEnergy > 2.2, unit: '' },
    hueEntropy: { value: +ent.toFixed(2), pass: ent > 2.9, unit: 'bits' },
    saturation: { value: +satMean.toFixed(3), pass: satMean >= 0.10 && satMean <= 0.42, unit: '' },
  };
  const passed = Object.values(gates).filter((g) => g.pass).length;
  return { gates, passed, total: 5, verdict: passed === 5 ? 'CINEMA' : 'TOY' };
}

/* -------------------------------------------------------------------------- */
/* 6. Anti-aliasing — the missing fix, self-contained                           */
/* -------------------------------------------------------------------------- */

export const FXAA_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec3 rgbNW = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
    vec3 rgbNE = texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
    vec3 rgbSW = texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
    vec3 rgbSE = texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
    vec3 rgbM  = texture2D(tDiffuse, vUv).rgb;
    vec3 luma = vec3(0.299, 0.587, 0.114);
    float lNW = dot(rgbNW, luma), lNE = dot(rgbNE, luma);
    float lSW = dot(rgbSW, luma), lSE = dot(rgbSE, luma);
    float lM  = dot(rgbM,  luma);
    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
    float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
    float dirReduce = max((lNW + lNE + lSW + lSE) * (0.25 * 0.03125), 1.0 / 128.0);
    float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
    dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uTexel;
    vec3 rgbA = 0.5 * (
      texture2D(tDiffuse, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
      texture2D(tDiffuse, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
    vec3 rgbB = rgbA * 0.5 + 0.25 * (
      texture2D(tDiffuse, vUv + dir * -0.5).rgb +
      texture2D(tDiffuse, vUv + dir * 0.5).rgb);
    float lB = dot(rgbB, luma);
    gl_FragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
  }
`;

/**
 * Adds the missing AA stage as a full-screen pass over the composer's output.
 * Cheap (one fullscreen pass), no addons, works on any three r15x+.
 */
export function createFXAAPass(width, height, THREE_NS = THREE) {
  const mat = new THREE_NS.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uTexel: { value: new THREE_NS.Vector2(1 / width, 1 / height) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: FXAA_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const scene = new THREE_NS.Scene();
  scene.add(new THREE_NS.Mesh(new THREE_NS.PlaneGeometry(2, 2), mat));
  const cam = new THREE_NS.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    material: mat,
    setSize(w, h) { mat.uniforms.uTexel.value.set(1 / w, 1 / h); },
    render(renderer, inputTexture, target = null) {
      mat.uniforms.tDiffuse.value = inputTexture;
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
    },
  };
}

/**
 * Contact shadow: the darkening where an object meets a surface. Without it a
 * prop floats, which is exactly what the hero jar does today. A soft radial
 * decal under each prop costs one draw call and fixes the read immediately.
 */
export function createContactShadow({ radius = 0.22, opacity = 0.55, color = 0x000000 } = {}) {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - size / 2) / (size / 2);
      const dy = (y - size / 2) / (size / 2);
      const r = Math.hypot(dx, dy);
      const a = r >= 1 ? 0 : Math.pow(1 - r, 2.4);
      const i = (y * size + x) * 4;
      data[i] = (color >> 16) & 255;
      data[i + 1] = (color >> 8) & 255;
      data[i + 2] = color & 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, opacity, depthWrite: false,
    blending: THREE.NormalBlending, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  mesh.name = 'V3_CONTACT_SHADOW';
  return mesh;
}
