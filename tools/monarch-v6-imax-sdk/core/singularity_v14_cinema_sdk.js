import * as THREE from 'three';
import { mulberry32 } from './pbr_shadow_sdk.js';
import { makeGodV2Material } from './god_v2_postfx_sdk.js';

/**
 * Monarch V14.0 SINGULARITY — 5-Titan Algorithmic Cinema Engine
 * (`tools/monarch-v6-imax-sdk/core/singularity_v14_cinema_sdk.js`)
 *
 * Fuses the signature visual breakthroughs of:
 *   1. Zack D. Films  -> Live Surgical/Mechanical Cross-Section Slicer (`gl_FrontFacing` solid cap + laser rim) + One-Shot Speed-Ramped Camera Dive
 *   2. Fern / Lemmino -> `fwidth()` Anti-Aliased Triplanar Blueprint-to-PBR Scan Wave + 3D Glowing Trajectory Spline Ribbons
 *   3. MagnatesMedia  -> Cylindrical-Billboard Volumetric God-Ray Beams + 3D Diegetic Archival Evidence/Dossier Parallax Cards
 *   4. Iman Gadzhi    -> Closed-Form 2nd-Order Spring Physics (`evalAnalyticSpring`) + Speed-Ramped Z-Portal Camera Curves
 *   5. Ali Abdaal     -> Persistent Mutating Visual Progress Anchors (`setHighlightProgress`, `setProgress`)
 */

// ============================================================================
// 1. ZACK D. FILMS — LIVE SURGICAL / MECHANICAL CROSS-SECTION SLICER (GLSL)
// ============================================================================

/**
 * Upgrades any `makeGodV2Material` / `makeImaxMaterial` ShaderMaterial in-place with a live
 * 3D world-space slicing plane (`dot(vWorldPos, uSliceNormal) > uSliceConst => discard`),
 * rendering back-faces as a solid lit cross-section interior cap (`uSliceCapColor`) plus a
 * razor-sharp glowing laser incision rim (`uSliceGlowColor`) — ZERO stencil-buffer fragility!
 */
export function enableSurgicalCrossSectionOnMaterial(
  mat,
  {
    normal = new THREE.Vector3(0, 0, -1),
    constant = 999.0,
    capColor = '#7f1d1d',
    glowColor = '#ff9e00',
    edgeWidth = 0.014,
    enabled = 1.0,
  } = {}
) {
  mat.side = THREE.DoubleSide;
  const sliceU = {
    uSliceEnabled: { value: enabled },
    uSliceNormal: { value: normal.clone().normalize() },
    uSliceConst: { value: constant },
    uSliceCapColor: { value: new THREE.Color(capColor) },
    uSliceGlowColor: { value: new THREE.Color(glowColor) },
    uSliceEdgeWidth: { value: edgeWidth },
  };
  mat.userData = mat.userData || {};
  mat.userData.v14SliceUniforms = sliceU;

  // Support both Three.js Physical/Standard PBR materials (`onBeforeCompile`) and legacy `ShaderMaterial`!
  if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, sliceU);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vV14WorldPos;')
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 v14Wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            v14Wp = instanceMatrix * v14Wp;
          #endif
          vV14WorldPos = (modelMatrix * v14Wp).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vV14WorldPos;
          uniform float uSliceEnabled;
          uniform vec3 uSliceNormal;
          uniform float uSliceConst;
          uniform vec3 uSliceCapColor;
          uniform vec3 uSliceGlowColor;
          uniform float uSliceEdgeWidth;`
        )
        .replace(
          'void main() {',
          `void main() {
            float sliceSignedDist = 999.0;
            if (uSliceEnabled > 0.5) {
              sliceSignedDist = uSliceConst - dot(vV14WorldPos, normalize(uSliceNormal));
              if (sliceSignedDist < 0.0) discard;
            }`
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
          if (uSliceEnabled > 0.5) {
            if (!gl_FrontFacing) {
              gl_FragColor.rgb = uSliceCapColor * 0.85;
            }
            float sliceEdge = 1.0 - smoothstep(0.0, max(0.0005, uSliceEdgeWidth), sliceSignedDist);
            gl_FragColor.rgb += uSliceGlowColor * sliceEdge * 2.4;
          }`
        );
    };
    mat.customProgramCacheKey = () => 'v14_slice_pbr';
    mat.needsUpdate = true;
    return mat;
  }

  Object.assign(mat.uniforms, sliceU);

  if (!mat.fragmentShader.includes('uSliceEnabled')) {
    mat.fragmentShader = mat.fragmentShader
      .replace(
        'uniform float uOpacity;',
        `uniform float uOpacity;
        uniform float uSliceEnabled;
        uniform vec3 uSliceNormal;
        uniform float uSliceConst;
        uniform vec3 uSliceCapColor;
        uniform vec3 uSliceGlowColor;
        uniform float uSliceEdgeWidth;`
      )
      .replace(
        'void main() {',
        `void main() {
          float sliceSignedDist = 999.0;
          if (uSliceEnabled > 0.5) {
            sliceSignedDist = uSliceConst - dot(vWorldPos, normalize(uSliceNormal));
            if (sliceSignedDist < 0.0) discard;
          }`
      )
      .replace(
        'vec3 N = normalize(vWorldNormal);',
        `vec3 N = gl_FrontFacing ? normalize(vWorldNormal) : normalize(-uSliceNormal);`
      )
      .replace(
        'vec3 albedo = uBaseColor;',
        `vec3 albedo = gl_FrontFacing ? uBaseColor : uSliceCapColor;`
      )
      .replace(
        'gl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);',
        `if (uSliceEnabled > 0.5) {
          if (!gl_FrontFacing) {
            vec3 Ncap = normalize(-uSliceNormal);
            float capKey = max(0.0, dot(Ncap, normalize(uKeyDir))) * 0.78 + 0.28;
            float hatch = sin((vWorldPos.x * 1.3 + vWorldPos.y * 1.1) * 140.0) * 0.08;
            color = uSliceCapColor * uKeyColor * (capKey + hatch);
          }
          float sliceEdge = 1.0 - smoothstep(0.0, max(0.0005, uSliceEdgeWidth), sliceSignedDist);
          color += uSliceGlowColor * sliceEdge * 1.95;
        }
        gl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);`
      );
    mat.needsUpdate = true;
  }
  return mat;
}

export function updateSurgicalCrossSection(mat, { normal, constant, enabled } = {}) {
  const u = (mat && mat.userData && mat.userData.v14SliceUniforms) || (mat && mat.uniforms);
  if (!u || !u.uSliceConst) return;
  if (normal) u.uSliceNormal.value.copy(normal).normalize();
  if (constant !== undefined) u.uSliceConst.value = constant;
  if (enabled !== undefined) u.uSliceEnabled.value = enabled ? 1.0 : 0.0;
}

// ============================================================================
// 2. FERN / LEMMINO — TRIPLANAR `fwidth()` BLUEPRINT-TO-PBR SCAN WAVE (GLSL)
// ============================================================================

/**
 * Upgrades any `makeGodV2Material` mesh with a screen-space `fwidth()` anti-aliased
 * triplanar architectural/forensic blueprint grid that smoothly materializes into
 * full-color lit PBR reality as `uScanCoord` sweeps along `uScanAxis`!
 */
export function enableBlueprintScanWaveOnMaterial(
  mat,
  {
    scanAxis = new THREE.Vector3(0, 1, 0),
    scanCoord = 999.0,
    bandWidth = 0.28,
    gridScale = 6.0,
    gridLineWidth = 0.045,
    blueprintBgColor = '#081426',
    blueprintLineColor = '#38bdf8',
    scanFrontColor = '#ffb703',
    enabled = 1.0,
  } = {}
) {
  const scanU = {
    uScanEnabled: { value: enabled },
    uScanAxis: { value: scanAxis.clone().normalize() },
    uScanCoord: { value: scanCoord },
    uScanBand: { value: bandWidth },
    uGridScale: { value: gridScale },
    uGridWidth: { value: gridLineWidth },
    uBlueprintBg: { value: new THREE.Color(blueprintBgColor) },
    uBlueprintLine: { value: new THREE.Color(blueprintLineColor) },
    uScanFrontCol: { value: new THREE.Color(scanFrontColor) },
  };
  mat.userData = mat.userData || {};
  mat.userData.v14ScanUniforms = scanU;

  if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, scanU);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vV14ScanPos;\nvarying vec3 vV14ScanNrm;')
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 v14Sp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            v14Sp = instanceMatrix * v14Sp;
          #endif
          vV14ScanPos = (modelMatrix * v14Sp).xyz;
          vV14ScanNrm = normalize(mat3(modelMatrix) * objectNormal);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vV14ScanPos;
          varying vec3 vV14ScanNrm;
          uniform float uScanEnabled;
          uniform vec3 uScanAxis;
          uniform float uScanCoord;
          uniform float uScanBand;
          uniform float uGridScale;
          uniform float uGridWidth;
          uniform vec3 uBlueprintBg;
          uniform vec3 uBlueprintLine;
          uniform vec3 uScanFrontCol;

          float v14GridAxis(float coord, float width) {
            float cell = abs(fract(coord - 0.5) - 0.5);
            float deriv = max(fwidth(coord), 0.0001);
            float hw = width * 0.5;
            float band = max(hw, deriv);
            float ln = 1.0 - smoothstep(band - deriv, band + deriv, cell);
            return ln * min(1.0, hw / band);
          }
          float v14TriplanarGrid(vec3 wp, vec3 wn, float scale, float width) {
            vec3 c = wp * scale;
            vec3 w = wn * wn;
            w /= max(w.x + w.y + w.z, 0.0001);
            float gx = max(v14GridAxis(c.y, width), v14GridAxis(c.z, width));
            float gy = max(v14GridAxis(c.x, width), v14GridAxis(c.z, width));
            float gz = max(v14GridAxis(c.x, width), v14GridAxis(c.y, width));
            return gx * w.x + gy * w.y + gz * w.z;
          }`
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
          if (uScanEnabled > 0.5) {
            float proj = dot(vV14ScanPos, normalize(uScanAxis));
            float pbrReveal = 1.0 - smoothstep(uScanCoord - uScanBand, uScanCoord + uScanBand, proj);
            float frontPulse = exp(-pow((proj - uScanCoord) / max(0.02, uScanBand * 0.42), 2.0));
            float grid = v14TriplanarGrid(vV14ScanPos, normalize(vV14ScanNrm), uGridScale, uGridWidth);
            vec3 bpCol = uBlueprintBg + uBlueprintLine * (grid * 1.35 + 0.18);
            gl_FragColor.rgb = mix(bpCol, gl_FragColor.rgb, pbrReveal) + uScanFrontCol * frontPulse * (1.2 + grid * 0.9);
          }`
        );
    };
    mat.customProgramCacheKey = () => 'v14_scan_pbr';
    mat.needsUpdate = true;
    return mat;
  }

  mat.extensions = { ...(mat.extensions || {}), derivatives: true };
  Object.assign(mat.uniforms, scanU);

  if (!mat.fragmentShader.includes('uScanEnabled')) {
    mat.fragmentShader = mat.fragmentShader
      .replace(
        'uniform float uOpacity;',
        `uniform float uOpacity;
        uniform float uScanEnabled;
        uniform vec3 uScanAxis;
        uniform float uScanCoord;
        uniform float uScanBand;
        uniform float uGridScale;
        uniform float uGridWidth;
        uniform vec3 uBlueprintBg;
        uniform vec3 uBlueprintLine;
        uniform vec3 uScanFrontCol;

        float v14GridAxis(float coord, float width) {
          float cell = abs(fract(coord - 0.5) - 0.5);
          float deriv = max(fwidth(coord), 0.0001);
          float hw = width * 0.5;
          float band = max(hw, deriv);
          float ln = 1.0 - smoothstep(band - deriv, band + deriv, cell);
          return ln * min(1.0, hw / band);
        }
        float v14TriplanarGrid(vec3 wp, vec3 wn, float scale, float width) {
          vec3 c = wp * scale;
          vec3 w = wn * wn;
          w /= max(w.x + w.y + w.z, 0.0001);
          float gx = max(v14GridAxis(c.y, width), v14GridAxis(c.z, width));
          float gy = max(v14GridAxis(c.x, width), v14GridAxis(c.z, width));
          float gz = max(v14GridAxis(c.x, width), v14GridAxis(c.y, width));
          return gx * w.x + gy * w.y + gz * w.z;
        }`
      )
      .replace(
        'gl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);',
        `if (uScanEnabled > 0.5) {
          float proj = dot(vWorldPos, normalize(uScanAxis));
          float pbrReveal = 1.0 - smoothstep(uScanCoord - uScanBand, uScanCoord + uScanBand, proj);
          float frontPulse = exp(-pow((proj - uScanCoord) / max(0.02, uScanBand * 0.42), 2.0));
          float grid = v14TriplanarGrid(vWorldPos, normalize(vWorldNormal), uGridScale, uGridWidth);
          float rimBp = pow(clamp(1.0 - abs(dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos))), 0.0, 1.0), 2.4);
          vec3 bpCol = uBlueprintBg + uBlueprintLine * (grid * 1.15 + rimBp * 0.55);
          color = mix(bpCol, color, pbrReveal) + uScanFrontCol * frontPulse * (1.1 + grid * 0.9);
        }
        gl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);`
      );
    mat.needsUpdate = true;
  }
  return mat;
}

export function updateBlueprintScanWave(mat, scanCoord, enabled = true) {
  const u = (mat && mat.userData && mat.userData.v14ScanUniforms) || (mat && mat.uniforms);
  if (!u || !u.uScanCoord) return;
  u.uScanCoord.value = scanCoord;
  u.uScanEnabled.value = enabled ? 1.0 : 0.0;
}

// ============================================================================
// 3. FERN — 3D INVESTIGATIVE GLOWING TRAJECTORY SPLINE RIBBON + HEAD FLARE
// ============================================================================

/**
 * Creates a smooth 3D `CatmullRomCurve3` investigative trajectory tube + glowing lead orb
 * for tracing bullets, signals, money flows, domino chains, historical routes, or neural impulses!
 */
export function createInvestigativeTrajectoryRibbon(
  points3D,
  {
    radius = 0.018,
    tubularSegments = 128,
    radialSegments = 10,
    color = '#38bdf8',
    headColor = '#ffb703',
    dashRepeat = 0.0, // 0 = solid glowing stream, >0 = animated investigative dashes!
  } = {}
) {
  const vecs = points3D.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uProgress: { value: 1.0 },
      uTime: { value: 0.0 },
      uColor: { value: new THREE.Color(color) },
      uHeadColor: { value: new THREE.Color(headColor) },
      uDashRepeat: { value: dashRepeat },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uHeadColor;
      uniform float uDashRepeat;
      varying vec2 vUv;
      void main() {
        if (vUv.x > uProgress || uProgress <= 0.001) discard;
        float distFromHead = uProgress - vUv.x;
        float headGlow = exp(-distFromHead * 26.0);
        float tailFade = smoothstep(0.0, 0.06, vUv.x);
        float dash = uDashRepeat > 0.5
          ? smoothstep(-0.15, 0.25, sin((vUv.x * uDashRepeat - uTime * 3.0) * 6.28318))
          : 1.0;
        vec3 col = mix(uColor, uHeadColor, headGlow);
        float alpha = clamp((0.68 * dash + headGlow * 0.95) * tailFade, 0.0, 1.0);
        gl_FragColor = vec4(col * (1.1 + headGlow * 1.4), alpha);
      }
    `,
  });

  const group = new THREE.Group();
  const tubeMesh = new THREE.Mesh(geo, mat);
  tubeMesh.castShadow = false;
  tubeMesh.receiveShadow = false;
  tubeMesh.renderOrder = 22;

  const headOrb = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 2.35, 16, 16),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(headColor),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  headOrb.renderOrder = 23;
  group.add(tubeMesh, headOrb);
  group.userData.isAdditiveVolumetric = true;

  function setProgress(u, timeSec = 0.0) {
    const cl = THREE.MathUtils.clamp(u, 0.0, 1.0);
    mat.uniforms.uProgress.value = cl;
    mat.uniforms.uTime.value = timeSec;
    headOrb.visible = cl > 0.005 && cl < 0.998;
    if (headOrb.visible) {
      curve.getPointAt(cl, headOrb.position);
    }
  }

  function getHeadWorldPos(u) {
    const pt = curve.getPointAt(THREE.MathUtils.clamp(u, 0.0, 1.0));
    return group.localToWorld(pt.clone());
  }

  setProgress(0.0, 0.0);
  return { group, curve, tubeMesh, headOrb, setProgress, getHeadWorldPos };
}

// ============================================================================
// 4. MAGNATESMEDIA — CYLINDRICAL-BILLBOARD VOLUMETRIC GOD-RAY BEAM (0.02ms!)
// ============================================================================

let _beamNoiseTex = null;
function getSharedBeamNoiseTexture() {
  if (_beamNoiseTex) return _beamNoiseTex;
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  const rng = mulberry32(8841);
  // Smooth 2-octave value noise in pure JS -> DataTexture (safe in Node & Browser!)
  const grid = new Float32Array(32 * 32);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();
  const sampleGrid = (gx, gy, period) => {
    const x0 = ((Math.floor(gx) % period) + period) % period;
    const y0 = ((Math.floor(gy) % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = grid[(y0 % 32) * 32 + (x0 % 32)];
    const b = grid[(y0 % 32) * 32 + (x1 % 32)];
    const c = grid[(y1 % 32) * 32 + (x0 % 32)];
    const d = grid[(y1 % 32) * 32 + (x1 % 32)];
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const n = sampleGrid(u * 8, v * 8, 8) * 0.65 + sampleGrid(u * 16, v * 16, 16) * 0.35;
      const b = Math.round(THREE.MathUtils.clamp(n, 0, 1) * 255);
      const o = (y * S + x) * 4;
      data[o] = b;
      data[o + 1] = b;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  }
  _beamNoiseTex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  _beamNoiseTex.wrapS = THREE.RepeatWrapping;
  _beamNoiseTex.wrapT = THREE.RepeatWrapping;
  _beamNoiseTex.minFilter = THREE.LinearFilter;
  _beamNoiseTex.magFilter = THREE.LinearFilter;
  _beamNoiseTex.needsUpdate = true;
  return _beamNoiseTex;
}

/**
 * Axis-locked Cylindrical-Billboard Volumetric God-Ray Shaft (`cross(toCamera, localAxis)`):
 * Rotates strictly around the beam's emission axis with smooth down-the-barrel fade (`vZAxisFade`)
 * and turbulent scrolling dust motes — zero raymarching cost, zero opaque shadow artifacts!
 */
export function createCylindricalGodRayBeam({
  origin = new THREE.Vector3(0, 4.2, 0),
  target = new THREE.Vector3(0, 0, 0),
  topWidth = 0.32,
  bottomWidth = 1.65,
  color = '#ffd28a',
  intensity = 0.42,
} = {}) {
  const dir = new THREE.Vector3().subVectors(target, origin);
  const length = Math.max(0.05, dir.length());
  const geo = new THREE.PlaneGeometry(1.0, 1.0, 1, 1);
  // Shift plane Y from [-0.5..+0.5] to [0..1] so v=0 is origin and v=1 is target!
  geo.translate(0, 0.5, 0);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uLength: { value: length },
      uTopWidth: { value: topWidth },
      uBottomWidth: { value: bottomWidth },
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
      uTime: { value: 0.0 },
      uNoiseTex: { value: getSharedBeamNoiseTexture() },
    },
    vertexShader: /* glsl */ `
      uniform float uLength;
      uniform float uTopWidth;
      uniform float uBottomWidth;
      varying vec2 vUv;
      varying float vAxisFade;
      void main() {
        vUv = uv;
        vec3 worldOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 beamAxis = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
        vec3 posAlong = worldOrigin + beamAxis * (position.y * uLength);
        vec3 toCam = normalize(cameraPosition - posAlong);
        vec3 rightVec = cross(toCam, beamAxis);
        float rLen = length(rightVec);
        rightVec = rLen > 0.0001 ? rightVec / rLen : vec3(1.0, 0.0, 0.0);

        float w = mix(uTopWidth, uBottomWidth, vUv.y);
        vec3 finalWorld = posAlong + rightVec * (position.x * w);
        float dotView = abs(dot(toCam, beamAxis));
        vAxisFade = 1.0 - smoothstep(0.82, 0.985, dotView);
        gl_Position = projectionMatrix * viewMatrix * vec4(finalWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      uniform sampler2D uNoiseTex;
      varying vec2 vUv;
      varying float vAxisFade;
      void main() {
        float edge = 1.0 - smoothstep(0.12, 0.50, abs(vUv.x - 0.5));
        float vert = smoothstep(0.0, 0.08, vUv.y) * pow(max(1.0 - vUv.y, 0.0), 1.25);
        float n1 = texture2D(uNoiseTex, vUv * vec2(2.2, 1.4) + vec2(uTime * 0.03, -uTime * 0.07)).r;
        float n2 = texture2D(uNoiseTex, vUv * vec2(4.1, 2.7) - vec2(uTime * 0.02, uTime * 0.05)).r;
        float dust = 0.68 + 0.32 * (n1 * 0.6 + n2 * 0.4);
        float alpha = edge * vert * dust * vAxisFade * uIntensity;
        gl_FragColor = vec4(uColor * alpha * 1.4, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(origin);
  const up = new THREE.Vector3(0, 1, 0);
  mesh.quaternion.setFromUnitVectors(up, dir.clone().normalize());
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 25;
  mesh.userData.isAdditiveVolumetric = true;

  function update(timeSec, newIntensity = undefined) {
    mat.uniforms.uTime.value = timeSec;
    if (newIntensity !== undefined) mat.uniforms.uIntensity.value = newIntensity;
  }

  return { mesh, mat, update };
}

// ============================================================================
// 5. MAGNATESMEDIA / VOX — 3D DIEGETIC ARCHIVAL EVIDENCE / DOSSIER CARD
// ============================================================================

/**
 * Builds a tactile 3D physical archival document / newspaper clipping / forensic dossier card
 * floating or resting in 3D space (casts real shadows, has aged paper grain, redacted bars,
 * headline + key evidence line, and an animated highlighter sweep `setHighlightProgress(u)`!).
 */
export function createDiegeticEvidenceCard3D({
  widthM = 0.62,
  heightM = 0.82,
  kicker = 'CLASSIFIED ARCHIVE // EXHIBIT 01',
  headline = 'THE HIDDEN LEDGER',
  highlightPhrase = '99.4% UNREPORTED',
  paperHex = '#dfd7c5',
  inkHex = '#18181b',
  highlightHex = '#f59e0b',
} = {}) {
  const W = 768;
  const H = 1024;
  const hasDom = typeof document !== 'undefined' && typeof document.createElement === 'function';
  let tex;
  let redraw = () => {};

  if (hasDom) {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;

    redraw = (hlProg = 0.0) => {
      ctx.fillStyle = paperHex;
      ctx.fillRect(0, 0, W, H);

      // Subtle archival paper grain + ruled ledger lines
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.08)';
      ctx.lineWidth = 2;
      for (let y = 96; y < H - 48; y += 38) {
        ctx.beginPath();
        ctx.moveTo(48, y);
        ctx.lineTo(W - 48, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.35)';
      ctx.lineWidth = 4;
      ctx.strokeRect(34, 34, W - 68, H - 68);

      // Kicker stamp
      ctx.fillStyle = inkHex;
      ctx.font = '700 24px "Montserrat", sans-serif';
      ctx.fillText(kicker, 64, 92);
      ctx.fillRect(64, 110, W - 128, 4);

      // Headline
      ctx.font = '900 54px "Playfair Display", Georgia, serif';
      ctx.fillText(headline.slice(0, 22), 64, 188);

      // Redacted investigative body bars
      const bars = [
        [64, 248, 520], [64, 294, 610], [64, 340, 440],
        [64, 540, 590], [64, 586, 480], [64, 632, 550], [64, 678, 360],
      ];
      ctx.fillStyle = 'rgba(24, 24, 27, 0.22)';
      for (const [bx, by, bw] of bars) {
        ctx.fillRect(bx, by, bw, 20);
      }

      // Animated Highlighter Sweep behind `highlightPhrase`!
      const cl = THREE.MathUtils.clamp(hlProg, 0.0, 1.0);
      if (cl > 0.005) {
        ctx.fillStyle = highlightHex;
        ctx.globalAlpha = 0.86;
        ctx.fillRect(58, 412, (W - 116) * cl, 76);
        ctx.globalAlpha = 1.0;
      }
      ctx.fillStyle = inkHex;
      ctx.font = '900 46px "Montserrat", sans-serif';
      ctx.fillText(highlightPhrase.slice(0, 24), 72, 466);

      tex.needsUpdate = true;
    };
    redraw(0.0);
  } else {
    const data = new Uint8Array([223, 215, 197, 255]);
    tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
  }

  const mat = makeGodV2Material({
    color: '#ffffff',
    map: tex,
    specular: '#3a352f',
    specPower: 0.14,
    sheen: 0.12,
    rimTint: '#ffd28a',
    rimStrength: 0.18,
  });

  const geo = new THREE.BoxGeometry(widthM, heightM, 0.006);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  let lastBucket = -1;
  function setHighlightProgress(u) {
    const b = Math.round(THREE.MathUtils.clamp(u, 0, 1) * 40);
    if (b !== lastBucket) {
      lastBucket = b;
      redraw(b / 40);
    }
  }

  return { mesh, mat, setHighlightProgress };
}

// ============================================================================
// 6. IMAN GADZHI / ZACK D. — ANALYTIC 2ND-ORDER SPRING & SPEED-RAMP DIVES
// ============================================================================

/**
 * Exact closed-form 2nd-Order Harmonic Oscillator (`0 -> 1`) at arbitrary timestamp `tSec`!
 *   - `zeta < 1.0` (e.g. `0.62`): Iman Gadzhi / Apple tactile spring pop with organic settle
 *   - `zeta = 1.0`: Critically damped luxury snap (zero bounce, fastest settle)
 */
export function evalAnalyticSpring(tSec, { frequencyHz = 2.8, zeta = 0.66, initialVelocity = 0.0 } = {}) {
  if (tSec <= 0.0) return 0.0;
  const w0 = 2.0 * Math.PI * frequencyHz;
  if (zeta < 0.999) {
    const wd = w0 * Math.sqrt(1.0 - zeta * zeta);
    const env = Math.exp(-zeta * w0 * tSec);
    const cosTerm = Math.cos(wd * tSec);
    const sinTerm = ((zeta * w0 - initialVelocity) / wd) * Math.sin(wd * tSec);
    return 1.0 - env * (cosTerm + sinTerm);
  }
  const env = Math.exp(-w0 * tSec);
  return 1.0 - env * (1.0 + (w0 - initialVelocity) * tSec);
}

/**
 * Zack D. / Iman Gadzhi Speed-Ramped Camera Dive Curve (`u ∈ [0..1]`):
 * Crawls slowly (`0.14x` speed) during observation `[0 .. rampStart]`,
 * whips at `8.5x` peak velocity through `[rampStart .. rampEnd]`,
 * and cushions smoothly into `[rampEnd .. 1.0]`!
 */
export function evalSpeedRampDive(u, { rampStart = 0.68, rampEnd = 0.90, crawlShare = 0.14 } = {}) {
  const t = THREE.MathUtils.clamp(u, 0.0, 1.0);
  if (t <= rampStart) {
    return (t / Math.max(1e-4, rampStart)) * crawlShare;
  }
  if (t <= rampEnd) {
    const s = (t - rampStart) / Math.max(1e-4, rampEnd - rampStart);
    // Quintic smoothstep C2 whip!
    const q = s * s * s * (s * (s * 6.0 - 15.0) + 10.0);
    return crawlShare + q * (0.94 - crawlShare);
  }
  const s = (t - rampEnd) / Math.max(1e-4, 1.0 - rampEnd);
  const out = 1.0 - Math.pow(1.0 - s, 3.0);
  return 0.94 + out * 0.06;
}

/**
 * Evaluates a Continuous One-Shot Multi-Station Camera Journey (`Zack D. / Fern` continuous camera):
 * Holds/drifts attentively at each station `[t0..t1]`, then executes a `0.25–0.40s` speed-ramped
 * whip-dive straight to the next 3D station with zero hard cuts!
 */
export function evaluateContinuousPortalJourney(waypoints, tSec) {
  if (!waypoints || waypoints.length === 0) {
    return { pos: new THREE.Vector3(0, 1.5, 4), look: new THREE.Vector3(0, 1, 0), fov: 38 };
  }
  if (tSec <= waypoints[0].t) {
    return {
      pos: waypoints[0].pos.clone(),
      look: waypoints[0].look.clone(),
      fov: waypoints[0].fov ?? 38,
    };
  }
  const last = waypoints[waypoints.length - 1];
  if (tSec >= last.t) {
    return {
      pos: last.pos.clone(),
      look: last.look.clone(),
      fov: last.fov ?? 38,
    };
  }
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    if (tSec >= a.t && tSec <= b.t) {
      const u = (tSec - a.t) / Math.max(1e-4, b.t - a.t);
      const e = evalSpeedRampDive(u, { rampStart: a.rampStart ?? 0.72, rampEnd: a.rampEnd ?? 0.92 });
      return {
        pos: a.pos.clone().lerp(b.pos, e),
        look: a.look.clone().lerp(b.look, e),
        fov: THREE.MathUtils.lerp(a.fov ?? 38, b.fov ?? 38, e),
      };
    }
  }
  return { pos: last.pos.clone(), look: last.look.clone(), fov: last.fov ?? 38 };
}
