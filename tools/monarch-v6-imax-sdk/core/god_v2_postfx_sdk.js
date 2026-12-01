import * as THREE from 'three';
import { makeImaxMaterial } from './pbr_shadow_sdk.js';

/**
 * Monarch GOD V2 (V12.0) — Autonomous Ultra Monarch Chaos Optical, Lighting & Dual-FBO Engine
 * (`tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js`).
 *
 * Upgrades V10.5 with:
 *   1. True 16-Bit Half-Float (`RGBA16F`) Linear HDR Dual-FBO Render Targets (unclamped highlights).
 *   2. Screen-Space Horizon/Spiral Ambient Occlusion (`GTAO` 8-tap depth-aware micro-contact shadows).
 *   3. `makeGodV2Material`: Physical Subsurface Scattering (`uSubsurface` dermal/cloth/petal glow) + Grazing Velvet/Cotton Sheen (`uSheen`).
 *   4. 6 GPU Seam Transitions:
 *      - 1: Directional Whip-Shear + Kodak 2383 Halation Flash
 *      - 2: Z-Depth Radial Tunnel Punch
 *      - 3: Crystalline / Memory Luma Melt
 *      - 4: Vertical Gravity Crush
 *      - 5: Time-Shatter Voronoi Prism Refraction Wipe (GOD V2)
 *      - 6: Tear-Film / Rain-Droplet Bokeh Dissolve (GOD V2)
 *   5. Diegetic Rain-Droplet Peripheral Refraction (`uRainAmount`) + Sub-Bass Chromatic/Lens Pulse.
 *   6. Depth-Occluded (`tDepth`) 3D Monumental Background Sculptures (`uScopeCrop = 0.0` Pure Full-Bleed).
 *   7. Autonomous GPU Frame Silhouette & Clipping Gate (`inspectFrameSilhouetteGate`).
 */

export function makeGodV2Material(opts = {}) {
  const normOpts = { ...opts };
  if (normOpts.rimTint !== undefined && !Array.isArray(normOpts.rimTint)) {
    const rc = new THREE.Color(normOpts.rimTint);
    normOpts.rimTint = [rc.r, rc.g, rc.b];
  }
  const baseMat = makeImaxMaterial(normOpts);
  const sssStrength = opts.subsurface ?? 0.0;
  const sssColor = new THREE.Color(opts.subsurfaceColor ?? 0xff8a4c);
  const sheenStrength = opts.sheen ?? 0.0;
  const sheenColor = new THREE.Color(opts.sheenColor ?? 0xdbe6ff);

  baseMat.uniforms.uSubsurface = { value: sssStrength };
  baseMat.uniforms.uSubsurfaceColor = { value: sssColor };
  baseMat.uniforms.uSheen = { value: sheenStrength };
  baseMat.uniforms.uSheenColor = { value: sheenColor };

  if (sssStrength > 0.0001 || sheenStrength > 0.0001) {
    baseMat.fragmentShader = baseMat.fragmentShader
      .replace(
        'uniform float uOpacity;',
        `uniform float uOpacity;
        uniform float uSubsurface;
        uniform vec3 uSubsurfaceColor;
        uniform float uSheen;
        uniform vec3 uSheenColor;`
      )
      .replace(
        'gl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);',
        `if (uSubsurface > 0.001) {
          vec3 Nsss = normalize(vWorldNormal);
          vec3 Vsss = normalize(cameraPosition - vWorldPos);
          vec3 Lsss = normalize(uKeyDir);
          float backWrap = max(0.0, dot(Vsss, normalize(-Lsss + Nsss * 0.42)));
          float rimWrap = max(0.0, 0.55 - dot(Nsss, Lsss)) * 1.35;
          float sss = (pow(backWrap, 2.6) * 0.85 + rimWrap * 0.45) * uSubsurface;
          color += uSubsurfaceColor * uKeyColor * sss;
        }
        if (uSheen > 0.001) {
          vec3 Ns = normalize(vWorldNormal);
          vec3 Vs = normalize(cameraPosition - vWorldPos);
          float fres = pow(clamp(1.0 - abs(dot(Ns, Vs)), 0.0, 1.0), 3.6);
          color += uSheenColor * fres * uSheen;
        }
        gl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);`
      );
    baseMat.needsUpdate = true;
  }
  return baseMat;
}

export function createDepthOccluded3DTitleGodV2(renderer, opts = {}) {
  const {
    width = 1400,
    height = 460,
    planeW = 4.8,
    planeH = 1.58,
    fontFamily = 'Bebas Neue',
  } = opts;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;

  let lastKey = '';
  function setText(text, subText = '', colorHex = '#EEF5FF', accentHex = '#FFB703') {
    const key = `${text}|${subText}|${colorHex}|${accentHex}`;
    if (key === lastKey) return;
    lastKey = key;
    ctx.clearRect(0, 0, width, height);
    if (!text) {
      tex.needsUpdate = true;
      return;
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(4, 8, 18, 0.72)';
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 8;

    let fSize = subText ? 236 : 292;
    ctx.font = `400 ${fSize}px "${fontFamily}", Impact, sans-serif`;
    while (ctx.measureText(text).width > width * 0.90 && fSize > 86) {
      fSize -= 10;
      ctx.font = `400 ${fSize}px "${fontFamily}", Impact, sans-serif`;
    }

    const grad = ctx.createLinearGradient(0, height * 0.14, 0, height * 0.86);
    grad.addColorStop(0.0, '#FFFFFF');
    grad.addColorStop(0.55, colorHex);
    grad.addColorStop(1.0, accentHex);
    ctx.fillStyle = grad;
    ctx.fillText(text, width * 0.5, subText ? height * 0.42 : height * 0.50);

    if (subText) {
      ctx.font = '800 50px "Montserrat", sans-serif';
      ctx.fillStyle = accentHex;
      ctx.fillText(subText, width * 0.5, height * 0.80);
    }
    ctx.restore();
    tex.needsUpdate = true;
  }

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      tText: { value: tex },
      tSceneDepth: { value: null },
      uUseSceneDepth: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(1080, 1920) },
      uNear: { value: 0.1 },
      uFar: { value: 80.0 },
      uOpacity: { value: 0.90 },
      uDepthBias: { value: 0.04 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vViewZ;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewZ = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D tText;
      uniform sampler2D tSceneDepth;
      uniform float uUseSceneDepth;
      uniform vec2 uResolution;
      uniform float uNear;
      uniform float uFar;
      uniform float uOpacity;
      uniform float uDepthBias;
      varying vec2 vUv;
      varying float vViewZ;

      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
      }

      void main() {
        vec4 tx = texture2D(tText, vUv);
        if (tx.a < 0.015) discard;
        float vis = 1.0;
        if (uUseSceneDepth > 0.5) {
          vec2 screenUv = clamp(gl_FragCoord.xy / uResolution, 0.001, 0.999);
          float rawD = texture2D(tSceneDepth, screenUv).r;
          float sceneZ = linearizeDepth(rawD);
          vis = smoothstep(vViewZ - uDepthBias * 2.2, vViewZ + uDepthBias * 0.5, sceneZ);
          if (rawD >= 0.9995) vis = 1.0;
        }
        float a = tx.a * uOpacity * vis;
        if (a < 0.01) discard;
        vec3 linTxt = pow(max(tx.rgb, vec3(0.0)), vec3(2.2)) * 0.82;
        gl_FragColor = vec4(linTxt, a);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 30;
  return { mesh, mat, setText };
}

export function createGodV2CinemaComposer(renderer, width, height, composerOpts = {}) {
  const gl = renderer.getContext();
  const canHalfFloat = !!(gl && gl.getExtension('EXT_color_buffer_float'));
  const rtType = canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const isLinearHdr = (composerOpts.linearHdrScene !== false && canHalfFloat) ? 1.0 : 0.0;
  // V3 look: AgX + sRGB piecewise + FXAA. Opt-in, because it changes every pixel.
  const V3 = composerOpts.v3 === true;

  function makeSceneRT() {
    return new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: rtType,
      depthBuffer: true,
      depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
    });
  }

  const rtA = makeSceneRT();
  const rtB = makeSceneRT();
  const rtDepthPre = makeSceneRT();

  const bw = Math.max(64, Math.floor(width / 3));
  const bh = Math.max(64, Math.floor(height / 3));
  const rtTransition = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: rtType,
    depthBuffer: false,
  });
  const rtBloomA = new THREE.WebGLRenderTarget(bw, bh, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: rtType,
  });
  const rtBloomB = new THREE.WebGLRenderTarget(bw, bh, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: rtType,
  });

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vertCommon = `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  // Pass 1: Dual-FBO 6-Mode Seam Transition + GTAO Horizon Contact Shadowing
  const seamScene = new THREE.Scene();
  const seamMat = new THREE.ShaderMaterial({
    uniforms: {
      tSceneA: { value: rtA.texture },
      tSceneB: { value: rtB.texture },
      tDepthA: { value: rtA.depthTexture },
      tDepthB: { value: rtB.depthTexture },
      uTexel: { value: new THREE.Vector2(1.0 / width, 1.0 / height) },
      uNear: { value: 0.12 },
      uFar: { value: 90.0 },
      uGtaoStrength: { value: 0.42 },
      uTransMode: { value: 0 },
      uProgress: { value: 0.0 },
      uWhipDir: { value: new THREE.Vector2(1.0, 0.0) },
      uZoomCenter: { value: new THREE.Vector2(0.5, 0.5) },
      uZoomSign: { value: 1.0 },
      uFlashTint: { value: new THREE.Color(0xffc978) },
      uIsLinearHdr: { value: canHalfFloat ? 1.0 : 0.0 },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tSceneA;
      uniform sampler2D tSceneB;
      uniform sampler2D tDepthA;
      uniform sampler2D tDepthB;
      uniform vec2 uTexel;
      uniform float uNear;
      uniform float uFar;
      uniform float uGtaoStrength;
      uniform int uTransMode;
      uniform float uProgress;
      uniform vec2 uWhipDir;
      uniform vec2 uZoomCenter;
      uniform float uZoomSign;
      uniform vec3 uFlashTint;
      uniform float uIsLinearHdr;
      uniform float uV3;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          v += amp * noise2(p);
          p *= 2.04;
          amp *= 0.5;
        }
        return v;
      }

      vec2 voronoiCell(vec2 x) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float md = 8.0;
        vec2 mr = vec2(0.0);
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = vec2(hash21(n + g), hash21(n + g + vec2(17.3, 9.1)));
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md) {
              md = d;
              mr = r;
            }
          }
        }
        return vec2(sqrt(md), mr.x + mr.y);
      }

      float linZ(sampler2D dTex, vec2 uv) {
        float raw = texture2D(dTex, clamp(uv, 0.001, 0.999)).r;
        if (raw >= 0.9995) return uFar;
        float z = raw * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
      }

      // 8-Tap Golden-Spiral Screen-Space Horizon Contact Ambient Occlusion (GTAO)
      float computeGtao(sampler2D dTex, vec2 uv) {
        if (uGtaoStrength <= 0.001) return 1.0;
        float zc = linZ(dTex, uv);
        if (zc >= uFar * 0.88) return 1.0;
        float occ = 0.0;
        float radiusPx = clamp(18.0 / max(0.8, zc * 0.45), 2.5, 14.0);
        float jitter = hash21(uv * 913.7) * 6.283185;
        for (int i = 0; i < 8; i++) {
          float fi = float(i);
          float ang = jitter + fi * 2.39996323;
          float r = radiusPx * sqrt((fi + 0.5) / 8.0);
          vec2 sUv = uv + vec2(cos(ang), sin(ang) * 0.5625) * uTexel * r;
          float zs = linZ(dTex, sUv);
          float dz = zc - zs;
          float rangeCheck = smoothstep(0.0, 1.0, 0.55 / (abs(dz) + 0.08));
          occ += step(0.018, dz) * rangeCheck * clamp(dz * 3.2, 0.0, 1.0);
        }
        float ao = 1.0 - clamp((occ / 8.0) * uGtaoStrength, 0.0, 0.52);
        return ao;
      }

      vec3 fetchGtaoColor(sampler2D cTex, sampler2D dTex, vec2 uv) {
        vec2 cUv = clamp(uv, 0.002, 0.998);
        vec3 col = texture2D(cTex, cUv).rgb;
        float ao = computeGtao(dTex, cUv);
        return col * ao;
      }

      vec3 sampleDirectional(sampler2D tex, sampler2D dTex, vec2 uv, vec2 dir, float amt) {
        vec3 acc = vec3(0.0);
        float wsum = 0.0;
        for (int i = -4; i <= 4; i++) {
          float fi = float(i) / 4.0;
          float w = 1.0 - abs(fi) * 0.42;
          vec2 sUv = clamp(uv + dir * fi * amt, 0.002, 0.998);
          acc += texture2D(tex, sUv).rgb * w;
          wsum += w;
        }
        float ao = computeGtao(dTex, uv);
        return (acc / wsum) * ao;
      }

      void main() {
        float p = clamp(uProgress, 0.0, 1.0);
        if (uTransMode == 0 || p <= 0.0005) {
          gl_FragColor = vec4(fetchGtaoColor(tSceneA, tDepthA, vUv), 1.0);
          return;
        }
        if (p >= 0.9995) {
          gl_FragColor = vec4(fetchGtaoColor(tSceneB, tDepthB, vUv), 1.0);
          return;
        }

        float s = p * p * (3.0 - 2.0 * p);
        float bell = sin(p * 3.14159265);
        vec3 outCol = vec3(0.0);

        if (uTransMode == 1) {
          vec2 dir = normalize(uWhipDir + vec2(1e-5));
          vec2 uvA = vUv - dir * (s * 0.46);
          vec2 uvB = vUv + dir * ((1.0 - s) * 0.46);
          float blurAmt = bell * 0.092;
          vec3 colA = sampleDirectional(tSceneA, tDepthA, uvA, dir, blurAmt);
          vec3 colB = sampleDirectional(tSceneB, tDepthB, uvB, dir, blurAmt);
          outCol = mix(colA, colB, s);
          outCol += uFlashTint * pow(bell, 2.2) * 0.24;
        } else if (uTransMode == 2) {
          vec2 dUv = vUv - uZoomCenter;
          float scaleA = (uZoomSign > 0.0) ? (1.0 - s * 0.56) : (1.0 + s * 0.80);
          float scaleB = (uZoomSign > 0.0) ? (1.68 - s * 0.68) : (0.52 + s * 0.48);
          vec2 uvA = uZoomCenter + dUv * scaleA;
          vec2 uvB = uZoomCenter + dUv * scaleB;
          vec2 radDir = dUv * bell * 0.22;
          vec3 colA = sampleDirectional(tSceneA, tDepthA, uvA, radDir, 1.0);
          vec3 colB = sampleDirectional(tSceneB, tDepthB, uvB, radDir, 1.0);
          outCol = mix(colA, colB, s);
          outCol += uFlashTint * pow(bell, 2.8) * 0.16;
        } else if (uTransMode == 3) {
          float n = fbm(vUv * vec2(7.5, 13.0));
          vec3 cA = fetchGtaoColor(tSceneA, tDepthA, vUv + vec2(n - 0.5) * bell * 0.028);
          vec3 cB = fetchGtaoColor(tSceneB, tDepthB, vUv - vec2(n - 0.5) * bell * 0.028);
          float lumaA = dot(cA, vec3(0.299, 0.587, 0.114));
          float mask = smoothstep(s - 0.18, s + 0.18, (n * 0.62 + lumaA * 0.38));
          float edge = (1.0 - abs(mask * 2.0 - 1.0)) * bell;
          outCol = mix(cB, cA, mask) + uFlashTint * pow(edge, 1.8) * 0.42;
        } else if (uTransMode == 4) {
          vec2 dir = vec2(0.0, -1.0);
          vec2 uvA = vUv + vec2(0.0, s * 0.44);
          vec2 uvB = vUv - vec2(0.0, (1.0 - s) * 0.44);
          vec3 cA = sampleDirectional(tSceneA, tDepthA, uvA, dir, bell * 0.082);
          vec3 cB = sampleDirectional(tSceneB, tDepthB, uvB, dir, bell * 0.082);
          outCol = mix(cA, cB, s) + uFlashTint * pow(bell, 2.5) * 0.20;
        } else if (uTransMode == 5) {
          // GOD V2 Mode 5: Time-Shatter Voronoi Prism Refraction Wipe
          vec2 vc = voronoiCell(vUv * vec2(6.0, 10.5));
          float cellMask = smoothstep(s - 0.22, s + 0.22, vc.x * 0.85 + 0.15);
          vec2 refractOff = vec2(vc.y, vc.x - 0.4) * bell * 0.055;
          vec3 cA = fetchGtaoColor(tSceneA, tDepthA, vUv + refractOff);
          vec3 cB = fetchGtaoColor(tSceneB, tDepthB, vUv - refractOff * 0.8);
          float prismEdge = smoothstep(0.08, 0.0, abs(vc.x - s)) * bell;
          outCol = mix(cB, cA, cellMask) + uFlashTint * prismEdge * 0.55;
        } else if (uTransMode == 6) {
          // GOD V2 Mode 6: Tear-Film / Rain-Droplet Bokeh Dissolve
          float drop = fbm(vUv * vec2(11.0, 19.0) + vec2(0.0, s * 2.4));
          vec2 ripple = vec2(drop - 0.5, fbm(vUv * 15.0) - 0.5) * bell * 0.045;
          vec3 cA = sampleDirectional(tSceneA, tDepthA, vUv + ripple, vec2(0.0, 1.0), bell * 0.038);
          vec3 cB = sampleDirectional(tSceneB, tDepthB, vUv - ripple, vec2(0.0, 1.0), bell * 0.038);
          outCol = mix(cA, cB, s) + uFlashTint * pow(bell, 2.4) * 0.12;
        } else if (uTransMode == 7) {
          // V14.0 SINGULARITY Mode 7: Speed-Ramp Z-Portal Match-Through (Zack D. / MagnatesMedia)
          vec2 centered = vUv - vec2(0.5);
          vec2 aspectVec = vec2(centered.x, centered.y * 1.777);
          float dist = length(aspectVec);
          float portalRadius = pow(s, 1.25) * 1.28;
          vec2 uvA = vec2(0.5) + centered / (1.0 + s * 1.45);
          vec2 uvB = vec2(0.5) + centered * mix(1.55, 1.0, s);
          vec2 radDir = dist > 0.0001 ? centered / dist : vec2(0.0);
          vec3 cA = sampleDirectional(tSceneA, tDepthA, uvA, radDir, bell * 0.075);
          vec3 cB = sampleDirectional(tSceneB, tDepthB, uvB, -radDir, bell * 0.055);
          float portalMask = 1.0 - smoothstep(portalRadius - 0.11, portalRadius + 0.06, dist);
          float ringGlow = exp(-pow((dist - portalRadius) / 0.055, 2.0)) * bell;
          outCol = mix(cA, cB, portalMask) + uFlashTint * ringGlow * 0.85;
        } else {
          // V14.0 SINGULARITY Mode 8: 35mm Analog Film-Burn & Shutter Halation Whip (Iman Gadzhi / Noir)
          float burnNoise = fbm(vUv * vec2(4.2, 6.8) + vec2(s * 2.1, -s * 1.3));
          vec2 whipOff = vec2((s - 0.5) * bell * 0.12, 0.0);
          vec3 cA = sampleDirectional(tSceneA, tDepthA, vUv + whipOff, vec2(1.0, 0.0), bell * 0.065);
          vec3 cB = sampleDirectional(tSceneB, tDepthB, vUv - whipOff, vec2(-1.0, 0.0), bell * 0.065);
          float burnMask = smoothstep(s - 0.24, s + 0.24, burnNoise * 0.55 + vUv.x * 0.45);
          float flare = pow(bell, 1.45) * smoothstep(0.22, 0.85, burnNoise);
          vec3 celluloidBurn = mix(vec3(1.0, 0.24, 0.04), uFlashTint, 0.45) * flare * 1.15;
          outCol = mix(cB, cA, burnMask) + celluloidBurn;
        }

        gl_FragColor = vec4(max(outCol, vec3(0.0)), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  seamScene.add(new THREE.Mesh(quadGeo, seamMat));

  // Pass 2 & 3: Dual-Pass Panavision Anamorphic Halation & Specular Bloom
  const bloomSceneH = new THREE.Scene();
  const bloomSceneV = new THREE.Scene();
  const bloomHorizMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: rtTransition.texture },
      uTexel: { value: new THREE.Vector2(1.0 / bw, 1.0 / bh) },
      uIsLinearHdr: { value: isLinearHdr },
      uV3: { value: V3 ? 1.0 : 0.0 },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform vec2 uTexel;
      uniform float uIsLinearHdr;
      uniform float uV3;
      varying vec2 vUv;
      vec3 brightExtract(vec2 uv) {
        vec3 s = max(vec3(0.0), texture2D(tInput, clamp(uv, 0.001, 0.999)).rgb);
        vec3 lin = (uIsLinearHdr > 0.5) ? s : (s * s);
        float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
        float knee = (uIsLinearHdr > 0.5)
          ? smoothstep(1.02, 2.65, lum)
          : smoothstep(0.55, 1.35, lum);
        return min(lin * knee, vec3(5.0));
      }
      void main() {
        float dx = uTexel.x * 2.45;
        vec3 acc = brightExtract(vUv) * 0.227027;
        acc += (brightExtract(vUv + vec2(dx * 1.4, 0.0)) + brightExtract(vUv - vec2(dx * 1.4, 0.0))) * 0.194594;
        acc += (brightExtract(vUv + vec2(dx * 3.2, 0.0)) + brightExtract(vUv - vec2(dx * 3.2, 0.0))) * 0.121621;
        acc += (brightExtract(vUv + vec2(dx * 5.4, 0.0)) + brightExtract(vUv - vec2(dx * 5.4, 0.0))) * 0.054054;
        acc += (brightExtract(vUv + vec2(dx * 8.0, 0.0)) + brightExtract(vUv - vec2(dx * 8.0, 0.0))) * 0.016216;
        gl_FragColor = vec4(acc * 0.5, 1.0);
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
        float dy = uTexel.y * 1.25;
        vec3 acc = texture2D(tInput, vUv).rgb * 0.227027;
        acc += (texture2D(tInput, vUv + vec2(0.0, dy * 1.4)).rgb + texture2D(tInput, vUv - vec2(0.0, dy * 1.4)).rgb) * 0.194594;
        acc += (texture2D(tInput, vUv + vec2(0.0, dy * 3.2)).rgb + texture2D(tInput, vUv - vec2(0.0, dy * 3.2)).rgb) * 0.121621;
        acc += (texture2D(tInput, vUv + vec2(0.0, dy * 5.0)).rgb + texture2D(tInput, vUv - vec2(0.0, dy * 5.0)).rgb) * 0.070270;
        gl_FragColor = vec4(acc, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  bloomSceneH.add(new THREE.Mesh(quadGeo, bloomHorizMat));
  bloomSceneV.add(new THREE.Mesh(quadGeo, bloomVertMat));

  // Pass 4: Final Vogel Bokeh DoF + Diegetic Rain Droplets + Kodak 2383 ACES Filmic + Audio-Coupled Optics
  const finalScene = new THREE.Scene();
  const finalMat = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: rtTransition.texture },
      tDepth: { value: rtA.depthTexture },
      tBloom: { value: rtBloomB.texture },
      uResolution: { value: new THREE.Vector2(width, height) },
      uNear: { value: 0.12 },
      uFar: { value: 90.0 },
      uFocusDist: { value: 3.5 },
      uAperture: { value: 0.0022 },
      uBloomStrength: { value: 0.40 },
      uExposure: { value: 1.08 },
      uTime: { value: 0.0 },
      uVignette: { value: 0.26 },
      uGrain: { value: 0.011 },
      uChromatic: { value: 0.0014 },
      uMotionVec: { value: new THREE.Vector2(0.0, 0.0) },
      uAudioSub: { value: 0.0 },
      uAudioTrans: { value: 0.0 },
      uRainAmount: { value: 0.0 },
      uWarmMemoryMix: { value: 0.0 },
      uScopeCrop: { value: 0.0 },
      uIsLinearHdr: { value: isLinearHdr },
      uV3: { value: V3 ? 1.0 : 0.0 },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform sampler2D tBloom;
      uniform vec2 uResolution;
      uniform float uNear;
      uniform float uFar;
      uniform float uFocusDist;
      uniform float uAperture;
      uniform float uBloomStrength;
      uniform float uExposure;
      uniform float uTime;
      uniform float uVignette;
      uniform float uGrain;
      uniform float uChromatic;
      uniform vec2 uMotionVec;
      uniform float uAudioSub;
      uniform float uAudioTrans;
      uniform float uRainAmount;
      uniform float uWarmMemoryMix;
      uniform float uScopeCrop;
      uniform float uIsLinearHdr;
      uniform float uV3;
      varying vec2 vUv;

      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
      }

      vec3 decodeLin(vec3 s) {
        vec3 c = max(vec3(0.0), s);
        return (uIsLinearHdr > 0.5) ? c : (c * c);
      }

      // --- V3: AgX view transform (Sobotka / Filament fit) + true sRGB encode ----
      vec3 agxContrast(vec3 x) {
        vec3 x2 = x * x;
        vec3 x4 = x2 * x2;
        return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4
             - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
      }
      // Verbatim port of three's AgXToneMapping (r174 shader chunk), including the
      // Rec.2020 gamut round-trip and the final 2.2 linearisation. The earlier
      // hand-rolled fit skipped those and produced a milky frame.
      vec3 agxLook(vec3 color) {
        const mat3 AgXInsetMatrix = mat3(
          vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
          vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
          vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ));
        const mat3 AgXOutsetMatrix = mat3(
          vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826 ),
          vec3( -0.11060664309660323, 1.157823702216272, -0.11060664309660294 ),
          vec3( -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 ));
        const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
          vec3( 0.6274, 0.0691, 0.0164 ),
          vec3( 0.3293, 0.9195, 0.0880 ),
          vec3( 0.0433, 0.0113, 0.8956 ));
        const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
          vec3( 1.6605, -0.1246, -0.0182 ),
          vec3( -0.5876, 1.1329, -0.1006 ),
          vec3( -0.0728, -0.0083, 1.1187 ));
        const float AgxMinEv = -12.47393;
        const float AgxMaxEv = 4.026069;
        color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
        color = AgXInsetMatrix * color;
        color = max(color, vec3(1e-10));
        color = log2(color);
        color = (color - AgxMinEv) / (AgxMaxEv - AgxMinEv);
        color = clamp(color, 0.0, 1.0);
        color = agxContrast(color);
        color = AgXOutsetMatrix * color;
        color = pow(max(vec3(0.0), color), vec3(2.2));
        color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
        return clamp(color, 0.0, 1.0);
      }

      vec3 srgbEncode(vec3 c) {
        c = clamp(c, 0.0, 1.0);
        return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      }

      vec3 acesFilm(vec3 x) {
        return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      }

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      vec2 rainDropletRefract(vec2 uv, float t, float amt) {
        if (amt <= 0.001) return vec2(0.0);
        float edgeMask = smoothstep(0.18, 0.52, length(uv - 0.5));
        vec2 grid = uv * vec2(9.0, 16.0) + vec2(0.0, t * 0.65);
        vec2 id = floor(grid);
        vec2 f = fract(grid) - 0.5;
        float rnd = hash12(id);
        if (rnd < 0.68) return vec2(0.0);
        f.y += sin(t * 2.1 + rnd * 6.28) * 0.18;
        float d = length(f * vec2(1.0, 0.65));
        float drop = smoothstep(0.24, 0.04, d);
        return f * drop * edgeMask * amt * 0.035;
      }

      void main() {
        if (uScopeCrop > 0.001 && (vUv.y < uScopeCrop || vUv.y > 1.0 - uScopeCrop)) {
          gl_FragColor = vec4(0.015, 0.018, 0.024, 1.0);
          return;
        }

        vec2 center = vec2(0.5);
        float subZoom = 1.0 - uAudioSub * 0.007;
        vec2 rainOff = rainDropletRefract(vUv, uTime, uRainAmount);
        vec2 baseUv = clamp(center + (vUv - center) * subZoom + rainOff, 0.002, 0.998);

        float aspect = uResolution.x / uResolution.y;
        float rawDepth = texture2D(tDepth, baseUv).r;
        float viewZ = linearizeDepth(rawDepth);
        float coc = clamp(abs(viewZ - uFocusDist) * uAperture, 0.0, 0.009);
        if (rawDepth > 0.999) coc *= 0.45;

        // Cat-eye peripheral squeeze on Vogel bokeh + Chromatic dispersion
        vec2 radVec = baseUv - center;
        float rad2 = dot(radVec, radVec);
        vec2 caOff = radVec * rad2 * (uChromatic + uAudioSub * 0.0018) * 2.2;

        vec3 colLin = decodeLin(texture2D(tColor, baseUv).rgb);
        float wSum = 1.0;

        for (int i = 1; i <= 12; i++) {
          float fi = float(i);
          float r = sqrt(fi / 12.0) * coc;
          float theta = fi * 2.39996323;
          vec2 catEye = vec2(1.0 - rad2 * 0.25, 1.0);
          vec2 off = vec2(cos(theta), sin(theta) * aspect) * catEye * r;
          vec2 sUv = clamp(baseUv + off, 0.002, 0.998);
          float sZ = linearizeDepth(texture2D(tDepth, sUv).r);
          float w = (sZ >= viewZ - 0.35) ? 1.0 : 0.32;
          colLin += decodeLin(texture2D(tColor, sUv).rgb) * w;
          wSum += w;
        }
        colLin /= wSum;

        if (uChromatic > 0.0001) {
          float rCh = decodeLin(texture2D(tColor, clamp(baseUv + caOff, 0.002, 0.998)).rgb).r;
          float bCh = decodeLin(texture2D(tColor, clamp(baseUv - caOff, 0.002, 0.998)).rgb).b;
          colLin.r = mix(colLin.r, rCh, 0.56);
          colLin.b = mix(colLin.b, bCh, 0.56);
        }

        float mLen = length(uMotionVec);
        if (mLen > 0.00035) {
          vec2 mv = clamp(uMotionVec, vec2(-0.022), vec2(0.022));
          vec3 mAcc = colLin * 0.30;
          for (int k = 1; k <= 3; k++) {
            float fk = float(k) / 3.0;
            float mw = (k == 1) ? 0.16 : ((k == 2) ? 0.11 : 0.08);
            mAcc += decodeLin(texture2D(tColor, clamp(baseUv + mv * fk * 0.5, 0.002, 0.998)).rgb) * mw;
            mAcc += decodeLin(texture2D(tColor, clamp(baseUv - mv * fk * 0.5, 0.002, 0.998)).rgb) * mw;
          }
          colLin = mAcc;
        }

        // Panavision Anamorphic Bloom + Kodak 2383 Halation
        vec3 bloom = texture2D(tBloom, baseUv).rgb * 2.0;
        float dynBloom = uBloomStrength + uAudioTrans * 0.12 + uAudioSub * 0.08;
        colLin += bloom * dynBloom * vec3(1.06, 0.96, 0.88);
        colLin += vec3(bloom.r * 0.16, bloom.g * 0.04, 0.0) * dynBloom;

        // Kodak 2383 Split-Tone + Optional Nostalgic Memory Gold Lift
        float lum = dot(colLin, vec3(0.2126, 0.7152, 0.0722));
        vec3 shadowTint = mix(vec3(0.92, 0.96, 1.07), vec3(1.04, 0.96, 0.86), uWarmMemoryMix);
        vec3 highTint = vec3(1.05, 1.00, 0.93);
        colLin *= mix(shadowTint, highTint, smoothstep(0.02, 0.58, lum));

        float dist = length((baseUv - 0.5) * vec2(1.0, 1.24));
        colLin *= 1.0 - smoothstep(0.36, 0.98, dist) * uVignette;

        float g = (hash12(baseUv * uResolution + fract(uTime * 37.0) * 100.0) - 0.5) * uGrain;

        if (uV3 > 0.5) {
          // Applied here, not via renderer.toneMapping: the scene targets stay linear,
          // so there is exactly one view transform in the whole chain.
          vec3 outAgx = srgbEncode(agxLook(colLin * uExposure));
          gl_FragColor = vec4(clamp(outAgx + vec3(g), 0.0, 1.0), 1.0);
          return;
        }

        vec3 mapped = acesFilm(colLin * uExposure);
        vec3 outSrgb = pow(max(mapped, vec3(0.0)), vec3(1.0 / 2.2));
        outSrgb = clamp(outSrgb + vec3(g), 0.0, 1.0);

        gl_FragColor = vec4(outSrgb, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  finalScene.add(new THREE.Mesh(quadGeo, finalMat));

  // ---- V3 anti-aliasing: the composer had no AA stage at all -----------------
  const rtScreen = V3 ? new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false,
  }) : null;
  const fxaaScene = new THREE.Scene();
  const fxaaMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uTexel: { value: new THREE.Vector2(1 / width, 1 / height) },
    },
    vertexShader: vertCommon,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        vec3 nw = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
        vec3 ne = texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
        vec3 sw = texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
        vec3 se = texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
        vec3 m  = texture2D(tDiffuse, vUv).rgb;
        vec3 lw = vec3(0.299, 0.587, 0.114);
        float lnw = dot(nw, lw), lne = dot(ne, lw), lsw = dot(sw, lw), lse = dot(se, lw), lm = dot(m, lw);
        float lmin = min(lm, min(min(lnw, lne), min(lsw, lse)));
        float lmax = max(lm, max(max(lnw, lne), max(lsw, lse)));
        vec2 dir = vec2(-((lnw + lne) - (lsw + lse)), ((lnw + lsw) - (lne + lse)));
        float reduce = max((lnw + lne + lsw + lse) * 0.0078125, 0.0078125);
        float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
        dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * uTexel;
        vec3 rgbA = 0.5 * (texture2D(tDiffuse, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
                           texture2D(tDiffuse, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
        vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tDiffuse, vUv + dir * -0.5).rgb +
                                         texture2D(tDiffuse, vUv + dir * 0.5).rgb);
        float lb = dot(rgbB, lw);
        gl_FragColor = vec4((lb < lmin || lb > lmax) ? rgbA : rgbB, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  if (V3) {
    fxaaScene.add(new THREE.Mesh(quadGeo, fxaaMat));
    fxaaMat.uniforms.tDiffuse.value = rtScreen.texture;
  }

  return {
    rtA,
    rtB,
    rtDepthPre,
    seamMat,
    finalMat,
    canHalfFloat,
    composePreRendered(camA, camB, transOpts = null, opts = {}) {
      if (!transOpts || !transOpts.mode) {
        seamMat.uniforms.tDepthA.value = rtA.depthTexture;
        seamMat.uniforms.uNear.value = camA.near;
        seamMat.uniforms.uFar.value = camA.far;
        seamMat.uniforms.uGtaoStrength.value = opts.gtaoStrength ?? 0.42;
        seamMat.uniforms.uTransMode.value = 0;
        seamMat.uniforms.uProgress.value = 0.0;
        renderer.setRenderTarget(rtTransition);
        renderer.render(seamScene, postCam);
        this._finishComposite(camA, rtA.depthTexture, opts);
        return;
      }
      const p = THREE.MathUtils.clamp(transOpts.progress ?? 0.5, 0.0, 1.0);
      seamMat.uniforms.tDepthA.value = rtA.depthTexture;
      seamMat.uniforms.tDepthB.value = rtB.depthTexture;
      seamMat.uniforms.uNear.value = p < 0.5 ? camA.near : camB.near;
      seamMat.uniforms.uFar.value = p < 0.5 ? camA.far : camB.far;
      seamMat.uniforms.uGtaoStrength.value = opts.gtaoStrength ?? 0.42;
      seamMat.uniforms.uTransMode.value = transOpts.mode ?? 1;
      seamMat.uniforms.uProgress.value = p;
      if (transOpts.whipDir) seamMat.uniforms.uWhipDir.value.set(transOpts.whipDir[0], transOpts.whipDir[1]);
      if (transOpts.zoomCenter) seamMat.uniforms.uZoomCenter.value.set(transOpts.zoomCenter[0], transOpts.zoomCenter[1]);
      seamMat.uniforms.uZoomSign.value = transOpts.zoomSign ?? 1.0;
      if (transOpts.flashTint != null) seamMat.uniforms.uFlashTint.value.setHex(transOpts.flashTint);

      renderer.setRenderTarget(rtTransition);
      renderer.render(seamScene, postCam);
      const activeCam = p < 0.5 ? camA : camB;
      const activeDepth = p < 0.5 ? rtA.depthTexture : rtB.depthTexture;
      this._finishComposite(activeCam, activeDepth, opts);
    },
    renderSingle(scene, camera, opts = {}) {
      renderer.setRenderTarget(rtA);
      renderer.clear();
      renderer.render(scene, camera);

      seamMat.uniforms.tDepthA.value = rtA.depthTexture;
      seamMat.uniforms.uNear.value = camera.near;
      seamMat.uniforms.uFar.value = camera.far;
      seamMat.uniforms.uGtaoStrength.value = opts.gtaoStrength ?? 0.42;
      seamMat.uniforms.uTransMode.value = 0;
      seamMat.uniforms.uProgress.value = 0.0;
      renderer.setRenderTarget(rtTransition);
      renderer.render(seamScene, postCam);

      this._finishComposite(camera, rtA.depthTexture, opts);
    },
    renderDualTransition(sceneA, camA, sceneB, camB, transOpts = {}, opts = {}) {
      renderer.setRenderTarget(rtA);
      renderer.clear();
      renderer.render(sceneA, camA);

      renderer.setRenderTarget(rtB);
      renderer.clear();
      renderer.render(sceneB, camB);

      const p = THREE.MathUtils.clamp(transOpts.progress ?? 0.5, 0.0, 1.0);
      seamMat.uniforms.tDepthA.value = rtA.depthTexture;
      seamMat.uniforms.tDepthB.value = rtB.depthTexture;
      seamMat.uniforms.uNear.value = p < 0.5 ? camA.near : camB.near;
      seamMat.uniforms.uFar.value = p < 0.5 ? camA.far : camB.far;
      seamMat.uniforms.uGtaoStrength.value = opts.gtaoStrength ?? 0.42;
      seamMat.uniforms.uTransMode.value = transOpts.mode ?? 1;
      seamMat.uniforms.uProgress.value = p;
      if (transOpts.whipDir) seamMat.uniforms.uWhipDir.value.set(transOpts.whipDir[0], transOpts.whipDir[1]);
      if (transOpts.zoomCenter) seamMat.uniforms.uZoomCenter.value.set(transOpts.zoomCenter[0], transOpts.zoomCenter[1]);
      seamMat.uniforms.uZoomSign.value = transOpts.zoomSign ?? 1.0;
      if (transOpts.flashTint != null) seamMat.uniforms.uFlashTint.value.setHex(transOpts.flashTint);

      renderer.setRenderTarget(rtTransition);
      renderer.render(seamScene, postCam);

      const activeCam = p < 0.5 ? camA : camB;
      const activeDepth = p < 0.5 ? rtA.depthTexture : rtB.depthTexture;
      this._finishComposite(activeCam, activeDepth, opts);
    },
    _finishComposite(camera, depthTex, opts) {
      renderer.setRenderTarget(rtBloomA);
      renderer.render(bloomSceneH, postCam);
      renderer.setRenderTarget(rtBloomB);
      renderer.render(bloomSceneV, postCam);

      const u = finalMat.uniforms;
      u.tDepth.value = depthTex;
      u.uNear.value = camera.near;
      u.uFar.value = camera.far;
      if (opts.focusDist !== undefined) u.uFocusDist.value = opts.focusDist;
      if (opts.aperture !== undefined) u.uAperture.value = opts.aperture;
      if (opts.bloomStrength !== undefined) u.uBloomStrength.value = opts.bloomStrength;
      if (opts.exposure !== undefined) u.uExposure.value = opts.exposure;
      if (opts.time !== undefined) u.uTime.value = opts.time;
      if (opts.vignette !== undefined) u.uVignette.value = opts.vignette;
      if (opts.grain !== undefined) u.uGrain.value = opts.grain;
      if (opts.chromatic !== undefined) u.uChromatic.value = opts.chromatic;
      if (opts.motionVec !== undefined) u.uMotionVec.value.set(opts.motionVec[0], opts.motionVec[1]);
      else u.uMotionVec.value.set(0.0, 0.0);
      u.uAudioSub.value = opts.audioSub ?? 0.0;
      u.uAudioTrans.value = opts.audioTrans ?? 0.0;
      u.uRainAmount.value = opts.rainAmount ?? 0.0;
      u.uWarmMemoryMix.value = opts.warmMemoryMix ?? 0.0;
      u.uScopeCrop.value = opts.scopeCrop ?? 0.0;

      if (V3) {
        renderer.setRenderTarget(rtScreen);
        renderer.render(finalScene, postCam);
        renderer.setRenderTarget(null);
        renderer.render(fxaaScene, postCam);
      } else {
        renderer.setRenderTarget(null);
        renderer.render(finalScene, postCam);
      }
    },
    v3: V3,
  };
}

export function inspectFrameSilhouetteGate(gl, width, height) {
  const buf = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  let sumLuma = 0.0;
  let brightCount = 0;
  let cxSum = 0.0;
  let cySum = 0.0;
  const step = 4;
  let samples = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * buf[idx] + 0.587 * buf[idx + 1] + 0.114 * buf[idx + 2];
      sumLuma += lum;
      samples++;
      if (lum > 72.0) {
        brightCount++;
        cxSum += x / width;
        cySum += 1.0 - y / height;
      }
    }
  }
  const meanLuma = sumLuma / Math.max(1, samples);
  const brightRatio = brightCount / Math.max(1, samples);
  return {
    meanLuma: Number(meanLuma.toFixed(2)),
    brightRatio: Number(brightRatio.toFixed(4)),
    centroidX: brightCount > 0 ? Number((cxSum / brightCount).toFixed(3)) : 0.5,
    centroidY: brightCount > 0 ? Number((cySum / brightCount).toFixed(3)) : 0.5,
  };
}
