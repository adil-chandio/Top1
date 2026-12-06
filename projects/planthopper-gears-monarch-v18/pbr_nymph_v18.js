import * as THREE from 'three';

/**
 * MONARCH CAM V18 — Pillar 2 Biophysical Materials (Living Nymph, Compound Eye, Wax Plume, Rubus Leaf)
 *
 * Driven by full-scene Embree vertex bakes (_bake1 = [ao, log2(1+thick_um)/12, curv, scler],
 * _bake2 = [pit_mask, areole_zone, wax_zone, part_id]) + seamless 3D object-space micro-relief
 * evaluated through a screen-space cotangent frame (zero UV seams on articulated body parts!).
 */

const COMMON_NOISE = /* glsl */ `
  vec3 hash33N( vec3 p3 ) {
    p3 = fract( p3 * vec3( 0.1031, 0.1030, 0.0973 ) );
    p3 += dot( p3, p3.yxz + 33.33 );
    return fract( ( p3.xxy + p3.yxx ) * p3.zyx );
  }
  float hash13N( vec3 p3 ) {
    p3 = fract( p3 * 0.1031 );
    p3 += dot( p3, p3.zyx + 31.32 );
    return fract( ( p3.x + p3.y ) * p3.z );
  }
  float vnoiseN( vec3 p ) {
    vec3 i = floor( p ); vec3 f = fract( p );
    vec3 u = f * f * ( 3.0 - 2.0 * f );
    float a = hash13N( i );
    float b = hash13N( i + vec3( 1, 0, 0 ) );
    float c = hash13N( i + vec3( 0, 1, 0 ) );
    float d = hash13N( i + vec3( 1, 1, 0 ) );
    float e = hash13N( i + vec3( 0, 0, 1 ) );
    float g = hash13N( i + vec3( 1, 0, 1 ) );
    float h = hash13N( i + vec3( 0, 1, 1 ) );
    float k = hash13N( i + vec3( 1, 1, 1 ) );
    return mix( mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y ),
                mix( mix( e, g, u.x ), mix( h, k, u.x ), u.y ), u.z );
  }
  float fbmN( vec3 p ) {
    return 0.55 * vnoiseN( p ) + 0.28 * vnoiseN( p * 2.03 + 7.1 ) + 0.17 * vnoiseN( p * 4.11 + 19.7 );
  }
  // 3D Voronoi F1 & F2-F1 (reticulated cuticle areoles & jigsaw epidermal pavement cells)
  vec2 voronoiN( vec3 p, float jitter ) {
    vec3 ip = floor( p ); vec3 fp = fract( p );
    float f1 = 8.0; float f2 = 8.0;
    for ( int z = -1; z <= 1; z++ )
    for ( int y = -1; y <= 1; y++ )
    for ( int x = -1; x <= 1; x++ ) {
      vec3 g = vec3( float( x ), float( y ), float( z ) );
      vec3 o = hash33N( ip + g ) * jitter + ( 0.5 - 0.5 * jitter );
      float d = length( g + o - fp );
      if ( d < f1 ) { f2 = f1; f1 = d; }
      else if ( d < f2 ) { f2 = d; }
    }
    return vec2( f1, f2 - f1 );
  }
  // Cotangent-frame normal perturbation from scalar height h (Mikkelsen surface-gradient bump)
  vec3 perturbNrmCotangent( vec3 surfPos, vec3 surfNrm, float height, float scale ) {
    vec3 dpx = dFdx( surfPos ); vec3 dpy = dFdy( surfPos );
    float dhx = dFdx( height ); float dhy = dFdy( height );
    vec3 r1 = cross( dpy, surfNrm );
    vec3 r2 = cross( surfNrm, dpx );
    float det = dot( dpx, r1 );
    vec3 grad = sign( det ) * ( dhx * r1 + dhy * r2 );
    return normalize( abs( det ) * surfNrm - scale * grad );
  }
`;

export function createNymphCuticleMaterialV18(opts = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.40,
    metalness: 0.0,
    ior: 1.56,
    clearcoat: 0.10,
    clearcoatRoughness: 0.32,
    sheen: 0.10,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color('#a9a291'),
    envMapIntensity: opts.envMapIntensity ?? 0.75,
  });
  const uniforms = {
    uKeyDir: { value: new THREE.Vector3(-0.484, 0.616, 0.622).normalize() },
    uBackDir: { value: new THREE.Vector3(-0.653, 0.375, -0.658).normalize() },
    uSemMix: { value: 0.0 },
  };
  mat.userData.v18Uniforms = uniforms;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 _bake1;
        attribute vec4 _bake2;
        varying vec4 vBake1;
        varying vec4 vBake2;
        varying vec3 vObjMm;
        varying vec3 vViewPosN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBake1 = _bake1;
        vBake2 = _bake2;
        vObjMm = position * 1000.0;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vViewPosN = ( modelViewMatrix * vec4( transformed, 1.0 ) ).xyz;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vBake1;
        varying vec4 vBake2;
        varying vec3 vObjMm;
        varying vec3 vViewPosN;
        uniform vec3 uKeyDir;
        uniform vec3 uBackDir;
        uniform float uSemMix;
        ${COMMON_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float aoN = clamp( vBake1.x, 0.0, 1.0 );
        float thickUmN = exp2( vBake1.y * 12.0 ) - 1.0;
        float curvN = vBake1.z;
        float sclerN = vBake1.w;
        float pitN = vBake2.x;
        float areoleZone = vBake2.y;
        float waxN = vBake2.z;
        float partId = vBake2.w;

        // --- Anatomical pigment map (real Issus nymph: dark umber ground + straw-ivory calligraphy) ---
        vec3 P = vObjMm;
        float tergT = clamp( ( -0.26 - P.x ) / 0.205, 0.0, 6.99 );
        float segIdx = floor( tergT );
        float segPh = fract( tergT );
        float onAbdomen = smoothstep( -0.18, -0.32, P.x );
        float nBig = fbmN( P * vec3( 2.2, 3.4, 2.8 ) + 3.1 );
        float nFine = vnoiseN( P * 9.5 );

        // REAL Issus palette (M.P. Lewis / O. Krischan macros): mottled ash-taupe / grey-umber + bone-ivory
        // marbling with granular peppered edges — NOT warm caramel or clean cartoon camouflage!
        float grain1 = vnoiseN( P * 34.0 );
        float grain2 = vnoiseN( P * 92.0 );
        float stipple = smoothstep( 0.66, 0.78, vnoiseN( P * 145.0 ) );
        vec3 umber = vec3( 0.026, 0.022, 0.017 ) * ( 0.80 + 0.40 * nFine );
        vec3 taupe = vec3( 0.112, 0.098, 0.080 ) * ( 0.85 + 0.30 * grain1 );
        vec3 ivory = vec3( 0.235, 0.218, 0.182 ) * ( 0.88 + 0.24 * grain2 );

        float sideSym = abs( P.y );
        float marbleField = nBig + 0.16 * ( grain1 - 0.5 ) + 0.09 * ( grain2 - 0.5 ) + 0.07 * sin( P.x * 7.0 - sideSym * 8.0 );
        float callig = smoothstep( 0.53, 0.60, marbleField );
        // Pale pronotal carinae & broken crown median line
        float carina = exp( -pow( ( sideSym - 0.74 ) / 0.045, 2.0 ) ) * smoothstep( 0.25, 0.40, P.x ) * ( 1.0 - smoothstep( 0.82, 0.95, P.x ) ) * ( 0.65 + 0.35 * grain1 );
        float medianStripe = exp( -pow( P.y / 0.035, 2.0 ) ) * smoothstep( 0.35, 0.65, P.x ) * 0.45;

        // Abdominal tergites: matte mottled umber-taupe with subtle posterior edge & paired pale pit-field patches (NO wasp hoops!)
        float postRim = smoothstep( 0.78, 0.88, segPh ) * ( 1.0 - smoothstep( 0.92, 1.0, segPh ) ) * onAbdomen;
        float latBand = exp( -pow( ( sideSym - ( 0.50 - 0.030 * segIdx ) ) / 0.14, 2.0 ) ) * onAbdomen;
        float tergMottle = smoothstep( 0.42, 0.62, fbmN( P * vec3( 5.5, 7.0, 5.5 ) + 11.0 ) + 0.15 * ( grain1 - 0.5 ) );
        float darkTransverse = ( smoothstep( 0.0, 0.06, segPh ) - smoothstep( 0.06, 0.16, segPh ) ) * onAbdomen;

        float paleAmtHead = clamp( max( callig, max( carina, medianStripe ) ), 0.0, 1.0 );
        vec3 pigHead = mix( mix( umber, taupe, smoothstep( 0.35, 0.52, marbleField ) ), ivory, paleAmtHead * 0.85 );
        vec3 pigAbd = mix( mix( umber, taupe, 0.35 + 0.55 * tergMottle ), ivory * 0.85, latBand * 0.35 + postRim * 0.22 );
        vec3 pig = mix( pigHead, pigAbd, onAbdomen );
        pig *= ( 1.0 - 0.22 * darkTransverse );
        pig *= ( 1.0 - 0.35 * stipple ); // fine dark peppered melanin granules!

        // Sensory pits: pale sclerotized collar around dark waxy cupola bowl (Bräunig pit organs)
        float pitRim = smoothstep( 0.15, 0.38, pitN ) * ( 1.0 - smoothstep( 0.58, 0.82, pitN ) );
        float pitBowl = smoothstep( 0.62, 0.88, pitN );
        pig = mix( pig, vec3( 0.225, 0.205, 0.168 ), pitRim * 0.88 );
        pig = mix( pig, vec3( 0.018, 0.015, 0.012 ), pitBowl * 0.92 );

        // Wing pads: dark umber-brown with mottled ash margin & paler raised longitudinal veins
        if ( partId > 0.12 && partId < 0.30 ) {
          float marginW = smoothstep( -0.38, -0.66, P.x ) * 0.6 + smoothstep( 0.80, 0.98, sideSym ) * 0.5;
          pig = mix( vec3( 0.024, 0.019, 0.014 ), vec3( 0.165, 0.148, 0.120 ), clamp( marginW + 0.35 * tergMottle, 0.0, 1.0 ) );
          pig *= ( 1.0 + 0.35 * curvN ); // pale vein ridges
        }
        // Legs: mottled umber/taupe with dark annulations + near-black tarsal claws & hind tibial spine tips
        if ( partId > 0.40 ) {
          float band = smoothstep( 0.42, 0.64, vnoiseN( P * 7.5 ) );
          pig = mix( vec3( 0.028, 0.022, 0.016 ), vec3( 0.135, 0.118, 0.092 ), band * 0.75 );
          if ( partId > 0.72 ) pig = mix( pig, vec3( 0.014, 0.011, 0.009 ), 0.65 );
        }
        // Epicuticular wax bloom in recesses (achromatic grey, NOT white glow)
        pig = mix( pig, vec3( 0.16, 0.16, 0.155 ), waxN * 0.18 );
        pig *= ( 1.0 - 0.12 * sclerN );
        diffuseColor.rgb = pig;
        float roughN = clamp( 0.46 + 0.18 * waxN - 0.06 * curvN + 0.10 * ( grain2 - 0.5 ) + 0.06 * onAbdomen, 0.32, 0.76 );`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = roughN;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Seamless 3D micro-relief height (in mm): reticulated areoles + punctate tergite pits + granules
          float hMicro = 0.0;
          float areoleAmt = max( areoleZone, smoothstep( -0.30, 0.20, P.x ) * ( partId < 0.10 ? 0.85 : 0.0 ) );
          if ( areoleAmt > 0.01 ) {
            vec3 wp = P + 0.04 * ( vec3( vnoiseN( P * 9.0 ), vnoiseN( P * 9.0 + 4.0 ), vnoiseN( P * 9.0 + 9.0 ) ) - 0.5 );
            vec2 vo = voronoiN( wp * 48.0, 0.86 );
            hMicro -= areoleAmt * 0.00095 * ( 1.0 - smoothstep( 0.010, 0.055, vo.y ) );
          }
          // Dense fine punctate micro-pits on tergites (~14 um cells)
          vec2 vp = voronoiN( P * 68.0 + 11.0, 0.75 );
          float punct = ( 1.0 - smoothstep( 0.06, 0.24, vp.x ) ) * onAbdomen;
          hMicro -= punct * 0.0014;
          // Isotropic 5 um epicuticular granules everywhere (+ slightly coarser shagreen on leg segments so caps aren't glossy balloons)
          hMicro += ( vnoiseN( P * 185.0 ) - 0.5 ) * 0.0011;
          if ( partId > 0.40 ) hMicro += ( vnoiseN( P * 115.0 ) - 0.5 ) * 0.0022;
          normal = perturbNrmCotangent( -vViewPosN, normal, hMicro * 0.001, 1.0 );
        }`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= mix( 1.0, aoN, 0.92 );
        float dotNVn = saturate( dot( normal, geometryViewDir ) );
        float specOccN = computeSpecularOcclusion( dotNVn, aoN, material.roughness );
        reflectedLight.indirectSpecular *= specOccN;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= mix( 1.0, specOccN, 0.8 );
        #endif`)
      .replace('#include <opaque_fragment>', `{
          vec3 NwN = inverseTransformDirection( normal, viewMatrix );
          vec3 VwN = inverseTransformDirection( geometryViewDir, viewMatrix );
          vec3 LbN = normalize( uBackDir );
          vec3 LkN = normalize( uKeyDir );
          // Beer-Lambert melanin thin-margin transmission (joints & tergite posterior rims glow warm amber)
          vec3 sigN = vec3( 0.006, 0.015, 0.031 ) * ( 0.4 + 1.2 * sclerN );
          vec3 trN = exp( -sigN * min( thickUmN, 900.0 ) / max( 0.35, abs( dot( NwN, LbN ) ) ) );
          float backN = pow( saturate( dot( -NwN, LbN ) * 0.55 + 0.45 ), 2.0 );
          float vaN = pow( saturate( dot( -VwN, LbN ) * 0.5 + 0.5 ), 3.0 );
          vec3 sssN = trN * sqrt( diffuseColor.rgb ) * ( backN * 0.5 + vaN * 0.6 ) * 0.28 * aoN;
          float wrapN = max( saturate( ( dot( NwN, LkN ) + 0.28 ) / 1.28 ) - saturate( dot( NwN, LkN ) ), 0.0 );
          outgoingLight += ( sssN + diffuseColor.rgb * trN * wrapN * 0.18 * aoN ) * ( 1.0 - uSemMix );
          if ( uSemMix > 0.001 ) {
            float cb = clamp( abs( dot( NwN, VwN ) ), 0.05, 1.0 );
            float sy = pow( 1.0 / cb, 1.08 );
            float ef = saturate( dot( NwN, normalize( vec3( 0.76, 0.28, 0.59 ) ) ) * 0.85 + 0.30 );
            float sig = 1.0 - exp( -( sy * ( 0.05 + 0.95 * ef ) * ( 1.0 + 2.0 * curvN ) * mix( 0.18, 1.0, aoN ) * 0.20 + 0.07 * aoN ) * 1.65 );
            outgoingLight = mix( outgoingLight, vec3( sig ), uSemMix );
          }
          if ( any( isnan( outgoingLight ) ) ) outgoingLight = vec3( 0.02 );
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'MonarchNymphCuticleV18-v1';
  return mat;
}

export function createCompoundEyeMaterialV18() {
  /** Hexagonal ommatidia cornea: ~28 um facets with domed normals, inter-facet seams & ruby-brown pigment. */
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.16,
    metalness: 0.0,
    ior: 1.45,
    clearcoat: 0.20,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.0,
  });
  const uniforms = { uSemMix: { value: 0.0 } };
  mat.userData.v18Uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 _bake1;
        varying float vEyeAo;
        varying vec3 vObjMmE;
        varying vec3 vViewPosE;
        varying vec3 vObjNrmE;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vEyeAo = _bake1.x; vObjMmE = position * 1000.0; vObjNrmE = normal;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vViewPosE = ( modelViewMatrix * vec4( transformed, 1.0 ) ).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vEyeAo;
        varying vec3 vObjMmE;
        varying vec3 vViewPosE;
        varying vec3 vObjNrmE;
        uniform float uSemMix;
        ${COMMON_NOISE}
        // Hex lattice nearest & second-nearest in 2D -> facet center & border distance
        vec4 hexFacet( vec2 p ) {
          vec2 s = vec2( 1.0, 1.7320508 );
          vec4 hC = floor( vec4( p, p - vec2( 0.5, 1.0 ) ) / s.xyxy ) + 0.5;
          vec4 h = vec4( p - hC.xy * s, p - ( hC.zw + 0.5 ) * s );
          vec2 gv = dot( h.xy, h.xy ) < dot( h.zw, h.zw ) ? h.xy : h.zw;
          vec2 id = p - gv;
          vec2 a = abs( gv );
          float edgeD = 0.5 - max( dot( a, s * 0.5 ), a.x ); // distance to hex border
          return vec4( gv, edgeD, hash13N( vec3( id, 7.0 ) ) );
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Seamless 3D Voronoi ommatidia directly on the unit eye sphere (27-neighbor exact F2-F1 -> C1 continuous, zero seams!)
        vec3 eyeC = vec3( 1.15, vObjMmE.y > 0.0 ? 0.48 : -0.48, 0.94 );
        vec3 er = normalize( vObjMmE - eyeC );
        vec2 voE = voronoiN( er * 9.0, 0.85 ); // ~22 um irregular polygonal ommatidia on smaller bead eye
        float facetHash = hash13N( floor( er * 9.0 ) );
        float dorsal = smoothstep( 0.98, 1.14, vObjMmE.z );
        // Real Issus nymph eyes: pale buff/ochre-olive ventrally & laterally, darker umber dorsal crown
        vec3 eyeBase = mix( vec3( 0.048, 0.028, 0.014 ), vec3( 0.012, 0.008, 0.005 ), dorsal );
        eyeBase *= ( 0.90 + 0.18 * facetHash );
        // Subtle inter-ommatidial pigment seams
        eyeBase *= mix( 0.78, 1.0, smoothstep( 0.005, 0.045, voE.y ) );
        diffuseColor.rgb = eyeBase;
        float seamE = 1.0 - smoothstep( 0.005, 0.04, voE.y );`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix( 0.30, 0.42, seamE );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Subtle C1 convex corneal lenslet per ommatidium (~0.7 um dome — fine granular facets, no disco wireframe)
          float domeH = smoothstep( 0.0, 0.12, voE.y ) * 0.0007;
          normal = perturbNrmCotangent( -vViewPosE, normal, domeH * 0.001, 1.0 );
        }`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= vEyeAo;
        reflectedLight.indirectSpecular *= mix( 0.35, 1.0, vEyeAo );`)
      .replace('#include <opaque_fragment>', `
        if ( uSemMix > 0.001 ) {
          float sv = 0.35 + 0.35 * smoothstep( 0.02, 0.14, voE.y );
          outgoingLight = mix( outgoingLight, vec3( sv ), uSemMix );
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'MonarchCompoundEyeV18-v1';
  return mat;
}

export function createWaxPlumeMaterialV18(opts = {}) {
  /** Brochosme-coated hollow curled wax filaments: strong forward scatter + Charlie velvet + fiber sheen. */
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#cfd0d8'),
    roughness: 0.58,
    metalness: 0.0,
    ior: 1.46,
    sheen: 0.85,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color('#eef0ff'),
    clearcoat: 0.0,
    envMapIntensity: 0.85,
  });
  const uniforms = {
    uKeyDir: { value: new THREE.Vector3(-0.484, 0.616, 0.622).normalize() },
    uBackDir: { value: new THREE.Vector3(-0.653, 0.375, -0.658).normalize() },
    uSemMix: { value: 0.0 },
    uBoost: { value: opts.boost ?? 1.0 },
  };
  mat.userData.v18Uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uKeyDir; uniform vec3 uBackDir; uniform float uSemMix; uniform float uBoost;
        ${COMMON_NOISE}`)
      .replace('#include <opaque_fragment>', `{
          vec3 NwW = inverseTransformDirection( normal, viewMatrix );
          vec3 VwW = inverseTransformDirection( geometryViewDir, viewMatrix );
          vec3 LbW = normalize( uBackDir );
          vec3 LkW = normalize( uKeyDir );
          // Hollow wax cylinder forward transmission (silky backlit plume, NOT neon white!)
          float fwdW = pow( saturate( dot( -VwW, LbW ) * 0.6 + 0.4 ), 2.6 );
          float wrapW = saturate( dot( NwW, LkW ) * 0.5 + 0.5 );
          vec3 waxTint = vec3( 0.86, 0.87, 0.93 );
          vec3 scatW = waxTint * ( 0.42 * fwdW + 0.22 * wrapW ) * uBoost;
          // Micro-brochosme granularity along filament
          outgoingLight += scatW * ( 1.0 - uSemMix );
          if ( uSemMix > 0.001 ) {
            float f = pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 1.3 );
            outgoingLight = mix( outgoingLight, vec3( 0.48 + 0.72 * f ), uSemMix );
          }
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'MonarchWaxPlumeV18-v1';
  return mat;
}

export function createLeafMaterialV18() {
  /** Rubus leaf cuticle: jigsaw epidermal cells, stomata, vein paler tint, chlorophyll Beer-Lambert SSS & baked nymph shadow. */
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.0,
    ior: 1.42, // epicuticular wax n ~ 1.42-1.45 (lower specular than chitin!)
    clearcoat: 0.07,
    clearcoatRoughness: 0.45,
    side: THREE.DoubleSide,
    envMapIntensity: 0.80,
  });
  const uniforms = {
    uKeyDir: { value: new THREE.Vector3(-0.484, 0.616, 0.622).normalize() },
    uBackDir: { value: new THREE.Vector3(-0.653, 0.375, -0.658).normalize() },
    uSemMix: { value: 0.0 },
  };
  mat.userData.v18Uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 _bake1;
        attribute vec4 _leaf;
        varying vec4 vLeafBake;
        varying vec4 vLeafAttr;
        varying vec3 vObjMmL;
        varying vec3 vViewPosL;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeafBake = _bake1; vLeafAttr = _leaf; vObjMmL = position * 1000.0;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vViewPosL = ( modelViewMatrix * vec4( transformed, 1.0 ) ).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vLeafBake;
        varying vec4 vLeafAttr;
        varying vec3 vObjMmL;
        varying vec3 vViewPosL;
        uniform vec3 uKeyDir; uniform vec3 uBackDir; uniform float uSemMix;
        ${COMMON_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 PL = vObjMmL;
        float midV = vLeafAttr.x;
        float latV = vLeafAttr.y;
        float mottL = fbmN( PL * 1.6 );
        vec3 leafGreen = mix( vec3( 0.020, 0.048, 0.009 ), vec3( 0.048, 0.092, 0.019 ), mottL );
        vec3 veinCol = vec3( 0.075, 0.108, 0.028 );
        float veinAmt = clamp( midV * 0.85 + latV * 0.45, 0.0, 1.0 );
        // Slight natural yellowing/variegation near serrated margin
        leafGreen = mix( leafGreen, vec3( 0.10, 0.13, 0.030 ), ( 1.0 - vLeafAttr.z ) * 0.35 );
        diffuseColor.rgb = mix( leafGreen, veinCol, veinAmt );
        float aoL = clamp( vLeafBake.x, 0.0, 1.0 );
        float cellMott = vnoiseN( PL * 14.0 );`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp( 0.54 + 0.16 * cellMott - 0.06 * veinAmt, 0.40, 0.78 );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Domain-warped Voronoi jigsaw puzzle epidermal pavement cells (~75 um)
          vec3 warp = vec3( vnoiseN( PL * 5.0 ), vnoiseN( PL * 5.0 + 13.0 ), 0.0 ) - 0.5;
          vec2 vc = voronoiN( ( PL + warp * 0.35 ) * vec3( 13.0, 13.0, 2.0 ), 0.92 );
          float cellCrease = 1.0 - smoothstep( 0.025, 0.10, vc.y );
          // Cuticular micro-striations + sparse stomatal pores inside cells
          float striL = sin( ( PL.x * 0.7 + PL.y ) * 210.0 + vnoiseN( PL * 9.0 ) * 5.0 ) * 0.00018;
          float hL = -cellCrease * 0.0028 + ( vc.x * 0.0022 ) + striL;
          normal = perturbNrmCotangent( -vViewPosL, normal, hL * 0.001, 1.0 );
        }`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= aoL;
        reflectedLight.directDiffuse *= mix( 0.22, 1.0, aoL ); // baked nymph & leg contact shadow on leaf!
        reflectedLight.indirectSpecular *= computeSpecularOcclusion( saturate( dot( normal, geometryViewDir ) ), aoL, material.roughness );`)
      .replace('#include <opaque_fragment>', `{
          vec3 NwL = inverseTransformDirection( normal, viewMatrix );
          vec3 VwL = inverseTransformDirection( geometryViewDir, viewMatrix );
          vec3 LbL = normalize( uBackDir );
          // Chlorophyll transmission through ~180 um mesophyll: glows warm yellow-green under backlight
          float transL = pow( saturate( dot( -VwL, LbL ) * 0.55 + 0.45 ), 2.2 );
          vec3 chloroTr = vec3( 0.16, 0.34, 0.035 ) * transL * 0.55 * aoL;
          outgoingLight += chloroTr * ( 1.0 - uSemMix );
          if ( uSemMix > 0.001 ) outgoingLight = mix( outgoingLight, vec3( 0.35 * aoL + 0.2 ), uSemMix );
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'MonarchRubusLeafV18-v1';
  return mat;
}

export function createTrichomeMaterialV18() {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#8d9970'),
    roughness: 0.38,
    metalness: 0.0,
    sheen: 0.7,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color('#e8efd6'),
    envMapIntensity: 1.0,
  });
  return mat;
}
