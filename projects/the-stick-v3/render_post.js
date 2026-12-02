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

float linearDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 brightPass(vec3 c) { return max(c - 0.72, 0.0) * 1.6; }

void main() {
  vec2 uv = vUv;

  // --- circle of confusion from true depth ---------------------------------
  float d = texture2D(tDepth, uv).x;
  float z = linearDepth(d);
  float coc = clamp(abs(z - uFocus) / max(uFocus, 0.001), 0.0, 1.0);
  coc = pow(coc, 0.85) * uAperture * uMaxCoC;

  // --- depth of field: 12-tap Vogel disc -----------------------------------
  vec3 col = texture2D(tDiffuse, uv).rgb;
  if (coc > 0.6) {
    float r = coc;
    vec3 acc = col;
    float wsum = 1.0;
    const int TAPS = 12;
    for (int i = 0; i < TAPS; i++) {
      float a = float(i) * 2.39996323;          // golden angle
      float rad = sqrt(float(i) + 0.5) / sqrt(float(TAPS));
      vec2 off = vec2(cos(a), sin(a)) * rad * r / uRes;
      vec3 s = texture2D(tDiffuse, uv + off).rgb;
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
      macc += texture2D(tDiffuse, uv + uBlurDir * t * uShutterBlur).rgb;
    }
    col = macc / float(MB + 1);
  }

  // --- halation: 4-tap star of the bright pass, red-biased ------------------
  if (uHalation > 0.0) {
    vec2 px = 3.0 / uRes;
    vec3 glow = brightPass(texture2D(tDiffuse, uv + vec2( px.x, 0.0)).rgb)
              + brightPass(texture2D(tDiffuse, uv + vec2(-px.x, 0.0)).rgb)
              + brightPass(texture2D(tDiffuse, uv + vec2(0.0,  px.y)).rgb)
              + brightPass(texture2D(tDiffuse, uv + vec2(0.0, -px.y)).rgb);
    glow *= 0.25;
    col += glow * uHalation * vec3(1.0, 0.72, 0.55);
  }

  // --- chromatic aberration ------------------------------------------------
  if (uCA > 0.0) {
    vec2 dir = (uv - 0.5) * uCA;
    col.r = texture2D(tDiffuse, uv + dir).r;
    col.b = texture2D(tDiffuse, uv - dir).b;
  }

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
      focus: 1.5, aperture: 1.0, sat: 0.46, ...opts,
    };
    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.UnsignedIntType;
    this.target = new THREE.WebGLRenderTarget(w, h, {
      depthTexture, depthBuffer: true,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      colorSpace: THREE.SRGBColorSpace,
    });
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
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
