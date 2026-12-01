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
  cane: mkMat({ color: 0xe8ecef, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.5 }),
  caneHandle: mkMat({ color: 0x1a1c1f, roughness: 0.65, metalness: 0.1 }),
  caneTip: mkMat({ color: 0x2a2c30, roughness: 0.8, metalness: 0.05 }),
  chair: mkMat({ color: 0x2e3a33, roughness: 0.55, metalness: 0.0 }),
  bin: mkMat({ color: 0x22322b, roughness: 0.5, metalness: 0.25 }),
  cotton: mkMat({ color: 0xe9e6dd, roughness: 0.86, metalness: 0.0, sheen: 0.8, sheenColor: new THREE.Color(0xffffff) }),
};

function buildCane() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 1.02, 16), MAT.cane);
  shaft.position.y = 0.53;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.115, 18), MAT.caneHandle);
  handle.position.y = 1.09;
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0095, 0.028, 14), MAT.caneTip);
  tip.position.y = 0.014;
  for (const m of [shaft, handle, tip]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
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
  return scene;
}

export const SHOT_CAM = [
  { sc: 'dark',   pos: [0.46, 0.13, 0.58], look: [0.24, 0.05, 0.16], mm: 85 },
  { sc: 'market', pos: [0.0, 1.55, 3.30],  look: [0, 1.32, 0],      mm: 35 },
  { sc: 'market', pos: [0.30, 1.66, 1.62], look: [0, 1.50, 0],      mm: 85 },
  { sc: 'market', pos: [0.0, 2.55, 1.85],  look: [0, 0.25, -0.55],  mm: 35 },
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
  { sc: 'dark',   pos: [0.24, 0.12, 0.50], look: [0.15, 0.03, 0.16], mm: 85 },
];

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
      poseCharacterStandingIK(clinicActor.actor || clinicActor, {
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
      poseCharacterStandingIK(actor.actor || actor, {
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
