/**
 * Monarch V8.0 Autonomous Ultra — 3-Stage Multi-World Builder (`film_python_world_v8.js`):
 *   1. `evergladesScene`: Misty Golden-Dusk Florida Everglades Cypress Slough (Hero Python + Glottis Snorkel +
 *      Animated `deer_hd.glb` 35kg/93%-Gape Showcase + Palm-Socket IK Python Removal Contractor)
 *   2. `osteologyScene`: Museum-Grade Cranial Osteology & Allometric Scaling Stage (Unfused Chin + Swinging
 *      Quadrate Frame vs 1-Hinge Mammal Jaw + Small-vs-Giant Python Throat Bottleneck)
 *   3. `jayneLabScene`: Bruce Jayne (2022) Comparative Biomechanics Lab (Palm-Socket IK Scientist +
 *      Burmese Python `4x–6x` / `43%` Stretchy Skin vs Brown Tree Snake `1x` / `17%` Skin)
 */
import * as THREE from 'three';
import {
  bakeProceduralIBLV8,
  createPhysicalSkyAndMountainsV8,
  createUniversalGltfLoaderV8,
  normalizeGlbSafeV8,
  attachPalmGripSocketV8,
  curlHandFingersGripV8,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  createPythonTexturesV8,
  createHeroBurmesePythonRigV8,
  createSnakeSkullOsteologyRigV8,
  createJayneGapeComparisonRigV8,
} from './python_anatomy_rig_v8.js';

export async function createAllPythonWorldsV8(renderer) {
  const loader = createUniversalGltfLoaderV8(renderer);
  const loadGlb = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));

  const [
    deerGltf,
    snakeCoilGltf,
    snakeSlitherGltf,
    mossyRockGltf,
    swampTreeGltf,
    sawgrassGltf,
    researcherGltf,
  ] = await Promise.all([
    loadGlb('/projects/python-gape-ultra-v8/assets/deer_hd.glb'),
    loadGlb('/projects/python-gape-ultra-v8/assets/snake_coil.glb'),
    loadGlb('/projects/python-gape-ultra-v8/assets/snake_slither.glb'),
    loadGlb('/projects/python-gape-ultra-v8/assets/mossy_log_rock.glb'),
    loadGlb('/projects/python-gape-ultra-v8/assets/swamp_tree.glb'),
    loadGlb('/projects/python-gape-ultra-v8/assets/sawgrass_shrub.glb'),
    loadGlb('/tools/monarch-cockroach/v4/assets/researcher.glb'),
  ]);

  const textures = createPythonTexturesV8();

  const pythonHideMat = new THREE.MeshStandardMaterial({
    map: textures.pythonAlbedo,
    normalMap: textures.pythonNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.30,
    metalness: 0.05,
  });

  // ==========================================================================
  // WORLD 1: FLORIDA EVERGLADES GOLDEN-DUSK CYPRESS SLOUGH (`Acts 1, 2, 5, 8, 9`)
  // ==========================================================================
  const evergladesScene = new THREE.Scene();
  createPhysicalSkyAndMountainsV8(evergladesScene, renderer, {
    preset: 'arid_canyon',
    zenithHex: 0x1e4868,
    horizonHex: 0xd89a5b,
    hazeHex: 0xc99663,
    sunDir: new THREE.Vector3(0.55, 0.36, -0.75),
    sunIntensity: 3.4,
    shadowBounds: 12,
    shadowMapSize: 512,
  });
  evergladesScene.environment = null;
  evergladesScene.add(new THREE.HemisphereLight(0xd8b892, 0x3b4228, 1.45));
  evergladesScene.fog = new THREE.FogExp2(0x7a6a52, 0.014);

  // Warm Bounce Fill Light for Oral Floor & Glottis Snorkel Visibility!
  const oralBounceLight = new THREE.PointLight(0xffdfc2, 1.85, 4.5);
  oralBounceLight.position.set(0.12, 0.28, 0.85);
  evergladesScene.add(oralBounceLight);

  // Rippling Tannin Wetland Water Surface (`y = 0.0`)
  const waterUniforms = { uTime: { value: 0.0 } };
  const swampWater = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180, 32, 32).rotateX(-Math.PI * 0.5),
    new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWp;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          wp.y += sin(wp.x * 1.4 + uTime * 1.6) * 0.012 + cos(wp.z * 1.9 - uTime * 1.3) * 0.010;
          vWp = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        varying vec3 vWp;
        void main() {
          vec3 V = normalize(cameraPosition - vWp);
          float w1 = sin(vWp.x * 5.2 + uTime * 2.1) * cos(vWp.z * 6.4 - uTime * 1.7);
          float w2 = sin(vWp.x * 13.7 - uTime * 3.1 + vWp.z * 9.3) * 0.45;
          float ripple = w1 + w2;
          vec3 N = normalize(vec3(ripple * 0.14, 1.0, ripple * 0.14));
          float fres = pow(clamp(1.0 - max(0.0, dot(N, V)), 0.0, 1.0), 4.2);
          vec3 deepSlough = vec3(0.032, 0.058, 0.042);
          vec3 canopyRefl = vec3(0.085, 0.145, 0.105);
          vec3 skyHorizon = vec3(0.42, 0.34, 0.24);
          // Canopy shadow bands across water
          float treeBand = smoothstep(-0.3, 0.5, sin(vWp.x * 0.45 + cos(vWp.z * 0.35) * 1.5));
          vec3 refl = mix(canopyRefl, skyHorizon, treeBand * 0.55);
          vec3 col = mix(deepSlough, refl, fres * 0.68);
          // Warm golden dusk sun-glitter highlights!
          vec3 sunDir = normalize(vec3(0.55, 0.36, -0.75));
          vec3 H = normalize(sunDir + V);
          float spec = pow(max(0.0, dot(N, H)), 96.0);
          col += vec3(1.35, 0.92, 0.48) * spec * 0.85;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  evergladesScene.add(swampWater);

  // Mossy Peat Hummock Island where Hero Python Swallows Prey (`z = -1.2 .. +0.8`)
  const hummockGeo = new THREE.CylinderGeometry(1.95, 2.65, 0.26, 48, 4);
  const hp = hummockGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), z = hp.getZ(i), y = hp.getY(i);
    hp.setY(i, y + Math.sin(x * 2.5 + z * 2.1) * 0.028);
  }
  hummockGeo.computeVertexNormals();
  const peatGroundMat = new THREE.MeshStandardMaterial({
    map: textures.peatTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const hummockMesh = new THREE.Mesh(hummockGeo, peatGroundMat);
  hummockMesh.position.set(0.15, -0.04, -0.65);
  hummockMesh.receiveShadow = true;
  evergladesScene.add(hummockMesh);

  //Scatter Real `.glb` Cypress Trees, Sawgrass Shrubs & Mossy Logs across the Everglades Slough!
  // Sculpted Everglades Bald Cypress Tree (fluted buttress trunk + spreading limbs + lush foliage + Spanish moss — zero card artifacts!)
  function createBaldCypressTree() {
    const grp = new THREE.Group();
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3c31, roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b5929, roughness: 0.80 });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x6c7a56, roughness: 0.90 });

    // Graceful buttressed cypress trunk
    const trunkGeo = new THREE.CylinderGeometry(0.022, 0.058, 0.78, 14, 6);
    const tp = trunkGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const y = tp.getY(i);
      const ang = Math.atan2(tp.getZ(i), tp.getX(i));
      const buttress = y < -0.15 ? 1.0 + 0.35 * Math.pow((-0.15 - y) / 0.24, 1.4) * Math.max(0, Math.cos(ang * 5.0)) : 1.0;
      tp.setX(i, tp.getX(i) * buttress);
      tp.setZ(i, tp.getZ(i) * buttress);
    }
    trunkGeo.computeVertexNormals();
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = 0.39;
    trunk.castShadow = true;
    grp.add(trunk);

    // Spreading upper limbs + flat-topped cypress foliage boughs + hanging Spanish moss
    [
      [-0.18, 0.74,  0.08,  0.26, 0.09],
      [ 0.20, 0.77, -0.06,  0.28, 0.10],
      [ 0.02, 0.85,  0.12,  0.30, 0.11],
      [-0.06, 0.82, -0.15,  0.24, 0.09],
    ].forEach(([bx, by, bz, rx, ry]) => {
      const limb = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.62, 0),
          new THREE.Vector3(bx * 0.6, by - 0.05, bz * 0.6),
          new THREE.Vector3(bx, by, bz),
        ]), 8, 0.022, 8, false),
        barkMat
      );
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 2), leafMat);
      canopy.scale.set(rx, ry, rx);
      canopy.position.set(bx, by + 0.03, bz);
      canopy.castShadow = true;
      const moss = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 7), mossMat);
      moss.rotation.x = Math.PI;
      moss.position.set(bx * 0.85, by - 0.08, bz * 0.85);
      grp.add(limb, canopy, moss);
    });
    return grp;
  }
  const treeUnit = createBaldCypressTree();
  // Sculpted Lush Everglades Sawgrass & Marsh Sedge Blade Clusters (100% crisp 3D geometry — zero black alpha cards!)
  function createSawgrassCluster() {
    const grp = new THREE.Group();
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x3f5e2a,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const bladeMatWarm = new THREE.MeshStandardMaterial({
      color: 0x5c6e32,
      roughness: 0.76,
      side: THREE.DoubleSide,
    });
    for (let b = 0; b < 28; b++) {
      const ang = (b / 28) * Math.PI * 2.0 + (b % 3) * 0.18;
      const h = 0.45 + (b % 5) * 0.11;
      const lean = 0.25 + (b % 4) * 0.14;
      const bladeGeo = new THREE.PlaneGeometry(0.032, h, 1, 5);
      const bp = bladeGeo.attributes.position;
      for (let v = 0; v < bp.count; v++) {
        const vy = bp.getY(v) + h * 0.5;
        const u = vy / h;
        bp.setX(v, bp.getX(v) * (1.0 - u * 0.88)); // Taper to sharp sawgrass tip!
        bp.setY(v, vy * (1.0 - u * u * 0.14));
        bp.setZ(v, u * u * lean);
      }
      bladeGeo.computeVertexNormals();
      const mesh = new THREE.Mesh(bladeGeo, b % 2 === 0 ? bladeMat : bladeMatWarm);
      mesh.rotation.y = ang;
      mesh.position.set(Math.cos(ang) * 0.08, 0.0, Math.sin(ang) * 0.08);
      grp.add(mesh);
    }
    return grp;
  }
  const shrubUnit = createSawgrassCluster();
  // Sculpted Mossy Everglades Oolitic Limestone Outcrop (zero alphaMode:None black fern cards!)
  function createMossyLimestoneRock() {
    const geo = new THREE.IcosahedronGeometry(0.42, 3);
    const gp = geo.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i);
      const crag = 1.0 + 0.18 * Math.sin(x * 9.0 + z * 7.0) * Math.cos(y * 8.0 - x * 5.0);
      gp.setXYZ(i, x * crag * 1.35, (y < 0 ? y * 0.25 : y * 0.52 * crag) + 0.08, z * crag * 1.1);
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0x686b58, map: textures.peatTex, roughness: 0.90 })
    );
    rock.castShadow = true;
    rock.receiveShadow = true;
    const g = new THREE.Group();
    g.add(rock);
    return g;
  }
  const mossUnit = createMossyLimestoneRock();

  [
    [-5.8, -8.5, 7.5], [ 6.4, -9.2, 8.2], [-9.5, -15.0, 9.5],
    [ 9.8, -16.5, 9.0], [-3.2, -18.0, 8.5], [ 3.5, -21.0, 10.0],
  ].forEach(([tx, tz, ts], i) => {
    const t = new THREE.Group();
    t.add(treeUnit.clone(true));
    t.scale.setScalar(ts);
    t.position.set(tx, -0.05, tz);
    t.rotation.y = i * 1.1;
    evergladesScene.add(t);
  });

  [
    [-1.65, -0.4, 0.85], [ 1.75, -0.9, 0.95], [-2.8, -3.5, 1.25],
    [ 2.9, -4.2, 1.15],  [-4.2, -5.8, 1.35], [ 4.5, -6.2, 1.30],
    [ 6.8, -3.2, 1.10],  [ 9.2, -4.5, 1.25],
  ].forEach(([sx, sz, ss], i) => {
    const s = new THREE.Group();
    s.add(shrubUnit.clone(true));
    s.scale.setScalar(ss);
    s.position.set(sx, 0.0, sz);
    s.rotation.y = i * 1.7;
    evergladesScene.add(s);
  });

  [
    [-0.85, 0.05, 0.72], [ 1.05, -0.35, 0.68], [ 7.6, -2.4, 1.15],
  ].forEach(([mx, mz, ms], i) => {
    const m = new THREE.Group();
    m.add(mossUnit.clone(true));
    m.scale.set(ms * 1.3, ms * 0.65, ms * 1.1);
    m.position.set(mx, -0.02, mz);
    m.rotation.y = i * 2.1;
    evergladesScene.add(m);
  });

  // Hero Articulated Burmese Python on the Hummock (`x=0, z=0`)!
  const heroPython = createHeroBurmesePythonRigV8(textures);
  heroPython.root.position.set(0.0, 0.08, 0.0);
  evergladesScene.add(heroPython.root);

  // Act 8 Everglades Ecology Zone (`x = +8.0, z = -3.0` — separate clearing in the slough!):
  // 1) Living Grazing 35 kg White-Tailed Deer (`deer_hd.glb`) + 93% Max Gape Biometric Ring!
  const ecologyZone = new THREE.Group();
  ecologyZone.position.set(8.0, 0.0, -3.0);
  evergladesScene.add(ecologyZone);

  const ecologyBank = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 5.2, 0.26, 48),
    peatGroundMat
  );
  ecologyBank.position.set(0.25, -0.04, 0.0); // Top surface at y = +0.09 — 100% solid ground under deer & contractor!
  ecologyBank.receiveShadow = true;
  ecologyZone.add(ecologyBank);

  // Select `DEERALL_Grazing` or `DEERALL_Idle` clip on `deer_hd.glb`!
  let grazingIdx = deerGltf.animations.findIndex((a) => /graz|idle/i.test(a.name));
  if (grazingIdx < 0) grazingIdx = 0;
  const deerActor = normalizeGlbSafeV8(deerGltf, 1.28, {
    anchor: 'bottom',
    clipIndex: grazingIdx,
    name: 'EvergladesDeer35kg',
  });
  deerActor.actorGroup.position.set(-0.82, 0.09, 0.25);
  deerActor.actorGroup.rotation.y = 0.68;
  ecologyZone.add(deerActor.actorGroup);

  // Glowing `93% MAX GAPE` Biometric Measurement Ring around the 35 kg Deer's Chest!
  const gape93Ring = new THREE.Group();
  gape93Ring.position.set(-0.82, 0.67, 0.25);
  gape93Ring.rotation.y = 0.68;
  const ring93Outer = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.011, 14, 56),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: new THREE.Color(0x0284c7), emissiveIntensity: 0.85 })
  );
  const ring93Inner = new THREE.Mesh(
    new THREE.TorusGeometry(0.34 * Math.sqrt(0.93), 0.008, 12, 56),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: new THREE.Color(0xe11d48), emissiveIntensity: 0.95 })
  );
  gape93Ring.add(ring93Outer, ring93Inner);
  ecologyZone.add(gape93Ring);

  // Slithering & Coiled Invasive Pythons (`snake_slither.glb` & `snake_coil.glb`) with Giraffe-Blotch Hide!
  const slitherPython = normalizeGlbSafeV8(snakeSlitherGltf, 2.55, { anchor: 'bottom', name: 'InvasiveSlitherPython' }).actorGroup;
  slitherPython.traverse((n) => { if (n.isMesh) n.material = pythonHideMat; });
  slitherPython.position.set(-1.35, 0.09, 1.35);
  slitherPython.rotation.y = -0.55;
  ecologyZone.add(slitherPython);

  const coiledPython = normalizeGlbSafeV8(snakeCoilGltf, 0.68, { anchor: 'bottom', name: 'CapturedCoilPython' }).actorGroup;
  coiledPython.traverse((n) => { if (n.isMesh) n.material = pythonHideMat; });
  coiledPython.position.set(0.52, 0.09, 0.18);
  coiledPython.rotation.y = 0.45;
  ecologyZone.add(coiledPython);

  // Everglades Python Removal Contractor (`researcher.glb` with < 0.5mm Two-Bone Palm-Socket IK!)
  const contractor = normalizeGlbSafeV8(researcherGltf, 1.72, {
    anchor: 'bottom',
    measureAxis: 'y',
    name: 'EvergladesContractorV8',
  });
  contractor.actorGroup.position.set(1.25, 0.09, -0.25);
  contractor.actorGroup.rotation.y = -0.52;
  ecologyZone.add(contractor.actorGroup);

  const contractorRightPalm = attachPalmGripSocketV8(contractor.rig, 'right');
  const contractorLeftPalm  = attachPalmGripSocketV8(contractor.rig, 'left');

  // Stainless-Steel Everglades Snake Capture Hook locked inside `contractorRightPalm.socket` pointing down toward coiled python!
  const snakeHook = new THREE.Group();
  const hookGrip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.95, 14),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 })
  );
  hookGrip.rotation.x = Math.PI * 0.35;
  hookGrip.position.set(0.0, -0.32, 0.24);
  const hookTip = new THREE.Mesh(
    new THREE.TorusGeometry(0.062, 0.010, 10, 24, Math.PI * 1.25),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.5 })
  );
  hookTip.position.set(0.0, -0.74, 0.48);
  snakeHook.add(hookGrip, hookTip);
  contractorRightPalm.socket.add(snakeHook);

  // ==========================================================================
  // WORLD 2: CRANIAL OSTEOLOGY & ALLOMETRIC SCALING STAGE (`Acts 3 & 7`)
  // ==========================================================================
  const osteologyScene = new THREE.Scene();
  osteologyScene.background = new THREE.Color(0x121820);

  const ostKey = new THREE.DirectionalLight(0xfff4e2, 3.4);
  ostKey.position.set(3.5, 5.2, 4.0);
  ostKey.castShadow = true;
  ostKey.shadow.mapSize.set(512, 512);
  osteologyScene.add(ostKey);
  osteologyScene.add(new THREE.HemisphereLight(0x93c5fd, 0x4b3f34, 1.85));
  const ostRim = new THREE.PointLight(0x38bdf8, 2.2, 8.0);
  ostRim.position.set(-2.2, 1.8, -2.0);
  osteologyScene.add(ostRim);

  // Brushed Architectural Slate Plinth
  const ostPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 3.0, 0.16, 64),
    new THREE.MeshStandardMaterial({ color: 0x1e2631, roughness: 0.48, metalness: 0.32 })
  );
  ostPlinth.position.y = -0.22;
  ostPlinth.receiveShadow = true;
  osteologyScene.add(ostPlinth);

  const skullRig = createSnakeSkullOsteologyRigV8();
  skullRig.root.position.set(0.0, 0.16, 0.0);
  osteologyScene.add(skullRig.root);

  // Single-Hinge Mammalian Jaw Comparison (`Most animals have one hinge` — sculpted cranium at `x = -0.64`)!
  const mammalHingeGroup = new THREE.Group();
  mammalHingeGroup.position.set(-0.64, 0.22, -0.02);
  const mamBoneMat = new THREE.MeshStandardMaterial({ color: 0x9fb0c4, roughness: 0.48, });
  const mamSkullGeo = new THREE.SphereGeometry(0.115, 32, 22);
  const msp = mamSkullGeo.attributes.position;
  for (let i = 0; i < msp.count; i++) {
    let x = msp.getX(i), y = msp.getY(i), z = msp.getZ(i);
    const zn = (z / 0.115) * 0.5 + 0.5;
    // Rounded mammalian cranium vault + narrower muzzle snout (`zero BoxGeometry`!)
    const w = zn > 0.52 ? THREE.MathUtils.lerp(0.95, 0.46, (zn - 0.52) / 0.48) : 0.95;
    const h = zn > 0.55 ? THREE.MathUtils.lerp(0.88, 0.42, (zn - 0.55) / 0.45) : 0.92;
    msp.setXYZ(i, x * w, (y < 0 ? y * 0.35 : y * h), (zn - 0.42) * 0.28);
  }
  mamSkullGeo.computeVertexNormals();
  const mamSkull = new THREE.Mesh(mamSkullGeo, mamBoneMat);
  // Zygomatic cheek arches
  [-1, 1].forEach((side) => {
    const zyg = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.082, -0.01, -0.05),
        new THREE.Vector3(side * 0.105, -0.015, 0.02),
        new THREE.Vector3(side * 0.065, -0.01,  0.09),
      ]), 12, 0.010, 8, false),
      mamBoneMat
    );
    mamSkull.add(zyg);
  });
  const mamJawPivot = new THREE.Group();
  mamJawPivot.position.set(0, -0.035, -0.06);
  // Single fused U-shaped chin mandible!
  const mamU = new THREE.Mesh(
    new THREE.TorusGeometry(0.082, 0.015, 12, 28, Math.PI),
    mamBoneMat
  );
  mamU.rotation.x = Math.PI * 0.5;
  mamU.position.z = 0.08;
  const singleHingePin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.21, 16).rotateZ(Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: new THREE.Color(0xd97706), emissiveIntensity: 0.75 })
  );
  mamJawPivot.add(mamU, singleHingePin);
  mammalHingeGroup.add(mamSkull, mamJawPivot);
  osteologyScene.add(mammalHingeGroup);

  // Act 7 Allometric Scaling Stage (`x = +3.8` on osteology scene: Small Python vs Giant Python)!
  const allometryGroup = new THREE.Group();
  allometryGroup.position.set(3.8, -0.14, 0.0);
  osteologyScene.add(allometryGroup);

  const allometryPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.90, 0.12, 48),
    new THREE.MeshStandardMaterial({ color: 0x1e2631, roughness: 0.48, metalness: 0.32 })
  );
  allometryPlinth.position.y = -0.06;
  allometryGroup.add(allometryPlinth);

  const smallSnakeCoil = normalizeGlbSafeV8(snakeCoilGltf, 0.44, { anchor: 'bottom' }).actorGroup;
  smallSnakeCoil.traverse((n) => { if (n.isMesh) n.material = pythonHideMat; });
  smallSnakeCoil.position.set(-0.62, 0.0, 0.0);
  const smallMeal = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 28, 20),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: new THREE.Color(0x0284c7), emissiveIntensity: 0.45, roughness: 0.3 })
  );
  smallMeal.position.set(-0.62, 0.28, 0.16);

  const giantSnakeCoil = normalizeGlbSafeV8(snakeCoilGltf, 1.08, { anchor: 'bottom' }).actorGroup;
  giantSnakeCoil.traverse((n) => { if (n.isMesh) n.material = pythonHideMat; });
  giantSnakeCoil.position.set(0.56, 0.0, 0.0);
  const giantMeal = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 28, 20),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: new THREE.Color(0xe11d48), emissiveIntensity: 0.45, roughness: 0.3 })
  );
  giantMeal.position.set(0.56, 0.52, 0.26);
  allometryGroup.add(smallSnakeCoil, smallMeal, giantSnakeCoil, giantMeal);

  // ==========================================================================
  // WORLD 3: BRUCE JAYNE (2022) COMPARATIVE BIOMECHANICS LAB (`Acts 4 & 6`)
  // ==========================================================================
  const jayneLabScene = new THREE.Scene();
  jayneLabScene.background = new THREE.Color(0x161f2b);

  const labKey = new THREE.DirectionalLight(0xffffff, 3.2);
  labKey.position.set(2.5, 4.8, 3.8);
  labKey.castShadow = false;
  jayneLabScene.add(labKey);
  jayneLabScene.add(new THREE.HemisphereLight(0xbae6fd, 0x475569, 1.85));

  const labBench = new THREE.Mesh(
    new THREE.CylinderGeometry(1.85, 1.95, 0.09, 56),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.45 })
  );
  labBench.position.set(0.0, -0.045, 0.0);
  labBench.receiveShadow = true;
  jayneLabScene.add(labBench);

  const jayneComparison = createJayneGapeComparisonRigV8();
  jayneLabScene.add(jayneComparison.root);

  // Bruce Jayne Lab Researcher (`researcher.glb` standing cleanly left-rear of discs with Two-Bone Palm-Socket IK!)
  const jayneScientist = normalizeGlbSafeV8(researcherGltf, 1.72, {
    anchor: 'bottom',
    measureAxis: 'y',
    name: 'JayneScientistV8',
  });
  jayneScientist.actorGroup.position.set(-0.74, -0.78, -0.34);
  jayneScientist.actorGroup.rotation.y = 0.46;
  jayneLabScene.add(jayneScientist.actorGroup);

  const sciRightPalm = attachPalmGripSocketV8(jayneScientist.rig, 'right');
  const sciLeftPalm  = attachPalmGripSocketV8(jayneScientist.rig, 'left');

  // Cylindrical Gape-Probe Cone (Jayne 2022 used stepped 3D cylinders/cones to measure max gape!)
  const gapeProbeCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.068, 0.26, 24).rotateZ(-Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.35, })
  );
  gapeProbeCone.position.set(0.10, 0.0, 0.0);
  sciRightPalm.socket.add(gapeProbeCone);

  function updateWorlds(state) {
    const t = state.timeSec;
    waterUniforms.uTime.value = t;

    if (state.activeScene === 'everglades') {
      const inEco = state.shotId === 'S18_EVERGLADES_35KG_DEER_93PCT' || state.shotId === 'S19_EVERGLADES_CONTRACTOR_REMOVAL';
      ecologyZone.visible = inEco;
      heroPython.root.visible = !inEco;
      if (!inEco) {
        heroPython.updatePose(state.pythonPose);
      } else {
        if (deerActor.mixer) deerActor.mixer.setTime(t * 0.85);
        gape93Ring.visible = Boolean(state.showEcologyRing);
        gape93Ring.rotation.z = t * 0.35;

        if (contractor.mixer) contractor.mixer.setTime(0.0);
        if (contractor.rig.spine) contractor.rig.spine.rotation.x = 0.14;
        contractor.actorGroup.updateMatrixWorld(true);
        const hookTarget = contractor.actorGroup.localToWorld(new THREE.Vector3(-0.18, 1.02, 0.36));
        const leftRest   = contractor.actorGroup.localToWorld(new THREE.Vector3( 0.20, 1.00, 0.26));
        contractorRightPalm.solvePalmToWorld(hookTarget, contractor.actorGroup.localToWorld(new THREE.Vector3(-0.45, 1.05, -0.05)));
        contractorLeftPalm.solvePalmToWorld(leftRest, contractor.actorGroup.localToWorld(new THREE.Vector3(0.45, 1.05, -0.05)));
        curlHandFingersGripV8(contractor.rig, 'right', 1.0);
        curlHandFingersGripV8(contractor.rig, 'left', 0.65);
      }
    } else if (state.activeScene === 'osteology') {
      const inAllo = state.shotId === 'S04_ALLOMETRY_PROMISE' || state.shotId === 'S17_BIGGER_SNAKE_SMALLER_FRACTION';
      allometryGroup.visible = inAllo;
      skullRig.root.visible = !inAllo;
      if (!inAllo) {
        skullRig.updateSkull(state.skullPose);
        mammalHingeGroup.visible = Boolean(state.showMammalComparison);
        mamJawPivot.rotation.x = 0.22 + 0.18 * Math.sin(t * 2.2);
      } else {
        mammalHingeGroup.visible = false;
      }
    } else if (state.activeScene === 'jayneLab') {
      jayneComparison.updateComparison(state.jaynePose);
      if (jayneScientist.mixer) jayneScientist.mixer.setTime(0.0);
      if (jayneScientist.rig.spine) jayneScientist.rig.spine.rotation.x = 0.10;
      jayneScientist.actorGroup.updateMatrixWorld(true);
      const probeTarget = new THREE.Vector3(-0.36, 0.42 + Math.sin(t * 1.4) * 0.025, -0.08);
      const noteTarget  = new THREE.Vector3(-0.62, 0.28, -0.04);
      sciRightPalm.solvePalmToWorld(probeTarget, new THREE.Vector3(-0.98, 0.32, -0.42));
      sciLeftPalm.solvePalmToWorld(noteTarget, new THREE.Vector3(-0.35, 0.28, -0.45));
      curlHandFingersGripV8(jayneScientist.rig, 'right', 1.0);
      curlHandFingersGripV8(jayneScientist.rig, 'left', 0.55);
    }
  }

  return {
    evergladesScene,
    osteologyScene,
    jayneLabScene,
    heroPython,
    skullRig,
    jayneComparison,
    ecologyZone,
    allometryGroup,
    updateWorlds,
  };
}
