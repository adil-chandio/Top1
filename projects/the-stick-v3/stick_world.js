// THE STICK — V3 3D world (market / clinic / dark) + shot camera table.
// Everything here is the same engine that will render the film: three r174,
// the shared V15 desi actor rig, the V3 render contract, physical materials.
import * as THREE from 'three';
import { loadV15PrestigeDesiActor, poseCharacterStandingIK } from '/tools/monarch-v6-imax-sdk/core/biomechanics_ik_garment_sdk.js';
import { createMicroDetailMaps, createContactShadow } from '/tools/monarch-v6-imax-sdk/core/photoreal_v3_sdk.js';

export const W = 1080;
export const H = 1920;
const RIG_URL = '/projects/log-kya-kahenge-godv2/assets_glb/actor_desi_rig_v15.glb';

const detail = createMicroDetailMaps({ seed: 11, repeat: 6, strength: 1.15 });

const mkMat = (opts) => new THREE.MeshPhysicalMaterial({
  roughnessMap: detail.roughnessMap,
  normalMap: detail.normalMap,
  normalScale: new THREE.Vector2(0.35, 0.35),
  aoMap: detail.aoMap,
  aoMapIntensity: 0.8,
  envMapIntensity: 1.0,
  ...opts,
});

const MAT = {
  wetStone: mkMat({ color: 0x0b0d10, roughness: 0.14, metalness: 0.0, clearcoat: 0.9, clearcoatRoughness: 0.12 }),
  stall: mkMat({ color: 0x14181c, roughness: 0.72, metalness: 0.0 }),
  clinicWall: mkMat({ color: 0xd9dde0, roughness: 0.68, metalness: 0.0 }),
  clinicFloor: mkMat({ color: 0xb9bec2, roughness: 0.42, metalness: 0.0, clearcoat: 0.35 }),
  cane: mkMat({ color: 0xf0f2f4, roughness: 0.34, metalness: 0.02, clearcoat: 0.65, clearcoatRoughness: 0.22, envMapIntensity: 1.35, normalScale: new THREE.Vector2(0.12, 0.12) }),
  caneHandle: mkMat({ color: 0x141618, roughness: 0.82, metalness: 0.05, normalScale: new THREE.Vector2(0.6, 0.6) }),
  caneTip: mkMat({ color: 0xd6d2ca, roughness: 0.66, metalness: 0.02, clearcoat: 0.3 }),
  chair: mkMat({ color: 0x2e3a33, roughness: 0.55, metalness: 0.0 }),
  bin: mkMat({ color: 0x22322b, roughness: 0.5, metalness: 0.25 }),
  cotton: mkMat({ color: 0xe9e6dd, roughness: 0.86, metalness: 0.0, sheen: 0.8, sheenColor: new THREE.Color(0xffffff) }),
};

function buildCane() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 1.02, 20), MAT.cane);
  shaft.position.y = 0.53;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.115, 18), MAT.caneHandle);
  handle.position.y = 1.09;
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0056, 0.0066, 0.020, 18), MAT.caneTip);
  tip.position.y = 0.010;
  // the two red bands that make a white cane unmistakable
  const bandA = new THREE.Mesh(new THREE.CylinderGeometry(0.00445, 0.00445, 0.013, 20), MAT.caneRed);
  bandA.position.y = 0.055;
  const bandB = new THREE.Mesh(new THREE.CylinderGeometry(0.00445, 0.00445, 0.013, 20), MAT.caneRed);
  bandB.position.y = 0.086;
  for (const m of [shaft, handle, tip, bandA, bandB]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  const shadow = createContactShadow({ radius: 0.16, opacity: 0.5 });
  shadow.position.y = 0.002;
  g.add(shadow);
  g.userData.parts = { shaft, handle, tip };
  return g;
}

function buildMarket() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040507);
  scene.fog = new THREE.FogExp2(0x040507, 0.028);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(26, 60), MAT.wetStone);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // stall walls left and right, with warm sign strips for depth
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const w = 2.6, h = 2.5, d = 0.7;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MAT.stall);
      box.position.set(side * 2.75, h / 2, -1.2 - i * 2.7);
      box.rotation.y = side * 0.06;
      box.castShadow = true; box.receiveShadow = true;
      scene.add(box);
      if (i % 2 === 0) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, 0.16),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa23a).multiplyScalar(2.2), toneMapped: false }));
        sign.position.set(side * 2.73, 2.1, -1.2 - i * 2.7 + 0.36);
        sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        scene.add(sign);
      }
    }
  }

  // one sodium lamp over the aisle: the only motivated light in the film
  const sodium = new THREE.PointLight(0xffa53a, 70, 16, 1.8);
  sodium.position.set(0, 3.05, -0.6);
  sodium.castShadow = true;
  sodium.shadow.mapSize.set(2048, 2048);
  sodium.shadow.bias = -0.0008;
  sodium.shadow.radius = 8;
  scene.add(sodium);

  const pool = new THREE.SpotLight(0xffb457, 120, 14, Math.PI / 4.6, 0.8, 1.4);
  pool.position.set(0, 3.4, -0.4);
  pool.target.position.set(0, 0, -0.3);
  scene.add(pool, pool.target);

  // a low warm fill from camera side: keeps the face readable without flattening
  const frontFill = new THREE.SpotLight(0xffc78a, 26, 10, Math.PI / 3.2, 0.95, 1.6);
  frontFill.position.set(0.6, 2.1, 3.4);
  frontFill.target.position.set(0, 1.3, 0);
  scene.add(frontFill, frontFill.target);

  const coolFill = new THREE.SpotLight(0xa8bed6, 14, 9, Math.PI / 3.4, 0.95, 1.7);
  coolFill.position.set(-1.5, 2.0, 2.2);
  coolFill.target.position.set(-0.05, 1.2, 0.1);
  scene.add(coolFill, coolFill.target);

  // the open drain: a black void in the stone with a rusty grate lying beside it
  const drain = new THREE.Group();
  const hole = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.02, 0.40), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  hole.position.set(0, 0.004, 0);
  drain.add(hole);
  const rimMat = mkMat({ color: 0x2b2723, roughness: 0.82 });
  for (const [w, d, x, z] of [[0.58, 0.03, 0, 0.215], [0.58, 0.03, 0, -0.215], [0.03, 0.40, 0.275, 0], [0.03, 0.40, -0.275, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), rimMat);
    b.position.set(x, 0.017, z); b.castShadow = b.receiveShadow = true; drain.add(b);
  }
  const grate = new THREE.Group();
  for (let k = -3; k <= 3; k++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.018), rimMat);
    bar.position.set(0, 0.012, k * 0.045); grate.add(bar);
  }
  grate.rotation.z = 0.02; grate.position.set(0.34, 0, 0.44);
  drain.add(grate);
  drain.position.set(0.24, 0, 1.02);
  scene.add(drain);

  // a cold bounce from the street behind, so the blacks are not dead
  const bounce = new THREE.PointLight(0x8fbaff, 2.2, 16, 2.0);
  bounce.position.set(0, 2.0, 6.5);
  scene.add(bounce);

  scene.add(new THREE.HemisphereLight(0x1a2230, 0x05070a, 0.35));
  return scene;
}

function buildClinic() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0c0e);
  const room = new THREE.Group();
  room.position.set(0, 0, 0);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, 7), MAT.clinicFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  const wallMat = MAT.clinicWall;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(5, 3), wallMat);
  back.position.set(0, 1.5, -2.6);
  back.receiveShadow = true;
  room.add(back);
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(7, 3), wallMat);
    w.position.set(side * 2.5, 1.5, 0.9);
    w.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    w.receiveShadow = true;
    room.add(w);
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(5, 7), wallMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 3;
  room.add(ceil);

  const cold = new THREE.RectAreaLight(0xdfe9f2, 26, 2.6, 1.0);
  cold.position.set(0, 2.85, 0.2);
  cold.lookAt(0, 1.2, 0.2);
  room.add(cold);
  const fill = new THREE.RectAreaLight(0xc8d6e2, 7, 1.6, 1.6);
  fill.position.set(-2.2, 1.8, 1.4);
  fill.lookAt(0, 1.2, 0.2);
  room.add(fill);

  const chair = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.44), MAT.chair);
  seat.position.y = 0.45; seat.castShadow = seat.receiveShadow = true;
  const back1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.05), MAT.chair);
  back1.position.set(0, 0.72, -0.2); back1.castShadow = back1.receiveShadow = true;
  chair.add(seat, back1);
  for (const [x, z] of [[-0.19, -0.17], [0.19, -0.17], [-0.19, 0.17], [0.19, 0.17]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.45, 8), MAT.chair);
    leg.position.set(x, 0.225, z); leg.castShadow = true; chair.add(leg);
  }
  const chairShadow = createContactShadow({ radius: 0.5, opacity: 0.45 });
  chairShadow.position.set(0, 0.003, 0);
  chair.add(chairShadow);
  chair.position.set(0.55, 0, 0.35);
  room.add(chair);

  scene.add(room);
  return { scene, chair };
}

function buildDark() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), MAT.wetStone);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const lamp = new THREE.SpotLight(0xffb457, 12, 4.0, Math.PI / 9, 0.9, 2.0);
  lamp.position.set(0.1, 1.5, 0.35);
  lamp.target.position.set(0, 0, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  scene.add(lamp, lamp.target);
  scene.add(new THREE.HemisphereLight(0x0a0e14, 0x000000, 0.15));
  const cane = buildCane();
  cane.rotation.x = 0.22;
  cane.position.set(0.0, 0.0, 0.0);
  scene.add(cane);
  const rim = new THREE.SpotLight(0xffcf9a, 6.5, 2.4, Math.PI / 7.5, 0.9, 2.0);
  rim.position.set(-0.55, 0.55, 0.75);
  rim.target.position.set(0, 0.02, 0);
  scene.add(rim, rim.target);
  // the gold ripple the tap leaves on the wet stone — the film's graphic signature
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.0032, 8, 72),
    new THREE.MeshBasicMaterial({
      color: 0xd9a13b, transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.003;
  scene.add(ring);
  const ring2 = ring.clone();
  ring2.material = ring.material.clone();
  scene.add(ring2);
  scene.userData.darkRing = ring;
  scene.userData.darkRing2 = ring2;
  scene.userData.darkCane = cane;
  return scene;
}

export const SHOT_CAM = [
  { sc: 'dark',   pos: [0.30, 0.10, 0.40], look: [0.0, 0.06, 0.0],  mm: 85 },
  { sc: 'market', pos: [0.0, 1.55, 3.30],  look: [0, 1.32, 0],      mm: 35 },
  { sc: 'market', pos: [0.16, 1.60, 1.78], look: [0.02, 1.52, 0.10], mm: 85 },
  { sc: 'market', pos: [0.16, 1.58, 3.55],  look: [0.02, 1.02, 0.12],  mm: 50 },
  { sc: 'market', pos: [0.42, 1.10, 0.95], look: [0.18, 0.92, 0.14], mm: 50 },
  { sc: 'market', pos: [0.46, 1.02, 0.80], look: [0.24, 0.92, 0.16], mm: 85 },
  { sc: 'clinic', pos: [0.35, 1.58, 2.35], look: [0.1, 1.35, 0.3],  mm: 35 },
  { sc: 'clinic', pos: [0.16, 1.64, 1.55], look: [0.04, 1.50, 0.30], mm: 85 },
  { sc: 'clinic', pos: [0.95, 1.15, 1.45], look: [0.55, 0.72, 0.35], mm: 50 },
  { sc: 'clinic', pos: [0.14, 1.62, 1.35], look: [0.03, 1.50, 0.30], mm: 85 },
  { sc: 'clinic', pos: [0.22, 1.62, 1.70], look: [0.02, 1.48, 0.30], mm: 50 },
  { sc: 'clinic', pos: [0.0, 2.45, 2.90],  look: [0.35, 0.85, 0.4], mm: 35 },
  { sc: 'market', pos: [0.0, 1.50, 3.50],  look: [0, 1.28, 0],      mm: 50 },
  { sc: 'market', pos: [0.55, 1.42, 1.90], look: [1.55, 0.95, 0.1], mm: 50 },
  { sc: 'market', pos: [1.05, 1.30, 1.75], look: [1.62, 0.95, 0.1], mm: 35 },
  { sc: 'dark',   pos: [0.26, 0.09, 0.36], look: [0.0, 0.05, 0.0],  mm: 85 },
];

export const SHOT_TIMES = [[0.0,2.6],[2.6,5.4],[5.4,8.2],[8.2,11.0],[11.0,13.6],[13.6,16.4],[16.4,19.0],[19.0,21.8],[21.8,24.4],[24.4,27.2],[27.2,30.0],[30.0,32.6],[32.6,35.4],[35.4,38.0],[38.0,40.2],[40.2,42.0]];
export const SHOT_MOVES = ['static','slow_push','handheld_drift','tracking','static','slow_push','dolly_in','static','static','slow_push','handheld_drift','crane_up','tracking','push_in','static','static'];

export function shotIndexAt(t) {
  for (let i = 0; i < SHOT_TIMES.length; i++) {
    if (t >= SHOT_TIMES[i][0] && t < SHOT_TIMES[i][1]) return i;
  }
  return SHOT_TIMES.length - 1;
}

export function cameraAt(t) {
  const i = shotIndexAt(t);
  const [a, b] = SHOT_TIMES[i];
  const p = Math.min(1, Math.max(0, (t - a) / (b - a)));
  const cfg = SHOT_CAM[i];
  const pos = cfg.pos.slice();
  const look = cfg.look.slice();
  const push = (amt) => { for (let k = 0; k < 3; k++) pos[k] += (look[k] - pos[k]) * amt; };
  const breathe = (amp) => {
    pos[0] += Math.sin(t * 0.83) * amp; pos[1] += Math.sin(t * 1.17 + 0.7) * amp * 0.7;
    look[0] += Math.sin(t * 0.61 + 1.3) * amp * 0.6; look[1] += Math.sin(t * 0.47 + 0.2) * amp * 0.5;
  };
  const mv = SHOT_MOVES[i];
  if (mv === 'slow_push' || mv === 'dolly_in' || mv === 'push_in') push(0.11 * p);
  else if (mv === 'tracking') { pos[0] += 0.15 * (p * 2 - 1); push(0.035 * p); }
  else if (mv === 'handheld_drift') { breathe(0.008); push(0.05 * p); }
  else if (mv === 'crane_up') { pos[1] += 0.34 * p; push(0.02 * p); }
  else { breathe(0.0025); push(0.018 * p); }
  return { sc: cfg.sc, pos, look, mm: cfg.mm, shot: i, p };
}

const bx3 = () => -0.05;

export function animateWorld(world, t) {
  const i = shotIndexAt(t);
  const [a, b] = SHOT_TIMES[i];
  const p = (t - a) / (b - a);

  // --- the dark-scene cane: two taps, the hero sound of the film
  const dk = world.scenes.dark?.userData;
  if (dk?.darkRing) {
    const period = 1.3;
    const ph = (t % period) / period;
    const k = ph < 0.72 ? ph / 0.72 : 0;
    dk.darkRing.scale.setScalar(0.55 + k * 4.2);
    dk.darkRing.material.opacity = 0.95 * (1 - k) * (1 - k);
    dk.darkRing2.scale.setScalar(0.35 + Math.max(0, k - 0.35) * 5.0);
    dk.darkRing2.material.opacity = k > 0.35 ? 0.7 * (1 - (k - 0.35) / 0.65) : 0;
  }
  const dc = world.scenes.dark?.userData?.darkCane;
  if (dc) {
    const period = 1.3;
    const ph = (t % period) / period;
    const lift = ph < 0.62 ? Math.sin((ph / 0.62) * Math.PI) : 0;
    dc.rotation.x = 0.22 - 0.13 * lift;
    dc.position.y = 0.0 + 0.012 * lift;
  }

  // --- market cane sweep while walking, planted when he stops
  const cane = world.cane;
  if (cane) {
    if (i === 1) {
      const w = t * 4.0;
      cane.position.x = 0.20 + 0.13 * Math.sin(w);
      cane.position.z = 0.16 + 0.05 * Math.cos(w * 0.5);
      cane.rotation.z = -0.14 * Math.sin(w);
      cane.rotation.x = -0.06;
    } else if (i === 3) {
      const bz3 = world.actor?.rig ? world.actor.rig.position.z : 0.16;
      cane.position.set(bx3() + 0.27, -0.10, bz3 + 0.10);
      cane.rotation.z = -0.02; cane.rotation.x = 0.18;
    }
  }

  // --- he walks, then stops
  const actor = world.actor;
  if (actor) {
    const body = actor.rig || actor.actor?.root;
    if (body) {
      if (i === 1) {
        body.position.z = 0.62 - 0.46 * p;
        body.position.x = -0.05;
      } else if (i >= 2) {
        body.position.z = 0.16; body.position.x = -0.05;
      }
    }
    try {
      const walking = i === 1;
      const bx = -0.05, bz = body.position.z;
      const swing = walking ? Math.sin(t * 4.0) * 0.05 : 0;
      // right hand rides the cane handle: the cane is an extension of his arm
      const planted = i >= 3;
      const handR = planted
        ? new THREE.Vector3(bx + 0.27, 0.965, bz + 0.30)
        : new THREE.Vector3(bx + 0.29, 1.015, bz + 0.23);
      const handL = new THREE.Vector3(bx - 0.25, 0.90 + swing * 0.3, bz + 0.10 + swing);
      poseCharacterStandingIK(actor, {
        standPosWorld: new THREE.Vector3(bx, 0, bz),
        facingYawRad: Math.PI * 0.08,
        floorY: 0.0,
        spineLean: walking ? 0.11 : 0.05,
        fingerCurl: 0.78,
        walkPhase: walking ? t * 2.1 : 0.0,
        timeSec: t,
        leftHandWorld: handL,
        rightHandWorld: handR,
        gazeTargetWorld: new THREE.Vector3(bx + 0.05, 1.52, bz + 1.6),
      });
      // keep the cane under that hand
      if (cane) { cane.position.x = bx + 0.29; cane.position.z = bz + 0.23; cane.position.y = -0.06; }
    } catch (e) { console.warn('[stick] pose', e.message); }
  }
}

export async function buildStickWorld(renderer) {
  var _r = renderer;
  const market = buildMarket();
  const { scene: clinic, chair } = buildClinic();
  const dark = buildDark();

  let clinicActor = null;
  try {
    clinicActor = await loadV15PrestigeDesiActor(RIG_URL, 'elder', { heightM: 1.74, withShawl: true });
    const body = clinicActor.rig || clinicActor.actor?.root;
    body.position.set(0.02, 0, 0.34);
    body.rotation.y = 0.0;
    clinic.add(body);
    if (clinicActor.garments?.beardMesh) clinicActor.garments.beardMesh.visible = false;
    try {
      poseCharacterStandingIK(clinicActor, {
        standPosWorld: new THREE.Vector3(0.02, 0, 0.34),
        facingYawRad: 0.0,
        floorY: 0.0,
        spineLean: 0.02,
        timeSec: 2.0,
        fingerCurl: 0.55,
      });
    } catch (e) { console.warn('[stick] clinic pose skipped:', e?.message); }
  } catch (err) {
    console.warn('[stick] clinic actor unavailable:', err?.message);
  }

  const cane = buildCane();
  market.add(cane);

  // hero actor: the elder preset on the shared rig, standing, cane in right hand
  let actor = null;
  try {
    actor = await loadV15PrestigeDesiActor(RIG_URL, 'elder', { heightM: 1.74, withShawl: true });
    const body = actor.rig || actor.actor?.root;
    body.position.set(-0.05, 0, 0.05);
    body.rotation.y = Math.PI * 0.08;
    market.add(body);
    if (actor.garments?.beardMesh) actor.garments.beardMesh.visible = false;
    try {
      poseCharacterStandingIK(actor, {
        standPosWorld: new THREE.Vector3(-0.05, 0, 0.05),
        facingYawRad: Math.PI * 0.08,
        floorY: 0.0,
        spineLean: 0.05,
        fingerCurl: 0.7,
        walkPhase: 0.18,
        timeSec: 1.0,
      });
    } catch (poseErr) {
      console.warn('[stick] pose skipped:', poseErr?.message);
    }
    // the cane goes into his right hand
    cane.position.set(0.24, 0, 0.16);
    cane.rotation.z = -0.035;
  } catch (err) {
    console.warn('[stick] actor rig unavailable:', err?.stack || err?.message);
  }

  // the cane stands beside the chair in the clinic scene
  const clinicCane = cane.clone(true);
  clinicCane.position.set(0.28, 0, 0.42);
  clinicCane.rotation.z = 0.16;
  clinic.add(clinicCane);

  // bin, on the market ground to the right
  const bin = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.85, 24, 1, true), MAT.bin);
  body.position.y = 0.425; body.castShadow = body.receiveShadow = true;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.05, 24), MAT.bin);
  lid.position.y = 0.87; lid.castShadow = true;
  bin.add(body, lid);
  bin.position.set(1.62, 0, 0.12);
  market.add(bin);

  return { scenes: { market, clinic, dark }, actor, cane, clinicCane, bin, chair };
}

// wet asphalt: fine grain at ground scale, wet sheen from clearcoat (not a mirror)
const _wetDetail = createMicroDetailMaps({ seed: 23, repeat: 38, strength: 0.55 });
MAT.caneRed = mkMat({ color: 0x9e2b23, roughness: 0.42, metalness: 0.02, clearcoat: 0.4, normalScale: new THREE.Vector2(0.1, 0.1) });
MAT.wetStone = new THREE.MeshPhysicalMaterial({
  color: 0x0a0c0e,
  roughness: 0.34,
  metalness: 0.0,
  clearcoat: 1.0,
  clearcoatRoughness: 0.09,
  envMapIntensity: 1.6,
  normalMap: _wetDetail.normalMap,
  normalScale: new THREE.Vector2(0.10, 0.10),
  roughnessMap: _wetDetail.roughnessMap,
  aoMap: _wetDetail.aoMap,
  aoMapIntensity: 0.5,
});
