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
} from './abyssal_shaders.js';

export const FPS = 30;
export const DURATION_S = 30.0;
export const TOTAL_FRAMES = Math.round(FPS * DURATION_S); // 900

const ASSET_BASE = '/projects/abyssal-apex-v15/assets_glb';

function smoothstep(a, b, x) {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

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
  if (name.includes('vent_')) return 'vent';
  if (name.includes('sponge_')) return 'sponge';
  if (name.includes('abyss_rock')) return 'vent';
  return 'generic';
}

function swimProfileFor(name) {
  if (name === 'Body_Trunk' || name === 'Fin_Rays') {
    return { swimFreq: 3.1, swimWaveK: 4.4, swimAmp: 0.58, lobeFreq: 2.6, lobeWaveK: 2.0, lobeAmp: 0.16 };
  }
  if (name.startsWith('Anom_')) {
    return { swimFreq: 2.2, swimWaveK: 2.0, swimAmp: 0.0, lobeFreq: 7.8, lobeWaveK: 5.6, lobeAmp: 0.065 };
  }
  if (name.startsWith('Opab_')) {
    return { swimFreq: 2.0, swimWaveK: 2.0, swimAmp: 0.0, lobeFreq: 8.6, lobeWaveK: 5.2, lobeAmp: 0.032 };
  }
  return {};
}

function buildAbyssEnvironment(renderer) {
  // Custom deep-water PMREM: navy column, violet rift lobe, cyan ROV strip, coral vent ember
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = mix(vec3(0.002,0.005,0.010), vec3(0.020,0.055,0.095), smoothstep(-0.3, 0.9, d.y));
        c += vec3(0.22,0.10,0.55) * pow(max(dot(d, normalize(vec3(0.2,0.25,-0.95))), 0.0), 8.0);
        c += vec3(0.35,0.55,0.75) * pow(max(dot(d, normalize(vec3(-0.7,0.45,0.5))), 0.0), 24.0);
        c += vec3(0.45,0.12,0.04) * pow(max(dot(d, normalize(vec3(-0.3,-0.85,-0.2))), 0.0), 12.0);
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

function makeCrinoid(height = 3.2, seed = 1) {
  // Paleozoic stalked sea lily: segmented stem + calyx + 10 feathery pinnuled arms
  const group = new THREE.Group();
  const stemMat = enhanceAbyssalMaterial(new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.34, 0.36, 0.30), roughness: 0.5, metalness: 0.1, vertexColors: false,
  }), { kind: 'anom' });
  const armMat = enhanceAbyssalMaterial(new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.55, 0.42, 0.30), roughness: 0.45, metalness: 0.08,
    emissive: new THREE.Color(0.08, 0.03, 0.16),
  }), { kind: 'lobe' });
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    pts.push(new THREE.Vector3(Math.sin(u * 2.2 + seed) * 0.22 * u, u * height, Math.cos(u * 1.7 + seed) * 0.16 * u));
  }
  const stem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.035, 6, false), stemMat);
  group.add(stem);
  const top = pts[pts.length - 1];
  const calyx = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), stemMat);
  calyx.position.copy(top);
  calyx.scale.set(1, 1.3, 1);
  group.add(calyx);
  for (let k = 0; k < 10; k++) {
    const th = (k / 10) * Math.PI * 2 + seed;
    const apts = [
      top.clone(),
      top.clone().add(new THREE.Vector3(Math.cos(th) * 0.35, 0.45, Math.sin(th) * 0.35)),
      top.clone().add(new THREE.Vector3(Math.cos(th) * 0.72, 0.85, Math.sin(th) * 0.72)),
      top.clone().add(new THREE.Vector3(Math.cos(th) * 0.85, 1.25, Math.sin(th) * 0.85)),
    ];
    const arm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(apts), 10, 0.022, 5, false), armMat);
    group.add(arm);
    // Pinnules (fine filter-feeding side barbs)
    for (let j = 1; j < 6; j++) {
      const u = j / 6;
      const base = new THREE.CatmullRomCurve3(apts).getPoint(u);
      for (const s of [-1, 1]) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.008, 0.16, 4), armMat);
        pin.position.copy(base).add(new THREE.Vector3(-Math.sin(th) * s * 0.06, 0.03, Math.cos(th) * s * 0.06));
        pin.rotation.z = Math.cos(th) * 0.8;
        pin.rotation.x = -Math.sin(th) * 0.8;
        group.add(pin);
      }
    }
  }
  return group;
}

export async function createAbyssalWorld(renderer, W, H, { snowCount = 6500 } = {}) {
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

  // Exact UV-matched seafloor mesh: v = (z - z0)/(z1 - z0) with flipY=false
  const verts = new Float32Array(N * N * 3);
  const uvs = new Float32Array(N * N * 2);
  const uv2s = new Float32Array(N * N * 2);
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
      uv2s[i * 2] = (x - x0) / 9.0;
      uv2s[i * 2 + 1] = (z - z0) / 9.0;
    }
  }
  const indices = new Uint32Array((N - 1) * (N - 1) * 6);
  let k = 0;
  for (let iz = 0; iz < N - 1; iz++) {
    for (let ix = 0; ix < N - 1; ix++) {
      const a = iz * N + ix, b = a + 1, c = a + N, d = c + 1;
      // CCW when viewed from +Y: (x right, z down -> cross(b-a, c-a) = +Y? (dx,0,0)x(0,0,dz) = (0,-dx*dz,0) so reverse)
      indices[k++] = a; indices[k++] = b; indices[k++] = c;
      indices[k++] = b; indices[k++] = d; indices[k++] = c;
    }
  }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  terrainGeo.setAttribute('uv1', new THREE.BufferAttribute(uv2s, 2));
  terrainGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  terrainGeo.computeVertexNormals();

  const makeTerrainMat = () => {
    const m = new THREE.MeshStandardMaterial({
      map: albedoTex,
      normalMap: detailNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.88,
      metalness: 0.04,
      envMap: envTex,
      envMapIntensity: 0.35,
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
          uniform vec3 uExtinction, uWaterTint, uRiftPos, uSpotPos, uSpotDir;
          uniform float uRiftGlow, uSpotPower;
          vec3 terrainWater(vec3 hdr, vec3 wp) {
            float dist = length(wp - cameraPosition);
            vec3 trans = exp(-uExtinction * dist);
            vec3 amb = uWaterTint * (0.85 + 0.30 * smoothstep(-8.0, 18.0, wp.y));
            return hdr * trans + amb * (1.0 - trans);
          }`)
        .replace('#include <opaque_fragment>', `outgoingLight = terrainWater(outgoingLight, vAbyssWorldPos);\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'abyss_terrain_v1';
    return m;
  };

  // Prepare prop templates from abyss_props.glb
  const propNodes = {};
  propsGlb.scene.traverse((o) => {
    if (o.isMesh) {
      o.geometry.computeBoundingSphere();
      propNodes[o.name] = o;
    }
  });

  function makePropInstance(name, { emissiveBoost = 1.0 } = {}) {
    const src = propNodes[name];
    const srcMat = src.material;
    const m = new THREE.MeshStandardMaterial({
      color: srcMat.color.clone(),
      roughness: srcMat.roughness,
      metalness: srcMat.metalness,
      vertexColors: true,
      envMap: envTex,
      envMapIntensity: 0.6,
      emissive: srcMat.emissive ? srcMat.emissive.clone() : new THREE.Color(0, 0, 0),
      emissiveIntensity: emissiveBoost,
    });
    enhanceAbyssalMaterial(m, { kind: classifyMaterial(srcMat.name) });
    const mesh = new THREE.Mesh(src.geometry, m);
    mesh.receiveShadow = true;
    mesh.castShadow = name.startsWith('Vent_') && !name.includes('Throat');
    return mesh;
  }

  function buildSceneCommon(scene, { isDevonian }) {
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;
    scene.background = null;

    const terrain = new THREE.Mesh(terrainGeo, makeTerrainMat());
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Hadal darkness: very low ambient fill so ROV beams & bioluminescence carve the frame
    const hemi = new THREE.HemisphereLight(0x16324e, 0x03050a, 0.22);
    scene.add(hemi);
    const rim = new THREE.DirectionalLight(0x4f86c8, isDevonian ? 0.55 : 0.42);
    rim.position.set(-14, 16, -22);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0x2c5a78, 0.12);
    fill.position.set(12, 10, 18);
    scene.add(fill);

    // Hydrothermal vent field (coral-orange #FF6B4A throats + buoyant black-smoker plumes)
    const ventLayout = [
      ['Vent_C', -12.5, -17.0, 0.85, 0.3],
      ['Vent_A', 11.5, -20.0, 0.95, -0.4],
      ['Vent_B', -5.5, -30.0, 1.10, 1.2],
      ['Vent_A', 17.0, -7.5, 0.70, 2.1],
      ['Vent_B', -18.5, -6.0, 0.85, -1.1],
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
      const throat = makePropInstance(vname + '_Throat', { emissiveBoost: 4.5 });
      throat.position.copy(body.position);
      throat.position.y += 0.26 * sc; // incandescent mineral throat pokes just above the summit cap (exact bend alignment!)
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
      if (idx < 4) {
        const vl = new THREE.PointLight(0xff5a2a, 60.0, 28.0, 1.6);
        vl.position.set(vx, gy + vHeight + 0.4, vz);
        scene.add(vl);
        ventLights.push(vl);
      }
    });

    // Sulfide boulders + glass sponge gardens along fg/mg
    let s = isDevonian ? 501 : 301;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 26; i++) {
      const rx = (rnd() - 0.5) * 56;
      const rz = -34 + rnd() * 46;
      if (Math.abs(rx) < 3.5 && rz > -6) continue; // keep central camera/action corridor clear
      const rock = makePropInstance(`Sulfide_Rock_${i % 4}`);
      const sc = 0.35 + rnd() * 1.15;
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
      const rimM = makePropInstance(i % 2 === 0 ? 'Sponge_A_Rim' : 'Sponge_B_Rim', { emissiveBoost: 1.4 });
      rimM.scale.setScalar(sc);
      rimM.position.set(sx, gy, sz);
      scene.add(rimM);
    }

    if (isDevonian) {
      // Ancient crinoid meadows strictly in midground/background (never crossing macro/MS lenses)
      for (let i = 0; i < 10; i++) {
        const cx = (i % 2 === 0 ? -1 : 1) * (5.5 + rnd() * 7.5);
        const cz = -24.0 + rnd() * 18.5;
        const cr = makeCrinoid(2.2 + rnd() * 2.0, i * 1.3);
        cr.position.set(cx, sampleHeight(cx, cz), cz);
        scene.add(cr);
      }
    }

    // Marine snow / plankton periodic GPU box
    const snow = createMarineSnow(snowCount, 32.0);
    snow.uniforms.uPixelRatioH.value = H;
    snow.points.renderOrder = 5;
    scene.add(snow.points);

    return { terrain, hemi, rim, fill, plumeUniforms, ventLights, snow };
  }

  const trenchScene = new THREE.Scene();
  const devonianScene = new THREE.Scene();
  const trenchCommon = buildSceneCommon(trenchScene, { isDevonian: false });
  const devonianCommon = buildSceneCommon(devonianScene, { isDevonian: true });

  // ===========================================================================
  // Hexagonal Chrono-Rift Portal (front portal in trench + far doorway in Devonian)
  // ===========================================================================
  const { mat: riftMat, uniforms: riftU } = createRiftMaterial();
  const riftMesh = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 14.0), riftMat);
  riftMesh.position.copy(ABYSS_UNIFORMS.uRiftPos.value);
  riftMesh.renderOrder = 3;
  trenchScene.add(riftMesh);

  const riftLight = new THREE.PointLight(0x7b5cff, 26.0, 30.0, 1.7);
  riftLight.position.copy(riftMesh.position).add(new THREE.Vector3(0, 0, 1.5));
  trenchScene.add(riftLight);

  // Distant return-rift doorway: small, off-axis left & heavily attenuated by ancient water
  const { mat: farRiftMat, uniforms: farRiftU } = createRiftMaterial();
  const farRift = new THREE.Mesh(new THREE.PlaneGeometry(10.0, 10.0), farRiftMat);
  farRift.position.set(-15.5, 5.5, -44.0);
  farRift.scale.setScalar(0.42);
  farRift.rotation.y = 0.35;
  farRift.renderOrder = 3;
  devonianScene.add(farRift);
  const farRiftLight = new THREE.PointLight(0x7b5cff, 10.0, 22.0, 1.7);
  farRiftLight.position.set(-15.0, 5.5, -42.0);
  devonianScene.add(farRiftLight);

  // ===========================================================================
  // KRONOS-7 Submersible Factory (independent instance per scene)
  // ===========================================================================
  function buildSubmersible(targetScene) {
    const root = new THREE.Group();
    const headlampAnchors = [];
    const glowMats = [];
    subGlb.scene.traverse((o) => {
      if (!o.isMesh) return;
      const src = o.material;
      const isLamp = src.name === 'sub_headlamp';
      const isRiftGlow = src.name === 'sub_rift_glow' || src.name === 'sub_console';
      const m = new THREE.MeshStandardMaterial({
        color: src.color.clone(),
        metalness: src.metalness,
        roughness: src.roughness,
        vertexColors: true,
        envMap: envTex,
        envMapIntensity: 1.15,
        emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0, 0, 0),
        emissiveIntensity: isLamp ? 4.5 : isRiftGlow ? 3.4 : 1.0,
      });
      if (isRiftGlow || isLamp) glowMats.push({ m, base: m.emissiveIntensity, isLamp });
      enhanceAbyssalMaterial(m, { kind: classifyMaterial(src.name) });
      const mesh = new THREE.Mesh(o.geometry, m);
      mesh.position.copy(o.position);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    });

    // Two analytic volumetric headlamp cones + one shadow-casting ROV key SpotLight
    const cones = [];
    for (const lp of manifest.kronos7.headlamps_local) {
      const { mat: cMat, uniforms: cU } = createSpotConeMaterial(24.0, 6.4);
      const pivot = new THREE.Group();
      pivot.position.set(lp[0] + 0.12, lp[1], lp[2]);
      pivot.rotation.z = Math.PI / 2; // Rz(+90°) maps local -Y -> +X forward beam axis; apex at local y=0
      const coneGeo = new THREE.CylinderGeometry(0.04, 6.4, 24.0, 28, 1, true);
      coneGeo.translate(0, -12.0, 0); // BAKE apex at y=0 / base at y=-24 into vertex positions (matches uCamLocal!)
      const cone = new THREE.Mesh(coneGeo, cMat);
      cone.renderOrder = 4;
      cone.frustumCulled = false;
      pivot.add(cone);
      pivot.rotation.y = -Math.sign(lp[2]) * 0.045;
      root.add(pivot);
      cones.push({ u: cU, mesh: cone });
    }

    const spot = new THREE.SpotLight(0xbfe6ff, 95.0, 48.0, 0.40, 0.55, 1.35);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 0.6;
    spot.shadow.camera.far = 46.0;
    spot.shadow.bias = -0.0006;
    spot.shadow.normalBias = 0.035;
    targetScene.add(spot);
    targetScene.add(spot.target);

    // Sonar decoy buoy (deployed from belly bay in S05)
    const buoy = new THREE.Group();
    const buoyMat = enhanceAbyssalMaterial(new THREE.MeshStandardMaterial({
      color: 0xffa030, metalness: 0.6, roughness: 0.35, envMap: envTex,
      emissive: new THREE.Color(0.1, 0.8, 1.0), emissiveIntensity: 2.5,
    }), { kind: 'titanium' });
    const buoyCore = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), buoyMat);
    buoy.add(buoyCore);
    const buoyRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 24), buoyMat);
    buoyRing.rotation.x = Math.PI / 2;
    buoy.add(buoyRing);
    const buoyLight = new THREE.PointLight(0x33ddff, 0.0, 18.0, 1.6);
    buoy.add(buoyLight);
    targetScene.add(buoy);

    // Two cyan sonar shells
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
    return { root, spot, cones, glowMats, buoy, buoyLight, buoyMat, sonarShells };
  }

  const trenchSub = buildSubmersible(trenchScene);
  const devSub = buildSubmersible(devonianScene);

  // ===========================================================================
  // Extinct Creature Rigs
  // ===========================================================================
  function prepCreatureMesh(o, envIntensity = 0.7, emissiveIntensity = 1.0) {
    const src = o.material;
    const isThroat = src.name === 'dunk_throat';
    const isBlade = src.name === 'dunk_bone_blade';
    const m = new THREE.MeshStandardMaterial({
      color: src.color.clone(),
      metalness: isThroat ? 0.0 : src.metalness,
      roughness: isThroat ? 0.92 : isBlade ? 0.40 : src.roughness,
      vertexColors: true,
      envMap: envTex,
      envMapIntensity: isThroat ? 0.05 : envIntensity,
      emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0, 0, 0),
      emissiveIntensity: src.emissive ? emissiveIntensity : 1.0,
    });
    enhanceAbyssalMaterial(m, { kind: classifyMaterial(src.name), ...swimProfileFor(o.name) });
    const mesh = new THREE.Mesh(o.geometry, m);
    mesh.name = o.name;
    mesh.position.copy(o.position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // --- Dunkleosteus four-bar linkage rig
  const dunkRoot = new THREE.Group();
  const dunkMeshes = {};
  dunkGlb.scene.traverse((o) => { if (o.isMesh) dunkMeshes[o.name] = prepCreatureMesh(o, 0.85, 2.2); });
  const headPivot = new THREE.Group();
  const jawPivot = new THREE.Group();
  headPivot.position.fromArray(manifest.dunkleosteus.head_pivot);
  jawPivot.position.fromArray(manifest.dunkleosteus.jaw_pivot);
  const hpV = headPivot.position.clone();
  const jpV = jawPivot.position.clone();
  for (const nm of ['Head_Upper', 'Upper_Blades', 'Eye_Sclera', 'Eye_Iris', 'Sclerotic_Rings', 'Head_Palate']) {
    dunkMeshes[nm].position.sub(hpV);
    headPivot.add(dunkMeshes[nm]);
  }
  for (const nm of ['Jaw_Lower', 'Lower_Blades', 'Jaw_Throat']) {
    dunkMeshes[nm].position.sub(jpV);
    jawPivot.add(dunkMeshes[nm]);
  }
  dunkRoot.add(dunkMeshes.Body_Trunk, dunkMeshes.Fin_Rays, headPivot, jawPivot);
  // Cavitation pressure torus oriented toward camera 3/4 so expanding shock ring reads around the bite
  const { mat: cavMat, uniforms: cavU } = createCavitationMaterial();
  const cavTorus = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.10, 12, 64), cavMat);
  cavTorus.rotation.set(0.18, 0.42, 0.10);
  cavTorus.position.set(3.65, 0.05, 0.35);
  cavTorus.visible = false;
  cavTorus.renderOrder = 7;
  dunkRoot.add(cavTorus);
  // Panic key light near Dunkleosteus jaws so MCU S08 blades gleam even without sub beam
  const dunkJawLight = new THREE.PointLight(0xffd9b0, 14.0, 14.0, 1.6);
  dunkJawLight.position.set(3.6, 1.1, 2.4);
  dunkRoot.add(dunkJawLight);
  devonianScene.add(dunkRoot);

  // S06 vacuum twin eye-glints: small HDR amber orbs at forward-facing orbital positions so they pierce 30m murk
  const eyeGlints = [];
  const glintMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.0, 2.2, 0.25), toneMapped: true });
  for (let i = 0; i < 2; i++) {
    const gm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), glintMat);
    gm.visible = false;
    devonianScene.add(gm);
    eyeGlints.push(gm);
  }
  const eyeGlintLight = new THREE.PointLight(0xff8c1a, 0.0, 6.0, 1.5);
  devonianScene.add(eyeGlintLight);

  // --- Anomalocaris (hero + 2 distant school silhouettes)
  const anomRoot = new THREE.Group();
  anomGlb.scene.traverse((o) => { if (o.isMesh) anomRoot.add(prepCreatureMesh(o, 0.85, 1.0)); });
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
    const mesh = prepCreatureMesh(o, 0.95, 1.4);
    if (o.name === 'Opab_Proboscis') {
      mesh.position.sub(ppV);
      probPivot.add(mesh);
    } else {
      opabRoot.add(mesh);
    }
  });
  opabRoot.add(probPivot);
  devonianScene.add(opabRoot);

  // --- Trilobite benthic crawlers (seafloor + sponge-ledge prey for Opabinia)
  const trilobites = [];
  const trilSpots = [
    [-1.6, 1.4, 0.4, 1.0], [1.9, 0.2, -0.6, 1.15], [-2.8, -1.8, 1.8, 0.9],
    [0.95, 1.75, 2.4, 1.0], [-0.9, 3.1, -1.2, 1.2], [3.2, 3.4, 0.9, 1.05],
  ];
  for (const [tx, tz, ry, sc] of trilSpots) {
    const g = new THREE.Group();
    trilGlb.scene.traverse((o) => { if (o.isMesh) g.add(prepCreatureMesh(o, 0.75, 1.0)); });
    g.scale.setScalar(sc);
    g.position.set(tx, sampleHeight(tx, tz) + 0.035, tz);
    g.rotation.y = ry;
    devonianScene.add(g);
    trilobites.push({ group: g, baseX: tx, baseZ: tz, ry });
  }

  // Dedicated soft macro key for S04 Opabinia (motivated by Kronos-7 headlamp off-frame starboard)
  const macroKey = new THREE.SpotLight(0xd8ecff, 0.0, 12.0, 0.55, 0.65, 1.4);
  macroKey.position.set(1.35, 2.25, 1.95);
  devonianScene.add(macroKey);
  devonianScene.add(macroKey.target);

  // ===========================================================================
  // Deterministic Per-Frame World State Updater
  // ===========================================================================
  const tmpV = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const fwdX = new THREE.Vector3(1, 0, 0);
  const cameraWorldPos = new THREE.Vector3();
  const invConeMat = new THREE.Matrix4();

  function updateSubRig(sub, { pos, lookTarget, lampPower = 1.0, spotIntensity = 95.0, riftCharge = 1.0 }) {
    sub.root.position.copy(pos);
    tmpV.copy(lookTarget).sub(pos).normalize();
    sub.root.quaternion.setFromUnitVectors(fwdX, tmpV);
    sub.root.updateMatrixWorld(true);
    // SpotLight MUST sit ahead of the titanium bow (local x=2.15) so hull never self-occludes the beam!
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
    }
    for (const g of sub.glowMats) {
      g.m.emissiveIntensity = g.base * (g.isLamp ? (0.35 + 0.65 * lampPower) : riftCharge);
    }
  }

  function setDunkGape(gape01) {
    // Arthrodire four-bar cranial linkage: neurocranium elevates + mandible depresses & slides forward
    const g = THREE.MathUtils.clamp(gape01, 0.0, 1.05);
    const maxRad = THREE.MathUtils.degToRad(manifest.dunkleosteus.max_gape_deg);
    headPivot.rotation.z = g * maxRad * 0.38;
    jawPivot.rotation.z = -g * maxRad * 0.62;
    jawPivot.position.copy(jpV).add(new THREE.Vector3(g * 0.09, -g * 0.03, 0));
  }

  function updateWorld({
    time,
    activeScene,
    camera,
    riftOpen = 1.0,
    riftCollapse = 0.0,
    riftIntensity = 1.0,
    vacuum = 0.0,
    panic = 0.0,
    subState,
    devonianState = null,
    extinctionScale = 1.0,
  }) {
    ABYSS_UNIFORMS.uTime.value = time;
    ABYSS_UNIFORMS.uVacuum.value = vacuum;
    ABYSS_UNIFORMS.uPanic.value = panic;
    ABYSS_UNIFORMS.uRiftGlow.value = riftIntensity * (1.0 - vacuum * 0.92);
    ABYSS_UNIFORMS.uExtinction.value.set(0.185, 0.082, 0.058).multiplyScalar(extinctionScale);
    ABYSS_UNIFORMS.uRiftPos.value.copy(activeScene === trenchScene ? riftMesh.position : farRift.position);

    const common = activeScene === trenchScene ? trenchCommon : devonianCommon;
    common.snow.uniforms.uCamPos.value.copy(camera.position);
    common.hemi.intensity = 0.22 * (1.0 - vacuum * 0.85);
    common.rim.intensity = (activeScene === devonianScene ? 0.55 : 0.42) * (1.0 - vacuum * 0.88);
    common.fill.intensity = 0.12 * (1.0 - vacuum * 0.9);
    for (const vl of common.ventLights) {
      vl.intensity = 60.0 * (0.92 + 0.08 * Math.sin(time * 7.3)) * (1.0 - vacuum * 0.94);
    }

    riftU.uOpen.value = riftOpen;
    riftU.uCollapse.value = riftCollapse;
    riftU.uIntensity.value = riftIntensity;
    riftU.uViewLocal.value.copy(camera.position).sub(riftMesh.position);
    riftLight.intensity = 26.0 * riftOpen * riftIntensity * (1.0 - vacuum * 0.9);
    farRiftU.uOpen.value = 0.9;
    farRiftU.uIntensity.value = 0.55 * (1.0 - vacuum * 0.95);
    farRiftU.uViewLocal.value.copy(camera.position).sub(farRift.position);
    farRiftLight.intensity = 10.0 * (1.0 - vacuum * 0.95);
    for (const gm of eyeGlints) gm.visible = false;
    eyeGlintLight.intensity = 0.0;

    const sub = activeScene === trenchScene ? trenchSub : devSub;
    cameraWorldPos.copy(camera.position);
    updateSubRig(sub, subState);
    // Hide sonar gear unless active
    sub.buoy.visible = !!subState.buoyPos;
    sub.buoyLight.intensity = 0.0;
    for (const sh of sub.sonarShells) sh.mesh.visible = false;
    if (subState.buoyPos) {
      sub.buoy.position.copy(subState.buoyPos);
      sub.buoy.scale.setScalar(subState.buoyScale ?? 1.0);
      sub.buoy.rotation.set(time * 1.2, time * 2.0, 0.0);
      sub.buoyLight.intensity = subState.buoyFlash || 0.0;
      sub.buoyMat.emissiveIntensity = 1.2 + (subState.buoyFlash || 0.0) * 0.4;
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

    dunkRoot.visible = false;
    anomRoot.visible = false;
    opabRoot.visible = false;
    for (const g of anomDistant) g.visible = false;
    macroKey.intensity = 0.0;
    cavTorus.visible = false;

    if (activeScene === devonianScene && devonianState) {
      const ds = devonianState;
      // Anomalocaris school
      if (ds.anom) {
        anomRoot.visible = true;
        anomRoot.position.fromArray(ds.anom.pos);
        anomRoot.rotation.set(ds.anom.pitch || 0, ds.anom.yaw || 0, ds.anom.roll || 0, 'YXZ');
        anomDistant.forEach((g, i) => {
          g.visible = true;
          const ph = time * 0.45 + i * 2.4;
          g.position.set(
            -6.5 + i * 11.0 + Math.sin(ph) * 2.2,
            3.6 + i * 1.4 + Math.sin(ph * 1.3) * 0.4,
            -11.0 - i * 4.5 + Math.cos(ph) * 1.5,
          );
          g.rotation.set(0.05, i === 0 ? 0.45 : -2.6, Math.sin(ph) * 0.08, 'YXZ');
        });
      }
      // Opabinia macro
      if (ds.opab) {
        opabRoot.visible = true;
        opabRoot.position.fromArray(ds.opab.pos);
        opabRoot.rotation.set(ds.opab.pitch || 0, ds.opab.yaw || 0, ds.opab.roll || 0, 'YXZ');
        probPivot.rotation.z = ds.opab.proboscisLift || 0.0;
        probPivot.rotation.y = ds.opab.proboscisSweep || 0.0;
        macroKey.intensity = ds.opab.keyIntensity || 0.0;
        if (ds.opab.keyTarget) macroKey.target.position.fromArray(ds.opab.keyTarget);
        macroKey.target.updateMatrixWorld();
      }
      // Dunkleosteus lunge, four-bar gape & cavitation torus
      if (ds.dunk && ds.dunk.visible) {
        dunkRoot.visible = true;
        dunkRoot.position.fromArray(ds.dunk.pos);
        dunkRoot.rotation.set(ds.dunk.pitch || 0, ds.dunk.yaw || 0, ds.dunk.roll || 0, 'YXZ');
        setDunkGape(ds.dunk.gape || 0.0);
        // Sclerotic amber eyes flare in vacuum darkness & strike
        dunkMeshes.Eye_Iris.material.emissiveIntensity = ds.dunk.eyeGlow ?? 2.2;
        dunkJawLight.intensity = (ds.dunk.jawLight ?? 14.0) * (1.0 - vacuum * 0.5);
        if (ds.dunk.cavitation && ds.dunk.cavitation.alpha > 0.002) {
          cavTorus.visible = true;
          cavTorus.scale.setScalar(ds.dunk.cavitation.radius);
          cavU.uProgress.value = ds.dunk.cavitation.progress;
          cavU.uAlpha.value = ds.dunk.cavitation.alpha;
        }
        if (ds.dunk.eyeGlintsWorld && ds.dunk.glintStrength > 0.001) {
          ds.dunk.eyeGlintsWorld.forEach((p, i) => {
            eyeGlints[i].position.fromArray(p);
            eyeGlints[i].scale.setScalar(ds.dunk.glintStrength);
            eyeGlints[i].visible = true;
          });
          const mid = ds.dunk.eyeGlintsWorld[0].map((v, i) => (v + ds.dunk.eyeGlintsWorld[1][i]) * 0.5);
          eyeGlintLight.position.fromArray(mid);
          eyeGlintLight.intensity = 4.0 * ds.dunk.glintStrength;
        }
      }
      // Trilobites crawl slowly until sonar/panic startles them
      const startle = ds.trilobiteStartle || 0.0;
      for (const tr of trilobites) {
        const crawl = time * 0.025 + startle * 1.2;
        tr.group.position.x = tr.baseX + Math.cos(tr.ry) * crawl;
        tr.group.position.z = tr.baseZ - Math.sin(tr.ry) * crawl;
        tr.group.position.y = sampleHeight(tr.group.position.x, tr.group.position.z) + 0.035;
      }
    }
  }

  function setAnomScale(sc) {
    anomRoot.scale.setScalar(sc);
  }

  return {
    manifest,
    trenchScene,
    devonianScene,
    backdrop,
    updateWorld,
    sampleHeight,
    setDunkGape,
    setAnomScale,
  };
}
