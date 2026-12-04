import * as THREE from 'three';

/**
 * KAIROS SINGULARITY V15 — GLSL Physics & Atmosphere Suite
 * ========================================================
 * 1. `createGargantuaSkyRenderer`:
 *    Exact Schwarzschild null-geodesic raymarcher in Cartesian affine form:
 *      d²p/dλ² = -1.5 * |p × v|² * p / |p|^5   (Rs = 1 units)
 *    - Event-horizon capture (r < 1 Rs) & photon sphere (r = 1.5 Rs)
 *    - Page–Thorne thin-disk radial flux profile with zero torque at ISCO (r = 3 Rs)
 *    - Keplerian differential rotation (Ω ∝ r^-1.5) driving periodic turbulent filaments
 *    - Relativistic Doppler beaming (δ³) + spectral blue/red shift + gravitational redshift
 *    - Bent HDR procedural starfield + galactic dust band along escaped geodesics
 *    - Planetary Rayleigh gradient + Mie forward scattering + drifting high cirrus deck
 *
 * 2. `enhanceKairosMaterial`:
 *    Linear-HDR `onBeforeCompile` extension for MeshStandard/PhysicalMaterial:
 *    - Exponential height fog with wavelength-separated Mie in-scattering toward disk light
 *    - V14 `fwidth()` anti-aliased triplanar blueprint scan wave (gold/indigo)
 *
 * 3. `createRiverWaterMaterial`:
 *    Real planar-reflection PBR river with 6 analytical walker-foot concentric ripple
 *    wavefronts, downstream capillary flow normals, Fresnel reflectance & sun glints.
 */

export const ATMOSPHERE_UNIFORMS = {
  uFogDensity: { value: 0.0052 },
  uFogHeightFalloff: { value: 0.075 },
  uFogBaseY: { value: 0.0 },
  uFogColorAway: { value: new THREE.Color(0.15, 0.115, 0.13) },
  uFogColorSun: { value: new THREE.Color(0.56, 0.35, 0.22) },
  uSunDirWorld: { value: new THREE.Vector3(-0.04, 0.34, -0.94).normalize() },
  uAtmoEnabled: { value: 1.0 },
};

const GLSL_NOISE = /* glsl */ `
float kHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float kHash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float kNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = kHash12(i);
  float b = kHash12(i + vec2(1.0, 0.0));
  float c = kHash12(i + vec2(0.0, 1.0));
  float d = kHash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float kFbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * kNoise2(p);
    p = rot * p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}
float kNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = kHash13(i);
  float n100 = kHash13(i + vec3(1,0,0));
  float n010 = kHash13(i + vec3(0,1,0));
  float n110 = kHash13(i + vec3(1,1,0));
  float n001 = kHash13(i + vec3(0,0,1));
  float n101 = kHash13(i + vec3(1,0,1));
  float n011 = kHash13(i + vec3(0,1,1));
  float n111 = kHash13(i + vec3(1,1,1));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}
`;

// =============================================================================
// 1. Schwarzschild Null-Geodesic Sky + Planetary Atmosphere Raymarcher
// =============================================================================
export function createGargantuaSkyRenderer(renderer, width, height, { scale = 0.5, steps = 56 } = {}) {
  const sw = Math.max(160, Math.round(width * scale));
  const sh = Math.max(90, Math.round(height * scale));
  const rt = new THREE.WebGLRenderTarget(sw, sh, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });

  const uniforms = {
    uInvProj: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uCamPos: { value: new THREE.Vector3() },
    uResolution: { value: new THREE.Vector2(sw, sh) },
    uTime: { value: 0.0 },
    uBhDir: { value: new THREE.Vector3(-0.02, 0.36, -0.933).normalize() },
    uBhDistanceRs: { value: 26.0 }, // observer distance in Schwarzschild radii (shadow radius = asin(2.598 / D))
    uDiskInclDeg: { value: 80.0 }, // 0 = face-on, 90 = edge-on (Gargantua ~80 deg)
    uDiskRollDeg: { value: -9.0 },
    uAtmosphere: { value: 1.0 },
    uDiskIntensity: { value: 1.0 },
    uHazeExtinction: { value: 0.55 },
    uDebug: { value: 0.0 },
    uSteps: { value: steps },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform mat4 uInvProj;
      uniform mat4 uCamWorld;
      uniform vec3 uCamPos;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform vec3 uBhDir;
      uniform float uBhDistanceRs;
      uniform float uDiskInclDeg;
      uniform float uDiskRollDeg;
      uniform float uAtmosphere;
      uniform float uDiskIntensity;
      uniform float uHazeExtinction;
      uniform float uDebug;
      uniform int uSteps;

      ${GLSL_NOISE}

      vec3 starLayer(vec3 d, float density, float thresh, float gain) {
        vec3 p = d * density;
        vec3 id = floor(p);
        vec3 f = fract(p) - 0.5;
        float h = kHash13(id);
        if (h < thresh) return vec3(0.0);
        vec3 off = vec3(kHash13(id + 11.1), kHash13(id + 27.7), kHash13(id + 43.3)) - 0.5;
        float dist = length(f - off * 0.65);
        float mag = pow((h - thresh) / max(1e-4, 1.0 - thresh), 6.0);
        float core = exp(-dist * dist * 260.0) * (0.25 + mag * 7.5);
        float temp = kHash13(id + 71.9);
        vec3 tint = mix(vec3(1.0, 0.72, 0.48), vec3(0.68, 0.82, 1.0), temp);
        if (temp > 0.35 && temp < 0.72) tint = vec3(0.96, 0.95, 0.92);
        return tint * core * gain;
      }

      vec3 spaceBackground(vec3 d) {
        // Galactic dust band tilted in local sky space
        vec3 gn = normalize(vec3(0.22, 0.78, 0.58));
        float band = exp(-pow(dot(d, gn) * 3.4, 2.0));
        float neb = kFbm2(vec2(atan(d.z, d.x) * 2.2, d.y * 4.2) + 3.7);
        float neb2 = kFbm2(vec2(d.x * 5.5 + d.z * 2.0, d.y * 6.5) - 1.3);
        vec3 milky = (vec3(0.028, 0.022, 0.042) + vec3(0.055, 0.032, 0.020) * neb) * band * (0.45 + neb2);
        float dustLane = smoothstep(0.42, 0.72, kFbm2(vec2(atan(d.z, d.x) * 3.5, d.y * 8.0)));
        milky *= 1.0 - 0.65 * dustLane * band;
        vec3 stars = starLayer(d, 190.0, 0.975, 1.0)
                   + starLayer(d, 430.0, 0.986, 0.55)
                   + starLayer(d, 95.0, 0.992, 2.6);
        return vec3(0.002, 0.0025, 0.005) + milky + stars;
      }

      // Page–Thorne / Novikov–Thorne style radial flux profile: F(r) ∝ r^-3 (1 - sqrt(r_in / r))
      // Peak emission near r ≈ 4.08 Rs (zero inside ISCO r_in = 3.0 Rs).
      vec4 diskSample(vec3 hit, vec3 rayDir) {
        float r = length(hit.xz);
        float rin = 2.92;
        if (r < rin || r > 10.8) return vec4(0.0);
        float x = r / 3.0;
        float nt = pow(max(x, 1.0005), -3.0) * max(0.0, 1.0 - sqrt(1.0 / x));
        float flux = nt * 17.6; // normalised peak ≈ 1.0 near r ≈ 4.1 Rs
        float outerFade = 1.0 - smoothstep(6.8, 11.2, r);
        float innerFade = smoothstep(2.94, 3.55, r);

        // Keplerian differential angular velocity Ω ∝ r^-1.5, periodic azimuth coords (no atan seam)
        float phi = atan(hit.z, hit.x) + uTime * 1.15 * pow(r, -1.5);
        vec2 pol = vec2(cos(phi), sin(phi));
        float spiral = kFbm2(pol * (2.2 + r * 0.55) + vec2(r * 1.8, -r * 0.9));
        float fine = kNoise2(pol * (8.0 + r * 1.8) + vec2(r * 5.5, r * 2.1));
        float rings = 0.82 + 0.18 * sin(r * 7.5 + spiral * 5.0);
        float turb = (0.30 + 0.95 * spiral) * (0.68 + 0.44 * fine) * rings;

        // Blackbody-inspired radial temperature ramp (inner white-gold -> rich amber -> deep ember)
        float heat = clamp(flux * 1.1, 0.0, 1.25);
        vec3 cHot = vec3(1.30, 1.02, 0.76);
        vec3 cMid = vec3(1.25, 0.48, 0.11);
        vec3 cOut = vec3(0.72, 0.15, 0.03);
        vec3 bb = mix(cOut, cMid, smoothstep(0.03, 0.55, heat));
        bb = mix(bb, cHot, smoothstep(0.55, 1.15, heat));

        // Relativistic orbital Doppler beaming δ³ + spectral shift
        vec3 vOrb = normalize(vec3(-hit.z, 0.0, hit.x));
        float beta = 0.52 * sqrt(3.0 / max(r, 3.0));
        float mu = dot(vOrb, -rayDir);
        float delta = 1.0 / max(0.35, 1.0 - beta * mu);
        float beam = pow(delta, 2.6);
        float blueShift = clamp((delta - 1.0) * 1.6, -0.6, 0.85);
        bb *= vec3(1.0 - 0.22 * max(-blueShift, 0.0), 1.0 + 0.12 * blueShift, 1.0 + 0.42 * max(blueShift, 0.0) - 0.25 * max(-blueShift, 0.0));

        // Gravitational redshift energy loss near horizon
        float g = sqrt(max(0.0, 1.0 - 1.0 / r));
        float intensity = flux * turb * outerFade * innerFade * beam * pow(g, 2.0) * uDiskIntensity;
        // Semi-transparent plasma filaments -> smooth anti-aliased edges & layered far-side arcs
        float alpha = clamp((0.22 + 0.62 * flux) * outerFade * innerFade * smoothstep(0.12, 0.72, spiral + 0.18), 0.0, 0.88);
        return vec4(bb * intensity * 1.65, alpha);
      }

      vec3 renderGeodesic(vec3 ro, vec3 rd) {
        vec3 hVec = cross(ro, rd);
        float h2 = dot(hVec, hVec);
        vec3 p = ro;
        vec3 v = rd;
        vec3 accCol = vec3(0.0);
        float trans = 1.0;
        bool captured = false;
        float minR = 1e5;
        int stepsUsed = 0;

        for (int i = 0; i < 80; i++) {
          if (i >= uSteps) break;
          stepsUsed = i + 1;
          float pr2 = dot(p, p);
          float pr = sqrt(pr2);
          minR = min(minR, pr);
          if (pr < 1.0) { captured = true; break; }
          // Once past the hole and outbound beyond strong-field region, remaining bend is <0.4 deg
          if (pr > max(12.0, uBhDistanceRs) && dot(p, v) > 0.0) break;

          // Coarse fast march in weak field, ultra-fine RK2 near photon sphere (1.5 Rs) & disk plane
          float dt = (pr > 7.0)
            ? clamp((pr - 6.0) * 0.22, 0.12, 1.6)
            : clamp((pr - 0.95) * 0.14, 0.025, 0.45);
          if (abs(p.y) < 0.9 && pr < 11.5) dt = min(dt, 0.25);

          vec3 acc1 = -1.5 * h2 * p / (pr2 * pr2 * pr);
          vec3 vMid = v + 0.5 * dt * acc1;
          vec3 pMid = p + 0.5 * dt * v;
          float pm2 = max(0.04, dot(pMid, pMid));
          float pm = sqrt(pm2);
          vec3 acc2 = -1.5 * h2 * pMid / (pm2 * pm2 * pm);
          vec3 pNext = p + dt * vMid;
          vec3 vNext = v + dt * acc2;

          // Equatorial plane crossing -> primary image, far-side halo arc, higher-order rings!
          if (p.y * pNext.y <= 0.0) {
            float f = p.y / (p.y - pNext.y + 1e-7);
            vec3 hit = mix(p, pNext, f);
            vec4 ds = diskSample(hit, normalize(vNext));
            accCol += trans * ds.rgb;
            trans *= (1.0 - ds.a);
          }
          // Optically thin hot gas corona hugging the disk plane
          float slab = exp(-pow(pMid.y / (0.06 + 0.025 * pm), 2.0));
          if (slab > 0.04 && pm > 2.95 && pm < 9.8) {
            float cg = slab * (1.0 - smoothstep(4.0, 9.8, pm)) * dt * 0.10;
            accCol += trans * vec3(1.15, 0.42, 0.10) * cg * uDiskIntensity;
          }

          p = pNext;
          v = vNext;
          if (trans < 0.02) break;
        }

        if (uDebug > 0.5) return vec3(minR / 15.0, float(stepsUsed) / 60.0, captured ? 1.0 : 0.0);
        if (captured) return accCol; // pure event-horizon shadow + foreground disk light only
        vec3 escDir = normalize(v);
        return accCol + trans * spaceBackground(escDir);
      }

      vec3 atmosphereComposite(vec3 rd, vec3 spaceCol) {
        float elev = rd.y;
        float up = clamp(elev, 0.0, 1.0);
        // Rayleigh-like multi-stop planetary twilight gradient (linear HDR, rich contrast)
        vec3 cHorizon = vec3(0.44, 0.29, 0.25);
        vec3 cLow = vec3(0.22, 0.17, 0.20);
        vec3 cMid = vec3(0.065, 0.078, 0.135);
        vec3 cZenith = vec3(0.010, 0.016, 0.042);
        vec3 sky = mix(cHorizon, cLow, smoothstep(-0.02, 0.14, elev));
        sky = mix(sky, cMid, smoothstep(0.10, 0.42, elev));
        sky = mix(sky, cZenith, smoothstep(0.36, 0.95, elev));
        if (elev < 0.0) {
          sky = cHorizon * (1.0 + elev * 0.9);
        }

        // Restrained Mie forward-scattering aureole around the accretion disk
        float mu = max(0.0, dot(rd, normalize(uBhDir)));
        float angBh = acos(clamp(dot(rd, normalize(uBhDir)), -1.0, 1.0));
        float aureole = pow(mu, 34.0) * 0.20 + pow(mu, 7.0) * 0.055;
        sky += vec3(1.10, 0.66, 0.34) * aureole * uDiskIntensity;

        // High-altitude wind-sheared cirrus deck (~12 km), swept clear inside disk radiation column
        if (elev > 0.015) {
          vec2 cp = uCamPos.xz * 0.001 + rd.xz / (elev + 0.06) * 1.35;
          vec2 wind = vec2(uTime * 0.008, uTime * 0.002);
          float warp = kFbm2(cp * vec2(0.55, 1.4) + wind);
          float cl = kFbm2(cp * vec2(1.1, 3.2) + vec2(warp * 1.3, 0.0) + wind * 1.7);
          float cover = smoothstep(0.48, 0.80, cl) * smoothstep(0.015, 0.10, elev) * (1.0 - smoothstep(0.55, 0.92, elev));
          cover *= smoothstep(0.12, 0.34, angBh);
          vec3 cloudLit = mix(vec3(0.16, 0.13, 0.16), vec3(0.78, 0.50, 0.34), pow(mu, 3.0));
          sky = mix(sky, cloudLit, cover * 0.55);
        }
        // Keep the event-horizon shadow deep & readable through upper air (thin-air window)
        float shadowWindow = 1.0 - smoothstep(0.07, 0.22, angBh);
        sky *= (1.0 - 0.72 * shadowWindow);

        // Airmass extinction: black hole & stars dim/redden near the canyon horizon
        float airmass = exp(-max(elev, 0.0) * 3.6);
        float spaceVis = (1.0 - airmass * uHazeExtinction) * smoothstep(-0.01, 0.06, elev);
        vec3 spaceAtten = spaceCol * vec3(1.0, 0.88 - 0.18 * airmass, 0.78 - 0.28 * airmass);
        return sky + spaceAtten * spaceVis;
      }

      void main() {
        vec2 ndc = vUv * 2.0 - 1.0;
        vec4 vPos = uInvProj * vec4(ndc, 1.0, 1.0);
        vec3 rdWorld = normalize(mat3(uCamWorld) * normalize(vPos.xyz / vPos.w));

        // Build orthonormal frame pointing at the black hole
        vec3 fwd = normalize(uBhDir);
        vec3 rgt = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
        vec3 upv = cross(rgt, fwd);

        // Angular pinhole mapping into local BH space at D Rs along +Z
        float D = uBhDistanceRs;
        float x = dot(rdWorld, rgt);
        float y = dot(rdWorld, upv);
        float z = dot(rdWorld, fwd);
        float ang = acos(clamp(z, -1.0, 1.0));

        // Skip geodesic march entirely outside the disk's angular footprint (huge speedup!)
        float diskOuterAng = atan(12.5 / D) + 0.16;
        if (ang > diskOuterAng) {
          vec3 farOnly = spaceBackground(rdWorld);
          gl_FragColor = vec4(uAtmosphere > 0.5 ? atmosphereComposite(rdWorld, farOnly) : farOnly, 1.0);
          return;
        }

        // Observer sits at +D along fwd; incoming view ray travels in -fwd (-z) toward the hole!
        vec3 roLocal = vec3(0.0, 0.0, D);
        vec3 rdLocal = normalize(vec3(x, y, -z));

        // Roll around line-of-sight (Z), then incline disk: 90 deg = edge-on -> rotate by (90 - incl)
        float roll = radians(uDiskRollDeg);
        float cr = cos(roll), sr = sin(roll);
        mat2 Rroll = mat2(cr, -sr, sr, cr);
        roLocal.xy = Rroll * roLocal.xy;
        rdLocal.xy = Rroll * rdLocal.xy;
        float tilt = radians(90.0 - uDiskInclDeg);
        float ct = cos(tilt), st = sin(tilt);
        // Rotate scene by +tilt so camera sits above disk plane (y > 0) looking slightly down at centre
        mat2 Rtilt = mat2(ct, -st, st, ct);
        roLocal.yz = Rtilt * roLocal.yz;
        rdLocal.yz = Rtilt * rdLocal.yz;

        vec3 bhCol = renderGeodesic(roLocal, rdLocal);
        float bhMask = 1.0 - smoothstep(diskOuterAng * 0.82, diskOuterAng, ang);

        vec3 outCol;
        if (uAtmosphere > 0.5) {
          vec3 farSky = spaceBackground(rdWorld);
          vec3 spaceCol = mix(farSky, bhCol, bhMask);
          outCol = atmosphereComposite(rdWorld, spaceCol);
        } else {
          outCol = mix(spaceBackground(rdWorld), bhCol, bhMask);
        }
        gl_FragColor = vec4(max(outCol, vec3(0.0)), 1.0);
      }
    `,
  });

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));

  // Background quad material used to blit the raymarched HDR sky into the main scene FBO
  const bgMat = new THREE.ShaderMaterial({
    uniforms: { tSky: { value: rt.texture } },
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSky;
      varying vec2 vUv;
      void main() { gl_FragColor = vec4(texture2D(tSky, vUv).rgb, 1.0); }
    `,
  });
  const bgScene = new THREE.Scene();
  const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
  bgQuad.frustumCulled = false;
  bgQuad.renderOrder = -10000;
  bgScene.add(bgQuad);

  return {
    rt,
    uniforms,
    render(camera, params = {}) {
      camera.updateMatrixWorld();
      uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      uniforms.uCamWorld.value.copy(camera.matrixWorld);
      uniforms.uCamPos.value.copy(camera.position);
      if (params.time !== undefined) uniforms.uTime.value = params.time;
      if (params.atmosphere !== undefined) uniforms.uAtmosphere.value = params.atmosphere;
      if (params.diskIntensity !== undefined) uniforms.uDiskIntensity.value = params.diskIntensity;
      if (params.bhDir) uniforms.uBhDir.value.copy(params.bhDir).normalize();
      if (params.distanceRs !== undefined) uniforms.uBhDistanceRs.value = params.distanceRs;
      if (params.diskInclDeg !== undefined) uniforms.uDiskInclDeg.value = params.diskInclDeg;
      if (params.diskRollDeg !== undefined) uniforms.uDiskRollDeg.value = params.diskRollDeg;
      if (params.hazeExtinction !== undefined) uniforms.uHazeExtinction.value = params.hazeExtinction;
      if (params.steps !== undefined) uniforms.uSteps.value = params.steps;

      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    },
    blitToActiveTarget() {
      // Draws into whatever render target is currently bound without clearing depth
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(bgScene, cam);
      renderer.autoClear = prevAutoClear;
    },
  };
}

// =============================================================================
// 2. Linear-HDR Height Fog + V14 Blueprint Scan Wave for PBR Materials
// =============================================================================
export function enhanceKairosMaterial(mat, { scan = false, scanColor = '#ffb347', scanBg = '#10162a', scanGrid = 0.65 } = {}) {
  const scanU = {
    uScanEnabled: { value: 0.0 },
    uScanCoord: { value: -10.0 },
    uScanBand: { value: 0.65 },
    uScanFrontCol: { value: new THREE.Color(scanColor) },
    uBlueprintBg: { value: new THREE.Color(scanBg) },
    uGridScale: { value: scanGrid },
  };
  mat.userData.kairosScan = scanU;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, ATMOSPHERE_UNIFORMS, scanU);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vKairosWorldPos;
        varying vec3 vKairosWorldNrm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 kWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          kWp = instanceMatrix * kWp;
        #endif
        vKairosWorldPos = (modelMatrix * kWp).xyz;
        vKairosWorldNrm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vKairosWorldPos;
        varying vec3 vKairosWorldNrm;
        uniform float uFogDensity;
        uniform float uFogHeightFalloff;
        uniform float uFogBaseY;
        uniform vec3 uFogColorAway;
        uniform vec3 uFogColorSun;
        uniform vec3 uSunDirWorld;
        uniform float uAtmoEnabled;
        uniform float uScanEnabled;
        uniform float uScanCoord;
        uniform float uScanBand;
        uniform vec3 uScanFrontCol;
        uniform vec3 uBlueprintBg;
        uniform float uGridScale;

        float kGridLine(float c) {
          float cell = abs(fract(c - 0.5) - 0.5);
          float d = max(fwidth(c), 0.0005);
          float hw = 0.028;
          float b = max(hw, d);
          return (1.0 - smoothstep(b - d, b + d, cell)) * min(1.0, hw / b);
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        if (uScanEnabled > 0.001) {
          float proj = vKairosWorldPos.y;
          float reveal = smoothstep(uScanCoord - uScanBand, uScanCoord + uScanBand, proj);
          float front = exp(-pow((proj - uScanCoord) / max(0.05, uScanBand * 0.38), 2.0));
          vec3 c = vKairosWorldPos * uGridScale;
          vec3 w = vKairosWorldNrm * vKairosWorldNrm;
          w /= max(w.x + w.y + w.z, 0.0001);
          float gx = max(kGridLine(c.y), kGridLine(c.z));
          float gy = max(kGridLine(c.x), kGridLine(c.z));
          float gz = max(kGridLine(c.x), kGridLine(c.y));
          float grid = gx * w.x + gy * w.y + gz * w.z;
          vec3 bp = uBlueprintBg + vec3(0.95, 0.62, 0.24) * (grid * 1.4 + 0.06);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, bp, reveal * uScanEnabled) + uScanFrontCol * front * (2.2 + grid * 1.8) * uScanEnabled;
        }

        if (uAtmoEnabled > 0.5) {
          vec3 camToP = vKairosWorldPos - cameraPosition;
          float dist = length(camToP);
          vec3 vDir = camToP / max(dist, 0.0001);
          // Analytical integral of exponential height density along segment:
          // integral_0^D exp(-k*(y0 + t*vy - yb)) dt
          float k = max(uFogHeightFalloff, 0.001);
          float y0 = max(cameraPosition.y - uFogBaseY, -10.0);
          float dy = camToP.y;
          float exp0 = exp(-k * y0);
          float integ = (abs(dy) > 0.05)
            ? exp0 * (1.0 - exp(-k * dy)) / (k * dy) * dist
            : exp0 * dist;
          float od = max(0.0, integ) * uFogDensity;
          float fogF = 1.0 - exp(-od);
          float sunMu = max(0.0, dot(vDir, normalize(uSunDirWorld)));
          float mie = pow(sunMu, 7.0) * 0.85 + pow(sunMu, 2.0) * 0.20;
          vec3 fogCol = mix(uFogColorAway, uFogColorSun, clamp(mie, 0.0, 1.0));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogCol, clamp(fogF, 0.0, 0.96));
        }`
      );
  };
  mat.customProgramCacheKey = () => `kairos_pbr_v1_${scan ? 1 : 0}`;
  mat.needsUpdate = true;
  return mat;
}

export function setKairosScan(mat, coord, enabled = 1.0) {
  const u = mat && mat.userData && mat.userData.kairosScan;
  if (!u) return;
  u.uScanCoord.value = coord;
  u.uScanEnabled.value = enabled;
}

// =============================================================================
// 3. Reflective River Water with 6 Walker-Foot Ripple Wavefronts
// =============================================================================
export function createRiverWaterMaterial({ skyTexture, reflectTexture, rockNormal }) {
  const footCenters = Array.from({ length: 6 }, () => new THREE.Vector3(0, -100, 0)); // x, z, impactTime (-100 = none)
  const uniforms = {
    tSky: { value: skyTexture },
    tReflect: { value: reflectTexture },
    uReflectMatrix: { value: new THREE.Matrix4() },
    uHasReflection: { value: 1.0 },
    uTime: { value: 0.0 },
    uFeet: { value: footCenters },
    uProjSky: { value: new THREE.Matrix4() },
    uViewSky: { value: new THREE.Matrix4() },
    uWaterGlow: { value: 1.0 },
  };

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.035, 0.028, 0.026),
    roughness: 0.09,
    metalness: 0.08,
    normalMap: rockNormal || null,
    normalScale: new THREE.Vector2(0.16, 0.16),
  });

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, ATMOSPHERE_UNIFORMS, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uReflectMatrix;
        varying vec3 vWaterWorld;
        varying vec4 vReflectCoord;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wWp = modelMatrix * vec4(transformed, 1.0);
        vWaterWorld = wWp.xyz;
        vReflectCoord = uReflectMatrix * wWp;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D tSky;
        uniform sampler2D tReflect;
        uniform float uHasReflection;
        uniform float uTime;
        uniform vec3 uFeet[6];
        uniform mat4 uProjSky;
        uniform mat4 uViewSky;
        uniform float uWaterGlow;
        varying vec3 vWaterWorld;
        varying vec4 vReflectCoord;
        uniform float uFogDensity;
        uniform float uFogHeightFalloff;
        uniform float uFogBaseY;
        uniform vec3 uFogColorAway;
        uniform vec3 uFogColorSun;
        uniform vec3 uSunDirWorld;
        uniform float uAtmoEnabled;
        ${GLSL_NOISE}

        vec2 rippleGradient(vec2 xz) {
          vec2 grad = vec2(0.0);
          // 6 walker-foot impact wavefronts (expanding damped concentric rings)
          for (int i = 0; i < 6; i++) {
            float age = uTime - uFeet[i].z;
            if (age > 0.0 && age < 5.5) {
              vec2 d = xz - uFeet[i].xy;
              float r = length(d) + 0.001;
              float front = age * 4.2; // wave speed ~4.2 m/s
              float env = exp(-pow((r - front) / 1.65, 2.0)) * exp(-age * 0.55) * smoothstep(0.0, 0.12, age);
              float phase = (r - front) * 3.6;
              grad += (d / r) * cos(phase) * env * 0.55;
            }
          }
          // Downstream capillary waves (+Z flow) & cross-wind chop
          float w1 = cos(xz.x * 1.4 + xz.y * 2.2 - uTime * 1.7);
          float w2 = cos(xz.x * 3.1 - xz.y * 1.1 + uTime * 1.1);
          float n = kNoise2(xz * 0.55 + vec2(0.0, -uTime * 0.42));
          float n2 = kNoise2(xz * 0.55 + vec2(0.08, -uTime * 0.42) + 5.0);
          grad += vec2(w1 * 0.022 + (n2 - n) * 1.2, w2 * 0.018 + w1 * 0.014);
          return grad;
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 rg = rippleGradient(vWaterWorld.xz);
        vec3 waterWorldN = normalize(vec3(-rg.x, 1.0, -rg.y));
        normal = normalize((viewMatrix * vec4(waterWorldN, 0.0)).xyz);`
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        {
          vec3 Vw = normalize(cameraPosition - vWaterWorld);
          vec3 Nw = normalize(vec3(-rg.x, 1.0, -rg.y));
          float ndv = clamp(dot(Nw, Vw), 0.0, 1.0);
          float fres = 0.035 + 0.965 * pow(1.0 - ndv, 4.2);

          // Distorted planar reflection of walker, monolith & mesas (bias baked into uReflectMatrix)
          vec2 rUv = vReflectCoord.xy / max(vReflectCoord.w, 0.0001);
          rUv += rg * 0.015;
          vec3 reflCol = vec3(0.0);
          if (uHasReflection > 0.5 && rUv.x > 0.001 && rUv.x < 0.999 && rUv.y > 0.001 && rUv.y < 0.999) {
            reflCol = texture2D(tReflect, clamp(rUv, 0.001, 0.999)).rgb;
          } else {
            // Analytic sky reflection lookup by re-projecting reflected world ray (CPU-precomputed matrices)
            vec3 R = reflect(-Vw, Nw);
            R.y = abs(R.y);
            vec4 clipS = uProjSky * (uViewSky * vec4(R, 0.0));
            vec2 sUv = clamp(clipS.xy / max(clipS.w, 0.0001) * 0.5 + 0.5, 0.001, 0.999);
            reflCol = texture2D(tSky, sUv).rgb;
          }

          // Soft HDR shoulder on reflected disk so ripple bands retain golden detail instead of white-clipping
          reflCol = reflCol / (1.0 + reflCol * 0.45);

          // Deep silty river absorption + Fresnel reflection + razor sun/disk glint
          vec3 deepCol = gl_FragColor.rgb * 0.30;
          vec3 waterCol = mix(deepCol, reflCol * uWaterGlow * 0.78, clamp(fres * 1.10 + 0.24, 0.0, 0.96));
          vec3 Hs = normalize(normalize(uSunDirWorld) + Vw);
          float glint = pow(max(0.0, dot(Nw, Hs)), 520.0) * 2.4;
          waterCol += vec3(1.2, 0.78, 0.42) * glint;
          gl_FragColor.rgb = waterCol;

          if (uAtmoEnabled > 0.5) {
            vec3 camToP = vWaterWorld - cameraPosition;
            float dist = length(camToP);
            vec3 vDir = camToP / max(dist, 0.0001);
            float k = max(uFogHeightFalloff, 0.001);
            float y0 = max(cameraPosition.y - uFogBaseY, -10.0);
            float dy = camToP.y;
            float exp0 = exp(-k * y0);
            float integ = (abs(dy) > 0.05) ? exp0 * (1.0 - exp(-k * dy)) / (k * dy) * dist : exp0 * dist;
            float fogF = 1.0 - exp(-max(0.0, integ) * uFogDensity);
            float sunMu = max(0.0, dot(vDir, normalize(uSunDirWorld)));
            float mie = pow(sunMu, 7.0) * 0.85 + pow(sunMu, 2.0) * 0.20;
            vec3 fogCol = mix(uFogColorAway, uFogColorSun, clamp(mie, 0.0, 1.0));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, fogCol, clamp(fogF, 0.0, 0.96));
          }
        }`
      );
  };
  mat.customProgramCacheKey = () => 'kairos_water_v1';
  mat.userData.waterUniforms = uniforms;
  return mat;
}

// =============================================================================
// 4. Drifting Low-Lying River Mist Ribbons (Soft-Depth Additive/Alpha Sheets)
// =============================================================================
export function createRiverMistField({ count = 14, zMin = -80, zMax = 34 } = {}) {
  const group = new THREE.Group();
  const mats = [];
  for (let i = 0; i < count; i++) {
    const u = i / Math.max(1, count - 1);
    const z = zMin + (zMax - zMin) * u;
    const y = 0.9 + (i % 4) * 1.15;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0.0 },
        uSeed: { value: i * 13.71 },
        uOpacity: { value: 0.16 },
        uTint: { value: new THREE.Color(0.28, 0.22, 0.23) },
        uWarm: { value: new THREE.Color(0.72, 0.46, 0.30) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWp;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWp = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uSeed;
        uniform float uOpacity;
        uniform vec3 uTint;
        uniform vec3 uWarm;
        varying vec2 vUv;
        varying vec3 vWp;
        ${GLSL_NOISE}
        void main() {
          vec2 p = vUv * vec2(5.5, 1.8) + vec2(uSeed + uTime * 0.035, uSeed * 0.3);
          float n = kFbm2(p + kFbm2(p * 1.7 - uTime * 0.02));
          float edgeX = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float edgeY = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
          float a = smoothstep(0.32, 0.82, n) * edgeX * edgeY * uOpacity;
          vec3 V = normalize(vWp - cameraPosition);
          float sun = pow(max(0.0, dot(V, normalize(vec3(-0.04, 0.34, -0.94)))), 4.0);
          vec3 col = mix(uTint, uWarm, sun * 0.8);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    // Vertical billboard-ish curtain across canyon width
    const geo = new THREE.PlaneGeometry(110, 11, 1, 1);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, y + 3.5, z);
    m.renderOrder = 22 + i;
    m.frustumCulled = false;
    m.userData.isMist = true;
    group.add(m);
    mats.push(mat);
  }
  return {
    group,
    update(t, opacityMul = 1.0) {
      for (let i = 0; i < mats.length; i++) {
        mats[i].uniforms.uTime.value = t;
        mats[i].uniforms.uOpacity.value = (0.07 + 0.03 * Math.sin(i * 1.7)) * opacityMul;
      }
    },
  };
}
