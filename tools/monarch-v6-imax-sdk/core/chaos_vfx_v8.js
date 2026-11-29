/**
 * Monarch V8.0 Autonomous Ultra — Tabahi Chaos & Raymarched 3D Volumetric Disaster Engine!
 *
 * Eliminates fake 2D polka-dot `PointsMaterial` sprites forever!
 * Synthesizes production GPU volumetric physics from:
 *  - `achrefelouafi/WaterThreeJS/Clouds.js` (Box-slab intersection + 5-tap light optical depth + Wrenninge 3-octave multi-scatter)
 *  - `CK42BB/procedural-clouds-threejs` (Beer-Powder `1 - 0.6*exp(-d*10)` + Dual-lobe Henyey-Greenstein + IGN jitter)
 *  - Blackbody incandescence & curl-advected surging front for Pyroclastic Eruptions, Underwater Turbidity
 *    Mud-Avalanches, Haboob Dust Walls, Hydrothermal Black Smokers, Wildfires, and Blizzard Whiteouts!
 */
import * as THREE from 'three';

const CHAOS_PRESETS = {
  turbidity_mudslide: {
    litColor:    [0.44, 0.32, 0.18], // Sun-filtering silty ochre-brown crest
    shadowColor: [0.015, 0.022, 0.028], // Heavy dark anoxic slate-mud interior!
    glowColor:   [0.0,  0.0,  0.0],
    densityGain: 3.10,
    extinction:  2.10,
    billowFreq:  0.42,
    plumeMode:   0, // 0 = advancing gravity surge wall
    scrollVel:   [1.8, -0.45, 1.1],
  },
  pyroclastic_eruption: {
    litColor:    [0.36, 0.30, 0.27], // Sun-rimmed volcanic tephra ash exterior
    shadowColor: [0.012, 0.010, 0.012], // Pitch-heavy volcanic soot crease shadow!
    glowColor:   [7.50, 1.75, 0.16], // Blinding 1900K incandescent magma throat & Pyro crevices!
    densityGain: 3.45,
    extinction:  2.35,
    billowFreq:  0.46,
    plumeMode:   1, // 1 = rising conical-to-mushroom Plinian volcanic column!
    scrollVel:   [0.35, 2.15, 0.35],
  },
  haboob_dust_wall: {
    litColor:    [0.72, 0.44, 0.22],
    shadowColor: [0.08, 0.04, 0.02],
    glowColor:   [0.0,  0.0,  0.0],
    densityGain: 2.55,
    extinction:  1.75,
    billowFreq:  0.32,
    plumeMode:   0,
    scrollVel:   [2.2, 0.18, 0.9],
  },
  hydrothermal_black_smoker: {
    litColor:    [0.16, 0.20, 0.22],
    shadowColor: [0.006, 0.008, 0.012],
    glowColor:   [3.40, 0.72, 0.08],
    densityGain: 3.40,
    extinction:  2.45,
    billowFreq:  0.62,
    plumeMode:   1,
    scrollVel:   [0.2, 2.3, 0.2],
  },
  blizzard_whiteout: {
    litColor:    [0.82, 0.89, 0.96],
    shadowColor: [0.14, 0.20, 0.30],
    glowColor:   [0.0,  0.0,  0.0],
    densityGain: 1.75,
    extinction:  1.15,
    billowFreq:  0.30,
    plumeMode:   0,
    scrollVel:   [3.1, -0.35, 1.4],
  },
};

/**
 * Creates a Depth-Occluded Raymarched 3D Volumetric Chaos Plume / Surge Pass!
 * Plugs directly into `opticalPassV8.addPreOpticPass(chaosVol.preOpticPass)` so `.glb` boulders,
 * terrain ridges, and creatures physically slice INTO and EMERGE FROM thick self-shadowed 3D billows!
 */
export function createRaymarchedChaosVolumeV8(options = {}) {
  const preset = CHAOS_PRESETS[options.preset ?? 'turbidity_mudslide'] || CHAOS_PRESETS.turbidity_mudslide;

  const boxMin = (options.boxMin ?? new THREE.Vector3(-22, -4.0, -24)).clone();
  const boxMax = (options.boxMax ?? new THREE.Vector3( 22,  9.5,  16)).clone();
  const sunDir = (options.sunDir ?? new THREE.Vector3(0.32, 0.86, -0.38)).clone().normalize();
  const invProjView = new THREE.Matrix4();

  const uniforms = {
    tColor:       { value: null },
    tDepth:       { value: null },
    uInvProjView: { value: invProjView },
    uCamPos:      { value: new THREE.Vector3() },
    uBoxMin:      { value: boxMin },
    uBoxMax:      { value: boxMax },
    uFrontZ:      { value: options.initialFrontZ ?? 4.0 }, // Advancing surge nose along Z (or radial)!
    uSlopeDrop:   { value: options.slopeDrop ?? 0.18 },    // Downhill gravity hugging slope
    uTime:        { value: 0.0 },
    uSunDir:      { value: sunDir },
    uLitCol:      { value: new THREE.Vector3(...(options.litColor ?? preset.litColor)) },
    uShadowCol:   { value: new THREE.Vector3(...(options.shadowColor ?? preset.shadowColor)) },
    uGlowCol:     { value: new THREE.Vector3(...(options.glowColor ?? preset.glowColor)) },
    uDensityGain: { value: options.densityGain ?? preset.densityGain },
    uExtinction:  { value: options.extinction ?? preset.extinction },
    uBillowFreq:  { value: options.billowFreq ?? preset.billowFreq },
    uPlumeMode:   { value: options.plumeMode ?? preset.plumeMode ?? 0 },
    uScrollVel:   { value: new THREE.Vector3(...(options.scrollVel ?? preset.scrollVel)) },
    uEnabled:     { value: 1.0 },
  };

  const mat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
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
      uniform vec3 uBoxMin;
      uniform vec3 uBoxMax;
      uniform float uFrontZ;
      uniform float uSlopeDrop;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uLitCol;
      uniform vec3 uShadowCol;
      uniform vec3 uGlowCol;
      uniform float uDensityGain;
      uniform float uExtinction;
      uniform float uBillowFreq;
      uniform int uPlumeMode;
      uniform vec3 uScrollVel;
      uniform float uEnabled;
      varying vec2 vUv;

      // Fast 3D Value Noise + 4-Octave Billowy Turbulent FBM
      float hash31(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        vec3 u = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
        float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
        float nx00 = mix(n000, n100, u.x);
        float nx10 = mix(n010, n110, u.x);
        float nx01 = mix(n001, n101, u.x);
        float nx11 = mix(n011, n111, u.x);
        float nxy0 = mix(nx00, nx10, u.y);
        float nxy1 = mix(nx01, nx11, u.y);
        return mix(nxy0, nxy1, u.z);
      }

      float fbmBillow(vec3 p) {
        float sum = 0.0;
        float amp = 0.52;
        for (int i = 0; i < 4; i++) {
          float n = noise3(p);
          // Cauliflower / pyroclastic billow ridge fold: mix rounded puffs with turbulent creases
          float billow = 1.0 - abs(n * 2.0 - 1.0);
          sum += mix(n, billow * billow, 0.58) * amp;
          p = p * 2.07 + vec3(17.1, -9.4, 13.7);
          amp *= 0.48;
        }
        return sum;
      }

      // Evaluates surging 3D chaos cloud density at world position p
      float evalChaosDensity(vec3 p) {
        if (p.x < uBoxMin.x || p.x > uBoxMax.x ||
            p.y < uBoxMin.y || p.y > uBoxMax.y ||
            p.z < uBoxMin.z || p.z > uBoxMax.z) {
          return 0.0;
        }

        // Curl-like domain warp for rolling Kelvin-Helmholtz vortex head!
        vec3 q = p * uBillowFreq - uScrollVel * uTime;
        vec3 warp = vec3(
          noise3(q * 0.65 + vec3(3.1, 7.4, 1.9)),
          noise3(q * 0.65 + vec3(9.2, 2.6, 5.8)),
          noise3(q * 0.65 + vec3(4.7, 8.1, 6.3))
        ) - 0.5;
        float fbm = fbmBillow(q + warp * 1.65);

        if (uPlumeMode == 1) {
          // Rising Conical-to-Mushroom Plinian Volcanic Eruption / Hydrothermal Black Smoker Column!
          vec2 centerXZ = 0.5 * (uBoxMin.xz + uBoxMax.xz);
          float hNorm = clamp((p.y - uBoxMin.y) / max(0.5, uBoxMax.y - uBoxMin.y), 0.0, 1.0);
          // Narrow fiery throat at crater base -> expanding cauliflower column -> spreading anvil cap!
          float baseRadius = 1.65 + hNorm * 4.8 + smoothstep(0.58, 0.98, hNorm) * 4.2;
          float radDist = length(p.xz - centerXZ);
          float radMask = 1.0 - smoothstep(baseRadius * 0.48, baseRadius + (fbm - 0.42) * 3.8, radDist);
          float yFade = smoothstep(0.0, 0.06, hNorm) * (1.0 - smoothstep(0.80, 1.0, hNorm));
          float rawP = (fbm - 0.24) * 2.15 * radMask * yFade;
          return max(0.0, rawP) * uDensityGain;
        }

        // Mode 0: Advancing gravity-current avalanche / turbidity mudslide / haboob wall along +Z
        float lobeOffset = (fbm - 0.45) * 5.2 + sin(p.x * 0.28 + uTime * 0.7) * 1.6;
        float frontDist = (uFrontZ + lobeOffset) - p.z;
        float frontMask = smoothstep(-1.0, 3.4, frontDist);

        // Gravity-hugging ceiling height (thicker & taller behind the rolling head, hugging slope)
        float slopeBase = uBoxMin.y - (p.z - uBoxMin.z) * uSlopeDrop;
        float headBulge = exp(-pow(max(0.0, frontDist - 2.2) * 0.18, 2.0)) * 2.6;
        float localCeil = slopeBase + (uBoxMax.y - uBoxMin.y) * 0.58 + headBulge + (fbm - 0.4) * 4.2;
        float vertMask = smoothstep(slopeBase - 0.8, slopeBase + 0.9, p.y)
                       * (1.0 - smoothstep(localCeil - 2.0, localCeil + 1.2, p.y));

        float xFade = smoothstep(uBoxMin.x, uBoxMin.x + 3.2, p.x) * (1.0 - smoothstep(uBoxMax.x - 3.2, uBoxMax.x, p.x));
        float zBackFade = smoothstep(uBoxMin.z, uBoxMin.z + 2.8, p.z);

        float raw = (fbm - 0.27) * 1.95 * frontMask * vertMask * xFade * zBackFade;
        return max(0.0, raw) * uDensityGain;
      }

      vec2 intersectAABB(vec3 ro, vec3 rd, vec3 bMin, vec3 bMax) {
        vec3 invD = 1.0 / (rd + sign(rd) * 1e-6);
        vec3 t0 = (bMin - ro) * invD;
        vec3 t1 = (bMax - ro) * invD;
        vec3 tSmaller = min(t0, t1);
        vec3 tBigger  = max(t0, t1);
        float tNear = max(max(tSmaller.x, tSmaller.y), tSmaller.z);
        float tFar  = min(min(tBigger.x, tBigger.y), tBigger.z);
        return vec2(max(0.0, tNear), tFar);
      }

      vec3 reconstructWorldPos(vec2 uv, float rawDepth) {
        vec4 ndc = vec4(uv * 2.0 - 1.0, rawDepth * 2.0 - 1.0, 1.0);
        vec4 wp = uInvProjView * ndc;
        return wp.xyz / max(1e-6, wp.w);
      }

      float hgPhase(float cosTheta, float g) {
        float g2 = g * g;
        return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(0.05, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
      }

      void main() {
        vec3 bgCol = texture2D(tColor, vUv).rgb;
        if (uEnabled < 0.5) {
          gl_FragColor = vec4(bgCol, 1.0);
          return;
        }

        float rawD = texture2D(tDepth, vUv).r;
        vec3 farWp = reconstructWorldPos(vUv, min(rawD, 0.9994));
        vec3 rayVec = farWp - uCamPos;
        float solidDist = (rawD >= 0.9994) ? 260.0 : length(rayVec);
        vec3 rd = normalize(rayVec);

        vec2 hit = intersectAABB(uCamPos, rd, uBoxMin, uBoxMax);
        float tStart = hit.x;
        float tEnd = min(hit.y, solidDist);
        if (tEnd <= tStart + 0.01) {
          gl_FragColor = vec4(bgCol, 1.0);
          return;
        }

        // Interleaved Gradient Noise jitter eliminates volumetric wood-grain slicing!
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        const int STEPS = 36;
        float span = min(tEnd - tStart, 42.0);
        float dt = span / float(STEPS);

        vec3 sunN = normalize(uSunDir);
        float cosTheta = dot(rd, sunN);
        // Dual-lobe Henyey-Greenstein phase (forward silver-lining + soft backscatter)
        float phase = mix(hgPhase(cosTheta, 0.58), hgPhase(cosTheta, -0.26), 0.30) * 2.1 + 0.35;

        float transmittance = 1.0;
        vec3 scatteredLight = vec3(0.0);

        for (int i = 0; i < STEPS; i++) {
          if (transmittance < 0.015) break;
          float t = tStart + (float(i) + ign) * dt;
          vec3 p = uCamPos + rd * t;
          float dens = evalChaosDensity(p);

          if (dens > 0.004) {
            // 5-Tap Exponential Light March for Crisp Cauliflower Self-Shadowing!
            float lightTau = 0.0;
            const float d0 = 0.45;
            lightTau += evalChaosDensity(p + sunN * (0.5 * d0)) * 0.35;
            lightTau += evalChaosDensity(p + sunN * (1.5 * d0)) * 0.55;
            lightTau += evalChaosDensity(p + sunN * (3.2 * d0)) * 0.85;
            lightTau += evalChaosDensity(p + sunN * (6.0 * d0)) * 1.25;
            lightTau += evalChaosDensity(p + sunN * (10.5 * d0)) * 1.75;

            // Wrenninge / Schneider 3-Octave Multi-Scattering + Beer-Powder Dark-Crease Relief!
            float shadowMS = 0.58 * exp(-lightTau * 0.85)
                           + 0.28 * exp(-lightTau * 0.28)
                           + 0.14 * exp(-lightTau * 0.09);
            float powder = 1.0 - 0.55 * exp(-dens * 8.5);
            float directFactor = clamp(shadowMS * powder * phase, 0.0, 1.85);

            vec3 localColor = mix(uShadowCol, uLitCol * 1.45, clamp(directFactor, 0.0, 1.25));

            // Optional internal blackbody fire/magma incandescence in deepest hot turbulent cores!
            if (dot(uGlowCol, uGlowCol) > 0.001) {
              float hotCore = smoothstep(0.85, 2.2, dens) * exp(-max(0.0, p.y - uBoxMin.y) * 0.22);
              localColor += uGlowCol * hotCore * hotCore;
            }

            float stepTrans = exp(-dens * uExtinction * dt);
            // Analytical energy-conserving integration over step dt
            vec3 stepInteg = localColor * (1.0 - stepTrans);
            scatteredLight += transmittance * stepInteg;
            transmittance *= stepTrans;
          }
        }

        vec3 outCol = bgCol * transmittance + scatteredLight;
        gl_FragColor = vec4(outCol, 1.0);
      }
    `,
  });

  const volScene = new THREE.Scene();
  let volMesh = null;

  function preOpticPass({ renderer, inputTex, depthTex, outputRT, camera, postCam, quadGeo }) {
    if (uniforms.uEnabled.value < 0.5) return false;
    if (!volMesh) {
      volMesh = new THREE.Mesh(quadGeo, mat);
      volScene.add(volMesh);
    }
    invProjView.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert();
    uniforms.tColor.value = inputTex;
    uniforms.tDepth.value = depthTex;
    uniforms.uCamPos.value.copy(camera.position);
    renderer.setRenderTarget(outputRT);
    renderer.clear();
    renderer.render(volScene, postCam);
    return true;
  }

  function update(timeSec, frontZ, enabled = true) {
    uniforms.uTime.value = timeSec;
    if (typeof frontZ === 'number') uniforms.uFrontZ.value = frontZ;
    uniforms.uEnabled.value = enabled ? 1.0 : 0.0;
  }

  return { uniforms, preOpticPass, update };
}

/**
 * Scale-Safe Tumbling `.glb` Boulder & Clast Debris Avalanche System V8!
 *
 * CRITICAL ARCHITECTURAL GUARD:
 * Wraps each normalized `1.0m` `.glb` asset inside an outer `clastWrapper` so scaling the wrapper
 * (`clastWrapper.scale.setScalar(radiusMeters)`) MULTIPLIES with the inner normalized `.glb` transform
 * and can NEVER trigger the catastrophic `.scale.set()` unnormalized 90-meter boulder bug!
 */
export function createSafeDebrisAvalancheV8(scene, normalizedBoulderTemplate, options = {}) {
  const count = options.count ?? 18;
  const slopeFn = options.sampleFloorY ?? ((_x, z) => -1.5 - z * 0.12);
  const group = new THREE.Group();
  group.name = 'SafeDebrisAvalancheV8';
  scene.add(group);

  const clasts = [];
  for (let i = 0; i < count; i++) {
    const s1 = (i * 0.6180339887) % 1;
    const s2 = (i * 0.3819660113) % 1;
    const s3 = (i * 0.7548776662) % 1;

    // Outer scale wrapper preserves inner normalized `.glb` scale 100%!
    const wrapper = new THREE.Group();
    const innerClone = normalizedBoulderTemplate.clone(true);
    wrapper.add(innerClone);

    const sizeMeters = THREE.MathUtils.lerp(options.minSize ?? 0.22, options.maxSize ?? 0.95, s1 * s1);
    wrapper.scale.set(
      sizeMeters * (0.85 + 0.3 * s2),
      sizeMeters * (0.72 + 0.35 * s3),
      sizeMeters * (0.88 + 0.25 * s1)
    );
    group.add(wrapper);

    clasts.push({
      wrapper,
      sizeMeters,
      x0: (s2 - 0.5) * (options.spreadX ?? 14.0),
      zLag: s3 * (options.depthSpreadZ ?? 8.5),
      bounceFreq: 2.6 + s1 * 3.2,
      bounceAmp: 0.18 + s2 * 0.55,
      spinVel: new THREE.Vector3(3.2 + s1 * 4.5, (s2 - 0.5) * 3.0, (s3 - 0.5) * 3.5),
    });
  }

  function update(timeSec, frontZ, enabled = true) {
    group.visible = enabled;
    if (!enabled) return;
    for (const c of clasts) {
      const z = frontZ - c.zLag;
      const x = c.x0 + Math.sin(timeSec * 1.1 + c.zLag) * 0.45;
      const floorY = slopeFn(x, z);
      const hop = Math.abs(Math.sin(timeSec * c.bounceFreq + c.zLag * 2.1)) * c.bounceAmp;
      c.wrapper.position.set(x, floorY + c.sizeMeters * 0.42 + hop, z);
      c.wrapper.rotation.set(
        timeSec * c.spinVel.x + c.zLag,
        timeSec * c.spinVel.y,
        timeSec * c.spinVel.z
      );
    }
  }

  return { group, clasts, update };
}
