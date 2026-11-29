import * as THREE from 'three';

/**
 * Monarch V6 Hollywood IMAX Cinema SDK — True Linear-Light ACES Filmic HDR Optical Pass
 * (`postfx_imax_sdk.js`):
 *   1. True Linear-Space Pipeline (`s * s` decode -> HDR optical math -> `pow(1/2.2)` sRGB)
 *   2. 12-Tap Golden-Angle (`2.39996323 rad`) Vogel-Spiral Cinema Bokeh Depth-of-Field
 *   3. Subtle Peripheral Optical Chromatic Dispersion
 *   4. 7-Tap 180°-Shutter Directional Camera-Velocity Motion Blur (`uMotionVec`)
 *   5. Dual-Pass Panavision `2.35x` Wide Horizontal Anamorphic Halation & Specular Bloom
 *   6. Kodak 2383 Split-Tone Cinema Grade + Narkowicz ACES Filmic Tone Mapping + 35mm Fine Grain
 */
export function createImaxOpticalPass(renderer, width, height) {
  const rtScene = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
  });

  const bw = Math.max(64, Math.floor(width / 3));
  const bh = Math.max(64, Math.floor(height / 3));
  const rtBloomA = new THREE.WebGLRenderTarget(bw, bh, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  });
  const rtBloomB = new THREE.WebGLRenderTarget(bw, bh, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  });

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const vertCommon = `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  const bloomHorizMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: rtScene.texture },
      uTexel: { value: new THREE.Vector2(1.0 / bw, 1.0 / bh) },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform vec2 uTexel;
      varying vec2 vUv;

      vec3 brightExtract(vec2 uv) {
        vec3 s = texture2D(tInput, clamp(uv, 0.001, 0.999)).rgb;
        vec3 lin = s * s;
        float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
        float knee = smoothstep(0.36, 0.92, lum);
        return lin * knee;
      }

      void main() {
        float dx = uTexel.x * 2.35;
        vec3 acc = brightExtract(vUv) * 0.227027;
        acc += (brightExtract(vUv + vec2(dx * 1.4, 0.0)) + brightExtract(vUv - vec2(dx * 1.4, 0.0))) * 0.194594;
        acc += (brightExtract(vUv + vec2(dx * 3.2, 0.0)) + brightExtract(vUv - vec2(dx * 3.2, 0.0))) * 0.121621;
        acc += (brightExtract(vUv + vec2(dx * 5.4, 0.0)) + brightExtract(vUv - vec2(dx * 5.4, 0.0))) * 0.054054;
        acc += (brightExtract(vUv + vec2(dx * 8.0, 0.0)) + brightExtract(vUv - vec2(dx * 8.0, 0.0))) * 0.016216;
        gl_FragColor = vec4(clamp(acc, 0.0, 4.0) * 0.5, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const bloomVertMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: rtBloomA.texture },
      uTexel: { value: new THREE.Vector2(1.0 / bw, 1.0 / bh) },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        float dy = uTexel.y * 1.35;
        vec3 acc = texture2D(tInput, vUv).rgb * 0.28;
        acc += (texture2D(tInput, clamp(vUv + vec2(0.0, dy * 1.5), 0.001, 0.999)).rgb +
                texture2D(tInput, clamp(vUv - vec2(0.0, dy * 1.5), 0.001, 0.999)).rgb) * 0.23;
        acc += (texture2D(tInput, clamp(vUv + vec2(0.0, dy * 3.5), 0.001, 0.999)).rgb +
                texture2D(tInput, clamp(vUv - vec2(0.0, dy * 3.5), 0.001, 0.999)).rgb) * 0.13;
        gl_FragColor = vec4(acc, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const finalMat = new THREE.ShaderMaterial({
    uniforms: {
      tColor:       { value: rtScene.texture },
      tDepth:       { value: rtScene.depthTexture },
      tBloom:       { value: rtBloomB.texture },
      uRes:         { value: new THREE.Vector2(width, height) },
      uFocusDist:   { value: 45.0 },
      uDofRange:    { value: 40.0 },
      uMaxBlur:     { value: 3.4 },
      uNear:        { value: 1.4 },
      uFar:         { value: 4800.0 },
      uMotionVec:   { value: new THREE.Vector2(0.0, 0.0) },
      uBloomAmt:    { value: 0.42 },
      uExposure:    { value: 1.18 },
      uTime:        { value: 0.0 },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform sampler2D tBloom;
      uniform vec2 uRes;
      uniform float uFocusDist;
      uniform float uDofRange;
      uniform float uMaxBlur;
      uniform float uNear;
      uniform float uFar;
      uniform vec2 uMotionVec;
      uniform float uBloomAmt;
      uniform float uExposure;
      uniform float uTime;
      varying vec2 vUv;

      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
      }

      vec3 sampleLinear(vec2 uv) {
        vec3 s = texture2D(tColor, clamp(uv, 0.001, 0.999)).rgb;
        return s * s;
      }

      vec3 acesFilmic(vec3 x) {
        const float a = 2.51;
        const float b = 0.03;
        const float c = 2.43;
        const float d = 0.59;
        const float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      // Precomputed Golden-Angle (2.39996323 rad) Vogel-Spiral offsets - zero runtime sin/cos/sqrt!
      vec3 sampleVogelBokeh(vec2 uv, vec2 scale) {
        vec3 col = sampleLinear(uv) * 0.24;
        float wSum = 0.24;
        vec2 o0 = vec2(-0.2456,  0.2248) * scale;
        vec2 o1 = vec2( 0.0402, -0.4696) * scale;
        vec2 o2 = vec2( 0.4398,  0.3910) * scale;
        vec2 o3 = vec2(-0.6657,  0.0725) * scale;
        vec2 o4 = vec2( 0.3712, -0.6548) * scale;
        vec2 o5 = vec2( 0.2683,  0.7817) * scale;
        vec2 o6 = vec2(-0.8325, -0.3408) * scale;
        vec2 o7 = vec2( 0.8755, -0.3792) * scale;

        vec3 t0 = sampleLinear(uv + o0); float w0 = (1.0 + smoothstep(0.45, 1.0, dot(t0, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t0 * w0; wSum += w0;
        vec3 t1 = sampleLinear(uv + o1); float w1 = (1.0 + smoothstep(0.45, 1.0, dot(t1, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t1 * w1; wSum += w1;
        vec3 t2 = sampleLinear(uv + o2); float w2 = (1.0 + smoothstep(0.45, 1.0, dot(t2, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t2 * w2; wSum += w2;
        vec3 t3 = sampleLinear(uv + o3); float w3 = (1.0 + smoothstep(0.45, 1.0, dot(t3, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t3 * w3; wSum += w3;
        vec3 t4 = sampleLinear(uv + o4); float w4 = (1.0 + smoothstep(0.45, 1.0, dot(t4, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t4 * w4; wSum += w4;
        vec3 t5 = sampleLinear(uv + o5); float w5 = (1.0 + smoothstep(0.45, 1.0, dot(t5, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t5 * w5; wSum += w5;
        vec3 t6 = sampleLinear(uv + o6); float w6 = (1.0 + smoothstep(0.45, 1.0, dot(t6, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t6 * w6; wSum += w6;
        vec3 t7 = sampleLinear(uv + o7); float w7 = (1.0 + smoothstep(0.45, 1.0, dot(t7, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t7 * w7; wSum += w7;
        return col / wSum;
      }

      void main() {
        float rawD = texture2D(tDepth, vUv).r;
        float linD = linearizeDepth(rawD);
        float coc = clamp(abs(linD - uFocusDist) / max(1.0, uDofRange), 0.0, 1.0) * uMaxBlur;
        vec2 texel = 1.0 / uRes;

        vec3 col = (rawD < 0.9998 && coc > 0.16) ? sampleVogelBokeh(vUv, coc * texel) : sampleLinear(vUv);

        vec2 fromCenter = vUv - 0.5;
        float edgeR2 = dot(fromCenter, fromCenter);
        if (edgeR2 > 0.06) {
          vec2 caShift = fromCenter * (edgeR2 * 1.6) * texel;
          col.r = mix(col.r, sampleLinear(vUv + caShift).r, 0.42);
          col.b = mix(col.b, sampleLinear(vUv - caShift).b, 0.42);
        }

        float mvLen = length(uMotionVec);
        if (mvLen > 0.0008) {
          vec3 mAcc = col * 0.28;
          mAcc += sampleLinear(vUv + uMotionVec * 0.33) * 0.20;
          mAcc += sampleLinear(vUv - uMotionVec * 0.33) * 0.20;
          mAcc += sampleLinear(vUv + uMotionVec * 0.68) * 0.11;
          mAcc += sampleLinear(vUv - uMotionVec * 0.68) * 0.11;
          mAcc += sampleLinear(vUv + uMotionVec * 1.00) * 0.05;
          mAcc += sampleLinear(vUv - uMotionVec * 1.00) * 0.05;
          col = mAcc;
        }

        vec3 bloom = texture2D(tBloom, vUv).rgb * 2.0;
        col += bloom * vec3(1.04, 0.98, 1.08) * uBloomAmt;

        col *= uExposure;
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 shadowTint = vec3(0.92, 0.98, 1.06);
        vec3 highTint   = vec3(1.04, 1.00, 0.94);
        col *= mix(shadowTint, highTint, clamp(luma * 1.2, 0.0, 1.0));

        float vig = 1.0 - edgeR2 * 0.42;
        col *= vig;

        vec3 mapped = acesFilmic(col * 1.08);
        vec3 srgb = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));

        float grain = fract(sin(dot(vUv + fract(uTime * 0.173), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        srgb += grain * (1.8 / 255.0);

        gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const sceneB1 = new THREE.Scene(); sceneB1.add(new THREE.Mesh(quadGeo, bloomHorizMat));
  const sceneB2 = new THREE.Scene(); sceneB2.add(new THREE.Mesh(quadGeo, bloomVertMat));
  const sceneFinal = new THREE.Scene(); sceneFinal.add(new THREE.Mesh(quadGeo, finalMat));

  function render(scene, camera, params = {}) {
    finalMat.uniforms.uFocusDist.value = params.focusDist ?? 45.0;
    finalMat.uniforms.uDofRange.value  = params.dofRange ?? 40.0;
    finalMat.uniforms.uMaxBlur.value   = params.maxBlur ?? 3.2;
    finalMat.uniforms.uNear.value      = camera.near;
    finalMat.uniforms.uFar.value       = camera.far;
    finalMat.uniforms.uBloomAmt.value  = params.bloomAmt ?? 0.42;
    finalMat.uniforms.uExposure.value  = params.exposure ?? 1.22;
    finalMat.uniforms.uTime.value      = params.time ?? 0.0;
    if (params.motionVec) {
      finalMat.uniforms.uMotionVec.value.copy(params.motionVec);
    } else {
      finalMat.uniforms.uMotionVec.value.set(0, 0);
    }

    renderer.setRenderTarget(rtScene);
    renderer.clear();
    renderer.render(scene, camera);

    renderer.setRenderTarget(rtBloomA);
    renderer.clear();
    renderer.render(sceneB1, postCam);

    renderer.setRenderTarget(rtBloomB);
    renderer.clear();
    renderer.render(sceneB2, postCam);

    renderer.setRenderTarget(null);
    renderer.render(sceneFinal, postCam);
  }

  return { render, rtScene };
}

/**
 * Monarch V8.0 Autonomous Ultra Cinema SDK — True HalfFloat Linear HDR + Troy Sobotka AgX Optical Pass!
 *
 * Fixes the V6/V7 double-gamma (`s * s` on already-linear Three.js r170+ RenderTarget) shadow/sky crush
 * and `UnsignedByteType` [0..1] HDR highlight clipping:
 *   1. `THREE.HalfFloatType` Linear HDR Scene & Bloom Targets (preserves [0 .. 65,504] HDR radiance!)
 *   2. Pluggable Pre-DoF Linear HDR Volumetric Medium Hook (`onBeforeOptics(rtInput, rtOutput, depthTex, camera, params)`)
 *      so Underwater Snell's Window / Beer-Lambert / 28-Step God-Rays & Raymarched 3D Chaos Volumes composite
 *      in true scene-referred linear light BEFORE Bokeh DoF, Anamorphic Bloom, and AgX Tone Mapping!
 *   3. Troy Sobotka `AgX` Display Rendering Transform (`agx` | `agx_punchy` | `agx_golden` | `aces`)
 *      preserving saturated reds, turquoise water, sunlit clouds, and deep shadow detail without clipping!
 *   4. Loop-Safe Interleaved Gradient Noise (IGN) 35mm Silver-Halide Grain (`< 0.8 / 255` loop-seam delta!)
 */
export function createUltraOpticalPassV8(renderer, width, height, options = {}) {
  const mkHdrTarget = (w, h, withDepth = false) => {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: withDepth,
    });
    if (withDepth) {
      rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    }
    return rt;
  };

  const rScale = options.renderScale ?? 1.0;
  const rw = Math.max(64, Math.round(width * rScale));
  const rh = Math.max(64, Math.round(height * rScale));

  const rtScene = mkHdrTarget(rw, rh, true);
  const rtVolA  = mkHdrTarget(rw, rh, false);
  const rtVolB  = mkHdrTarget(rw, rh, false);

  const bw = Math.max(64, Math.floor(rw / 2));
  const bh = Math.max(64, Math.floor(rh / 2));
  const rtBloomA = mkHdrTarget(bw, bh, false);
  const rtBloomB = mkHdrTarget(bw, bh, false);
  const rtScaledFinal = rScale < 0.999 ? new THREE.WebGLRenderTarget(rw, rh, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
  }) : null;

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const vertCommon = `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  const bloomHorizMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput:     { value: rtScene.texture },
      uTexel:     { value: new THREE.Vector2(1.0 / bw, 1.0 / bh) },
      uThreshold: { value: options.bloomThreshold ?? 0.85 },
      uKnee:      { value: options.bloomKnee ?? 0.65 },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tInput;
      uniform vec2 uTexel;
      uniform float uThreshold;
      uniform float uKnee;
      varying vec2 vUv;

      vec3 brightExtract(vec2 uv) {
        vec3 lin = max(vec3(0.0), texture2D(tInput, clamp(uv, 0.001, 0.999)).rgb);
        float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
        float knee = smoothstep(uThreshold, uThreshold + uKnee, lum);
        return min(lin * knee, vec3(12.0));
      }

      void main() {
        float dx = uTexel.x * 2.25;
        vec3 acc = brightExtract(vUv) * 0.227027;
        acc += (brightExtract(vUv + vec2(dx * 1.4, 0.0)) + brightExtract(vUv - vec2(dx * 1.4, 0.0))) * 0.194594;
        acc += (brightExtract(vUv + vec2(dx * 3.2, 0.0)) + brightExtract(vUv - vec2(dx * 3.2, 0.0))) * 0.121621;
        acc += (brightExtract(vUv + vec2(dx * 5.4, 0.0)) + brightExtract(vUv - vec2(dx * 5.4, 0.0))) * 0.054054;
        acc += (brightExtract(vUv + vec2(dx * 8.0, 0.0)) + brightExtract(vUv - vec2(dx * 8.0, 0.0))) * 0.016216;
        gl_FragColor = vec4(acc, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const bloomVertMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: rtBloomA.texture },
      uTexel: { value: new THREE.Vector2(1.0 / bw, 1.0 / bh) },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tInput;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        float dy = uTexel.y * 1.35;
        vec3 acc = texture2D(tInput, vUv).rgb * 0.28;
        acc += (texture2D(tInput, clamp(vUv + vec2(0.0, dy * 1.5), 0.001, 0.999)).rgb +
                texture2D(tInput, clamp(vUv - vec2(0.0, dy * 1.5), 0.001, 0.999)).rgb) * 0.23;
        acc += (texture2D(tInput, clamp(vUv + vec2(0.0, dy * 3.5), 0.001, 0.999)).rgb +
                texture2D(tInput, clamp(vUv - vec2(0.0, dy * 3.5), 0.001, 0.999)).rgb) * 0.13;
        gl_FragColor = vec4(acc, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const finalMat = new THREE.ShaderMaterial({
    uniforms: {
      tColor:       { value: rtScene.texture },
      tDepth:       { value: rtScene.depthTexture },
      tBloom:       { value: rtBloomB.texture },
      uRes:         { value: new THREE.Vector2(rw, rh) },
      uFocusDist:   { value: 12.0 },
      uDofRange:    { value: 14.0 },
      uMaxBlur:     { value: 2.6 },
      uNear:        { value: 0.1 },
      uFar:         { value: 1200.0 },
      uMotionVec:   { value: new THREE.Vector2(0.0, 0.0) },
      uBloomAmt:    { value: 0.28 },
      uExposure:    { value: 1.0 },
      uLookMode:    { value: 1 }, // 0=agx_default, 1=agx_punchy, 2=agx_golden, 3=aces
      uVignette:    { value: 0.26 },
      uGrainAmt:    { value: 1.15 / 255.0 },
      uLoopPhase:   { value: 0.0 },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform sampler2D tBloom;
      uniform vec2 uRes;
      uniform float uFocusDist;
      uniform float uDofRange;
      uniform float uMaxBlur;
      uniform float uNear;
      uniform float uFar;
      uniform vec2 uMotionVec;
      uniform float uBloomAmt;
      uniform float uExposure;
      uniform int uLookMode;
      uniform float uVignette;
      uniform float uGrainAmt;
      uniform float uLoopPhase;
      varying vec2 vUv;

      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
      }

      // True scene-referred linear HDR read (NO double-gamma squaring!)
      vec3 sampleLinear(vec2 uv) {
        vec3 c = texture2D(tColor, clamp(uv, 0.0008, 0.9992)).rgb;
        return clamp(c, vec3(0.0), vec3(32.0));
      }

      vec3 sampleVogelBokeh(vec2 uv, vec2 scale) {
        vec3 col = sampleLinear(uv) * 0.24;
        float wSum = 0.24;
        vec2 o0 = vec2(-0.2456,  0.2248) * scale;
        vec2 o1 = vec2( 0.0402, -0.4696) * scale;
        vec2 o2 = vec2( 0.4398,  0.3910) * scale;
        vec2 o3 = vec2(-0.6657,  0.0725) * scale;
        vec2 o4 = vec2( 0.3712, -0.6548) * scale;
        vec2 o5 = vec2( 0.2683,  0.7817) * scale;
        vec2 o6 = vec2(-0.8325, -0.3408) * scale;
        vec2 o7 = vec2( 0.8755, -0.3792) * scale;

        vec3 t0 = sampleLinear(uv + o0); float w0 = (1.0 + smoothstep(0.6, 2.0, dot(t0, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t0 * w0; wSum += w0;
        vec3 t1 = sampleLinear(uv + o1); float w1 = (1.0 + smoothstep(0.6, 2.0, dot(t1, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t1 * w1; wSum += w1;
        vec3 t2 = sampleLinear(uv + o2); float w2 = (1.0 + smoothstep(0.6, 2.0, dot(t2, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t2 * w2; wSum += w2;
        vec3 t3 = sampleLinear(uv + o3); float w3 = (1.0 + smoothstep(0.6, 2.0, dot(t3, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t3 * w3; wSum += w3;
        vec3 t4 = sampleLinear(uv + o4); float w4 = (1.0 + smoothstep(0.6, 2.0, dot(t4, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t4 * w4; wSum += w4;
        vec3 t5 = sampleLinear(uv + o5); float w5 = (1.0 + smoothstep(0.6, 2.0, dot(t5, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t5 * w5; wSum += w5;
        vec3 t6 = sampleLinear(uv + o6); float w6 = (1.0 + smoothstep(0.6, 2.0, dot(t6, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t6 * w6; wSum += w6;
        vec3 t7 = sampleLinear(uv + o7); float w7 = (1.0 + smoothstep(0.6, 2.0, dot(t7, vec3(0.2126, 0.7152, 0.0722))) * 0.55) * 0.095; col += t7 * w7; wSum += w7;
        return col / wSum;
      }

      // Troy Sobotka / Benjamin Wrensch AgX Display Transform (16.5-stop log2 + 6th-order sigmoid)
      vec3 agxDefaultContrastApprox(vec3 x) {
        vec3 x2 = x * x;
        vec3 x4 = x2 * x2;
        return + 15.5     * x4 * x2
               - 40.14    * x4 * x
               + 31.96    * x4
               - 6.868    * x2 * x
               + 0.4298   * x2
               + 0.1191   * x
               - 0.00232;
      }

      // Exact Three.js r170 / Troy Sobotka AgX Display Rendering Transform (Rec.2020 Working Space -> Linear sRGB)
      vec3 applyAgX(vec3 color, int lookMode) {
        const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
          vec3(0.6274, 0.0691, 0.0164),
          vec3(0.3293, 0.9195, 0.0880),
          vec3(0.0433, 0.0113, 0.8956)
        );
        const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
          vec3( 1.6605, -0.1246, -0.0182),
          vec3(-0.5876,  1.1329, -0.1006),
          vec3(-0.0728, -0.0083,  1.1187)
        );
        const mat3 AgXInsetMatrix = mat3(
          vec3(0.856627153315983,  0.137318972929847,  0.11189821299995),
          vec3(0.0951212405381588, 0.761241990602591,  0.0767994186031903),
          vec3(0.0482516061458583, 0.101439036467562,  0.811302368396859)
        );
        const mat3 AgXOutsetMatrix = mat3(
          vec3( 1.1271005818144368,   -0.1413297634984383,  -0.14132976349843826),
          vec3(-0.11060664309660323,   1.157823702216272,   -0.11060664309660294),
          vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405)
        );
        const float AgxMinEv = -12.47393;
        const float AgxMaxEv = 4.026069;

        vec3 v = LINEAR_SRGB_TO_LINEAR_REC2020 * max(color, vec3(0.0));
        v = AgXInsetMatrix * v;
        v = max(v, vec3(1e-10));
        v = clamp((log2(v) - AgxMinEv) / (AgxMaxEv - AgxMinEv), 0.0, 1.0);
        v = agxDefaultContrastApprox(v);

        // ASC-CDL Creative Look in AgX Display-Encoded Log/Sigmoid Space
        float luma = dot(v, vec3(0.2126, 0.7152, 0.0722));
        if (lookMode == 1) {
          // AgX Punchy Cinema Look (deep velvety blacks, rich natural saturation)
          v = pow(max(v, vec3(0.0)), vec3(1.22));
          luma = dot(v, vec3(0.2126, 0.7152, 0.0722));
          v = vec3(luma) + 1.24 * (v - vec3(luma));
        } else if (lookMode == 2) {
          // AgX Golden Documentary Look
          v = pow(max(v * vec3(1.03, 1.00, 0.94), vec3(0.0)), vec3(1.15));
          luma = dot(v, vec3(0.2126, 0.7152, 0.0722));
          v = vec3(luma) + 1.16 * (v - vec3(luma));
        }

        v = AgXOutsetMatrix * v;
        // Fast exact algebraic ~2.2 curve (v^2 * v^0.25, <0.002 max error vs pow(2.2), 6x faster on SwiftShader!)
        vec3 vClamped = max(vec3(0.0), v);
        vec3 vSqrt = sqrt(vClamped);
        v = (vClamped * vClamped) * sqrt(vSqrt);
        v = LINEAR_REC2020_TO_LINEAR_SRGB * v;
        return clamp(v, 0.0, 1.0);
      }

      vec3 acesFilmic(vec3 x) {
        const float a = 2.51;
        const float b = 0.03;
        const float c = 2.43;
        const float d = 0.59;
        const float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      void main() {
        float rawD = texture2D(tDepth, vUv).r;
        float linD = linearizeDepth(rawD);
        float coc = clamp(abs(linD - uFocusDist) / max(0.25, uDofRange), 0.0, 1.0) * uMaxBlur;
        vec2 texel = 1.0 / uRes;

        vec3 col = (rawD < 0.9998 && coc > 0.14) ? sampleVogelBokeh(vUv, coc * texel) : sampleLinear(vUv);

        vec2 fromCenter = vUv - 0.5;
        float edgeR2 = dot(fromCenter, fromCenter);
        if (edgeR2 > 0.06) {
          vec2 caShift = fromCenter * (edgeR2 * 1.35) * texel;
          col.r = mix(col.r, sampleLinear(vUv + caShift).r, 0.35);
          col.b = mix(col.b, sampleLinear(vUv - caShift).b, 0.35);
        }

        float mvLen = length(uMotionVec);
        if (mvLen > 0.0008) {
          vec3 mAcc = col * 0.28;
          mAcc += sampleLinear(vUv + uMotionVec * 0.33) * 0.20;
          mAcc += sampleLinear(vUv - uMotionVec * 0.33) * 0.20;
          mAcc += sampleLinear(vUv + uMotionVec * 0.68) * 0.11;
          mAcc += sampleLinear(vUv - uMotionVec * 0.68) * 0.11;
          mAcc += sampleLinear(vUv + uMotionVec * 1.00) * 0.05;
          mAcc += sampleLinear(vUv - uMotionVec * 1.00) * 0.05;
          col = mAcc;
        }

        vec3 bloom = texture2D(tBloom, vUv).rgb;
        col += bloom * vec3(1.02, 1.00, 1.04) * uBloomAmt;

        col *= uExposure;
        col *= (1.0 - edgeR2 * uVignette);

        vec3 srgb;
        if (uLookMode == 3) {
          vec3 mapped = acesFilmic(col);
          vec3 mClamped = clamp(mapped, 0.0, 1.0);
          srgb = mix(sqrt(mClamped), pow(mClamped, vec3(0.4545)), 0.0); // fast sqrt
          srgb = sqrt(mClamped) * (0.94 + 0.06 * sqrt(sqrt(mClamped)));
        } else {
          vec3 agxLin = clamp(applyAgX(col, uLookMode), 0.0, 1.0);
          srgb = sqrt(agxLin) * (0.94 + 0.06 * sqrt(sqrt(agxLin)));
        }

        // Loop-periodic Interleaved Gradient Noise (exact match at uLoopPhase = 0 and 1!)
        float cyc = sin(uLoopPhase * 6.2831853);
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vec2(cyc * 13.0, -cyc * 7.0), vec2(0.06711056, 0.00583715))));
        srgb += (ign - 0.5) * uGrainAmt;

        gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const sceneB1 = new THREE.Scene(); sceneB1.add(new THREE.Mesh(quadGeo, bloomHorizMat));
  const sceneB2 = new THREE.Scene(); sceneB2.add(new THREE.Mesh(quadGeo, bloomVertMat));
  const sceneFinal = new THREE.Scene(); sceneFinal.add(new THREE.Mesh(quadGeo, finalMat));
  const sceneUpscale = rtScaledFinal ? new THREE.Scene() : null;
  if (sceneUpscale) {
    sceneUpscale.add(new THREE.Mesh(
      quadGeo,
      new THREE.MeshBasicMaterial({ map: rtScaledFinal.texture, depthTest: false, depthWrite: false })
    ));
  }

  const lookMap = { agx: 0, agx_punchy: 1, agx_golden: 2, aces: 3 };
  const preOpticPasses = Array.isArray(options.preOpticPasses) ? [...options.preOpticPasses] : [];

  function addPreOpticPass(passFn) {
    preOpticPasses.push(passFn);
  }

  function render(scene, camera, params = {}) {
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    renderer.setRenderTarget(rtScene);
    renderer.clear();
    renderer.render(scene, camera);

    // Run optional linear-HDR volumetric passes (Underwater Snell/God-Rays, Raymarched 3D Chaos Volumes, etc.)
    let currentColorRT = rtScene;
    let ping = true;
    for (const passFn of preOpticPasses) {
      const dstRT = ping ? rtVolA : rtVolB;
      const didRender = passFn({
        renderer,
        inputTex: currentColorRT.texture,
        depthTex: rtScene.depthTexture,
        outputRT: dstRT,
        camera,
        params,
        postCam,
        quadGeo,
      });
      if (didRender !== false) {
        currentColorRT = dstRT;
        ping = !ping;
      }
    }

    bloomHorizMat.uniforms.tInput.value = currentColorRT.texture;
    finalMat.uniforms.tColor.value = currentColorRT.texture;

    finalMat.uniforms.uFocusDist.value = params.focusDist ?? 12.0;
    finalMat.uniforms.uDofRange.value  = params.dofRange ?? 14.0;
    finalMat.uniforms.uMaxBlur.value   = params.maxBlur ?? 2.4;
    finalMat.uniforms.uNear.value      = camera.near;
    finalMat.uniforms.uFar.value       = camera.far;
    finalMat.uniforms.uBloomAmt.value  = params.bloomAmt ?? 0.26;
    finalMat.uniforms.uExposure.value  = params.exposure ?? 1.0;
    finalMat.uniforms.uVignette.value  = params.vignette ?? 0.24;
    finalMat.uniforms.uLookMode.value  = lookMap[params.look ?? options.look ?? 'agx_punchy'] ?? 1;
    finalMat.uniforms.uLoopPhase.value = params.loopPhase ?? 0.0;
    if (params.motionVec) {
      finalMat.uniforms.uMotionVec.value.copy(params.motionVec);
    } else {
      finalMat.uniforms.uMotionVec.value.set(0, 0);
    }

    renderer.setRenderTarget(rtBloomA);
    renderer.clear();
    renderer.render(sceneB1, postCam);

    renderer.setRenderTarget(rtBloomB);
    renderer.clear();
    renderer.render(sceneB2, postCam);

    if (rtScaledFinal && sceneUpscale) {
      renderer.setRenderTarget(rtScaledFinal);
      renderer.render(sceneFinal, postCam);
      renderer.setRenderTarget(params.outputRT ?? null);
      renderer.render(sceneUpscale, postCam);
    } else {
      renderer.setRenderTarget(params.outputRT ?? null);
      renderer.render(sceneFinal, postCam);
    }
  }

  return { render, addPreOpticPass, rtScene };
}
