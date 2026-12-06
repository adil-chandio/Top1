import * as THREE from 'three';
import { LaowaOpticsV18 } from './optics_laowa_v18.js';

/**
 * MONARCH CAM V18 — LAOWA PHYSICAL OPTICS + 0.03 ms HIGH-SPEED FLASH NLE COMPOSITOR
 *
 * Replaces V17's generic 9-blade CoC + post-tonemap dither grade with the EXACT approved
 * V18 Laowa 25mm f/2.8 object-space NA pipeline (8-blade gather + front-magenta/rear-green LoCA
 * + Abbe Airy MTF + 5-level HDR bloom/halation + linear pre-tonemap Poisson photon noise +
 * highlight-desaturating ACES + rectangular rear-baffle vignette + clean-room ETD SEM).
 *
 * Pillar 5 Shutter Truth:
 *   - Catapult / gear-spin / tendon / schlieren / fracture shots expose at 0.03 ms flash
 *     (5,000-30,000 fps high-speed truth -> subCount = 1, CRISP frozen teeth & tarsi, zero 16.7 ms smear).
 *   - Calm canopy / studio / archive shots keep adaptive Halton(2,3) 180-deg cinema shutter.
 * Preserves all 6 V17 linear-coded GPU transitions, 2.45x barrel loupe, invisible caption feather,
 * and 3D depth-occluded monumental Bebas typography (now composited BEFORE physical lens DOF/bloom).
 */

// Per-set object-space numerical aperture & SEM defaults (real working-distance physics)
const SET_OPTICS_V18 = {
  TROCHANTER_MICRON_STAGE:      { na: 0.068, maxCoC: 16, loca: 0.10, dof: 1.0 },
  DEW_NETTLE_CANOPY:            { na: 0.046, maxCoC: 18, loca: 0.09, dof: 1.0 },
  CHITIN_STEEL_MORPH_ATELIER:   { na: 0.065, maxCoC: 15, loca: 0.10, dof: 1.0 },
  ADULT_COXA_FRICTION_STAGE:    { na: 0.060, maxCoC: 15, loca: 0.09, dof: 1.0 },
  FINAL_MOULT_CATHEDRAL:        { na: 0.040, maxCoC: 15, loca: 0.08, dof: 1.0 },
  INSTAR_REGENERATION_VAULT:    { na: 0.038, maxCoC: 14, loca: 0.08, dof: 1.0 },
  TENDON_REENACTMENT_BENCH:     { na: 0.028, maxCoC: 12, loca: 0.06, dof: 1.0 },
  BALLISTIC_SCHLIEREN_BAY:      { na: 0.006, maxCoC: 7,  loca: 0.03, dof: 1.0 },
  ARCHIVE_TO_MICROCT_TUNNEL:    { na: 0.018, maxCoC: 11, loca: 0.05, dof: 1.0 },
};

function smoothstepJS(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// High-speed flash shots (0.03 ms exposure — Burrows & Sutton 2013 5,000 / 30,000 fps protocol)
const HIGH_SPEED_SHOTS = new Set(['S04', 'S06', 'S08', 'S09', 'S10', 'S11', 'S12', 'S13', 'S14', 'S16', 'S19', 'S20', 'S21']);

export function createPlantNleCompositorV18(renderer, width, height, { maxSubframes = 3 } = {}) {
  const hdrType = (renderer.capabilities.isWebGL2 || renderer.extensions.has('OES_texture_half_float'))
    ? THREE.HalfFloatType : THREE.UnsignedByteType;

  // Display-ready sRGB targets consumed by nleMasterMat (toLin -> transition/loupe -> toSrgb)
  function makeDisplayTarget() {
    const rt = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false,
    });
    rt.texture.colorSpace = THREE.NoColorSpace;
    return rt;
  }
  const rtGradedA = makeDisplayTarget();
  const rtGradedB = makeDisplayTarget();
  const rtAccum = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false,
  });
  rtAccum.texture.colorSpace = THREE.NoColorSpace;

  const optA = new LaowaOpticsV18(renderer, width, height);
  const optB = new LaowaOpticsV18(renderer, width, height);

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
    const rotA = Math.abs(embedCfg.rot || 0);
    const maxW = (width * 0.88) / Math.max(1.0, sc * (Math.cos(rotA) + 0.42 * Math.sin(rotA)));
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

  // sRGB-domain cinema shutter blend (only used on 180-deg non-high-speed shots)
  const blendDispMat = new THREE.ShaderMaterial({
    uniforms: { tPrev: { value: null }, tCurr: { value: null }, uFirst: { value: 1.0 } },
    vertexShader: vertCommon,
    fragmentShader: /* glsl */ `
      uniform sampler2D tPrev; uniform sampler2D tCurr; uniform float uFirst; varying vec2 vUv;
      vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+0.055)/1.055, vec3(2.4)), step(0.04045, c)); }
      vec3 toSrgb(vec3 c){ c=max(c,0.0); return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4))-0.055, step(0.0031308, c)); }
      void main(){
        vec3 c = toLin(texture2D(tCurr, vUv).rgb);
        vec3 p = toLin(texture2D(tPrev, vUv).rgb);
        gl_FragColor = vec4(toSrgb(uFirst > 0.5 ? c : 0.5 * (p + c)), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const sceneBlend = new THREE.Scene(); sceneBlend.add(new THREE.Mesh(quadGeo, blendDispMat));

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


  const sceneMaster = new THREE.Scene(); sceneMaster.add(new THREE.Mesh(quadGeo, nleMasterMat));

  function halton(index, base) {
    let f = 1.0, r = 0.0, i = index;
    while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); }
    return r;
  }

  function configureOpticsForState(optics, state, camera) {
    const p = state.postParams || {};
    const setId = state.hud?.setId || state.setId || state.activeSet || '';
    const shotId = state.shot || state.hud?.shot || '';
    const t = state.time ?? 0.0;
    const u = state.shotU ?? 0.0;
    const prof = SET_OPTICS_V18[setId] || { na: 0.040, maxCoC: 14, loca: 0.08, dof: 1.0 };
    const focusDist = Math.max(1e-5, p.focusDist ?? camera.position.length());
    const deepDof = (p.dofRange ?? focusDist) > focusDist * 1.2;
    const na = state.nle?.naOverride ?? (prof.na * (deepDof ? 0.42 : 1.0));
    optics.setMacroNA({
      na, focusDist, fovYDeg: camera.fov,
      maxCoC: state.nle?.maxCoC ?? prof.maxCoC,
      loca: prof.loca,
      dofEnable: 1.0,
    });
    // Clean-room ETD SEM moments inside the film (synced with V18 PBR uSemMix):
    //  - S08 stays OPTICAL under 2.45x loupe so the Pillar-6 FEA von Mises heat ramp reads in true color
    //  - S09: 30 us sync window -> high-speed SEM/optical flash
    //  - S25: 2013 micro-CT / SEM reveal
    let sem = state.nle?.semMix ?? 0.0;
    if (shotId === 'S09') sem = Math.max(sem, 0.85 * smoothstepJS(24.68, 24.85, t) * (1.0 - smoothstepJS(25.55, 25.85, t)));
    if (shotId === 'S25') sem = Math.max(sem, 0.80 * smoothstepJS(0.15, 0.45, u));
    const su = optics.sensorMat.uniforms;
    su.uExposure.value = (p.exposure ?? 1.12) * 1.04;
    su.uBloom.value = Math.min(0.22, (p.bloomAmt ?? 0.40) * 0.26) * (sem > 0.5 ? 0.25 : 1.0);
    su.uHalation.value = sem > 0.5 ? 0.0 : Math.min(0.06, (p.halation ?? 0.20) * 0.16);
    su.uSaturation.value = 1.10;
    su.uIsSem.value = sem;
    su.uBaffleVignette.value = sem > 0.5 ? 0.0 : (setId === 'TROCHANTER_MICRON_STAGE' || setId === 'DEW_NETTLE_CANOPY' ? 0.16 : 0.08);
    su.uVignette.value = Math.min(0.45, p.vignette ?? 0.30);
    su.uPhotonNoise.value = sem > 0.5 ? 0.010 : 0.018;
    su.uReadNoise.value = sem > 0.5 ? 0.002 : 0.0025;
    su.uMonoMix.value = state.nle?.monoMix ?? 0.0;
    const era = state.nle?.colorEra ?? 0.0;
    // V17 era codes: 3 = 1957 warm archive, 4 = 2013 cool micro-CT; 1/2 already art-directed by V18 materials
    su.uColorEra.value = era === 3 ? 0.85 : era === 4 ? 1.85 : 0.0;

    const hasEmbed = updateEmbedTypographyCanvas(state.nle?.embedText || null);
    optics.setEmbed({
      texture: embedTex,
      enabled: hasEmbed,
      depthZ: state.nle?.embedText?.depthZ ?? (focusDist * 1.35),
      opacity: state.nle?.embedText?.opacity ?? 1.0,
    });
    return sem;
  }

  let lastStats = { subframesA: 1, subframesB: 0, highSpeedFlash: false };
  const scratchDisp = makeDisplayTarget();

  function renderShotWithOptics(worldScene, camera, evalFn, frame, baseState, isA, forceSingle = false, ownCenterState = null) {
    const centerState = ownCenterState || baseState;
    const shotId = centerState.shot || '';
    const t = centerState.time ?? 0.0;
    // S03 takeoff instant also switches to 0.03 ms high-speed flash!
    const isLaunchS03 = shotId === 'S03' && t >= 9.15;
    const hsFlash = HIGH_SPEED_SHOTS.has(shotId) || isLaunchS03;
    lastStats.highSpeedFlash = hsFlash;

    const motionEnergy = (forceSingle || hsFlash) ? 0.0 : (centerState.hud?.motionEnergy ?? 0.0);
    let subCount = 1;
    if (!forceSingle && !hsFlash && maxSubframes > 1) {
      if (motionEnergy > 0.62) subCount = Math.min(2, maxSubframes);
    }
    if (isA) lastStats.subframesA = subCount; else lastStats.subframesB = subCount;

    const optics = isA ? optA : optB;
    const rtOut = isA ? rtGradedA : rtGradedB;
    let lastState = centerState;

    for (let s = 0; s < subCount; s++) {
      if (s > 0) {
        const subOffset = (halton(s + 1, 2) - 0.5);
        lastState = evalFn(frame + subOffset);
      }
      const sem = configureOpticsForState(optics, lastState, camera);
      worldScene.userData.semMix = sem;
      if (typeof worldScene.userData.applySemMix === 'function') worldScene.userData.applySemMix(sem);
      renderer.setClearColor(worldScene.userData.clearHex ?? 0x070b0d, 1.0);

      // Subpixel Halton TAA jitter on multi-subframe cinema shots
      if (subCount > 1) {
        const jx = (halton((Math.floor(frame) % 8) * 2 + s + 1, 2) - 0.5) / width;
        const jy = (halton((Math.floor(frame) % 8) * 2 + s + 1, 3) - 0.5) / height;
        camera.setViewOffset(width, height, jx * width, jy * height, width, height);
      } else if (camera.view && camera.view.enabled) {
        camera.clearViewOffset();
      }

      const target = s === 0 ? rtOut : rtAccum;
      optics.render(worldScene, camera, (lastState.time ?? 0.0) + s * 0.017, target);

      if (s > 0) {
        // Average previous accumulated with current subframe in linear light -> write back to rtOut
        // First copy current rtOut into blend via ping: read rtOut (prev avg) + rtAccum (new)
        blendDispMat.uniforms.tPrev.value = rtOut.texture;
        blendDispMat.uniforms.tCurr.value = rtAccum.texture;
        blendDispMat.uniforms.uFirst.value = 0.0;
        // Need non-aliasing read/write: use a temporary swap via renderer.read? Use optB lensRT? Instead:
        // copy rtOut into a scratch target first is avoided by rendering pair average into scratchDisp.
        renderer.setRenderTarget(scratchDisp);
        renderer.render(sceneBlend, postCam);
        // Copy scratchDisp -> rtOut
        blendDispMat.uniforms.tPrev.value = scratchDisp.texture;
        blendDispMat.uniforms.tCurr.value = scratchDisp.texture;
        blendDispMat.uniforms.uFirst.value = 1.0;
        renderer.setRenderTarget(rtOut);
        renderer.render(sceneBlend, postCam);
      }
    }
    if (camera.view && camera.view.enabled) camera.clearViewOffset();
    return lastState;
  }

  function renderMasterFrame(world, camera, director, frame, hudOpts = { showCaptions: true }) {
    const primaryState = director.evaluateFrame(frame, hudOpts);
    const trans = (!hudOpts.coverMode && primaryState.nle?.transition) ? primaryState.nle.transition : null;
    const worldScene = world.scene;

    if (trans && trans.active) {
      const stA = director.evaluateShotOverride(frame, trans.outShotIdx, null, hudOpts);
      renderShotWithOptics(worldScene, camera,
        (sf) => director.evaluateShotOverride(sf, trans.outShotIdx, null, hudOpts),
        frame, stA, true, true, stA);
      const stB = director.evaluateShotOverride(frame, trans.inShotIdx, null, hudOpts);
      renderShotWithOptics(worldScene, camera,
        (sf) => director.evaluateShotOverride(sf, trans.inShotIdx, null, hudOpts),
        frame, stB, false, true, stB);
      director.evaluateFrame(frame, hudOpts);
      nleMasterMat.uniforms.uTransMode.value = trans.mode;
      nleMasterMat.uniforms.uTransP.value = trans.progress;
      nleMasterMat.uniforms.uTransDir.value = trans.dir ?? 1.0;
      if (trans.color) nleMasterMat.uniforms.uTransColor.value.set(trans.color);
    } else {
      renderShotWithOptics(worldScene, camera, (sf) => director.evaluateFrame(sf, hudOpts), frame, primaryState, true,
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

    nleMasterMat.uniforms.uScopeBarH.value = 0.0;
    nleMasterMat.uniforms.uCaptionScrim.value = (hudOpts.coverMode || !hudOpts.showCaptions)
      ? 0.0 : (primaryState.nle?.captionScrim ?? 0.0);
    nleMasterMat.uniforms.uTime.value = primaryState.time ?? 0.0;

    renderer.setRenderTarget(null);
    renderer.render(sceneMaster, postCam);
    primaryState.v18Stats = { ...lastStats };
    return primaryState;
  }

  return { renderMasterFrame, rtGradedA, rtGradedB, optA, optB, hdrType, HIGH_SPEED_SHOTS };
}
