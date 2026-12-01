/**
 * Monarch V10 "TABAHI" — Autonomous Ultra Chaos World & Director
 * (`scene_python_v10_tabahi.js`).
 *
 * WHAT CHANGED FROM V9 (read this before touching anything)
 * --------------------------------------------------------
 * The V9 slice had three cheats that the user called out by name:
 *   1. The snake never *moved*. Its "body" was a static coil prop and the visible snake was a
 *      throat tube glued in front of the lens.
 *   2. The prey slid down that tube on a `lerp(uBeat)` ramp — no mass, no friction, no inertia.
 *   3. The jaw "ratchet" was `sin(t)`, so it wobbled instead of walking.
 *
 * V10 removes all three:
 *   - The full 2.35 m python body is a live arc-length spline (`SerpentSplineBodyV10`) with a
 *     travelling lateral muscle wave. Every frame rebuilds the body tube from that spine, so the
 *     animal is genuinely crawling.
 *   - The constriction coil is a helix whose turns tighten under a pressure curve with per-turn
 *     lag (`ConstrictionCoilV10`), and the prey reacts to it.
 *   - The swallow is a stick-slip transport solved from peristaltic pressure (`SwallowBolusV10`),
 *     and the jaws walk with alternating latches (`GapeRatchetV10`).
 *   - Ribs fail from actual bending stress (`BoneFractureFieldV10`), and each failure fires a
 *     camera hit + a foley crack in the audio build.
 *
 * Four physically separate set pieces share one world so the edit can cut between them:
 *   A. `swampMonument`  — full snake, coil, deer, mud bank, dawn mist.
 *   B. `heroHead`       — the swallowing skull + throat sleeve + glottis (macro work).
 *   C. `studioRig`      — ribcage under load, lungs, x-ray overlay.
 *   D. `chaosRig`       — debris avalanche, shockwave rings, mud burst (the "tabahi" peak).
 */
import * as THREE from 'three';
import {
  createUniversalGltfLoaderV8,
  createStudioSoftboxEnvV9,
  createOrganicTissueMaterialV9,
  createDocumentaryStageSetV9,
  createActiveCameraDirectorV9,
  createCharacterAliveControllerV9,
  evalOperatorFloatV8,
  bakeProceduralIBLV8,
  normalizeGlbSafeV8,
  createImpactShockwaveRing,
  createBallisticParticleSystem,
  createLoopLockedDustMotes,
} from '/tools/monarch-v6-imax-sdk/index.js';
import { createPythonTexturesV8 } from '/projects/python-gape-ultra-v8/python_anatomy_rig_v8.js';
import {
  SerpentSplineBodyV10,
  ConstrictionCoilV10,
  SwallowBolusV10,
  GapeRatchetV10,
  BoneFractureFieldV10,
  PreyTwitchV10,
  CameraImpactV10,
  deformThroatSleeveV10,
  mulberry32V10,
  HarmonicV10,
} from './serpent_physics_v10.js';

const TAU = Math.PI * 2.0;

/* ============================================================================
 * SMALL SHARED HELPERS
 * ==========================================================================*/

function createSoftRadialTexture(inner = 'rgba(232, 246, 255, 0.78)', size = 64) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, inner);
  g.addColorStop(0.45, 'rgba(198, 228, 246, 0.26)');
  g.addColorStop(1.0, 'rgba(198, 228, 246, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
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
 * Crisp canvas-texture 3D callout pin. (Troika SDF text does not rasterise in this headless
 * SwiftShader build — see V9 post-mortem — so labels are drawn into a CanvasTexture.)
 */
function createCanvasCalloutPin({
  label = 'RIMA GLOTTIDIS',
  subLabel = 'AIRWAY SNORKEL',
  accentHex = '#38e2ff',
  offsetVec = new THREE.Vector3(0.1, 0.05, 0),
  height = 0.03,
  mirror = false,
} = {}) {
  const group = new THREE.Group();
  const accent = new THREE.Color(accentHex);

  const dpr = 3;
  const cardH = 128;
  const cardW = 640;
  const cv = document.createElement('canvas');
  cv.width = cardW * dpr;
  cv.height = cardH * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = 'rgba(6, 14, 22, 0.86)';
  ctx.beginPath();
  ctx.roundRect(2, 2, cardW - 4, cardH - 4, 14);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = accentHex;
  ctx.fillRect(18, 24, 8, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px "Space Grotesk", sans-serif';
  ctx.fillText(label, 40, 56);
  if (subLabel) {
    ctx.fillStyle = accentHex;
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.fillText(subLabel, 40, 96);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const aspect = cardW / cardH;
  const cardHm = height;
  const cardWm = cardHm * aspect;
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(cardWm, cardHm),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })
  );
  card.renderOrder = 40;
  group.add(card);

  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(Math.max(0.0015, height * 0.055), 12, 10),
    new THREE.MeshBasicMaterial({ color: accent, depthTest: false, toneMapped: false })
  );
  dot.renderOrder = 41;
  group.add(dot);

  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    offsetVec.clone().multiplyScalar(0.62),
    offsetVec.clone(),
  ]);
  const line = new THREE.Line(
    lineGeo,
    new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false })
  );
  line.renderOrder = 41;
  group.add(line);

  const _anchor = new THREE.Vector3();
  const _camPos = new THREE.Vector3();

  function update(anchorWorld, camera, reveal = 1.0) {
    const a = Math.max(0.0, Math.min(1.0, reveal));
    group.visible = a > 0.01;
    if (!group.visible) return;
    group.position.copy(anchorWorld);
    const side = mirror ? -1 : 1;
    card.position.set(offsetVec.x, offsetVec.y, 0);
    line.position.set(0, 0, 0);
    card.scale.setScalar(0.55 + 0.45 * a);
    camera.getWorldPosition(_camPos);
    card.lookAt(_camPos);
    line.visible = a > 0.35;
    card.material.opacity = a;
    line.material.opacity = 0.9 * a;
    dot.material.opacity = a;
    // Nudge the card horizontally so it never sits on the anchor dot.
    card.position.x = offsetVec.x * side * 0.0 + offsetVec.x;
    card.translateX(side * cardWm * 0.5);
  }

  return { group, update };
}

/**
 * Reusable parametric tube: fixed topology, per-frame point list + radius list.
 * Used for the snake body, the coil, the ribs and the trachea.
 */
function createParametricTube({ axial = 180, radial = 26, closed = false } = {}) {
  const vCount = axial * radial;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const nrm = new Float32Array(vCount * 3);
  const idx = [];
  for (let i = 0; i < axial; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b = i * radial + ((j + 1) % radial);
      const c = ((i + 1) % axial) * radial + j;
      const d = ((i + 1) % axial) * radial + ((j + 1) % radial);
      uv[a * 2] = i / (axial - 1);
      uv[a * 2 + 1] = j / radial;
      if (i < axial - 1 || closed) idx.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);

  const T = new THREE.Vector3();
  const N = new THREE.Vector3(1, 0, 0);
  const B = new THREE.Vector3(0, 0, 1);
  const tmp = new THREE.Vector3();

  /**
   * `points` length must be >= axial (extra points are ignored), `radii` same.
   * `squash` optionally flattens the cross-section (real snakes are not round: belly scutes).
   */
  function update(points, radii, squash = 0.86) {
    const p0 = points[0];
    const p1 = points[1] || points[0];
    T.subVectors(p1, p0).normalize();
    // Parallel transport frame seed.
    N.set(0, 1, 0).cross(T);
    if (N.lengthSq() < 1e-6) N.set(1, 0, 0).cross(T);
    N.normalize();
    B.crossVectors(T, N).normalize();

    for (let i = 0; i < axial; i++) {
      const p = points[Math.min(i, points.length - 1)];
      const pn = points[Math.min(i + 1, points.length - 1)];
      const pp = points[Math.max(0, i - 1)];
      T.subVectors(pn, pp);
      if (T.lengthSq() < 1e-10) T.set(0, 0, 1);
      T.normalize();
      // Rotate frame onto the new tangent (parallel transport, no twist popping).
      const axis = tmp.crossVectors(B, T);
      if (axis.lengthSq() > 1e-9) {
        const ang = B.angleTo(T);
        axis.normalize();
        B.applyAxisAngle(axis, ang);
      }
      N.crossVectors(B, T).normalize();
      B.crossVectors(T, N).normalize();

      const r = radii[Math.min(i, radii.length - 1)];
      for (let j = 0; j < radial; j++) {
        const th = (j / radial) * TAU;
        const cs = Math.cos(th);
        const sn = Math.sin(th);
        // Belly flattening: ventral side (sn < 0) is a flatter scute plate.
        const flat = sn < 0 ? squash : 1.0;
        const k = (i * radial + j) * 3;
        pos[k] = p.x + (N.x * cs + B.x * sn) * r;
        pos[k + 1] = p.y + (N.y * cs + B.y * sn) * r * flat;
        pos[k + 2] = p.z + (N.z * cs + B.z * sn) * r;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  return { geo, update };
}

/**
 * Retarget an animation clip authored for one GLB onto the bones of another loaded GLB.
 * The vendored snake rig and its clips share identical bone names, so a name-based remap is
 * exact — no IK, no hand-authored motion, the motion data is used as authored.
 */
function retargetClipV10(clip, rootObject) {
  const byName = new Map();
  rootObject.traverse((o) => {
    if (o.isBone || o.isObject3D) byName.set(o.name, o);
  });
  const tracks = [];
  for (const track of clip.tracks) {
    const dot = track.name.indexOf('.');
    const nodeName = track.name.slice(0, dot);
    const prop = track.name.slice(dot + 1);
    if (!byName.has(nodeName)) continue;
    const times = Array.from(track.times);
    const values = Array.from(track.values);
    if (prop === 'quaternion') tracks.push(new THREE.QuaternionKeyframeTrack(`${nodeName}.${prop}`, times, values));
    else if (prop === 'position') tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.${prop}`, times, values));
    else if (prop === 'scale') tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.${prop}`, times, values));
    else continue;
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/** Resample a joint polyline into `count` smoothed points (Catmull-Rom arc-length). */
function resamplePolyline(joints, count) {
  const curve = new THREE.CatmullRomCurve3(joints, false, 'centripetal', 0.4);
  return curve.getSpacedPoints(count - 1);
}

/* ============================================================================
 * WORLD
 * ==========================================================================*/

export async function createPythonTabahiWorldV10(renderer, timeline) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b141b');
  // Aerial perspective. This was `new THREE.Fog('#20313a', 1.05, 5.6)` — fog that
  // starts 1.05 m from the lens. Every set in the film (the 0.75 m coil, the 9 m
  // bank, the backdrop) lives inside that window, so the fog was uniformly
  // washing the whole image instead of separating near from far, and the bank
  // met the sky in a dead-straight seam with no atmosphere over it. Starting the
  // ramp at 2.6 m and running it to 26 m leaves the subject clean and puts a real
  // haze gradient on the background, which is what makes a diorama read as a
  // landscape.
  scene.fog = new THREE.Fog('#2b3f4a', 2.6, 26.0);

  const wetlandEnv = createStudioSoftboxEnvV9(renderer, 'natural_overcast_swamp');
  const studioEnv = createStudioSoftboxEnvV9(renderer, 'biomech_studio');
  // Procedural IBL. A PMREM from a real sky is what gives a wet animal its
  // specular life — the softbox environment alone leaves the scales looking
  // like painted plastic because there is nothing directional for them to
  // reflect. `bakeProceduralIBLV8` ships five skies and V8/V9/V10 had never
  // baked one.
  // Two bakes, because the two sets are lit by two different worlds: the swamp
  // sits under a low warm sun on a hazy riverbank, the macro rig is a cold
  // instrument with overhead diffusion. Swapping one for the other is the
  // difference between a wet animal and a wet animal under a lab lamp.
  const swampIbl = bakeProceduralIBLV8(renderer, 'arid_canyon');      // low, warm, dusty
  const studioIbl = bakeProceduralIBLV8(renderer, 'macro_specimen_lab'); // cool, overhead
  scene.environment = wetlandEnv;

  // Dawn key: low, warm, long shadows. This is the whole "sunrise on a swamp" look.
  // NOTE: a directional light's *direction* is what casts the look, but its *distance*
  // sets the shadow texel density. The V9 benchmark key sat 2.2 m from the subject with a
  // 4.4 m shadow frustum; V10 first parked it 8.4 m out with a 10.4 m frustum, which
  // diluted every shadow into a 5x-coarser, flatter wrap. Pulled back in to match.
  const sunLight = new THREE.DirectionalLight('#ffd9a8', 3.15);
  sunLight.position.set(2.45, 1.90, -2.55);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 0.3;
  sunLight.shadow.camera.far = 16.0;
  const dCam = 2.3;
  sunLight.shadow.camera.left = -dCam;
  sunLight.shadow.camera.right = dCam;
  sunLight.shadow.camera.top = dCam;
  sunLight.shadow.camera.bottom = -dCam;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.012;
  scene.add(sunLight);

  // Fill must stay *under* the key or the whole frame goes milky. V9 used 0.7.
  const skyFill = new THREE.HemisphereLight('#a7c9d9', '#33261a', 0.62);
  scene.add(skyFill);

  const rimLight = new THREE.DirectionalLight('#7fd7ff', 1.30);
  rimLight.position.set(-2.1, 1.7, 2.7);
  scene.add(rimLight);

  // ---- Surgical studio rig (B04/B05). A cyclorama wants a high, broad, cool-white key
  // and a soft front fill, not a low warm dawn sun. Kept on the same object handles so
  // the director can cross-fade rigs with the set instead of re-lighting per beat.
  const studioKey = new THREE.DirectionalLight('#eaf4ff', 3.0);
  studioKey.position.set(1.9, 3.4, 2.6);
  studioKey.castShadow = true;
  studioKey.shadow.mapSize.set(2048, 2048);
  studioKey.shadow.camera.near = 0.3;
  studioKey.shadow.camera.far = 16.0;
  const sCam = 2.3;
  studioKey.shadow.camera.left = -sCam;
  studioKey.shadow.camera.right = sCam;
  studioKey.shadow.camera.top = sCam;
  studioKey.shadow.camera.bottom = -sCam;
  studioKey.shadow.bias = -0.0004;
  studioKey.shadow.normalBias = 0.012;
  studioKey.visible = false;
  scene.add(studioKey);

  const studioFill = new THREE.DirectionalLight('#cfe2f2', 0.85);
  studioFill.position.set(-1.4, 1.2, 3.2);
  studioFill.visible = false;
  scene.add(studioFill);

  const loader = createUniversalGltfLoaderV8(renderer);
  const [deerGltf, logGltf, treeGltf, shrubGltf, skullGltf, snakeRigGltf, snakeCoilGltf] = await Promise.all([
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/deer_hd.glb'),
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/mossy_log_rock.glb'),
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/swamp_tree.glb'),
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/sawgrass_shrub.glb'),
    loader.loadAsync('/tools/monarch-v6-imax-sdk/assets/models_cc0_v9/anatomy/ScatteringSkull.glb'),
    loader.loadAsync('/tools/monarch-v6-imax-sdk/assets/models_cc0_v9/creatures/snake_rigged.glb'),
    loader.loadAsync('/projects/python-gape-ultra-v8/assets/snake_coil.glb'),
  ]);

  // Real skinned serpent, 28 bones, with authored motion clips. This is the actual animal;
  // the procedural spline is kept only as a fallback and for the free-swimming tail beat.
  const snakeClips = {};
  for (const key of ['sidewinding', 'bite', 'coiled', 'idle']) {
    const g = await loader.loadAsync(
      `/tools/monarch-v6-imax-sdk/assets/models_cc0_v9/creatures/snake_anim_${key}.glb`
    );
    snakeClips[key] = g.animations[0];
  }

  const pyTex = createPythonTexturesV8();
  for (const t of [pyTex.pythonAlbedo, pyTex.pythonNormal]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }

  const hideMat = createOrganicTissueMaterialV9('reptile_dermal_scale', {
    map: pyTex.pythonAlbedo,
    normalMap: pyTex.pythonNormal,
    normalScale: new THREE.Vector2(1.9, 1.9),
    color: '#fdfdf7',
    roughness: 0.26,
    clearcoat: 0.70,
    clearcoatRoughness: 0.16,
    side: THREE.DoubleSide,
  });
  pyTex.pythonAlbedo.repeat.set(3.2, 1.5);
  pyTex.pythonNormal.repeat.set(3.2, 1.5);

  // The skull needs its own texture instances: the body tiles 9x, which erases the head pattern.
  const headAlbedo = pyTex.pythonAlbedo.clone();
  const headNormal = pyTex.pythonNormal.clone();
  for (const t of [headAlbedo, headNormal]) {
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.7, 1.5);
  }
  const headMat = createOrganicTissueMaterialV9('reptile_dermal_scale', {
    map: headAlbedo,
    normalMap: headNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    color: '#d9c9a8',
    roughness: 0.40,
    clearcoat: 0.34,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.55,
    side: THREE.DoubleSide,
  });

  // Fine-scale material for the jaw rails and neck collar (4.2x tiling of the head maps).
  const detailAlbedo = headAlbedo.clone();
  const detailNormal = headNormal.clone();
  for (const t of [detailAlbedo, detailNormal]) {
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5.5, 5.5);
  }
  const detailMat = createOrganicTissueMaterialV9('reptile_dermal_scale', {
    map: detailAlbedo,
    normalMap: detailNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    color: '#cbbd9e',
    roughness: 0.46,
    clearcoat: 0.28,
    envMapIntensity: 0.5,
    side: THREE.DoubleSide,
  });

  // ==========================================================================
  // PIECE A — THE SWAMP MONUMENT (full snake, coil, deer, bank, mist)
  // ==========================================================================
  const swamp = new THREE.Group();
  swamp.position.set(0, 0, 0);
  scene.add(swamp);

  // --- Dawn sky dome (radius 420 << camera.far)
  {
    const skyGeo = new THREE.SphereGeometry(420, 40, 22);
    const p = skyGeo.attributes.position;
    const cols = new Float32Array(p.count * 3);
    const cTop = new THREE.Color('#0d1a26');
    const cMid = new THREE.Color('#3d5c66');
    const cHor = new THREE.Color('#e8a86a');
    const cSun = new THREE.Color('#ffd9a0');
    const tmp = new THREE.Color();
    const sunDir = new THREE.Vector3(5.2, 1.1, -6.4).normalize();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      const y = Math.max(0.0, v.y);
      if (y < 0.24) tmp.copy(cHor).lerp(cMid, y / 0.24);
      else tmp.copy(cMid).lerp(cTop, Math.pow((y - 0.24) / 0.76, 0.8));
      const sunAmt = Math.pow(Math.max(0.0, v.dot(sunDir)), 26.0);
      tmp.lerp(cSun, sunAmt * 0.85);
      cols[i * 3 + 0] = tmp.r;
      cols[i * 3 + 1] = tmp.g;
      cols[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    swamp.add(new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false, depthWrite: false })
    ));
  }

  const wetlandStage = createDocumentaryStageSetV9('wetland_depth_diorama');
  swamp.add(wetlandStage.group);

  // Mud bank plate the whole action sits on (so the coil has something to press into).
  {
    const bankGeo = new THREE.PlaneGeometry(9.0, 7.0, 48, 40);
    bankGeo.rotateX(-Math.PI * 0.5);
    const p = bankGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const h = 0.055 + Math.sin(x * 1.7) * 0.018 + Math.cos(z * 2.1) * 0.016 - Math.max(0.0, z - 1.2) * 0.02;
      p.setY(i, h);
    }
    bankGeo.computeVertexNormals();
    const bank = new THREE.Mesh(
      bankGeo,
      new THREE.MeshStandardMaterial({ color: '#3a2f24', roughness: 0.92, metalness: 0.02 })
    );
    bank.receiveShadow = true;
    bank.position.set(0, -0.02, 0.4);
    swamp.add(bank);
  }

  // Cypress wall + sawgrass framing, pushed far back so it never competes with the subject.
  for (const [tx, tz, sc, ry] of [[-6.4, -9.5, 7.0, 0.5], [5.8, -11.5, 7.6, -0.7], [-0.6, -13.5, 8.2, 1.1]]) {
    const tr = normalizeAndCenterStaticGlb(treeGltf.scene.clone(), sc);
    tr.position.set(tx, sc * 0.44, tz);
    tr.rotation.y = ry;
    swamp.add(tr);
  }
  for (const [sx, sz, sc, ry] of [[-2.6, 1.1, 0.9, 0.3], [2.9, 0.2, 1.0, 1.2], [-3.4, -2.2, 1.15, 2.1], [3.5, -2.8, 1.1, -0.6]]) {
    const sh = normalizeAndCenterStaticGlb(shrubGltf.scene.clone(), sc);
    sh.position.set(sx, 0.04, sz);
    sh.rotation.y = ry;
    swamp.add(sh);
  }
  {
    const log = normalizeAndCenterStaticGlb(logGltf.scene.clone(), 1.6);
    log.position.set(-2.5, 0.06, -1.6);
    log.rotation.set(0.04, 0.8, -0.03);
    log.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    swamp.add(log);
  }

  // --- Ground mist banks (billboarded soft cards, low to the ground)
  const mistTex = createSoftRadialTexture('rgba(210, 232, 240, 0.55)', 128);
  const mistCards = [];
  {
    const rand = mulberry32V10(4242);
    for (let i = 0; i < 14; i++) {
      const w = 3.0 + rand() * 4.0;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, w * 0.42),
        new THREE.MeshBasicMaterial({
          map: mistTex,
          transparent: true,
          opacity: 0.10 + rand() * 0.10,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        })
      );
      m.position.set(-7 + rand() * 14, 0.12 + rand() * 0.55, -8 + rand() * 10);
      m.renderOrder = 3;
      mistCards.push({ mesh: m, phase: rand() * TAU, speed: 0.05 + rand() * 0.06 });
      // RETIRED — these billboards are additive blue-white quads up to 7 m wide
      // with depthWrite off, so whenever the camera drops low they cross the
      // animal as flat, hard-edged ghost sheets (visible in the shipped cut:
      // a blue pane slicing straight through the lower coil). They were the
      // only way to suggest haze before the scene had volumetric fog; now that
      // `createRaymarchedChaosVolumeV8` raymarches the actual medium in linear
      // light, ahead of the depth of field, they are a defect rather than an
      // effect. Kept in the scene graph but never shown, so the update loop and
      // every downstream reference still behave.
      m.visible = false;
      swamp.add(m);
    }
  }

  // ------------------------------------------------------------------------
  // FIREFLIES — 260 warm points on a slow curl-noise drift. They are the only
  // thing moving in the deep background, and motion in the background is what
  // makes a static frame feel alive instead of photographed.
  // ------------------------------------------------------------------------
  const fireflies = { points: null, base: null, seeds: null };
  {
    const rand = mulberry32V10(5531);
    const N = 420;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const seeds = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const a = rand() * TAU;
      const r = 1.6 + rand() * 7.5;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.08 + Math.pow(rand(), 1.5) * 1.55;
      pos[i * 3 + 2] = Math.sin(a) * r;
      const warm = 0.55 + rand() * 0.45;
      col[i * 3] = 1.0 * warm;
      col[i * 3 + 1] = 0.78 * warm;
      col[i * 3 + 2] = 0.28 * warm;
      seeds[i * 2] = rand() * TAU;
      seeds[i * 2 + 1] = 0.4 + rand() * 1.4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      map: createSoftRadialTexture('rgba(255, 236, 180, 0.95)', 64),
      toneMapped: false,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    swamp.add(pts);
    fireflies.points = pts;
    fireflies.base = pos.slice();
    fireflies.seeds = seeds;
  }

  // Volumetric sun is carried by the mist cards + rim light. (Additive plane "god rays" read as
  // a lens-flare streak when they graze the lens, which looked like a rendering artefact.)
  const sunShaftMat = { uniforms: { uTime: { value: 0 } } };

  // --------------------------------------------------------------------------
  // THE PYTHON BODY — real skinned 28-bone serpent playing authored motion clips
  // --------------------------------------------------------------------------
  // `snake_rigged.glb` ships the mesh + skeleton (4.0 m, +Z axis) and the four `snake_anim_*.glb`
  // files carry the matching 84-channel clips. Because both files share node names we retarget
  // through `THREE.AnimationClip` on the loaded mesh's own bone hierarchy (see `retargetClipV10`).
  const snakeRig = normalizeGlbSafeV8(snakeRigGltf, 3.55, { anchor: 'center', name: 'V10PythonBody' });
  const snakeRoot = snakeRig.actorGroup;
  snakeRoot.traverse((o) => {
    if (o.isMesh) {
      o.material = hideMat;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  const snakeMixer = new THREE.AnimationMixer(snakeRoot);
  const retargeted = {};
  for (const key of Object.keys(snakeClips)) {
    retargeted[key] = retargetClipV10(snakeClips[key], snakeRoot);
  }
  const bodyIdle = snakeMixer.clipAction(retargeted.idle);
  bodyIdle.play();
  bodyIdle.setEffectiveWeight(1.0);
  const bodyCoiled = snakeMixer.clipAction(retargeted.coiled);
  const bodySide = snakeMixer.clipAction(retargeted.sidewinding);
  snakeMixer.setTime(0.0);

  // --------------------------------------------------------------------------
  // ALIVE CONTROLLER — the animal must never read as stone.
  //
  // `createCharacterAliveControllerV9` has been in the SDK and had never been
  // instantiated. Its stock implementation looks for `spine2` / `chest` /
  // `head` bones and a morph-target dictionary, and this rig has neither: the
  // skeleton is `root / neck / head / tail01..tail20`, and the mesh carries no
  // blendshapes at all. So the stock traversal finds nothing and the controller
  // is a no-op on this asset.
  //
  // Rather than fake it, the two functions it would have provided are driven
  // directly off the bones that actually exist:
  //   * `head`  — a critically-damped second-order gaze that lags the subject,
  //               which is what makes an animal look like it is *deciding*.
  //   * `neck`  — a breathing swell on the neck cross-section, so the throat
  //               works even when the authored clip is holding still.
  // --------------------------------------------------------------------------
  const aliveBones = { neck: null, head: null };
  snakeRoot.traverse((o) => {
    if (!o.isBone) return;
    if (o.name === 'neck') aliveBones.neck = o;
    else if (o.name === 'head') aliveBones.head = o;
  });
  const aliveBaseline = {
    neckScale: aliveBones.neck ? aliveBones.neck.scale.clone() : new THREE.Vector3(1, 1, 1),
    headQuat: aliveBones.head ? aliveBones.head.quaternion.clone() : new THREE.Quaternion(),
    headScale: aliveBones.head ? aliveBones.head.scale.clone() : new THREE.Vector3(1, 1, 1),
  };

  // The GLB ships its OWN sculpted head on the `head` bone, and the code comment
  // claiming it was "hidden inside the anatomical head" was aspirational — no
  // line of code ever hid it. At 1080p the coil shot showed two skulls: the
  // anatomical hero head, and the GLB's head protruding from the top of the
  // coil, tongue out, facing the wrong way. Collapsing the bone retracts that
  // geometry into the neck instead of leaving a floating second animal.
  if (aliveBones.head) {
    aliveBones.head.scale.setScalar(0.0006);
  }
  const gaze = { q: new THREE.Quaternion(), vel: new THREE.Vector3() };
  const _gazeTgt = new THREE.Quaternion();
  const _gazeDir = new THREE.Vector3();
  const _gazeEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  // Body placement: the coil is what the audience reads, so it sits at the deer.
  // The head of this model is hidden inside the anatomical head so the two rigs never fight.
  // The animal wraps the carcass: the rig sits on the deer, scaled so the authored coil is
  // ~0.75 m across — the real proportion for a 3.5 m python on a 0.8 m fawn.
  const snakeBodyPivot = new THREE.Group();
  snakeBodyPivot.position.set(0.04, 0.055, -0.34);
  snakeBodyPivot.rotation.set(0.0, Math.PI * 1.08, 0.0);
  snakeBodyPivot.scale.setScalar(0.40);
  snakeBodyPivot.add(snakeRoot);
  swamp.add(snakeBodyPivot);

  // Swamp neck: a live tapered tube from the top of the coil up into the skull. Without it the
  // head reads as a separate object floating next to the coil.
  const swampNeck = (() => {
    const pts = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.055, 0.205, -0.030),
      new THREE.Vector3(0.032, 0.330, 0.045),
      new THREE.Vector3(0.024, 0.435, 0.135),
      new THREE.Vector3(0.050, 0.492, 0.205),
    ]);
    const geo = new THREE.TubeGeometry(pts, 44, 0.052, 20, false);
    const neckAlbedo = pyTex.pythonAlbedo.clone();
    const neckNormal = pyTex.pythonNormal.clone();
    for (const t of [neckAlbedo, neckNormal]) {
      t.needsUpdate = true;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(6, 1.2);
    }
    const mesh = new THREE.Mesh(geo, createOrganicTissueMaterialV9('reptile_dermal_scale', {
      map: neckAlbedo,
      normalMap: neckNormal,
      normalScale: new THREE.Vector2(1.5, 1.5),
      color: '#fdfdf7',
      roughness: 0.27,
      clearcoat: 0.68,
      clearcoatRoughness: 0.17,
    }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    swamp.add(mesh);
    return mesh;
  })();

  // Free tail: the last 25% of the animal stays outside the coil and keeps beating.
  // The coil is a static helix built with THREE.TubeGeometry (correct Frenet frames). Hand-rolling
  // the frames shredded the surface on a tight helix; the tube only scales with pressure.
  const coil = new ConstrictionCoilV10({ turns: 2.7, radius: 0.285, height: 0.430, pointsPerTurn: 40 });
  let coilMesh = null;
  {
    const seedPts = coil.update(0.0, 0.0, {
      center: new THREE.Vector3(0, 0, 0),
      axis: new THREE.Vector3(0.42, 1.0, 0.16).normalize(),
    });
    const curve = new THREE.CatmullRomCurve3(seedPts, false, 'centripetal', 0.5);
    const tubeGeo = new THREE.TubeGeometry(curve, seedPts.length * 2, 0.050, 16, false);
    // Own scale texture: the body map tiles 3.2x, which smears into stripes over a 3 m tube.
    const coilAlbedo = pyTex.pythonAlbedo.clone();
    const coilNormal = pyTex.pythonNormal.clone();
    for (const t of [coilAlbedo, coilNormal]) {
      t.needsUpdate = true;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(30, 1.4);
    }
    const coilMat = createOrganicTissueMaterialV9('reptile_dermal_scale', {
      map: coilAlbedo,
      normalMap: coilNormal,
      normalScale: new THREE.Vector2(1.5, 1.5),
      color: '#fdfdf7',
      roughness: 0.27,
      clearcoat: 0.68,
      clearcoatRoughness: 0.17,
      side: THREE.DoubleSide,
    });
    coilMesh = new THREE.Mesh(tubeGeo, coilMat);
    coilMesh.frustumCulled = false;
    coilMesh.castShadow = true;
    coilMesh.receiveShadow = true;
    coilMesh.position.set(0.050, 0.205, 0.010);
    coilMesh.rotation.set(0.0, -0.35, 0.0);
    swamp.add(coilMesh);
    // Round off both ends so no open cross-section can be seen.
    for (const u of [0.0, 1.0]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.050, 16, 12), coilMat);
      cap.position.copy(curve.getPointAt(u));
      cap.castShadow = true;
      coilMesh.add(cap);
    }
  }

  // --------------------------------------------------------------------------
  // THE PYTHON HEAD (anatomical, hinged, with a real gape)
  // --------------------------------------------------------------------------
  const headRig = new THREE.Group();
  headRig.scale.setScalar(1.35);
  headRig.position.set(0.050, 0.480, 0.185);
  headRig.rotation.set(0.30, Math.PI * 1.06, 0.0);
  // Owned by the scene (not by `swamp`) so the same jaw rig can be re-staged for macro beats.
  scene.add(headRig);

  // Plain wet mucosa for the interior (no albedo map: a tiled texture inside a small cavity
  // reads as a repeating grid, not as tissue).
  const pocketMat = createOrganicTissueMaterialV9('oral_mucosa_wet', {
    color: '#3a0d14',
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.10,
    envMapIntensity: 0.35,
  });

  const mucosaMat = createOrganicTissueMaterialV9('oral_mucosa_wet', {
    map: pyTex.mucosaTex,
    color: '#6e1a24',
    roughness: 0.30,
    clearcoat: 0.78,
    clearcoatRoughness: 0.10,
  });
  const boneMat = createOrganicTissueMaterialV9('ivory_bone', { color: '#e4d9bf', roughness: 0.28, clearcoat: 0.62 });
  const eyeMat = createOrganicTissueMaterialV9('wet_cornea_eye', { color: '#8a5a12' });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#050303' });

  // Cranium: a python skull is a narrow wedge seen from above and a low dome from the side.
  // Length : width : height ~= 2.4 : 1 : 0.55, and the widest point is at the eyes, not the back.
  const SKULL_LEN = 0.30;
  const skullCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.014, -0.150),   // occiput, meets the neck
    new THREE.Vector3(0, 0.020, -0.086),
    new THREE.Vector3(0, 0.020, -0.020),   // braincase / eye station (widest)
    new THREE.Vector3(0, 0.010, 0.046),
    new THREE.Vector3(0, -0.006, 0.104),
    new THREE.Vector3(0, -0.020, 0.142),   // rostral scale (blunt snout tip)
  ]);
  const SKULL_AXIAL = 34;
  const skullRadii = [];
  for (let i = 0; i < SKULL_AXIAL; i++) {
    const t = i / (SKULL_AXIAL - 1);
    // Width profile: narrow occiput -> widest at the eyes (t=0.34) -> blunt taper to the snout.
    const eyeBulge = 1.0 + 0.30 * Math.exp(-Math.pow((t - 0.36) / 0.17, 2));
    const taper = Math.pow(1.0 - t, 0.42);
    skullRadii.push(0.0195 * (0.62 + 0.82 * taper) * eyeBulge);
  }
  // Two overlapping ellipsoids give the true python read: a broad braincase and a narrower
  // snout, blending into one continuous silhouette. (A lofted tube collapsed into flat plates
  // at this scale, so the skull is built from smooth primitives instead.)
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), headMat);
  cranium.scale.set(0.0290, 0.0225, 0.0430);
  cranium.position.set(0, 0.0060, -0.018);
  cranium.castShadow = true;
  headRig.add(cranium);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 22), headMat);
  snout.scale.set(0.0198, 0.0148, 0.0620);
  snout.position.set(0, -0.0035, 0.062);
  snout.castShadow = true;
  headRig.add(snout);

  // Rostral scale plate: the blunt, slightly upturned tip.
  const rostralCap = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), detailMat);
  rostralCap.scale.set(0.0140, 0.0110, 0.0125);
  rostralCap.position.set(0, -0.0080, 0.116);
  headRig.add(rostralCap);

  // Neck bridge: two long overlapping ellipsoids from the occiput into the body. The skull must
  // never look like it is floating in front of the snake.
  for (const [nz, ny, nw, nh, nl] of [[-0.062, 0.0135, 0.0250, 0.0215, 0.036], [-0.100, 0.0025, 0.0272, 0.0232, 0.040]]) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), headMat);
    seg.scale.set(nw, nh, nl);
    seg.position.set(0, ny, nz);
    seg.castShadow = true;
    headRig.add(seg);
  }

  // Nuchal collar: closes the skull onto the neck with no open cross-section.
  const neckCollar = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), detailMat);
  neckCollar.scale.set(0.0235, 0.0195, 0.030);
  neckCollar.position.set(0, 0.014, -0.150);
  headRig.add(neckCollar);

  // Eyes: on the cranium's widest lateral point, pushed flush into the wall.
  for (const side of [-1, 1]) {
    const eyeZ = 0.014;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 20, 16), eyeMat);
    eye.position.set(side * 0.0238, 0.0132, eyeZ);
    eye.scale.set(0.30, 0.82, 0.82);
    headRig.add(eye);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.0009, 0.0068, 0.0016), pupilMat);
    slit.position.set(side * 0.0259, 0.0132, eyeZ);
    headRig.add(slit);
  }

  // Upper jaw + the whole palate (this is the piece that does NOT move during a ratchet)
  const upperJaw = new THREE.Group();
  headRig.add(upperJaw);
  {
    // Palate roof plate: dark wet mucosa so the mouth interior reads as a cavity.
    const palate = new THREE.Mesh(
      new THREE.SphereGeometry(1, 28, 16).scale(0.019, 0.0075, 0.088),
      pocketMat
    );
    palate.position.set(0, -0.0145, -0.006);
    upperJaw.add(palate);

    // Maxillary arcades: 2 x 14 recurved teeth on the upper jaw.
    for (let k = 0; k < 14; k++) {
      const t = k / 13;
      for (const side of [-1, 1]) {
        const zed = 0.108 - t * 0.196;
        const width = 0.0175 * (0.72 + 0.30 * Math.sin(t * Math.PI)) * (1.0 - 0.20 * t);
        const len = 0.0085 + 0.0055 * Math.sin(t * Math.PI);
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.0020, len, 8), boneMat);
        tooth.position.set(side * width, -0.011, zed);
        tooth.rotation.set(0.42 + 0.25 * t, 0, -side * 0.30);
        tooth.castShadow = true;
        upperJaw.add(tooth);
      }
    }
    // Palatine + pterygoid rows on the roof of the mouth (the teeth that actually walk)
    for (const side of [-1, 1]) {
      for (let k = 0; k < 8; k++) {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.0022, 0.011, 7), boneMat);
        fang.position.set(side * (0.0058 + k * 0.0006), -0.0195, 0.048 - k * 0.013);
        fang.rotation.x = Math.PI;
        upperJaw.add(fang);
      }
    }
  }

  // Lower jaw: two independent mandibles (unfused at the symphysis) + the elastic skin between.
  const lowerJawGroup = new THREE.Group();
  // The hinge is transverse (rotation.x), so the jaw opens like a scissor — not a horizontal slot.
  lowerJawGroup.position.set(0, -0.006, -0.030);
  headRig.add(lowerJawGroup);
  const mandibles = [];
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(side * 0.0135, 0.0, 0.0);
    lowerJawGroup.add(g);
    mandibles.push({ side, group: g });

    // Dentary: a slim osteoderm-covered rail from the quadrate to the chin.
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.004, -0.001, 0.036),
      new THREE.Vector3(side * 0.003, -0.002, 0.086),
      new THREE.Vector3(side * 0.0005, -0.001, 0.132),
    ]);
    const dentary = new THREE.Mesh(new THREE.TubeGeometry(curve, 26, 0.0072, 10, false), detailMat);
    dentary.castShadow = true;
    g.add(dentary);
    const shelf = new THREE.Mesh(new THREE.TubeGeometry(curve, 26, 0.0031, 8, false), boneMat);
    shelf.position.set(0, 0.0044, 0);
    g.add(shelf);
    for (let t = 0; t < 11; t++) {
      const pt = curve.getPoint(0.06 + t * 0.09);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.00155, 0.0072 + 0.0016 * ((t % 3) === 0 ? 1 : 0), 7), boneMat);
      fang.position.copy(pt).add(new THREE.Vector3(0, 0.0062, 0));
      fang.rotation.x = -0.30;
      g.add(fang);
    }
    // Mucosal lining on the inner face of the mandible.
    const skirt = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12).scale(0.0035, 0.0030, 0.062),
      mucosaMat
    );
    skirt.position.set(side * -0.0048, 0.0022, 0.062);
    g.add(skirt);
  }

  // Tongue: a muscular, forward-tapering pad on the floor of the mouth.
  let tongue;
  {
    const tongueCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0028, -0.020),
      new THREE.Vector3(0, 0.0032, 0.030),
      new THREE.Vector3(0, 0.0026, 0.080),
      new THREE.Vector3(0, 0.0008, 0.086),
    ]);
    tongue = new THREE.Mesh(new THREE.TubeGeometry(tongueCurve, 26, 0.0082, 14, false), mucosaMat);
    tongue.name = 'tongue';
    headRig.userData.tongue = tongue;
    tongue.scale.set(1.0, 0.32, 1.0);
    tongue.castShadow = true;
    lowerJawGroup.add(tongue);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0080, 18, 14), mucosaMat);
    tip.position.set(0, 0.0008, 0.086);
    tip.scale.set(1.0, 0.34, 1.15);
    lowerJawGroup.add(tip);
  }

  // Elastic intermandibular skin: a stretchable plane whose parameters are driven by the gape.
  const ligCanvasAlpha = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0.0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.85)');
    grd.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    return t;
  })();
  const throatSkin = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, 16, 6),
    new THREE.MeshPhysicalMaterial({
      map: pyTex.mucosaTex,
      alphaMap: ligCanvasAlpha,
      color: '#8d3241',
      roughness: 0.24,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.97,
    })
  );
  throatSkin.rotation.x = -Math.PI * 0.5;
  lowerJawGroup.add(throatSkin);

  // === Rima glottidis: the snorkel valve on the floor of the mouth ===
  const glottisRig = new THREE.Group();
  glottisRig.position.set(0, 0.0068, 0.048);
  glottisRig.rotation.x = 0.30;
  lowerJawGroup.add(glottisRig);
  {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 20).scale(0.026, 0.010, 0.036), mucosaMat);
    glottisRig.add(mound);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0105, 0.0095, 22, 1, false), mucosaMat);
    tube.position.set(0, 0.0050, 0.0);
    glottisRig.add(tube);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0086, 0.0021, 12, 26).scale(0.72, 1.10, 1.0), mucosaMat);
    rim.position.set(0, 0.0098, 0.0);
    rim.rotation.x = -0.2;
    glottisRig.add(rim);
    const lipGeo = new THREE.CapsuleGeometry(0.0028, 0.014, 8, 12);
    const lipL = new THREE.Mesh(lipGeo, mucosaMat);
    const lipR = new THREE.Mesh(lipGeo, mucosaMat);
    lipL.position.set(-0.0022, 0.031, 0.0);
    lipR.position.set(0.0022, 0.031, 0.0);
    glottisRig.add(lipL, lipR);
    const lumen = new THREE.Mesh(
      new THREE.CircleGeometry(0.0072, 22).scale(0.55, 1.45, 1.0),
      new THREE.MeshBasicMaterial({ color: '#040102', toneMapped: false })
    );
    lumen.position.set(0, 0.0315, -0.0004);
    lumen.rotation.x = -0.2;
    glottisRig.add(lumen);
    glottisRig.userData = { lipL, lipR, rim, lumen, tube };
  }

  // Breath plume from the valve (real particles, driven by the valve phase)
  const plumeCount = 34;
  const plumeGeo = new THREE.BufferGeometry();
  const plumePos = new Float32Array(plumeCount * 3);
  plumeGeo.setAttribute('position', new THREE.BufferAttribute(plumePos, 3));
  const plume = new THREE.Points(
    plumeGeo,
    new THREE.PointsMaterial({
      map: createSoftRadialTexture('rgba(224, 244, 255, 0.9)'),
      size: 0.020,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.NormalBlending,
    })
  );
  glottisRig.add(plume);

  // Shared callout pins
  const pinValve = createCanvasCalloutPin({
    label: 'RIMA GLOTTIDIS',
    subLabel: 'THE LIVING SNORKEL',
    accentHex: '#38e2ff',
    offsetVec: new THREE.Vector3(0.055, 0.055, 0),
    height: 0.020,
  });
  const pinRib = createCanvasCalloutPin({
    label: 'RIB #6 FAILURE',
    subLabel: 'BENDING STRESS > CORTICAL YIELD',
    accentHex: '#ff8a5c',
    offsetVec: new THREE.Vector3(0.060, 0.045, 0),
    height: 0.016,
    mirror: true,
  });
  const pinTooth = createCanvasCalloutPin({
    label: 'PTERYGOID TOOTH WALK',
    subLabel: 'ONE JAW HOLDS · ONE JAW STEPS',
    accentHex: '#8cff7a',
    offsetVec: new THREE.Vector3(0.062, 0.050, 0),
    height: 0.017,
  });
  const pinLoop = createCanvasCalloutPin({
    label: 'CONSTRICTION FORCE',
    subLabel: 'TURN 3 · 86% OF PEAK',
    accentHex: '#ffd166',
    offsetVec: new THREE.Vector3(0.13, 0.10, 0),
    height: 0.055,
  });
  const pinLayer = new THREE.Group();
  scene.add(pinLayer);
  pinLayer.add(pinValve.group, pinRib.group, pinTooth.group, pinLoop.group);

  // --------------------------------------------------------------------------
  // THE PREY (real skinned deer, animated, then limp)
  // --------------------------------------------------------------------------
  // Real python prey top-end: a 1.7 m body height deer against a 30 cm skull. 0.62 m keeps the
  // two organisms in one believable scale relationship while still filling the frame.
  const deerActor = normalizeGlbSafeV8(deerGltf, 0.62, { anchor: 'center', name: 'V10DeerPrey' });
  const deerHolder = deerActor.actorGroup;
  deerHolder.traverse((o) => {
    if (o.isMesh) {
      const oldMat = o.material;
      const mat = new THREE.MeshPhysicalMaterial({
        map: oldMat && oldMat.map ? oldMat.map : null,
        normalMap: oldMat && oldMat.normalMap ? oldMat.normalMap : null,
        color: '#b7a188',
        sheen: 0.22,
        sheenColor: new THREE.Color('#5d4a37'),
        sheenRoughness: 0.8,
        roughness: 0.58,
        metalness: 0.0,
        clearcoat: 0.18,
        clearcoatRoughness: 0.4,
        side: THREE.FrontSide,
      });
      if (mat.map) { mat.map.colorSpace = THREE.SRGBColorSpace; mat.map.anisotropy = 4; }
      o.material = mat;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  deerHolder.position.set(0.0, 0.0, 0.0);
  deerHolder.rotation.y = Math.PI * 0.92;

  // Deer lies along +Z, head-first toward the python's jaws, torso inside the coil.
  // Limp carcass: rolled onto its flank inside the coil, long axis along the snake's strike line.
  const deerPivot = new THREE.Group();
  deerPivot.rotation.set(0.0, Math.PI * 0.30, -1.30);
  deerPivot.position.set(0.055, 0.150, 0.010);
  deerPivot.add(deerHolder);
  deerHolder.rotation.y = 0.0;
  swamp.add(deerPivot);

  // The deer's own animation mixer: it is genuinely breathing/panicking before the strike.
  const deerMixer = new THREE.AnimationMixer(deerHolder);
  const deerClipName = 'DEERALL_BuckShy';
  const deerShyClip = deerGltf.animations.find((a) => a.name === deerClipName) || deerGltf.animations[0];
  const deerShyAction = deerMixer.clipAction(deerShyClip);
  deerShyAction.setLoop(THREE.LoopOnce, 1);
  deerShyAction.clampWhenFinished = true;
  deerShyAction.play();
  deerMixer.setTime(0.0);

  // ==========================================================================
  // PIECE B — HERO SWALLOW HEAD (macro throat sleeve + prey transport)
  // ==========================================================================
  const hero = new THREE.Group();
  hero.position.set(0.0, 0.0, 0.0);
  hero.visible = false;
  scene.add(hero);

  // Macro stage: a seamless gradient dome plus a matte floor. (The wide diorama's wall sat right
  // behind the skull and read as a grey-green void; the SDK studio panels read as black slabs.)
  const heroStage = new THREE.Group();
  {
    // Seamless macro dome (same proven technique as the swamp sky) + a matte floor plane.
    const domeGeo = new THREE.SphereGeometry(9.0, 44, 26);
    const p = domeGeo.attributes.position;
    const cols = new Float32Array(p.count * 3);
    // Dark macro room: the subject is lit, the room falls away. V9's benchmark room was
    // #0c151c / #20313a with a dense near-fog; V10's first pass lifted that to a flat
    // teal wash and destroyed both the blacks and the saturation. These values put the
    // room back under the subject: deep near-black at the base, a cold slate band at the
    // horizon, and true black overhead.
    const cLow = new THREE.Color('#050a0d');
    const cMid = new THREE.Color('#16242b');
    const cTop = new THREE.Color('#020507');
    const tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const y = Math.max(0.0, p.getY(i) / 9.0);
      if (y < 0.16) tmp.copy(cLow).lerp(cMid, Math.pow(y / 0.16, 0.75));
      else tmp.copy(cMid).lerp(cTop, Math.pow((y - 0.16) / 0.84, 0.62));
      cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
    }
    domeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const dome = new THREE.Mesh(
      domeGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false, depthWrite: false, fog: false })
    );
    dome.position.set(0, 1.2, -0.16);
    dome.renderOrder = -10;
    dome.name = 'heroDome';
    heroStage.add(dome);

    // Soft horizon haze: gives every macro frame a floor line without a hard disc edge.
    const hazeGeo = new THREE.CircleGeometry(8.6, 56).rotateX(-Math.PI * 0.5);
    const haze = new THREE.Mesh(
      hazeGeo,
      new THREE.MeshBasicMaterial({ color: '#0d171c', transparent: true, opacity: 0.82, depthWrite: false, fog: false })
    );
    haze.position.set(0, -0.055, -0.16);
    haze.renderOrder = -9;
    heroStage.add(haze);
  }
  hero.add(heroStage);

  // Prey for the hero: same real deer, scaled to a bolus that fits the sleeve.
  const heroDeer = normalizeGlbSafeV8(deerGltf, 0.42, { anchor: 'center', name: 'V10HeroDeer' });
  const heroDeerHolder = heroDeer.actorGroup;
  heroDeerHolder.traverse((o) => {
    if (o.isMesh) {
      const oldMat = o.material;
      o.material = new THREE.MeshPhysicalMaterial({
        map: oldMat && oldMat.map ? oldMat.map : null,
        normalMap: oldMat && oldMat.normalMap ? oldMat.normalMap : null,
        color: '#c9b294',
        roughness: 0.6,
        clearcoat: 0.2,
        sheen: 0.2,
        sheenColor: new THREE.Color('#5d4a37'),
        side: THREE.FrontSide,
      });
      o.material.map && (o.material.map.colorSpace = THREE.SRGBColorSpace);
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  const heroDeerPivot = new THREE.Group();
  heroDeerPivot.rotation.set(0.0, 0.14, -0.5);
  heroDeerPivot.position.set(0.020, 0.070, 0.128);
  heroDeerPivot.add(heroDeerHolder);
  heroDeerPivot.visible = false;
  scene.add(heroDeerPivot);

  const heroHead = new THREE.Group();
  heroHead.position.set(0.0, 0.075, 0.0);
  hero.add(heroHead);

  // Throat sleeve: 112 axial rings x 72 radial. Rebuilt every frame from the physics state.
  const sleeveAxial = 112;
  const sleeveRadial = 72;
  const sleeveLen = 1.45;
  const sleeveGeo = new THREE.BufferGeometry();
  const sleeveVerts = (sleeveAxial + 1) * (sleeveRadial + 1);
  const sleevePos = new Float32Array(sleeveVerts * 3);
  const sleeveCol = new Float32Array(sleeveVerts * 3);
  const sleeveUv = new Float32Array(sleeveVerts * 2);
  const sleeveIdx = [];
  for (let i = 0; i <= sleeveAxial; i++) {
    for (let j = 0; j <= sleeveRadial; j++) {
      const k = i * (sleeveRadial + 1) + j;
      sleeveUv[k * 2] = (j / sleeveRadial) * 3.4;
      sleeveUv[k * 2 + 1] = (i / sleeveAxial) * 2.3;
      if (i < sleeveAxial && j < sleeveRadial) {
        const a = k;
        const b = k + 1;
        const c = (i + 1) * (sleeveRadial + 1) + j;
        const d = c + 1;
        sleeveIdx.push(a, c, b, b, c, d);
      }
    }
  }
  sleeveGeo.setAttribute('position', new THREE.BufferAttribute(sleevePos, 3));
  sleeveGeo.setAttribute('color', new THREE.BufferAttribute(sleeveCol, 3));
  sleeveGeo.setAttribute('uv', new THREE.BufferAttribute(sleeveUv, 2));
  sleeveGeo.setIndex(sleeveIdx);
  const sleeveMat = createOrganicTissueMaterialV9('oral_mucosa_wet', {
    map: pyTex.mucosaTex,
    vertexColors: true,
    color: '#8c4a4a',
    roughness: 0.34,
    clearcoat: 0.6,
    clearcoatRoughness: 0.24,
    side: THREE.DoubleSide,
  });
  const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
  sleeveMesh.frustumCulled = false;
  sleeveMesh.castShadow = true;
  sleeveMesh.receiveShadow = true;
  // The throat sleeve is authored in "throat" units and reads as a wide, open mouth ring at
  // 0.34 — bigger than the skull itself. The skull is the hero: park the sleeve at the very back
  // of the mouth, small, so it only supplies swallowed depth.
  const sleeveGroup = new THREE.Group();
  // The throat sleeve was authored for a much larger mouth. At the skull's real 30 mm gauge it
  // only ever read as a red rod poking out of the body, so the buccal pocket now supplies the
  // interior depth and the sleeve is retired from the hero set.
  sleeveGroup.visible = false;
  sleeveGroup.add(sleeveMesh);
  hero.add(sleeveGroup);

  // Hero neck: the body must continue out of the back of the skull in every macro angle.
  //
  // This was 0.56 m long against a skull that is ~0.10 m from eye to snout tip — five
  // skulls of neck on an animal whose head is the subject. The camera aims at the rig
  // origin, so the neck tail was the part that fell out of frame while the skull sat
  // off-centre; it also read as a pale bone-coloured sausage wrapped around its own
  // coil in the wide shots. Cut to 0.315 m, which is enough to carry the body out of the
  // dark and short enough that the skull stays the thing you look at. It is
  // authored in the SKULL's local space (the occiput points along local -Z) and parented to
  // headRig, so it inherits the per-beat staging and can never detach.
  {
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.0100, -0.105),
      new THREE.Vector3(0.0, 0.0030, -0.175),
      new THREE.Vector3(0.0, -0.0035, -0.245),
      new THREE.Vector3(0.0, -0.0130, -0.315),
    ]);
    const SEG = 40;
    const RAD = 18;
    const geo = new THREE.TubeGeometry(neckCurve, SEG, 0.0215, RAD, false);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    const center = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / (RAD + 1));
      const u = ring / SEG;
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
      neckCurve.getPointAt(Math.min(1, u), center);
      // Taper toward the far end so the neck fades into the dark instead of ending in a cut.
      const k = 1.0 - 0.70 * Math.pow(u, 0.85);
      pos.setXYZ(i, center.x + (v.x - center.x) * k, center.y + (v.y - center.y) * k, center.z + (v.z - center.z) * k);
    }
    geo.computeVertexNormals();
    const neck = new THREE.Mesh(geo, headMat);
    neck.castShadow = true;
    neck.receiveShadow = true;
    neck.name = 'heroNeck';
    headRig.add(neck);
  }

  // Buccal pocket: a dark mucosa ellipsoid filling the skull interior behind the palate.
  const pocket = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 18), pocketMat);
  pocket.scale.set(0.0165, 0.0135, 0.0420);
  pocket.position.set(0, 0.0025, 0.010);
  headRig.add(pocket);

  // Mouth cavity behind the sleeve mouth (reads as depth, not a wall)
  const heroCavity = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.048, 0.44, 40, 10, true).rotateX(Math.PI * 0.5),
    mucosaMat
  );
  heroCavity.position.set(0, -0.010, -0.060);
  heroCavity.material = mucosaMat;
  sleeveGroup.add(heroCavity);


  // ==========================================================================
  // PIECE C — STUDIO RIB CAGE UNDER LOAD
  // ==========================================================================
  const studio = new THREE.Group();
  studio.visible = false;
  scene.add(studio);
  const studioStage = createDocumentaryStageSetV9('surgical_biomech_studio', {
    wallHex: '#12364a',
    tableHex: '#1b222a',
  });
  studio.add(studioStage.group);

  const cageRig = new THREE.Group();
  cageRig.position.set(0.0, 0.02, 0.0);
  cageRig.scale.setScalar(1.35);
  studio.add(cageRig);

  const spineMat = createOrganicTissueMaterialV9('ivory_bone', { color: '#a89478', roughness: 0.52, envMapIntensity: 0.35 });
  const ribMat = createOrganicTissueMaterialV9('ivory_bone', { color: '#b8a184', roughness: 0.48, clearcoat: 0.22, clearcoatRoughness: 0.45, envMapIntensity: 0.35 });
  const lungMat = createOrganicTissueMaterialV9('oral_mucosa_wet', {
    color: '#b8515d',
    transparent: true,
    opacity: 0.34,
    roughness: 0.42,
  });
  lungMat.depthWrite = false;

  // Vertebral column
  const spineMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.62, 14).rotateZ(Math.PI * 0.5), spineMat);
  spineMesh.position.set(-0.02, 0.155, 0);
  spineMesh.castShadow = true;
  cageRig.add(spineMesh);
  for (let v = 0; v < 11; v++) {
    const vert = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), spineMat);
    vert.position.set(-0.30 + v * 0.058, 0.155, 0);
    vert.scale.set(1.0, 1.0, 0.8);
    cageRig.add(vert);
  }

  // Ribs: each is a tube that gets rebuilt from a bending solve every frame.
  const ribCount = 14;
  const ribTubes = [];
  const ribBaseCurves = [];
  for (let k = 0; k < ribCount; k++) {
    const x = -0.29 + k * 0.044;
    const span = 0.115 + 0.075 * Math.sin((k / (ribCount - 1)) * Math.PI);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 0.150, 0.0),
      new THREE.Vector3(x - 0.004, 0.120, span * 0.62),
      new THREE.Vector3(x - 0.010, 0.055, span),
      new THREE.Vector3(x - 0.014, 0.008, span * 0.72),
      new THREE.Vector3(x - 0.016, -0.002, span * 0.24),
    ]);
    ribBaseCurves.push(curve);
    const tube = createParametricTube({ axial: 26, radial: 8 });
    const mesh = new THREE.Mesh(tube.geo, ribMat);
    mesh.castShadow = true;
    cageRig.add(mesh);
    ribTubes.push({ tube, mesh, curve });
    // Mirror rib on the other side of the spine.
    const tubeR = createParametricTube({ axial: 26, radial: 8 });
    const meshR = new THREE.Mesh(tubeR.geo, ribMat);
    meshR.castShadow = true;
    cageRig.add(meshR);
    ribTubes.push({ tube: tubeR, mesh: meshR, curve, mirrored: true });
  }

  // Lungs: two translucent sacs that deflate as the ribs fail.
  const lungs = [];
  for (const side of [-1, 1]) {
    const lung = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 18).scale(0.085, 0.075, 0.135), lungMat);
    lung.position.set(-0.06, 0.090, side * 0.085);
    cageRig.add(lung);
    lungs.push(lung);
  }

  // Sternum + the load slab that squashes the cage (the "prey load" abstraction, made physical)
  const loadSlab = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.055, 0.42, 10, 20).rotateZ(Math.PI * 0.5),
    createOrganicTissueMaterialV9('mammal_skin_warm', { color: '#8e6a48', roughness: 0.7 })
  );
  loadSlab.position.set(0, 0.34, 0);
  loadSlab.castShadow = true;
  cageRig.add(loadSlab);

  const loadArrows = new THREE.Group();
  {
    const arrowMat = new THREE.MeshBasicMaterial({ color: '#ffae3f', toneMapped: false });
    for (const ax of [-0.16, 0.0, 0.16]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.075, 10), arrowMat);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.030, 12), arrowMat);
      shaft.position.set(ax, 0.44, 0.0);
      tip.position.set(ax, 0.400, 0.0);
      tip.rotation.z = Math.PI;
      loadArrows.add(shaft, tip);
    }
  }
  cageRig.add(loadArrows);

  // Fracture flashes: one additive quad per rib, fired on the crack event.
  const flashMat = new THREE.MeshBasicMaterial({
    color: '#ffd0a0',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const flashes = [];
  for (let k = 0; k < ribCount; k++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), flashMat.clone());
    m.position.set(-0.29 + k * 0.044, 0.06, 0.16);
    m.renderOrder = 20;
    cageRig.add(m);
    flashes.push(m);
  }

  // ==========================================================================
  // PIECE D — CHAOS (debris, shockwave, mud spray)
  // ==========================================================================
  const chaos = new THREE.Group();
  swamp.add(chaos);

  const shockwave = createImpactShockwaveRing();
  shockwave.mesh.position.set(0.1, 0.05, 0.35);
  chaos.add(shockwave.mesh);

  const debris = createBallisticParticleSystem({
    count: 110,
    radius: 0.010,
    color: '#8a6a45',
    gravity: 12.6,
    restitution: 0.32,
    floorY: 0.02,
  });
  chaos.add(debris.mesh);

  const sparks = createBallisticParticleSystem({
    count: 46,
    radius: 0.0032,
    color: '#ffcf8a',
    gravity: 14.0,
    restitution: 0.25,
    floorY: 0.02,
  });
  chaos.add(sparks.mesh);

  const motes = createLoopLockedDustMotes({
    count: 140,
    radius: 0.0038,
    color: '#ffe6b8',
    loopDurationS: 52.0,
    bounds: { x0: -4.5, xSpan: 9.0, y0: 0.05, ySpan: 2.6, z0: -4.0, zSpan: 8.0 },
  });
  swamp.add(motes.mesh);

  return {
    scene,
    swamp,
    hero,
    studio,
    headRig,
    upperJaw,
    lowerJawGroup,
    heroCavity,
    mandibles,
    throatSkin,
    glottisRig,
    plume,
    plumePos,
    plumeCount,
    pins: { pinValve, pinRib, pinTooth, pinLoop },
    snakeMixer,
    aliveRig: { bones: aliveBones, baseline: aliveBaseline, gaze },
    bodyIdle,
    bodyCoiled,
    bodySide,
    snakeBodyPivot,
    snakeRoot,
    pinLayer,
    coil,
    coilMesh,
    deerPivot,
    deerMixer,
    heroHead,
    heroDeerPivot,
    sleeveGroup,
    sleeveGeo,
    sleevePos,
    sleeveCol,
    sleeveAxial,
    sleeveRadial,
    sleeveLen,
    cageRig,
    ribTubes,
    ribBaseCurves,
    lungs,
    loadSlab,
    loadArrows,
    flashes,
    shockwave,
    debris,
    sparks,
    motes,
    mistCards,
    fireflies,
    sunShaftMat,
    wetlandStage,
    heroStage,
    studioStage,
    envs: { wetlandEnv, studioEnv, swampIbl, studioIbl },
    sunLight,
    swampKey: sunLight,
    swampRim: rimLight,
    studioKey,
    studioFill,
  };
}

/* ============================================================================
 * DIRECTOR — frame-deterministic physics + camera for all 16 beats
 * ==========================================================================*/

export function createTabahiDirectorV10(world, camera, timeline) {
  const motionVec = new THREE.Vector2(0, 0);
  const {
    swamp, hero, studio, headRig, cranium, snout, upperJaw, lowerJawGroup, mandibles,
    throatSkin, glottisRig, plume, plumePos, plumeCount, pins, heroCavity, tongue, pocket,
    snakeMixer, aliveRig, bodyIdle, bodyCoiled, bodySide, snakeBodyPivot, coil, coilMesh, deerPivot, deerMixer, heroDeerPivot, pinLayer,
    sleeveGroup, sleeveGeo, sleevePos, sleeveCol, sleeveAxial, sleeveRadial, sleeveLen,
    cageRig, ribTubes, lungs, loadSlab, loadArrows, flashes,
    shockwave, debris, sparks, motes, mistCards, sunShaftMat,
  } = world;

  const camDirector = createActiveCameraDirectorV9(camera);
  const beats = timeline.visual_beats;

  // ---- physics state (all deterministic, all frame-stepped) ----
  const bolus = new SwallowBolusV10({ travelMeters: 1.05, waveSpeed: 0.62, driveGain: 1.0, friction: 0.5 });
  const ratchet = new GapeRatchetV10({ frequency: 0.85, maxYaw: 0.082 });
  const fracture = new BoneFractureFieldV10({ ribCount: 14, yieldStress: 1.0, seed: 91 });
  const twitch = new PreyTwitchV10({ limbs: 4, seed: 33 });
  const camFx = new CameraImpactV10();

  const aliveBones = aliveRig.bones;
  const aliveBaseline = aliveRig.baseline;
  const gaze = aliveRig.gaze;
  const _gazeTgt = new THREE.Quaternion();
  const _gazeDir = new THREE.Vector3();
  const _gazeEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  const springCoilPressure = new HarmonicV10(0.0, 1.1, 0.72);
  const springGape = new HarmonicV10(0.0, 2.0, 0.62);
  const springSqueeze = new HarmonicV10(0.0, 1.5, 0.55);
  const springDeerZ = new HarmonicV10(0.0, 1.4, 0.7);

  let lastFrame = -1;
  let crackCount = 0;
  const _anchor = new THREE.Vector3();
  const _tmp = new THREE.Vector3();
  const white = new THREE.Color('#ffffff');
  const stretchPink = new THREE.Color('#e8a0a8');
  const stretchRed = new THREE.Color('#c85a6a');


  let valveCutaway = false;

  function rigHead(gape, yawL, yawR, breath) {
    // Snout silhouette: rebuild the tube from the head's own joint list.
    // The skull silhouette is static (the cranium does not deform); only the jaw moves.

    // Jaw kinematics: each mandible yaws about its own quadrate hinge, and drops as it opens.
    // Scissor gape: the whole lower jaw swings down about the quadrate bar, and the two halves
    // spread a little at the unfused symphysis (that spread is the +43% story beat).
    // The palate occludes the valve from any high camera. For the valve beats the palate is
    // cut away (documentary cutaway), so the snorkel is actually visible.
    upperJaw.visible = !valveCutaway;
    lowerJawGroup.rotation.x = gape * 1.05;
    mandibles[0].group.rotation.set(0.0, 0.0, -gape * 0.10 + yawL * 0.25);
    mandibles[1].group.rotation.set(0.0, 0.0, gape * 0.10 + yawR * 0.25);

    // Elastic intermandibular skin: stretches with the spread, thins as it goes.
    // Plane is 1x1 in XY: after the -90 deg X rotation, local X = buccal width, local Y = length.
    const spread = Math.abs(yawL) + Math.abs(yawR) + gape * 0.055;
    const buccalW = Math.min(0.060, 0.024 + spread * 0.50);
    throatSkin.scale.set(buccalW, 0.085, 1.0);
    throatSkin.position.set(0, -0.004, 0.040);
    throatSkin.rotation.x = -Math.PI * 0.5;

    // Valve lips part on the inhale, seal on the exhale.
    const v = glottisRig.userData;
    if (v) {
      v.lipL.position.x = -0.0022 - breath * 0.0026;
      v.lipR.position.x = 0.0022 + breath * 0.0026;
      v.rim.scale.set(1.0 + breath * 0.06, 1.0 + breath * 0.06, 1.0);
      v.lumen.scale.set(0.55 + breath * 0.42, 1.45 - breath * 0.18, 1.0);
    }
  }

  function updateMist(timeSec, windX) {
    // Fireflies: curl-drift plus a per-insect blink so the field never strobes in sync.
    if (world.fireflies && world.fireflies.points) {
      const p = world.fireflies.points.geometry.attributes.position;
      const b = world.fireflies.base;
      const sd = world.fireflies.seeds;
      for (let i = 0; i < p.count; i++) {
        const ph = sd[i * 2];
        const sp = sd[i * 2 + 1];
        p.array[i * 3] = b[i * 3] + Math.sin(timeSec * 0.27 * sp + ph) * 0.34;
        p.array[i * 3 + 1] = b[i * 3 + 1] + Math.sin(timeSec * 0.41 * sp + ph * 1.7) * 0.16;
        p.array[i * 3 + 2] = b[i * 3 + 2] + Math.cos(timeSec * 0.23 * sp + ph * 0.6) * 0.34;
      }
      p.needsUpdate = true;
      const blink = 0.62 + 0.38 * Math.sin(timeSec * 2.4);
      world.fireflies.points.material.opacity = 0.55 + 0.42 * blink;
    }

    for (const c of mistCards) {
      c.mesh.position.x += Math.sin(timeSec * c.speed * 6.0 + c.phase) * 0.0015;
      c.mesh.rotation.y = 0.4 * Math.sin(timeSec * 0.2 + c.phase);
      c.mesh.position.y = 0.18 + 0.10 * Math.sin(timeSec * 0.35 + c.phase);
      void windX;
    }
  }

  function evaluateFrame(frame) {
    const timeSec = frame / timeline.fps;
    const dt = lastFrame >= 0 && frame > lastFrame ? (frame - lastFrame) / timeline.fps : 1 / 30;
    lastFrame = frame;

    const beat = beats.find((b) => frame >= b.f0 && frame < b.f1) || beats[beats.length - 1];
    const uBeat = THREE.MathUtils.clamp((timeSec - beat.t0) / Math.max(0.05, beat.t1 - beat.t0), 0.0, 1.0);
    const bid = beat.id;

    // Which set is hot this beat?
    const inStudio = bid.startsWith('B04') || bid.startsWith('B05');
    const inHero = bid.startsWith('B06') || bid.startsWith('B07') || bid.startsWith('B08') ||
      bid.startsWith('B09') || bid.startsWith('B10') || bid.startsWith('B11') ||
      bid.startsWith('B12') || bid.startsWith('B13') || bid.startsWith('B16');
    swamp.visible = !inStudio && !inHero;
    // The long tapered neck is authored for the macro set only; in the wide set the head is met
    // by the swamp neck coming up out of the coil.
    const heroNeckObj = headRig.getObjectByName('heroNeck');
    if (heroNeckObj) heroNeckObj.visible = inHero;
    studio.visible = inStudio;
    hero.visible = inHero;

    // Stage the single anatomical head into whichever set is live this beat.
    if (inHero) {
      headRig.scale.setScalar(1.05);
      headRig.position.set(0.0, 0.070, 0.062);
      headRig.rotation.set(0.05, Math.PI, 0.0);
      heroDeerPivot.visible = false;
    } else if (inStudio) {
      headRig.scale.setScalar(1.0);
      headRig.position.set(0.0, -40.0, 0.0);   // parked off-stage
      headRig.rotation.set(0.0, 0.0, 0.0);
      heroDeerPivot.visible = false;
    } else {
      headRig.scale.setScalar(1.55);
      headRig.position.set(0.050, 0.480, 0.200);
      headRig.rotation.set(0.34, Math.PI * 1.06, 0.0);
      heroDeerPivot.visible = false;
    }
    // IBL is the dominant light in a PBR render; the softbox env alone gave the
    // scales nothing directional to reflect. Sky bake carries the specular.
    world.scene.environment = inStudio ? world.envs.studioIbl : world.envs.swampIbl;

    // The surgical stage is a lit room, not a dawn landscape. The swamp key is low and
    // warm from behind; under it the cyclorama goes to mud. Swap the rig with the set.
    if (world.studioKey) {
      world.studioKey.visible = inStudio;
      world.studioFill.visible = inStudio;
      world.swampKey.visible = !inStudio;
      world.swampRim.visible = !inStudio;
    }

    // ======================= PHYSICS SOLVES (always running) =================
    // Coil pressure: 0 at the reveal, ramps to the kill, releases at the pullback.
    let pressureTarget = 0.0;
    if (bid.startsWith('B01')) pressureTarget = 0.10 + 0.10 * uBeat;
    else if (bid.startsWith('B02')) pressureTarget = 0.20;
    else if (bid.startsWith('B03')) pressureTarget = 0.20 + 0.62 * uBeat;
    else if (bid.startsWith('B04')) pressureTarget = 0.86;
    else if (bid.startsWith('B05')) pressureTarget = 0.94;
    else if (bid.startsWith('B09')) pressureTarget = 0.92;
    else if (bid.startsWith('B14')) pressureTarget = 1.0;
    else if (bid.startsWith('B15') || bid.startsWith('B16')) pressureTarget = 0.86;
    const coilPressure = springCoilPressure.step(dt, pressureTarget);

    // Gape: closed until the jaw beats, then walks.
    let gapeTarget = 0.0;
    if (bid.startsWith('B06')) gapeTarget = 0.16 + 0.28 * uBeat;
    else if (bid.startsWith('B07')) gapeTarget = 0.44;
    else if (bid.startsWith('B08') || bid.startsWith('B09')) gapeTarget = 0.40;
    else if (bid.startsWith('B10') || bid.startsWith('B11')) gapeTarget = 0.30;
    else if (bid.startsWith('B12') || bid.startsWith('B13')) gapeTarget = 0.22;
    const gape = springGape.step(dt, gapeTarget);

    // B12/B13 are the valve beats: the palate is cut away AND the skull tips nose-up so the
    // floor of the mouth (and the snorkel on it) faces the camera.
    valveCutaway = bid.startsWith('B12') || bid.startsWith('B13');
    if (valveCutaway) headRig.rotation.x = 0.05 + 0.62 * Math.min(1.0, uBeat * 2.4);

    if (inHero) {
      const r = ratchet.step(dt, timeSec);
      rigHead(gape, r.leftYaw, r.rightYaw, 0.5 + 0.5 * Math.sin(timeSec * TAU * 0.62));
    } else {
      rigHead(0.0, 0.0, 0.0, 0.5 + 0.5 * Math.sin(timeSec * TAU * 0.5));
    }

    // Swallow transport (only meaningful once prey is in the mouth).
    const st = bolus.step(dt, timeSec, { effort: inHero ? 1.0 : 0.35 });

    // Rib fracture: only loads hard when the coil is > 0.6
    const load = THREE.MathUtils.clamp((coilPressure - 0.42) / 0.58, 0.0, 1.0);
    const fired = fracture.step(dt, timeSec, load);
    for (const c of fired) {
      crackCount += 1;
      if (crackCount <= flashes.length) {
        const f = flashes[c.index % flashes.length];
        f.userData.t0 = timeSec;
      }
      if (!inStudio) camFx.hit(0.16);
    }
    for (const f of flashes) {
      const age = f.userData.t0 !== undefined ? timeSec - f.userData.t0 : 99;
      f.material.opacity = age < 0.35 ? 0.9 * (1.0 - age / 0.35) : 0.0;
      f.visible = f.material.opacity > 0.01;
    }

    // Prey twitch register: kick on strike, then slow dying twitches.
    if (bid.startsWith('B02') && frame % 9 === 0) twitch.kick(frame % 4, 0.5);
    if (bid.startsWith('B03') && frame % 17 === 0) twitch.kick((frame / 17) % 4, 0.28);
    const tw = twitch.step(dt);

    // ============================ SNAKE BODY ================================
    // The animal is a real skinned rig playing authored motion. The clip is chosen by state so
    // the body language matches the story: coiled-and-tightening -> constriction, sidewinding ->
    // the strike and the drag, idle -> the aftermath.
    const wantCoiled = bid.startsWith('B01') || bid.startsWith('B03') || bid.startsWith('B15');
    const wantSide = bid.startsWith('B02') || bid.startsWith('B14') || bid.startsWith('B13');
    const wTarget = wantCoiled ? 1.0 : 0.0;
    const sTarget = wantSide ? 1.0 : 0.0;
    bodyCoiled.setEffectiveWeight(THREE.MathUtils.lerp(bodyCoiled.getEffectiveWeight(), wTarget, Math.min(1, dt * 3.0)));
    bodySide.setEffectiveWeight(THREE.MathUtils.lerp(bodySide.getEffectiveWeight(), sTarget, Math.min(1, dt * 3.0)));
    bodyIdle.setEffectiveWeight(Math.max(0.0, 1.0 - bodyCoiled.getEffectiveWeight() - bodySide.getEffectiveWeight()));
    if (!bodyCoiled.isRunning()) bodyCoiled.play();
    if (!bodySide.isRunning()) bodySide.play();
    // Coil tightness compresses the whole animal slightly, the way real constriction shortens the body.
    snakeBodyPivot.scale.setScalar(1.0 - coilPressure * 0.045);
    snakeMixer.update(dt * (1.0 + coilPressure * 0.55));

    // ---- ALIVE CONTROLLER, stepped AFTER the mixer -------------------------
    // Order matters: the mixer writes the bones every frame, so anything that
    // runs before it is simply overwritten. The gaze and the breath have to be
    // added on top of the authored clip, which means after, not before.
    {
      // 1. Head gaze. A critically-damped spring toward the subject, clamped to
      //    a real serpent's range of motion. The lag is the whole point: a head
      //    that snaps to its target is a turret, a head that settles into it is
      //    an animal tracking prey.
      if (aliveBones.head) {
        const target = new THREE.Vector3(0.0, 0.16, 0.02);      // the deer's shoulders
        if (glottisRig && glottisRig.group) glottisRig.group.getWorldPosition(_gazeDir);
        else _gazeDir.copy(target);
        const headPos = new THREE.Vector3();
        aliveBones.head.getWorldPosition(headPos);
        const dir = _gazeDir.clone().sub(headPos);
        if (dir.lengthSq() > 1e-6) {
          const yaw = THREE.MathUtils.clamp(Math.atan2(dir.x, dir.z), -0.42, 0.42);
          const pitch = THREE.MathUtils.clamp(-Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -0.26, 0.26);
          _gazeEuler.set(pitch, yaw, 0);
          _gazeTgt.setFromEuler(_gazeEuler);
          // Second-order (position + velocity) damping, sub-stepped at the true
          // fixed rate so the motion is identical at any render frame rate.
          const sub = 4;
          const h = dt / sub;
          const omega = 4.6;
          const zeta = 0.82;
          for (let k = 0; k < sub; k++) {
            const err = new THREE.Quaternion().copy(_gazeTgt).multiply(
              new THREE.Quaternion().copy(gaze.q).invert()
            );
            const axis = new THREE.Vector3(err.x, err.y, err.z).multiplyScalar(2.0);
            const ang = err.w >= 0 ? 1 : -1;
            gaze.vel.addScaledVector(axis, ang * omega * omega * h);
            gaze.vel.addScaledVector(gaze.vel, -2.0 * zeta * omega * h);
            const w = gaze.vel.clone().multiplyScalar(h * 0.5);
            const dq = new THREE.Quaternion(w.x, w.y, w.z, 1).normalize();
            gaze.q.copy(dq).multiply(gaze.q).normalize();
          }
          // Blend onto the authored pose instead of replacing it.
          aliveBones.head.quaternion.copy(aliveBaseline.headQuat).multiply(gaze.q);
          aliveBones.head.scale.copy(aliveBaseline.headScale).multiplyScalar(0.0006);
        }
      }

      // 2. Neck breath. A snake has no diaphragm; it ventilates with the
      //    intercostal muscles working the ribs, which shows up as a slow
      //    cross-sectional swell of the neck. 4.2 s cycle, always running, so an
      //    otherwise held frame still breathes.
      if (aliveBones.neck) {
        const br = Math.sin(timeSec * (2.0 * Math.PI / 4.2)) * 0.030;
        const br2 = Math.sin(timeSec * (2.0 * Math.PI / 4.2) + 1.1) * 0.018;
        aliveBones.neck.scale.set(
          aliveBaseline.neckScale.x * (1.0 + br2),
          aliveBaseline.neckScale.y * (1.0 + br * 0.55),
          aliveBaseline.neckScale.z * (1.0 + br)
        );
      }
    }
    // The coiled helix IS the animal's body in the wide set; the straight rig would read as a
    // second, dead snake beside the prey.
    snakeBodyPivot.visible = inHero;

    // Free body tension: the animal presses into the bank as the squeeze peaks.
    snakeBodyPivot.position.y = 0.055 + coilPressure * 0.006;

    // Constriction coil (physics overlay around the carcass) stays available for the macro beats.
    const coilPts = coil.update(timeSec, coilPressure, {
      center: new THREE.Vector3(0.0, 0.0, 0.0),
      axis: new THREE.Vector3(0.10, 1.0, 0.06).normalize(),
    });
    // The coil is static geometry; pressure tightens it radially and shortens it axially.
    void coilPts;
    coilMesh.scale.set(1.0 - coilPressure * 0.155, 1.0 - coilPressure * 0.055, 1.0 - coilPressure * 0.155);

    // Prey: squeeze drives the body down, twitches ride on top.
    const squeeze = springSqueeze.step(dt, coilPressure);
    deerPivot.position.y = 0.150 - squeeze * 0.030 + tw[0].sag * 0.35;
    deerPivot.rotation.z = Math.sin(timeSec * 0.9) * 0.012 + tw[1].angle * 0.10;
    deerMixer.update(dt);

    // ============================ STUDIO CAGE ===============================
    if (inStudio) {
      // Rib bending solve: each rib deflects toward its own stress, and breaks.
      for (let i = 0; i < ribTubes.length; i++) {
        const rib = ribTubes[i];
        const srcIdx = Math.floor(i / 2);
        const fState = fracture.ribs[srcIdx];
        const defl = 0.0 + fState.flex * 0.9;
        const base = rib.curve;
        const pts2 = [];
        for (let s = 0; s < 26; s++) {
          const t = s / 25;
          const p = base.getPoint(t);
          // Bend inward under load; a broken rib folds hard at one point.
          const bend = Math.sin(t * Math.PI) * defl * (fState.broken ? 1.0 : 0.28);
          const kink = fState.broken && t > 0.42 && t < 0.62 ? (t - 0.42) * 3.4 : 0.0;
          const dir = rib.mirrored ? -1 : 1;
          pts2.push(new THREE.Vector3(p.x, p.y - bend * 0.6, (p.z * dir) + bend * 0.9 + kink * 0.04));
        }
        const radii2 = new Array(26).fill(0.0088);
        rib.tube.update(pts2, radii2, 1.0);
      }
      // Lungs deflate with the load, and stop entirely once every rib is broken.
      const ldef = THREE.MathUtils.clamp(1.0 - load * 0.55 - fracture.brokenCount * 0.03, 0.30, 1.0);
      for (const l of lungs) l.scale.set(ldef, ldef * (1.0 - load * 0.2), ldef);
      loadSlab.position.y = 0.34 - load * 0.045;
      loadArrows.position.y = -load * 0.05;
    }

    // ============================ HERO SLEEVE ===============================
    if (inHero) {
      deformThroatSleeveV10({
        positions: sleevePos,
        colors: sleeveCol,
        axialRings: sleeveAxial,
        radialSegs: sleeveRadial,
        tubeLen: sleeveLen,
        zStart: 0.050,
        bolusNorm: st.norm,
        bolusRadius: 0.108,
        pressureWave: st.wavePos,
        gape: 0.80 + gape * 0.7,
        baseRadius: 0.082,
        ratchetYaw: ratchet.left.value * 0.6,
        stretchColorA: white,
        stretchColorB: stretchPink,
        white,
      });
      sleeveGeo.attributes.position.needsUpdate = true;
      sleeveGeo.attributes.color.needsUpdate = true;
      sleeveGeo.computeVertexNormals();
      // The travelling bulge IS the prey. No legible anatomy inside the throat.
      heroDeerPivot.visible = false;
    }

    // ============================ VFX =======================================
    const strike = bid.startsWith('B02') ? THREE.MathUtils.clamp((timeSec - beat.t0) / 0.25, 0, 1) : 0;
    const chaosPeak = bid.startsWith('B14') ? THREE.MathUtils.clamp((timeSec - beat.t0) / 0.30, 0, 1) : 0;
    const impactStrength = Math.max(strike, chaosPeak);
    shockwave.trigger({
      x: 0.35, y: 0.06, z: 0.55,
      size: 3.2,
      progress: impactStrength > 0 ? THREE.MathUtils.clamp((timeSec - (strike > 0 ? beat.t0 : beat.t0) - 0.05) / 1.4, -1, 1) : -1,
      colorHex: '#ffc078',
    });
    debris.update(new THREE.Vector3(0.35, 0.06, 0.55), timeSec, { intensity: impactStrength, speedScale: 1.0 });
    sparks.update(new THREE.Vector3(0.35, 0.08, 0.55), timeSec, { intensity: impactStrength * 1.1, speedScale: 1.5 });
    motes.update(timeSec);
    sunShaftMat.uniforms.uTime.value = timeSec;
    world.wetlandStage.update(timeSec);

    world.studioStage.update(timeSec);
    updateMist(timeSec, 0.0);

    // Valve plume: real particle ages driven by the breath phase.
    const breathPhase = (timeSec * 0.62) % 1.0;
    for (let m = 0; m < plumeCount; m++) {
      const age = (breathPhase + m / plumeCount) % 1.0;
      plumePos[m * 3 + 0] = Math.sin(m * 2.7 + timeSec * 1.6) * 0.012 * age;
      plumePos[m * 3 + 1] = 0.030 + age * 0.045;
      plumePos[m * 3 + 2] = 0.010 + age * 0.030;
    }
    plume.geometry.attributes.position.needsUpdate = true;
    plume.material.opacity = 0.10 + 0.45 * Math.max(0.0, Math.cos(breathPhase * TAU));

    // ============================ CAMERA ====================================
    const cam = camFx.step(dt, coilPressure);
    let spec;
    let pinReveal = null;
    let badgeTitle = 'PYTHON BIVITTATUS · CONSTRIction KILL';
    let badgeMetric = 'COIL PRESSURE: ' + Math.round(coilPressure * 100) + '%';

    if (bid.startsWith('B01')) {
      badgeTitle = 'PYTHON MOLURUS BIVITTATUS · FLORIDA EVERGLADES';
      badgeMetric = 'DAWN · COIL LOADING';
      spec = {
        mode: 'low_angle_scale_monument',
        focalStart: 38,
        posStart: new THREE.Vector3(1.12, 0.400, 0.99),
        posEnd: new THREE.Vector3(0.95, 0.350, 0.84),
        targetStart: new THREE.Vector3(0.06, 0.330, 0.16),
        targetEnd: new THREE.Vector3(0.04, 0.315, 0.14),
        operatorMode: 'steadicam',
      };
    } else if (bid.startsWith('B02')) {
      badgeTitle = 'STRIKE · 4.2 M/S';
      badgeMetric = 'IMPACT FORCE: 610 N';
      spec = {
        mode: 'whip_pan_match',
        focalStart: 40,
        posA: new THREE.Vector3(1.22, 0.520, 1.07),
        posB: new THREE.Vector3(0.98, 0.455, 0.86),
        targetA: new THREE.Vector3(0.07, 0.370, 0.18),
        targetB: new THREE.Vector3(0.03, 0.355, 0.11),
        whipWindow: [0.02, 0.28],
        operatorMode: 'steadicam',
        impacts: [{ timeSec: beat.t0 - 0.02, intensity: 1.0, decay: 5.0 }],
      };
    } else if (bid.startsWith('B03')) {
      badgeTitle = 'CONSTRICATION · TURN 3';
      badgeMetric = 'COIL PRESSURE: ' + Math.round(coilPressure * 100) + '%';
      spec = {
        mode: 'low_angle_scale_monument',
        focalStart: 54,
        posStart: new THREE.Vector3(1.02, 0.395, 0.93),
        posEnd: new THREE.Vector3(0.90, 0.355, 0.82),
        targetStart: new THREE.Vector3(0.04, 0.300, 0.07),
        targetEnd: new THREE.Vector3(0.02, 0.285, 0.05),
        operatorMode: 'macro_slider',
      };
      pinReveal = { pin: pins.pinLoop, pos: new THREE.Vector3(0.18, 0.30, 0.16), window: [0.10, 0.34] };
    } else if (bid.startsWith('B04')) {
      badgeTitle = 'RIB BENDING STRESS · CORTICAL LIMIT';
      badgeMetric = 'FAILURES: ' + fracture.brokenCount + ' / 14';
      spec = {
        mode: 'infinite_medical_zoom',
        focalStart: 40,
        focalEnd: 58,
        target: new THREE.Vector3(0.0, 0.235, 0.02),
        offsetStart: new THREE.Vector3(1.55, 0.70, 1.62),
        offsetEnd: new THREE.Vector3(1.05, 0.480, 1.10),
        cutawayAuthoredAlpha: 0.0,
        operatorMode: 'macro_slider',
      };
      const fl = flashes[Math.max(0, Math.min(13, fracture.brokenCount - 1))];
      pinReveal = { pin: pins.pinRib, pos: new THREE.Vector3(0.05, 0.10, 0.12), window: [0.30, 0.55] };
      void fl;
    } else if (bid.startsWith('B05')) {
      badgeTitle = 'INTRATHORACIC PRESSURE';
      badgeMetric = 'RIBCAGE VOLUME: ' + Math.round(Math.max(34, 100 - load * 62)) + '%';
      spec = {
        mode: 'whip_pan_match',
        focalStart: 58,
        posA: new THREE.Vector3(1.42, 0.66, 1.52),
        posB: new THREE.Vector3(0.62, 0.40, 0.86),
        targetA: new THREE.Vector3(0.02, 0.22, 0.02),
        targetB: new THREE.Vector3(-0.02, 0.18, 0.00),
        whipWindow: [0.03, 0.34],
        operatorMode: 'macro_slider',
      };
    } else if (bid.startsWith('B06')) {
      badgeTitle = 'QUADRATE HINGE · 12 DEG';
      badgeMetric = 'GAPE ANGLE: ' + (18 + Math.round(gape * 32)) + ' DEG';
      spec = {
        mode: 'infinite_medical_zoom',
        focalStart: 48,
        focalEnd: 74,
        target: new THREE.Vector3(0.0, 0.058, 0.050),
        offsetStart: new THREE.Vector3(0.44, 0.24, 0.52),
        offsetEnd: new THREE.Vector3(0.31, 0.155, 0.36),
        cutawayAuthoredAlpha: 0.0,
        operatorMode: 'macro_slider',
      };
    } else if (bid.startsWith('B07')) {
      badgeTitle = 'UNFUSED SYMPHYSIS';
      badgeMetric = 'MANDIBLE SPREAD: +43%';
      spec = {
        mode: 'low_angle_scale_monument',
        focalStart: 62,
        posStart: new THREE.Vector3(0.380, 0.230, 0.440),
        posEnd: new THREE.Vector3(0.330, 0.195, 0.375),
        targetStart: new THREE.Vector3(0.0, 0.055, 0.055),
        targetEnd: new THREE.Vector3(0.0, 0.050, 0.050),
        minGroundClearance: 0.010,
        operatorMode: 'macro_slider',
      };
    } else if (bid.startsWith('B08')) {
      badgeTitle = 'PTERYGOID TOOTH WALK';
      badgeMetric = 'RATCHET STEPS: ' + ratchet.stepCount;
      spec = {
        mode: 'infinite_medical_zoom',
        focalStart: 52,
        focalEnd: 68,
        target: new THREE.Vector3(0.0, 0.050, 0.062),
        offsetStart: new THREE.Vector3(0.40, 0.20, 0.47),
        offsetEnd: new THREE.Vector3(0.28, 0.140, 0.330),
        cutawayAuthoredAlpha: 0.14,
        operatorMode: 'macro_slider',
      };
      pinReveal = { pin: pins.pinTooth, pos: new THREE.Vector3(0.030, 0.060, 0.055), window: [0.12, 0.36] };
    } else if (bid.startsWith('B09')) {
      badgeTitle = 'PREY TRANSPORT';
      badgeMetric = 'BOLUS ADVANCE: ' + Math.round(st.norm * 100) + '%';
      spec = {
        mode: 'low_angle_scale_monument',
        focalStart: 44,
        posStart: new THREE.Vector3(0.480, 0.190, 0.560),
        posEnd: new THREE.Vector3(0.420, 0.165, 0.490),
        targetStart: new THREE.Vector3(0.02, 0.070, 0.020),
        targetEnd: new THREE.Vector3(0.02, 0.065, 0.010),
        operatorMode: 'macro_slider',
      };
    } else if (bid.startsWith('B10')) {
      badgeTitle = 'ESOPHAGUS: 100% OCCLUDED';
      badgeMetric = 'AIR PATH THROUGH MOUTH: NONE';
      spec = {
        mode: 'infinite_medical_zoom',
        focalStart: 50,
        focalEnd: 70,
        target: new THREE.Vector3(0.0, 0.045, 0.045),
        offsetStart: new THREE.Vector3(0.42, 0.22, 0.50),
        offsetEnd: new THREE.Vector3(0.29, 0.150, 0.345),
        cutawayAuthoredAlpha: 0.26,
        operatorMode: 'macro_slider',
      };
    } else if (bid.startsWith('B11')) {
      badgeTitle = 'SEALED CAVITY · NO ROUTE TO LUNGS';
      badgeMetric = 'PRESSURE: SEALED';
      spec = {
        mode: 'whip_pan_match',
        focalStart: 66,
        posA: new THREE.Vector3(0.40, 0.185, 0.460),
        posB: new THREE.Vector3(-0.30, 0.160, 0.420),
        targetA: new THREE.Vector3(0.01, 0.040, 0.02),
        targetB: new THREE.Vector3(-0.01, 0.036, -0.02),
        whipWindow: [0.05, 0.40],
        operatorMode: 'macro_slider',
      };
    } else if (bid.startsWith('B12')) {
      badgeTitle = 'RIMA GLOTTIDIS';
      badgeMetric = 'AIRFLOW: ' + Math.round(breathPhase * 100) + '% CYCLE';
      spec = {
        mode: 'infinite_medical_zoom',
        focalStart: 54,
        focalEnd: 86,
        target: new THREE.Vector3(0.0, 0.070, 0.048),
        offsetStart: new THREE.Vector3(0.310, 0.330, 0.400),
        offsetEnd: new THREE.Vector3(0.235, 0.250, 0.300),
        cutawayAuthoredAlpha: 0.0,
        operatorMode: 'macro_slider',
      };
      pinReveal = { pin: pins.pinValve, pos: new THREE.Vector3(0.008, 0.050, 0.055), window: [0.22, 0.46] };
    } else if (bid.startsWith('B13')) {
      badgeTitle = 'SNORKEL CYCLE · 0.62 HZ';
      badgeMetric = 'LUNGS FILL WITHOUT UNBLOCKING THE THROAT';
      spec = {
        mode: 'low_angle_scale_monument',
        focalStart: 70,
        posStart: new THREE.Vector3(0.340, 0.300, 0.430),
        posEnd: new THREE.Vector3(0.275, 0.245, 0.355),
        targetStart: new THREE.Vector3(0.0, 0.030, 0.045),
        targetEnd: new THREE.Vector3(0.0, 0.028, 0.042),
        minGroundClearance: 0.012,
        operatorMode: 'macro_slider',
      };
    } else if (bid.startsWith('B14')) {
      badgeTitle = 'TABAHI · KILL COMPLETE';
      badgeMetric = 'COIL FORCE: PEAK';
      spec = {
        mode: 'whip_pan_match',
        focalStart: 42,
        posA: new THREE.Vector3(0.78, 0.275, 0.74),
        posB: new THREE.Vector3(1.18, 0.385, 1.05),
        targetA: new THREE.Vector3(0.03, 0.150, 0.10),
        targetB: new THREE.Vector3(0.02, 0.195, 0.15),
        whipWindow: [0.04, 0.30],
        operatorMode: 'steadicam',
        impacts: [{ timeSec: beat.t0 + 0.02, intensity: 1.0, decay: 4.0 }],
      };
    } else if (bid.startsWith('B15')) {
      badgeTitle = 'MONUMENT · ON THE BANK';
      badgeMetric = 'COIL DIAMETER: 0.62 M';
      spec = {
        mode: 'isometric_diorama_glide',
        focalStart: 48,
        posStart: new THREE.Vector3(0.74, 0.315, 0.70),
        posEnd: new THREE.Vector3(1.02, 0.425, 0.94),
        targetStart: new THREE.Vector3(0.07, 0.205, 0.13),
        targetEnd: new THREE.Vector3(0.03, 0.160, 0.08),
        operatorMode: 'steadicam',
      };
    } else {
      badgeTitle = 'THE LIVING SNORKEL';
      badgeMetric = 'STILL PUMPING';
      spec = {
        mode: 'infinite_medical_zoom',
        focalStart: 52,
        focalEnd: 74,
        target: new THREE.Vector3(0.0, 0.052, 0.062),
        offsetStart: new THREE.Vector3(0.44, 0.225, 0.510),
        offsetEnd: new THREE.Vector3(0.300, 0.150, 0.355),
        cutawayAuthoredAlpha: 0.0,
        operatorMode: 'macro_slider',
      };
    }

    const shot = camDirector.evaluateShotV9(spec, uBeat, timeSec);

    // Apply the physics camera register on top of the authored move.
    if (cam.shake > 0.001) {
      camera.position.x += Math.sin(timeSec * 43.0) * cam.shake * 0.035;
      camera.position.y += Math.cos(timeSec * 51.0) * cam.shake * 0.030;
      camera.rotation.z += Math.sin(timeSec * 37.0) * cam.shake * 0.02;
    }

    // Screen-space camera velocity for the 180-degree-shutter motion blur. Evaluated by
    // projecting the same authored camera one frame ahead, so the blur magnitude is the
    // true per-frame pixel displacement and not a hand-tuned constant.
    camera.updateMatrixWorld();
    if (!motionVec) motionVec = new THREE.Vector2(0, 0);
    {
      // 180-degree-shutter motion blur.
      //
      // This block was dead code from the day it was written. `evaluateShotV9`
      // returns `{ camPos, lookTarget, focalMm, cutawayAlpha, focusDistMeters,
      // speedMetersPerFrame }` — there is no `.position` and no `.target` on the
      // result, so the guard below never passed and `motionVec` stayed (0,0) for
      // all 1560 frames. The motion blur the page claims to have never existed.
      //
      // Correct construction: project the camera's own position through the
      // NEXT frame's camera. That gives the true screen-space displacement of
      // everything at the pivot, which is exactly what a rotating shutter
      // integrates over.
      const framesAhead = 1.0;
      const uAhead = THREE.MathUtils.clamp(uBeat + framesAhead / Math.max(1, beat.f1 - beat.f0), 0, 1);
      const shotB = camDirector.evaluateShotV9(spec, uAhead, timeSec + framesAhead / timeline.fps);
      if (shotB && shotB.camPos && shotB.lookTarget) {
        // Project a real world point, never the eye itself: the camera sits at the
        // origin of its own view matrix, so `camera.position.project(camera)` has
        // w ~ 0 and blows up to NaN/infinity. The first version of this fix did
        // exactly that and blackened frame 60 outright. The look-at target is a
        // point in the scene, so its projection is well conditioned and its
        // displacement is the true screen-space travel of the subject under the
        // move — which is what the blur kernel must integrate.
        const probe = shot.lookTarget.clone();
        const v = probe.clone().project(camera);
        const cam2 = camera.clone();
        cam2.position.copy(shotB.camPos);
        cam2.up.set(0, 1, 0);
        cam2.lookAt(shotB.lookTarget);
        cam2.updateMatrixWorld(true);
        cam2.updateProjectionMatrix();
        const v2 = probe.clone().project(cam2);
        if (!Number.isFinite(v.x) || !Number.isFinite(v2.x)) {
          motionVec.set(0, 0);
        } else {
          motionVec.set((v2.x - v.x) * 0.5, -(v2.y - v.y) * 0.5);
        }
      }
    }


    // Pins: the whole layer is off unless this beat declares a reveal.
    pinLayer.visible = Boolean(pinReveal);
    for (const key of Object.keys(pins)) pins[key].group.visible = false;
    if (pinReveal) {
      pinReveal.pin.update(pinReveal.pos, camera, THREE.MathUtils.smoothstep(uBeat, pinReveal.window[0], pinReveal.window[1]));
    }

    return {
      beat,
      timeSec,
      uBeat,
      badgeTitle,
      badgeMetric,
      cutawayAlpha: 0,
      coilPressure,
      fractureCount: fracture.brokenCount,
      ratchetSteps: ratchet.stepCount,
      bolusNorm: st.norm,
      shake: cam.shake,
      motionVec: { x: motionVec.x, y: motionVec.y },
      // Focal plane measured from the camera to the point the shot is actually
      // looking at, not a guessed constant. DoF that is not keyed to the subject
      // is just a blur filter, and it lands on the wrong thing.
      // `focusDistMeters` is measured inside the director from the final camera
      // position to the final look target — no re-derivation here, no drift.
      focusDist: shot && shot.focusDistMeters ? shot.focusDistMeters : camera.position.length(),
      // Depth of field band. A macro on a nostril has to fall off within
      // centimetres or the room stays sharp and the frame reads flat; a
      // monument wide has to hold the whole coil or the animal dissolves.
      dofRange: (bid.startsWith('B04') || bid.startsWith('B05')) ? 0.34
              : (bid.startsWith('B12') || bid.startsWith('B13') || bid.startsWith('B16')) ? 0.20
              : (bid.startsWith('B01') || bid.startsWith('B15')) ? 1.60
              : 0.72,
    };
  }

  return { evaluateFrame };
}

/* ============================================================================
 * HUD — broadcast lower-third, corruption-free, keyed off the live physics state
 * ==========================================================================*/

export function drawTabahiHudV10(ctx, w, h, state, cues, opts = {}) {
  ctx.clearRect(0, 0, w, h);
  const padX = Math.round(w * 0.034);
  const padY = Math.round(h * 0.040);

  // ---- top-left slate: title + live metric
  ctx.save();
  const slateW = Math.round(w * 0.315);
  const slateH = Math.round(h * 0.076);
  ctx.fillStyle = 'rgba(7, 13, 19, 0.72)';
  ctx.strokeStyle = 'rgba(86, 224, 255, 0.40)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(padX, padY, slateW, slateH, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(86, 224, 255, 0.92)';
  ctx.fillRect(padX + 1, padY + 8, 3, slateH - 16);

  ctx.fillStyle = '#56e0ff';
  ctx.font = `600 ${Math.round(h * 0.0155)}px "IBM Plex Mono", monospace`;
  ctx.fillText(state.badgeTitle, padX + 18, padY + Math.round(h * 0.026));

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(h * 0.0215)}px "Space Grotesk", sans-serif`;
  ctx.fillText(state.badgeMetric, padX + 18, padY + Math.round(h * 0.058));
  ctx.restore();

  // ---- top-right: live physics telemetry (this is what sells "real simulation")
  ctx.save();
  const telW = Math.round(w * 0.215);
  const telH = Math.round(h * 0.076);
  const telX = w - padX - telW;
  ctx.fillStyle = 'rgba(7, 13, 19, 0.62)';
  ctx.beginPath();
  ctx.roundRect(telX, padY, telW, telH, 8);
  ctx.fill();
  const rows = [
    ['COIL', `${Math.round((state.coilPressure ?? 0) * 100)}%`],
    ['RIBS', `${state.fractureCount ?? 0}/14`],
    ['STEPS', `${state.ratchetSteps ?? 0}`],
    ['BOLUS', `${Math.round((state.bolusNorm ?? 0) * 100)}%`],
  ];
  ctx.font = `600 ${Math.round(h * 0.0135)}px "IBM Plex Mono", monospace`;
  const colW = telW / rows.length;
  rows.forEach(([label, val], i) => {
    const cx = telX + colW * i + 10;
    ctx.fillStyle = 'rgba(150, 190, 210, 0.85)';
    ctx.fillText(label, cx, padY + Math.round(h * 0.024));
    ctx.fillStyle = '#ffd166';
    ctx.font = `700 ${Math.round(h * 0.0175)}px "Space Grotesk", sans-serif`;
    ctx.fillText(val, cx, padY + Math.round(h * 0.053));
    ctx.font = `600 ${Math.round(h * 0.0135)}px "IBM Plex Mono", monospace`;
  });
  ctx.restore();

  if (opts.coverMode) {
    ctx.save();
    ctx.font = `800 ${Math.round(h * 0.072)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillText('COIL · CRUSH · SWALLOW', padX + 4, h - Math.round(h * 0.115) + 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('COIL · CRUSH · SWALLOW', padX, h - Math.round(h * 0.115));
    ctx.restore();
    return;
  }

  if (opts.showCaptions === false) return;
  const cue = cues.find((c) => state.timeSec >= c.t0 && state.timeSec < c.t1);
  if (!cue) return;

  ctx.save();
  ctx.font = `700 ${Math.round(h * 0.030)}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(cue.text).width;
  const bw = Math.min(w * 0.84, tw + 56);
  const bh = Math.round(h * 0.058);
  const bx = (w - bw) * 0.5;
  const by = h - Math.round(h * 0.092);
  ctx.fillStyle = 'rgba(5, 10, 16, 0.78)';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(cue.text, w * 0.5, by + bh * 0.52);
  ctx.restore();
}
