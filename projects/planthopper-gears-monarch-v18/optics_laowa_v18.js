import * as THREE from 'three';

/**
 * MONARCH CAM V18 — Laowa 25mm f/2.8 2.5-5x Physical Macro Lens + High-Speed Sensor Pipeline
 *
 * All passes operate in LINEAR HDR (HalfFloat RGBA16F) until the final display transform:
 *  Pass 1 (Lens): thin-lens CoC with N_eff = N*(1+m), 8-blade octagonal bokeh gather (25 taps),
 *                 axial LoCA (front OOF magenta / rear OOF green), Airy-MTF diffraction prefilter.
 *  Pass 2..5: 5-level HDR mip bloom pyramid (downsample + tent upsample) + red halation.
 *  Pass 6 (Sensor + Display): linear Poisson photon shot noise + Gaussian read noise (pre-tonemap!),
 *                 Laowa rectangular rear-baffle + cos^4 vignette, highlight-desaturating AgX/ACES
 *                 S-curve (kills flat clipped orange!), subtle print split-tone, sRGB OETF + TPDF dither.
 */

const QUAD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4( position.xy, 0.0, 1.0 );
  }
`;

const LENS_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uTexel;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusDist;     // meters
  uniform float uCocScale;      // pixels per (signed defocus ratio)
  uniform float uMaxCoC;        // px
  uniform float uLoca;          // axial chromatic aberration strength (0..0.25)
  uniform float uAirySigmaPx;   // diffraction blur sigma in px from N_eff = N*(1+m)
  uniform float uDofEnable;

  float viewZ( float d ) {
    // perspective depth [0,1] -> positive eye distance in meters
    return ( uNear * uFar ) / ( uFar - d * ( uFar - uNear ) );
  }

  // Regular octagon inclusion (8 aperture blades, Laowa 25mm)
  float octagonMask( vec2 p ) {
    // p in unit disk-ish coords; regular octagon max projection <= 1
    const float k = 0.92387953; // cos(pi/8)
    vec2 q = abs( p );
    float m = max( q.x, q.y );
    float d1 = dot( q, vec2( k, 0.38268343 ) );
    return step( max( m, d1 ), k );
  }

  void main() {
    float d0 = texture2D( tDepth, vUv ).x;
    float z0 = viewZ( d0 );
    float signedRatio = ( z0 - uFocusDist ) / max( z0, 1e-6 );
    float coc = clamp( signedRatio * uCocScale, -uMaxCoC, uMaxCoC ) * uDofEnable;
    float r = abs( coc );

    // Airy diffraction MTF prefilter (5-tap Gaussian in linear HDR, sigma from 1.22*lambda*N_eff)
    vec3 centerC = texture2D( tColor, vUv ).rgb;
    if ( r < 0.65 ) {
      if ( uAirySigmaPx < 0.12 ) {
        gl_FragColor = vec4( centerC, 1.0 );
        return;
      }
      float s = uAirySigmaPx;
      vec2 o1 = uTexel * s * 1.35;
      vec2 o2 = uTexel * s * 2.40;
      vec3 sum = centerC * 0.30;
      sum += ( texture2D( tColor, vUv + vec2( o1.x, 0.0 ) ).rgb
             + texture2D( tColor, vUv - vec2( o1.x, 0.0 ) ).rgb
             + texture2D( tColor, vUv + vec2( 0.0, o1.y ) ).rgb
             + texture2D( tColor, vUv - vec2( 0.0, o1.y ) ).rgb ) * 0.135;
      sum += ( texture2D( tColor, vUv + o2 ).rgb + texture2D( tColor, vUv - o2 ).rgb
             + texture2D( tColor, vUv + vec2( o2.x, -o2.y ) ).rgb
             + texture2D( tColor, vUv + vec2( -o2.x, o2.y ) ).rgb ) * 0.04;
      gl_FragColor = vec4( sum, 1.0 );
      return;
    }

    // LoCA: red channel focuses slightly farther, blue slightly nearer ->
    // foreground OOF (z < focus) gains magenta, background OOF gains green!
    float rR = clamp( abs( ( z0 - uFocusDist * ( 1.0 + uLoca ) ) / max( z0, 1e-6 ) * uCocScale ), 0.0, uMaxCoC );
    float rB = clamp( abs( ( z0 - uFocusDist * ( 1.0 - uLoca ) ) / max( z0, 1e-6 ) * uCocScale ), 0.0, uMaxCoC );
    rR = mix( r, rR, uDofEnable );
    rB = mix( r, rB, uDofEnable );

    vec3 acc = vec3( 0.0 );
    float wSum = 0.0;
    // Golden-angle spiral inside regular octagon (24 blades taps + center)
    const float GA = 2.39996323;
    for ( int i = 0; i < 25; i++ ) {
      float fi = float( i );
      float rad = sqrt( ( fi + 0.5 ) / 25.0 );
      float ang = fi * GA;
      vec2 dir = vec2( cos( ang ), sin( ang ) ) * rad;
      if ( i > 0 && octagonMask( dir * 1.08 ) < 0.5 ) continue;

      vec2 offG = dir * r * uTexel;
      vec2 offR = dir * rR * uTexel;
      vec2 offB = dir * rB * uTexel;
      vec2 uvG = vUv + offG;
      float zs = viewZ( texture2D( tDepth, uvG ).x );
      float cocs = abs( ( zs - uFocusDist ) / max( zs, 1e-6 ) * uCocScale ) * uDofEnable;
      // Depth-aware gather: sharp foreground must NOT bleed over blurred background;
      // blurred background MAY gather behind sharp foreground (simplified scatter-as-gather)
      float w = ( zs >= z0 - uFocusDist * 0.002 ) ? 1.0 : clamp( cocs / max( rad * r, 0.5 ), 0.0, 1.0 );
      // Slight aperture cat's-eye / blade edge weighting for natural bokeh discs
      w *= 0.85 + 0.15 * rad;
      float cr = texture2D( tColor, vUv + offR ).r;
      float cg = texture2D( tColor, uvG ).g;
      float cb = texture2D( tColor, vUv + offB ).b;
      acc += vec3( cr, cg, cb ) * w;
      wSum += w;
    }
    vec3 col = acc / max( wSum, 1e-4 );
    // Blend subtle diffraction softness into the in-focus core of bokeh highlights
    gl_FragColor = vec4( col, 1.0 );
  }
`;

const EMBED_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tEmbed;
  uniform vec2 uTexel;
  uniform float uNear;
  uniform float uFar;
  uniform float uHasEmbed;
  uniform float uEmbedDepthZ;
  uniform float uEmbedBlend;
  float viewZE( float d ) { return ( uNear * uFar ) / max( 1e-9, ( uFar - d * ( uFar - uNear ) ) ); }
  void main() {
    vec3 base = texture2D( tColor, vUv ).rgb;
    if ( uHasEmbed < 0.5 || vUv.y < 0.10 || vUv.y > 0.92 ) { gl_FragColor = vec4( base, 1.0 ); return; }
    vec4 tx = texture2D( tEmbed, vUv );
    if ( tx.a < 0.002 ) { gl_FragColor = vec4( base, 1.0 ); return; }
    float zScene = viewZE( texture2D( tDepth, vUv ).x );
    // Text sits at uEmbedDepthZ in real 3D space: foreground insect/leaf nearer than text occludes it!
    float visible = smoothstep( uEmbedDepthZ - uEmbedDepthZ * 0.035, uEmbedDepthZ + uEmbedDepthZ * 0.035, zScene );
    // Soft silhouette light-wrap from nearby foreground edges onto monumental letters
    vec4 g4 = ( texture2D( tEmbed, vUv + vec2( uTexel.x * 3.0, 0.0 ) )
              + texture2D( tEmbed, vUv - vec2( uTexel.x * 3.0, 0.0 ) )
              + texture2D( tEmbed, vUv + vec2( 0.0, uTexel.y * 3.0 ) )
              + texture2D( tEmbed, vUv - vec2( 0.0, uTexel.y * 3.0 ) ) ) * 0.25;
    float halo = clamp( g4.a - tx.a, 0.0, 1.0 );
    vec3 col = base + vec3( 1.0, 0.82, 0.50 ) * halo * 0.08;
    vec3 linText = pow( max( tx.rgb, vec3( 0.0 ) ), vec3( 2.2 ) ) * 1.35;
    col = mix( col, linText + base * 0.12, tx.a * visible * uEmbedBlend );
    gl_FragColor = vec4( col, 1.0 );
  }
`;

const DOWN_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform vec2 uTexel;
  uniform float uThreshold;
  void main() {
    vec3 c = texture2D( tColor, vUv ).rgb * 0.25;
    c += texture2D( tColor, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb * 0.125;
    c += texture2D( tColor, vUv + uTexel * vec2(  1.0, -1.0 ) ).rgb * 0.125;
    c += texture2D( tColor, vUv + uTexel * vec2( -1.0,  1.0 ) ).rgb * 0.125;
    c += texture2D( tColor, vUv + uTexel * vec2(  1.0,  1.0 ) ).rgb * 0.125;
    c += texture2D( tColor, vUv + uTexel * vec2( -2.0,  0.0 ) ).rgb * 0.0625;
    c += texture2D( tColor, vUv + uTexel * vec2(  2.0,  0.0 ) ).rgb * 0.0625;
    c += texture2D( tColor, vUv + uTexel * vec2(  0.0, -2.0 ) ).rgb * 0.0625;
    c += texture2D( tColor, vUv + uTexel * vec2(  0.0,  2.0 ) ).rgb * 0.0625;
    if ( uThreshold > 0.0 ) {
      float l = max( c.r, max( c.g, c.b ) );
      c *= smoothstep( uThreshold * 0.65, uThreshold * 1.35, l );
    }
    gl_FragColor = vec4( max( c, vec3( 0.0 ) ), 1.0 );
  }
`;

const UP_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tLow;
  uniform sampler2D tHigh;
  uniform vec2 uTexelLow;
  void main() {
    vec3 b = texture2D( tLow, vUv ).rgb * 0.25;
    b += ( texture2D( tLow, vUv + vec2( uTexelLow.x, 0.0 ) ).rgb
         + texture2D( tLow, vUv - vec2( uTexelLow.x, 0.0 ) ).rgb
         + texture2D( tLow, vUv + vec2( 0.0, uTexelLow.y ) ).rgb
         + texture2D( tLow, vUv - vec2( 0.0, uTexelLow.y ) ).rgb ) * 0.125;
    b += ( texture2D( tLow, vUv + uTexelLow ).rgb
         + texture2D( tLow, vUv - uTexelLow ).rgb
         + texture2D( tLow, vUv + vec2( uTexelLow.x, -uTexelLow.y ) ).rgb
         + texture2D( tLow, vUv + vec2( -uTexelLow.x, uTexelLow.y ) ).rgb ) * 0.0625;
    gl_FragColor = vec4( texture2D( tHigh, vUv ).rgb + b, 1.0 );
  }
`;

const SENSOR_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tBloom;
  uniform vec2 uResolution;
  uniform float uExposure;
  uniform float uBloom;
  uniform float uHalation;
  uniform float uVignette;
  uniform float uBaffleVignette;
  uniform float uPhotonNoise;
  uniform float uReadNoise;
  uniform float uSaturation;
  uniform float uTime;
  uniform float uIsSem;
  uniform float uMonoMix;
  uniform float uColorEra;

  float ign( vec2 p ) {
    return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) );
  }
  float hash12( vec2 p ) {
    vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
    p3 += dot( p3, p3.yzx + 33.33 );
    return fract( ( p3.x + p3.y ) * p3.z );
  }
  vec3 srgbEncode( vec3 c ) {
    c = clamp( c, 0.0, 1.0 );
    return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
  }
  // Highlight-desaturating filmic rolloff (AgX-inspired shoulder on ACES-fitted curve)
  vec3 acesDesat( vec3 x ) {
    // Stephen Hill ACES fit
    const mat3 IN = mat3(
      0.59719, 0.07600, 0.02840,
      0.35458, 0.90834, 0.13383,
      0.04823, 0.01566, 0.83777
    );
    const mat3 OUT = mat3(
       1.60475, -0.10208, -0.00327,
      -0.53108,  1.10813, -0.07276,
      -0.07367, -0.00605,  1.07602
    );
    vec3 v = IN * x;
    vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
    vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
    vec3 mapped = clamp( OUT * ( a / b ), 0.0, 1.0 );
    // Desaturate hot highlights toward achromatic specular white instead of flat orange clipping
    float peak = max( x.r, max( x.g, x.b ) );
    float desat = smoothstep( 0.85, 5.5, peak ) * 0.72;
    float lum = dot( mapped, vec3( 0.2126, 0.7152, 0.0722 ) );
    mapped = mix( mapped, vec3( lum ), desat );
    return mapped;
  }

  void main() {
    vec3 hdr = texture2D( tColor, vUv ).rgb;
    vec3 blm = texture2D( tBloom, vUv ).rgb;
    // Mip bloom + red-biased halation around hot sclerotized glints
    vec3 hal = vec3( blm.r * 1.25, blm.g * 0.55, blm.b * 0.35 );
    hdr += blm * uBloom + hal * uHalation * ( 1.0 - uIsSem );
    hdr *= uExposure;

    // Optical cos^4 vignette + Laowa rear-baffle rectangular mechanical vignette (wide open)
    vec2 q = ( vUv - 0.5 ) * vec2( uResolution.x / uResolution.y, 1.0 );
    float r2 = dot( q, q );
    float cos4 = pow( 1.0 / ( 1.0 + r2 * 0.85 ), 2.0 );
    vec2 rq = abs( vUv - 0.5 ) * 2.0;
    float rectEdge = max( rq.x * 0.96, rq.y );
    float baffle = 1.0 - uBaffleVignette * smoothstep( 0.62, 1.02, rectEdge );
    float vig = mix( 1.0, cos4, uVignette ) * baffle;
    hdr *= vig;

    // --- LINEAR SENSOR NOISE (before tone map!): Poisson shot + Gaussian read ---
    if ( uPhotonNoise > 0.0 || uReadNoise > 0.0 ) {
      vec2 px = floor( vUv * uResolution );
      float n1 = hash12( px + fract( uTime ) * 17.0 );
      float n2 = hash12( px.yx * 1.37 + 5.1 );
      float g1 = sqrt( -2.0 * log( max( n1, 1e-4 ) ) ) * cos( 6.2831853 * n2 );
      float g2 = sqrt( -2.0 * log( max( n2, 1e-4 ) ) ) * sin( 6.2831853 * n1 );
      float g3 = hash12( px + 9.7 ) * 2.0 - 1.0;
      // Luminance-correlated shot noise + chroma sensor noise
      vec3 shot = sqrt( max( hdr, vec3( 0.0 ) ) ) * uPhotonNoise;
      hdr += shot * vec3( g1, mix( g1, g2, 0.55 ), mix( g1, g3, 0.65 ) ) + uReadNoise * vec3( g2, g1, g3 );
      hdr = max( hdr, vec3( 0.0 ) );
    }

    // Gentle saturation control in linear (real cuticle is NOT uniformly hyper-saturated)
    float lLin = dot( hdr, vec3( 0.2126, 0.7152, 0.0722 ) );
    hdr = mix( vec3( lLin ), hdr, uSaturation );
    // NLE era / monochrome drain (1957 archive warm sepia <-> 2013 micro-CT cool cyan, B5 vacuum drain)
    if ( uColorEra > 0.001 ) {
      vec3 eraTint = mix( vec3( 1.12, 0.92, 0.68 ), vec3( 0.72, 1.04, 1.12 ), clamp( ( uColorEra - 1.0 ), 0.0, 1.0 ) );
      hdr = mix( hdr, hdr * eraTint, clamp( uColorEra, 0.0, 1.0 ) * 0.65 + clamp( uColorEra - 1.0, 0.0, 1.0 ) * 0.65 );
    }
    if ( uMonoMix > 0.001 ) hdr = mix( hdr, vec3( lLin ), clamp( uMonoMix, 0.0, 1.0 ) );

    vec3 col = acesDesat( hdr );
    // SEM PMT amplifier uses linear log/gamma brightness-contrast, NOT filmic color print S-curve
    vec3 semDisp = pow( clamp( hdr, 0.0, 1.0 ), vec3( 1.05 ) );
    col = mix( col, semDisp, uIsSem );
    // Subtle print S-curve + split-tone (cool deep shadows, warm highlights) on optical frames
    vec3 sCurve = col * col * ( 3.0 - 2.0 * col );
    col = mix( col, sCurve, 0.14 * ( 1.0 - uIsSem ) );
    col += ( 1.0 - uIsSem ) * vec3( -0.004, 0.002, 0.006 ) * ( 1.0 - col );

    vec3 srgb = srgbEncode( col );
    // Triangular PDF dither (Jimenez IGN) at 1/255
    float d1 = ign( gl_FragCoord.xy );
    float d2 = ign( gl_FragCoord.xy + 17.31 );
    srgb += ( d1 + d2 - 1.0 ) / 255.0;
    gl_FragColor = vec4( clamp( srgb, 0.0, 1.0 ), 1.0 );
  }
`;

export class LaowaOpticsV18 {
  constructor(renderer, width, height) {
    this.renderer = renderer;
    this.width = width;
    this.height = height;
    const rtOpts = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    };
    this.sceneRT = new THREE.WebGLRenderTarget(width, height, rtOpts);
    this.sceneRT.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
    this.lensRT = new THREE.WebGLRenderTarget(width, height, { ...rtOpts, depthBuffer: false });
    this.embedRT = new THREE.WebGLRenderTarget(width, height, { ...rtOpts, depthBuffer: false });
    this.downRTs = [];
    this.upRTs = [];
    let w = Math.max(1, width >> 1);
    let h = Math.max(1, height >> 1);
    for (let i = 0; i < 5; i++) {
      this.downRTs.push(new THREE.WebGLRenderTarget(w, h, { ...rtOpts, depthBuffer: false }));
      this.upRTs.push(new THREE.WebGLRenderTarget(w, h, { ...rtOpts, depthBuffer: false }));
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
    }

    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    this.lensMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: LENS_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.sceneRT.texture },
        tDepth: { value: this.sceneRT.depthTexture },
        uTexel: { value: new THREE.Vector2(1 / width, 1 / height) },
        uResolution: { value: new THREE.Vector2(width, height) },
        uNear: { value: 1e-5 },
        uFar: { value: 0.1 },
        uFocusDist: { value: 0.0026 },
        uCocScale: { value: 18.0 },
        uMaxCoC: { value: 22.0 },
        uLoca: { value: 0.09 },
        uAirySigmaPx: { value: 0.45 },
        uDofEnable: { value: 1.0 },
      },
    });
    this.embedMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: EMBED_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: this.sceneRT.texture },
        tDepth: { value: this.sceneRT.depthTexture },
        tEmbed: { value: null },
        uTexel: { value: new THREE.Vector2(1 / width, 1 / height) },
        uNear: { value: 1e-5 },
        uFar: { value: 0.1 },
        uHasEmbed: { value: 0.0 },
        uEmbedDepthZ: { value: 0.003 },
        uEmbedBlend: { value: 1.0 },
      },
    });
    this.downMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: DOWN_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.0 } },
    });
    this.upMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: UP_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tLow: { value: null }, tHigh: { value: null }, uTexelLow: { value: new THREE.Vector2() } },
    });
    this.sensorMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: SENSOR_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: this.lensRT.texture },
        tBloom: { value: this.upRTs[0].texture },
        uResolution: { value: new THREE.Vector2(width, height) },
        uExposure: { value: 1.15 },
        uBloom: { value: 0.14 },
        uHalation: { value: 0.035 },
        uVignette: { value: 0.35 },
        uBaffleVignette: { value: 0.18 },
        uPhotonNoise: { value: 0.028 },
        uReadNoise: { value: 0.0035 },
        uSaturation: { value: 0.88 },
        uTime: { value: 0.0 },
        uIsSem: { value: 0.0 },
        uMonoMix: { value: 0.0 },
        uColorEra: { value: 0.0 },
      },
    });
  }

  /** Optional 3D depth-occluded monumental typography composited in linear HDR BEFORE lens DOF/bloom. */
  setEmbed({ texture = null, enabled = false, depthZ = 0.003, opacity = 1.0 } = {}) {
    const u = this.embedMat.uniforms;
    u.tEmbed.value = texture;
    u.uHasEmbed.value = enabled && texture ? 1.0 : 0.0;
    u.uEmbedDepthZ.value = depthZ;
    u.uEmbedBlend.value = opacity;
  }

  /**
   * Configure physical Laowa lens parameters.
   * magnification m (2.5..5), fStop N (2.8..16), focalLength mm (25), sensorHeight mm (24 for 9:16 crop).
   */
  setMacroNA({ na = 0.075, focusDist = 0.0026, fovYDeg = 20.4, maxCoC = 20, loca = 0.09, dofEnable = 1.0 }) {
    // Exact object-space ray-cone geometry (scale-invariant, no focal-length singularity):
    // View height at focus plane [um]: viewH_um = 2 * focusDist * tan(fovY/2) * 1e6
    // CoC radius at defocus dz [um]: r_obj_um = NA * |dz| = NA * focusDist_um * |(z - zf)/z|
    // Projected radius [px]: r_px = NA * focusDist_um * |(z - zf)/z| * (H / viewH_um)
    const viewHUm = 2.0 * focusDist * Math.tan((fovYDeg * Math.PI) / 360.0) * 1e6;
    const focusUm = focusDist * 1e6;
    const pxPerUm = this.height / viewHUm;
    // Shader expects RADIUS in px per signed defocus ratio:
    const cocPxPerRatio = na * focusUm * pxPerUm;
    // Abbe diffraction: Airy first-zero radius in object space = 0.61 * lambda / NA
    const lambdaUm = 0.55;
    const airyRadiusPx = (0.61 * lambdaUm / na) * pxPerUm;
    const airySigmaPx = airyRadiusPx / 2.15;
    const u = this.lensMat.uniforms;
    u.uFocusDist.value = focusDist;
    u.uCocScale.value = Math.min(cocPxPerRatio, maxCoC * 2.2);
    u.uMaxCoC.value = maxCoC;
    u.uLoca.value = loca;
    u.uAirySigmaPx.value = Math.min(airySigmaPx, 1.8);
    u.uDofEnable.value = dofEnable;
    const dofTotalUm = (2.0 * lambdaUm) / (na * na);
    return { na, viewHUm, pxPerUm, cocPxPerRatio, airySigmaPx: u.uAirySigmaPx.value, dofTotalUm };
  }

  render(scene, camera, timeSec = 0, target = null) {
    const r = this.renderer;
    const prevTone = r.toneMapping;
    r.toneMapping = THREE.NoToneMapping; // keep true linear HDR through optics!
    this.lensMat.uniforms.uNear.value = camera.near;
    this.lensMat.uniforms.uFar.value = camera.far;
    this.sensorMat.uniforms.uTime.value = timeSec;

    // 1. Scene -> HDR + depth
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);

    // 1b. Optional depth-occluded monumental text in linear HDR (receives true lens Airy/bloom downstream)
    let sceneTex = this.sceneRT.texture;
    if (this.embedMat.uniforms.uHasEmbed.value > 0.5) {
      this.embedMat.uniforms.uNear.value = camera.near;
      this.embedMat.uniforms.uFar.value = camera.far;
      this.quad.material = this.embedMat;
      r.setRenderTarget(this.embedRT);
      r.render(this.quadScene, this.quadCam);
      sceneTex = this.embedRT.texture;
    }
    this.lensMat.uniforms.tColor.value = sceneTex;

    // 2. Lens gather + LoCA + Airy MTF
    this.quad.material = this.lensMat;
    r.setRenderTarget(this.lensRT);
    r.render(this.quadScene, this.quadCam);

    // 3. Bloom pyramid
    this.quad.material = this.downMat;
    let src = this.lensRT;
    for (let i = 0; i < this.downRTs.length; i++) {
      this.downMat.uniforms.tColor.value = src.texture;
      this.downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this.downMat.uniforms.uThreshold.value = i === 0 ? 0.85 : 0.0;
      r.setRenderTarget(this.downRTs[i]);
      r.render(this.quadScene, this.quadCam);
      src = this.downRTs[i];
    }
    this.quad.material = this.upMat;
    let low = this.downRTs[this.downRTs.length - 1];
    for (let i = this.downRTs.length - 2; i >= 0; i--) {
      this.upMat.uniforms.tLow.value = low.texture;
      this.upMat.uniforms.tHigh.value = this.downRTs[i].texture;
      this.upMat.uniforms.uTexelLow.value.set(1 / low.width, 1 / low.height);
      r.setRenderTarget(this.upRTs[i]);
      r.render(this.quadScene, this.quadCam);
      low = this.upRTs[i];
    }

    // 4. Sensor noise + display transform
    this.quad.material = this.sensorMat;
    r.setRenderTarget(target);
    r.render(this.quadScene, this.quadCam);
    r.toneMapping = prevTone;
  }
}
