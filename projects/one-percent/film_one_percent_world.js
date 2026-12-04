/**
 * ONE PERCENT — 3D world.
 * ============================================================================
 * One real bedroom at 2 AM. One man. One nightstand with a dying phone on it,
 * a cable within reach, a shrine of accessories, and one warm lamp that stays
 * off until he decides to turn it on.
 *
 * Everything is a pure function of the frame index, so the renderer can seek,
 * shard and resume without hidden state.
 */
import * as THREE from 'three';
import {
  makeImaxMaterial,
  createTexelSnappedShadowRig,
  createGroundContactAO,
  SHARED_LIGHT_UNIFORMS,
  mulberry32,
  buildNormalFromCanvas,
  loadV15PrestigeDesiActor,
  poseCharacterSeatedIK,
  poseCharacterStandingIK,
} from '/tools/monarch-v6-imax-sdk/index.js';
import { makeSurfaceMaterial, POINT_LIGHTS } from './surface_shader.js';

export const FPS = 30;
const GLB_ACTOR = '/projects/log-kya-kahenge-godv2/assets_glb/actor_desi_rig_v15.glb';

// --- set (metres). These numbers are mirrored in generate_director_plan.py ----
export const SET = {
  room: { x0: -1.60, x1: 1.80, z0: -1.00, z1: 2.66, h: 2.60 },
  nightstand: { x0: -0.80, x1: -0.30, z0: 0.98, z1: 1.52, y: 0.54, thick: 0.035 },
  bed: { x0: 0.20, x1: 1.55, z0: 0.55, z1: 2.25, top: 0.56 },
  chair: { x: 0.15, z: 1.05, seatY: 0.56 },       // he sits on the edge of the bed
  lamp: { x: -0.98, z: 1.62, baseY: 0.0, bulbY: 1.40 },
  window: { x0: -1.10, x1: 1.30, z: 2.62, y0: 0.62, y1: 2.10 },
  phoneFlat: { x: -0.46, z: 1.10, y: 0.5575, w: 0.077, h: 0.160, d: 0.0085 },
  dock: { x: -0.55, z: 1.40, y: 0.54 },
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / Math.max(1e-6, b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw, { repeat = [1, 1] } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function woodGrainCanvas(seed) {
  const rng = mulberry32(seed);
  return (ctx, w, h) => {
    ctx.fillStyle = '#5a3d28';
    ctx.fillRect(0, 0, w, h);
    // long grain
    for (let i = 0; i < 220; i++) {
      const y = rng() * h;
      const shade = 20 + rng() * 60;
      ctx.strokeStyle = `rgba(${shade | 0},${(shade * 0.66) | 0},${(shade * 0.42) | 0},${0.10 + rng() * 0.28})`;
      ctx.lineWidth = 0.6 + rng() * 2.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 24) {
        ctx.lineTo(x, y + Math.sin((x + i * 37) * 0.012) * (2 + rng() * 5));
      }
      ctx.stroke();
    }
    // figure flecks
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(${120 + rng() * 60 | 0},${80 + rng() * 40 | 0},${50 + rng() * 30 | 0},${rng() * 0.10})`;
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1);
    }
  };
}

function plasterCanvas(seed) {
  const rng = mulberry32(seed);
  return (ctx, w, h) => {
    ctx.fillStyle = '#39414c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 40 + rng() * 70;
      ctx.fillStyle = `rgba(${v | 0},${(v * 1.06) | 0},${(v * 1.16) | 0},${0.03 + rng() * 0.09})`;
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 3);
    }
    // faint roller bands
    for (let y = 0; y < h; y += 26) {
      ctx.fillStyle = `rgba(255,255,255,${rng() * 0.012})`;
      ctx.fillRect(0, y, w, 12);
    }
  };
}

function duvetCanvas(seed) {
  const rng = mulberry32(seed);
  return (ctx, w, h) => {
    ctx.fillStyle = '#4d5561';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      const x = rng() * w, y = rng() * h;
      const r = 30 + rng() * 90;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const v = rng() > 0.5 ? 255 : 0;
      g.addColorStop(0, `rgba(${v},${v},${v},${0.03 + rng() * 0.05})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  };
}

function bevelBox(w, h, d, bevel = 0.006) {
  const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, pos.getX(i) - Math.sign(pos.getX(i)) * bevel * 0.5);
    pos.setY(i, pos.getY(i) - Math.sign(pos.getY(i)) * bevel * 0.5);
    pos.setZ(i, pos.getZ(i) - Math.sign(pos.getZ(i)) * bevel * 0.5);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- room shell
function buildRoom() {
  const group = new THREE.Group();
  const woodTex = canvasTex(1024, 1024, woodGrainCanvas(11), { repeat: [2, 2] });
  const woodNormal = buildNormalFromCanvas((() => {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    woodGrainCanvas(11)(cv.getContext('2d'), 512, 512); return cv;
  })(), 1.1, 512);

  const woodMat = makeSurfaceMaterial({
    color: '#7a5333', specular: '#d8ab74', specPower: 0.45, map: woodTex,
    normalMap: woodNormal, normalScale: 0.5, rimTint: [0.55, 0.42, 0.30], rimStrength: 0.10,
    tint2: '#3d2a1c', tint2Mix: 0.5,
  });
  const darkWoodMat = makeSurfaceMaterial({ color: '#33251a', specular: '#8a6a4c', specPower: 0.3, rimStrength: 0.08 });

  // floor: planks
  const floorTex = canvasTex(1024, 1024, (ctx, w, h) => {
    const rng = mulberry32(3);
    ctx.fillStyle = '#3a2a1e'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 74) {
      ctx.fillStyle = `rgba(${86 + rng() * 26 | 0},${60 + rng() * 18 | 0},${42 + rng() * 12 | 0},0.95)`;
      ctx.fillRect(0, y, w, 70);
      ctx.fillStyle = 'rgba(10,7,4,0.9)';
      ctx.fillRect(0, y + 70, w, 4);
      for (let i = 0; i < 44; i++) {
        ctx.strokeStyle = `rgba(24,15,9,${0.04 + rng() * 0.12})`;
        ctx.lineWidth = 1;
        const yy = y + rng() * 68;
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy + (rng() - 0.5) * 7); ctx.stroke();
      }
    }
  }, { repeat: [3, 3] });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(SET.room.x1 - SET.room.x0, SET.room.z1 - SET.room.z0),
    makeSurfaceMaterial({ color: '#6b4c33', specular: '#7a5b3f', specPower: 0.2, map: floorTex, rimStrength: 0.05, tint2: '#2a1d14', tint2Mix: 0.45 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((SET.room.x0 + SET.room.x1) / 2, 0, (SET.room.z0 + SET.room.z1) / 2);
  floor.receiveShadow = true;
  floor.name = 'floor';
  group.add(floor);

  // walls (back wall split around the real window opening)
  const plaster = canvasTex(512, 512, plasterCanvas(5), { repeat: [2, 1.4] });
  const wallMat = makeSurfaceMaterial({
    color: '#4b5563', specular: '#6d7783', specPower: 0.1, map: plaster,
    rimStrength: 0.04, tint2: '#2b333d', tint2Mix: 0.55,
  });
  const wallH = SET.room.h;
  const W_ = SET.window;
  const pieces = [
    { x0: SET.room.x0, x1: W_.x0, y0: 0, y1: wallH },
    { x0: W_.x1, x1: SET.room.x1, y0: 0, y1: wallH },
    { x0: W_.x0, x1: W_.x1, y0: 0, y1: W_.y0 },
    { x0: W_.x0, x1: W_.x1, y0: W_.y1, y1: wallH },
  ];
  for (const pc of pieces) {
    const w = pc.x1 - pc.x0, h = pc.y1 - pc.y0;
    if (w <= 0.001 || h <= 0.001) continue;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    m.position.set((pc.x0 + pc.x1) / 2, (pc.y0 + pc.y1) / 2, SET.room.z1);
    m.rotation.y = Math.PI;
    m.receiveShadow = true;
    group.add(m);
  }
  // reveal + sill + dark opening
  const revealMat = makeSurfaceMaterial({ color: '#6a5c4c', specular: '#7d7268', specPower: 0.14, rimStrength: 0.05 });
  const sill = new THREE.Mesh(bevelBox(W_.x1 - W_.x0 + 0.08, 0.045, 0.20, 0.006), revealMat);
  sill.position.set((W_.x0 + W_.x1) / 2, W_.y0, SET.room.z1 - 0.10);
  sill.receiveShadow = true;
  group.add(sill);
  for (const jx of [W_.x0 - 0.02, W_.x1 + 0.02]) {
    const jamb = new THREE.Mesh(bevelBox(0.045, W_.y1 - W_.y0, 0.20, 0.005), revealMat);
    jamb.position.set(jx, (W_.y0 + W_.y1) / 2, SET.room.z1 - 0.10);
    group.add(jamb);
  }
  const opening = new THREE.Mesh(
    new THREE.PlaneGeometry(W_.x1 - W_.x0, W_.y1 - W_.y0),
    makeSurfaceMaterial({ color: '#0a0d12', specular: '#000000', specPower: 0.04, rimStrength: 0.0, emissive: '#000000' })
  );
  opening.position.set((W_.x0 + W_.x1) / 2, (W_.y0 + W_.y1) / 2, SET.room.z1 + 0.06);
  group.add(opening);

  // side walls + ceiling
  const sideL = new THREE.Mesh(new THREE.PlaneGeometry(SET.room.z1 - SET.room.z0, wallH), wallMat);
  sideL.position.set(SET.room.x0, wallH / 2, (SET.room.z0 + SET.room.z1) / 2);
  sideL.rotation.y = Math.PI / 2;
  sideL.receiveShadow = true;
  group.add(sideL);
  const sideR = new THREE.Mesh(new THREE.PlaneGeometry(SET.room.z1 - SET.room.z0, wallH), wallMat);
  sideR.position.set(SET.room.x1, wallH / 2, (SET.room.z0 + SET.room.z1) / 2);
  sideR.rotation.y = -Math.PI / 2;
  sideR.receiveShadow = true;
  group.add(sideR);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(SET.room.x1 - SET.room.x0, wallH), wallMat);
  front.position.set((SET.room.x0 + SET.room.x1) / 2, wallH / 2, SET.room.z0);
  front.receiveShadow = true;
  group.add(front);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(SET.room.x1 - SET.room.x0, SET.room.z1 - SET.room.z0),
    makeSurfaceMaterial({ color: '#2c333c', specular: '#3a424c', specPower: 0.06, rimStrength: 0.02 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set((SET.room.x0 + SET.room.x1) / 2, wallH, (SET.room.z0 + SET.room.z1) / 2);
  group.add(ceil);
  const skirt = new THREE.Mesh(bevelBox(SET.room.x1 - SET.room.x0, 0.08, 0.02, 0.004), darkWoodMat);
  skirt.position.set((SET.room.x0 + SET.room.x1) / 2, 0.04, SET.room.z1 - 0.012);
  group.add(skirt);

  return { group, woodMat, darkWoodMat, wallMat };
}

// ---------------------------------------------------------------- furniture
function buildFurniture(mats) {
  const g = new THREE.Group();
  const { woodMat, darkWoodMat } = mats;

  // nightstand
  const ns = SET.nightstand;
  const nsTop = new THREE.Mesh(bevelBox(ns.x1 - ns.x0, ns.thick, ns.z1 - ns.z0, 0.008), woodMat);
  nsTop.position.set((ns.x0 + ns.x1) / 2, ns.y - ns.thick / 2, (ns.z0 + ns.z1) / 2);
  nsTop.castShadow = nsTop.receiveShadow = true;
  g.add(nsTop);
  const nsBody = new THREE.Mesh(bevelBox((ns.x1 - ns.x0) - 0.02, ns.y - 0.06, (ns.z1 - ns.z0) - 0.02, 0.006), darkWoodMat);
  nsBody.position.set((ns.x0 + ns.x1) / 2, (ns.y - 0.04) / 2, (ns.z0 + ns.z1) / 2);
  nsBody.castShadow = nsBody.receiveShadow = true;
  g.add(nsBody);
  const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.07, 10),
    makeSurfaceMaterial({ color: '#b08a52', specular: '#ffe0a8', specPower: 0.9, rimStrength: 0.35 }));
  pull.rotation.z = Math.PI / 2;
  pull.position.set(ns.x0 - 0.006, ns.y - 0.13, (ns.z0 + ns.z1) / 2);
  g.add(pull);

  // bed along the right wall: he sits on the edge of it, which is where a 2 AM phone lives
  const B = SET.bed;
  const duvetTex = canvasTex(1024, 1024, duvetCanvas(21), { repeat: [2, 2] });
  const duvetMat = makeSurfaceMaterial({
    color: '#8b96a4', specular: '#c9d2dc', specPower: 0.08, map: duvetTex,
    rimStrength: 0.05, translucent: 0.10, tint2: '#3b434e', tint2Mix: 0.5,
  });
  const bw = B.x1 - B.x0, bd = B.z1 - B.z0;
  const base = new THREE.Mesh(bevelBox(bw, 0.34, bd, 0.02), darkWoodMat);
  base.position.set((B.x0 + B.x1) / 2, 0.17, (B.z0 + B.z1) / 2);
  base.castShadow = base.receiveShadow = true;
  g.add(base);
  const duvet = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.04, 0.20, bd + 0.04, 26, 3, 30), duvetMat);
  {
    const pos = duvet.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const fold = Math.sin(x * 9.0) * 0.016 + Math.cos(z * 7.4) * 0.020 + Math.sin((x + z) * 3.6) * 0.012;
      if (y > 0) pos.setY(i, y + fold);
    }
    duvet.geometry.computeVertexNormals();
  }
  duvet.position.set((B.x0 + B.x1) / 2, 0.44, (B.z0 + B.z1) / 2);
  duvet.castShadow = duvet.receiveShadow = true;
  g.add(duvet);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.36, 10, 3, 6), duvetMat);
  pillow.position.set((B.x0 + B.x1) / 2 - 0.20, 0.62, B.z1 - 0.28);
  pillow.rotation.x = -0.14;
  pillow.castShadow = true;
  g.add(pillow);
  const headboard = new THREE.Mesh(bevelBox(bw + 0.06, 0.88, 0.06, 0.01), woodMat);
  headboard.position.set((B.x0 + B.x1) / 2, 0.88, B.z1 + 0.04);
  headboard.castShadow = true;
  g.add(headboard);
  // a folded blanket on the end of the bed breaks the big silhouette
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, bw - 0.20, 8, 2, 10), duvetMat);
  blanket.position.set(B.x1 - 0.26, 0.56, (B.z0 + B.z1) / 2);
  blanket.rotation.y = Math.PI / 2;
  blanket.castShadow = true;
  g.add(blanket);

  return g;
}

// ---------------------------------------------------------------- props
function buildShrine() {
  const g = new THREE.Group();
  const y = SET.nightstand.y + 0.004;
  const phoneCaseMat = makeSurfaceMaterial({ color: '#2a3038', specular: '#8b96a2', specPower: 0.7, rimStrength: 0.14 });
  const batteryMat = makeSurfaceMaterial({ color: '#c8cccf', specular: '#ffffff', specPower: 0.55, rimStrength: 0.20 });
  const brickMat = makeSurfaceMaterial({ color: '#d2d5d8', specular: '#e8eaec', specPower: 0.35, rimStrength: 0.10 });
  const cableMatA = makeSurfaceMaterial({ color: '#1a1d22', specular: '#4a525c', specPower: 0.7, rimStrength: 0.10 });
  const cableMatB = makeSurfaceMaterial({ color: '#c39a5c', specular: '#f0cf95', specPower: 0.65, rimStrength: 0.22 });
  const brassMat = makeSurfaceMaterial({ color: '#c8a45c', specular: '#fff0c0', specPower: 0.95, rimStrength: 0.4 });

  // a phone case with a slight lip
  const cs = new THREE.Mesh(bevelBox(0.085, 0.011, 0.166, 0.0022), phoneCaseMat);
  cs.position.set(-0.660, y + 0.006, 1.452);
  cs.rotation.y = 0.20;
  cs.castShadow = cs.receiveShadow = true;
  g.add(cs);
  // spare battery
  const batt = new THREE.Mesh(bevelBox(0.062, 0.019, 0.094, 0.002), batteryMat);
  batt.position.set(-0.700, y + 0.010, 1.196);
  batt.rotation.y = -0.32;
  batt.castShadow = batt.receiveShadow = true;
  g.add(batt);
  // two charging bricks
  const b1 = new THREE.Mesh(bevelBox(0.056, 0.042, 0.056, 0.003), brickMat);
  b1.position.set(-0.700, y + 0.021, 1.318);
  b1.rotation.y = 0.42;
  b1.castShadow = b1.receiveShadow = true;
  g.add(b1);
  const b2 = new THREE.Mesh(bevelBox(0.040, 0.032, 0.040, 0.002), brickMat);
  b2.position.set(-0.640, y + 0.016, 1.462);
  b2.rotation.y = -0.18;
  b2.castShadow = true;
  g.add(b2);
  // coiled cables
  for (const [cx, cz, rad, mat, turns] of [
    [-0.716, 1.286, 0.040, cableMatA, 2.4],
    [-0.596, 1.396, 0.034, cableMatB, 2.0],
    [-0.706, 1.492, 0.028, cableMatA, 1.8],
  ]) {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2 * turns;
      const r = rad * (1 - 0.2 * (i / 64));
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y + 0.005 + 0.0014 * Math.sin(a * 3), cz + Math.sin(a) * r));
    }
    const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.0028, 6, false), mat);
    coil.castShadow = true;
    g.add(coil);
  }
  // the cable he is about to grab: a coil at the near edge, with its connector pointed at him
  {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2 * 2.1;
      const r = 0.048 * (1 - 0.16 * (i / 64));
      pts.push(new THREE.Vector3(-0.660 + Math.cos(a) * r, y + 0.006 + 0.0013 * Math.sin(a * 3), 1.418 + Math.sin(a) * r));
    }
    const grab = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 130, 0.0033, 7, false), cableMatB);
    grab.castShadow = true;
    g.add(grab);
    const tail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.620, y + 0.006, 1.404),
      new THREE.Vector3(-0.592, y + 0.009, 1.380),
      new THREE.Vector3(-0.566, y + 0.012, 1.352),
    ]);
    const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tail, 26, 0.0033, 7, false), cableMatB);
    tailMesh.castShadow = true;
    g.add(tailMesh);
    const conn = new THREE.Mesh(bevelBox(0.013, 0.006, 0.027, 0.0015), brassMat);
    conn.position.set(-0.558, y + 0.013, 1.344);
    conn.rotation.y = -0.42;
    conn.castShadow = true;
    g.add(conn);
  }
  // dock stand (the phone ends the film here, at 100%)
  const dockMat = makeSurfaceMaterial({ color: '#22272e', specular: '#8b96a2', specPower: 0.8, rimStrength: 0.16 });
  const stand = new THREE.Mesh(bevelBox(0.075, 0.012, 0.062, 0.002), dockMat);
  stand.position.set(SET.dock.x, SET.dock.y + 0.006, SET.dock.z);
  stand.castShadow = stand.receiveShadow = true;
  g.add(stand);
  const standBack = new THREE.Mesh(bevelBox(0.075, 0.070, 0.009, 0.002), dockMat);
  standBack.position.set(SET.dock.x, SET.dock.y + 0.040, SET.dock.z - 0.030);
  standBack.castShadow = true;
  g.add(standBack);

  return g;
}

// ---------------------------------------------------------------- phone
const PHONE_D = 0.0085;

function buildPhone() {
  const g = new THREE.Group();
  const ph = SET.phoneFlat;
  const bodyMat = makeSurfaceMaterial({ color: '#14171b', specular: '#9aa6b2', specPower: 0.9, rimStrength: 0.22 });
  const body = new THREE.Mesh(bevelBox(ph.w, ph.d, ph.h, 0.0016), bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // screen canvas: the only graphic in the film
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 512;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;

  const screenMat = makeSurfaceMaterial({
    color: '#ffffff', specular: '#20242a', specPower: 0.2, map: tex,
    emissive: '#000000', rimStrength: 0.04,
  });
  screenMat.uniforms.uHasMap.value = 1;
  screenMat.uniforms.uDetailGain.value = 1.25;
  // a screen must not be able to fall to pure black, or the phone disappears from the frame
  screenMat.uniforms.uSpecPower.value = 0.5;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(ph.w * 0.90, ph.h * 0.93), screenMat);
  screen.position.set(0, ph.d / 2 + 0.0009, 0);
  screen.rotation.x = -Math.PI / 2;
  g.add(screen);

  // practical light that lives on the screen
  const practical = new THREE.PointLight(new THREE.Color('#FF5A4A'), 0.35, 1.6, 2.0);
  practical.position.set(0, 0.02, 0);
  g.add(practical);

  function drawScreen(state) {
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    const level = Math.max(0, Math.min(100, state.percent));
    const dead = state.screenOn < 0.02;
    // black glass
    ctx.fillStyle = dead ? '#05070a' : '#080a0d';
    ctx.fillRect(0, 0, w, h);
    if (!dead) {
      const glow = state.glow;
      const low = level <= 5;
      const col = low ? '#FF3B30' : (level < 20 ? '#FFB020' : '#37E07A');
      // faint wallpaper gradient, warm at the bottom
      const grd = ctx.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, `rgba(30,40,54,${0.5 * glow})`);
      grd.addColorStop(1, 'rgba(6,8,12,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);

      // status bar
      ctx.fillStyle = `rgba(230,238,246,${0.55 * glow})`;
      ctx.font = '600 15px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('2:14', 18, 30);
      ctx.textAlign = 'right';
      ctx.fillText('48%', w - 18, 30);

      // battery pill, large and centred
      const pw = w * 0.46, phh = w * 0.20;
      const cx = w / 2, cy = h * 0.44;
      const r = phh / 2;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - pw / 2 + r, cy - phh / 2);
      ctx.lineTo(cx + pw / 2 - r * 0.4, cy - phh / 2);
      ctx.quadraticCurveTo(cx + pw / 2, cy - phh / 2, cx + pw / 2, cy);
      ctx.quadraticCurveTo(cx + pw / 2, cy + phh / 2, cx + pw / 2 - r * 0.4, cy + phh / 2);
      ctx.lineTo(cx - pw / 2 + r, cy + phh / 2);
      ctx.quadraticCurveTo(cx - pw / 2, cy + phh / 2, cx - pw / 2, cy);
      ctx.quadraticCurveTo(cx - pw / 2, cy - phh / 2, cx - pw / 2 + r, cy - phh / 2);
      ctx.closePath();
      ctx.lineWidth = 5;
      ctx.strokeStyle = `rgba(255,255,255,${0.42 * glow})`;
      ctx.stroke();
      ctx.save();
      ctx.clip();
      const fw = (pw - phh * 0.18) * (level / 100);
      const g2 = ctx.createLinearGradient(cx - pw / 2, 0, cx + pw / 2, 0);
      g2.addColorStop(0, col);
      g2.addColorStop(1, low ? '#FF6B5E' : col);
      ctx.fillStyle = g2;
      ctx.shadowColor = col;
      ctx.shadowBlur = 26 * glow;
      ctx.fillRect(cx - pw / 2 + phh * 0.09, cy - phh / 2 + phh * 0.10, Math.max(fw, phh * 0.12), phh - phh * 0.20);
      ctx.restore();
      // nub
      ctx.fillStyle = `rgba(255,255,255,${0.38 * glow})`;
      ctx.fillRect(cx + pw / 2 + 4, cy - phh * 0.13, 4, phh * 0.26);

      // the number
      ctx.textAlign = 'center';
      ctx.shadowColor = low ? 'rgba(255,59,48,0.9)' : 'rgba(55,224,122,0.8)';
      ctx.shadowBlur = 22 * glow;
      ctx.fillStyle = low ? '#FF6A5E' : '#DFF7E8';
      ctx.font = `700 ${Math.round(w * 0.26)}px "Space Grotesk", sans-serif`;
      ctx.fillText(`${level}%`, cx, cy + h * 0.20);
      ctx.shadowBlur = 0;
      ctx.font = `600 ${Math.round(w * 0.052)}px "Space Grotesk", sans-serif`;
      ctx.fillStyle = `rgba(220,230,240,${0.5 * glow})`;
      ctx.fillText(state.charging ? 'charging' : (low ? 'low battery' : 'battery'), cx, cy + h * 0.255);
      if (state.charging && state.bolt > 0.01) {
        ctx.fillStyle = `rgba(120,255,180,${0.8 * state.bolt})`;
        ctx.font = `700 ${Math.round(w * 0.10)}px "Space Grotesk", sans-serif`;
        ctx.fillText('⚡', cx, cy - h * 0.16);
      }
      ctx.restore();
    }
    tex.needsUpdate = true;
  }

  // keep the screen visible in every state, so the phone reads as a phone in silhouette

  return { group: g, body, screen, screenMat, drawScreen, practical };
}

// ---------------------------------------------------------------- lamp
function buildLamp() {
  const g = new THREE.Group();
  const { x, z } = SET.lamp;
  const metal = makeSurfaceMaterial({ color: '#3a3226', specular: '#c8a45c', specPower: 0.95, rimStrength: 0.3 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.022, 24), metal);
  base.position.set(x, 0.011, z);
  base.castShadow = base.receiveShadow = true;
  g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 1.30, 12), metal);
  pole.position.set(x, 0.67, z);
  pole.castShadow = true;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.10, 10), metal);
  arm.position.set(x, 1.33, z);
  g.add(arm);
  // shade
  const shadeMat = makeSurfaceMaterial({
    color: '#e8dcc6', specular: '#fff6e2', specPower: 0.2, rimStrength: 0.25,
    side: THREE.DoubleSide, translucent: 0.6, emissive: '#2A1E10',
  });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.185, 0.24, 36, 1, true), shadeMat);
  shade.position.set(x, 1.44, z);
  shade.castShadow = false;
  g.add(shade);
  // bulb
  const bulbMat = makeSurfaceMaterial({ color: '#fff2d0', specular: '#ffffff', specPower: 0.2, emissive: '#FFE7BE', rimStrength: 0.1 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.038, 18, 14), bulbMat);
  bulb.position.set(x, 1.395, z);
  g.add(bulb);

  const spot = new THREE.SpotLight(new THREE.Color('#FFB56A'), 0.0, 6.5, Math.PI * 0.52, 0.55, 1.6);
  spot.position.set(x, 1.40, z);
  spot.target.position.set(x + 0.10, 0.0, z + 0.10);
  g.add(spot);
  g.add(spot.target);
  const fill = new THREE.PointLight(new THREE.Color('#FFC98E'), 0.0, 4.5, 2.0);
  fill.position.set(x, 1.32, z);
  g.add(fill);

  return { group: g, shade, bulb, bulbMat, spot, fill, shadeMat };
}

// ---------------------------------------------------------------- window
function buildWindow() {
  const g = new THREE.Group();
  const W_ = SET.window;
  const slatMat = makeSurfaceMaterial({
    color: '#c8d4e4', specular: '#eaf2ff', specPower: 0.35, rimStrength: 0.5,
    side: THREE.DoubleSide, translucent: 0.35, emissive: '#000000',
  });
  const count = 26;
  const span = W_.y1 - W_.y0;
  const geo = new THREE.BoxGeometry(W_.x1 - W_.x0, 0.014, 0.055);
  const inst = new THREE.InstancedMesh(geo, slatMat, count);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, 0, 0));
  const sc = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    const y = W_.y0 + 0.06 + (i / (count - 1)) * (span - 0.12);
    m4.compose(new THREE.Vector3((W_.x0 + W_.x1) / 2, y, SET.room.z1 - 0.05), q, sc);
    inst.setMatrixAt(i, m4);
  }
  inst.castShadow = false;
  inst.receiveShadow = true;
  g.add(inst);

  // cold sodium sky behind the slats: an emissive plane
  const skyMat = makeSurfaceMaterial({ color: '#0a1018', specular: '#000000', specPower: 0.02, emissive: '#000000', rimStrength: 0.0 });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(W_.x1 - W_.x0, W_.y1 - W_.y0), skyMat);
  sky.position.set((W_.x0 + W_.x1) / 2, (W_.y0 + W_.y1) / 2, SET.room.z1 + 0.10);
  sky.rotation.y = Math.PI;
  g.add(sky);

  return { group: g, slats: inst, sky, slatMat };
}

// ---------------------------------------------------------------- wardrobe
// The 'elder' preset attaches a full grey beard + headwear that swallows the whole face.
// This is a man in his thirties at 2 AM: strip the beard, keep the short dark scalp hair.
function modernHead(char) {
  const M = char.actor.meshes;
  if (M['Actor_Hair']) M['Actor_Hair'].visible = false;
  const garm = char.garments || (char.actor && char.actor.garments) || {};
  // every preset accessory (shawl, cuffs, beard, cap, jewellery) is hidden: the wardrobe below replaces it
  for (const k of Object.keys(garm)) {
    if (garm[k] && garm[k].isObject3D) garm[k].visible = false;
  }
  // the sherwani collar is tinted from the preset palette and reads as a green bib at this scale
  // recolour the preset's mandarin collar to the hoodie rather than hiding it: it covers the
  // seam where the neck meets the coat, and a hidden collar leaves a black gap.
  const neck = char.rig.getObjectByName('Neck');
  const collarMat = makeSurfaceMaterial({ color: '#6f757e', specular: '#9aa3ad', specPower: 0.14, rimStrength: 0.08, translucent: 0.0, tint2: '#3a4048', tint2Mix: 0.35 });
  if (neck) for (const c of neck.children) if (c.isMesh) { c.material = collarMat; c.visible = true; }
  char.hair = null;
  char.rig.traverse((o) => {
    if (o.isMesh && /beard|cap|turban|pagri/i.test(o.name || '')) o.visible = false;
  });
}

// Short dark crop, built in metres and glued to the head bone each frame.
// Measured head: bone at y=1.278, crown at y=1.483, skull half-width ~0.10 m.
function addHair(char) {
  const headBone = char.rig.getObjectByName('Head');
  if (!headBone) return null;
  const hairMat = new THREE.MeshStandardMaterial({ color: '#191411', roughness: 0.90, metalness: 0.0 });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 22, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
  cap.castShadow = true;
  cap.scale.set(0.083, 0.068, 0.090);
  cap.position.set(0.004, 0.158, -0.002);
  // sideburn / nape fringe, so the crop does not read as a helmet
  const back = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16, Math.PI * 1.15, Math.PI * 0.7, Math.PI * 0.30, Math.PI * 0.34), hairMat);
  back.scale.set(0.083, 0.074, 0.090);
  back.position.copy(cap.position);
  const group = new THREE.Group();
  group.add(cap, back);
  return { group, headBone };
}

function modernWardrobe(char) {
  const M = char.actor.meshes;
  const hoodie = makeSurfaceMaterial({
    color: '#6f757e', specular: '#9aa3ad', specPower: 0.14, rimStrength: 0.08,
    translucent: 0.0, tint2: '#3a4048', tint2Mix: 0.35,
  });
  const denim = makeSurfaceMaterial({ color: '#2a3340', specular: '#4a5563', specPower: 0.16, rimStrength: 0.05, translucent: 0.0 });
  const skin = makeSurfaceMaterial({ color: '#b9895f', specular: '#8a6a52', specPower: 0.26, rimStrength: 0.12, translucent: 0.0 });
  const shoe = makeSurfaceMaterial({ color: '#15171b', specular: '#5a626c', specPower: 0.35, rimStrength: 0.08, translucent: 0.0 });

  const put = (names, mat) => {
    for (const n of names) {
      const m = M[n];
      if (!m) continue;
      m.material = mat;
    }
  };
  put(['Actor_SherwaniCoat', 'Actor_Shirt', 'Actor_Waistcoat'], hoodie);
  put(['Actor_Trousers'], denim);
  put(['Actor_Shoes'], shoe);
  put(['Actor_Head', 'Actor_Body'], skin);
  // the rig ships separate eyeballs + a white teeth card; at this scale they read as black dots
  // and a gaping mouth. Darken them and tuck them back into the skull instead of removing them.
  for (const n of ['EyeLeft', 'EyeRight']) {
    const e = M[n];
    if (!e) continue;
    e.material = new THREE.MeshStandardMaterial({ color: '#e9e4dc', roughness: 0.22, metalness: 0.0 });
    e.scale.setScalar(1.0);
  }
  if (M['Wolf3D_Teeth']) {
    M['Wolf3D_Teeth'].material = new THREE.MeshStandardMaterial({ color: '#3b2f29', roughness: 0.6 });
    M['Wolf3D_Teeth'].scale.setScalar(0.72);
  }
  for (const n of ['EyeLeft', 'EyeRight']) {
    const e = M[n];
    if (!e) continue;
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#1b1512', roughness: 0.18, metalness: 0.0 })
    );
    pupil.scale.setScalar(0.0055);
    pupil.position.set(0, 0, 0.012);
    e.add(pupil);
  }
  const buttons = M['Actor_Buttons'];
  if (buttons) buttons.visible = false;
  modernHead(char);
}

// ---------------------------------------------------------------- actor
async function buildActor(preset = 'elder') {
  const char = await loadV15PrestigeDesiActor(GLB_ACTOR, preset, { heightM: 1.78 });
  modernWardrobe(char);
  char.rig.name = 'hero_rig';
  return char;
}

// ---------------------------------------------------------------------------
export async function createOnePercentWorld(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#03050a');
  scene.fog = new THREE.Fog('#05070c', 2.4, 9.0);

  const room = buildRoom();
  scene.add(room.group);
  const furniture = buildFurniture(room);
  scene.add(furniture);
  const shrine = buildShrine();
  scene.add(shrine);
  const phone = buildPhone();
  phone.group.position.set(SET.phoneFlat.x, SET.phoneFlat.y, SET.phoneFlat.z);
  scene.add(phone.group);
  const lamp = buildLamp();
  scene.add(lamp.group);
  const win = buildWindow();
  scene.add(win.group);

  // the man
  const char = await buildActor('elder');
  scene.add(char.rig);
  if (char.hair) { scene.add(char.hair.group); char.hair.group.renderOrder = 2; }

  // dust motes in the light shafts
  const moteCount = 260;
  const moteGeo = new THREE.BufferGeometry();
  const mp = new Float32Array(moteCount * 3);
  const rng = mulberry32(9);
  for (let i = 0; i < moteCount; i++) {
    mp[i * 3] = -1.2 + rng() * 2.8;
    mp[i * 3 + 1] = 0.2 + rng() * 2.2;
    mp[i * 3 + 2] = 0.55 + rng() * 1.95;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const moteMat = new THREE.PointsMaterial({
    color: '#ffe3b8', size: 0.0016, transparent: true, opacity: 0.10,
    sizeAttenuation: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // Three.js lights: standard-material actor meshes read these, the room reads SHARED_LIGHT_UNIFORMS
  const windowKey = new THREE.DirectionalLight(new THREE.Color('#9CC0E8'), 0.9);
  windowKey.position.set(-0.6, 2.1, 2.4);
  windowKey.target.position.set(0.1, 0.9, 1.1);
  scene.add(windowKey, windowKey.target);
  const coolFill = new THREE.DirectionalLight(new THREE.Color('#5E7C9E'), 0.35);
  coolFill.position.set(1.5, 1.8, 0.4);
  scene.add(coolFill);

  const shadowRig = createTexelSnappedShadowRig(renderer, { mapSize: 1024, excludeObjects: [motes] });

  // ---- body grounding
  const contactAO = {};
  const aoAt = (x, z, r, op) => {
    const key = `${r.toFixed(2)}_${op.toFixed(2)}`;
    if (!contactAO[key]) {
      contactAO[key] = createGroundContactAO({ width: r * 2.4, depth: r * 2.4, opacity: op, floorY: 0.0015 });
      scene.add(contactAO[key]);
    }
    contactAO[key].position.set(x, 0.0015, z);
    contactAO[key].visible = true;
  };
  aoAt(SET.chair.x + 0.02, SET.chair.z + 0.16, 0.34, 0.55);
  aoAt(SET.nightstand.x1 - 0.24, SET.nightstand.z0 + 0.26, 0.28, 0.42);

  // ---- phone state
  function phoneStateAt(t) {
    const st = { screenOn: 1, percent: 1, charging: false, bolt: 0, docked: 0, glow: 1 };
    if (t < 8.90) {
      st.percent = 1; st.glow = 1.0;
    } else if (t < 19.30) {
      st.percent = Math.round(1 + smooth(9.05, 12.4, t) * 27);
      st.charging = t > 9.0; st.bolt = smooth(9.0, 9.5, t);
      st.docked = 1;
    } else if (t < 24.0) {
      st.percent = 28 + Math.round(smooth(19.3, 23.0, t) * 7);
      st.charging = true; st.bolt = 0.6; st.docked = 1;
      // stays lit through the accusation: the number IS the accusation
      st.screenOn = 1 - smooth(23.2, 23.9, t) * 0.9;
      st.glow = 1 - smooth(23.2, 23.9, t) * 0.88;
    } else if (t < 27.7) {
      st.percent = 1; st.screenOn = 0.04; st.glow = 0.04; st.docked = 1;
    } else if (t < 35.5) {
      st.percent = 3; st.screenOn = 0.10; st.glow = 0.10; st.docked = 1;
    } else if (t < 42.4) {
      st.percent = 3; st.screenOn = 0; st.glow = 0; st.docked = 1;
    } else if (t < 50.4) {
      st.percent = Math.round(3 + smooth(42.5, 46.0, t) * 97);
      st.charging = true; st.bolt = 0.8; st.screenOn = 1; st.glow = 0.9; st.docked = 1;
    } else {
      st.percent = 100; st.screenOn = 0; st.glow = 0; st.docked = 1;
    }
    return st;
  }

  // ---- eye anchor (live, from the head bone)
  const eyeAnchor = new THREE.Vector3(0.15, 1.15, 1.12);

  function poseSeated(t, opts = {}) {
    poseCharacterSeatedIK(char, {
      seatPosWorld: new THREE.Vector3(SET.chair.x, 0, SET.chair.z),
      facingYawRad: -0.95,
      seatHeightY: SET.chair.seatY,
      floorY: 0.0,
      timeSec: t + 1.7,
      spineLean: opts.spineLean ?? 0.16,
      breathAmp: opts.breathAmp ?? 0.026,
      rightHandWorld: opts.rightHand ?? null,
      leftHandWorld: opts.leftHand ?? new THREE.Vector3(-0.190, 0.596, 1.150),
      gazeTargetWorld: opts.gaze ?? null,
      fingerCurl: opts.fingerCurl ?? 0.5,
    });
  }

  function poseStanding(t, opts = {}) {
    poseCharacterStandingIK(char, {
      standPosWorld: new THREE.Vector3(opts.x ?? 0.10, 0, opts.z ?? 1.62),
      facingYawRad: opts.yaw ?? 1.15,
      floorY: 0,
      timeSec: t + 3.1,
      spineLean: 0.05,
      breathAmp: 0.028,
      rightHandWorld: opts.rightHand ?? new THREE.Vector3(0.02, 0.94, 1.46),
      leftHandWorld: opts.leftHand ?? new THREE.Vector3(0.06, 0.92, 1.52),
      gazeTargetWorld: opts.gaze ?? new THREE.Vector3(0.9, 1.35, 1.7),
    });
  }

  // hands, authored in world space against the real set numbers
  const HAND = {
    rest: new THREE.Vector3(-0.255, 0.598, 1.165),
    cable: new THREE.Vector3(-0.512, 0.583, 1.196),
    phone: new THREE.Vector3(-0.462, 0.596, 1.120),
    shrine: new THREE.Vector3(-0.585, 0.602, 1.395),
    lap: new THREE.Vector3(-0.170, 0.596, 1.140),
    fall: new THREE.Vector3(-0.215, 0.585, 1.245),
    lamp: new THREE.Vector3(SET.lamp.x + 0.14, 1.16, SET.lamp.z - 0.06),
    held: new THREE.Vector3(-0.330, 0.760, 1.230),
    held2: new THREE.Vector3(-0.180, 0.735, 1.250),
  };

  function poseForShot(shotId, t) {
    char.rig.visible = shotId !== 'S01_SCREEN_ONE_PERCENT';
    switch (shotId) {
      case 'S01_SCREEN_ONE_PERCENT':
        // no body in shot: he is still asleep; only a hand comes in at the very end
        poseSeated(t, { rightHand: HAND.rest, spineLean: 0.10, gaze: null, visibleInShot: t > 4.05 });
        break;
      case 'S02_HAND_SNAPS_TO_CABLE': {
        const reach = smooth(4.85, 7.0, t);
        const hand = new THREE.Vector3().lerpVectors(HAND.rest, HAND.cable, reach);
        poseSeated(t, { rightHand: hand, spineLean: 0.16 + 0.06 * reach, gaze: HAND.cable, fingerCurl: 0.35 + 0.5 * smooth(7.0, 7.6, t), visibleInShot: true });
        break;
      }
      case 'S03_PLUGGED_AND_RELIEVED': {
        const lift = smooth(9.0, 9.6, t);
        const settle = smooth(10.6, 12.8, t);
        const hand = new THREE.Vector3().lerpVectors(HAND.cable, HAND.phone, lift).lerp(HAND.rest, settle * 0.7);
        poseSeated(t, { rightHand: hand, spineLean: 0.20 - 0.06 * settle, gaze: HAND.phone, breathAmp: 0.032 });
        break;
      }
      case 'S04_ACCESSORY_SHRINE':
        poseSeated(t, { rightHand: HAND.shrine, spineLean: 0.22, gaze: HAND.shrine, fingerCurl: 0.6 });
        break;
      case 'S05_WHAT_IS_YOUR_BATTERY': {
        // he leans in over the nightstand, both hands around the phone, screen up at his face
        const lean = smooth(19.7, 20.9, t);
        poseSeated(t, {
          rightHand: new THREE.Vector3().lerpVectors(HAND.rest, new THREE.Vector3(-0.505, 0.640, 1.300), lean),
          leftHand: new THREE.Vector3().lerpVectors(HAND.lap, new THREE.Vector3(-0.360, 0.635, 1.290), lean),
          spineLean: 0.22 * lean, gaze: new THREE.Vector3(-0.470, 0.575, 1.230), breathAmp: 0.016,
        });
        break;
      }
      case 'S06_EYE_REFLECTION': {
        // the screen is the only light on his face
        poseSeated(t, {
          rightHand: new THREE.Vector3(-0.505, 0.640, 1.300),
          leftHand: new THREE.Vector3(-0.360, 0.635, 1.290),
          spineLean: 0.26, gaze: new THREE.Vector3(-0.470, 0.575, 1.230), breathAmp: 0.008,
        });
        break;
      }
      case 'S07_THREE_PERCENT_GHOSTS':
        poseSeated(t, { rightHand: HAND.shrine, spineLean: 0.26 + 0.03 * Math.sin(t * 1.1), gaze: HAND.shrine, breathAmp: 0.026 });
        break;
      case 'S08_NO_WARNING_LIGHT':
        poseSeated(t, { rightHand: HAND.fall, spineLean: 0.30, gaze: new THREE.Vector3(0.2, 0.9, 2.4), breathAmp: 0.032 });
        break;
      case 'S09_PHONE_OUTLIVES':
      case 'S10_PLUG_YOURSELF_IN': {
        // The turn is a BODY event: he stands, crosses to the lamp, and reaches for the switch.
        // (The phone stays on the nightstand, charging itself to 100%.)
        const rise = smooth(42.55, 43.9, t);
        const step = smooth(44.3, 46.4, t);
        const reach = smooth(46.35, 47.8, t);
        if (rise < 0.02) {
          poseSeated(t, { rightHand: HAND.lap, leftHand: HAND.fall, spineLean: 0.30, gaze: new THREE.Vector3(-0.55, 0.62, 1.40), breathAmp: 0.024 });
          break;
        }
        const x = 0.08 + (-0.30 - 0.08) * step;
        const z = 1.05 + (1.02 - 1.05) * step;
        const hand = new THREE.Vector3().lerpVectors(
          new THREE.Vector3(-0.22, 0.98, 1.10), HAND.lamp, reach
        );
        poseStanding(t, {
          x, z, yaw: -0.62 + 0.30 * step,
          rightHand: hand,
          leftHand: new THREE.Vector3(-0.34, 0.96, 1.14),
          gaze: new THREE.Vector3(SET.lamp.x, 1.40, SET.lamp.z),
        });
        break;
      }
      case 'S11_PHONE_FACE_DOWN':
        poseStanding(t, { x: -0.30, z: 1.02, yaw: -0.32, rightHand: new THREE.Vector3(-0.16, 0.96, 1.20), leftHand: new THREE.Vector3(-0.30, 0.94, 1.22), gaze: new THREE.Vector3(-0.55, 0.62, 1.36) });
        break;
      default:
        poseStanding(t, { x: -0.30, z: 1.02, yaw: -0.32, rightHand: new THREE.Vector3(-0.16, 0.96, 1.20), leftHand: new THREE.Vector3(-0.30, 0.94, 1.22), gaze: new THREE.Vector3(-0.55, 0.62, 1.36) });
    }
  }

  // expose for the director
  let currentExposure = 1.55;
  let lastShotId = null;

  function update(f, shot, t) {
    const shotId = shot ? shot.id : 'S01_SCREEN_ONE_PERCENT';
    lastShotId = shotId;
    const ph = phoneStateAt(t);
    poseForShot(shotId, t);
    if (char.hair) {
      // IK writes bone locals AFTER the last matrix pass, so refresh the chain before reading it
      char.rig.updateMatrixWorld(true);
      char.hair.headBone.getWorldPosition(char.hair.group.position);
      char.rig.getWorldQuaternion(char.hair.group.quaternion);
      char.hair.group.rotation.y += 0;   // rig yaw only: the crop must stay level with the world
    }

    // ---- phone: nightstand -> lifted into his hands for the accusation -> docked -> face down
    const held = 0;
    const docked = ph.docked;
    phone.group.position.set(
      lerp(SET.phoneFlat.x, SET.dock.x, docked),
      lerp(SET.phoneFlat.y, SET.dock.y + 0.070, docked),
      lerp(SET.phoneFlat.z, SET.dock.z, docked)
    );

    phone.screen.rotation.x = lerp(-Math.PI / 2, 0, Math.max(docked, held));
    const sd = Math.max(docked, held);
    phone.screen.position.set(0, lerp(PHONE_D / 2 + 0.0009, 0.0009, sd), lerp(0, PHONE_D / 2 + 0.0009, sd));
    phone.drawScreen(ph);
    // the screen is the only emitter in the film: its emissive tracks the state
    const sOn = ph.screenOn * (ph.percent <= 5 ? 1.0 : 0.92);
    const ex = 3.4 * sOn;
    phone.screenMat.uniforms.uEmissive.value.set(
      ex * (ph.percent <= 5 ? 1.00 : 0.80),
      ex * (ph.percent <= 5 ? 0.30 : 1.00),
      ex * (ph.percent <= 5 ? 0.22 : 0.82),
    );

    const lowRed = ph.percent <= 5;
    phone.practical.color.set(lowRed ? '#FF5A4A' : (ph.charging ? '#9AF7C6' : '#BFE9FF'));
    phone.practical.intensity = (shotId === 'S09_PHONE_OUTLIVES' ? 0.55 : 0.30) * ph.glow;

    // ---- lamp: off until the turn
    const lampOn = smooth(47.95, 48.55, t);
    const warm = smooth(48.0, 49.4, t);
    lamp.spot.intensity = 3.0 * lampOn;
    lamp.fill.intensity = 1.4 * lampOn;
    lamp.bulbMat.uniforms.uEmissive.value.set(1.0 * lampOn, 0.72 * lampOn, 0.42 * lampOn);
    lamp.shadeMat.uniforms.uEmissive.value.set(0.42 * lampOn, 0.30 * lampOn, 0.17 * lampOn);

    // ---- window: cold sodium, constant
    win.sky.material.uniforms.uEmissive.value.set(0.055, 0.075, 0.115);
    win.slatMat.uniforms.uEmissive.value.set(0.09, 0.13, 0.20);

    // ---- dust
    motes.material.opacity = 0.10 + 0.18 * lampOn;
    const arr = moteGeo.attributes.position;
    for (let i = 0; i < moteCount; i++) {
      let y = arr.getY(i) + 0.00042 + 0.00025 * Math.sin(t * 0.7 + i);
      if (y > 2.3) y = 0.15;
      arr.setY(i, y);
    }
    arr.needsUpdate = true;

    // ---- live eye anchor from the head bone
    const headBone = char.actor.bones.Head;
    if (headBone) {
      const hp = headBone.getWorldPosition(new THREE.Vector3());
      const hq = headBone.getWorldQuaternion(new THREE.Quaternion());
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(hq);
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(hq);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hq);
      eyeAnchor.copy(hp)
        .addScaledVector(right, 0.030)
        .addScaledVector(fwd, 0.078)
        .addScaledVector(up, 0.012);
    }

    // ---- lighting: the room lives on the shared uniforms
    const U = SHARED_LIGHT_UNIFORMS;
    const P = POINT_LIGHTS;
    const setC = (v, hex, amt) => v.value.set(hex).multiplyScalar(amt);

    const warmMix = warm;
    const keyDir = new THREE.Vector3(0.35, 0.72, 0.60);
    switch (shotId) {
      case 'S01_SCREEN_ONE_PERCENT':
        setC(U.uKeyColor, '#FF6A55', 0.10);
        setC(U.uFillColor, '#1B2230', 0.06);
        setC(U.uRimLightCol, '#FF8A7A', 0.05);
        setC(U.uSkyColor, '#0b0a0c', 0.30);
        setC(U.uGroundColor, '#0a0708', 0.06);
        keyDir.set(0.06, 0.96, 0.28);
        currentExposure = 1.89;
        break;
      case 'S02_HAND_SNAPS_TO_CABLE':
        setC(U.uKeyColor, '#8FB4E0', 0.26 + 0.30 * warmMix);
        setC(U.uFillColor, '#2A3648', 0.16);
        setC(U.uRimLightCol, '#C8DCF0', 0.14);
        setC(U.uSkyColor, '#12161d', 0.34);
        setC(U.uGroundColor, '#171209', 0.10);
        keyDir.set(0.30, 0.55, 0.78);
        currentExposure = 1.63;
        break;
      case 'S03_PLUGGED_AND_RELIEVED':
        setC(U.uKeyColor, '#9CC4EC', 0.34 + 0.26 * warmMix);
        setC(U.uFillColor, '#2A3648', 0.20);
        setC(U.uRimLightCol, '#CFE4F8', 0.16);
        setC(U.uSkyColor, '#141922', 0.36);
        setC(U.uGroundColor, '#171209', 0.12);
        keyDir.set(0.24, 0.58, 0.78);
        currentExposure = 1.58;
        break;
      case 'S04_ACCESSORY_SHRINE':
        setC(U.uKeyColor, '#BFD8F2', 0.30 + 0.22 * warmMix);
        setC(U.uFillColor, '#2C3A4C', 0.18);
        setC(U.uRimLightCol, '#D8E8F8', 0.14);
        setC(U.uSkyColor, '#161c24', 0.34);
        setC(U.uGroundColor, '#181309', 0.12);
        keyDir.set(0.16, 0.78, 0.60);
        currentExposure = 1.55;
        break;
      case 'S05_WHAT_IS_YOUR_BATTERY':
        setC(U.uKeyColor, '#8AD8B4', 0.30);
        setC(U.uFillColor, '#1C2A2A', 0.10);
        setC(U.uRimLightCol, '#B8F0D8', 0.12);
        setC(U.uSkyColor, '#0c1113', 0.28);
        setC(U.uGroundColor, '#08100c', 0.08);
        keyDir.set(0.10, -0.55, 0.83);   // under-light from the phone in his hand
        currentExposure = 1.77;
        break;
      case 'S06_EYE_REFLECTION':
        setC(U.uKeyColor, '#7FD0AC', 0.26);
        setC(U.uFillColor, '#141d1d', 0.10);
        setC(U.uRimLightCol, '#FF8A72', 0.16);
        setC(U.uSkyColor, '#0a0f10', 0.26);
        setC(U.uGroundColor, '#070d0a', 0.06);
        keyDir.set(0.18, -0.30, 0.94);
        currentExposure = 1.80;
        break;
      case 'S07_THREE_PERCENT_GHOSTS':
        setC(U.uKeyColor, '#A8C2DC', 0.26);
        setC(U.uFillColor, '#232E3C', 0.16);
        setC(U.uRimLightCol, '#9CC4DA', 0.12);
        setC(U.uSkyColor, '#11161d', 0.30);
        setC(U.uGroundColor, '#101009', 0.10);
        keyDir.set(0.30, 0.52, 0.80);
        currentExposure = 1.55;
        break;
      case 'S08_NO_WARNING_LIGHT':
        setC(U.uKeyColor, '#93AAC2', 0.22);
        setC(U.uFillColor, '#1E2732', 0.16);
        setC(U.uRimLightCol, '#8FB4C8', 0.10);
        setC(U.uSkyColor, '#0d1116', 0.28);
        setC(U.uGroundColor, '#0c0d0a', 0.10);
        keyDir.set(0.50, 0.40, 0.75);
        currentExposure = 1.49;
        break;
      case 'S09_PHONE_OUTLIVES':
        setC(U.uKeyColor, '#7EE8B0', 0.22 + 0.14 * warmMix);
        setC(U.uFillColor, '#16241d', 0.10);
        setC(U.uRimLightCol, '#CFF7E2', 0.14);
        setC(U.uSkyColor, '#0a1210', 0.26);
        setC(U.uGroundColor, '#08100a', 0.08);
        keyDir.set(0.10, 0.86, 0.48);
        currentExposure = 1.71;
        break;
      case 'S10_PLUG_YOURSELF_IN':
        setC(U.uKeyColor, '#FFC08A', 0.40 + 0.50 * warmMix);
        setC(U.uFillColor, '#3A3026', 0.22);
        setC(U.uRimLightCol, '#FFDCB4', 0.16);
        setC(U.uSkyColor, '#1c1610', 0.34);
        setC(U.uGroundColor, '#241a10', 0.18);
        keyDir.set(0.72, 0.46, -0.50);
        currentExposure = 1.64;
        break;
      case 'S11_PHONE_FACE_DOWN':
        setC(U.uKeyColor, '#FFC894', 0.55 + 0.45 * warmMix);
        setC(U.uFillColor, '#3E3428', 0.26);
        setC(U.uRimLightCol, '#FFE2B4', 0.16);
        setC(U.uSkyColor, '#201811', 0.34);
        setC(U.uGroundColor, '#2a1d12', 0.20);
        keyDir.set(0.66, 0.52, -0.54);
        currentExposure = 1.61;
        break;
      default:
        setC(U.uKeyColor, '#FFC894', 0.50 + 0.40 * warmMix);
        setC(U.uFillColor, '#33291f', 0.20);
        setC(U.uRimLightCol, '#FFE2B4', 0.12);
        setC(U.uSkyColor, '#1a140e', 0.30);
        setC(U.uGroundColor, '#241a10', 0.18);
        keyDir.set(0.55, 0.62, -0.55);
        currentExposure = 1.58;
    }
    U.uKeyDir.value.copy(keyDir).normalize();
    U.uFillDir.value.set(-0.55, 0.35, -0.40).normalize();
    U.uRimDir.value.set(-0.65, 0.30, 0.62).normalize();
    U.uFogColor.value.set(0.012 + 0.010 * warmMix, 0.014 + 0.008 * warmMix, 0.020 + 0.004 * warmMix);
    U.uFogStart.value = 1.2;
    U.uFogRange.value = 6.5;
    U.uShadowStrength.value = 0.78;

    // practicals that actually light the room
    P.uPoint0Pos.value.set(SET.lamp.x, 1.40, SET.lamp.z);
    P.uPoint0Color.value.set(1.0, 0.66, 0.34).multiplyScalar(0.055 * lampOn);
    P.uPoint0Range.value = 2.8;
    P.uPoint0Down.value.set(0.12, -1, 0.10).normalize();

    const pw = phone.group.getWorldPosition(new THREE.Vector3());
    P.uPoint1Pos.value.copy(pw).add(new THREE.Vector3(0, 0.014, 0));
    if (lowRed) P.uPoint1Color.value.set(1.0, 0.20, 0.14).multiplyScalar(0.075 * ph.glow);
    else P.uPoint1Color.value.set(0.45, 1.0, 0.70).multiplyScalar(0.055 * ph.glow);
    P.uPoint1Range.value = 1.2;
    P.uPoint1Down.value.set(0, docked > 0.5 ? 0.15 : 1, docked > 0.5 ? 1 : 0);

    P.uPoint2Pos.value.set(-0.20, 1.30, 2.54);
    P.uPoint2Color.value.set(0.50, 0.64, 1.0).multiplyScalar(0.020);
    P.uPoint2Range.value = 3.4;
    P.uPoint2Down.value.set(0.10, -0.40, -1).normalize();

    windowKey.intensity = 0.55;
    coolFill.intensity = 0.18;

    // shadow focus on whatever the shot is about
    const focus = new THREE.Vector3(0.10, 0.90, 1.20);
    if (shotId === 'S01_SCREEN_ONE_PERCENT' || shotId === 'S02_HAND_SNAPS_TO_CABLE') focus.set(-0.46, 0.58, 1.24);
    else if (shotId === 'S04_ACCESSORY_SHRINE') focus.set(-0.60, 0.58, 1.28);
    else if (shotId === 'S05_WHAT_IS_YOUR_BATTERY' || shotId === 'S06_EYE_REFLECTION') focus.set(0.15, 1.16, 1.12);
    else if (shotId === 'S09_PHONE_OUTLIVES') focus.set(-0.55, 0.64, 1.40);
    else if (shotId === 'S10_PLUG_YOURSELF_IN') focus.set(-0.86, 1.10, 1.56);
    else if (shotId === 'S11_PHONE_FACE_DOWN' || shotId === 'S12_ONE_PERCENT_TITLE') focus.set(0.15, 1.20, 1.30);
    shadowRig.updateShadowMap(scene, focus, 55.0);
  }

  // ---- audit helpers (framing + world state, used by the renderer preflight)
  function auditWorld() {
    const b = char.actor.bones;
    const w = (n) => { const bn = b[n]; return bn ? bn.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3)) : null; };
    return { head: w('Head'), neck: w('Neck'), spine: w('Spine2') || w('Spine1'), hips: w('Hips'), rightHand: w('RightHand'), footL: w('LeftFoot') };
  }

  function auditSubjects(proj) {
    const out = {};
    const put = (k, v) => { out[k] = proj(v); };
    const b = char.actor.bones;
    if (b.Head) put('head', b.Head.getWorldPosition(new THREE.Vector3()));
    if (b.Spine1) put('torso', b.Spine1.getWorldPosition(new THREE.Vector3()));
    if (b.RightHand) put('hand', b.RightHand.getWorldPosition(new THREE.Vector3()));
    put('phone', new THREE.Vector3(SET.phoneFlat.x, SET.phoneFlat.y, SET.phoneFlat.z));
    put('dock', new THREE.Vector3(SET.dock.x, SET.dock.y + 0.07, SET.dock.z));
    put('lamp', new THREE.Vector3(SET.lamp.x, 1.36, SET.lamp.z));
    put('eye', eyeAnchor.clone());
    return out;
  }

  return {
    scene,
    root: scene,
    char,
    phone,
    lamp,
    update,
    getExposure: () => currentExposure,
    get currentShotId() { return lastShotId; },
    // live look targets: measured from the actor, so a framing rule always has a real subject
    lookTargetFor(shotId) {
      const b = char.actor.bones;
      const wp = (n, fb) => (b[n] ? b[n].getWorldPosition(new THREE.Vector3()) : fb.clone());
      const head = wp('Head', new THREE.Vector3(0.13, 1.27, 1.08));
      const chest = wp('Spine2', new THREE.Vector3(0.14, 1.02, 1.06));
      const hand = wp('RightHand', new THREE.Vector3(-0.30, 0.72, 1.13));
      const down = new THREE.Vector3(0, 0.02, 0);
      switch (shotId) {
        case 'S01_SCREEN_ONE_PERCENT':
        case 'S06_EYE_REFLECTION':
          return phone.group.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.012, 0));
        case 'S02_HAND_SNAPS_TO_CABLE':
          return hand.clone().lerp(new THREE.Vector3(-0.512, 0.583, 1.196), 0.45).add(new THREE.Vector3(0, 0.02, 0));
        case 'S04_ACCESSORY_SHRINE':
          return new THREE.Vector3(-0.62, 0.575, 1.28);
        case 'S09_PHONE_OUTLIVES':
          return phone.group.getWorldPosition(new THREE.Vector3());
        case 'S10_PLUG_YOURSELF_IN':
          return lamp.bulb.getWorldPosition(new THREE.Vector3()).lerp(hand, 0.35);
        case 'S05_WHAT_IS_YOUR_BATTERY':
        case 'S06_EYE_REFLECTION':
          return new THREE.Vector3(-0.470, 0.600, 1.240);
        case 'S12_ONE_PERCENT_TITLE':
          return chest.clone().add(new THREE.Vector3(0, 0.30, 0));
        case 'S03_PLUGGED_AND_RELIEVED':
        case 'S07_THREE_PERCENT_GHOSTS':
        case 'S08_NO_WARNING_LIGHT':
        case 'S11_PHONE_FACE_DOWN':
          return chest.clone().add(new THREE.Vector3(0, 0.06, 0));
        default:
          return head.clone();
      }
    },
    auditWorld,
    auditSubjects,
    eyeAnchor,
  };
}
