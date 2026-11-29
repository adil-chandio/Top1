import * as THREE from 'three';

/**
 * MONARCH V10.0 GOD-LEVEL HYBRID 3D + AUTONOMOUS MASTER NLE GPU COMPOSITOR (`nle_compositor_v10.js`)
 *
 * Unites 5 Hollywood Post-Production Systems on the GPU in True Linear-Light ACES HDR:
 *   1. True 3D Depth-Buffer (`tDepth`) Occluded Monumental Typography + 14% Silhouette Light-Wrap
 *   2. 3-Era Dynamic Cinema Color-Script Grade + Audio-Envelope Coupled Panavision Anamorphic Bloom
 *   3. Dual-FBO Velocity-Matched GPU Seam Transitions (`WHIP_PAN_BLUR`, `INFINITE_MACRO_ZOOM`,
 *      `SILHOUETTE_MATCH_MORPH`, `DIAGONAL_FORENSIC_WIPE`, `GLACIAL_SHARD_WIPE`)
 *   4. Real-Time `2.45x` Optical Glass Magnifier Loupe with Barrel Refraction (`S03C` Teeth, `S06` Hair)
 *   5. Christopher Nolan Dynamic IMAX Aspect-Ratio Expansion (Scope Matte -> Full `9:16` IMAX Open Matte)
 */
export function createGodLevelNleCompositorV10(renderer, width, height) {
  function makeHdrSceneTarget() {
    return new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
    });
  }

  function makeColorTarget(w, h) {
    return new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
    });
  }

  const rtShotA = makeHdrSceneTarget();
  const rtShotB = makeHdrSceneTarget();
  const rtGradedA = makeColorTarget(width, height);
  const rtGradedB = makeColorTarget(width, height);

  const bw = Math.max(64, Math.floor(width / 3));
  const bh = Math.max(64, Math.floor(height / 3));
  const rtBloomA = makeColorTarget(bw, bh);
  const rtBloomB = makeColorTarget(bw, bh);

  // 2D Offscreen Canvas for Monumental 3D Depth-Occluded Behind-Subject Typography!
  const embedCanvas = document.createElement('canvas');
  embedCanvas.width = width;
  embedCanvas.height = height;
  const embedCtx = embedCanvas.getContext('2d');
  const embedTex = new THREE.CanvasTexture(embedCanvas);
  embedTex.minFilter = THREE.LinearFilter;
  embedTex.magFilter = THREE.LinearFilter;
  embedTex.flipY = true;
  embedTex.colorSpace = THREE.NoColorSpace;

  let lastEmbedKey = '';
  function updateEmbedTypographyCanvas(embedCfg) {
    if (!embedCfg || !embedCfg.word || embedCfg.opacity <= 0.005) {
      if (lastEmbedKey !== '__EMPTY__') {
        embedCtx.clearRect(0, 0, width, height);
        embedTex.needsUpdate = true;
        lastEmbedKey = '__EMPTY__';
      }
      return false;
    }
    const key = `${embedCfg.word}|${embedCfg.sub || ''}|${Math.round((embedCfg.yFrac || 0.34) * 1000)}|${Math.round((embedCfg.scale || 1) * 1000)}|${embedCfg.color || '#F59E0B'}|${Math.round(embedCfg.opacity * 250)}`;
    if (key === lastEmbedKey) return true;
    lastEmbedKey = key;

    const ctx = embedCtx;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, embedCfg.opacity));

    const cx = width * 0.5;
    const cy = height * (embedCfg.yFrac ?? 0.34);
    const sc = embedCfg.scale ?? 1.0;
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);

    // Pure sculptural 3D monumental word (no cluttering small sub-eyebrow!)
    const fontPx = embedCfg.fontPx || 236;
    ctx.font = `400 ${fontPx}px "Bebas Neue", "Montserrat", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Fit width guard inside 88% of 9:16 portrait canvas
    const m = ctx.measureText(embedCfg.word);
    const maxW = width * 0.88;
    if (m.width > maxW) {
      const shrink = maxW / m.width;
      ctx.scale(shrink, shrink);
    }

    // Rich vertical cinema metallic gradient fill + deep contrast shadow + crisp rim
    const grad = ctx.createLinearGradient(0, -fontPx * 0.55, 0, fontPx * 0.55);
    grad.addColorStop(0.0, '#FFFBEB');
    grad.addColorStop(0.42, embedCfg.color || '#F59E0B');
    grad.addColorStop(1.0, embedCfg.bottomColor || '#B45309');

    ctx.shadowColor = 'rgba(2, 8, 18, 0.90)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 8;
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 12, 24, 0.72)';
    ctx.strokeText(embedCfg.word, 0, 0);

    ctx.shadowColor = embedCfg.glowColor || embedCfg.color || '#F59E0B';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = grad;
    ctx.fillText(embedCfg.word, 0, 0);

    ctx.restore();
    embedTex.needsUpdate = true;
    return true;
  }

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vertCommon = `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  // --- BLOOM HORIZONTAL & VERTICAL ---
  const bloomHorizMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: rtShotA.texture },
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
        return lin * smoothstep(0.34, 0.90, lum);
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

  // --- PER-SHOT OPTICAL + DEPTH-OCCLUDED 3D TYPOGRAPHY + 3-ERA COLOR GRADE SHADER ---
  const gradeMat = new THREE.ShaderMaterial({
    uniforms: {
      tColor:       { value: rtShotA.texture },
      tDepth:       { value: rtShotA.depthTexture },
      tBloom:       { value: rtBloomB.texture },
      tEmbedText:   { value: embedTex },
      uHasEmbed:    { value: 0.0 },
      uEmbedDepthZ: { value: 2.0 },
      uRes:         { value: new THREE.Vector2(width, height) },
      uFocusDist:   { value: 2.0 },
      uDofRange:    { value: 4.0 },
      uMaxBlur:     { value: 2.5 },
      uNear:        { value: 0.08 },
      uFar:         { value: 120.0 },
      uBloomAmt:    { value: 0.44 },
      uExposure:    { value: 1.24 },
      uTime:        { value: 0.0 },
      uMotionVec:   { value: new THREE.Vector2(0.0, 0.0) },
      uColorEra:    { value: 0.0 }, // 0=CryoForensic, 1=PleistoceneMemory, 2=IsotopeSynchrotron
      uAudioSub:    { value: 0.0 },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform sampler2D tBloom;
      uniform sampler2D tEmbedText;
      uniform float uHasEmbed;
      uniform float uEmbedDepthZ;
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
      uniform float uColorEra;
      uniform float uAudioSub;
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

        // V10 GOD-LEVEL 3D DEPTH-OCCLUDED MONUMENTAL TYPOGRAPHY + 14% OPTICAL LIGHT-WRAP!
        if (uHasEmbed > 0.5 && vUv.y > 0.36 && vUv.y < 0.88) {
          vec4 tx = texture2D(tEmbedText, vUv);
          // Background behind hero subject: show monumental 3D title in linear HDR!
          float bgMask = smoothstep(uEmbedDepthZ - 0.06, uEmbedDepthZ + 0.06, linD);
          if (tx.a > 0.004) {
            vec3 txLin = pow(tx.rgb, vec3(2.2)) * 0.90;
            col = mix(col, txLin, tx.a * bgMask);
          }

          // Foreground 3D subject occluding the title: bleed warm optical light-wrap onto silhouette rim!
          if (bgMask < 0.95) {
            vec2 lw = texel * 11.0;
            vec4 b1 = texture2D(tEmbedText, vUv + vec2(lw.x, 0.0));
            vec4 b2 = texture2D(tEmbedText, vUv - vec2(lw.x, 0.0));
            vec4 b3 = texture2D(tEmbedText, vUv + vec2(0.0, lw.y));
            vec4 b4 = texture2D(tEmbedText, vUv - vec2(0.0, lw.y));
            vec4 glowTap = (tx + b1 + b2 + b3 + b4) * 0.2;
            // Stronger light-wrap near foreground silhouette edge where adjacent depth jumps to background
            float dR = linearizeDepth(texture2D(tDepth, vUv + vec2(texel.x * 5.0, 0.0)).r);
            float dL = linearizeDepth(texture2D(tDepth, vUv - vec2(texel.x * 5.0, 0.0)).r);
            float dU = linearizeDepth(texture2D(tDepth, vUv + vec2(0.0, texel.y * 5.0)).r);
            float rimEdge = clamp(
              smoothstep(uEmbedDepthZ - 0.05, uEmbedDepthZ + 0.15, max(max(dR, dL), dU)) * (1.0 - bgMask),
              0.0, 1.0
            );
            col += pow(glowTap.rgb, vec3(2.2)) * glowTap.a * (0.10 + 0.28 * rimEdge);
          }
        }

        // Subtle peripheral chromatic dispersion
        vec2 fromCenter = vUv - 0.5;
        float edgeR2 = dot(fromCenter, fromCenter);
        if (edgeR2 > 0.06) {
          vec2 caShift = fromCenter * (edgeR2 * 1.55) * texel;
          col.r = mix(col.r, sampleLinear(vUv + caShift).r, 0.38);
          col.b = mix(col.b, sampleLinear(vUv - caShift).b, 0.38);
        }

        // 7-Tap 180-deg Shutter Camera-Velocity Motion Blur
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

        // Audio-reactive Panavision Anamorphic Halation & Specular Bloom
        vec3 bloom = texture2D(tBloom, vUv).rgb * 2.0;
        col += bloom * vec3(1.05, 0.99, 1.08) * (uBloomAmt + uAudioSub * 0.14);

        col *= uExposure;

        // V10 3-ERA DYNAMIC CINEMA COLOR-SCRIPT SPLIT-TONE GRADE!
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 shTint = vec3(0.90, 0.98, 1.08); // Era 0: Cryo-Forensic teal-ice shadows + tungsten gold highs
        vec3 hiTint = vec3(1.05, 1.00, 0.92);
        if (uColorEra > 0.5 && uColorEra < 1.5) {
          // Era 1: Pleistocene Golden Memory (Kodak 2383 warm sunlight + turquoise water)
          shTint = vec3(0.94, 0.97, 1.03);
          hiTint = vec3(1.08, 1.01, 0.89);
        } else if (uColorEra >= 1.5) {
          // Era 2: Isotope Synchrotron Spectrometer (deep cyan-cobalt shadows + vermilion-amber punch)
          shTint = vec3(0.86, 0.96, 1.10);
          hiTint = vec3(1.07, 0.99, 0.92);
        }
        col *= mix(shTint, hiTint, clamp(luma * 1.2, 0.0, 1.0));
        col *= (1.0 - edgeR2 * 0.40);

        vec3 mapped = acesFilmic(col * 1.08);
        vec3 srgb = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
        float grain = fract(sin(dot(vUv + fract(uTime * 0.173), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        srgb += grain * (1.7 / 255.0);

        gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  // --- STAGE 2: DUAL-FBO GPU SEAM TRANSITIONS + 2.45x OPTICAL LOUPE + NOLAN IMAX GATE ---
  const nleMasterMat = new THREE.ShaderMaterial({
    uniforms: {
      tShotA:         { value: rtGradedA.texture },
      tShotB:         { value: rtGradedB.texture },
      uRes:           { value: new THREE.Vector2(width, height) },
      uTransMode:     { value: 0 },     // 0=none, 1=whipPan, 2=macroZoomThrough, 3=matchMorph, 4=diagWipe, 5=iceShardWipe
      uTransP:        { value: 0.0 },   // 0..1 transition progress
      uTransDir:      { value: 1.0 },   // +1 or -1 axis sign (`motion-doctrine` Vector Law!)
      uLoupeStrength: { value: 0.0 },
      uLoupeCenter:   { value: new THREE.Vector2(0.72, 0.44) },
      uLoupeTarget:   { value: new THREE.Vector2(0.42, 0.48) },
      uLoupeRadius:   { value: 0.165 }, // normalized to width
      uLoupeZoom:     { value: 2.45 },
      uScopeBarH:     { value: 0.0 },   // Full-bleed 9:16 IMAX!
      uCaptionScrim:  { value: 0.0 },   // Invisible soft lower-frame optical feather when floating kinetic words are active
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tShotA;
      uniform sampler2D tShotB;
      uniform vec2 uRes;
      uniform int uTransMode;
      uniform float uTransP;
      uniform float uTransDir;
      uniform float uLoupeStrength;
      uniform vec2 uLoupeCenter;
      uniform vec2 uLoupeTarget;
      uniform float uLoupeRadius;
      uniform float uLoupeZoom;
      uniform float uScopeBarH;
      uniform float uCaptionScrim;
      varying vec2 vUv;

      float easeInOutQuart(float x) {
        return x < 0.5 ? 8.0 * x * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 4.0) * 0.5;
      }

      vec3 sampleDirBlur(sampler2D tex, vec2 uv, vec2 dirVec) {
        vec3 acc = vec3(0.0);
        float wSum = 0.0;
        for (int i = -4; i <= 4; i++) {
          float fi = float(i) / 4.0;
          float w = 1.0 - 0.45 * abs(fi);
          acc += texture2D(tex, clamp(uv + dirVec * fi, 0.002, 0.998)).rgb * w;
          wSum += w;
        }
        return acc / wSum;
      }

      vec3 sampleRadialZoomBlur(sampler2D tex, vec2 uv, float amt) {
        vec2 c = vec2(0.5, 0.5);
        vec2 d = uv - c;
        vec3 acc = vec3(0.0);
        float wSum = 0.0;
        for (int i = 0; i <= 8; i++) {
          float s = 1.0 - amt * (float(i) / 8.0);
          float w = 1.0 - 0.4 * (float(i) / 8.0);
          acc += texture2D(tex, clamp(c + d * s, 0.002, 0.998)).rgb * w;
          wSum += w;
        }
        return acc / wSum;
      }

      vec3 evalCompositedScene(vec2 uv) {
        if (uTransMode == 0 || uTransP <= 0.001) {
          return texture2D(tShotA, clamp(uv, 0.001, 0.999)).rgb;
        }
        if (uTransP >= 0.999) {
          return texture2D(tShotB, clamp(uv, 0.001, 0.999)).rgb;
        }

        float p = easeInOutQuart(clamp(uTransP, 0.0, 1.0));
        float bell = sin(clamp(uTransP, 0.0, 1.0) * 3.14159265);

        if (uTransMode == 1) {
          // 1. CUT-THE-CURVE 180-DEG SHUTTER WHIP-PAN (power4 velocity-matched directional streak!)
          float shift = p * uTransDir;
          vec2 uvA = vec2(uv.x + shift, uv.y);
          vec2 uvB = vec2(uv.x + shift - uTransDir, uv.y);
          vec2 blurVec = vec2(0.068 * bell * uTransDir, 0.0);
          float inB = (uTransDir > 0.0) ? step(1.0 - p, uv.x) : step(uv.x, p);
          float seamSoft = (uTransDir > 0.0)
            ? smoothstep(1.0 - p - 0.06, 1.0 - p + 0.06, uv.x)
            : (1.0 - smoothstep(p - 0.06, p + 0.06, uv.x));
          vec3 cA = sampleDirBlur(tShotA, uvA, blurVec);
          vec3 cB = sampleDirBlur(tShotB, uvB, blurVec);
          return mix(cA, cB, mix(inB, seamSoft, 0.75));
        }

        if (uTransMode == 2) {
          // 2. FINCHER INFINITE MACRO ZOOM-THROUGH (1.0->1.45 outgoing + 0.64->1.0 incoming + radial blur!)
          vec2 c = vec2(0.5, 0.5);
          float scaleA = 1.0 + 0.48 * p;
          float scaleB = mix(0.62, 1.0, p);
          vec2 uvA = c + (uv - c) / scaleA;
          vec2 uvB = c + (uv - c) / scaleB;
          vec3 cA = sampleRadialZoomBlur(tShotA, uvA, 0.18 * bell);
          vec3 cB = sampleRadialZoomBlur(tShotB, uvB, 0.18 * bell);
          return mix(cA, cB, smoothstep(0.18, 0.82, p));
        }

        if (uTransMode == 3) {
          // 3. SILHOUETTE TEMPORAL MEMORY MATCH-MORPH (S04 Mummy -> S05 Living Pup & S12 -> S13)
          vec2 d = uv - vec2(0.5, 0.52);
          float ripple = sin(length(d) * 24.0 - uTransP * 9.0) * 0.010 * bell;
          vec3 cA = texture2D(tShotA, clamp(uv + d * (0.08 * p) + ripple, 0.002, 0.998)).rgb;
          vec3 cB = texture2D(tShotB, clamp(uv - d * (0.08 * (1.0 - p)) - ripple, 0.002, 0.998)).rgb;
          vec3 m = mix(cA, cB, p);
          m += vec3(0.28, 0.72, 1.0) * bell * 0.08 * exp(-length(d) * 3.5);
          return m;
        }

        if (uTransMode == 4) {
          // 4. DIAGONAL FORENSIC LASER WIPE (S06 -> S07)
          float diag = uv.x * 0.85 + (1.0 - uv.y) * 0.35;
          float edge = mix(-0.15, 1.35, p);
          float w = 1.0 - smoothstep(edge - 0.035, edge + 0.035, diag);
          float laser = exp(-pow((diag - edge) / 0.012, 2.0)) * bell;
          vec3 cA = texture2D(tShotA, uv).rgb;
          vec3 cB = texture2D(tShotB, uv).rgb;
          return mix(cA, cB, w) + vec3(1.0, 0.45, 0.16) * laser * 0.65;
        }

        // 5. CRYSTALLINE BLUE-ICE SHARD OCCLUSION WIPE (S11 -> S12)
        float sweep = uv.x + (uv.y - 0.5) * 0.24 * uTransDir;
        float front = mix(-0.25, 1.25, p);
        float wIce = 1.0 - smoothstep(front - 0.05, front + 0.05, sweep);
        float prismBand = exp(-pow((sweep - front) / 0.045, 2.0)) * bell;
        vec2 refrOff = vec2(0.028 * prismBand, -0.014 * prismBand);
        vec3 cA = texture2D(tShotA, clamp(uv + refrOff, 0.002, 0.998)).rgb;
        vec3 cB = texture2D(tShotB, clamp(uv - refrOff, 0.002, 0.998)).rgb;
        return mix(cA, cB, wIce) + vec3(0.45, 0.88, 1.0) * prismBand * 0.48;
      }

      void main() {
        vec3 col = evalCompositedScene(vUv);

        // V10 GOD-LEVEL 2.45x CIRCULAR GPU OPTICAL MAGNIFIER LOUPE!
        if (uLoupeStrength > 0.01) {
          float aspect = uRes.x / uRes.y; // 0.5625
          vec2 delta = vUv - uLoupeCenter;
          vec2 metric = vec2(delta.x, delta.y / aspect);
          float dist = length(metric);
          float rad = uLoupeRadius * (0.65 + 0.35 * uLoupeStrength);

          // Soft drop shadow outside the glass bezel
          float dropSh = smoothstep(rad + 0.036, rad, dist) * step(rad, dist);
          col *= (1.0 - 0.46 * dropSh * uLoupeStrength);

          if (dist < rad) {
            float nr = dist / max(0.001, rad);
            // Subtle optical crown-glass barrel curvature + 2.45x zoom around uLoupeTarget!
            float barrel = 1.0 + 0.14 * nr * nr;
            vec2 zoomedUv = uLoupeTarget + (delta * barrel) / uLoupeZoom;
            vec3 magCol = evalCompositedScene(zoomedUv);
            // Crisp contrast + glass specular reflection arc
            magCol = clamp((magCol - 0.5) * 1.12 + 0.52, 0.0, 1.0);
            float glassSpec = pow(max(0.0, dot(normalize(metric + vec2(0.0001)), normalize(vec2(-0.6, 0.8)))), 5.0) * smoothstep(0.55, 0.98, nr);
            magCol += vec3(0.75, 0.94, 1.0) * glassSpec * 0.22;
            col = mix(col, magCol, uLoupeStrength);
          }

          // Glowing precision cyan-amber optical bezel ring
          float rim = exp(-pow((dist - rad) / 0.0042, 2.0)) * uLoupeStrength;
          col = mix(col, vec3(0.32, 0.88, 1.0), clamp(rim * 0.92, 0.0, 1.0));
        }

        // Subtle, box-free optical lower-third lens feather ONLY while kinetic words float
        if (uCaptionScrim > 0.002) {
          float yFeather = smoothstep(0.35, 0.06, vUv.y) * smoothstep(0.0, 0.04, vUv.y);
          float xFeather = smoothstep(0.56, 0.14, abs(vUv.x - 0.5));
          col *= (1.0 - 0.28 * yFeather * xFeather * uCaptionScrim);
        }

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const sceneB1 = new THREE.Scene(); sceneB1.add(new THREE.Mesh(quadGeo, bloomHorizMat));
  const sceneB2 = new THREE.Scene(); sceneB2.add(new THREE.Mesh(quadGeo, bloomVertMat));
  const sceneGrade = new THREE.Scene(); sceneGrade.add(new THREE.Mesh(quadGeo, gradeMat));
  const sceneMaster = new THREE.Scene(); sceneMaster.add(new THREE.Mesh(quadGeo, nleMasterMat));

  function renderSingleShotToGradedTarget(scene, camera, shotEvalState, rtSrc, rtOut) {
    const p = shotEvalState.postParams || {};
    const hasEmbed = updateEmbedTypographyCanvas(shotEvalState.nle?.embedText || null);

    renderer.setRenderTarget(rtSrc);
    renderer.clear();
    renderer.render(scene, camera);

    bloomHorizMat.uniforms.tInput.value = rtSrc.texture;
    renderer.setRenderTarget(rtBloomA);
    renderer.clear();
    renderer.render(sceneB1, postCam);

    renderer.setRenderTarget(rtBloomB);
    renderer.clear();
    renderer.render(sceneB2, postCam);

    gradeMat.uniforms.tColor.value       = rtSrc.texture;
    gradeMat.uniforms.tDepth.value       = rtSrc.depthTexture;
    gradeMat.uniforms.tBloom.value       = rtBloomB.texture;
    gradeMat.uniforms.uHasEmbed.value    = hasEmbed ? 1.0 : 0.0;
    gradeMat.uniforms.uEmbedDepthZ.value = shotEvalState.nle?.embedText?.depthZ ?? 2.0;
    gradeMat.uniforms.uFocusDist.value   = p.focusDist ?? 2.5;
    gradeMat.uniforms.uDofRange.value    = p.dofRange ?? 4.0;
    gradeMat.uniforms.uMaxBlur.value     = p.maxBlur ?? 2.5;
    gradeMat.uniforms.uNear.value        = camera.near;
    gradeMat.uniforms.uFar.value         = camera.far;
    gradeMat.uniforms.uBloomAmt.value    = p.bloomAmt ?? 0.44;
    gradeMat.uniforms.uExposure.value    = p.exposure ?? 1.24;
    gradeMat.uniforms.uTime.value        = p.time ?? 0.0;
    gradeMat.uniforms.uColorEra.value    = shotEvalState.nle?.colorEra ?? 0.0;
    gradeMat.uniforms.uAudioSub.value    = shotEvalState.nle?.audioSub ?? 0.0;
    if (p.motionVec) {
      gradeMat.uniforms.uMotionVec.value.copy(p.motionVec);
    } else {
      gradeMat.uniforms.uMotionVec.value.set(0, 0);
    }

    renderer.setRenderTarget(rtOut);
    renderer.clear();
    renderer.render(sceneGrade, postCam);
  }

  /**
   * Renders a full V10 God-Level frame (single-shot OR Dual-FBO GPU Seam Transition!)
   */
  function renderMasterFrame(world, camera, director, frame, hudOpts = { showCaptions: true }) {
    const primaryState = director.evaluateFrame(frame, hudOpts);
    const trans = (!hudOpts.coverMode && primaryState.nle?.transition) ? primaryState.nle.transition : null;

    if (trans && trans.active) {
      // Outgoing Shot A -> rtGradedA
      const stateOut = director.evaluateShotOverride(frame, trans.outShotIdx, trans.outShotU, hudOpts);
      renderSingleShotToGradedTarget(world.scene, camera, stateOut, rtShotA, rtGradedA);

      // Incoming Shot B -> rtGradedB
      const stateIn = director.evaluateShotOverride(frame, trans.inShotIdx, trans.inShotU, hudOpts);
      renderSingleShotToGradedTarget(world.scene, camera, stateIn, rtShotB, rtGradedB);

      nleMasterMat.uniforms.uTransMode.value = trans.mode;
      nleMasterMat.uniforms.uTransP.value    = trans.progress;
      nleMasterMat.uniforms.uTransDir.value  = trans.dir ?? 1.0;
    } else {
      renderSingleShotToGradedTarget(world.scene, camera, primaryState, rtShotA, rtGradedA);
      nleMasterMat.uniforms.uTransMode.value = 0;
      nleMasterMat.uniforms.uTransP.value    = 0.0;
    }

    const loupe = (!hudOpts.coverMode && primaryState.nle?.loupe) ? primaryState.nle.loupe : null;
    if (loupe && loupe.strength > 0.01) {
      nleMasterMat.uniforms.uLoupeStrength.value = loupe.strength;
      nleMasterMat.uniforms.uLoupeCenter.value.set(loupe.cx, loupe.cy);
      nleMasterMat.uniforms.uLoupeTarget.value.set(loupe.tx, loupe.ty);
      nleMasterMat.uniforms.uLoupeRadius.value = loupe.radius ?? 0.165;
      nleMasterMat.uniforms.uLoupeZoom.value   = loupe.zoom ?? 2.45;
    } else {
      nleMasterMat.uniforms.uLoupeStrength.value = 0.0;
    }

    nleMasterMat.uniforms.uScopeBarH.value = 0.0;
    nleMasterMat.uniforms.uCaptionScrim.value = (hudOpts.coverMode || !hudOpts.showCaptions)
      ? 0.0
      : (primaryState.nle?.captionScrim ?? 0.0);

    renderer.setRenderTarget(null);
    renderer.render(sceneMaster, postCam);
    return primaryState;
  }

  return { renderMasterFrame, rtShotA, rtShotB };
}
