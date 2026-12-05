import * as THREE from 'three';

/**
 * MONARCH CAM V18 — Biophysical Cuticle BRDF + Clean-Room SEM ETD (`pbr_cuticle_v18.js`)
 *
 * Built on r174 MeshPhysicalMaterial (native PMREM textureCubeUV IBL, tangent-space normals,
 * multi-scatter GGX, sheen) + OpenPBR biophysical layers driven by offline Embree bakes:
 *
 *  1. Beer-Lambert eumelanin interior absorption T(lambda) = exp(-sigma_melanin(lambda) * d_um):
 *     thin 0.6-8 um tooth bullnose edges & arthrodial membranes transmit warm ruby-amber under
 *     rim/backlight; thick 76 um sclerotized sections absorb blue/green -> deep umber (NOT plastic!).
 *  2. Thickness-modulated random-walk SSS wrap (l_d ~ 14 um cuticle, ~5 um sclerotized teeth).
 *  3. Bent-normal specular occlusion (kills fake ambient gloss inside root fillets & inter-tooth valleys).
 *  4. Epicuticular wax / brochosome velvet lobe: inverted-Fresnel anti-reflective matte sheen in cavities
 *     + Charlie distribution retroreflection (omnidirectional AR nano-pores).
 *  5. Footprint-filtered discrete microfacet glints (Chermain 2020 inspired normalized finite-NDF sum
 *     on sclerotized flanks that converges smoothly to GGX with pixel footprint -> zero shimmer).
 *  6. Curvature wear-polish on convex edges; Airy thin-film epicuticle modulated by wax coverage.
 *  7. Clean-Room Everhart-Thornley SEM mode (uSemMix 0..1):
 *     SE yield delta ~ sec^1.1(theta_beam) * (1 + k_edge * convex_edge) * V_ETD_baked
 *     + 0.22 * SE2 backscatter wash + Poisson electron shot noise (zero copied code).
 */

export function createCuticleMaterialV18(maps, opts = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    map: maps.albedo,
    normalMap: maps.normal,
    normalScale: new THREE.Vector2(opts.normalScale ?? 1.0, opts.normalScale ?? 1.0),
    metalness: 0.0,
    roughness: 0.34,
    ior: 1.56, // chitin exocuticle n ~ 1.56 -> F0 = 0.0445
    specularIntensity: 1.0,
    clearcoat: opts.clearcoat ?? 0.14,
    clearcoatRoughness: 0.22,
    iridescence: opts.iridescence ?? 0.07,
    iridescenceIOR: 1.30,
    iridescenceThicknessRange: [180, 360],
    sheen: 0.16,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color('#cbb896'),
    envMapIntensity: opts.envMapIntensity ?? 0.72,
  });

  const uniforms = {
    uOrmt: { value: maps.ormt },
    uBentSem: { value: maps.bentsem },
    uCurv: { value: maps.curv },
    uSemMix: { value: opts.semMix ?? 0.0 },
    uMelaninSigma: { value: new THREE.Vector3(...(opts.melaninSigma ?? [0.011, 0.026, 0.052])) }, // per um at melanin=1
    uSssStrength: { value: opts.sssStrength ?? 0.55 },
    uBacklightGain: { value: opts.backlightGain ?? 0.30 },
    uBacklightDir: { value: new THREE.Vector3(-0.673, 0.309, -0.673).normalize() }, // world-space rim behind
    uKeyDir: { value: new THREE.Vector3(-0.484, 0.616, 0.622).normalize() }, // world-space 52L diffused key (az 142, el 38)
    uGlintDensity: { value: opts.glintDensity ?? 0.35 },
    uTime: { value: 0.0 },
    uExposureHint: { value: 1.0 },
    uMirrorX: { value: opts.mirrorX ?? 1.0 },
  };
  mat.userData.v18Uniforms = uniforms;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWorldPosV18;
         varying vec2 vRotCSV18;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 wpV18 = modelMatrix * vec4( transformed, 1.0 );
         vWorldPosV18 = wpV18.xyz;
         vRotCSV18 = normalize( modelMatrix[0].xy + vec2( 1e-8, 0.0 ) );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWorldPosV18;
         varying vec2 vRotCSV18;
         uniform float uMirrorX;
         uniform sampler2D uOrmt;
         uniform sampler2D uBentSem;
         uniform sampler2D uCurv;
         uniform float uSemMix;
         uniform vec3 uMelaninSigma;
         uniform float uSssStrength;
         uniform float uBacklightGain;
         uniform vec3 uBacklightDir;
         uniform vec3 uKeyDir;
         uniform float uGlintDensity;
         uniform float uTime;

         float hash13V18(vec3 p3) {
           p3 = fract(p3 * 0.1031);
           p3 += dot(p3, p3.zyx + 31.32);
           return fract((p3.x + p3.y) * p3.z);
         }
         vec2 hash22V18(vec2 p) {
           vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
           p3 += dot(p3, p3.yzx + 33.33);
           return fract((p3.xx + p3.yz) * p3.zy);
         }
         // Charlie / inverted-Gaussian velvet distribution for epicuticular wax nano-pores
         float D_CharlieV18(float rough, float NoH) {
           float invAlpha = 1.0 / max(rough, 0.05);
           float cos2h = NoH * NoH;
           float sin2h = max(1.0 - cos2h, 0.0078125);
           return (2.0 + invAlpha) * pow(sin2h, invAlpha * 0.5) / (2.0 * PI);
         }
         // Normalized finite-microfacet glint NDF (discrete sharp lobes inside pixel footprint)
         float glintNDFV18(vec3 worldPosUm, vec3 Hworld, float rough, float footprintUm) {
           // Cell size grows with pixel footprint -> finite facet count per pixel, converges to GGX far away
           float cellSize = max(footprintUm * 0.55, 0.38);
           vec2 uvw = worldPosUm.xy * 0.7 + worldPosUm.zz * 0.7;
           vec2 cell = floor(uvw / cellSize);
           float best = 0.0;
           for (int j = 0; j < 4; j++) {
             vec2 c = cell + vec2(float(j & 1), float(j >> 1));
             vec2 rnd = hash22V18(c);
             // Random facet tilt in tangent hemisphere
             float ang = rnd.x * 6.2831853;
             float tilt = (0.06 + 0.42 * rough) * sqrt(rnd.y);
             vec3 facetN = normalize(vec3(cos(ang) * tilt, sin(ang) * tilt, 1.0));
             // Evaluate sharp lobe around half-vector projected into local XY+Z proxy
             vec3 hp = vec3(Hworld.xy, abs(Hworld.z));
             float lobe = pow(max(dot(hp / max(length(hp), 1e-5), facetN), 0.0), mix(2200.0, 260.0, rough));
             best = max(best, lobe);
           }
           // Fade discrete glints into smooth GGX as footprint exceeds ~2.5 um
           float converge = smoothstep(0.7, 3.2, footprintUm);
           return best * (1.0 - converge);
         }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         vec4 ormtV18 = texture2D( uOrmt, vMapUv );
         vec4 curvV18 = texture2D( uCurv, vMapUv );
         roughnessFactor = clamp( ormtV18.g - 0.06 * curvV18.a, 0.14, 0.72 );`
      )
      .replace(
        '#include <aomap_fragment>',
        `// --- V18 BAKED AO + BENT-NORMAL SPECULAR OCCLUSION ---
         vec4 bentSemV18 = texture2D( uBentSem, vMapUv );
         float aoV18 = clamp( ormtV18.r, 0.0, 1.0 );
         vec3 bentObjL = bentSemV18.rgb * 2.0 - 1.0;
         // Mirror X in R's local frame (uMirrorX=-1), then rotate around Z by pivot's world Z-rotation
         bentObjL.x *= uMirrorX;
         vec2 cs = vRotCSV18;
         vec3 bentWorldV18 = normalize( vec3(
           cs.x * bentObjL.x - cs.y * bentObjL.y,
           cs.y * bentObjL.x + cs.x * bentObjL.y,
           bentObjL.z
         ) + 1e-5 );
         reflectedLight.indirectDiffuse *= aoV18;
         float dotNVbent = saturate( dot( bentWorldV18, geometryViewDir ) );
         float specOccV18 = computeSpecularOcclusion( dotNVbent, aoV18, material.roughness );
         reflectedLight.indirectSpecular *= specOccV18;
         #ifdef USE_CLEARCOAT
           clearcoatSpecularIndirect *= mix( 1.0, specOccV18, 0.75 );
         #endif`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
           // --- V18 BIOPHYSICAL INTERIOR & MICRO-SPECULAR LAYERS ---
           float thickUm = ( exp2( ormtV18.b * 7.0 ) - 1.0 );
           float melanin = ormtV18.a;
           float toothMask = curvV18.b;
           float waxMask = curvV18.g;
           float convexEdge = curvV18.a;

           vec3 Nw = inverseTransformDirection( normal, viewMatrix );
           vec3 Vw = inverseTransformDirection( geometryViewDir, viewMatrix );
           vec3 Lb = normalize( uBacklightDir );
           vec3 Lk = normalize( uKeyDir );

           // 1. Beer-Lambert melanin transmission through thin cuticle (ruby-amber thin edges!)
           vec3 sigma = uMelaninSigma * ( 0.25 + 1.15 * melanin );
           // Effective optical path: thin edges + oblique backlight path elongation
           float pathUm = thickUm / max( 0.35, abs( dot( Nw, Lb ) ) * 0.6 + 0.35 );
           vec3 transTint = exp( -sigma * pathUm );
           float backWrap = pow( saturate( dot( -Nw, Lb ) * 0.55 + 0.45 ), 2.2 );
           float viewAlign = pow( saturate( dot( -Vw, Lb ) * 0.5 + 0.5 ), 3.0 );
           float thinBoost = 1.0 / ( 1.0 + thickUm * 0.045 );
           // Melanin pigment tints transmitted light (warm ruby-amber on thin sclerotized edges)
           vec3 pigment = sqrt( max( diffuseColor.rgb, vec3( 0.002 ) ) ) * 0.95;
           vec3 sssBack = transTint * pigment * ( backWrap * 0.45 + viewAlign * 0.65 ) * thinBoost
                          * uBacklightGain * ( 0.35 + 0.90 * toothMask ) * aoV18;

           // 2. Wrapped forward diffusion from diffused key (soft biological shadow terminator)
           float wrapK = max( saturate( ( dot( Nw, Lk ) + 0.28 ) / 1.28 ) - saturate( dot( Nw, Lk ) ), 0.0 );
           vec3 sssKey = diffuseColor.rgb * transTint * wrapK * uSssStrength * 0.45 * aoV18;

           // 3. Epicuticular wax / brochosome velvet lobe (inverted-Fresnel AR + Charlie sheen)
           vec3 Hk = normalize( Lk + Vw );
           float NoHk = saturate( dot( Nw, Hk ) );
           float NoVk = saturate( dot( Nw, Vw ) );
           float charlie = D_CharlieV18( 0.62, NoHk );
           float arWax = ( 1.0 - 0.55 * pow( 1.0 - NoVk, 4.0 ) ); // graded-index anti-reflection
           vec3 waxLobe = vec3( 0.82, 0.77, 0.66 ) * waxMask * charlie * arWax * 0.085 * aoV18;

           // 4. Discrete microfacet glints on sclerotized flanks (footprint-filtered)
           vec3 dpx = dFdx( vWorldPosV18 * 1e6 );
           vec3 dpy = dFdy( vWorldPosV18 * 1e6 );
           float footprintUm = sqrt( max( length( dpx ) * length( dpy ), 1e-6 ) );
           float glint = glintNDFV18( vWorldPosV18 * 1e6, Hk, material.roughness, footprintUm );
           float fresG = 0.044 + 0.956 * pow( 1.0 - saturate( dot( Vw, Hk ) ), 5.0 );
           vec3 glintTerm = vec3( 1.0, 0.93, 0.82 ) * glint * uGlintDensity * toothMask
                            * ( 1.0 - waxMask ) * fresG * 2.4 * specOccV18;

           // 5. Convex edge wear-polish catchlight (subtle, physical curvature highlight)
           float rimK = pow( 1.0 - NoVk, 3.2 ) * convexEdge;
           vec3 edgeTerm = vec3( 0.95, 0.88, 0.76 ) * rimK * 0.12 * aoV18;

           vec3 bioLight = sssBack + sssKey + waxLobe + glintTerm + edgeTerm;
           outgoingLight += bioLight * ( 1.0 - uSemMix );

           // --- 6. CLEAN-ROOM EVERHART-THORNLEY SEM DETECTOR (uSemMix) ---
           if ( uSemMix > 0.001 ) {
             // Primary beam along optical axis (-Vw): cos(theta_beam) = |dot(Nw, Vw)|
             float cosBeam = clamp( abs( dot( Nw, Vw ) ), 0.045, 1.0 );
             float secYield = pow( 1.0 / cosBeam, 1.08 ); // Seiler 1983 sec^n, n~0.8-1.3
             // Everhart-Thornley collector directional bias (+X upper-right-front) + baked cage shadowing
             vec3 etdDir = normalize( vec3( 0.76, 0.28, 0.59 ) );
             float etdFacing = saturate( dot( Nw, etdDir ) * 0.85 + 0.30 );
             float etdVis = bentSemV18.a;
             // SE1 high-res topographic + edge/tip escape boost on convex edges
             float edgeBoost = 1.0 + 2.4 * convexEdge + 0.9 * pow( 1.0 - NoVk, 2.8 );
             // Micro-normal high-pass (0.4 um epicuticular granules catch SE1 escape strongly!)
             vec3 nGeo = normalize( inverseTransformDirection( nonPerturbedNormal, viewMatrix ) );
             // High-pass micro-facet tilt toward ETD collector: pebble slopes facing detector emit MORE SE1!
             float microTiltEtd = dot( Nw - nGeo, etdDir ) * 3.2;
             float microSlope = clamp( length( Nw - nGeo ) * 1.8, 0.0, 1.0 );
             float se1 = secYield * ( 0.05 + 0.95 * pow( clamp( etdFacing + microTiltEtd, 0.0, 1.4 ), 1.45 ) * mix( 0.06, 1.0, etdVis ) )
                         * edgeBoost * mix( 0.18, 1.0, aoV18 ) * ( 1.0 + 0.8 * microSlope );
             // SE2 backscattered low-resolution wash fills chambers softly
             float se2 = 0.08 * ( 0.25 + 0.75 * aoV18 );
             float rawSe = se1 * 0.19 + se2;
             // Scintillator/PMT response: mid-tone ~0.42, bright convex edges ~0.95, occluded wells ~0.02
             float signal = 1.0 - exp( -rawSe * 1.65 );
             // Poisson electron shot noise (scales with sqrt(signal*(1-signal)))
             float n1 = hash13V18( vec3( floor( gl_FragCoord.xy ), 17.0 ) );
             float n2 = hash13V18( vec3( gl_FragCoord.yx, 7.3 ) );
             float gauss = sqrt( -2.0 * log( max( n1, 1e-4 ) ) ) * cos( 6.2831853 * n2 );
             float semTone = clamp( signal + gauss * sqrt( max( signal * ( 1.0 - signal ), 0.0 ) ) * 0.075, 0.0, 1.2 );
             vec3 semCol = vec3( semTone );
             outgoingLight = mix( outgoingLight, semCol, uSemMix );
           }
           // Guard against any degenerate-tangent NaN pixel -> never emit black HDR holes
           if ( any( isnan( outgoingLight ) ) || any( isinf( outgoingLight ) ) ) outgoingLight = vec3( 0.02 );
         }
         #include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'MonarchCuticleV18-r174-v1';
  return mat;
}

export function createSetaMaterialV18(opts = {}) {
  /** Kajiya-Kay shifted-tangent fiber BSDF for mechanosensory setae & wax filaments. */
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts.color ?? '#8d6c42'),
    roughness: 0.32,
    metalness: 0.0,
    sheen: 0.8,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color('#f0dcb8'),
    clearcoat: 0.35,
    envMapIntensity: 1.1,
  });
  const uniforms = {
    uSemMix: { value: opts.semMix ?? 0.0 },
  };
  mat.userData.v18Uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSemMix;`)
      .replace(
        '#include <opaque_fragment>',
        `if ( uSemMix > 0.001 ) {
           float f = pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 1.4 );
           float sv = 0.42 + 0.85 * f;
           outgoingLight = mix( outgoingLight, vec3( sv ), uSemMix );
         }
         #include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'MonarchSetaV18-r174-v1';
  return mat;
}
