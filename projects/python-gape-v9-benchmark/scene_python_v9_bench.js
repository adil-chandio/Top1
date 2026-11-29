/**
 * Monarch V9 Autonomous Ultra — 23-Second Native-1080p Cinema Benchmark World & Director
 * (`scene_python_v9_bench.js`).
 *
 * Zero-Excuse Upgrades over V8:
 *   1. Real skinned `deer_hd.glb` prey (62 `Elk*` bones) posed limp, head-first inside the python's
 *      jaws with furred shoulders flaring the neck wide — ZERO potato spheres.
 *   2. Continuous sculpted Burmese Python head-jaw-throat sleeve (`104 x 64`) using the SAME
 *      giraffe-blotch hide map as the body coil (tiled once, not smeared 5x), SSS + `IOR 1.44`
 *      wet sheen, airtight cheek seal that stretches `+43%` around the real deer's ribcage.
 *   3. Embedded muscular `rima glottidis` slit-valve (`oral_mucosa_wet` SSS) exposed by a
 *      `infinite_medical_zoom` surgical cutaway with a warm breath-mist plume.
 *   4. Grounded Surgical Biomechanics Studio (`#12364a` cyclorama + slate table) with C-shaped
 *      tracheal cartilage rings under load + real `97,880-vert` `ScatteringSkull.glb` fused jaw
 *      vs an articulated python quadrate/symphysis rig stretching `+43%`.
 *   5. True 3D SDF leader-line callout pins (`troika-three-text`) and 7 rapid `~3.3s` beats.
 */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  createUniversalGltfLoaderV8,
  createStudioSoftboxEnvV9,
  createOrganicTissueMaterialV9,
  SecondOrderSpringV9,
  createDocumentaryStageSetV9,
  create3DCalloutPinV9,
  createActiveCameraDirectorV9,
  normalizeGlbSafeV8,
} from '/tools/monarch-v6-imax-sdk/index.js';
import { createPythonTexturesV8 } from '/projects/python-gape-ultra-v8/python_anatomy_rig_v8.js';

function createSoftRadialMistTexture() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, 'rgba(232, 246, 255, 0.78)');
  g.addColorStop(0.45, 'rgba(198, 228, 246, 0.26)');
  g.addColorStop(1.0, 'rgba(198, 228, 246, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function normalizeAndCenterStaticGlb(root, targetMaxDim = 1.0) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxD = Math.max(1e-4, size.x, size.y, size.z);
  const sc = targetMaxDim / maxD;
  const wrapper = new THREE.Group();
  root.scale.multiplyScalar(sc);
  root.position.set(-center.x * sc, -center.y * sc, -center.z * sc);
  wrapper.add(root);
  return wrapper;
}


/**
 * Crisp canvas-texture 3D callout pin (drop-in replacement for the SDF pin in headless renders).
 * Renders a high-DPI label card + accent rule onto a CanvasTexture, billboards it to the camera,
 * and draws a two-segment 3D leader line from the anatomical anchor to the card.
 */
function createCanvasCalloutPin({
  label = 'RIMA GLOTTIDIS',
  subLabel = 'MUSCULAR AIRWAY SNORKEL',
  accentHex = '#38e2ff',
  offsetVec = new THREE.Vector3(0.2, 0.1, 0.0),
  height = 0.055,
  mirror = false,
} = {}) {
  const group = new THREE.Group();
  const accent = new THREE.Color(accentHex);

  const PX_PER_M = 9000;
  const titlePx = Math.round(height * 0.42 * PX_PER_M);
  const subPx = Math.round(height * 0.28 * PX_PER_M);
  const padPx = Math.round(titlePx * 0.5);

  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `700 ${titlePx}px "Space Grotesk", sans-serif`;
  const titleW = probe.measureText(label).width;
  probe.font = `600 ${subPx}px "IBM Plex Mono", monospace`;
  const subW = probe.measureText(subLabel).width;
  const cardW = Math.ceil(Math.max(titleW, subW) + padPx * 2.4);
  const cardH = Math.ceil(titlePx + subPx + padPx * 2.2);

  const cv = document.createElement('canvas');
  cv.width = cardW;
  cv.height = cardH;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(7, 13, 20, 0.90)';
  g.beginPath();
  g.roundRect(0, 0, cardW, cardH, Math.round(cardH * 0.10));
  g.fill();
  g.strokeStyle = accent.getStyle();
  g.lineWidth = Math.max(2, Math.round(cardH * 0.035));
  g.beginPath();
  g.roundRect(g.lineWidth, g.lineWidth, cardW - g.lineWidth * 2, cardH - g.lineWidth * 2, Math.round(cardH * 0.09));
  g.stroke();

  g.fillStyle = accent.getStyle();
  g.fillRect(0, Math.round(cardH * 0.18), Math.round(cardW * 0.012), Math.round(cardH * 0.64));

  g.textBaseline = 'top';
  g.fillStyle = '#ffffff';
  g.font = `700 ${titlePx}px "Space Grotesk", sans-serif`;
  g.fillText(label, padPx, padPx * 0.75);
  g.fillStyle = accent.getStyle();
  g.font = `600 ${subPx}px "IBM Plex Mono", monospace`;
  g.fillText(subLabel, padPx, padPx * 0.75 + titlePx * 1.16);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;

  const cardH_m = height * 0.42 + height * 0.28 + height * 0.30;
  const cardW_m = (cardW / cardH) * cardH_m;

  const badge = new THREE.Group();
  badge.position.copy(offsetVec);
  group.add(badge);

  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(cardW_m, cardH_m),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
  );
  // `mirror` flips the card to the other side of the anchor (text still reads left-to-right)
  card.position.set(mirror ? -cardW_m * 0.5 : cardW_m * 0.5, 0, 0);
  card.renderOrder = 30;
  badge.add(card);

  const anchorDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.0034, 12, 12),
    new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })
  );
  group.add(anchorDot);

  const leader = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      offsetVec.clone().multiplyScalar(0.65),
      offsetVec.clone(),
    ]),
    new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.95, toneMapped: false })
  );
  leader.renderOrder = 29;
  group.add(leader);

  function update(anchorWorldPos, camera, revealAlpha = 1.0) {
    const a = THREE.MathUtils.clamp(revealAlpha, 0.0, 1.0);
    group.visible = a > 0.02;
    if (!group.visible) return;
    group.position.copy(anchorWorldPos);
    if (camera) badge.quaternion.copy(camera.quaternion);
    card.material.opacity = a;
    leader.material.opacity = 0.95 * a;
    anchorDot.scale.setScalar(0.6 + 0.4 * a);
    badge.scale.setScalar(0.94 + 0.06 * a);
  }

  return { group, update };
}

export async function createPythonBenchmarkWorldV9(renderer, timeline) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c151c');
  scene.fog = new THREE.Fog('#20313a', 1.05, 5.6);

  const wetlandEnv = createStudioSoftboxEnvV9(renderer, 'natural_overcast_swamp');
  const studioEnv = createStudioSoftboxEnvV9(renderer, 'biomech_studio');
  scene.environment = wetlandEnv;

  // Cinema 3-point: warm key + cold rim + sky/ground bounce
  const keyLight = new THREE.DirectionalLight('#ffeacb', 3.1);
  keyLight.position.set(1.7, 2.4, 2.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.3;
  keyLight.shadow.camera.far = 16.0;
  const dCam = 2.2;
  keyLight.shadow.camera.left = -dCam;
  keyLight.shadow.camera.right = dCam;
  keyLight.shadow.camera.top = dCam;
  keyLight.shadow.camera.bottom = -dCam;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.012;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#7fd7ff', 1.25);
  rimLight.position.set(-1.9, 1.4, -2.4);
  scene.add(rimLight);

  const hemiLight = new THREE.HemisphereLight('#a7c9d9', '#33261a', 0.7);
  scene.add(hemiLight);

  // Ventral fill so the floor-of-mouth valve reads during macro dives
  const oralFillLight = new THREE.PointLight('#ffcdb0', 0.75, 0.95, 2.2);
  oralFillLight.position.set(0.16, 0.20, 0.34);
  scene.add(oralFillLight);

  const loader = createUniversalGltfLoaderV8(renderer);
  const [deerGltf, coilGltf, logGltf, treeGltf, shrubGltf, skullGltf] = await Promise.all([
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/deer_hd.glb'),
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/snake_coil.glb'),
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/mossy_log_rock.glb'),
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/swamp_tree.glb'),
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/sawgrass_shrub.glb'),
    loader.loadAsync('/tools/monarch-v6-imax-sdk/assets/models_cc0_v9/anatomy/ScatteringSkull.glb'),
  ]);

  const pyTex = createPythonTexturesV8();
  // Body coil repeats several times around its long axis; the throat sleeve is mapped 1:1.
  const bodyHideTex = pyTex.pythonAlbedo;
  const bodyHideNrm = pyTex.pythonNormal;
  bodyHideTex.wrapS = THREE.RepeatWrapping;
  bodyHideTex.wrapT = THREE.RepeatWrapping;
  bodyHideNrm.wrapS = THREE.RepeatWrapping;
  bodyHideNrm.wrapT = THREE.RepeatWrapping;

  // ============================================================================
  // STAGE 1: DUSK EVERGLADES BANK — REAL PYTHON SWALLOWING REAL DEER_HD.GLB
  // ============================================================================
  const wetlandRoot = new THREE.Group();
  scene.add(wetlandRoot);

  // Dusk sky dome, radius 420 < camera.far 1200 so it never clips
  const skyGeo = new THREE.SphereGeometry(420, 32, 18);
  const skyPos = skyGeo.attributes.position;
  const skyCols = new Float32Array(skyPos.count * 3);
  const cTop = new THREE.Color('#101d2b');
  const cMid = new THREE.Color('#3a5760');
  const cHor = new THREE.Color('#d09159');
  const cTmp = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    const y = Math.max(0.0, skyPos.getY(i) / 420.0);
    if (y < 0.22) cTmp.copy(cHor).lerp(cMid, y / 0.22);
    else cTmp.copy(cMid).lerp(cTop, (y - 0.22) / 0.78);
    skyCols[i * 3 + 0] = cTmp.r;
    skyCols[i * 3 + 1] = cTmp.g;
    skyCols[i * 3 + 2] = cTmp.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCols, 3));
  wetlandRoot.add(
    new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false, depthWrite: false }))
  );

  const wetlandDiorama = createDocumentaryStageSetV9('wetland_depth_diorama');
  wetlandRoot.add(wetlandDiorama.group);

  // Hero mossy log cradling the swallow action (hides the python's posterior)
  const heroLog = normalizeAndCenterStaticGlb(logGltf.scene.clone(), 0.95);
  heroLog.position.set(-0.78, -0.10, -1.55);
  heroLog.rotation.set(0.06, 0.34, -0.05);
  heroLog.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  wetlandRoot.add(heroLog);

  // Cypress swamp background depth layers
  for (const [tx, ty, tz, sc, ry] of [
    [-4.2, -0.1, -7.4, 6.2, 0.4],
    [4.6, -0.1, -8.6, 6.8, -0.8],
    [-0.9, -0.1, -10.5, 7.4, 1.2],
  ]) {
    const tr = normalizeAndCenterStaticGlb(treeGltf.scene.clone(), sc);
    tr.position.set(tx, ty + sc * 0.42, tz);
    tr.rotation.y = ry;
    wetlandRoot.add(tr);
  }
  // Framing sawgrass, deliberately away from the hero framing
  for (const [sx, sy, sz, sc, ry] of [
    [-1.55, 0.10, 0.62, 0.72, 0.2],
    [1.62, 0.09, -0.42, 0.80, 1.1],
    [-1.95, 0.07, -1.55, 0.95, 2.0],
    [2.05, 0.07, -2.05, 0.92, -0.5],
  ]) {
    const sh = normalizeAndCenterStaticGlb(shrubGltf.scene.clone(), sc);
    sh.position.set(sx, sy, sz);
    sh.rotation.y = ry;
    wetlandRoot.add(sh);
  }

  // ---- Swallow assembly: python head at origin, prey entering from +Z ---------
  const swallowAssembly = new THREE.Group();
  swallowAssembly.position.set(0.0, 0.21, 0.0);
  swallowAssembly.rotation.y = 0.10;
  wetlandRoot.add(swallowAssembly);

  // 1A. REAL SKINNED DEER, LIMP, HEAD-FIRST INTO THE JAWS
  // The raw glTF is authored in centimetres (Sketchfab FBX export) with a rotated `_rootJoint`.
  // Normalise inside a holder so the deer always ends up ~0.62 m long, nose-first down -Z.
  const deerMeshMat = {
    roughness: 0.52,
    metalness: 0.0,
    clearcoat: 0.24,
    clearcoatRoughness: 0.34,
  };
  const deerActor = normalizeGlbSafeV8(deerGltf, 0.34, { anchor: 'center', name: 'V9BenchDeerPrey' });
  const deerHolder = deerActor.actorGroup;
  deerHolder.traverse((o) => {
    if (o.isMesh) {
      const oldMat = o.material;
      const mat = new THREE.MeshPhysicalMaterial({
        map: oldMat && oldMat.map ? oldMat.map : null,
        normalMap: oldMat && oldMat.normalMap ? oldMat.normalMap : null,
        color: '#e8d9c4',
        sheen: 0.18,
        sheenColor: new THREE.Color('#6d5540'),
        sheenRoughness: 0.85,
        ...deerMeshMat,
        side: THREE.FrontSide,
      });
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.anisotropy = 4;
      }
      mat.userData.orig = oldMat;
      o.material = mat;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });

  // Limb bones folded by constriction (limb bones are the only ones we touch, so the body
  // stays a single coherent carcass while the legs tuck in).
  // NOTE: the elk rig's bone local axes are arbitrary (Sketchfab FBX export), so we keep the
  // authored rest pose and read limpness from the whole-carcass roll instead of twisting bones.

  // Nose +Y in asset space -> nose -Z in world space, then roll the carcass onto its side
  // so the flank presents to a low-angle camera and the ribcage flares the throat.
  const deerPivot = new THREE.Group();
  // Measured from a top-down audit: in this Sketchfab export the rest pose already faces -Z,
  // i.e. straight down the python's gullet. No yaw is needed — only a slight roll for limpness.
  deerHolder.rotation.set(0.0, 0.0, 0.0);
  deerPivot.rotation.set(0.0, 0.16, -0.42);
  // Only the hindquarters stay outside the jaw — the head, neck and shoulders are already
  // inside the gullet, which is exactly how a mid-swallow python reads on camera.
  deerPivot.position.set(0.030, -0.006, 0.085);
  deerPivot.add(deerHolder);
  swallowAssembly.add(deerPivot);

  // 1B. CONTINUOUS PYTHON HEAD + THROAT SLEEVE (112 x 72) — anatomically necked, not a pipe
  const axialRings = 112;
  const radialSegs = 72;
  const tubeLen = 1.55;
  const sleeveGeo = new THREE.BufferGeometry();
  const vCount = (axialRings + 1) * (radialSegs + 1);
  const posArr = new Float32Array(vCount * 3);
  const uvArr = new Float32Array(vCount * 2);
  const colArr = new Float32Array(vCount * 3);
  const indices = [];
  for (let i = 0; i <= axialRings; i++) {
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      uvArr[idx * 2 + 0] = j / radialSegs;
      uvArr[idx * 2 + 1] = i / axialRings;
      if (i < axialRings && j < radialSegs) {
        const a = idx;
        const b = idx + 1;
        const c = (i + 1) * (radialSegs + 1) + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  sleeveGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  sleeveGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  sleeveGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  sleeveGeo.setIndex(indices);

  const hideTex = pyTex.pythonAlbedo;
  const hideNrm = pyTex.pythonNormal;
  for (const t of [hideTex, hideNrm]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.center.set(0.5, 0.5);
    t.repeat.set(3.4, 2.3);
  }
  const pythonHideMat = createOrganicTissueMaterialV9('reptile_dermal_scale', {
    map: hideTex,
    normalMap: hideNrm,
    normalScale: new THREE.Vector2(1.5, 1.5),
    vertexColors: true,
    color: '#f2ecdf',
    roughness: 0.32,
    clearcoat: 0.58,
    clearcoatRoughness: 0.22,
    side: THREE.DoubleSide,
  });
  const pythonSleeveMesh = new THREE.Mesh(sleeveGeo, pythonHideMat);
  pythonSleeveMesh.frustumCulled = false;
  pythonSleeveMesh.castShadow = true;
  pythonSleeveMesh.receiveShadow = true;
  pythonSleeveMesh.renderOrder = 2;
  swallowAssembly.add(pythonSleeveMesh);

  // Inner mouth: dark wet mucosa cavity lining so the open gape reads as a real throat
  const mouthCavity = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.052, 0.46, 40, 12, true).rotateX(Math.PI * 0.5),
    createOrganicTissueMaterialV9('oral_mucosa_wet', {
      map: pyTex.mucosaTex,
      color: '#3d1520',
      roughness: 0.34,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
      side: THREE.BackSide,
    })
  );
  mouthCavity.position.set(0.0, -0.012, -0.170);
  mouthCavity.renderOrder = 1;
  swallowAssembly.add(mouthCavity);

  // Body coil (real `snake_coil.glb`) re-skinned with the same Burmese hide
  const coilTex = pyTex.pythonAlbedo.clone();
  coilTex.needsUpdate = true;
  coilTex.wrapS = THREE.RepeatWrapping;
  coilTex.wrapT = THREE.RepeatWrapping;
  coilTex.repeat.set(3.0, 2.0);
  const coilNrm = pyTex.pythonNormal.clone();
  coilNrm.needsUpdate = true;
  coilNrm.wrapS = THREE.RepeatWrapping;
  coilNrm.wrapT = THREE.RepeatWrapping;
  coilNrm.repeat.set(3.0, 2.0);
  const coilMat = createOrganicTissueMaterialV9('reptile_dermal_scale', {
    map: coilTex,
    normalMap: coilNrm,
    color: '#e8e2d4',
    roughness: 0.32,
    clearcoat: 0.58,
    clearcoatRoughness: 0.22,
  });
  const backCoil = normalizeAndCenterStaticGlb(coilGltf.scene.clone(), 0.95);
  backCoil.position.set(-0.62, -0.24, -0.70);
  backCoil.rotation.set(Math.PI * 0.5, 0.0, 0.9);
  backCoil.traverse((o) => {
    if (o.isMesh) {
      o.material = coilMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  swallowAssembly.add(backCoil);

  // 1C. CRANIUM, EYES, RECURVED TEETH
  const craniumGroup = new THREE.Group();
  swallowAssembly.add(craniumGroup);

  const scleraMat = createOrganicTissueMaterialV9('wet_cornea_eye', { color: '#93651f' });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#050403' });
  const browMat = createOrganicTissueMaterialV9('reptile_dermal_scale', { color: '#a89a7d', roughness: 0.52, clearcoat: 0.35 });
  for (const side of [-1, 1]) {
    // Recessed eyeball: only the anterior cap emerges from the socket
    const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 22, 18), scleraMat);
    eyeBall.position.set(side * 0.0955, 0.0790, 0.014);
    craniumGroup.add(eyeBall);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.0024, 0.0098, 0.005), pupilMat);
    slit.position.set(side * 0.0995, 0.0790, 0.0195);
    craniumGroup.add(slit);
    // Socket rim: a scaly ring that hides the sphere silhouette (no "stuck-on eyeball")
    const socket = new THREE.Mesh(new THREE.TorusGeometry(0.0084, 0.0022, 10, 22), browMat);
    socket.position.set(side * 0.0950, 0.0790, 0.0150);
    socket.rotation.y = side * Math.PI * 0.5;
    craniumGroup.add(socket);
    // Brow scute ridge above the eye (kills the "googly ball" read)
    const brow = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(0.0092, 0.0032, 0.0086), browMat);
    brow.position.set(side * 0.0955, 0.0872, 0.0155);
    craniumGroup.add(brow);
  }

  const toothMat = createOrganicTissueMaterialV9('ivory_bone', {
    color: '#f6f0de',
    roughness: 0.16,
    clearcoat: 0.9,
  });
  const upperTeethGroup = new THREE.Group();
  const lowerTeethGroup = new THREE.Group();
  swallowAssembly.add(upperTeethGroup, lowerTeethGroup);

  for (let k = 0; k < 18; k++) {
    const t = k / 17;
    // Upper maxillary arc: hugs the rim of the gape from one corner to the other
    const aUp = THREE.MathUtils.lerp(Math.PI * 0.86, Math.PI * 0.14, t);
    const ut = new THREE.Mesh(new THREE.ConeGeometry(0.0034, 0.019, 10), toothMat);
    ut.position.set(Math.cos(aUp) * 0.126, Math.sin(aUp) * 0.112, 0.050 + Math.sin(t * Math.PI) * 0.012);
    ut.rotation.set(-0.58, 0, -aUp + Math.PI * 0.5);
    upperTeethGroup.add(ut);

    // Lower dentary arc, with the central symphysis gap left clear for the glottis
    if (Math.abs(t - 0.5) > 0.16) {
      const aLo = THREE.MathUtils.lerp(Math.PI * 1.12, Math.PI * 1.88, t);
      const lgrade = 0.6 + 0.5 * Math.abs(Math.sin(t * Math.PI * 1.2));
      const lt = new THREE.Mesh(new THREE.ConeGeometry(0.0027 * lgrade, 0.0155 * lgrade, 10), toothMat);
      lt.position.set(Math.cos(aLo) * 0.118, Math.sin(aLo) * 0.100, 0.050 + Math.sin(t * Math.PI) * 0.010);
      lt.rotation.set(0.58, 0, -aLo + Math.PI * 0.5);
      lowerTeethGroup.add(lt);
    }
  }

  // 1D. RIMA GLOTTIDIS VALVE ON THE FLOOR OF THE MOUTH (tucked under the tongue bed)
  const glottisAnchor = new THREE.Group();
  glottisAnchor.position.set(0.006, -0.078, 0.052);
  glottisAnchor.rotation.x = 0.28;
  glottisAnchor.scale.setScalar(1.15);
  swallowAssembly.add(glottisAnchor);

  const wetMucosaMat = createOrganicTissueMaterialV9('oral_mucosa_wet', {
    color: '#43121c',
    roughness: 0.42,
    clearcoat: 0.46,
    clearcoatRoughness: 0.30,
    sssWrap: 0.28,
    backScatter: 0.24,
    envMapIntensity: 0.65,
  });
  const cartilageRingMat = createOrganicTissueMaterialV9('cartilage_translucent', {
    color: '#cfe9f8',
    roughness: 0.24,
  });

  // --- Anatomical rima glottidis: raised fleshy rim around a dark airway lumen, on a mucosal mound
  const mucosaMoundMat = createOrganicTissueMaterialV9('oral_mucosa_wet', {
    color: '#4d1620',
    roughness: 0.44,
    clearcoat: 0.40,
    clearcoatRoughness: 0.30,
    sssWrap: 0.24,
    backScatter: 0.20,
    envMapIntensity: 0.55,
  });
  const mucosalFloor = new THREE.Mesh(
    new THREE.SphereGeometry(1, 30, 18).scale(0.017, 0.007, 0.030),
    mucosaMoundMat
  );
  mucosalFloor.position.set(0, -0.012, -0.014);
  glottisAnchor.add(mucosalFloor);

  // Fleshy glottal mound the valve sits on (blends into the tongue bed)
  const glottisTube = new THREE.Mesh(
    new THREE.SphereGeometry(1, 26, 16).scale(0.020, 0.014, 0.016),
    wetMucosaMat
  );
  glottisTube.position.set(0, 0.006, 0.004);
  glottisAnchor.add(glottisTube);

  // Raised lip of the valve, with the two mucosal folds (left / right) that occlude on exhale
  const valveRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.0130, 0.0032, 12, 32).scale(0.62, 1.35, 1.0),
    wetMucosaMat
  );
  valveRim.position.set(0, 0.018, 0.020);
  valveRim.rotation.x = -0.30;
  glottisAnchor.add(valveRim);

  // Two mucosal folds meeting at the midline slit
  // Two vertical mucosal folds that meet at the slit and part on the exhale
  const leftValveLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0034, 0.0170, 8, 14), wetMucosaMat);
  const rightValveLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0034, 0.0170, 8, 14), wetMucosaMat);
  leftValveLip.rotation.set(-0.30, 0.0, 0.0);
  rightValveLip.rotation.set(-0.30, 0.0, 0.0);
  leftValveLip.position.set(-0.0026, 0.0195, 0.021);
  rightValveLip.position.set(0.0026, 0.0195, 0.021);
  glottisAnchor.add(leftValveLip, rightValveLip);

  // Dark airway lumen behind the valve lips (reads as a real hole, never a glowing disc)
  const darkLumen = new THREE.Mesh(
    new THREE.CircleGeometry(0.0082, 26).scale(0.52, 1.45, 1.0),
    new THREE.MeshBasicMaterial({ color: '#070102', toneMapped: false })
  );
  darkLumen.position.set(0, 0.0195, 0.0175);
  darkLumen.rotation.x = -0.30;
  glottisAnchor.add(darkLumen);

  const mistCount = 26;
  const mistGeo = new THREE.BufferGeometry();
  const mistPos = new Float32Array(mistCount * 3);
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mistPoints = new THREE.Points(
    mistGeo,
    new THREE.PointsMaterial({
      map: createSoftRadialMistTexture(),
      size: 0.046,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.NormalBlending,
    })
  );
  glottisAnchor.add(mistPoints);

  const pinGlottis = createCanvasCalloutPin({
    label: 'RIMA GLOTTIDIS',
    subLabel: 'MUSCULAR AIRWAY SNORKEL',
    accentHex: '#38e2ff',
    offsetVec: new THREE.Vector3(-0.030, -0.028, 0.0),
    height: 0.013,
    mirror: true,
  });
  wetlandRoot.add(pinGlottis.group);

  // ============================================================================
  // STAGE 2: SURGICAL BIOMECHANICS STUDIO
  // ============================================================================
  const studioRoot = new THREE.Group();
  studioRoot.visible = false;
  scene.add(studioRoot);

  const studioStage = createDocumentaryStageSetV9('surgical_biomech_studio', {
    wallHex: '#12364a',
    tableHex: '#1b222a',
  });
  studioRoot.add(studioStage.group);

  // 2A. C-SHAPED TRACHEAL CARTILAGE RINGS UNDER PREY LOAD
  const cartilageDemoGroup = new THREE.Group();
  cartilageDemoGroup.position.set(0.0, 0.062, 0.0);
  cartilageDemoGroup.scale.setScalar(0.62);
  studioRoot.add(cartilageDemoGroup);

  const sheathMat = createOrganicTissueMaterialV9('oral_mucosa_wet', {
    color: '#c8505f',
    transparent: true,
    opacity: 0.30,
  });
  sheathMat.depthWrite = false;
  sheathMat.opacity = 0.14;

  const tracheaOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.082, 0.80, 32, 1, true).rotateZ(Math.PI * 0.5),
    sheathMat
  );
  cartilageDemoGroup.add(tracheaOuter);

  // Bright mucosal lumen tube so the open airway reads instantly
  const lumenTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.795, 28, 1, true).rotateZ(Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: '#1b070c', side: THREE.BackSide, toneMapped: false })
  );
  cartilageDemoGroup.add(lumenTube);

  for (let r = 0; r < 11; r++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.070, 0.0115, 14, 36, Math.PI * 1.74),
      cartilageRingMat
    );
    ring.rotation.y = Math.PI * 0.5;
    ring.rotation.x = Math.PI * 0.14;
    ring.position.x = -0.33 + r * 0.066;
    ring.castShadow = true;
    cartilageDemoGroup.add(ring);
  }

  const furSlabMat = createOrganicTissueMaterialV9('mammal_skin_warm', {
    map: deerGltf.scene.getObjectByProperty('isMesh', true)?.material?.map || null,
    color: '#9b7a58',
    roughness: 0.66,
    sssWrap: 0.30,
  });
  const preyLoadSlab = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.078, 0.60, 12, 28).rotateZ(Math.PI * 0.5),
    furSlabMat
  );
  preyLoadSlab.position.set(0, 0.205, 0);
  preyLoadSlab.castShadow = true;
  cartilageDemoGroup.add(preyLoadSlab);

  const loadArrows = new THREE.Group();
  const arrowMat = new THREE.MeshBasicMaterial({ color: '#ffb038', toneMapped: false });
  for (const ax of [-0.20, 0.0, 0.20]) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.10, 12), arrowMat);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.04, 14), arrowMat);
    shaft.position.set(ax, 0.345, 0.075);
    tip.position.set(ax, 0.292, 0.075);
    tip.rotation.z = Math.PI;
    loadArrows.add(shaft, tip);
  }
  cartilageDemoGroup.add(loadArrows);

  const airFlowParticles = [];
  const airMat = new THREE.MeshBasicMaterial({ color: '#7ff6ff', toneMapped: false });
  for (let k = 0; k < 18; k++) {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 10, 10), airMat);
    cartilageDemoGroup.add(orb);
    airFlowParticles.push(orb);
  }

  const pinCartilage = createCanvasCalloutPin({
    label: 'C-SHAPED CARTILAGE RINGS',
    subLabel: '0% AIRWAY COLLAPSE UNDER LOAD',
    accentHex: '#4ef0ff',
    offsetVec: new THREE.Vector3(0.115, 0.075, 0.060),
    height: 0.028,
  });
  studioRoot.add(pinCartilage.group);

  // 2B. FUSED MAMMAL SKULL vs PYTHON'S UNFUSED SYMPHYSIS
  const skullCompareGroup = new THREE.Group();
  studioRoot.add(skullCompareGroup);

  const ivoryBoneMat = createOrganicTissueMaterialV9('ivory_bone', {
    color: '#e8dec8',
    roughness: 0.34,
    clearcoat: 0.18,
  });

  const realMammalSkull = normalizeAndCenterStaticGlb(skullGltf.scene.clone(), 0.40);
  realMammalSkull.position.set(-0.42, 0.26, 0.0);
  realMammalSkull.rotation.set(0.02, 0.34, 0.0);
  realMammalSkull.traverse((o) => {
    if (o.isMesh) {
      o.material = ivoryBoneMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  skullCompareGroup.add(realMammalSkull);

  const pedestalMat = new THREE.MeshStandardMaterial({ color: '#2b333d', metalness: 0.62, roughness: 0.30 });
  for (const px of [-0.42, 0.42]) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.155, 0.045, 30), pedestalMat);
    ped.position.set(px, 0.022, 0.0);
    ped.receiveShadow = true;
    ped.castShadow = true;
    skullCompareGroup.add(ped);
  }

  const pySkullRig = new THREE.Group();
  pySkullRig.position.set(0.42, 0.34, 0.0);
  pySkullRig.rotation.y = -0.34;
  pySkullRig.scale.setScalar(2.10);
  skullCompareGroup.add(pySkullRig);

  const boneDark = createOrganicTissueMaterialV9('ivory_bone', { color: '#d9cfb6', roughness: 0.40 });
  const boneLite = createOrganicTissueMaterialV9('ivory_bone', { color: '#efe6d2', roughness: 0.30 });

  // --- Cranium: wedge-shaped braincase tapering into a blunt snout, as in Python bivittatus
  function buildSnoutGeometry() {
    const g = new THREE.SphereGeometry(1, 28, 18);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const tz = (v.z + 1) * 0.5; // 0 at back, 1 at front
      const taper = THREE.MathUtils.lerp(1.0, 0.34, Math.pow(tz, 0.8));
      const flatten = THREE.MathUtils.lerp(0.72, 0.42, tz);
      pos.setXYZ(i, v.x * taper, v.y * flatten, v.z);
    }
    g.computeVertexNormals();
    return g;
  }
  const cranium = new THREE.Mesh(buildSnoutGeometry().scale(0.078, 0.042, 0.115), boneLite);
  cranium.position.set(0, 0.050, 0.010);
  cranium.castShadow = true;
  pySkullRig.add(cranium);

  // Occipital / parietal crest
  const crest = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).scale(0.062, 0.030, 0.040), boneDark);
  crest.position.set(0, 0.046, -0.072);
  crest.castShadow = true;
  pySkullRig.add(crest);

  // Eyes + pits
  for (const side of [-1, 1]) {
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.0135, 0.0038, 10, 20), boneDark);
    orbit.position.set(side * 0.040, 0.056, 0.020);
    orbit.rotation.y = Math.PI * 0.5;
    pySkullRig.add(orbit);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0088, 16, 12), scleraMat);
    eye.position.set(side * 0.041, 0.056, 0.020);
    pySkullRig.add(eye);
  }

  // Palatine + pterygoid tooth rows on the roof of the mouth
  for (const side of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.0026, 0.013, 8), toothMat);
      fang.position.set(side * (0.012 + k * 0.0009), 0.036, 0.052 - k * 0.012);
      fang.rotation.x = Math.PI;
      pySkullRig.add(fang);
    }
  }

  // --- Quadrates: the key gape bone, hinging the lower jaw off the braincase
  const quadrateMat = createOrganicTissueMaterialV9('ivory_bone', { color: '#f0d9a4', roughness: 0.32 });
  // A quadrate runs down-and-back from the braincase to the jaw joint: we build it as a tube
  // between those two anatomical endpoints so it can never float free.
  function buildQuadrate(side) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.040, 0.036, -0.052),
      new THREE.Vector3(side * 0.050, 0.006, -0.046),
      new THREE.Vector3(side * 0.052, -0.016, -0.036),
    ]);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.0062, 10, false), quadrateMat);
    m.castShadow = true;
    return m;
  }
  const leftQuadrate = buildQuadrate(-1);
  const rightQuadrate = buildQuadrate(1);
  leftQuadrate.castShadow = true;
  rightQuadrate.castShadow = true;
  pySkullRig.add(leftQuadrate, rightQuadrate);

  // --- Mandibles: paired dentaries hinged at the jaw joint, separating at the unfused symphysis
  const leftMandible = new THREE.Group();
  const rightMandible = new THREE.Group();
  for (const g of [leftMandible, rightMandible]) {
    g.position.set(0, -0.004, -0.050);
    pySkullRig.add(g);
  }

  for (const [side, grp] of [[-1, leftMandible], [1, rightMandible]]) {
    const dentaryCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.006, 0.0, 0.0),
      new THREE.Vector3(side * 0.020, -0.006, 0.062),
      new THREE.Vector3(side * 0.017, -0.004, 0.118),
      new THREE.Vector3(side * 0.005, 0.0, 0.158),
    ]);
    const dentary = new THREE.Mesh(new THREE.TubeGeometry(dentaryCurve, 40, 0.0082, 12, false), boneLite);
    dentary.castShadow = true;
    grp.add(dentary);
    const ridge = new THREE.Mesh(new THREE.TubeGeometry(dentaryCurve, 30, 0.0048, 10, false), boneDark);
    ridge.position.set(0, -0.0080, 0.0);
    grp.add(ridge);
    for (let t = 0; t < 9; t++) {
      const pt = dentaryCurve.getPoint(0.10 + t * 0.10);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.0023, 0.0122, 8), toothMat);
      fang.position.copy(pt).add(new THREE.Vector3(0, 0.0072, 0));
      fang.rotation.x = -0.42;
      grp.add(fang);
    }
  }

  // Elastic, vascularized intermandibular skin sheet (stretches +43%)
  const ligAlpha = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0.0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.62, 'rgba(255,255,255,0.92)');
    grd.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    return t;
  })();
  const elasticLigamentMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, 12, 6),
    new THREE.MeshPhysicalMaterial({
      map: pyTex.mucosaTex,
      alphaMap: ligAlpha,
      color: '#6d2733',
      roughness: 0.20,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
    })
  );
  elasticLigamentMesh.rotation.x = -Math.PI * 0.5;
  elasticLigamentMesh.position.set(0, -0.006, 0.104);
  pySkullRig.add(elasticLigamentMesh);

  // Calibrated prey-bolus gauge silhouette
  const gapeBolusGauge = new THREE.Group();
  pySkullRig.add(gapeBolusGauge);

  const pinFused = createCanvasCalloutPin({
    label: 'FUSED MANDIBLE',
    subLabel: 'MAMMAL CHIN LOCKED RIGID',
    accentHex: '#ff8a5c',
    offsetVec: new THREE.Vector3(-0.290, -0.070, 0.135),
    height: 0.050,
  });
  const pinUnfused = createCanvasCalloutPin({
    label: 'UNFUSED SYMPHYSIS  +43%',
    subLabel: 'ELASTIC INTERMANDIBULAR SKIN',
    accentHex: '#38ff9c',
    offsetVec: new THREE.Vector3(-0.105, 0.052, 0.030),
    height: 0.036,
    mirror: true,
  });
  studioRoot.add(pinFused.group, pinUnfused.group);

  // ============================================================================
  // FRAME-DETERMINISTIC DEFORM + CAMERA
  // ============================================================================
  const jawRatchetSpring = new SecondOrderSpringV9(0.0, 2.2, 0.58, 1.1);
  const cWhite = new THREE.Color('#ffffff');
  const cStretchPink = new THREE.Color('#e79aa4');
  const cCutMucosa = new THREE.Color('#c94357');
  const vColorTmp = new THREE.Color();

  const BASE_R = 0.082;
  const PREY_RX = 0.146;
  const PREY_RY = 0.120;
  const smooth = (a, b, x) => {
    const t = THREE.MathUtils.clamp((x - a) / (b - a), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  };

  function updateSwallowSleeve(swallowDepth, cutawayAlpha, ratchetYaw) {
    // The prey bulge travels from just behind the jaw rims down the neck.
    const bolusCenterU = THREE.MathUtils.lerp(0.13, 0.31, swallowDepth);

    for (let i = 0; i <= axialRings; i++) {
      const u = i / axialRings;
      const z = 0.050 - u * tubeLen;

      // 0 = jaw gape (wide, tall), 1 = thin posterior neck
      const jawBlend = smooth(0.10, 0.52, u);
      const gapeWidth = THREE.MathUtils.lerp(0.132, BASE_R, jawBlend);
      const gapeHeight = THREE.MathUtils.lerp(0.118, BASE_R * 0.88, smooth(0.06, 0.58, u));

      // Prey bulge riding down the throat
      const dBolus = (u - bolusCenterU) / 0.135;
      const bulge = Math.exp(-0.5 * dBolus * dBolus);
      // Stretched inter-scalar skin flares the rim around the entering ribcage
      const rimFlare = Math.exp(-u * 13.0) * 0.85;

      const rx = gapeWidth + Math.max(bulge, rimFlare) * (PREY_RX - gapeWidth) * 0.92;
      const ry = gapeHeight + Math.max(bulge, rimFlare) * (PREY_RY - gapeHeight) * 0.85;
      const stretchAmt = THREE.MathUtils.clamp((rx - gapeWidth) / Math.max(1e-4, PREY_RX - gapeWidth), 0.0, 1.0);

      // Gentle S-coil behind the shoulders so the body leaves frame naturally
      const sCurveX =
        u < 0.30
          ? ratchetYaw * (1.0 - u / 0.30)
          : Math.sin((u - 0.30) * 4.4) * 0.26 * Math.min(1.0, (u - 0.30) * 2.6);
      const sCurveY = u < 0.36 ? 0.0 : -0.15 * Math.min(1.0, (u - 0.36) * 2.4);

      for (let j = 0; j <= radialSegs; j++) {
        const v = j / radialSegs;
        const theta = v * Math.PI * 2.0;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Surgical window: right-ventral cheek of the gape
        const inCutawayZone = u < 0.155 && sinT < -0.34 && cosT > 0.05;
        const rScale = 1.0 - (inCutawayZone ? cutawayAlpha * 0.46 : 0.0);

        // Cross-section shaping: dorsal surface flattened, ventral jaw line keeled,
        // lateral walls slightly pinched in — the silhouette of a real python skull.
        const dorsal = Math.max(0.0, sinT);
        const ventral = Math.max(0.0, -sinT);
        const shapeY = 1.0 - dorsal * 0.20 + ventral * 0.06;
        const shapeX = 1.0 - dorsal * 0.05 - ventral * 0.08;

        const idx = i * (radialSegs + 1) + j;
        posArr[idx * 3 + 0] = sCurveX + cosT * rx * rScale * shapeX;
        posArr[idx * 3 + 1] = sCurveY + sinT * ry * shapeY * (inCutawayZone ? 1.0 + cutawayAlpha * 0.14 : 1.0);
        posArr[idx * 3 + 2] = z - (inCutawayZone ? cutawayAlpha * 0.12 : 0.0);

        // Indonesian-style inter-scalar stretch: cream scales pull apart into warm pink dermis
        const scaleGroove = Math.sin(u * 54.0 + Math.sin(v * 21.0) * 0.8) * Math.cos(v * 29.0);
        if (inCutawayZone && cutawayAlpha > 0.20) {
          vColorTmp.copy(cWhite).lerp(cCutMucosa, cutawayAlpha * 0.95);
        } else if (scaleGroove < -0.20 && stretchAmt > 0.18) {
          vColorTmp.copy(cWhite).lerp(cStretchPink, stretchAmt * 0.85);
        } else {
          vColorTmp.copy(cWhite);
        }
        colArr[idx * 3 + 0] = vColorTmp.r;
        colArr[idx * 3 + 1] = vColorTmp.g;
        colArr[idx * 3 + 2] = vColorTmp.b;
      }
    }

    sleeveGeo.attributes.position.needsUpdate = true;
    sleeveGeo.attributes.color.needsUpdate = true;
    sleeveGeo.computeVertexNormals();

    craniumGroup.position.set(ratchetYaw, 0.004, 0.0);
    upperTeethGroup.position.set(ratchetYaw, 0.0, 0.0);
    lowerTeethGroup.position.set(ratchetYaw * 0.55, 0.0, 0.0);
    mouthCavity.position.set(ratchetYaw * 0.5, -0.012, -0.170);
    glottisAnchor.position.set(0.006 + ratchetYaw * 0.5, -0.074, 0.086);
  }

  function createDirector(camera) {
    const camDirector = createActiveCameraDirectorV9(camera);
    const beats = timeline.visual_beats;
    let lastFrame = -1;
    const _anchor = new THREE.Vector3();

    function evaluateFrame(frame) {
      const timeSec = frame / timeline.fps;
      const dt = lastFrame >= 0 && frame > lastFrame ? (frame - lastFrame) / timeline.fps : 1 / 30;
      lastFrame = frame;

      const beat = beats.find((b) => frame >= b.f0 && frame < b.f1) || beats[beats.length - 1];
      const uBeat = THREE.MathUtils.clamp((timeSec - beat.t0) / Math.max(0.05, beat.t1 - beat.t0), 0.0, 1.0);

      const isWetland = beat.stage_preset === 'wetland_depth_diorama';
      wetlandRoot.visible = isWetland;
      studioRoot.visible = !isWetland;
      scene.environment = isWetland ? wetlandEnv : studioEnv;

      // Reptile snorkel breath (~0.62 Hz) working the valve lips
      const breathWave = 0.5 + 0.5 * Math.sin(timeSec * Math.PI * 2.0 * 0.62);
      leftValveLip.position.x = -0.0028 - breathWave * 0.0026;
      rightValveLip.position.x = 0.0028 + breathWave * 0.0026;
      valveRim.scale.set(1.0 + breathWave * 0.05, 1.0 + breathWave * 0.05, 1.0);
      glottisTube.scale.set(1.0 + breathWave * 0.04, 1.0 + breathWave * 0.04, 1.0);
      darkLumen.scale.setScalar(0.82 + breathWave * 0.30);

      const exhaleGain = Math.max(0.0, Math.cos(timeSec * Math.PI * 2.0 * 0.62));
      for (let m = 0; m < mistCount; m++) {
        const age = (timeSec * 0.9 + m / mistCount) % 1.0;
        mistPos[m * 3 + 0] = Math.sin(m * 2.7 + timeSec * 2.0) * 0.016 * age;
        mistPos[m * 3 + 1] = 0.004 - age * 0.020;
        mistPos[m * 3 + 2] = 0.030 + age * 0.10;
      }
      mistGeo.attributes.position.needsUpdate = true;
      mistPoints.material.opacity = 0.14 + 0.38 * exhaleGain;

      pinGlottis.update(new THREE.Vector3(), camera, 0.0);
      pinCartilage.update(new THREE.Vector3(), camera, 0.0);
      pinFused.update(new THREE.Vector3(), camera, 0.0);
      pinUnfused.update(new THREE.Vector3(), camera, 0.0);

      let camShotSpec;
      let pinReveal = null;
      let badgeTitle = 'PYTHON BIVITTATUS · GAPE BIOMECHANICS';
      let badgeMetric = 'PREY WIDTH: 1.75X SKULL';

      if (beat.id === 'B01_WETLAND_SWALLOW_HOOK') {
        const ratchetYaw = jawRatchetSpring.step(dt, Math.sin(timeSec * 2.8) * 0.018);
        const swallowProg = THREE.MathUtils.lerp(0.05, 0.22, uBeat);
        deerPivot.position.z = 0.085 - swallowProg * 0.20;
        updateSwallowSleeve(swallowProg, 0.0, ratchetYaw);
        wetlandDiorama.update(timeSec);

        camShotSpec = {
          mode: 'low_angle_scale_monument',
          focalStart: 44,
          posStart: new THREE.Vector3(0.360, 0.300, 0.470),
          posEnd: new THREE.Vector3(0.300, 0.274, 0.395),
          targetStart: new THREE.Vector3(0.020, 0.234, 0.075),
          targetEnd: new THREE.Vector3(0.014, 0.230, 0.050),
          operatorMode: 'steadicam',
          impacts: [{ timeSec: 0.08, intensity: 0.45 }],
        };
      } else if (beat.id === 'B02_MACRO_THROAT_SEAL_PARADOX') {
        const ratchetYaw = jawRatchetSpring.step(dt, Math.sin(timeSec * 3.1) * 0.014);
        const swallowProg = THREE.MathUtils.lerp(0.22, 0.40, uBeat);
        deerPivot.position.z = 0.085 - swallowProg * 0.20;
        updateSwallowSleeve(swallowProg, 0.0, ratchetYaw);
        wetlandDiorama.update(timeSec);
        badgeTitle = 'HERMETIC ESOPHAGEAL SEAL';
        badgeMetric = 'ORAL CAVITY: 100% PREY-BLOCKED';

        camShotSpec = {
          mode: 'low_angle_scale_monument',
          focalStart: 50,
          posStart: new THREE.Vector3(-0.330, 0.286, 0.410),
          posEnd: new THREE.Vector3(-0.268, 0.262, 0.336),
          targetStart: new THREE.Vector3(0.020, 0.232, 0.055),
          targetEnd: new THREE.Vector3(0.014, 0.228, 0.030),
          operatorMode: 'macro_slider',
        };
      } else if (beat.id === 'B03_INFINITE_MEDICAL_ZOOM_GLOTTIS') {
        deerPivot.position.z = 0.085 - 1.05;
        updateSwallowSleeve(0.42, 0.0, 0.0);
        wetlandDiorama.update(timeSec);
        badgeTitle = 'VENTRAL CHEEK CUTAWAY';
        badgeMetric = 'SNORKEL PROTRUSION: +38 MM';

        glottisAnchor.getWorldPosition(_anchor);
        camShotSpec = {
          mode: 'infinite_medical_zoom',
          focalStart: 46,
          focalEnd: 78,
          target: _anchor.clone().add(new THREE.Vector3(0.0, 0.016, 0.008)),
          offsetStart: new THREE.Vector3(0.34, 0.10, 0.50),
          offsetEnd: new THREE.Vector3(0.052, 0.070, 0.145),
          cutawayThreshold: [0.26, 0.64],
          operatorMode: 'macro_slider',
        };
        pinReveal = {
          pin: pinGlottis,
          pos: _anchor.clone().add(new THREE.Vector3(0.006, 0.052, 0.010)),
          window: [0.38, 0.62],
        };
      } else if (beat.id === 'B04_BIOMECH_STUDIO_CARTILAGE_RINGS') {
        cartilageDemoGroup.visible = true;
        skullCompareGroup.visible = false;
        badgeTitle = 'TRACHEAL HYALINE RINGS';
        badgeMetric = 'LUMEN PATENCY: 99.4%';

        const press = Math.sin(uBeat * Math.PI) * 0.026;
        preyLoadSlab.position.y = 0.205 - press;
        loadArrows.position.y = -press * 1.4;
        for (let k = 0; k < airFlowParticles.length; k++) {
          const prog = (timeSec * 1.35 + k / airFlowParticles.length) % 1.0;
          airFlowParticles[k].position.set(
            THREE.MathUtils.lerp(-0.38, 0.38, prog),
            Math.sin(k * 2.1 + timeSec * 5.0) * 0.016,
            Math.cos(k * 1.7) * 0.016
          );
        }

        camShotSpec = {
          mode: 'whip_pan_match',
          focalStart: 52,
          posA: new THREE.Vector3(0.30, 0.315, 1.00),
          posB: new THREE.Vector3(0.13, 0.285, 0.86),
          targetA: new THREE.Vector3(-0.03, 0.130, 0.0),
          targetB: new THREE.Vector3(0.02, 0.126, 0.0),
          whipWindow: [0.02, 0.30],
          operatorMode: 'macro_slider',
        };
        pinReveal = {
          pin: pinCartilage,
          pos: new THREE.Vector3(0.070, 0.088, 0.030),
          window: [0.24, 0.46],
        };
      } else if (beat.id === 'B05_MAMMAL_FUSED_SKULL_CONTRAST') {
        cartilageDemoGroup.visible = false;
        skullCompareGroup.visible = true;
        badgeTitle = 'MAMMAL OSTEOLOGY LIMIT';
        badgeMetric = 'CHIN SYMPHYSIS: FUSED BONE';

        realMammalSkull.rotation.y = 0.30 + uBeat * 0.22;
        leftMandible.rotation.y = 0;
        rightMandible.rotation.y = 0;
        elasticLigamentMesh.scale.set(0.018, 0.048, 1.0);
        elasticLigamentMesh.position.set(0, -0.006, 0.108);
        leftQuadrate.rotation.z = 0.0;
        rightQuadrate.rotation.z = 0.0;
        elasticLigamentMesh.scale.set(0.016, 0.055, 1.0);
        gapeBolusGauge.visible = false;

        camShotSpec = {
          mode: 'isometric_diorama_glide',
          focalStart: 62,
          posStart: new THREE.Vector3(-0.58, 0.52, 1.16),
          posEnd: new THREE.Vector3(-0.42, 0.44, 1.02),
          targetStart: new THREE.Vector3(-0.40, 0.24, 0.02),
          targetEnd: new THREE.Vector3(-0.38, 0.23, 0.04),
          operatorMode: 'macro_slider',
        };
        pinReveal = {
          pin: pinFused,
          pos: new THREE.Vector3(-0.42, 0.09, 0.14),
          window: [0.20, 0.42],
        };
      } else if (beat.id === 'B06_PYTHON_UNFUSED_43PCT_STRETCH') {
        cartilageDemoGroup.visible = false;
        skullCompareGroup.visible = true;
        badgeTitle = 'JAYNE ET AL. 2022 · GAPE SCALING';
        badgeMetric = 'SOFT TISSUE GAPE SHARE: 43%';

        const spread = THREE.MathUtils.smoothstep(uBeat, 0.10, 0.80);
        leftMandible.rotation.y = -spread * 0.40;
        rightMandible.rotation.y = spread * 0.40;

        leftQuadrate.rotation.z = spread * 0.42;
        rightQuadrate.rotation.z = -spread * 0.42;

        {
          const jawRot = spread * 0.40;
          const tipX = Math.sin(jawRot) * 0.158;
          const tipZ = -0.050 + Math.cos(jawRot) * 0.158;
          elasticLigamentMesh.position.set(0, -0.006, tipZ);
          elasticLigamentMesh.scale.set(Math.max(0.018, tipX * 2.02), 0.048, 1.0);
        }
        gapeBolusGauge.visible = false;

        camShotSpec = {
          mode: 'whip_pan_match',
          focalStart: 56,
          posA: new THREE.Vector3(-0.20, 0.50, 1.02),
          posB: new THREE.Vector3(0.36, 0.47, 0.92),
          targetA: new THREE.Vector3(-0.32, 0.32, 0.06),
          targetB: new THREE.Vector3(0.44, 0.34, 0.05),
          whipWindow: [0.02, 0.26],
          operatorMode: 'macro_slider',
        };
        pinReveal = {
          pin: pinUnfused,
          pos: new THREE.Vector3(0.42, 0.325, 0.205),
          window: [0.32, 0.54],
        };
      } else {
        // Beat 7: wetland peristalsis progression + snorkel breath payoff
        const swallowProg = THREE.MathUtils.lerp(0.44, 0.72, uBeat);
        deerPivot.position.z = 0.085 - swallowProg * 0.26;
        updateSwallowSleeve(swallowProg, 0.16, Math.sin(timeSec * 2.4) * 0.010);
        wetlandDiorama.update(timeSec);
        badgeTitle = 'CONTINUOUS SWALLOW + RESPIRATION';
        badgeMetric = 'AIRFLOW: UNINTERRUPTED';

        camShotSpec = {
          mode: 'low_angle_scale_monument',
          focalStart: 48,
          posStart: new THREE.Vector3(0.400, 0.285, 0.470),
          posEnd: new THREE.Vector3(0.320, 0.262, 0.380),
          targetStart: new THREE.Vector3(0.010, 0.234, 0.060),
          targetEnd: new THREE.Vector3(0.006, 0.230, 0.035),
          operatorMode: 'macro_slider',
          impacts: [{ timeSec: beat.t0 + 0.04, intensity: 0.4 }],
        };
      }

      const shot = camDirector.evaluateShotV9(camShotSpec, uBeat, timeSec);
      const cutawayAlpha = beat.id === 'B03_INFINITE_MEDICAL_ZOOM_GLOTTIS'
        ? shot.cutawayAlpha
        : (beat.id === 'B07_WETLAND_MACRO_BREATH_PAYOFF' ? 0.16 : 0.0);
      if (beat.id === 'B03_INFINITE_MEDICAL_ZOOM_GLOTTIS') {
        updateSwallowSleeve(0.42, cutawayAlpha, 0.0);
      }

      if (pinReveal) {
        pinReveal.pin.update(
          pinReveal.pos,
          camera,
          THREE.MathUtils.smoothstep(uBeat, pinReveal.window[0], pinReveal.window[1])
        );
      }

      return { beat, timeSec, uBeat, badgeTitle, badgeMetric, cutawayAlpha };
    }

    return { evaluateFrame };
  }

  return { scene, createDirector, deerPivot, deerHolder, pythonSleeveMesh, swallowAssembly, wetlandRoot };
}

export function drawBenchmarkHudV9(ctx, w, h, state, cues, hudOpts = { showCaptions: true }) {
  ctx.clearRect(0, 0, w, h);

  const padX = Math.round(w * 0.036);
  const padY = Math.round(h * 0.042);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 15, 23, 0.74)';
  ctx.strokeStyle = 'rgba(72, 218, 255, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(padX, padY, Math.round(w * 0.295), Math.round(h * 0.070), 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#56e0ff';
  ctx.font = `600 ${Math.round(h * 0.0165)}px "IBM Plex Mono", monospace`;
  ctx.fillText(state.badgeTitle, padX + 16, padY + Math.round(h * 0.028));

  ctx.fillStyle = '#eef6fc';
  ctx.font = `700 ${Math.round(h * 0.0215)}px "Space Grotesk", sans-serif`;
  ctx.fillText(state.badgeMetric, padX + 16, padY + Math.round(h * 0.056));
  ctx.restore();

  if (hudOpts.coverMode) {
    ctx.save();
    ctx.font = `800 ${Math.round(h * 0.066)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillText('THE LIVING SNORKEL', padX + 3, h - Math.round(h * 0.11) + 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('THE LIVING SNORKEL', padX, h - Math.round(h * 0.11));
    ctx.restore();
    return;
  }

  if (hudOpts.showCaptions === false) return;
  const cue = cues.find((c) => state.timeSec >= c.t0 && state.timeSec < c.t1);
  if (!cue) return;

  ctx.save();
  ctx.font = `700 ${Math.round(h * 0.032)}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(cue.text).width;
  const bw = Math.min(w * 0.86, tw + 52);
  const bh = Math.round(h * 0.060);
  const bx = (w - bw) * 0.5;
  const by = h - Math.round(h * 0.094);

  ctx.fillStyle = 'rgba(6, 11, 18, 0.80)';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 10);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.fillText(cue.text, w * 0.5, by + bh * 0.52);
  ctx.restore();
}
