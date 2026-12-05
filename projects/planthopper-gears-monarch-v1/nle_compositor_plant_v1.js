import * as THREE from 'three';

/**
 * MONARCH CAM V17 — TRUE LINEAR-HDR SUBFRAME SHUTTER & OPTICAL NLE COMPOSITOR
 * Upgrades V10.5 pipeline to fix V16 forensic gaps:
 *   - RGBA16F HalfFloat scene/bloom/accum FBOs (no 8-bit `s*s` pre-clamp banding!).
 *   - Adaptive Halton(2,3) 180-degree SUB-FRAME SHUTTER ACCUMULATION over [f - 0.5, f + 0.5]
 *     using closed-form seek-safe `director.evaluateFrame(floatFrame)` -> true 3D motion blur
 *     on 2.01 ms catapult launches, meshing 12-tooth gears, and 240 Hz shed teeth!
 *   - 9-blade physical aperture gather bokeh with depth-aware CoC scaled to each set's real scale.
 *   - True 3D depth-buffer occluded Bebas monumental typography + optical silhouette light-wrap.
 *   - Linear-HDR Dual-FBO transitions (1 whip, 2 macro z-portal, 3 match-morph, 4 diag laser,
 *     5 shard wipe, 6 bespoke GEAR-RATCHET TOOTH WIPE) + 2.45x barrel-refract optical loupe.
 *   - ACES fitted + Kodak-2383-style split-tone S-curve + Jimenez Interleaved Gradient Noise
 *     triangular dither before 8-bit readback (zero dark-gradient banding in yuv420p!).
 *   - V10.5 Zero-Box Pure Cinema Law: uScopeBarH = 0, invisible optical caption feather only.
 */
export function createPlantNleCompositorV17(renderer, width, height, { maxSubframes = 3 } = {}) {
  const hasHalfFloat = renderer.capabilities.isWebGL2 || renderer.extensions.has('OES_texture_half_float');
  const hdrType = hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  function makeSceneTarget(w = width, h = height) {
    return new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: hdrType,
      depthBuffer: true,
      depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType),
    });
  }
  function makeColorTarget(w, h) {
    return new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: hdrType,
      depthBuffer: false,
    });
  }

  const rtShotA = makeSceneTarget();
  const rtShotB = makeSceneTarget();
  const rtAccumA = makeColorTarget(width, height);
  const rtAccumB = makeColorTarget(width, height);
  const rtGradedA = makeColorTarget(width, height);
  const rtGradedB = makeColorTarget(width, height);

  const bw = Math.max(96, Math.floor(width / 3));
  const bh = Math.max(96, Math.floor(height / 3));
  const rtBloomA = makeColorTarget(bw, bh);
  const rtBloomB = makeColorTarget(bw, bh);
  const rtBloomA2 = makeColorTarget(bw, bh);
  const rtBloomB2 = makeColorTarget(bw, bh);

  // Offscreen 2D canvas for 3D depth-occluded Bebas monumental words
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
    const key = `${embedCfg.word}|${Math.round((embedCfg.yFrac ?? 0.30) * 1000)}|${Math.round((embedCfg.scale ?? 1) * 1000)}|${embedCfg.color}|${Math.round(embedCfg.opacity * 200)}|${embedCfg.fontPx || 230}`;
    if (key === lastEmbedKey) return true;
    lastEmbedKey = key;
    const ctx = embedCtx;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, embedCfg.opacity));
    const cx = width * (embedCfg.xFrac ?? 0.5);
    const cy = height * (embedCfg.yFrac ?? 0.30);
    const sc = embedCfg.scale ?? 1.0;
    ctx.translate(cx, cy);
    ctx.rotate(embedCfg.rot || 0.0);
    ctx.scale(sc, sc);
    const fontPx = embedCfg.fontPx || 230;
    const bebasFont = `400 ${fontPx}px "Bebas Neue"`;
    const altFont = `italic 900 ${Math.round(fontPx * 0.72)}px "Montserrat", sans-serif`;
    // Build glyph-verified runs: Bebas Neue where glyph exists, Montserrat 900 Italic for units (µ, ×, /)
    if (!updateEmbedTypographyCanvas._probe) updateEmbedTypographyCanvas._probe = document.createElement('canvas').getContext('2d');
    const pc = updateEmbedTypographyCanvas._probe;
    pc.font = '400 100px "Bebas Neue"';
    const notdefW = pc.measureText('\uE000').width;
    const hasBebas = (ch) => ch === ' ' || Math.abs(pc.measureText(ch).width - notdefW) > 0.5;
    const runs = [];
    for (const ch of embedCfg.word) {
      const useAlt = !hasBebas(ch);
      if (!runs.length || runs[runs.length - 1].alt !== useAlt) runs.push({ txt: ch, alt: useAlt });
      else runs[runs.length - 1].txt += ch;
    }
    // Measure natural Bebas baseline width for stamp box & centering
    ctx.font = bebasFont;
    const naturalW = ctx.measureText(embedCfg.word).width;
    let totalW = 0;
    for (const r of runs) {
      ctx.font = r.alt ? altFont : bebasFont;
      r.w = ctx.measureText(r.txt).width;
      totalW += r.w;
    }
    const maxW = width * 0.90;
    if (totalW > maxW) {
      const fit = maxW / totalW;
      ctx.scale(fit, fit);
      totalW = maxW;
    }

    const grad = ctx.createLinearGradient(0, -fontPx * 0.52, 0, fontPx * 0.52);
    grad.addColorStop(0.0, '#FFFFFF');
    grad.addColorStop(0.45, embedCfg.color || '#F7C35F');
    grad.addColorStop(1.0, embedCfg.bottomColor || '#9A4F16');

    // Baseline-aligned mixed-run draw
    ctx.textBaseline = 'alphabetic';
    let curX = -totalW * 0.5;
    const baseY = fontPx * 0.35;
    for (const r of runs) {
      ctx.font = r.alt ? altFont : bebasFont;
      const yOff = r.alt ? fontPx * 0.02 : 0.0;
      ctx.shadowColor = 'rgba(5, 9, 15, 0.88)';
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 7;
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(8, 12, 20, 0.65)';
      ctx.strokeText(r.txt, curX, baseY + yOff);
      ctx.shadowColor = embedCfg.glowColor || embedCfg.color || '#F7C35F';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = grad;
      ctx.fillText(r.txt, curX, baseY + yOff);
      curX += r.w;
    }
    const m = { width: Math.max(totalW, naturalW) };
    if (embedCfg.stamp) {
      // Precision forensic stamp frame: double hairline rules (no solid box!)
      const wBox = Math.min(width * 0.92, m.width + 88);
      const hBox = fontPx * 0.92;
      ctx.shadowBlur = 0;
      ctx.lineWidth = 5;
      ctx.strokeStyle = embedCfg.color || '#E86452';
      ctx.globalAlpha *= 0.85;
      ctx.strokeRect(-wBox * 0.5, -hBox * 0.5, wBox, hBox);
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-wBox * 0.5 + 10, -hBox * 0.5 + 10, wBox - 20, hBox - 20);
    }
    ctx.restore();
    embedTex.needsUpdate = true;
    return true;
  }

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vertCommon = /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  // --- SUBFRAME LINEAR-HDR ACCUMULATOR (with subpixel Halton TAA jitter!) ---
  const accumMat = new THREE.ShaderMaterial({
    uniforms: {
      tPrev: { value: null },
      tCurr: { value: null },
      uBlend: { value: 0.5 },
      uFirst: { value: 1.0 },
    },
    vertexShader: vertCommon,
    fragmentShader: /* glsl */ `
      uniform sampler2D tPrev;
      uniform sampler2D tCurr;
      uniform float uBlend;
      uniform float uFirst;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tCurr, vUv).rgb;
        vec3 p = texture2D(tPrev, vUv).rgb;
        gl_FragColor = vec4(mix(c, p + c * uBlend, 1.0 - uFirst), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  // Ping-pong accumulation targets so read/write never alias!
  const rtPingA = makeColorTarget(width, height);
  const rtPingB = makeColorTarget(width, height);
  const rtPingC = makeColorTarget(width, height);
  const rtPingD = makeColorTarget(width, height);

  // --- ANAMORPHIC HDR BLOOM ---
  function makeBloomMat(isHoriz) {
    return new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uTexel: { value: new THREE.Vector2(1 / bw, 1 / bh) },
        uFirst: { value: isHoriz ? 1.0 : 0.0 },
      },
      vertexShader: vertCommon,
      fragmentShader: /* glsl */ `
        uniform sampler2D tInput;
        uniform vec2 uTexel;
        uniform float uFirst;
        varying vec2 vUv;
        vec3 fetchLin(vec2 uv) {
          vec3 s = texture2D(tInput, clamp(uv, 0.001, 0.999)).rgb;
          if (uFirst > 0.5) {
            float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
            // Soft-knee HDR threshold at 0.85 nit-normalized
            float k = smoothstep(0.55, 1.65, lum);
            return s * k;
          }
          return s;
        }
        void main() {
          vec2 axis = uFirst > 0.5 ? vec2(uTexel.x * 2.9, 0.0) : vec2(0.0, uTexel.y * 1.15);
          vec3 acc = fetchLin(vUv) * 0.196482;
          acc += (fetchLin(vUv + axis * 1.4118) + fetchLin(vUv - axis * 1.4118)) * 0.296907;
          acc += (fetchLin(vUv + axis * 3.2941) + fetchLin(vUv - axis * 3.2941)) * 0.094470;
          acc += (fetchLin(vUv + axis * 5.1765) + fetchLin(vUv - axis * 5.1765)) * 0.010381;
          gl_FragColor = vec4(acc, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
  }
  const bloomH1 = makeBloomMat(true), bloomV1 = makeBloomMat(false);
  const bloomH2 = makeBloomMat(true), bloomV2 = makeBloomMat(false);

  // --- LINEAR-HDR OPTICAL GRADE: 9-BLADE BOKEH + DEPTH TEXT + LIGHT WRAP + ACES/2383 + IGN DITHER ---
  function makeGradeMat() {
    return new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        tBloom: { value: null },
        tEmbedText: { value: embedTex },
        uRes: { value: new THREE.Vector2(width, height) },
        uNear: { value: 0.001 },
        uFar: { value: 10.0 },
        uFocusDist: { value: 1.0 },
        uDofRange: { value: 0.4 },
        uMaxBlur: { value: 6.0 },
        uBloomAmt: { value: 0.42 },
        uExposure: { value: 1.15 },
        uTime: { value: 0.0 },
        uColorEra: { value: 0.0 },
        uMonoMix: { value: 0.0 },
        uAudioSub: { value: 0.0 },
        uHasEmbed: { value: 0.0 },
        uEmbedDepthZ: { value: 2.0 },
        uEmbedBlend: { value: 1.0 },
        uSubframes: { value: 1.0 },
        uVignette: { value: 0.32 },
        uHalation: { value: 0.22 },
        uJitterSub: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: vertCommon,
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform sampler2D tBloom;
        uniform sampler2D tEmbedText;
        uniform vec2 uRes;
        uniform float uNear;
        uniform float uFar;
        uniform float uFocusDist;
        uniform float uDofRange;
        uniform float uMaxBlur;
        uniform float uBloomAmt;
        uniform float uExposure;
        uniform float uTime;
        uniform float uColorEra;
        uniform float uMonoMix;
        uniform float uAudioSub;
        uniform float uHasEmbed;
        uniform float uEmbedDepthZ;
        uniform float uEmbedBlend;
        uniform float uSubframes;
        uniform float uVignette;
        uniform float uHalation;
        uniform vec2 uJitterSub;
        varying vec2 vUv;

        float linearizeDepth(float z) {
          float ndcZ = z * 2.0 - 1.0;
          return (2.0 * uNear * uFar) / max(1e-7, (uFar + uNear - ndcZ * (uFar - uNear)));
        }
        vec3 fetchHDR(vec2 uv) {
          return max(vec3(0.0), texture2D(tColor, clamp(uv, 0.0005, 0.9995)).rgb) / max(1.0, uSubframes);
        }

        // 9-blade nonagonal aperture gather with foreground-depth rejection (no BG bleeding onto sharp hero!)
        vec3 sampleBladeBokeh(vec2 uv, float cocPx, float centerD) {
          vec3 acc = fetchHDR(uv);
          float wSum = 1.0;
          float aspect = uRes.x / uRes.y;
          for (int i = 0; i < 18; i++) {
            float fi = float(i) + 0.5;
            float r = sqrt(fi / 18.0);
            float th = fi * 2.39996323 + 0.19635;
            vec2 dir = vec2(cos(th), sin(th));
            // Flatten circle into regular 9-blade polygon (rotating blade boundary)
            float sector = mod(th + 0.17453, 0.6981317) - 0.349066;
            float polyR = 0.9393726 / cos(sector);
            vec2 off = dir * r * polyR * cocPx / uRes;
            vec2 suv = clamp(uv + off, 0.001, 0.999);
            float dz = linearizeDepth(texture2D(tDepth, suv).r);
            // Reject sharp foreground bleeding over blurred background, allow BG blur behind foreground
            float w = (dz < centerD - uDofRange * 0.35) ? 0.08 : (1.0 - 0.22 * r);
            acc += fetchHDR(suv) * w;
            wSum += w;
          }
          return acc / wSum;
        }

        vec3 acesFitted(vec3 x) {
          // Stephen Hill ACES fit (RRT+ODT approximation in linear)
          const mat3 IN = mat3(0.59719, 0.07600, 0.02840,
                               0.35458, 0.90834, 0.13383,
                               0.04823, 0.01566, 0.83777);
          const mat3 OUT = mat3( 1.60475, -0.10208, -0.00327,
                                -0.53108,  1.10813, -0.07276,
                                -0.07367, -0.00605,  1.07602);
          vec3 v = IN * x;
          vec3 a = v * (v + 0.0245786) - 0.000090537;
          vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
          return clamp(OUT * (a / b), 0.0, 1.0);
        }

        float ign(vec2 p) {
          return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
        }

        void main() {
          vec2 uvJ = clamp(vUv + uJitterSub / uRes, 0.0005, 0.9995);
          float rawD = texture2D(tDepth, vUv).r;
          float linD = linearizeDepth(rawD);
          float cocPx = clamp(abs(linD - uFocusDist) / max(1e-6, uDofRange), 0.0, 1.0) * uMaxBlur;
          cocPx = smoothstep(0.12, 1.0, cocPx / max(1.0, uMaxBlur)) * uMaxBlur;

          vec3 col = (rawD < 0.99985 && cocPx > 0.85)
            ? sampleBladeBokeh(vUv, cocPx, linD)
            : fetchHDR(uvJ);

          // 3D DEPTH-OCCLUDED MONUMENTAL BEBAS + OPTICAL SILHOUETTE LIGHT-WRAP (in linear HDR!)
          if (uHasEmbed > 0.5 && vUv.y > 0.12 && vUv.y < 0.90) {
            vec4 tx = texture2D(tEmbedText, vUv);
            float bgMask = smoothstep(uEmbedDepthZ - uFocusDist * 0.08, uEmbedDepthZ + uFocusDist * 0.08, linD);
            if (tx.a > 0.004) {
              vec3 txLin = pow(tx.rgb, vec3(2.2)) * 1.35;
              col = mix(col, txLin, tx.a * bgMask * uEmbedBlend);
            }
            if (bgMask < 0.96) {
              vec2 lw = 1.0 / uRes * 10.0;
              vec4 g4 = (texture2D(tEmbedText, vUv + vec2(lw.x, 0.0)) +
                         texture2D(tEmbedText, vUv - vec2(lw.x, 0.0)) +
                         texture2D(tEmbedText, vUv + vec2(0.0, lw.y)) +
                         texture2D(tEmbedText, vUv - vec2(0.0, lw.y))) * 0.25;
              float dR = linearizeDepth(texture2D(tDepth, vUv + vec2(4.0 / uRes.x, 0.0)).r);
              float dL = linearizeDepth(texture2D(tDepth, vUv - vec2(4.0 / uRes.x, 0.0)).r);
              float rimEdge = smoothstep(uEmbedDepthZ, uEmbedDepthZ + uFocusDist * 0.25, max(dR, dL)) * (1.0 - bgMask);
              col += pow(g4.rgb, vec3(2.2)) * g4.a * (0.06 + 0.24 * rimEdge) * uEmbedBlend;
            }
          }

          // Peripheral lateral chromatic dispersion (real glass triplet fringe at outer 40% of frame)
          vec2 fc = vUv - 0.5;
          float r2 = dot(fc, fc);
          if (r2 > 0.07) {
            vec2 sh = fc * (r2 - 0.07) * 2.2 / uRes * 2.4;
            col.r = mix(col.r, fetchHDR(vUv + sh).r, 0.45);
            col.b = mix(col.b, fetchHDR(vUv - sh).b, 0.45);
          }

          // Anamorphic HDR bloom + subtle warm Kodak halation around hot chitin glints
          vec3 bl = texture2D(tBloom, vUv).rgb / max(1.0, uSubframes);
          col += bl * vec3(1.04, 0.98, 1.08) * (uBloomAmt + uAudioSub * 0.10);
          float hotLum = dot(bl, vec3(0.2126, 0.7152, 0.0722));
          col += bl * vec3(1.0, 0.28, 0.10) * hotLum * uHalation * 0.35;

          col *= uExposure;

          // Optical natural vignette (cos^4 falloff)
          float vig = 1.0 - uVignette * smoothstep(0.12, 0.62, r2 * 1.6);
          col *= vig;

          // Monarch Cam color script eras (linear split-tone BEFORE tone map!)
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float hiW = smoothstep(0.04, 0.85, lum);
          vec3 shTint = vec3(0.92, 0.98, 1.08);
          vec3 hiTint = vec3(1.04, 1.00, 0.94);
          if (uColorEra > 0.5 && uColorEra < 1.5) {
            // Era 1: Humid nettle canopy (olive midtones, cyan dew shadows, spine-gold sun)
            shTint = vec3(0.90, 1.02, 1.02); hiTint = vec3(1.06, 1.02, 0.86);
          } else if (uColorEra > 1.5 && uColorEra < 2.5) {
            // Era 2: B5 Final-moult slate/coral void
            shTint = vec3(0.88, 0.94, 1.08); hiTint = vec3(1.08, 0.92, 0.88);
          } else if (uColorEra > 2.5 && uColorEra < 3.5) {
            // Era 3: 1957 mahogany/sepia archive -> cyan micro-CT
            shTint = vec3(1.06, 0.96, 0.86); hiTint = vec3(1.05, 0.98, 0.86);
          } else if (uColorEra > 3.5) {
            // Era 4: 2013 synchrotron cyan
            shTint = vec3(0.86, 0.98, 1.10); hiTint = vec3(0.94, 1.04, 1.06);
          }
          col *= mix(shTint, hiTint, hiW);
          if (uMonoMix > 0.001) {
            float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
            col = mix(col, vec3(l2) * vec3(0.95, 0.98, 1.03), uMonoMix);
          }

          // ACES fitted tone map + gentle Kodak 2383 print S-curve on luma
          vec3 mapped = acesFitted(col * 0.92);
          vec3 srgb = pow(mapped, vec3(1.0 / 2.2));
          vec3 sCurve = srgb * srgb * (3.0 - 2.0 * srgb);
          srgb = mix(srgb, sCurve, 0.16);

          // Jimenez Interleaved Gradient Noise (triangular PDF) dither + 0.35/255 fine film grain
          float n1 = ign(gl_FragCoord.xy + fract(uTime * 0.0) * 0.0);
          float n2 = ign(gl_FragCoord.xy + vec2(37.0, 17.0));
          float tri = (n1 + n2 - 1.0) * (0.85 / 255.0);
          float grain = (ign(gl_FragCoord.xy * 1.37 + vec2(mod(floor(uTime * 24.0), 64.0))) - 0.5) * (0.55 / 255.0);
          srgb += tri + grain * (0.35 + 0.65 * (1.0 - dot(srgb, vec3(0.3333))));

          gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
  }
  const gradeMatA = makeGradeMat();
  const gradeMatB = makeGradeMat();

  // --- STAGE 2: LINEAR-CODED DUAL-FBO GPU SEAM TRANSITIONS + OPTICAL LOUPE ---
  // Note: tShotA/tShotB store display-ready sRGB (post-grade); transitions blend in decoded linear then re-encode.
  const nleMasterMat = new THREE.ShaderMaterial({
    uniforms: {
      tShotA: { value: rtGradedA.texture },
      tShotB: { value: rtGradedB.texture },
      uRes: { value: new THREE.Vector2(width, height) },
      uTransMode: { value: 0 },
      uTransP: { value: 0.0 },
      uTransDir: { value: 1.0 },
      uTransColor: { value: new THREE.Color('#F7C35F') },
      uLoupeStrength: { value: 0.0 },
      uLoupeCenter: { value: new THREE.Vector2(0.70, 0.44) },
      uLoupeTarget: { value: new THREE.Vector2(0.44, 0.50) },
      uLoupeRadius: { value: 0.20 },
      uLoupeZoom: { value: 2.45 },
      uScopeBarH: { value: 0.0 },
      uCaptionScrim: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: vertCommon,
    fragmentShader: /* glsl */ `
      uniform sampler2D tShotA;
      uniform sampler2D tShotB;
      uniform vec2 uRes;
      uniform int uTransMode;
      uniform float uTransP;
      uniform float uTransDir;
      uniform vec3 uTransColor;
      uniform float uLoupeStrength;
      uniform vec2 uLoupeCenter;
      uniform vec2 uLoupeTarget;
      uniform float uLoupeRadius;
      uniform float uLoupeZoom;
      uniform float uScopeBarH;
      uniform float uCaptionScrim;
      uniform float uTime;
      varying vec2 vUv;

      float easeInOutQuart(float x) {
        return x < 0.5 ? 8.0 * x * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 4.0) * 0.5;
      }
      vec3 toLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
      vec3 toSrgb(vec3 c) { return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
      vec3 sA(vec2 uv) { return toLin(texture2D(tShotA, clamp(uv, 0.001, 0.999)).rgb); }
      vec3 sB(vec2 uv) { return toLin(texture2D(tShotB, clamp(uv, 0.001, 0.999)).rgb); }

      vec3 dirBlurA(vec2 uv, vec2 dv) {
        vec3 acc = vec3(0.0); float ws = 0.0;
        for (int i = -4; i <= 4; i++) {
          float fi = float(i) / 4.0; float w = 1.0 - 0.45 * abs(fi);
          acc += sA(uv + dv * fi) * w; ws += w;
        }
        return acc / ws;
      }
      vec3 dirBlurB(vec2 uv, vec2 dv) {
        vec3 acc = vec3(0.0); float ws = 0.0;
        for (int i = -4; i <= 4; i++) {
          float fi = float(i) / 4.0; float w = 1.0 - 0.45 * abs(fi);
          acc += sB(uv + dv * fi) * w; ws += w;
        }
        return acc / ws;
      }
      vec3 radBlurA(vec2 uv, float amt) {
        vec2 d = uv - 0.5; vec3 acc = vec3(0.0); float ws = 0.0;
        for (int i = 0; i <= 7; i++) {
          float s = 1.0 - amt * (float(i) / 7.0); float w = 1.0 - 0.35 * (float(i) / 7.0);
          acc += sA(vec2(0.5) + d * s) * w; ws += w;
        }
        return acc / ws;
      }
      vec3 radBlurB(vec2 uv, float amt) {
        vec2 d = uv - 0.5; vec3 acc = vec3(0.0); float ws = 0.0;
        for (int i = 0; i <= 7; i++) {
          float s = 1.0 - amt * (float(i) / 7.0); float w = 1.0 - 0.35 * (float(i) / 7.0);
          acc += sB(vec2(0.5) + d * s) * w; ws += w;
        }
        return acc / ws;
      }

      vec3 evalTransitions(vec2 uv) {
        if (uTransMode == 0 || uTransP <= 0.001) return sA(uv);
        if (uTransP >= 0.999) return sB(uv);
        float p = easeInOutQuart(clamp(uTransP, 0.0, 1.0));
        float bell = sin(clamp(uTransP, 0.0, 1.0) * 3.14159265);
        if (uTransMode == 1) {
          float shift = p * uTransDir;
          vec2 bv = vec2(0.062 * bell * uTransDir, 0.0);
          float seam = (uTransDir > 0.0) ? smoothstep(1.0 - p - 0.06, 1.0 - p + 0.06, uv.x)
                                         : (1.0 - smoothstep(p - 0.06, p + 0.06, uv.x));
          return mix(dirBlurA(uv + vec2(shift, 0.0), bv), dirBlurB(uv + vec2(shift - uTransDir, 0.0), bv), seam);
        }
        if (uTransMode == 2) {
          float sA_ = 1.0 + 0.52 * p;
          float sB_ = mix(0.60, 1.0, p);
          vec3 cA = radBlurA(vec2(0.5) + (uv - 0.5) / sA_, 0.20 * bell);
          vec3 cB = radBlurB(vec2(0.5) + (uv - 0.5) / sB_, 0.20 * bell);
          return mix(cA, cB, smoothstep(0.16, 0.84, p)) + toLin(uTransColor) * bell * 0.035;
        }
        if (uTransMode == 3) {
          vec2 d = uv - vec2(0.5, 0.50);
          float rip = sin(length(d) * 26.0 - uTransP * 10.0) * 0.009 * bell;
          vec3 cA = sA(uv + d * (0.10 * p) + rip);
          vec3 cB = sB(uv - d * (0.10 * (1.0 - p)) - rip);
          return mix(cA, cB, p) + toLin(uTransColor) * bell * 0.05 * exp(-length(d) * 3.2);
        }
        if (uTransMode == 4) {
          float diag = uv.x * 0.85 + (1.0 - uv.y) * 0.35;
          float edge = mix(-0.15, 1.35, p);
          float w = 1.0 - smoothstep(edge - 0.03, edge + 0.03, diag);
          float laser = exp(-pow((diag - edge) / 0.010, 2.0)) * bell;
          return mix(sA(uv), sB(uv), w) + toLin(uTransColor) * laser * 0.75;
        }
        if (uTransMode == 5) {
          // Crystalline chitin/exuviae shard wipe (angular polygon facets)
          float ang = atan(uv.y - 0.5, uv.x - 0.5);
          float shard = floor((ang + 3.14159) / 0.5236);
          float jitter = fract(sin(shard * 91.7) * 43758.5) * 0.22;
          float rad = length((uv - 0.5) * vec2(0.65, 1.0));
          float edge = p * 1.15 - jitter;
          float w = smoothstep(edge - 0.04, edge + 0.04, rad);
          float glint = exp(-pow((rad - edge) / 0.015, 2.0)) * bell;
          return mix(sB(uv), sA(uv), w) + toLin(uTransColor) * glint * 0.55;
        }
        // Mode 6: BESPOKE ASYMMETRIC GEAR-TOOTH RATCHET WIPE!
        float teeth = 12.0;
        float cell = floor(uv.x * teeth);
        float localX = fract(uv.x * teeth);
        // Asymmetric sawtooth leading edge matching Issus ratchet profile!
        float toothSlope = localX < 0.72 ? (localX / 0.72) * 0.16 : (1.0 - (localX - 0.72) / 0.28) * 0.16;
        float front = p * 1.36 - 0.18;
        float yEdge = front + toothSlope;
        float w = 1.0 - smoothstep(yEdge - 0.025, yEdge + 0.025, 1.0 - uv.y);
        float flankGlow = exp(-pow(((1.0 - uv.y) - yEdge) / 0.012, 2.0)) * bell;
        return mix(sA(uv), sB(uv), w) + toLin(uTransColor) * flankGlow * 0.70;
      }

      void main() {
        vec3 col = evalTransitions(vUv);

        // 2.45x Optical Glass Magnifier Loupe (barrel refraction + precision hairline rim, ZERO box)
        if (uLoupeStrength > 0.005) {
          float aspect = uRes.x / uRes.y;
          vec2 d = (vUv - uLoupeCenter) * vec2(aspect, 1.0);
          float r = length(d);
          float R = uLoupeRadius * aspect;
          if (r < R * 1.10) {
            float inner = 1.0 - smoothstep(R * 0.96, R, r);
            float rn = clamp(r / max(1e-5, R), 0.0, 1.0);
            // Barrel refractive magnification + slight peripheral chromatic glass dispersion
            float mag = 1.0 / uLoupeZoom * (1.0 + 0.14 * rn * rn);
            vec2 sampleUv = uLoupeTarget + (vUv - uLoupeCenter) * mag;
            vec3 glass = evalTransitions(sampleUv);
            glass.r = evalTransitions(sampleUv + (vUv - uLoupeCenter) * 0.008 * rn).r;
            glass.b = evalTransitions(sampleUv - (vUv - uLoupeCenter) * 0.008 * rn).b;
            // Grazing Fresnel glass rim tint
            glass += toLin(vec3(0.85, 0.72, 0.42)) * pow(rn, 6.0) * 0.08;
            col = mix(col, glass, inner * uLoupeStrength);
            float ring = exp(-pow((r - R) / max(0.0008, R * 0.014), 2.0));
            float ring2 = exp(-pow((r - R * 0.95) / max(0.0006, R * 0.005), 2.0));
            col += toLin(uTransColor) * (ring * 0.75 + ring2 * 0.25) * uLoupeStrength;
          }
        }

        vec3 srgb = toSrgb(col);
        // Invisible optical lower-third lens feather (max 16% density, zero visible box edge)
        if (uCaptionScrim > 0.002) {
          float yF = smoothstep(0.30, 0.07, vUv.y) * smoothstep(0.0, 0.035, vUv.y);
          float xF = smoothstep(0.54, 0.16, abs(vUv.x - 0.5));
          srgb *= 1.0 - 0.16 * yF * xF * uCaptionScrim;
        }
        gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const sceneAccum = new THREE.Scene(); const quadAccum = new THREE.Mesh(quadGeo, accumMat); sceneAccum.add(quadAccum);
  const sceneBH1 = new THREE.Scene(); sceneBH1.add(new THREE.Mesh(quadGeo, bloomH1));
  const sceneBV1 = new THREE.Scene(); sceneBV1.add(new THREE.Mesh(quadGeo, bloomV1));
  const sceneBH2 = new THREE.Scene(); sceneBH2.add(new THREE.Mesh(quadGeo, bloomH2));
  const sceneBV2 = new THREE.Scene(); sceneBV2.add(new THREE.Mesh(quadGeo, bloomV2));
  const sceneGradeA = new THREE.Scene(); sceneGradeA.add(new THREE.Mesh(quadGeo, gradeMatA));
  const sceneGradeB = new THREE.Scene(); sceneGradeB.add(new THREE.Mesh(quadGeo, gradeMatB));
  const sceneMaster = new THREE.Scene(); sceneMaster.add(new THREE.Mesh(quadGeo, nleMasterMat));

  // Radical-inverse Halton sequence (bases 2, 3) for shutter & lens subpixel jitter
  function halton(index, base) {
    let f = 1.0, r = 0.0, i = index;
    while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); }
    return r;
  }

  function renderSingleEvaluated(worldScene, camera, state, rtScene, rtPingIn, rtPingOut, rtBloom1, rtBloom2,
                                 bhMat, bvMat, gradeMat, sceneGrade, pingIndex) {
    renderer.setRenderTarget(rtScene);
    renderer.setClearColor(worldScene.userData.clearHex ?? 0x0d121a, 1.0);
    renderer.clear();
    renderer.render(worldScene, camera);

    // Accumulate subframe into ping-pong HDR buffer
    accumMat.uniforms.tCurr.value = rtScene.texture;
    accumMat.uniforms.tPrev.value = rtPingIn.texture;
    accumMat.uniforms.uBlend.value = 1.0;
    accumMat.uniforms.uFirst.value = pingIndex === 0 ? 1.0 : 0.0;
    renderer.setRenderTarget(rtPingOut);
    renderer.clear();
    renderer.render(sceneAccum, postCam);
    return rtPingOut;
  }

  function finishBloomAndGrade(rtAccum, rtBloom1, rtBloom2, bhMat, sceneBH, bvMat, sceneBV,
                               gradeMat, sceneGrade, rtDepthSrc, rtOut, state, camera, subCount, jx, jy) {
    bhMat.uniforms.tInput.value = rtAccum.texture;
    renderer.setRenderTarget(rtBloom1);
    renderer.clear();
    renderer.render(sceneBH, postCam);
    bvMat.uniforms.tInput.value = rtBloom1.texture;
    renderer.setRenderTarget(rtBloom2);
    renderer.clear();
    renderer.render(sceneBV, postCam);

    const p = state.postParams || {};
    const hasEmbed = updateEmbedTypographyCanvas(state.nle?.embedText || null);
    gradeMat.uniforms.tColor.value = rtAccum.texture;
    gradeMat.uniforms.tDepth.value = rtDepthSrc.depthTexture;
    gradeMat.uniforms.tBloom.value = rtBloom2.texture;
    gradeMat.uniforms.uHasEmbed.value = hasEmbed ? 1.0 : 0.0;
    gradeMat.uniforms.uEmbedDepthZ.value = state.nle?.embedText?.depthZ ?? (p.focusDist * 1.35);
    gradeMat.uniforms.uEmbedBlend.value = state.nle?.embedText?.opacity ?? 1.0;
    gradeMat.uniforms.uNear.value = camera.near;
    gradeMat.uniforms.uFar.value = camera.far;
    gradeMat.uniforms.uFocusDist.value = p.focusDist ?? camera.position.length();
    gradeMat.uniforms.uDofRange.value = p.dofRange ?? (p.focusDist * 0.35);
    gradeMat.uniforms.uMaxBlur.value = p.maxBlur ?? 5.0;
    gradeMat.uniforms.uBloomAmt.value = p.bloomAmt ?? 0.40;
    gradeMat.uniforms.uExposure.value = p.exposure ?? 1.12;
    gradeMat.uniforms.uTime.value = p.time ?? 0.0;
    gradeMat.uniforms.uColorEra.value = state.nle?.colorEra ?? 0.0;
    gradeMat.uniforms.uMonoMix.value = state.nle?.monoMix ?? 0.0;
    gradeMat.uniforms.uAudioSub.value = state.nle?.audioSub ?? 0.0;
    gradeMat.uniforms.uSubframes.value = subCount;
    gradeMat.uniforms.uVignette.value = p.vignette ?? 0.30;
    gradeMat.uniforms.uHalation.value = p.halation ?? 0.20;
    gradeMat.uniforms.uJitterSub.value.set(subCount > 1 ? jx : 0.0, subCount > 1 ? jy : 0.0);

    renderer.setRenderTarget(rtOut);
    renderer.clear();
    renderer.render(sceneGrade, postCam);
  }

  function renderShotWithShutter(worldScene, camera, evalFn, frame, baseState, isA, forceSingle = false, ownCenterState = null) {
    // Adaptive shutter: full Halton subframes on fast motion/transitions, 1 subframe on locked tripod stillness
    const centerState = ownCenterState || baseState;
    const motionEnergy = forceSingle ? 0.0 : (centerState.hud?.motionEnergy ?? 0.0);
    let subCount = 1;
    if (!forceSingle && maxSubframes > 1) {
      if (motionEnergy > 0.55) subCount = maxSubframes;
      else if (motionEnergy > 0.12) subCount = Math.min(2, maxSubframes);
    }

    const rtScene = isA ? rtShotA : rtShotB;
    const pingIn = isA ? rtPingA : rtPingC;
    const pingOut = isA ? rtPingB : rtPingD;
    const rtBloom1 = isA ? rtBloomA : rtBloomA2;
    const rtBloom2 = isA ? rtBloomB : rtBloomB2;
    const bhMat = isA ? bloomH1 : bloomH2;
    const bvMat = isA ? bloomV1 : bloomV2;
    const sceneBH = isA ? sceneBH1 : sceneBH2;
    const sceneBV = isA ? sceneBV1 : sceneBV2;
    const gradeMat = isA ? gradeMatA : gradeMatB;
    const sceneGrade = isA ? sceneGradeA : sceneGradeB;
    const rtOut = isA ? rtGradedA : rtGradedB;

    let lastState = centerState;
    const seedIdx = (Math.floor(frame) % 8) * 4 + 1;
    let jx = 0, jy = 0;
    for (let s = 0; s < subCount; s++) {
      if (s > 0 || ownCenterState) {
        // 180-deg shutter at 30 fps => ±0.5 frame exposure window!
        const subOffset = s === 0 ? 0.0 : (halton(s + 1, 2) - 0.5);
        lastState = evalFn(frame + subOffset);
      }
      // Alternate ping/pong via two renders into pingOut (read pingIn; then swap texture refs)
      if (s === 0) {
        accumMat.uniforms.tCurr.value = null;
      }
      renderer.setRenderTarget(rtScene);
      renderer.setClearColor(worldScene.userData.clearHex ?? 0x0d121a, 1.0);
      renderer.clear();
      renderer.render(worldScene, camera);

      accumMat.uniforms.tCurr.value = rtScene.texture;
      accumMat.uniforms.tPrev.value = pingIn.texture;
      accumMat.uniforms.uFirst.value = s === 0 ? 1.0 : 0.0;
      accumMat.uniforms.uBlend.value = 1.0;
      renderer.setRenderTarget(pingOut);
      renderer.render(sceneAccum, postCam);
      // Copy pingOut -> pingIn for next iteration (swap by copying uniform source on next pass)
      if (s < subCount - 1) {
        accumMat.uniforms.tPrev.value = pingOut.texture;
        accumMat.uniforms.tCurr.value = pingOut.texture;
        accumMat.uniforms.uFirst.value = 1.0;
        renderer.setRenderTarget(pingIn);
        renderer.render(sceneAccum, postCam);
      }
      if (s === subCount - 1) {
        jx = (halton(seedIdx, 2) - 0.5) * 0.85;
        jy = (halton(seedIdx, 3) - 0.5) * 0.85;
      }
    }
    finishBloomAndGrade(pingOut, rtBloom1, rtBloom2, bhMat, sceneBH, bvMat, sceneBV,
                        gradeMat, sceneGrade, rtScene, rtOut, centerState, camera, subCount, jx, jy);
    return lastState;
  }

  let lastStats = { subframesA: 1, subframesB: 0 };
  function renderMasterFrame(world, camera, director, frame, hudOpts = { showCaptions: true }) {
    const primaryState = director.evaluateFrame(frame, hudOpts);
    const trans = (!hudOpts.coverMode && primaryState.nle?.transition) ? primaryState.nle.transition : null;
    const worldScene = world.scene;

    if (trans && trans.active) {
      // Both shots evaluated closed-form at each subframe offset, each with its OWN optics/grade center state!
      const stA = director.evaluateShotOverride(frame, trans.outShotIdx, null, hudOpts);
      renderShotWithShutter(worldScene, camera,
        (sf) => director.evaluateShotOverride(sf, trans.outShotIdx, null, hudOpts),
        frame, stA, true, false, stA);
      const stB = director.evaluateShotOverride(frame, trans.inShotIdx, null, hudOpts);
      renderShotWithShutter(worldScene, camera,
        (sf) => director.evaluateShotOverride(sf, trans.inShotIdx, null, hudOpts),
        frame, stB, false, false, stB);
      // Restore primary world/camera state for HUD & external inspectors
      director.evaluateFrame(frame, hudOpts);
      nleMasterMat.uniforms.uTransMode.value = trans.mode;
      nleMasterMat.uniforms.uTransP.value = trans.progress;
      nleMasterMat.uniforms.uTransDir.value = trans.dir ?? 1.0;
      if (trans.color) nleMasterMat.uniforms.uTransColor.value.set(trans.color);
    } else {
      renderShotWithShutter(worldScene, camera, (sf) => director.evaluateFrame(sf, hudOpts), frame, primaryState, true,
        Boolean(hudOpts.coverMode || primaryState.hud?.isLoopSeam));
      nleMasterMat.uniforms.uTransMode.value = 0;
      nleMasterMat.uniforms.uTransP.value = 0.0;
    }

    const loupe = (!hudOpts.coverMode && primaryState.nle?.loupe) ? primaryState.nle.loupe : null;
    if (loupe && loupe.strength > 0.01) {
      nleMasterMat.uniforms.uLoupeStrength.value = loupe.strength;
      nleMasterMat.uniforms.uLoupeCenter.value.set(loupe.cx, loupe.cy);
      nleMasterMat.uniforms.uLoupeTarget.value.set(loupe.tx, loupe.ty);
      nleMasterMat.uniforms.uLoupeRadius.value = loupe.radius ?? 0.22;
      nleMasterMat.uniforms.uLoupeZoom.value = loupe.zoom ?? 2.45;
    } else {
      nleMasterMat.uniforms.uLoupeStrength.value = 0.0;
    }

    nleMasterMat.uniforms.uScopeBarH.value = 0.0; // Zero-Box Pure Cinema Law
    nleMasterMat.uniforms.uCaptionScrim.value = (hudOpts.coverMode || !hudOpts.showCaptions)
      ? 0.0 : (primaryState.nle?.captionScrim ?? 0.0);
    nleMasterMat.uniforms.uTime.value = primaryState.time ?? 0.0;

    renderer.setRenderTarget(null);
    renderer.render(sceneMaster, postCam);
    return primaryState;
  }

  return { renderMasterFrame, rtShotA, rtShotB, rtGradedA, hdrType };
}
