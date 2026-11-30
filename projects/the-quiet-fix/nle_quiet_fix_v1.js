import * as THREE from 'three';

/**
 * THE QUIET FIX — Original Slim NLE (V1)
 * Clean linear-light pipeline (no double sRGB conversion):
 *   scene (linear render target + depth) -> bright-extract bloom (1/3 res, H+V)
 *   -> ACES grade (DOF Vogel bokeh, CA dispersion, vignette, split-tone, grain) -> screen.
 * Zero transitions, zero loupe, zero boxes, zero HUD — single-shot master frames.
 * Input is LINEAR (input is NEVER re-squared); output is sRGB-encoded at the end.
 */
export function createQuietFixNle(renderer, width, height) {
  const makeSceneTarget = () => new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
  });
  const makeColorTarget = (w, h) => new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
  });

  const rtScene = makeSceneTarget();
  const bw = Math.max(64, Math.floor(width / 3));
  const bh = Math.max(64, Math.floor(height / 3));
  const rtBloomA = makeColorTarget(bw, bh);
  const rtBloomB = makeColorTarget(bw, bh);

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vertCommon = `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  // ---------------- bloom (linear in, linear out; low threshold for the void) ----------------
  const bloomHorizMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: rtScene.texture },
      uTexel: { value: new THREE.Vector2(1.0 / bw, 1.0 / bh) },
      uThreshold: { value: 0.085 },
      uKnee: { value: 0.5 },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform vec2 uTexel;
      uniform float uThreshold;
      uniform float uKnee;
      varying vec2 vUv;
      vec3 brightExtract(vec2 uv) {
        vec3 lin = texture2D(tInput, clamp(uv, 0.001, 0.999)).rgb;   // already linear
        float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
        float f = smoothstep(uThreshold, uThreshold + uKnee, lum);
        return lin * f;
      }
      void main() {
        float dx = uTexel.x * 2.35;
        vec3 acc = brightExtract(vUv) * 0.227027;
        acc += (brightExtract(vUv + vec2(dx * 1.4, 0.0)) + brightExtract(vUv - vec2(dx * 1.4, 0.0))) * 0.194594;
        acc += (brightExtract(vUv + vec2(dx * 3.2, 0.0)) + brightExtract(vUv - vec2(dx * 3.2, 0.0))) * 0.121621;
        acc += (brightExtract(vUv + vec2(dx * 5.4, 0.0)) + brightExtract(vUv - vec2(dx * 5.4, 0.0))) * 0.054054;
        acc += (brightExtract(vUv + vec2(dx * 8.0, 0.0)) + brightExtract(vUv - vec2(dx * 8.0, 0.0))) * 0.016216;
        gl_FragColor = vec4(clamp(acc, 0.0, 4.0), 1.0);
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
                texture2D(tInput, clamp(vUv - vec2(0.0, dy * 1.5), 0.001, 0.999)).rgb) * 0.22;
        acc += (texture2D(tInput, clamp(vUv + vec2(0.0, dy * 3.5), 0.001, 0.999)).rgb +
                texture2D(tInput, clamp(vUv - vec2(0.0, dy * 3.5), 0.001, 0.999)).rgb) * 0.10;
        acc += (texture2D(tInput, clamp(vUv + vec2(0.0, dy * 6.0), 0.001, 0.999)).rgb +
                texture2D(tInput, clamp(vUv - vec2(0.0, dy * 6.0), 0.001, 0.999)).rgb) * 0.04;
        gl_FragColor = vec4(acc, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  // ---------------- grade: DOF + CA + bloom add + ACES + Quiet-Fix split-tone + vignette + grain ----------------
  const gradeMat = new THREE.ShaderMaterial({
    uniforms: {
      tColor:       { value: rtScene.texture },
      tDepth:       { value: rtScene.depthTexture },
      tBloom:       { value: rtBloomB.texture },
      uRes:         { value: new THREE.Vector2(width, height) },
      uFocusDist:   { value: 8.0 },
      uDofRange:    { value: 80.0 },
      uMaxBlur:     { value: 0.0 },
      uNear:        { value: 0.08 },
      uFar:         { value: 120.0 },
      uBloomAmt:    { value: 0.42 },
      uExposure:    { value: 1.14 },
      uTime:        { value: 0.0 },
      uMotionVec:   { value: new THREE.Vector2(0.0, 0.0) },
      uAudioSub:    { value: 0.0 },
      uVigStrength: { value: 0.44 },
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
      uniform float uBloomAmt;
      uniform float uExposure;
      uniform float uTime;
      uniform vec2 uMotionVec;
      uniform float uAudioSub;
      uniform float uVigStrength;
      varying vec2 vUv;

      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
      }
      vec3 sampleLinear(vec2 uv) {
        return texture2D(tColor, clamp(uv, 0.001, 0.999)).rgb;   // linear, NO squaring
      }
      vec3 acesFilmic(vec3 x) {
        float a = 2.51; float b = 0.03; float c = 2.43; float d = 0.59; float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }
      vec3 sampleVogelBokeh(vec2 uv, vec2 radiusUv) {
        vec3 acc = sampleLinear(uv);
        float wSum = 1.0;
        for (int i = 1; i <= 12; i++) {
          float fi = float(i);
          float r = sqrt(fi / 12.0);
          float theta = fi * 2.39996323;
          vec2 off = vec2(cos(theta), sin(theta)) * r * radiusUv;
          float w = 1.0 - 0.25 * r;
          acc += sampleLinear(uv + off) * w;
          wSum += w;
        }
        return acc / wSum;
      }
      void main() {
        float rawD = texture2D(tDepth, vUv).r;
        float linD = linearizeDepth(rawD);
        float coc = clamp(abs(linD - uFocusDist) / max(0.25, uDofRange), 0.0, 1.0) * uMaxBlur;
        vec2 texel = 1.0 / uRes;

        vec3 col = (rawD < 0.9998 && coc > 0.16) ? sampleVogelBokeh(vUv, coc * texel) : sampleLinear(vUv);

        // peripheral chromatic dispersion (subtle, optical-glass not cartoon)
        vec2 fromCenter = vUv - 0.5;
        float edgeR2 = dot(fromCenter, fromCenter);
        if (edgeR2 > 0.055) {
          vec2 caShift = fromCenter * (edgeR2 * 1.35) * texel;
          col.r = mix(col.r, sampleLinear(vUv + caShift).r, 0.36);
          col.b = mix(col.b, sampleLinear(vUv - caShift).b, 0.36);
        }

        // 7-tap 180-degree shutter velocity blur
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

        // anamorphic-ish halo from the bloom chain (audio-coupled)
        vec3 bloom = texture2D(tBloom, vUv).rgb;
        col += bloom * vec3(1.04, 0.99, 1.05) * (uBloomAmt + uAudioSub * 0.22);

        col *= uExposure;

        // THE QUIET FIX split-tone: slate-blue shadows, neutral mids, warm bone highs
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 shTint = vec3(0.865, 0.935, 1.10);   // deep slate blue
        vec3 hiTint = vec3(1.055, 1.005, 0.875);  // warm bone / gold-proximate highs
        col *= mix(shTint, hiTint, clamp(luma * 1.25, 0.0, 1.0));

        // vignette (obsidian void grammar)
        col *= (1.0 - edgeR2 * uVigStrength);

        vec3 mapped = acesFilmic(col * 1.04);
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
  const sceneGrade = new THREE.Scene(); sceneGrade.add(new THREE.Mesh(quadGeo, gradeMat));

  function renderMasterFrame(world, camera, director, frame, hudOpts = {}) {
    const state = director.evaluateFrame(frame, hudOpts);
    const p = state.postParams || {};

    renderer.setRenderTarget(rtScene);
    renderer.clear();
    renderer.render(world.scene, camera);

    bloomHorizMat.uniforms.tInput.value = rtScene.texture;
    renderer.setRenderTarget(rtBloomA);
    renderer.clear();
    renderer.render(sceneB1, postCam);

    renderer.setRenderTarget(rtBloomB);
    renderer.clear();
    renderer.render(sceneB2, postCam);

    gradeMat.uniforms.tColor.value     = rtScene.texture;
    gradeMat.uniforms.tDepth.value     = rtScene.depthTexture;
    gradeMat.uniforms.tBloom.value     = rtBloomB.texture;
    gradeMat.uniforms.uFocusDist.value = hudOpts.coverMode ? 8.0 : (p.focusDist ?? 8.0);
    gradeMat.uniforms.uDofRange.value  = p.dofRange ?? 80.0;
    gradeMat.uniforms.uMaxBlur.value   = hudOpts.coverMode ? 0.0 : (p.maxBlur ?? 0.0);
    gradeMat.uniforms.uNear.value      = camera.near;
    gradeMat.uniforms.uFar.value       = camera.far;
    gradeMat.uniforms.uBloomAmt.value  = hudOpts.coverMode ? 0.48 : (p.bloomAmt ?? 0.42);
    gradeMat.uniforms.uExposure.value  = hudOpts.coverMode ? 1.26 : (p.exposure ?? 1.14);
    gradeMat.uniforms.uTime.value      = p.time ?? 0.0;
    gradeMat.uniforms.uAudioSub.value  = state.nle?.audioSub ?? 0.0;
    if (p.motionVec) gradeMat.uniforms.uMotionVec.value.copy(p.motionVec);
    else gradeMat.uniforms.uMotionVec.value.set(0, 0);

    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(sceneGrade, postCam);
    return state;
  }

  return { renderMasterFrame, rtScene };
}
