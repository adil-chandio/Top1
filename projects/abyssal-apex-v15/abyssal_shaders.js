import * as THREE from 'three';

/**
 * ABYSSAL APEX V15 — WebGL2 / GLSL Underwater Physics & Creature Deformation Suite
 * ================================================================================
 *  - Jerlov deep-ocean wavelength extinction (red dies first, blue/cyan survives)
 *  - GPU `_swim` vertex kinematics: axial fish undulation, metachronal lobe waves,
 *    pectoral fin flex & eye-stalk sway (zero CPU skinning, 100% deterministic in t)
 *  - Hexagonal chrono-rift membrane with parallax Paleozoic ocean vista on far side
 *  - Buoyant hydrothermal black-smoker plumes with 350°C coral-throat incandescence
 *  - Analytic ROV volumetric spotlight cones + Mie particulate in-scattering
 *  - Acoustic cyan sonar shells, white-water cavitation torus & violet panic plankton
 */

export const ABYSS_UNIFORMS = {
  uTime: { value: 0.0 },
  uExtinction: { value: new THREE.Vector3(0.185, 0.082, 0.058) },
  uWaterTint: { value: new THREE.Color(0.0045, 0.015, 0.032) },
  uRiftPos: { value: new THREE.Vector3(1.5, 3.2, -4.0) },
  uRiftGlow: { value: 1.0 },
  uSpotPos: { value: new THREE.Vector3(0, 2, 5) },
  uSpotDir: { value: new THREE.Vector3(0, 0, -1) },
  uSpotPower: { value: 1.0 },
  uPanic: { value: 0.0 },
  uPanicPos: { value: new THREE.Vector3(0, 2, 0) },
  uVacuum: { value: 0.0 },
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
`;

// Shared underwater radiative-transfer chunk injected into all Standard materials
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
varying vec3 vAbyssWorldPos;
varying vec3 vAbyssObjPos;
${GLSL_NOISE}
vec3 applyAbyssalWater(vec3 hdrColor, vec3 wp) {
  vec3 camToP = wp - cameraPosition;
  float dist = length(camToP);
  // Wavelength-dependent Beer-Lambert extinction + ambient water in-scatter along view ray
  vec3 trans = exp(-uExtinction * dist);
  vec3 ambientWater = uWaterTint * (0.85 + 0.30 * smoothstep(-8.0, 18.0, wp.y));
  // Forward Mie in-scatter from ROV spotlight beams traversing water toward camera
  vec3 toP = camToP / max(dist, 1e-4);
  vec3 rel = wp - uSpotPos;
  float spotD = length(rel);
  float coneCos = dot(normalize(rel + 1e-5), normalize(uSpotDir));
  float inCone = smoothstep(0.86, 0.965, coneCos) * exp(-spotD * 0.10) * uSpotPower;
  float forward = pow(max(dot(toP, -normalize(uSpotDir)), 0.0), 4.0);
  vec3 scatter = vec3(0.35, 0.62, 0.85) * inCone * (0.010 + 0.028 * forward);
  // Electric-violet rift spill across the water column
  float riftD = length(wp - uRiftPos);
  vec3 riftScatter = vec3(0.22, 0.09, 0.60) * uRiftGlow * (1.4 / (1.0 + riftD * riftD * 0.08));
  return hdrColor * trans + (ambientWater + riftScatter * 0.035) * (1.0 - trans) + scatter * min(dist, 25.0) * 0.08;
}
`;

const KIND_IDS = {
  generic: 0, armor: 1, blade: 2, skin: 3, anom: 4, lobe: 5,
  opab: 6, titanium: 7, carbon: 8, vent: 9, trilobite: 10, sponge: 11,
  eyeAmber: 12, compoundEye: 13, throat: 14,
};

export function enhanceAbyssalMaterial(mat, {
  kind = 'generic',
  swimFreq = 2.6,        // rad/s for axial wave
  swimWaveK = 3.4,       // spatial phase along u_along
  swimAmp = 0.42,        // lateral (Z) metres at tail tip
  lobeFreq = 7.2,        // metachronal flap rate rad/s
  lobeWaveK = 4.8,       // posterior-travelling phase lag per somite
  lobeAmp = 0.14,        // vertical flap amplitude
  panicGlow = 0.0,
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

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        attribute vec4 _swim;
        uniform float uTime;
        uniform float uSwimFreq, uSwimWaveK, uSwimAmp;
        uniform float uLobeFreq, uLobeWaveK, uLobeAmp;
        varying vec3 vAbyssWorldPos;
        varying vec3 vAbyssObjPos;
        vec3 deformSwim(vec3 p, vec4 sw) {
          // sw = (u_along_body, flap_weight, axial_bend_weight, side)
          float phase = uTime * uSwimFreq - sw.x * uSwimWaveK;
          float tailZ = sin(phase) * uSwimAmp * sw.z;
          p.z += tailZ;
          p.x += (cos(phase) - 1.0) * uSwimAmp * 0.12 * sw.z;
          // Metachronal lobe wave (posterior-travelling wave down each flank)
          float lphase = uTime * uLobeFreq - sw.x * uLobeWaveK + (sw.w < 0.0 ? 0.35 : 0.0);
          p.y += sin(lphase) * uLobeAmp * sw.y;
          p.x -= cos(lphase) * uLobeAmp * 0.38 * sw.y;
          return p;
        }
      `)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        #include <beginnormal_vertex>
        {
          float ph = uTime * uSwimFreq - _swim.x * uSwimWaveK;
          float dzdx = cos(ph) * uSwimAmp * uSwimWaveK * _swim.z * 0.35;
          objectNormal = normalize(vec3(objectNormal.x + dzdx * objectNormal.z * 0.4, objectNormal.y, objectNormal.z));
        }
      `)
      .replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        vAbyssObjPos = position;
        transformed = deformSwim(transformed, _swim);
      `)
      .replace('#include <worldpos_vertex>', /* glsl */ `
        #include <worldpos_vertex>
        vAbyssWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        ${GLSL_WATER_FOG}
        uniform float uBioGlow;
      `)
      .replace('#include <color_fragment>', /* glsl */ `
        #include <color_fragment>
        {
          vec3 op = vAbyssObjPos;
          #if ABYSS_KIND == 1
            // Fossil dermal skull bone: smooth polished plates, dark interlocking sutures, worn ivory crown
            float grain = aNoise3(op * 65.0) * 0.5 + aNoise3(op * 14.0) * 0.5;
            float crown = smoothstep(0.35, 1.05, op.y);
            vec3 boneDark = vec3(0.20, 0.17, 0.13);
            vec3 boneMid  = vec3(0.44, 0.39, 0.31);
            vec3 bonePale = vec3(0.66, 0.60, 0.49);
            vec3 bone = mix(boneDark, boneMid, smoothstep(-0.1, 0.55, op.y));
            bone = mix(bone, bonePale, crown * 0.55);
            // Anatomical plate boundaries (nuchal/central/rostral/suborbital sutures)
            float sNuchal = 1.0 - smoothstep(0.018, 0.055, abs(op.x - 1.98));
            float sRostral = 1.0 - smoothstep(0.015, 0.045, abs(op.x - (3.26 - 0.12 * op.z * op.z)));
            float sCheek = 1.0 - smoothstep(0.015, 0.045, abs((op.x - 2.32) - (op.y - 0.55) * 0.28)) * step(0.55, abs(op.z));
            float suture = max(sNuchal * step(0.15, op.y), max(sRostral * step(0.35, op.y), sCheek));
            // Subtle vascular pore pits near sutures, polished wear along brow & snout
            float wear = smoothstep(2.6, 3.9, op.x) * crown;
            bone = mix(bone, vec3(0.72, 0.67, 0.57), wear * 0.45);
            bone *= 0.88 + 0.20 * grain;
            bone *= 1.0 - 0.62 * suture;
            // Pale margin highlight right beside suture (raised overlapping plate lip)
            float lip = max(1.0 - smoothstep(0.045, 0.085, abs(op.x - 1.98)), 1.0 - smoothstep(0.04, 0.08, abs(op.x - (3.26 - 0.12 * op.z * op.z))));
            bone += vec3(0.10, 0.09, 0.07) * lip * step(0.3, op.y);
            diffuseColor.rgb = bone;
          #elif ABYSS_KIND == 2
            // Self-sharpening bone blades: warm dentine root -> glossy ivory razor edge
            float bgrain = aNoise3(op * 55.0);
            diffuseColor.rgb = vec3(0.82, 0.76, 0.63) * (0.90 + 0.16 * bgrain);
          #elif ABYSS_KIND == 3
            // Placoderm trunk: deep charcoal-slate countershading, pale belly, denticle shimmer
            float belly = smoothstep(0.20, -0.55, op.y);
            float scales = aNoise3(op * vec3(42.0, 55.0, 55.0));
            vec3 dorsalCol = vec3(0.055, 0.085, 0.105) * (0.80 + 0.35 * scales);
            diffuseColor.rgb = mix(dorsalCol, vec3(0.24, 0.27, 0.28), belly * 0.65);
            float latLine = exp(-pow((op.y - 0.32) * 20.0, 2.0));
            diffuseColor.rgb *= 1.0 - 0.40 * latLine;
          #elif ABYSS_KIND == 4
            // Anomalocaris chitin: burnt copper-ochre tergites with dark umber segment bands
            float band = 0.5 + 0.5 * sin(op.x * 58.0);
            float striae = 0.5 + 0.5 * sin(op.x * 150.0 + aNoise3(op * 12.0) * 2.5);
            vec3 copper = vec3(0.62, 0.24, 0.08);
            vec3 amberC = vec3(0.82, 0.44, 0.14);
            vec3 umber = vec3(0.18, 0.06, 0.03);
            vec3 chit = mix(copper, amberC, smoothstep(-0.02, 0.10, op.y) * 0.6);
            chit = mix(umber, chit, smoothstep(0.10, 0.45, band));
            diffuseColor.rgb = chit * (0.88 + 0.20 * striae);
          #elif ABYSS_KIND == 5
            // Swimming lobes: translucent coral-copper rays with violet bioluminescent distal margin
            float veins = pow(0.5 + 0.5 * sin(atan(op.z, op.y + 0.4) * 30.0), 3.0);
            float bandL = 0.5 + 0.5 * sin(op.x * 58.0);
            vec3 lobeCol = mix(vec3(0.28, 0.07, 0.06), vec3(0.78, 0.32, 0.14), 0.45 + 0.45 * veins);
            lobeCol = mix(lobeCol, vec3(0.42, 0.14, 0.32), 1.0 - smoothstep(0.12, 0.42, bandL));
            diffuseColor.rgb = lobeCol;
          #elif ABYSS_KIND == 6
            // Opabinia cuticle: saturated rose-copper with dark annulations & violet-cyan iridescence
            float g = aNoise3(op * 140.0);
            float annul = smoothstep(0.15, 0.55, 0.5 + 0.5 * sin(op.x * 105.0));
            float irid = 0.5 + 0.5 * sin(dot(normalize(vViewPosition), vec3(3.0, 5.0, 2.0)) + op.x * 18.0);
            vec3 rose = mix(vec3(0.22, 0.05, 0.07), vec3(0.72, 0.28, 0.22), annul);
            rose = mix(rose, vec3(0.45, 0.20, 0.55), irid * 0.30);
            diffuseColor.rgb = rose * (0.85 + 0.25 * g);
          #elif ABYSS_KIND == 12
            // Dunkleosteus predatory eye: radial amber iris fibres + deep black round pupil + hot limbal ring
            vec3 en = normalize(op - vec3(3.10, 0.63, sign(op.z) * 0.97));
            vec2 eyeUv = en.xy;
            float er = length(eyeUv);
            float eang = atan(eyeUv.y, eyeUv.x);
            float pupil = 1.0 - smoothstep(0.40, 0.46, er);
            float fibres = 0.5 + 0.5 * sin(eang * 42.0 + aNoise2(eyeUv * 14.0) * 3.0);
            vec3 irisCol = mix(vec3(0.35, 0.10, 0.01), vec3(1.0, 0.52, 0.08), fibres * 0.6 + 0.4 * (1.0 - er));
            irisCol = mix(irisCol, vec3(0.006, 0.005, 0.004), pupil);
            diffuseColor.rgb = irisCol;
          #elif ABYSS_KIND == 13
            // Compound eye ommatidia: hex-packed micro-facets with dark violet/teal iridescence
            vec2 hp = op.xy * 260.0 + op.z * 130.0;
            vec2 cell = fract(hp) - 0.5;
            float facet = smoothstep(0.48, 0.32, length(cell));
            float fh = aHash12(floor(hp));
            vec3 cBase = mix(vec3(0.015, 0.02, 0.05), vec3(0.10, 0.05, 0.22), fh);
            diffuseColor.rgb = cBase * (0.55 + 0.75 * facet);
          #elif ABYSS_KIND == 14
            // Wet oral mucosa / gular pouch: dark crimson flesh with irregular fine rugae
            float warpR = aNoise3(op * 6.0) * 4.0;
            float rugae = (0.5 + 0.5 * sin(op.x * 52.0 + op.z * 14.0 + warpR)) * (0.5 + 0.5 * aNoise3(op * 18.0));
            diffuseColor.rgb = mix(vec3(0.025, 0.005, 0.008), vec3(0.13, 0.025, 0.035), rugae);
          #elif ABYSS_KIND == 10
            // Trilobite calcite: dark olive-bronze exoskeleton with pale pleural edges
            float pleura = smoothstep(0.4, 0.9, 0.5 + 0.5 * sin(op.x * 150.0));
            diffuseColor.rgb = mix(vec3(0.10, 0.11, 0.08), vec3(0.32, 0.30, 0.20), pleura * 0.6);

          #elif ABYSS_KIND == 7
            // Kronos-7 titanium: brushed anisotropy + amber caution chevrons on flanks
            float brush = aNoise2(vec2(op.x * 4.0, op.y * 90.0 + op.z * 90.0));
            diffuseColor.rgb *= 0.88 + 0.20 * brush;
            float band = step(0.5, fract((op.x + abs(op.z)) * 3.2)) * smoothstep(0.60, 0.68, abs(op.z)) * step(abs(op.x), 0.45);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.55, 0.08), band * 0.85);
          #elif ABYSS_KIND == 9
            // Hydrothermal sulfide crust: pyrite metallic flecks + rust-orange anhydrite veins
            float vein = smoothstep(0.62, 0.80, aFbm3(op * 1.6));
            diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.5 * aNoise3(op * 18.0)), vec3(0.45, 0.18, 0.07), vein * 0.55);
          #endif
        }
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        {
          // Violet bioluminescent panic flash across nearby pelagic tissue & lobe margins
          float pd = length(vAbyssWorldPos - uPanicPos);
          float pWave = uPanic * exp(-pd * 0.12) * (0.65 + 0.35 * sin(uTime * 28.0 - pd * 2.2));
          totalEmissiveRadiance += vec3(0.30, 0.12, 0.85) * pWave * 0.28;
          #if ABYSS_KIND == 12
            // Amber iris glow excludes the black pupil so the eye reads as a living predator, not a lightbulb
            vec3 en2 = normalize(vAbyssObjPos - vec3(3.10, 0.63, sign(vAbyssObjPos.z) * 0.97));
            float er2 = length(en2.xy);
            float pupilMask = smoothstep(0.40, 0.50, er2) * (1.0 - smoothstep(0.92, 1.0, er2));
            float limbal = exp(-pow((er2 - 0.88) * 9.0, 2.0));
            totalEmissiveRadiance *= (0.25 * pupilMask + 1.2 * limbal);
          #endif
          #if ABYSS_KIND == 5
            float rim = smoothstep(0.6, 1.0, length(vAbyssObjPos.zx) * 2.2);
            totalEmissiveRadiance += vec3(0.22, 0.08, 0.60) * (0.25 + uBioGlow) * rim * 0.40;
          #endif
        }
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `
        outgoingLight = applyAbyssalWater(outgoingLight, vAbyssWorldPos);
        #include <opaque_fragment>
      `);
  };
  // Force distinct shader program per kind + swim params signature
  mat.customProgramCacheKey = () => `abyss_${kindId}_${swimAmp}_${lobeAmp}_${swimFreq}_${lobeFreq}`;
  mat.needsUpdate = true;
  return mat;
}


// =============================================================================
// Deep-water backdrop (fullscreen triangle rendered first into HDR target)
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
      uniform vec3 uCamPos, uWaterTint, uRiftPos;
      uniform float uTime, uRiftGlow, uVacuum, uPaleozoic;
      ${GLSL_NOISE}
      void main() {
        vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec4 vp = uInvProj * ndc;
        vec3 rd = normalize((uCamWorld * vec4(normalize(vp.xyz / vp.w), 0.0)).xyz);
        // Abyssal water column: near-black nadir -> faint slate-blue upper column
        float up = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(vec3(0.0012, 0.0035, 0.008), uWaterTint * 1.05, pow(up, 1.5));
        // Distant particulate haze drifting slowly in deep current
        float haze = aFbm2(rd.xz * 3.5 / max(0.25, abs(rd.y) + 0.4) + vec2(uTime * 0.015, 0.0));
        col += uWaterTint * 0.20 * haze * smoothstep(-0.1, 0.5, rd.y);
        // Tight violet rift halo hugging the hex aperture only (no full-frame purple wash!)
        vec3 rdir = normalize(uRiftPos - uCamPos);
        float rAlign = max(dot(rd, rdir), 0.0);
        col += vec3(0.14, 0.06, 0.38) * pow(rAlign, 110.0) * uRiftGlow * 0.32;
        // Paleozoic sea side: subtle ancient jade-teal diffuse glow from shallower Devonian water above
        col += vec3(0.004, 0.024, 0.022) * uPaleozoic * pow(clamp(rd.y + 0.3, 0.0, 1.0), 1.5);
        // Vacuum silence: damp ambient glow during 330 ms kill
        col *= mix(1.0, 0.35, uVacuum);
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
// Hexagonal Chrono-Rift Membrane (11 m across, XY plane, parallax Paleozoic vista)
// =============================================================================
export function createRiftMaterial() {
  const uniforms = {
    uTime: ABYSS_UNIFORMS.uTime,
    uOpen: { value: 1.0 },
    uCollapse: { value: 0.0 },
    uIntensity: { value: 1.0 },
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
      uniform float uTime, uOpen, uCollapse, uIntensity;
      uniform vec3 uViewLocal;
      ${GLSL_NOISE}
      float hexDist(vec2 p) {
        p = abs(p);
        return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
      }
      void main() {
        // Hexagon circumradius ~5.6 m (11.2 m across flats/vertices) modulated by uOpen
        float R = 5.55 * max(uOpen, 0.02);
        vec2 p = vLocal;
        float hd = hexDist(p);
        float inside = 1.0 - smoothstep(R - 0.10, R + 0.02, hd);
        if (uOpen < 0.015) discard;
        float r = length(p) / max(R, 0.01);
        float ang = atan(p.y, p.x);
        // Kerr-inspired frame-drag swirl: interior shows Paleozoic ocean refracted through temporal shear
        float swirl = ang + 1.8 * log(r + 0.18) - uTime * 0.55;
        vec2 parallax = p + uViewLocal.xy * -0.12 * (1.0 - r * 0.6);
        vec2 sp = vec2(cos(swirl), sin(swirl)) * (r * 3.2 + 0.3);
        float n1 = aFbm2(sp * 1.7 + vec2(uTime * 0.22, -uTime * 0.17));
        float n2 = aFbm2(parallax * 0.42 + vec2(n1 * 1.4, uTime * 0.12));
        // Far-side Devonian sunlit water shafts (deep jade-teal + warm ancient gold, NOT white pastel!)
        float shafts = pow(max(0.0, sin(parallax.x * 2.2 + n2 * 3.6 + parallax.y * 0.45)), 8.0);
        float depthGrad = smoothstep(-4.5, 5.0, parallax.y + n2 * 1.5);
        vec3 ancientSea = mix(vec3(0.002, 0.022, 0.028), vec3(0.012, 0.14, 0.115), depthGrad);
        ancientSea += vec3(0.025, 0.08, 0.07) * n1;
        ancientSea += vec3(0.65, 0.44, 0.12) * shafts * depthGrad * 0.32;
        // Drifting ancient sponge/trilobite silhouettes on the far side (parallax depth cue)
        float sil = smoothstep(0.60, 0.68, aNoise2(parallax * vec2(1.2, 2.8) + vec2(uTime * 0.08, 0.0)));
        float fronds = smoothstep(0.72, 0.95, sin(parallax.x * 5.5 + aFbm2(parallax * 0.8) * 6.0)) * smoothstep(0.5, -3.5, parallax.y);
        ancientSea *= (1.0 - 0.65 * sil) * (1.0 - 0.55 * fronds);
        // Temporal shear streaks spiralling toward the chrono-vortex core
        float streaks = pow(0.5 + 0.5 * sin(swirl * 9.0 + n1 * 5.0), 6.0) * smoothstep(0.9, 0.15, r);
        ancientSea += vec3(0.22, 0.09, 0.65) * streaks * 0.45;
        float core = exp(-r * r * 7.0);
        ancientSea = mix(ancientSea, vec3(0.10, 0.03, 0.32) + vec3(0.35, 0.18, 0.9) * n1 * 0.5, core * 0.75);
        // Crisp electric-violet hex rim + hairline white-hot core + 6 corner arc filaments
        float rimBand = exp(-pow((hd - R) / 0.075, 2.0));
        float hairline = exp(-pow((hd - R) / 0.022, 2.0));
        float outerRim = exp(-pow((hd - R) / 0.32, 2.0)) * 0.22;
        float corner = pow(abs(cos(ang * 3.0)), 36.0);
        float arc = smoothstep(0.78, 0.96, aNoise2(vec2(ang * 11.0, hd * 2.5 - uTime * 5.0)));
        vec3 rimCol = vec3(0.42, 0.18, 1.20) * rimBand * (1.4 + 2.2 * corner + arc * 1.2);
        rimCol += vec3(0.85, 0.72, 1.60) * hairline * (0.8 + corner * 1.4);
        // Faint concentric temporal-shear ripples outside hex
        float rings = pow(0.5 + 0.5 * sin(hd * 6.5 - uTime * 3.0), 10.0) * smoothstep(R + 0.05, R + 0.9, hd) * smoothstep(R + 2.8, R + 0.8, hd);
        vec3 col = ancientSea + rimCol + vec3(0.30, 0.12, 0.85) * (outerRim + rings * 0.25);
        col *= (1.0 + uCollapse * 2.0) * uIntensity;
        float alpha = clamp(inside * 0.96 + rimBand + outerRim + rings * 0.25, 0.0, 1.0);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return { mat, uniforms };
}


// =============================================================================
// Hydrothermal Black-Smoker Plume (buoyant mineral smoke volume on cylinder)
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
        // 6-step analytic volume through expanding smoke column
        vec3 ro = cameraPosition;
        vec3 rd = normalize(vWp - cameraPosition);
        float rad = mix(0.55, 3.4, pow(h, 0.75));
        vec2 lp = vObj.xz;
        float swirl = h * 2.4 + uTime * 0.25;
        lp = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * lp;
        float dens = aFbm3(vec3(lp.x / rad * 2.2, h * uHeight * 0.42 - uTime * 1.35, lp.y / rad * 2.2));
        float radial = 1.0 - smoothstep(0.35, 1.0, length(vObj.xz) / rad);
        float puff = smoothstep(0.38, 0.78, dens) * radial;
        float fadeTop = 1.0 - smoothstep(0.55, 1.0, h);
        float fadeBase = smoothstep(0.02, 0.16, h); // leave incandescent coral throat visible below smoke!
        float alpha = puff * fadeTop * fadeBase * 0.50;
        // 350°C shimmering coral-orange base -> cooled dark sulfide smoke
        vec3 hot = vec3(1.4, 0.32, 0.07) * exp(-h * 9.0) * (1.0 - uVacuum * 0.92);
        // ROV beam lights smoke silver-blue from within
        vec3 rel = vWp - uSpotPos;
        float cone = smoothstep(0.84, 0.96, dot(normalize(rel + 1e-4), normalize(uSpotDir))) * exp(-length(rel) * 0.09) * uSpotPower;
        vec3 col = hot + vec3(0.012, 0.016, 0.022) * (0.6 + dens) + vec3(0.16, 0.25, 0.35) * cone * 0.50;
        float dist = length(vWp - cameraPosition);
        col = col * exp(-uExtinction * dist) + uWaterTint * (1.0 - exp(-uExtinction * dist));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return { mat, uniforms };
}


// =============================================================================
// ROV Volumetric Spotlight Cone (additive analytic cone + marine-snow sparkle)
// =============================================================================
export function createSpotConeMaterial(length = 22.0, radius = 7.5) {
  const uniforms = {
    uTime: ABYSS_UNIFORMS.uTime,
    uPower: { value: 1.0 },
    uLen: { value: length },
    uRad: { value: radius },
    uCamLocal: { value: new THREE.Vector3() },
    uTint: { value: new THREE.Color(0.42, 0.68, 1.0) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide, // integrate entire ray segment inside cone ONCE per pixel (no double blend!)
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vLocal;
      uniform float uTime, uPower, uLen, uRad;
      uniform vec3 uCamLocal, uTint;
      ${GLSL_NOISE}
      void main() {
        // Analytic finite-cone ray intersection in cone-local space.
        // Apex A=(0,0,0), axis +Y down-beam (mesh tip sits at local y=0 after translation), radius k*h.
        float k = uRad / uLen;
        vec3 ro = vec3(uCamLocal.x, -uCamLocal.y, uCamLocal.z); // h = -y from apex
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
        // Clip to 0 <= h(t) <= uLen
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
        // 6-tap midpoint volume quadrature with soft radial shoulder + axial attenuation + drifting motes
        float dt = (t1 - t0) / 6.0;
        float acc = 0.0;
        for (int i = 0; i < 6; i++) {
          vec3 p = ro + rd * (t0 + (float(i) + 0.5) * dt);
          float h = max(p.y, 0.05);
          float rn = length(p.xz) / max(k * h, 0.03);
          float radial = pow(clamp(1.0 - rn * rn, 0.0, 1.0), 1.35);
          float axial = exp(-h * 0.085) * smoothstep(0.0, 0.8, h) * (1.0 - smoothstep(uLen * 0.7, uLen, h));
          float mote = 0.85 + 0.45 * aNoise3(p * 1.8 + vec3(0.0, uTime * 0.35, 0.0));
          acc += radial * axial * mote * dt;
        }
        float intensity = acc * 0.055 * uPower;
        gl_FragColor = vec4(uTint * intensity, clamp(intensity, 0.0, 1.0));
      }
    `,
  });
  return { mat, uniforms };
}


// =============================================================================
// Cyan Sonar Pulse Shell (acoustic interference fringes on expanding sphere)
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
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float lat = 0.5 + 0.5 * sin(vObj.y * 46.0 - uTime * 6.0);
        float lon = 0.5 + 0.5 * sin(atan(vObj.z, vObj.x) * 18.0);
        float grid = smoothstep(0.82, 0.98, lat) * 0.6 + smoothstep(0.88, 1.0, lon) * 0.3;
        float a = (fres * 0.85 + grid * 0.25) * uAlpha;
        vec3 col = mix(vec3(0.10, 0.75, 1.0), vec3(0.55, 1.0, 1.0), fres);
        gl_FragColor = vec4(col * a * 1.6, a);
      }
    `,
  });
  return { mat, uniforms };
}


// =============================================================================
// White Cavitation Torus / Pressure Shockwave (Dunkleosteus guillotine slam)
// =============================================================================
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
        float foam = aFbm2(vec2(ang * 7.0, vUv.y * 6.0 - uTime * 5.0));
        float edge = sin(vUv.y * 3.14159265);
        float breakup = smoothstep(uProgress * 0.65, 1.0, foam + 0.25);
        float a = pow(edge, 1.5) * breakup * uAlpha;
        vec3 col = mix(vec3(0.45, 0.30, 1.0), vec3(1.2, 1.3, 1.4), smoothstep(0.35, 0.75, foam));
        gl_FragColor = vec4(col * a * 1.8, a);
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
    uPixelRatioH: { value: 720.0 },
    uSpotPos: ABYSS_UNIFORMS.uSpotPos,
    uSpotDir: ABYSS_UNIFORMS.uSpotDir,
    uSpotPower: ABYSS_UNIFORMS.uSpotPower,
    uPanic: ABYSS_UNIFORMS.uPanic,
    uPanicPos: ABYSS_UNIFORMS.uPanicPos,
    uExtinction: ABYSS_UNIFORMS.uExtinction,
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 aSeed;
      uniform float uTime, uBox, uPixelRatioH, uSpotPower, uPanic;
      uniform vec3 uCamPos, uSpotPos, uSpotDir, uPanicPos;
      varying float vLit;
      varying float vBio;
      varying float vDist;
      varying float vSeed;
      void main() {
        vec3 p = position;
        // Slow sinking detritus + gentle current sway (deterministic in uTime)
        p.y -= uTime * (0.08 + aSeed.x * 0.12);
        p.x += sin(uTime * 0.25 + aSeed.y * 6.28) * 0.35;
        // Panic burst: plankton flee radially away from Dunkleosteus
        vec3 away = p - uPanicPos;
        p += normalize(away + 1e-3) * uPanic * (1.2 + aSeed.x * 2.4);
        // Periodic wrap around camera so density is uniform in every shot
        p = mod(p - uCamPos + uBox * 0.5, uBox) - uBox * 0.5 + uCamPos;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vDist = length(mv.xyz);
        vec3 rel = p - uSpotPos;
        float cone = smoothstep(0.86, 0.96, dot(normalize(rel + 1e-4), normalize(uSpotDir))) * exp(-length(rel) * 0.09);
        vLit = 0.12 + cone * uSpotPower * 1.9;
        float nearPanic = exp(-length(p - uPanicPos) * 0.09);
        vBio = step(0.72, aSeed.x) * (0.12 + uPanic * nearPanic * 2.5);
        vSeed = aSeed.y;
        float sz = (0.018 + aSeed.y * 0.035) * (1.0 + vBio * 0.6);
        gl_PointSize = clamp(sz * uPixelRatioH / max(vDist, 0.2), 1.0, 14.0);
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
        vec3 bioCol = mix(vec3(0.35, 0.18, 1.1), vec3(0.65, 0.40, 1.5), vSeed) * vBio;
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
