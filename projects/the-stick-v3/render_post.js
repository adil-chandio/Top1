// render_post.js — the missing half of the camera.
//
// Until now the plan declared "shallow" and "deep" shots, and the renderer produced a
// perfectly sharp frame in both cases: no depth of field, no motion blur, no halation, no
// grain. That is the difference between a 3D plate and a photographed image, and it cannot
// be faked by naming a shot "shallow".
//
// This pass renders the scene into a float-ish target with a depth texture, then does:
//   depth of field   — circle-of-confusion from real depth, 12-tap disc, focus distance in m
//   motion blur      — directional smear along the camera's own velocity for the shutter time
//   halation         — bright-pass bloom with a red bias, so lamps bleed like film
//   chromatic aberration + grain — the lens character laws
//
// Tone mapping and colour space are left exactly as the scene pass produced them: the
// final quad is drawn with linear output so the bytes pass through unchanged.

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;

uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2  uRes;
uniform float uNear;
uniform float uFar;
uniform float uFocus;      // metres
uniform float uAperture;   // 0 = none, 1 = wide open (scaled CoC in pixels)
uniform float uMaxCoC;     // pixels
uniform vec2  uBlurDir;    // shutter smear direction in uv
uniform float uShutterBlur;
uniform float uGrain;
uniform float uHalation;
uniform float uCA;
uniform float uSeed;
uniform float uSat;     // luma-preserving sat down to the V15 band (4.6-13.9)
uniform float uExposure; // HDR path only; 1.0 (a no-op) in the legacy path
uniform float uLift;     // HDR path only; black floor in display space (0 = off)

// Every scene read goes through here. Legacy: uExposure is 1.0 and the bytes are untouched.
// HDR: the target is scene-linear half-float, exposure is applied at the read (like opening
// the iris), and a ceiling stops one hot specular texel from becoming a DoF firefly.
vec3 readScene(vec2 uv) {
  vec3 c = texture2D(tDiffuse, uv).rgb * uExposure;
#ifdef HDR
  c = min(c, vec3(24.0));
#endif
  return c;
}

#ifdef HDR
// AgX, copied from three r160's tonemapping_pars_fragment so the post path lands on the
// SAME curve the renderer uses when it draws straight to the canvas. (Exposure is already
// applied in readScene.)
vec3 cpAgxContrast(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return + 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 cpAgxToneMap(vec3 color) {
  const mat3 CP_2020_TO_SRGB = mat3(
    vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
  const mat3 CP_SRGB_TO_2020 = mat3(
    vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
  const mat3 CP_AGX_IN = mat3(
    vec3(0.856627153315983, 0.137318972929847, 0.11189821299995),
    vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903),
    vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const mat3 CP_AGX_OUT = mat3(
    vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826),
    vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294),
    vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  const float CP_MIN_EV = -12.47393;
  const float CP_MAX_EV = 4.026069;
  color = CP_SRGB_TO_2020 * color;
  color = CP_AGX_IN * color;
  color = max(color, 1e-10);
  color = log2(color);
  color = (color - CP_MIN_EV) / (CP_MAX_EV - CP_MIN_EV);
  color = clamp(color, 0.0, 1.0);
  color = cpAgxContrast(color);
  color = CP_AGX_OUT * color;
  color = pow(max(vec3(0.0), color), vec3(2.2));
  color = CP_2020_TO_SRGB * color;
  return clamp(color, 0.0, 1.0);
}
vec3 cpSrgbOETF(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
#endif

float linearDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

#ifdef HDR
vec3 brightPass(vec3 c) { return min(max(c - 0.72, 0.0) * 1.6, vec3(4.0)); }
#else
vec3 brightPass(vec3 c) { return max(c - 0.72, 0.0) * 1.6; }
#endif

void main() {
  vec2 uv = vUv;

  // --- circle of confusion from true depth ---------------------------------
  float d = texture2D(tDepth, uv).x;
  float z = linearDepth(d);
  float coc = clamp(abs(z - uFocus) / max(uFocus, 0.001), 0.0, 1.0);
  coc = pow(coc, 0.85) * uAperture * uMaxCoC;

  // --- depth of field: 12-tap Vogel disc -----------------------------------
  vec3 col = readScene(uv);
  if (coc > 0.6) {
    float r = coc;
    vec3 acc = col;
    float wsum = 1.0;
    const int TAPS = 12;
    for (int i = 0; i < TAPS; i++) {
      float a = float(i) * 2.39996323;          // golden angle
      float rad = sqrt(float(i) + 0.5) / sqrt(float(TAPS));
      vec2 off = vec2(cos(a), sin(a)) * rad * r / uRes;
      vec3 s = readScene(uv + off);
      float sz = linearDepth(texture2D(tDepth, uv + off).x);
      float scoc = clamp(abs(sz - uFocus) / max(uFocus, 0.001), 0.0, 1.0) * uAperture * uMaxCoC;
      float w = 1.0 / (1.0 + abs(scoc - r) * 0.15);
      acc += s * w;
      wsum += w;
    }
    col = acc / wsum;
  }

  // --- motion blur along the camera's own velocity -------------------------
  if (uShutterBlur > 0.0002) {
    vec3 macc = col;
    const int MB = 6;
    for (int i = 1; i <= MB; i++) {
      float t = float(i) / float(MB);
      macc += readScene(uv + uBlurDir * t * uShutterBlur);
    }
    col = macc / float(MB + 1);
  }

  // --- halation: 4-tap star of the bright pass, red-biased ------------------
  if (uHalation > 0.0) {
    vec2 px = 3.0 / uRes;
    vec3 glow = brightPass(readScene(uv + vec2( px.x, 0.0)))
              + brightPass(readScene(uv + vec2(-px.x, 0.0)))
              + brightPass(readScene(uv + vec2(0.0,  px.y)))
              + brightPass(readScene(uv + vec2(0.0, -px.y)));
    glow *= 0.25;
    col += glow * uHalation * vec3(1.0, 0.72, 0.55);
  }

  // --- chromatic aberration ------------------------------------------------
  if (uCA > 0.0) {
    vec2 dir = (uv - 0.5) * uCA;
    col.r = readScene(uv + dir).r;
    col.b = readScene(uv - dir).b;
  }

#ifdef HDR
  // --- scene-linear -> display: the curve, then the transfer function --------
  // Halation above is capped so a clipped lamp bleeds, it does not white out the frame.
  col = cpSrgbOETF(cpAgxToneMap(col));
  // black floor: the benchmark's own blacks sit at code 7-12 (V15 strip: p1 = 7, p5 = 10,
  // p10 = 12), not at 0. A screen-style lift raises the toe and leaves white where it is.
  col = col + uLift * (1.0 - col);
#endif

  // --- grade: luma-preserving desaturation to the measured V15 band ---------
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);

  // --- grain ---------------------------------------------------------------
  if (uGrain > 0.0) {
    float n = hash(uv * uRes + uSeed) - 0.5;
    col += n * uGrain * (0.35 + 0.65 * (1.0 - col));
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export class CinemaPost {
  constructor(THREE, renderer, w, h, opts = {}) {
    this.THREE = THREE;
    this.renderer = renderer;
    this.w = w; this.h = h;
    this.o = {
      maxCoC: 22, shutterBlur: 0.0, grain: 0.055, halation: 0.12, ca: 0.0016,
      focus: 1.5, aperture: 1.0, sat: 0.46, hdr: false, exposure: 1.0, ...opts,
    };
    this.hdr = !!this.o.hdr;
    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.UnsignedIntType;
    this.target = new THREE.WebGLRenderTarget(w, h, {
      depthTexture, depthBuffer: true,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      // Legacy: 8-bit sRGB target. three r160 does NOT tone-map into a render target
      // (currentRenderTarget !== null -> NoToneMapping), so that target held un-tone-mapped
      // light clipped at 1.0, and renderer.toneMappingExposure never reached the picture.
      // Measured on the same instant: S02 YAVG 66.3 -> 26.8, dead black 11.8% -> 46.9%;
      // S08 clipped white 0% -> 15.5%. HDR keeps scene-linear half-float and tone-maps here.
      ...(this.hdr
        ? { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace }
        : { colorSpace: THREE.SRGBColorSpace }),
    });
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      defines: this.hdr ? { HDR: 1 } : {},
      uniforms: {
        tDiffuse: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        uRes: { value: new THREE.Vector2(w, h) },
        uNear: { value: 0.05 }, uFar: { value: 80.0 },
        uFocus: { value: this.o.focus },
        uAperture: { value: this.o.aperture },
        uMaxCoC: { value: this.o.maxCoC },
        uBlurDir: { value: new THREE.Vector2(0, 0) },
        uShutterBlur: { value: this.o.shutterBlur },
        uGrain: { value: this.o.grain },
        uHalation: { value: this.o.halation },
        uCA: { value: this.o.ca },
        uSeed: { value: 0 },
        uSat: { value: this.o.sat ?? 0.55 },
        uExposure: { value: this.hdr ? this.o.exposure : 1.0 },
        uLift: { value: this.hdr ? (this.o.lift ?? 0.0) : 0.0 },
      },
    });
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  setFocus(metres) { this.material.uniforms.uFocus.value = Math.max(0.05, metres); }
  setAperture(a) { this.material.uniforms.uAperture.value = a; }
  // HDR only. In the legacy path exposure stays 1.0 so shipped frames are byte-identical.
  setExposure(e) { if (this.hdr) this.material.uniforms.uExposure.value = e; }
  setShutterBlur(uvX, uvY, amount) {
    this.material.uniforms.uBlurDir.value.set(uvX, uvY);
    this.material.uniforms.uShutterBlur.value = amount;
  }

  render(scene, camera, frameIndex = 0) {
    const r = this.renderer;
    this.material.uniforms.uNear.value = camera.near;
    this.material.uniforms.uFar.value = camera.far;
    this.material.uniforms.uSeed.value = (frameIndex * 37.13) % 1000.0;

    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);

    // the target holds tone-mapped sRGB bytes; sampling converts them to linear and the
    // renderer encodes them back to sRGB on the way out, so the image passes through
    // unchanged apart from the lens work. (Setting LinearSRGB output here desaturated the
    // whole frame into an orange mess — measured, not guessed.)
    r.render(this.scene, this.camera);
  }

  dispose() { this.target.dispose(); this.material.dispose(); }
}
