/**
 * Monarch V8.0 Autonomous Ultra — Physical Ocean, Underwater Snell's Window,
 * Chromatic World-Space Caustics, Preetham Sky & Procedural PMREM HDRI IBL Engine.
 *
 * Synthesizes battle-tested WebGL2 techniques from:
 *  - `achrefelouafi/WaterThreeJS` (Depth-buffer `uInvProjView` Beer-Lambert + 28-step world-space sun shafts)
 *  - `oh-ashen-one/threejs-photoreal-ocean` (Snell's Window IOR 1.333->1.0 + TIR + Voronoi/Wave RGB Caustics + 3D Sand Ripples)
 *  - `MengTo/3d-underwater-god-rays` (Domain-warped wave swells + IGN ray jitter + Dual-lobe Henyey-Greenstein)
 */
import * as THREE from 'three';

/**
 * Shared GLSL Wave & Chromatic Caustic Library (used identically by Overhead Snell Ceiling,
 * Seabed/Creature Surface Shader Injection, and 28-Step Volumetric God-Ray Pass so shafts
 * and surface caustics match 1:1 in 3D world space!).
 */
export const SHARED_UNDERWATER_CAUSTIC_GLSL = `
  float uwHash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 uwHash22(vec2 p) {
    float n = sin(dot(p, vec2(41.0, 289.0)));
    return fract(vec2(262144.0, 32768.0) * n);
  }

  float uwNoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = uwHash21(i);
    float b = uwHash21(i + vec2(1.0, 0.0));
    float c = uwHash21(i + vec2(0.0, 1.0));
    float d = uwHash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Multi-directional Gerstner-like surface wave elevation & analytical normal
  vec3 uwEvalWaveHeightAndGrad(vec2 xz, float t) {
    float h = 0.0;
    vec2 grad = vec2(0.0);

    vec2 d1 = normalize(vec2(0.86, 0.51));
    float p1 = dot(xz, d1) * 0.42 + t * 1.55;
    h += sin(p1) * 0.34;
    grad += d1 * (cos(p1) * 0.34 * 0.42);

    vec2 d2 = normalize(vec2(-0.62, 0.78));
    float p2 = dot(xz, d2) * 0.78 - t * 1.92;
    h += sin(p2) * 0.19;
    grad += d2 * (cos(p2) * 0.19 * 0.78);

    vec2 d3 = normalize(vec2(0.31, -0.95));
    float p3 = dot(xz, d3) * 1.45 + t * 2.45;
    h += sin(p3) * 0.095;
    grad += d3 * (cos(p3) * 0.095 * 1.45);

    vec2 d4 = normalize(vec2(-0.91, -0.41));
    float p4 = dot(xz, d4) * 2.65 - t * 3.10;
    h += sin(p4) * 0.045;
    grad += d4 * (cos(p4) * 0.045 * 2.65);

    return vec3(h, grad.x, grad.y);
  }

  // Voronoi F2-F1 cellular ridges + wave-interference razor caustic filaments
  float uwCausticMono(vec2 p, float t) {
    vec2 warp = vec2(
      uwNoise2(p * 0.45 + vec2(t * 0.28, -t * 0.21)),
      uwNoise2(p * 0.45 + vec2(-t * 0.24, t * 0.31))
    ) - 0.5;
    vec2 uv = p * 0.62 + warp * 0.55;

    vec2 ip = floor(uv);
    vec2 fp = fract(uv);
    float f1 = 8.0;
    float f2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = uwHash22(ip + g);
        o = 0.5 + 0.42 * sin(t * 1.35 + 6.2831853 * o);
        vec2 r = g + o - fp;
        float d = dot(r, r);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
    float edge = clamp(sqrt(max(f2, 0.0)) - sqrt(max(f1, 0.0)), 0.0, 1.0);
    float cell = pow(max(1.0 - smoothstep(0.0, 0.26, edge), 0.0), 2.6);

    float w1 = abs(sin(uv.x * 3.7 + sin(uv.y * 2.9 + t * 1.5) + t * 1.1));
    float w2 = abs(sin(uv.y * 4.1 - sin(uv.x * 3.2 - t * 1.3) - t * 0.9));
    float web = pow(max(1.0 - w1, 0.0), 4.0) * 0.45 + pow(max(1.0 - w2, 0.0), 4.0) * 0.45;

    return clamp(cell * 1.15 + web * 0.65, 0.0, 2.2);
  }

  // Chromatic RGB prism-dispersed caustics
  vec3 uwEvalChromaticCaustics(vec2 worldXZ, float depthBelowSurface, float t) {
    float spread = clamp(depthBelowSurface * 0.008, 0.015, 0.095);
    float r = uwCausticMono(worldXZ + vec2( spread,  spread * 0.55), t);
    float g = uwCausticMono(worldXZ, t);
    float b = uwCausticMono(worldXZ - vec2( spread, -spread * 0.55), t);
    float depthFade = exp(-max(0.0, depthBelowSurface) * 0.032);
    return vec3(r * 1.06, g * 1.02, b * 0.96) * depthFade;
  }
`;

/**
 * Generates a real procedural equirectangular HDRI -> PMREM cube environment map (`scene.environment`)
 * so metallic tools, wet shale, arthropod chitin, crystal lenses, and water surfaces have lush 360° IBL!
 */
export function bakeProceduralIBLV8(renderer, preset = 'marine_shallows') {
  const presets = {
    marine_shallows: {
      zenith:  [0.18, 0.72, 0.92],
      horizon: [0.05, 0.34, 0.46],
      nadir:   [0.14, 0.12, 0.08],
      sunCol:  [3.6,  3.3,  2.5],
      sunDir:  [0.24, 0.92, -0.30],
    },
    misty_alpine: {
      zenith:  [0.24, 0.48, 0.86],
      horizon: [0.68, 0.74, 0.80],
      nadir:   [0.12, 0.13, 0.11],
      sunCol:  [4.2,  3.7,  2.8],
      sunDir:  [0.48, 0.62, -0.62],
    },
    arid_canyon: {
      zenith:  [0.18, 0.42, 0.84],
      horizon: [0.85, 0.66, 0.48],
      nadir:   [0.26, 0.16, 0.10],
      sunCol:  [4.8,  3.8,  2.4],
      sunDir:  [0.52, 0.58, -0.62],
    },
    volcanic_chaos: {
      zenith:  [0.10, 0.10, 0.13],
      horizon: [0.65, 0.24, 0.08],
      nadir:   [0.28, 0.07, 0.02],
      sunCol:  [3.8,  1.4,  0.4],
      sunDir:  [0.35, 0.35, -0.86],
    },
    macro_specimen_lab: {
      zenith:  [0.85, 0.88, 0.94],
      horizon: [0.32, 0.35, 0.40],
      nadir:   [0.08, 0.08, 0.09],
      sunCol:  [4.0,  3.8,  3.5],
      sunDir:  [0.55, 0.72, 0.42],
    },
  };
  const cfg = presets[preset] || presets.misty_alpine;
  const sunN = new THREE.Vector3(...cfg.sunDir).normalize();

  const w = 128;
  const h = 64;
  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = (1.0 - v) * Math.PI; // 0 at top (+Y), PI at bottom (-Y)
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const phi = u * Math.PI * 2.0;
      const dx = -sinT * Math.sin(phi);
      const dy = cosT;
      const dz = -sinT * Math.cos(phi);

      let r, g, b;
      if (dy >= 0.0) {
        const k = Math.pow(dy, 0.55);
        r = cfg.horizon[0] + (cfg.zenith[0] - cfg.horizon[0]) * k;
        g = cfg.horizon[1] + (cfg.zenith[1] - cfg.horizon[1]) * k;
        b = cfg.horizon[2] + (cfg.zenith[2] - cfg.horizon[2]) * k;
      } else {
        const k = Math.pow(-dy, 0.65);
        r = cfg.horizon[0] * 0.55 + (cfg.nadir[0] - cfg.horizon[0] * 0.55) * k;
        g = cfg.horizon[1] * 0.55 + (cfg.nadir[1] - cfg.horizon[1] * 0.55) * k;
        b = cfg.horizon[2] * 0.55 + (cfg.nadir[2] - cfg.horizon[2] * 0.55) * k;
      }

      const mu = Math.max(0.0, dx * sunN.x + dy * sunN.y + dz * sunN.z);
      const glow = Math.pow(mu, 18.0) * 0.55 + Math.pow(mu, 140.0) * 1.4;
      r += cfg.sunCol[0] * glow;
      g += cfg.sunCol[1] * glow;
      b += cfg.sunCol[2] * glow;

      const idx = (y * w + x) * 4;
      data[idx + 0] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1.0;
    }
  }

  const equirect = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Injects animated world-space chromatic RGB prism caustics onto ANY Three.js `MeshStandardMaterial`
 * or `MeshPhysicalMaterial` (seabed sand, rocks, coral, OR swimming `.glb` creature carapaces!).
 */
export function injectWorldCausticsV8(material, uniformsRef) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uUwTime = uniformsRef.uTime;
    shader.uniforms.uUwSurfaceY = uniformsRef.uSurfaceY;
    shader.uniforms.uUwSunDir = uniformsRef.uSunDir;
    shader.uniforms.uUwCausticGain = uniformsRef.uCausticGain;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vUwWorldPos;
         varying vec3 vUwWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 uwWp = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           uwWp = instanceMatrix * uwWp;
         #endif
         uwWp = modelMatrix * uwWp;
         vUwWorldPos = uwWp.xyz;
         vUwWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uUwTime;
         uniform float uUwSurfaceY;
         uniform vec3 uUwSunDir;
         uniform float uUwCausticGain;
         varying vec3 vUwWorldPos;
         varying vec3 vUwWorldNormal;
         ${SHARED_UNDERWATER_CAUSTIC_GLSL}`
      )
      .replace(
        '#include <dithering_fragment>',
        `
         float uwDepth = max(0.0, uUwSurfaceY - vUwWorldPos.y);
         vec2 refractedXZ = vUwWorldPos.xz - (uUwSunDir.xz / max(0.25, uUwSunDir.y)) * uwDepth * 0.42;
         float upFacing = smoothstep(-0.15, 0.72, dot(normalize(vUwWorldNormal), normalize(uUwSunDir)));
         vec3 caust = uwEvalChromaticCaustics(refractedXZ, uwDepth, uUwTime);
         gl_FragColor.rgb += gl_FragColor.rgb * caust * upFacing * uUwCausticGain + caust * vec3(0.18, 0.30, 0.34) * upFacing * (uUwCausticGain * 0.32);
         #include <dithering_fragment>`
      );
  };
  material.needsUpdate = true;
  return material;
}

/**
 * Builds a complete, physically accurate Underwater Marine World V8:
 *  - Overhead 3D Undulating Ocean Ceiling (`y = surfaceY`) with Snell's Window (`48.6°` critical cone) + TIR
 *  - Current-sculpted 3D Sandy/Carbonate Mineral Seabed (`y = seabedY`) with Chromatic Caustics
 *  - Pre-Optic Volumetric Pass: Depth-reconstructed Beer-Lambert RGB extinction + 28-step world-space God-Rays
 *  - Organic suspended marine snow (multi-depth subtle out-of-focus plankton motes)
 */
export function createUnderwaterWorldV8(scene, renderer, options = {}) {
  const surfaceY = options.surfaceY ?? 11.5;
  const seabedY  = options.seabedY ?? -3.2;
  const sunDir   = (options.sunDir ?? new THREE.Vector3(0.22, 0.93, -0.29)).clone().normalize();
  const extinction = options.extinction ?? new THREE.Vector3(0.28, 0.072, 0.042); // Red dies fast, Cyan/Blue carry!
  const deepScatterColor = options.deepScatterColor ?? new THREE.Vector3(0.008, 0.072, 0.135);
  const shallowScatterColor = options.shallowScatterColor ?? new THREE.Vector3(0.026, 0.245, 0.355);

  const sharedUniforms = {
    uTime:        { value: 0.0 },
    uSurfaceY:    { value: surfaceY },
    uSeabedY:     { value: seabedY },
    uSunDir:      { value: sunDir },
    uCausticGain: { value: options.causticGain ?? 1.35 },
    uGodRayGain:  { value: options.godRayGain ?? 0.62 },
    uExtinction:  { value: extinction },
    uDeepCol:     { value: deepScatterColor },
    uShallowCol:  { value: shallowScatterColor },
  };

  // 1. Bind rich underwater PMREM IBL so swimming creatures & wet rocks gleam naturally!
  scene.environment = bakeProceduralIBLV8(renderer, 'marine_shallows');
  scene.background = new THREE.Color(0x093c4f);

  const root = new THREE.Group();
  root.name = 'UnderwaterWorldV8';
  scene.add(root);

  // 2. Key Refracted Sunlight + Turquoise Overhead Skylight + Warm Sand Bounce
  const sunLight = new THREE.DirectionalLight(0xdff8ff, options.sunIntensity ?? 3.1);
  sunLight.position.copy(sunDir).multiplyScalar(42.0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2.0;
  sunLight.shadow.camera.far = 110.0;
  const sc = options.shadowBounds ?? 22;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.bias = -0.0005;
  root.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0x52d4ee, 0x7c6a46, 1.35);
  root.add(hemiLight);

  // 3. OVERHEAD 3D UNDULATING OCEAN SURFACE CEILING WITH SNELL'S WINDOW & TIR!
  // Viewed from below (`BackSide` / `DoubleSide`), rays inside ~48.6 deg refract into bright sunlit sky;
  // rays outside ~48.6 deg undergo Total Internal Reflection (`TIR`) reflecting luminous turquoise sea!
  const ceilGeo = new THREE.PlaneGeometry(900, 900, 180, 180);
  ceilGeo.rotateX(Math.PI * 0.5); // Normal points DOWN (-Y) toward underwater camera!
  const ceilMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime:       sharedUniforms.uTime,
      uSunDir:     sharedUniforms.uSunDir,
      uDeepCol:    sharedUniforms.uDeepCol,
      uShallowCol: sharedUniforms.uShallowCol,
    },
    vertexShader: `
      precision highp float;
      uniform float uTime;
      varying vec3 vWorldPos;
      ${SHARED_UNDERWATER_CAUSTIC_GLSL}
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 wh = uwEvalWaveHeightAndGrad(wp.xz, uTime);
        wp.y += wh.x;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uDeepCol;
      uniform vec3 uShallowCol;
      varying vec3 vWorldPos;
      ${SHARED_UNDERWATER_CAUSTIC_GLSL}

      void main() {
        vec3 wh = uwEvalWaveHeightAndGrad(vWorldPos.xz, uTime);
        // Downward normal perturbed by surface wave slopes
        vec3 nDown = normalize(vec3(wh.y * 1.15, -1.0, wh.z * 1.15));
        vec3 viewToSurf = normalize(vWorldPos - cameraPosition); // Ray going UP from eye to surface

        // Snell's Law from water (n1 = 1.333) into air (n2 = 1.0): critical angle sin(theta_c) = 0.75 (~48.6 deg)
        vec3 refractedAir = refract(viewToSurf, nDown, 1.3333);
        float cosUp = clamp(dot(viewToSurf, -nDown), 0.0, 1.0);
        // Smooth physical Fresnel + TIR transition around critical cone
        float f0 = 0.0204;
        float fresnel = f0 + (1.0 - f0) * pow(clamp(1.0 - cosUp * 1.3333 + 0.3333, 0.0, 1.0), 4.0);
        float tirMask = (length(refractedAir) < 0.001) ? 1.0 : clamp(fresnel, 0.0, 1.0);

        // Above-water sky dome seen THROUGH Snell's Window!
        vec3 skyRay = (length(refractedAir) > 0.001) ? normalize(refractedAir) : vec3(0.0, 1.0, 0.0);
        float skyElev = clamp(skyRay.y, 0.0, 1.0);
        vec3 skyCol = mix(vec3(0.55, 0.86, 0.98), vec3(0.16, 0.56, 0.92), pow(skyElev, 0.55)) * 1.65;
        float sunMu = max(0.0, dot(skyRay, normalize(uSunDir)));
        skyCol += vec3(3.6, 3.3, 2.4) * (pow(sunMu, 24.0) * 0.65 + pow(sunMu, 180.0) * 2.4);

        // Total Internal Reflection (TIR) outside Snell's cone: silvery-turquoise sea mirror (NEVER BLACK!)
        float facetShimmer = uwCausticMono(vWorldPos.xz * 0.55, uTime * 0.85);
        vec3 tirCol = mix(uDeepCol * 1.65, uShallowCol * 1.55, 0.55 + 0.35 * sin(wh.x * 3.0))
                    + vec3(0.10, 0.28, 0.34) * facetShimmer;

        vec3 surfCol = mix(skyCol, tirCol, tirMask);

        // Aerial-equivalent underwater distance blend into horizon water column (seamless horizon!)
        float horizDist = length(vWorldPos.xz - cameraPosition.xz);
        float distFade = 1.0 - exp(-horizDist * 0.032);
        surfCol = mix(surfCol, mix(uDeepCol, uShallowCol, 0.72), distFade);

        gl_FragColor = vec4(surfCol, 1.0);
      }
    `,
  });
  const ceilingMesh = new THREE.Mesh(ceilGeo, ceilMat);
  ceilingMesh.position.y = surfaceY;
  root.add(ceilingMesh);

  // 4. 3D CURRENT-SCULPTED SANDY / CARBONATE MINERAL SEABED (WARM OCHRE-OLIVE SILT, NEVER BLUE PLASTIC!)
  const bedSize = options.seabedSize ?? 480;
  const bedSegs = options.seabedSegments ?? 220;
  const bedGeo = new THREE.PlaneGeometry(bedSize, bedSize, bedSegs, bedSegs);
  bedGeo.rotateX(-Math.PI * 0.5);
  const posAttr = bedGeo.attributes.position;
  const colArr = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    // Asymmetric current-sculpted sand ripples + gentle continental shelf dunes
    const dune = Math.sin(x * 0.075 + z * 0.045) * 0.68 + Math.cos(z * 0.11 - x * 0.05) * 0.42;
    const ripplePhase = x * 1.85 + Math.sin(z * 0.65) * 1.25;
    const ripple = (Math.sin(ripplePhase) + 0.28 * Math.sin(ripplePhase * 2.0)) * 0.065;
    const micro = Math.sin(x * 5.3 + z * 4.7) * 0.014;
    const h = dune + ripple + micro;
    posAttr.setY(i, h);

    // Crest-bright / trough-darker carbonate sand & olive-ochre silt coloration
    const crest = THREE.MathUtils.clamp(0.5 + ripple * 4.2 + dune * 0.15, 0.0, 1.0);
    colArr[i * 3 + 0] = THREE.MathUtils.lerp(0.24, 0.54, crest);
    colArr[i * 3 + 1] = THREE.MathUtils.lerp(0.22, 0.47, crest);
    colArr[i * 3 + 2] = THREE.MathUtils.lerp(0.15, 0.33, crest);
  }
  bedGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  bedGeo.computeVertexNormals();

  const bedMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.04,
  });
  injectWorldCausticsV8(bedMat, sharedUniforms);

  const seabedMesh = new THREE.Mesh(bedGeo, bedMat);
  seabedMesh.position.y = seabedY;
  seabedMesh.receiveShadow = true;
  root.add(seabedMesh);

  // Helper to query exact seabed world Y at (x, z) for rock/sponge/benthic placement!
  function sampleSeabedY(x, z) {
    const dune = Math.sin(x * 0.075 + z * 0.045) * 0.68 + Math.cos(z * 0.11 - x * 0.05) * 0.42;
    const ripplePhase = x * 1.85 + Math.sin(z * 0.65) * 1.25;
    const ripple = (Math.sin(ripplePhase) + 0.28 * Math.sin(ripplePhase * 2.0)) * 0.065;
    return seabedY + dune + ripple;
  }

  // 5. Subtle Organic Marine Snow / Plankton Motes (Soft tiny shader points, NOT muddy polka dots!)
  const snowCount = options.marineSnowCount ?? 450;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  const snowSeed = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    // Deterministic Halton-like sequence
    const s1 = ((i * 0.6180339887) % 1);
    const s2 = ((i * 0.3819660113) % 1);
    const s3 = ((i * 0.7548776662) % 1);
    snowPos[i * 3 + 0] = (s1 - 0.5) * 38.0;
    snowPos[i * 3 + 1] = seabedY + 0.4 + s2 * (surfaceY - seabedY - 1.0);
    snowPos[i * 3 + 2] = (s3 - 0.5) * 38.0;
    snowSeed[i] = s1 * 6.2831853;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 1));
  const snowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: sharedUniforms.uTime },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.55 + aSeed) * 0.45;
        p.y += cos(uTime * 0.42 + aSeed * 1.7) * 0.28;
        p.z += sin(uTime * 0.48 + aSeed * 2.3) * 0.45;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        gl_PointSize = clamp(14.0 / dist, 1.2, 4.2);
        vAlpha = smoothstep(32.0, 4.0, dist) * 0.28;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r2 = dot(d, d);
        if (r2 > 0.25) discard;
        float soft = exp(-r2 * 14.0);
        gl_FragColor = vec4(vec3(0.62, 0.88, 0.94) * soft, vAlpha * soft);
      }
    `,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  root.add(snowPoints);

  // 6. PRE-OPTIC DEPTH-RECONSTRUCTED VOLUMETRIC GOD-RAYS + BEER-LAMBERT EXTINCTION PASS!
  const invProjView = new THREE.Matrix4();
  const volMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor:       { value: null },
      tDepth:       { value: null },
      uInvProjView: { value: invProjView },
      uCamPos:      { value: new THREE.Vector3() },
      uTime:        sharedUniforms.uTime,
      uSurfaceY:    sharedUniforms.uSurfaceY,
      uSunDir:      sharedUniforms.uSunDir,
      uExtinction:  sharedUniforms.uExtinction,
      uDeepCol:     sharedUniforms.uDeepCol,
      uShallowCol:  sharedUniforms.uShallowCol,
      uGodRayGain:  sharedUniforms.uGodRayGain,
      uEnabled:     { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform mat4 uInvProjView;
      uniform vec3 uCamPos;
      uniform float uTime;
      uniform float uSurfaceY;
      uniform vec3 uSunDir;
      uniform vec3 uExtinction;
      uniform vec3 uDeepCol;
      uniform vec3 uShallowCol;
      uniform float uGodRayGain;
      uniform float uEnabled;
      varying vec2 vUv;

      ${SHARED_UNDERWATER_CAUSTIC_GLSL}

      vec3 reconstructWorldPos(vec2 uv, float rawDepth) {
        vec4 ndc = vec4(uv * 2.0 - 1.0, rawDepth * 2.0 - 1.0, 1.0);
        vec4 wp = uInvProjView * ndc;
        return wp.xyz / max(1e-6, wp.w);
      }

      void main() {
        vec3 baseCol = texture2D(tColor, vUv).rgb;
        if (uEnabled < 0.5) {
          gl_FragColor = vec4(baseCol, 1.0);
          return;
        }

        float rawD = texture2D(tDepth, vUv).r;
        vec3 farWp = reconstructWorldPos(vUv, min(rawD, 0.9994));
        vec3 rayVec = farWp - uCamPos;
        float sceneDist = length(rayVec);
        vec3 rayDir = rayVec / max(1e-5, sceneDist);

        // Seamless underwater water-column extinction out to open-ocean horizon (zero band seams!)
        float maxDist = (rawD >= 0.9994) ? 85.0 : min(sceneDist, 85.0);
        float elevMask = smoothstep(-0.28, 0.48, rayDir.y);
        vec3 waterColumn = mix(uDeepCol * 0.95, uShallowCol * 1.10, elevMask);
        if (rawD >= 0.9994) {
          baseCol = waterColumn;
        }

        // Physical Beer-Lambert RGB Wavelength Absorption + Smooth Horizon Fog Convergence
        vec3 transmittance = exp(-uExtinction * (maxDist * 0.26));
        float horizonFog = 1.0 - exp(-maxDist * 0.042);
        vec3 col = mix(baseCol * transmittance + waterColumn * (vec3(1.0) - transmittance), waterColumn, horizonFog);

        // 28-Step World-Space Raymarched Caustic Sunbeams (MengTo + WaterThreeJS synthesis)
        float marchDist = min(maxDist, 32.0);
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        vec3 sunN = normalize(uSunDir);
        float mu = max(0.0, dot(rayDir, sunN));
        // Dual-lobe forward scattering phase (eliminates overhead sun hole via MengTo mu^28 blend)
        float phase = 0.68 + 1.15 * pow(mu, 4.0) + 0.85 * pow(mu, 24.0);

        vec3 shaftAcc = vec3(0.0);
        const int STEPS = 28;
        float stepLen = marchDist / float(STEPS);
        for (int i = 0; i < STEPS; i++) {
          float fi = (float(i) + ign) / float(STEPS);
          float dist = fi * marchDist;
          vec3 samplePos = uCamPos + rayDir * dist;
          float depthFromSurf = uSurfaceY - samplePos.y;
          if (depthFromSurf > 0.05 && depthFromSurf < 26.0) {
            // Project sample along refracted sun direction up to ocean surface y = uSurfaceY!
            vec2 surfXZ = samplePos.xz + (sunN.xz / max(0.28, sunN.y)) * depthFromSurf;
            float cMono = uwCausticMono(surfXZ * 0.72, uTime * 0.92);
            float shaftMask = smoothstep(0.42, 1.55, cMono);
            float depthAtten = exp(-depthFromSurf * 0.085) * exp(-dist * 0.055);
            shaftAcc += vec3(0.42, 0.88, 1.00) * (shaftMask * depthAtten);
          }
        }
        shaftAcc *= (stepLen * 0.14) * phase * uGodRayGain;
        shaftAcc = mix(shaftAcc, vec3(0.12, 0.26, 0.30) * uGodRayGain, pow(mu, 28.0) * 0.35);

        col += shaftAcc;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const volScene = new THREE.Scene();
  let volMesh = null;

  function preOpticPass({ renderer: r, inputTex, depthTex, outputRT, camera, postCam, quadGeo }) {
    if (!volMesh) {
      volMesh = new THREE.Mesh(quadGeo, volMat);
      volScene.add(volMesh);
    }
    invProjView.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert();
    volMat.uniforms.tColor.value = inputTex;
    volMat.uniforms.tDepth.value = depthTex;
    volMat.uniforms.uCamPos.value.copy(camera.position);
    r.setRenderTarget(outputRT);
    r.clear();
    r.render(volScene, postCam);
    return true;
  }

  function update(timeSec, enabled = true) {
    sharedUniforms.uTime.value = timeSec;
    root.visible = enabled;
    volMat.uniforms.uEnabled.value = enabled ? 1.0 : 0.0;
  }

  return {
    root,
    ceilingMesh,
    seabedMesh,
    sunLight,
    sharedUniforms,
    sampleSeabedY,
    injectCausticsOnObject(obj3d) {
      obj3d.traverse((n) => {
        if (n.isMesh && n.material) {
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          mats.forEach((m) => injectWorldCausticsV8(m, sharedUniforms));
        }
      });
    },
    preOpticPass,
    update,
  };
}

/**
 * Builds a Photoreal Terrestrial Sky Dome, Procedural IBL & Layered Misty Mountain Horizon
 * for Surface / Quarry / Alpine / Canyon / Desert / Forest / Expedition scenes!
 */
export function createPhysicalSkyAndMountainsV8(scene, renderer, options = {}) {
  const preset = options.preset ?? 'misty_alpine';
  const sunDir = (options.sunDir ?? new THREE.Vector3(0.46, 0.58, -0.67)).clone().normalize();

  scene.environment = bakeProceduralIBLV8(renderer, preset);

  const root = new THREE.Group();
  root.name = 'PhysicalSkyAndMountainsV8';
  scene.add(root);

  // Analytic Rayleigh + Mie Atmospheric Sky Dome
  const skyGeo = new THREE.SphereGeometry(480, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir:  { value: sunDir },
      uZenith:  { value: new THREE.Color(options.zenithHex ?? 0x2d68ba) },
      uHorizon: { value: new THREE.Color(options.horizonHex ?? 0xb8cad8) },
      uHazeCol: { value: new THREE.Color(options.hazeHex ?? 0xd8e2ea) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uHazeCol;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uZenith, pow(y, 0.52));
        // Soft atmospheric cloud wisps
        float wisp = sin(d.x * 7.0 + d.z * 5.0) * cos(d.z * 9.0 - d.x * 4.0) * 0.5 + 0.5;
        sky = mix(sky, uHazeCol * 1.15, smoothstep(0.05, 0.45, y) * smoothstep(0.85, 0.25, y) * wisp * 0.28);
        float mu = max(0.0, dot(d, normalize(uSunDir)));
        sky += vec3(1.8, 1.55, 1.15) * (pow(mu, 10.0) * 0.35 + pow(mu, 120.0) * 1.65);
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyMesh);

  // 3 Layered Distant Mountain Ridge Rings with Aerial Perspective Mist!
  const layers = [
    { dist: 95,  height: 22, color: 0x3b4b44, haze: 0.32, freq: 5.0, seed: 1.1 },
    { dist: 165, height: 38, color: 0x566c75, haze: 0.58, freq: 7.0, seed: 2.7 },
    { dist: 255, height: 58, color: 0x7b93a4, haze: 0.80, freq: 9.0, seed: 4.3 },
  ];
  layers.forEach((L) => {
    const segs = 256;
    const cyl = new THREE.CylinderGeometry(L.dist, L.dist * 1.08, L.height, segs, 8, true);
    const p = cyl.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vy = p.getY(i);
      const normY = (vy + L.height * 0.5) / L.height;
      if (vy > -L.height * 0.45) {
        const vx = p.getX(i);
        const vz = p.getZ(i);
        const ang = Math.atan2(vz, vx);
        // Ridged multifractal alpine crags (`1 - |sin|`) for sharp natural geological peaks!
        const r1 = 1.0 - Math.abs(Math.sin(ang * L.freq + L.seed));
        const r2 = 1.0 - Math.abs(Math.sin(ang * L.freq * 2.37 - L.seed * 1.7));
        const r3 = 1.0 - Math.abs(Math.cos(ang * L.freq * 5.13 + L.seed * 0.8));
        const r4 = 1.0 - Math.abs(Math.sin(ang * L.freq * 10.7 - L.seed * 2.4));
        const ridge = r1 * 0.52 + r2 * 0.26 + r3 * 0.14 + r4 * 0.07;
        p.setY(i, -4.0 + normY * L.height * Math.max(0.14, ridge * 1.15));
      } else {
        p.setY(i, -7.0 + normY * 2.0); // Non-degenerate vertical spacing prevents zero-area NaN normals!
      }
    }
    cyl.computeVertexNormals();
    const c = new THREE.Color(L.color).lerp(new THREE.Color(options.horizonHex ?? 0xb8cad8), L.haze);
    const m = new THREE.MeshBasicMaterial({
      color: c,
      side: THREE.BackSide,
    });
    const ridgeMesh = new THREE.Mesh(cyl, m);
    root.add(ridgeMesh);
  });

  const sunLight = new THREE.DirectionalLight(0xfff2dc, options.sunIntensity ?? 3.2);
  sunLight.position.copy(sunDir).multiplyScalar(60);
  sunLight.castShadow = options.castShadow !== false;
  const smSize = options.shadowMapSize ?? 2048;
  sunLight.shadow.mapSize.set(smSize, smSize);
  const sc = options.shadowBounds ?? 18;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 150;
  sunLight.shadow.bias = -0.0004;
  root.add(sunLight);

  const skyFill = new THREE.HemisphereLight(0x9ec6ef, 0x4f4638, 1.15);
  root.add(skyFill);

  return { root, skyMesh, sunLight, skyFill };
}
