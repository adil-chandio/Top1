import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ABYSS_UNIFORMS,
  enhanceAbyssalMaterial,
  createAbyssBackdrop,
  createRiftMaterial,
  createPlumeMaterial,
  createSpotConeMaterial,
  createSonarShellMaterial,
  createCavitationMaterial,
  createMarineSnow,
  createBurstSystem,
} from './abyssal_v16_shaders.js';

export const FPS = 30;
export const DURATION_S = 30.0;
export const TOTAL_FRAMES = Math.round(FPS * DURATION_S); // 900

const ASSET_BASE = '/projects/abyssal-apex-v16/assets_glb';

function classifyMaterial(name) {
  if (name.includes('dunk_eye_amber')) return 'eyeAmber';
  if (name.includes('anom_eye') || name.includes('opab_eye') || name.includes('trilobite_eye')) return 'compoundEye';
  if (name.includes('dunk_throat')) return 'throat';
  if (name.includes('dunk_armor') || name.includes('dunk_fin')) return 'armor';
  if (name.includes('dunk_bone')) return 'blade';
  if (name.includes('dunk_skin')) return 'skin';
  if (name.includes('anom_lobe') || name.includes('opab_lobe')) return 'lobe';
  if (name.startsWith('anom_')) return 'anom';
  if (name.startsWith('opab_')) return 'opab';
  if (name.startsWith('trilobite_')) return 'trilobite';
  if (name.includes('sub_titanium') || name.includes('sub_trim')) return 'titanium';
  if (name.includes('sub_carbon')) return 'carbon';
  if (name.includes('tubeworm_chitin')) return 'tubewormChitin';
  if (name.includes('tubeworm_plume')) return 'tubewormPlume';
  if (name.includes('vent_throat')) return 'generic'; // preserve hot incandescent emissive (no sulfide override)
  if (name.includes('vent_') || name.includes('abyss_rock')) return 'vent';
  if (name.includes('sponge_')) return 'sponge';
  return 'generic';
}

function swimProfileFor(name) {
  if (name === 'Body_Trunk' || name === 'Fin_Rays') {
    return { swimFreq: 3.4, swimWaveK: 4.6, swimAmp: 0.62, lobeFreq: 2.8, lobeWaveK: 2.0, lobeAmp: 0.18, isDunkBody: true };
  }
  if (name.startsWith('Anom_')) {
    return { swimFreq: 2.2, swimWaveK: 2.0, swimAmp: 0.0, lobeFreq: 8.2, lobeWaveK: 5.6, lobeAmp: 0.070 };
  }
  if (name.startsWith('Opab_')) {
    return { swimFreq: 2.0, swimWaveK: 2.0, swimAmp: 0.0, lobeFreq: 8.6, lobeWaveK: 5.2, lobeAmp: 0.030 };
  }
  return {};
}

function buildAbyssEnvironment(renderer) {
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = mix(vec3(0.0015,0.004,0.008), vec3(0.014,0.045,0.080), smoothstep(-0.3, 0.9, d.y));
        c += vec3(0.18,0.08,0.48) * pow(max(dot(d, normalize(vec3(0.2,0.25,-0.95))), 0.0), 10.0);
        c += vec3(0.30,0.52,0.72) * pow(max(dot(d, normalize(vec3(-0.7,0.45,0.5))), 0.0), 28.0);
        c += vec3(0.32,0.09,0.025) * pow(max(dot(d, normalize(vec3(-0.3,-0.85,-0.2))), 0.0), 14.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(geo, mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  geo.dispose(); mat.dispose();
  return rt.texture;
}

function makeTaperedTube(curve, segs, radial, r0, r1) {
  const frames = curve.computeFrenetFrames(segs, false);
  const pos = [], norm = [], uv = [], idx = [];
  const pt = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    curve.getPointAt(u, pt);
    const r = r0 + (r1 - r0) * Math.pow(u, 0.8);
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * Math.PI * 2;
      const sin = Math.sin(v), cos = -Math.cos(v);
      n.set(cos * N.x + sin * B.x, cos * N.y + sin * B.y, cos * N.z + sin * B.z).normalize();
      pos.push(pt.x + r * n.x, pt.y + r * n.y, pt.z + r * n.z);
      norm.push(n.x, n.y, n.z);
      uv.push(u, j / radial);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function makeCrinoid(height = 3.2, seed = 1) {
  const group = new THREE.Group();
  const stemMat = enhanceAbyssalMaterial(new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.24, 0.22, 0.15), roughness: 0.68, metalness: 0.02, envMapIntensity: 0.25,
  }), { kind: 'trilobite' });
  const armMat = enhanceAbyssalMaterial(new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.42, 0.35, 0.20), roughness: 0.58, metalness: 0.0, envMapIntensity: 0.30,
    side: THREE.DoubleSide,
  }), { kind: 'lobe' });
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    pts.push(new THREE.Vector3(Math.sin(u * 2.0 + seed) * 0.30 * u * u, u * height, Math.cos(u * 1.6 + seed) * 0.22 * u * u));
  }
  const stemCurve = new THREE.CatmullRomCurve3(pts);
  group.add(new THREE.Mesh(makeTaperedTube(stemCurve, 24, 7, 0.026, 0.013), stemMat));
  const top = pts[pts.length - 1];
  const calyx = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), stemMat);
  calyx.position.copy(top);
  calyx.scale.set(1, 1.25, 1);
  group.add(calyx);
  for (let k = 0; k < 10; k++) {
    const th = (k / 10) * Math.PI * 2 + seed;
    const lean = 0.15 * Math.sin(seed * 3.0);
    const apts = [
      top.clone(),
      top.clone().add(new THREE.Vector3(Math.cos(th) * 0.22 + lean * 0.2, 0.34, Math.sin(th) * 0.22)),
      top.clone().add(new THREE.Vector3(Math.cos(th) * 0.48 + lean * 0.5, 0.66, Math.sin(th) * 0.48)),
      top.clone().add(new THREE.Vector3(Math.cos(th) * 0.62 + lean * 0.9, 0.88 + 0.12 * Math.sin(th * 2.0), Math.sin(th) * 0.62)),
    ];
    const curve = new THREE.CatmullRomCurve3(apts);
    group.add(new THREE.Mesh(makeTaperedTube(curve, 12, 5, 0.014, 0.003), armMat));
    // Fine feathery pinnules paired along each arm
    for (let j = 1; j < 7; j++) {
      const u = j / 7;
      const base = curve.getPointAt(u);
      for (const sg of [-1, 1]) {
        const tip = base.clone().add(new THREE.Vector3(
          -Math.sin(th) * sg * 0.085 * (1.0 - u * 0.4),
          0.055 + 0.02 * Math.sin(j + seed),
          Math.cos(th) * sg * 0.085 * (1.0 - u * 0.4),
        ));
        const mid = base.clone().lerp(tip, 0.5); mid.y += 0.015;
        const pc = new THREE.CatmullRomCurve3([base, mid, tip]);
        group.add(new THREE.Mesh(makeTaperedTube(pc, 3, 3, 0.0035, 0.0008), armMat));
      }
    }
  }
  return group;
}

export async function createAbyssalWorld(renderer, W, H, { snowCount = 7000 } = {}) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const manifest = await fetch(`${ASSET_BASE}/world_manifest.json`).then((r) => r.json());
  const heightBuf = new Float32Array(await fetch(`${ASSET_BASE}/abyss_height.bin`).then((r) => r.arrayBuffer()));
  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();

  const [albedoTex, detailNormal, dunkGlb, anomGlb, opabGlb, trilGlb, subGlb, propsGlb] = await Promise.all([
    texLoader.loadAsync(`${ASSET_BASE}/abyss_albedo.jpg`),
    texLoader.loadAsync(`${ASSET_BASE}/abyss_detail_normal.jpg`),
    gltfLoader.loadAsync(`${ASSET_BASE}/dunkleosteus.glb`),
    gltfLoader.loadAsync(`${ASSET_BASE}/anomalocaris.glb`),
    gltfLoader.loadAsync(`${ASSET_BASE}/opabinia.glb`),
    gltfLoader.loadAsync(`${ASSET_BASE}/trilobite.glb`),
    gltfLoader.loadAsync(`${ASSET_BASE}/kronos7_sub.glb`),
    gltfLoader.loadAsync(`${ASSET_BASE}/abyss_props.glb`),
  ]);

  albedoTex.flipY = false;
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = 4;
  detailNormal.flipY = false;
  detailNormal.wrapS = detailNormal.wrapT = THREE.RepeatWrapping;

  const envTex = buildAbyssEnvironment(renderer);
  const backdrop = createAbyssBackdrop(renderer);

  const { grid_n: N, x_range: [x0, x1], z_range: [z0, z1] } = manifest.terrain;
  const sampleHeight = (x, z) => {
    const fx = THREE.MathUtils.clamp((x - x0) / (x1 - x0), 0, 0.9999) * (N - 1);
    const fz = THREE.MathUtils.clamp((z - z0) / (z1 - z0), 0, 0.9999) * (N - 1);
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const tx = fx - ix, tz = fz - iz;
    const h00 = heightBuf[iz * N + ix];
    const h10 = heightBuf[iz * N + ix + 1];
    const h01 = heightBuf[(iz + 1) * N + ix];
    const h11 = heightBuf[(iz + 1) * N + ix + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  };

  const verts = new Float32Array(N * N * 3);
  const uvs = new Float32Array(N * N * 2);
  for (let iz = 0; iz < N; iz++) {
    const z = z0 + (z1 - z0) * (iz / (N - 1));
    for (let ix = 0; ix < N; ix++) {
      const x = x0 + (x1 - x0) * (ix / (N - 1));
      const i = iz * N + ix;
      verts[i * 3] = x;
      verts[i * 3 + 1] = heightBuf[i];
      verts[i * 3 + 2] = z;
      uvs[i * 2] = ix / (N - 1);
      uvs[i * 2 + 1] = iz / (N - 1);
    }
  }
  const indices = new Uint32Array((N - 1) * (N - 1) * 6);
  let k = 0;
  for (let iz = 0; iz < N - 1; iz++) {
    for (let ix = 0; ix < N - 1; ix++) {
      const a = iz * N + ix, b = a + 1, c = a + N, d = c + 1;
      // FIXED V16: (c-a)x(b-a) = (0,0,dz)x(dx,0,0) = +Y so seafloor actually faces UP!
      indices[k++] = a; indices[k++] = c; indices[k++] = b;
      indices[k++] = b; indices[k++] = c; indices[k++] = d;
    }
  }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  terrainGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  terrainGeo.computeVertexNormals();

  const GLSL_CAUSTIC_FN = /* glsl */ `
    float tHash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
    float tCausticLayer(vec2 uv, float t){
      vec2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
      vec2 i = p; float c = 1.0; float inten = 0.005;
      for (int n = 0; n < 3; n++) {
        float tt = t * (1.0 - (3.5 / float(n + 1)));
        i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
        c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
      }
      c /= 3.0; c = 1.17 - pow(c, 1.4);
      return clamp(pow(abs(c), 7.0), 0.0, 1.0);
    }
    float tDualHG(float c){ float g1=0.78,g2=-0.18; return 0.76*(1.0-g1*g1)/pow(max(1.0+g1*g1-2.0*g1*c,1e-4),1.5)+0.24*(1.0-g2*g2)/pow(max(1.0+g2*g2-2.0*g2*c,1e-4),1.5); }
  `;

  const makeTerrainMat = () => {
    const m = new THREE.MeshStandardMaterial({
      map: albedoTex,
      normalMap: detailNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.90,
      metalness: 0.03,
      envMap: envTex,
      envMapIntensity: 0.30,
    });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, ABYSS_UNIFORMS);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vAbyssWorldPos;`)
        .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_NORMALMAP\n vNormalMapUv = uv * vec2(20.0, 17.7778);\n#endif`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvAbyssWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vAbyssWorldPos;
          uniform vec3 uExtinction, uWaterTint, uRiftPos, uSpotPos, uSpotDir, uSunDir;
          uniform float uRiftGlow, uSpotPower, uTime, uCausticAmt;
          ${GLSL_CAUSTIC_FN}
          vec3 terrainWater(vec3 hdr, vec3 wp) {
            float dist = length(wp - cameraPosition);
            vec3 trans = exp(-uExtinction * dist);
            vec3 hadal = uWaterTint * (0.85 + 0.30 * smoothstep(-8.0, 18.0, wp.y));
            vec3 paleo = mix(vec3(0.004, 0.018, 0.026), vec3(0.012, 0.048, 0.042), smoothstep(-8.0, 12.0, wp.y));
            vec3 amb = mix(hadal, paleo, uCausticAmt * 0.85);
            return hdr * trans + amb * (1.0 - trans);
          }`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (uCausticAmt > 0.005) {
            float travel = max(18.0 - vAbyssWorldPos.y, 0.5) / max(uSunDir.y, 0.25);
            vec2 sxz = vAbyssWorldPos.xz + uSunDir.xz * (travel + uTime * 0.25);
            float c1 = tCausticLayer(sxz * 0.085, uTime * 0.55);
            float c2 = tCausticLayer(sxz * 0.135 + 15.0, uTime * 0.71);
            float caus = min(c1, c2) + 0.40 * c1 * c2;
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.55, 0.72, 0.42) * caus * uCausticAmt * 0.85;
          }`)
        .replace('#include <opaque_fragment>', `outgoingLight = terrainWater(outgoingLight, vAbyssWorldPos);\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'abyss_terrain_v16';
    return m;
  };

  // Prop templates
  const propNodes = {};
  propsGlb.scene.traverse((o) => {
    if (o.isMesh) {
      o.geometry.computeBoundingSphere();
      propNodes[o.name] = o;
    }
  });

  function makePropInstance(name, { emissiveBoost = 1.0 } = {}) {
    const src = propNodes[name];
    if (!src) throw new Error(`Missing prop node ${name}`);
    const srcMat = src.material;
    const m = new THREE.MeshStandardMaterial({
      color: srcMat.color.clone(),
      roughness: srcMat.roughness,
      metalness: srcMat.metalness,
      vertexColors: true,
      envMap: envTex,
      envMapIntensity: 0.55,
      emissive: srcMat.emissive ? srcMat.emissive.clone() : new THREE.Color(0, 0, 0),
      emissiveIntensity: emissiveBoost,
      side: srcMat.side ?? THREE.FrontSide,
    });
    m.userData.hasRigPos = !!src.geometry.attributes._rigpos;
    enhanceAbyssalMaterial(m, { kind: classifyMaterial(srcMat.name) });
    const mesh = new THREE.Mesh(src.geometry, m);
    mesh.receiveShadow = true;
    mesh.castShadow = (name.startsWith('Vent_') && !name.includes('Throat')) || name.includes('Boulder');
    return mesh;
  }

  function addTubeWormCluster(scene, x, z, sc = 1.0, yOverride = null) {
    const gy = yOverride !== null ? yOverride : sampleHeight(x, z);
    const t = makePropInstance('TubeWorm_Tubes');
    const p = makePropInstance('TubeWorm_Plumes', { emissiveBoost: 0.8 });
    for (const m of [t, p]) {
      m.position.set(x, gy, z);
      m.scale.setScalar(sc);
      m.rotation.y = x * 0.7;
      scene.add(m);
    }
  }

  function buildSceneCommon(scene, { isDevonian }) {
    scene.environment = envTex;
    scene.environmentIntensity = 0.45;
    scene.background = null;

    const terrain = new THREE.Mesh(terrainGeo, makeTerrainMat());
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Calibrated 3-point underwater rig (physical decay=2 on point/spot, NO bleach-out)
    const hemi = new THREE.HemisphereLight(isDevonian ? 0x24444a : 0x16324e, 0x020408, isDevonian ? 0.30 : 0.22);
    scene.add(hemi);
    const rim = new THREE.DirectionalLight(0x5a94c8, isDevonian ? 0.60 : 0.55);
    rim.position.set(-12, 10, -18);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(isDevonian ? 0xffb36b : 0x2c5a78, isDevonian ? 0.30 : 0.16);
    fill.position.set(8, isDevonian ? -9 : 6, 14);
    scene.add(fill);

    // Paleozoic overhead sun key (shadow-casting, motivated by caustic shafts above)
    let sunKey = null;
    if (isDevonian) {
      sunKey = new THREE.DirectionalLight(0xffd096, 1.30);
      sunKey.position.copy(ABYSS_UNIFORMS.uSunDir.value).multiplyScalar(30);
      sunKey.castShadow = true;
      sunKey.shadow.mapSize.set(1024, 1024);
      sunKey.shadow.camera.left = -14; sunKey.shadow.camera.right = 14;
      sunKey.shadow.camera.top = 14; sunKey.shadow.camera.bottom = -14;
      sunKey.shadow.camera.near = 2; sunKey.shadow.camera.far = 65;
      sunKey.shadow.bias = -0.0008;
      sunKey.shadow.normalBias = 0.04;
      scene.add(sunKey);
      scene.add(sunKey.target);
    }

    // Background hydrothermal vent field + S01/S10 HERO foreground chimney near camera path
    const ventLayout = isDevonian
      ? [
          ['Vent_C', -16.5, -24.0, 0.85, 0.3],
          ['Vent_A', 15.5, -26.0, 0.95, -0.4],
          ['Vent_B', -8.5, -34.0, 1.05, 1.2],
          ['Vent_A', 19.0, -9.5, 0.70, 2.1],
        ]
      : [
          ['Vent_C', -12.5, -17.0, 0.85, 0.3],
          ['Vent_A', 11.5, -20.0, 0.95, -0.4],
          ['Vent_B', -5.5, -30.0, 1.10, 1.2],
          ['Vent_A', 17.0, -7.5, 0.70, 2.1],
          ['Vent_B', -18.5, -6.0, 0.85, -1.1],
          // HERO near-lens chimney throat framing S01 left third
          ['Vent_B', -3.7, 8.1, 0.78, 0.6],
        ];
    const plumeUniforms = [];
    const ventLights = [];
    ventLayout.forEach(([vname, vx, vz, sc, ry], idx) => {
      const gy = sampleHeight(vx, vz) - 0.25;
      const body = makePropInstance(vname);
      body.position.set(vx, gy, vz);
      body.rotation.y = ry;
      body.scale.setScalar(sc);
      scene.add(body);
      const isHero = !isDevonian && idx === ventLayout.length - 1;
      const throat = makePropInstance(vname + '_Throat', { emissiveBoost: isHero ? 3.0 : 1.9 });
      throat.position.copy(body.position);
      throat.position.y += 0.26 * sc;
      throat.rotation.copy(body.rotation);
      throat.scale.copy(body.scale);
      scene.add(throat);
      const vHeight = (vname === 'Vent_C' ? 19.0 : vname === 'Vent_A' ? 15.0 : 10.5) * sc;
      const { mat: pMat, uniforms: pU } = createPlumeMaterial(16.0);
      const plumeGeo = new THREE.CylinderGeometry(3.4, 0.65, 16.0, 18, 8, true);
      const plume = new THREE.Mesh(plumeGeo, pMat);
      plume.position.set(vx + Math.sin(ry) * 0.5 * sc, gy + vHeight + 7.2, vz + Math.cos(ry) * 0.5 * sc);
      plume.renderOrder = 2;
      scene.add(plume);
      plumeUniforms.push(pU);
      const vl = new THREE.PointLight(0xff5a22, isHero ? 8.0 : 3.5, 22.0, 2.0);
      vl.position.set(vx, gy + vHeight + 0.35, vz);
      scene.add(vl);
      ventLights.push({ light: vl, base: isHero ? 8.0 : 3.5 });
      if (isHero) {
        addTubeWormCluster(scene, vx + 0.75, vz + 0.95, 0.80, gy + vHeight - 1.5);
      }
    });

    // Sulfide boulders + SDF basalt near-lens boulders + glass sponges
    let s = isDevonian ? 501 : 301;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 24; i++) {
      const rx = (rnd() - 0.5) * 56;
      const rz = -34 + rnd() * 46;
      if (Math.abs(rx) < 3.5 && rz > -6) continue;
      const rock = makePropInstance(i % 3 === 0 ? 'Basalt_Boulder_FG' : `Sulfide_Rock_${i % 4}`);
      const sc = 0.35 + rnd() * 1.10;
      rock.scale.set(sc, sc * (0.65 + rnd() * 0.4), sc);
      rock.position.set(rx, sampleHeight(rx, rz) - 0.15 * sc, rz);
      rock.rotation.y = rnd() * Math.PI * 2;
      scene.add(rock);
    }
    const spongeSpots = isDevonian
      ? [[-3.4, 2.0, 1.2], [3.8, 0.5, 1.0], [-5.5, -4.0, 1.4], [5.2, -6.0, 1.1], [-1.8, -9.0, 1.3], [2.4, 5.2, 0.85], [-6.5, 6.5, 1.0]]
      : [[-6.5, 6.0, 1.1], [7.2, 4.0, 1.2], [-9.0, -2.0, 1.3], [8.5, -8.0, 1.0]];
    for (let i = 0; i < spongeSpots.length; i++) {
      const [sx, sz, sc] = spongeSpots[i];
      const gy = sampleHeight(sx, sz);
      const sp = makePropInstance(i % 2 === 0 ? 'Sponge_A' : 'Sponge_B');
      sp.scale.setScalar(sc);
      sp.position.set(sx, gy, sz);
      scene.add(sp);
      const rimM = makePropInstance(i % 2 === 0 ? 'Sponge_A_Rim' : 'Sponge_B_Rim', { emissiveBoost: 0.35 });
      rimM.scale.setScalar(sc);
      rimM.position.set(sx, gy, sz);
      scene.add(rimM);
    }

    if (!isDevonian) {
      // Near-lens tube worms & boulders framing trench cameras
      addTubeWormCluster(scene, -3.2, 7.4, 1.15);
      addTubeWormCluster(scene, 5.6, 8.2, 0.95);
    } else {
      for (let i = 0; i < 10; i++) {
        const cx = (i % 2 === 0 ? -1 : 1) * (5.5 + rnd() * 7.5);
        const cz = -24.0 + rnd() * 18.5;
        const cr = makeCrinoid(2.2 + rnd() * 2.0, i * 1.3);
        cr.position.set(cx, sampleHeight(cx, cz), cz);
        scene.add(cr);
      }
      // Dedicated near-lens crinoid parallax stalks for S03 tracking shot
      const fgCr1 = makeCrinoid(2.6, 4.2);
      fgCr1.position.set(-2.7, sampleHeight(-2.7, 5.3), 5.3);
      scene.add(fgCr1);
      const fgCr2 = makeCrinoid(3.1, 8.7);
      fgCr2.position.set(3.5, sampleHeight(3.5, 4.9), 4.9);
      scene.add(fgCr2);

      // MACRO LEDGE for S04 Opabinia: basalt shelf top EXACTLY at ledgeTopY = floor + 0.85
      const lgX = -0.35, lgZ = -0.25;
      const lgY = sampleHeight(lgX, lgZ);
      const ledgeTopY = lgY + 0.85;
      const ledge = makePropInstance('Basalt_Boulder_FG');
      ledge.scale.set(0.85, 0.45, 0.75);
      ledge.position.set(lgX, ledgeTopY - 0.34, lgZ);
      ledge.rotation.y = 0.7;
      scene.add(ledge);
      const matDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.95, 32),
        makeTerrainMat()
      );
      matDisc.rotation.x = -Math.PI / 2;
      matDisc.position.set(lgX, ledgeTopY + 0.008, lgZ);
      matDisc.receiveShadow = true;
      scene.add(matDisc);
      addTubeWormCluster(scene, lgX - 0.95, lgZ - 0.55, 0.45, lgY);
    }

    const snow = createMarineSnow(snowCount, 32.0);
    snow.uniforms.uPixelRatioH.value = H;
    snow.points.renderOrder = 5;
    scene.add(snow.points);

    return { terrain, hemi, rim, fill, sunKey, plumeUniforms, ventLights, snow };
  }

  const trenchScene = new THREE.Scene();
  const devonianScene = new THREE.Scene();
  const trenchCommon = buildSceneCommon(trenchScene, { isDevonian: false });
  const devonianCommon = buildSceneCommon(devonianScene, { isDevonian: true });

  // ===========================================================================
  // Hexagonal Chrono-Rift Portal (trench hero + Devonian escape doorway at z=-4)
  // ===========================================================================
  const { mat: riftMat, uniforms: riftU } = createRiftMaterial();
  const riftMesh = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 14.0), riftMat);
  riftMesh.position.set(1.5, 3.2, -4.0);
  riftMesh.renderOrder = 3;
  trenchScene.add(riftMesh);
  const riftLight = new THREE.PointLight(0x7b5cff, 22.0, 34.0, 2.0);
  riftLight.position.copy(riftMesh.position).add(new THREE.Vector3(0, 0, 1.2));
  trenchScene.add(riftLight);

  // Devonian-side return rift sits at z=-14 so S09 escape chase can reach it from +Z
  const { mat: devRiftMat, uniforms: devRiftU } = createRiftMaterial();
  const devRift = new THREE.Mesh(new THREE.PlaneGeometry(12.0, 12.0), devRiftMat);
  devRift.position.set(1.2, 3.0, -14.0);
  devRift.scale.setScalar(0.85);
  devRift.renderOrder = 3;
  devonianScene.add(devRift);
  const devRiftLight = new THREE.PointLight(0x7b5cff, 16.0, 30.0, 2.0);
  devRiftLight.position.set(1.2, 3.0, -12.8);
  devonianScene.add(devRiftLight);

  // ===========================================================================
  // Kronos-7 Submersible Factory (+ hinged belly bay doors + stern cavitation wash)
  // ===========================================================================
  function buildSubmersible(targetScene) {
    const root = new THREE.Group();
    const glowMats = [];
    subGlb.scene.traverse((o) => {
      if (!o.isMesh) return;
      const src = o.material;
      const isLamp = src.name === 'sub_headlamp';
      const isRiftGlow = src.name === 'sub_rift_glow' || src.name === 'sub_console';
      const isGlass = src.name === 'sub_glass';
      const isConsole = src.name === 'sub_console';
      const m = new THREE.MeshStandardMaterial({
        color: isGlass ? new THREE.Color(0.012, 0.040, 0.055) : src.name === 'sub_carbon' ? new THREE.Color(0.16, 0.18, 0.20) : src.color.clone(),
        metalness: isGlass ? 0.25 : src.metalness,
        roughness: isGlass ? 0.22 : src.roughness,
        vertexColors: true,
        envMap: envTex,
        envMapIntensity: isGlass ? 0.18 : 0.75,
        emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0, 0, 0),
        emissiveIntensity: isLamp ? 1.15 : isConsole ? 0.45 : isRiftGlow ? 0.14 : 1.0,
        side: src.side ?? THREE.FrontSide,
      });
      m.userData.hasRigPos = !!o.geometry.attributes._rigpos;
      if (isRiftGlow || isLamp) glowMats.push({ m, base: m.emissiveIntensity, isLamp });
      enhanceAbyssalMaterial(m, { kind: classifyMaterial(src.name) });
      const mesh = new THREE.Mesh(o.geometry, m);
      mesh.position.copy(o.position);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    });

    // Hinged titanium belly bay doors (open in S05 to release sonar decoy)
    const bayMat = enhanceAbyssalMaterial(new THREE.MeshStandardMaterial({
      color: 0x8a939c, metalness: 0.85, roughness: 0.32, envMap: envTex,
    }), { kind: 'titanium' });
    const bayDoors = [];
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(-0.35, -0.54, s * 0.22);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.03, 0.22), bayMat);
      panel.position.set(0, 0, -s * 0.11);
      panel.castShadow = true;
      hinge.add(panel);
      root.add(hinge);
      bayDoors.push({ hinge, sign: s });
    }

    const cones = [];
    for (const lp of manifest.kronos7.headlamps_local) {
      const { mat: cMat, uniforms: cU } = createSpotConeMaterial(24.0, 6.4);
      const pivot = new THREE.Group();
      pivot.position.set(lp[0] + 0.12, lp[1], lp[2]);
      pivot.rotation.z = Math.PI / 2;
      const coneGeo = new THREE.CylinderGeometry(0.04, 6.4, 24.0, 28, 1, true);
      coneGeo.translate(0, -12.0, 0);
      const cone = new THREE.Mesh(coneGeo, cMat);
      cone.renderOrder = 4;
      cone.frustumCulled = false;
      pivot.add(cone);
      pivot.rotation.y = -Math.sign(lp[2]) * 0.045;
      root.add(pivot);
      cones.push({ u: cU, mesh: cone, pivot });
    }

    const spot = new THREE.SpotLight(0xcfeaff, 16.0, 48.0, 0.42, 0.55, 2.0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 0.5;
    spot.shadow.camera.far = 42.0;
    spot.shadow.bias = -0.0006;
    spot.shadow.normalBias = 0.03;
    targetScene.add(spot);
    targetScene.add(spot.target);

    // Stern ducted-propeller cavitation wash (continuous emitter at local x=-2.05)
    const thrust = createBurstSystem(500);
    thrust.uniforms.uPixelRatioH.value = H;
    thrust.uniforms.uLife.value = 0.85;
    thrust.uniforms.uSpread.value = 0.30;
    thrust.uniforms.uDrag.value = 3.2;
    thrust.uniforms.uBuoy.value = 0.45;
    thrust.uniforms.uColorA.value.setRGB(0.25, 0.55, 0.75);
    thrust.uniforms.uColorB.value.setRGB(0.70, 0.88, 1.0);
    targetScene.add(thrust.points);

    // Sonar decoy buoy
    const buoy = new THREE.Group();
    const buoyMat = enhanceAbyssalMaterial(new THREE.MeshStandardMaterial({
      color: 0xffa030, metalness: 0.6, roughness: 0.32, envMap: envTex,
      emissive: new THREE.Color(0.1, 0.8, 1.0), emissiveIntensity: 2.0,
    }), { kind: 'titanium' });
    buoy.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), buoyMat));
    const buoyRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 28), buoyMat);
    buoyRing.rotation.x = Math.PI / 2;
    buoy.add(buoyRing);
    const buoyRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.020, 8, 28), buoyMat);
    buoy.add(buoyRing2);
    const buoyLight = new THREE.PointLight(0x33ddff, 0.0, 14.0, 2.0);
    buoy.add(buoyLight);
    targetScene.add(buoy);

    const sonarShells = [];
    for (let i = 0; i < 2; i++) {
      const { mat: sMat, uniforms: sU } = createSonarShellMaterial();
      const sm = new THREE.Mesh(new THREE.SphereGeometry(1.0, 40, 24), sMat);
      sm.renderOrder = 6;
      sm.visible = false;
      targetScene.add(sm);
      sonarShells.push({ mesh: sm, u: sU });
    }

    targetScene.add(root);
    return { root, spot, cones, glowMats, bayDoors, thrust, buoy, buoyLight, buoyMat, sonarShells };
  }

  const trenchSub = buildSubmersible(trenchScene);
  const devSub = buildSubmersible(devonianScene);

  // ===========================================================================
  // Extinct Creature Rigs
  // ===========================================================================
  function prepCreatureMesh(o, envIntensity = 0.65, emissiveIntensity = 1.0) {
    const src = o.material;
    const isThroat = src.name === 'dunk_throat';
    const isBlade = src.name === 'dunk_bone_blade';
    const isEye = src.name === 'dunk_eye_amber';
    const m = new THREE.MeshStandardMaterial({
      color: src.color.clone(),
      metalness: isThroat ? 0.0 : src.metalness,
      roughness: isThroat ? 0.94 : isBlade ? 0.32 : isEye ? 0.12 : src.name.startsWith('opab_') ? 0.50 : src.roughness,
      vertexColors: true,
      envMap: envTex,
      envMapIntensity: isThroat ? 0.0 : src.name.startsWith('opab_') ? 0.30 : envIntensity,
      emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0, 0, 0),
      emissiveIntensity: src.emissive ? emissiveIntensity : 1.0,
      side: src.side ?? THREE.FrontSide,
    });
    m.userData.hasRigPos = !!o.geometry.attributes._rigpos;
    enhanceAbyssalMaterial(m, { kind: classifyMaterial(src.name), ...swimProfileFor(o.name) });
    const mesh = new THREE.Mesh(o.geometry, m);
    mesh.name = o.name;
    mesh.position.copy(o.position);
    mesh.castShadow = !isEye;
    mesh.receiveShadow = true;
    return mesh;
  }

  function buildDunkRig(targetScene, { shadowClone = false } = {}) {
    const root = new THREE.Group();
    const meshes = {};
    dunkGlb.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (shadowClone) {
        const sm = new THREE.MeshBasicMaterial({ color: 0x010208, transparent: true, opacity: 0.85, depthWrite: false });
        const mesh = new THREE.Mesh(o.geometry, sm);
        mesh.name = o.name;
        mesh.position.copy(o.position);
        meshes[o.name] = mesh;
      } else {
        meshes[o.name] = prepCreatureMesh(o, 0.80, 1.0);
      }
    });
    const hp = new THREE.Group();
    const jp = new THREE.Group();
    hp.position.fromArray(manifest.dunkleosteus.head_pivot);
    jp.position.fromArray(manifest.dunkleosteus.jaw_pivot);
    const hpV = hp.position.clone();
    const jpV = jp.position.clone();
    for (const nm of ['Head_Upper', 'Upper_Blades', 'Eye_Sclera', 'Eye_Iris', 'Sclerotic_Rings', 'Head_Palate']) {
      meshes[nm].position.sub(hpV);
      hp.add(meshes[nm]);
    }
    for (const nm of ['Jaw_Lower', 'Lower_Blades', 'Jaw_Throat']) {
      meshes[nm].position.sub(jpV);
      jp.add(meshes[nm]);
    }
    root.add(meshes.Body_Trunk, meshes.Fin_Rays, hp, jp);
    targetScene.add(root);
    return { root, meshes, hp, jp, hpV, jpV };
  }

  const dunk = buildDunkRig(devonianScene);
  // S10 snout punches through the collapsing hex rift into the trench world
  const trenchDunk = buildDunkRig(trenchScene);
  trenchDunk.root.visible = false;
  // S01 foreshadowing silhouette swimming behind the trench rift murk
  const trenchShadow = buildDunkRig(trenchScene, { shadowClone: true });
  trenchShadow.root.visible = false;

  // Cavitation torus around Dunkleosteus bite point
  const { mat: cavMat, uniforms: cavU } = createCavitationMaterial();
  const cavTorus = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.085, 12, 64), cavMat);
  cavTorus.rotation.set(0.18, 0.42, 0.10);
  cavTorus.position.set(3.65, 0.05, 0.35);
  cavTorus.visible = false;
  cavTorus.renderOrder = 7;
  dunk.root.add(cavTorus);
  const dunkJawLight = new THREE.PointLight(0xffb070, 1.2, 9.0, 2.0);
  dunkJawLight.position.set(3.6, 1.5, 2.6);
  dunk.root.add(dunkJawLight);

  // S06 eye catchlights — computed from ACTUAL skull matrixWorld (never floating orbs!)
  const eyeGlints = [];
  const glintMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.85, 0.08), toneMapped: true, transparent: true });
  for (let i = 0; i < 2; i++) {
    const gm = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), glintMat);
    gm.visible = false;
    devonianScene.add(gm);
    eyeGlints.push(gm);
  }

  // --- Anomalocaris (hero + 2 distant school)
  const anomRoot = new THREE.Group();
  anomGlb.scene.traverse((o) => { if (o.isMesh) anomRoot.add(prepCreatureMesh(o, 0.80, 1.0)); });
  devonianScene.add(anomRoot);
  const anomDistant = [];
  for (let i = 0; i < 2; i++) {
    const g = anomRoot.clone(true);
    g.scale.setScalar(0.85 - i * 0.15);
    devonianScene.add(g);
    anomDistant.push(g);
  }

  // --- Opabinia macro hero
  const opabRoot = new THREE.Group();
  const probPivot = new THREE.Group();
  const ppV = new THREE.Vector3().fromArray(manifest.opabinia.proboscis_pivot);
  probPivot.position.copy(ppV);
  opabGlb.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mesh = prepCreatureMesh(o, 0.90, 1.0);
    if (o.name === 'Opab_Proboscis') {
      mesh.position.sub(ppV);
      probPivot.add(mesh);
    } else {
      opabRoot.add(mesh);
    }
  });
  opabRoot.add(probPivot);
  devonianScene.add(opabRoot);

  // --- Trilobites (with defensive enrollment roll on sonar ping #2!)
  const trilobites = [];
  const trilSpots = [
    [-1.8, 1.6, 0.4, 1.1], [2.1, 0.4, -0.6, 1.2], [-2.8, -1.8, 1.8, 0.9],
    [1.1, 2.1, 2.4, 1.05], [-0.9, 3.2, -1.2, 1.2], [3.2, 3.6, 0.9, 1.1],
  ];
  for (const [tx, tz, ry, sc] of trilSpots) {
    const g = new THREE.Group();
    trilGlb.scene.traverse((o) => { if (o.isMesh) g.add(prepCreatureMesh(o, 0.70, 1.0)); });
    g.scale.setScalar(sc);
    g.position.set(tx, sampleHeight(tx, tz) + 0.04, tz);
    g.rotation.y = ry;
    devonianScene.add(g);
    trilobites.push({ group: g, baseX: tx, baseZ: tz, ry, sc });
  }

  const macroKey = new THREE.SpotLight(0xffe2c4, 0.0, 9.0, 0.55, 0.70, 2.0);
  macroKey.position.set(0.55, sampleHeight(0, 0) + 2.1, 1.15);
  devonianScene.add(macroKey);
  devonianScene.add(macroKey.target);

  // ===========================================================================
  // Water-drag burst pools (silt burrow / tail-blast vortex / slam shards / rift slam)
  // ===========================================================================
  function makeBurstPool(scene, { soft, count, life, size, drag, buoy, colA, colB, blending }) {
    const b = createBurstSystem(count);
    b.uniforms.uPixelRatioH.value = H;
    b.uniforms.uSoft.value = soft;
    b.uniforms.uLife.value = life;
    b.uniforms.uSize.value = size;
    b.uniforms.uDrag.value = drag;
    b.uniforms.uBuoy.value = buoy;
    b.uniforms.uColorA.value.setRGB(...colA);
    b.uniforms.uColorB.value.setRGB(...colB);
    if (blending) b.material.blending = blending;
    scene.add(b.points);
    return b;
  }

  const devBursts = {
    silt: makeBurstPool(devonianScene, { soft: 1, count: 700, life: 2.4, size: 0.16, drag: 2.4, buoy: 0.22, colA: [0.10, 0.085, 0.06], colB: [0.20, 0.17, 0.12], blending: THREE.NormalBlending }),
    bolt: makeBurstPool(devonianScene, { soft: 0, count: 350, life: 1.1, size: 0.035, drag: 3.6, buoy: 0.55, colA: [0.35, 0.65, 0.80], colB: [0.80, 0.90, 1.0] }),
    blast: makeBurstPool(devonianScene, { soft: 0, count: 1000, life: 2.0, size: 0.065, drag: 2.5, buoy: 0.65, colA: [0.30, 0.62, 0.85], colB: [0.85, 0.94, 1.0] }),
    shards: makeBurstPool(devonianScene, { soft: 0, count: 600, life: 1.9, size: 0.035, drag: 1.8, buoy: -0.05, colA: [0.15, 0.90, 1.2], colB: [1.2, 0.75, 0.30] }),
    chew: makeBurstPool(devonianScene, { soft: 0, count: 250, life: 1.0, size: 0.030, drag: 2.8, buoy: 0.25, colA: [0.15, 0.70, 0.95], colB: [0.90, 0.55, 0.25] }),
  };
  const trenchBursts = {
    riftHit: makeBurstPool(trenchScene, { soft: 0, count: 800, life: 1.5, size: 0.055, drag: 2.2, buoy: 0.30, colA: [0.55, 0.25, 1.4], colB: [0.95, 0.80, 1.6] }),
    pierce: makeBurstPool(trenchScene, { soft: 0, count: 500, life: 1.2, size: 0.045, drag: 2.6, buoy: 0.25, colA: [0.50, 0.30, 1.3], colB: [0.80, 0.95, 1.2] }),
  };

  // ===========================================================================
  // Deterministic Per-Frame World State Updater
  // ===========================================================================
  const tmpV = new THREE.Vector3();
  const rollQ = new THREE.Quaternion();
  const pitchQ = new THREE.Quaternion();
  const fwdX = new THREE.Vector3(1, 0, 0);
  const axisX = new THREE.Vector3(1, 0, 0);
  const axisY = new THREE.Vector3(0, 1, 0);
  const cameraWorldPos = new THREE.Vector3();
  const invConeMat = new THREE.Matrix4();

  function applyGapeTo(rig, gape01) {
    const g = THREE.MathUtils.clamp(gape01, 0.0, 1.05);
    const maxRad = THREE.MathUtils.degToRad(manifest.dunkleosteus.max_gape_deg);
    rig.hp.rotation.z = g * maxRad * 0.38;
    rig.jp.rotation.z = -g * maxRad * 0.62;
    rig.jp.position.copy(rig.jpV).add(new THREE.Vector3(g * 0.09, -g * 0.03, 0));
  }

  function setDunkGape(gape01) { applyGapeTo(dunk, gape01); }

  function updateSubRig(sub, st, time) {
    const { pos, lookTarget, lampPower = 1.0, spotIntensity = 16.0, riftCharge = 1.0, roll = 0.0, pitchAdd = 0.0, bayOpen = 0.0, thrustPower = 1.0 } = st;
    sub.root.position.copy(pos);
    tmpV.copy(lookTarget).sub(pos).normalize();
    sub.root.quaternion.setFromUnitVectors(fwdX, tmpV);
    pitchQ.setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitchAdd);
    rollQ.setFromAxisAngle(axisX, roll);
    sub.root.quaternion.multiply(pitchQ).multiply(rollQ);
    sub.root.updateMatrixWorld(true);

    for (const bd of sub.bayDoors) bd.hinge.rotation.x = bd.sign * bayOpen * 1.35;

    const lampWorld = new THREE.Vector3(2.15, 0.35, 0.0).applyMatrix4(sub.root.matrixWorld);
    const aimWorld = pos.clone().addScaledVector(tmpV, 16.0);
    sub.spot.position.copy(lampWorld);
    sub.spot.target.position.copy(aimWorld);
    sub.spot.intensity = spotIntensity * lampPower;
    sub.spot.target.updateMatrixWorld();
    ABYSS_UNIFORMS.uSpotPos.value.copy(lampWorld);
    ABYSS_UNIFORMS.uSpotDir.value.copy(tmpV);
    ABYSS_UNIFORMS.uSpotPower.value = lampPower;

    for (const c of sub.cones) {
      c.u.uPower.value = lampPower;
      c.mesh.updateWorldMatrix(true, false);
      invConeMat.copy(c.mesh.matrixWorld).invert();
      c.u.uCamLocal.value.copy(cameraWorldPos).applyMatrix4(invConeMat);
      c.u.uCamWorld.value.copy(cameraWorldPos);
      c.u.uBeamWorld.value.copy(tmpV);
    }
    for (const g of sub.glowMats) {
      g.m.emissiveIntensity = g.base * (g.isLamp ? (0.35 + 0.65 * lampPower) : riftCharge);
    }

    // Continuous stern cavitation wash
    const tu = sub.thrust.uniforms;
    const stern = new THREE.Vector3(-2.05, 0.0, 0.0).applyMatrix4(sub.root.matrixWorld);
    const back = new THREE.Vector3(-1, 0, 0).transformDirection(sub.root.matrixWorld);
    tu.uOrigin.value.copy(stern);
    tu.uAxis.value.copy(back);
    tu.uBurstT0.value = time - 0.32;
    tu.uSpeed.value = 3.5 * thrustPower;
    tu.uSize.value = 0.035 * (0.7 + 0.3 * thrustPower);
    tu.uAlpha.value = Math.min(1.0, 0.55 * thrustPower);
  }

  function setBurst(b, cfg, time) {
    if (!cfg) { b.uniforms.uAlpha.value = 0.0; return; }
    if (cfg.pos && cfg.pos.isVector3) b.uniforms.uOrigin.value.copy(cfg.pos);
    else b.uniforms.uOrigin.value.fromArray(cfg.pos);
    if (cfg.axis && cfg.axis.isVector3) b.uniforms.uAxis.value.copy(cfg.axis);
    else b.uniforms.uAxis.value.fromArray(cfg.axis || [0, 1, 0]);
    b.uniforms.uBurstT0.value = cfg.t0;
    b.uniforms.uSpeed.value = cfg.speed ?? 4.0;
    b.uniforms.uSpread.value = cfg.spread ?? 0.8;
    b.uniforms.uAlpha.value = cfg.alpha ?? 1.0;
    if (cfg.size !== undefined) b.uniforms.uSize.value = cfg.size;
  }

  function updateWorld({
    time,
    activeScene,
    camera,
    riftOpen = 1.0,
    riftCollapse = 0.0,
    riftIntensity = 1.0,
    riftImpact = 0.0,
    riftPierce = 0.0,
    vacuum = 0.0,
    panic = 0.0,
    causticAmt = 0.0,
    sonarFlash = 0.0,
    swimBoost = 1.0,
    anomBoost = 1.0,
    subState,
    devonianState = null,
    trenchDunkState = null,
    shadowState = null,
    bursts = null,
    extinctionScale = 1.0,
  }) {
    const isDev = activeScene === devonianScene;
    ABYSS_UNIFORMS.uTime.value = time;
    ABYSS_UNIFORMS.uVacuum.value = vacuum;
    ABYSS_UNIFORMS.uPanic.value = panic;
    ABYSS_UNIFORMS.uCausticAmt.value = causticAmt;
    ABYSS_UNIFORMS.uSonarFlash.value = sonarFlash;
    ABYSS_UNIFORMS.uSwimBoost.value = swimBoost;
    ABYSS_UNIFORMS.uAnomBoost.value = anomBoost;
    ABYSS_UNIFORMS.uEyeGlow.value = 0.12;
    ABYSS_UNIFORMS.uRiftGlow.value = riftIntensity * (1.0 - vacuum * 0.85);
    ABYSS_UNIFORMS.uExtinction.value.set(0.165, 0.072, 0.050).multiplyScalar(extinctionScale);
    ABYSS_UNIFORMS.uRiftPos.value.copy(isDev ? devRift.position : riftMesh.position);

    const common = isDev ? devonianCommon : trenchCommon;
    common.snow.uniforms.uCamPos.value.copy(camera.position);
    common.snow.uniforms.uStill.value = vacuum;
    common.hemi.intensity = (isDev ? 0.30 : 0.22) * (1.0 - vacuum * 0.62);
    common.rim.intensity = (isDev ? 0.60 : 0.55) * (1.0 - vacuum * 0.72);
    common.fill.intensity = (isDev ? 0.30 : 0.16) * (1.0 - vacuum * 0.85);
    if (common.sunKey) {
      common.sunKey.intensity = 1.30 * Math.max(causticAmt, 0.10) * (1.0 - vacuum * 0.94);
      common.sunKey.target.position.set(0, 1, 0);
    }
    for (const vl of common.ventLights) {
      vl.light.intensity = vl.base * (0.90 + 0.10 * Math.sin(time * 7.3)) * (1.0 - vacuum * 0.80);
    }

    riftU.uOpen.value = riftOpen;
    riftU.uCollapse.value = riftCollapse;
    riftU.uIntensity.value = riftIntensity;
    riftU.uImpact.value = riftImpact;
    riftU.uPierce.value = riftPierce;
    riftU.uViewLocal.value.copy(camera.position).sub(riftMesh.position);
    riftLight.intensity = 22.0 * Math.max(riftOpen, 0.05) * riftIntensity * (1.0 + riftImpact * 2.0);

    devRiftU.uOpen.value = 0.92 + riftCollapse * 0.12;
    devRiftU.uCollapse.value = riftCollapse * 0.5;
    devRiftU.uIntensity.value = 0.75 * (1.0 - vacuum * 0.90);
    devRiftU.uViewLocal.value.copy(camera.position).sub(devRift.position);
    devRiftLight.intensity = 16.0 * (1.0 - vacuum * 0.90);

    // S01 predator shadow silhouette behind trench rift murk
    trenchShadow.root.visible = false;
    if (!isDev && shadowState && shadowState.alpha > 0.005) {
      trenchShadow.root.visible = true;
      trenchShadow.root.position.set(shadowState.x, 3.4, -13.5);
      trenchShadow.root.rotation.set(0.0, Math.PI + 0.18, 0.04);
      applyGapeTo(trenchShadow, 0.08);
      trenchShadow.root.traverse((o) => { if (o.isMesh) o.material.opacity = shadowState.alpha; });
    }

    trenchDunk.root.visible = false;
    if (!isDev && trenchDunkState) {
      trenchDunk.root.visible = true;
      trenchDunk.root.position.fromArray(trenchDunkState.pos);
      trenchDunk.root.rotation.set(trenchDunkState.pitch || 0, trenchDunkState.yaw || 0, trenchDunkState.roll || 0, 'YXZ');
      applyGapeTo(trenchDunk, trenchDunkState.gape || 0.0);
      ABYSS_UNIFORMS.uEyeGlow.value = 1.8;
    }
    cameraWorldPos.copy(camera.position);
    const sub = isDev ? devSub : trenchSub;
    updateSubRig(sub, subState, time);

    sub.buoy.visible = !!subState.buoyPos;
    sub.buoyLight.intensity = 0.0;
    for (const sh of sub.sonarShells) sh.mesh.visible = false;
    if (subState.buoyPos) {
      sub.buoy.position.copy(subState.buoyPos);
      sub.buoy.scale.setScalar(subState.buoyScale ?? 1.0);
      const bs = subState.buoySpin || [time * 1.4, time * 2.3, time * 0.6];
      sub.buoy.rotation.set(bs[0], bs[1], bs[2]);
      sub.buoyLight.intensity = (subState.buoyFlash || 0.0) * 0.18;
      sub.buoyMat.emissiveIntensity = 0.55 + (subState.buoyFlash || 0.0) * 0.25;
    }
    if (subState.sonarShells) {
      subState.sonarShells.forEach((sc, i) => {
        if (!sc || i >= sub.sonarShells.length) return;
        const sh = sub.sonarShells[i];
        sh.mesh.visible = sc.alpha > 0.002;
        sh.mesh.position.copy(sc.center);
        sh.mesh.scale.setScalar(Math.max(0.01, sc.radius));
        sh.u.uAlpha.value = sc.alpha;
      });
    }

    dunk.root.visible = false;
    anomRoot.visible = false;
    opabRoot.visible = false;
    for (const g of anomDistant) g.visible = false;
    macroKey.intensity = 0.0;
    cavTorus.visible = false;
    for (const k2 of Object.keys(devBursts)) setBurst(devBursts[k2], isDev && bursts ? bursts[k2] : null, time);
    for (const k2 of Object.keys(trenchBursts)) setBurst(trenchBursts[k2], !isDev && bursts ? bursts[k2] : null, time);

    if (isDev && devonianState) {
      const ds = devonianState;
      if (ds.anom) {
        anomRoot.visible = true;
        anomRoot.position.fromArray(ds.anom.pos);
        anomRoot.rotation.set(ds.anom.pitch || 0, ds.anom.yaw || 0, ds.anom.roll || 0, 'YXZ');
        anomDistant.forEach((g, i) => {
          g.visible = true;
          const ph = time * 0.45 + i * 2.4;
          g.position.set(-6.5 + i * 11.0 + Math.sin(ph) * 2.2, 3.6 + i * 1.4 + Math.sin(ph * 1.3) * 0.4, -11.0 - i * 4.5 + Math.cos(ph) * 1.5);
          g.rotation.set(0.05, i === 0 ? 0.45 : -2.6, Math.sin(ph) * 0.08, 'YXZ');
        });
      }
      if (ds.opab) {
        opabRoot.visible = (ds.opab.burrow ?? 0.0) < 0.98;
        opabRoot.position.fromArray(ds.opab.pos);
        opabRoot.position.y -= (ds.opab.burrow ?? 0.0) * 0.42;
        opabRoot.rotation.set((ds.opab.pitch || 0) - (ds.opab.burrow ?? 0.0) * 0.65, ds.opab.yaw || 0, ds.opab.roll || 0, 'YXZ');
        probPivot.rotation.z = ds.opab.proboscisLift || 0.0;
        probPivot.rotation.y = ds.opab.proboscisSweep || 0.0;
        macroKey.intensity = ds.opab.keyIntensity || 0.0;
        if (ds.opab.keyTarget) macroKey.target.position.fromArray(ds.opab.keyTarget);
        macroKey.target.updateMatrixWorld();
      }
      if (ds.dunk && ds.dunk.visible) {
        dunk.root.visible = true;
        dunk.root.position.fromArray(ds.dunk.pos);
        dunk.root.rotation.set(ds.dunk.pitch || 0, ds.dunk.yaw || 0, ds.dunk.roll || 0, 'YXZ');
        setDunkGape(ds.dunk.gape || 0.0);
        ABYSS_UNIFORMS.uEyeGlow.value = ds.dunk.eyeGlow ?? 0.25;
        dunkJawLight.intensity = (ds.dunk.jawLight ?? 3.2) * (1.0 - vacuum * 0.5);
        if (ds.dunk.cavitation && ds.dunk.cavitation.alpha > 0.002) {
          cavTorus.visible = true;
          cavTorus.scale.setScalar(ds.dunk.cavitation.radius);
          cavU.uProgress.value = ds.dunk.cavitation.progress;
          cavU.uAlpha.value = ds.dunk.cavitation.alpha;
        }

      }
      const startle = ds.trilobiteStartle || 0.0;
      const enroll = THREE.MathUtils.clamp(startle - 0.6, 0.0, 1.0); // >0.6 -> roll into defensive ball
      for (const tr of trilobites) {
        const crawl = time * 0.02 + Math.min(startle, 0.6) * 0.9;
        tr.group.position.x = tr.baseX + Math.cos(tr.ry) * crawl;
        tr.group.position.z = tr.baseZ - Math.sin(tr.ry) * crawl;
        tr.group.position.y = sampleHeight(tr.group.position.x, tr.group.position.z) + 0.04 + enroll * 0.07;
        tr.group.rotation.set(enroll * 0.9, tr.ry, enroll * 0.6);
        tr.group.scale.set(tr.sc * (1.0 - enroll * 0.28), tr.sc * (1.0 + enroll * 0.35), tr.sc * (1.0 - enroll * 0.15));
      }
    }
  }

  function setAnomScale(sc) { anomRoot.scale.setScalar(sc); }

  return {
    manifest,
    trenchScene,
    devonianScene,
    backdrop,
    updateWorld,
    sampleHeight,
    setDunkGape,
    setAnomScale,
    ledgeTopY: sampleHeight(-0.35, -0.25) + 0.85,
  };
}
