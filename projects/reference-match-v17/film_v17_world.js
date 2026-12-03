/**
 * V17 "Copy Chain" — the 3D world.
 *
 * One real room (concrete floor, slat wall, ceiling practicals, dust, haze) is
 * shared by every shot. The narrator beats put the rigged human actor in it; the
 * insert shots place a CG prop or a typographic slab in the same room so the
 * whole film reads as one location instead of nine unrelated graphics.
 */
import * as THREE from 'three';
import { makeImaxMaterial } from '/tools/monarch-v6-imax-sdk/core/pbr_shadow_sdk.js';
import {
  createLoopLockedDustMotes,
  createVolumetricLightBlade,
} from '/tools/monarch-v6-imax-sdk/core/vfx_physics_sdk.js';
import { shotAt, shotProgress, VO_LINES, visemeAt } from './film_v17.js';

import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const ACTOR_URL = '/projects/log-kya-kahenge-godv2/assets_glb/actor_desi_rig_v15.glb';

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function textPlane(lines, { w = 2.2, h = 1.24, bg = '#0b1016', accent = '#7ef0d8' } = {}) {
  const CW = 1024;
  const CH = Math.round((CW * h) / w);
  const cv = document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, CW, CH);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, CW - 12, CH - 12);
  ctx.fillStyle = accent;
  ctx.fillRect(6, 6, 10, CH - 12);
  ctx.fillStyle = '#f4f8fb';
  ctx.textBaseline = 'top';
  lines.forEach((ln, i) => {
    ctx.font = `${ln.weight || 700} ${ln.size || 64}px "Space Grotesk", sans-serif`;
    ctx.fillStyle = ln.color || '#f4f8fb';
    ctx.fillText(ln.t, 46, 48 + i * (ln.size || 64) * 1.32);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function slab(texture, w, h) {
  // cards are flat, unlit graphic planes: crisp type, no lighting maths to fight
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: true, side: THREE.DoubleSide })
  );
  m.renderOrder = 6;
  return m;
}

/** rounded panel + border + rows, drawn straight into a canvas texture */
function cardTexture(rows, { w = 1.6, h = 1.0, accent = '#7ef0d8', bg = 'rgba(9,14,19,0.94)' } = {}) {
  const CW = 1024;
  const CH = Math.round((CW * h) / w);
  const cv = document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const ctx = cv.getContext('2d');
  const r = 26;
  ctx.beginPath();
  ctx.roundRect(4, 4, CW - 8, CH - 8, r);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(18, 18, 12, CH - 36, 6);
  ctx.fill();

  let y = 54;
  for (const ln of rows) {
    const size = ln.size || 62;
    ctx.font = `${ln.weight || 700} ${size}px "Space Grotesk", sans-serif`;
    ctx.fillStyle = ln.color || '#f4f8fb';
    ctx.textBaseline = 'top';
    ctx.fillText(ln.t, 54, y);
    y += size * 1.30;
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}


/**
 * Visible frame width (in metres) at a given distance, for this 9:16 camera.
 * Every insert prop is sized from this so a card can never crop.
 */
function frameWidthAt(dist, fovDeg, aspect = 1080 / 1920) {
  const halfV = Math.tan((fovDeg * Math.PI) / 360);
  return 2 * halfV * aspect * dist;
}

// insert shots all share this geometry: content plane 1.0 m from the lens
const INSET = { camZ: 0.55, z: -0.45, fov: 50 };
const INSET_W = frameWidthAt(INSET.camZ - INSET.z, INSET.fov); // ~0.525 m

// ---------------------------------------------------------------------------
// the room
// ---------------------------------------------------------------------------
export function buildRoom(scene) {
  const room = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    makeImaxMaterial({ color: '#4a4640', specular: '#8f8578', specPower: 0.35, rimTint: [0.45, 0.40, 0.34], rimStrength: 0.10 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  // a large, soft studio wall — a lit cyclorama, not a cage
  const wallCv = document.createElement('canvas');
  wallCv.width = 512; wallCv.height = 512;
  const wctx = wallCv.getContext('2d');
  const wg = wctx.createLinearGradient(0, 0, 0, 512);
  wg.addColorStop(0, '#20262c');
  wg.addColorStop(0.45, '#565f68');
  wg.addColorStop(0.75, '#333a41');
  wg.addColorStop(1, '#191d21');
  wctx.fillStyle = wg;
  wctx.fillRect(0, 0, 512, 512);
  const wr = rng(3311);
  for (let i = 0; i < 2600; i++) {
    wctx.fillStyle = `rgba(255,255,255,${wr() * 0.016})`;
    wctx.fillRect(wr() * 512, wr() * 512, 2, 2);
  }
  const wallTex = new THREE.CanvasTexture(wallCv);
  wallTex.colorSpace = THREE.SRGBColorSpace;
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 6),
    new THREE.MeshBasicMaterial({ map: wallTex })
  );
  wall.position.set(0, 2.6, -3.15);
  room.add(wall);

  // two vertical practical strips, far left and right, for depth
  for (const sx of [-2.9, 2.9]) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 3.2, 0.06),
      makeImaxMaterial({ color: '#d8e8f4', emissive: '#6fa8c8', specular: '#ffffff', specPower: 1.0 })
    );
    strip.position.set(sx, 1.7, -2.95);
    room.add(strip);
  }

  scene.fog = new THREE.FogExp2('#15171a', 0.012);
  scene.add(room);

  const dust = createLoopLockedDustMotes({
    count: 120, radius: 0.011, color: '#cfe6ff', loopDurationS: 24,
    bounds: { x0: -2.4, xSpan: 4.8, y0: 0.2, ySpan: 3.0, z0: -2.4, zSpan: 3.4 },
  });
  scene.add(dust.mesh);

  return { room, dust };
}

export function buildLights(scene) {
  const key = new THREE.SpotLight('#fff6ec', 78, 16, 0.92, 0.60, 1.25);
  key.position.set(1.9, 3.0, 1.6);
  key.target.position.set(0.05, 1.25, -0.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0006;
  scene.add(key, key.target);

  const rim = new THREE.SpotLight('#9fd8ef', 22, 14, 0.80, 0.55, 1.8);
  rim.position.set(-2.4, 2.6, -1.9);
  rim.target.position.set(0, 1.3, 0);
  scene.add(rim, rim.target);

  const fill = new THREE.PointLight('#8fa6b8', 20, 9, 2);
  fill.position.set(-1.5, 1.4, 1.8);
  scene.add(fill);

  scene.add(new THREE.AmbientLight('#4a4038', 0.5));

  const practical = new THREE.PointLight('#bfe9ff', 10, 2.6, 2);
  practical.position.set(0.05, 1.30, 0.60);
  scene.add(practical);

  const blade = createVolumetricLightBlade({ color: '#bfe4ff', intensity: 0.15, length: 640, width: 220 });
  blade.scale.setScalar(0.0072);
  blade.position.set(1.5, 1.05, -1.5);
  blade.rotation.z = 0.30;
  scene.add(blade);

  return { key, rim, fill };
}

// ---------------------------------------------------------------------------
// actor: load, auto-fit, aim-based posing, viseme jaw
// ---------------------------------------------------------------------------
export async function loadActor(scene) {
  const gltf = await new Promise((res, rej) =>
    new GLTFLoader().load(ACTOR_URL, res, undefined, rej)
  );
  const root = gltf.scene;
  const bones = {};
  root.traverse((o) => {
    if (o.isBone) {
      bones[o.name.replace(/^mixamorig:?/, '')] = o;
      o.frustumCulled = false;
    }
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      if (o.material) {
        const m = o.material;
        m.roughness = Math.min(1, (m.roughness ?? 0.7) * 1.05);
        m.envMapIntensity = 1.0;
        if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
      }
    }
  });

  // auto-fit to 1.78 m and drop the feet on the floor
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const fit = size.y > 1e-6 ? 1.78 / size.y : 1;
  root.scale.setScalar(fit);
  root.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(root);
  root.position.y -= box2.min.y;

  // rest pose is a T-pose; keep a copy so every frame starts clean
  const rest = {};
  for (const k of Object.keys(bones)) rest[k] = bones[k].quaternion.clone();

  scene.add(root);

  // re-colour the light garments into a dark slate jacket (reference look)
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m.color) continue;
      const l = m.color.r * 0.2126 + m.color.g * 0.7152 + m.color.b * 0.0722;
      if (l > 0.55) m.color.setRGB(0.16, 0.19, 0.24);
    }
  });

  const state = { root, bones, rest, fit, size, height: 1.78 };
  return state;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _qd = new THREE.Quaternion();
const _qw = new THREE.Quaternion();
const _pq = new THREE.Quaternion();

/** rotate `bone` so the vector to `child` points along `dir` (world space) */
function aim(actor, bone, child, dir) {
  const b = actor.bones[bone];
  const c = actor.bones[child];
  if (!b || !c) return;
  actor.root.updateMatrixWorld(true);
  const pw = _a.setFromMatrixPosition(b.matrixWorld).clone();
  const cw = _b.setFromMatrixPosition(c.matrixWorld).clone();
  const cur = cw.sub(pw).normalize();
  _qd.setFromUnitVectors(cur, dir.clone().normalize());
  b.getWorldQuaternion(_qw);
  const nw = _qd.clone().multiply(_qw);
  b.parent.getWorldQuaternion(_pq);
  b.quaternion.copy(_pq.invert().multiply(nw));
  b.updateMatrixWorld(true);
}

function nudge(actor, bone, rx, ry, rz) {
  const b = actor.bones[bone];
  if (!b) return;
  b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')));
  b.updateMatrixWorld(true);
}

const MOUTH_BONES = ['Jaw', 'Jaw_01', 'Jaw.001', 'jaw'];

export function resetActor(actor) {
  for (const k of Object.keys(actor.rest)) actor.bones[k].quaternion.copy(actor.rest[k]);
  actor.root.updateMatrixWorld(true);
}

/**
 * Pose the narrator for a frame.
 * @param t seconds inside the shot (so poses are cut-fresh, never carry over)
 * @param voice {open, vis} mouth shape
 * @param opts {gesture: 0..1, lean: rad}
 */
export function poseNarrator(actor, t, voice = { open: 0 }, opts = {}) {
  resetActor(actor);
  const breath = Math.sin(t * 1.9) * 0.5 + 0.5;
  const g = opts.gesture ?? 0.6;

  nudge(actor, 'Spine', 0.010 * breath, 0, 0);
  nudge(actor, 'Spine1', 0.013 * breath, 0, 0);
  nudge(actor, 'Spine2', 0.011 * breath, 0, 0);

  // arms: down at the sides, forearms forward, hands doing the talking
  const sway = Math.sin(t * 1.35);
  aim(actor, 'RightArm', 'RightForeArm', new THREE.Vector3(0.34, -1.0, 0.16));
  aim(actor, 'LeftArm', 'LeftForeArm', new THREE.Vector3(-0.30, -1.0, 0.20));
  aim(actor, 'RightArm', 'RightForeArm', new THREE.Vector3(0.34 + sway * 0.05, -1.0, 0.16 + g * 0.35));
  aim(actor, 'LeftArm', 'LeftForeArm', new THREE.Vector3(-0.30 - sway * 0.05, -1.0, 0.20 + g * 0.45));
  aim(actor, 'RightForeArm', 'RightHand', new THREE.Vector3(0.12, -0.55 + g * 0.55, 0.80));
  aim(actor, 'LeftForeArm', 'LeftHand', new THREE.Vector3(-0.14, -0.42 + g * 0.62 + sway * 0.05, 0.92));
  aim(actor, 'RightHand', 'RightHandMiddle3', new THREE.Vector3(0.14, 0.16, 1.0));
  aim(actor, 'LeftHand', 'LeftHandMiddle3', new THREE.Vector3(-0.12, 0.20, 1.0));

  // head: mostly to camera, small life, plus a lean into the line
  nudge(actor, 'Neck', -0.02 + Math.sin(t * 1.2) * 0.025, Math.sin(t * 0.8) * 0.05, 0);
  nudge(actor, 'Head', Math.sin(t * 1.0) * 0.04 + (opts.lean || 0), Math.sin(t * 0.65 + 1.1) * 0.075, Math.sin(t * 1.5) * 0.02);

  // jaw: if the rig exposes one, drive it; otherwise the head nod carries it
  const jawY = MOUTH_BONES.map((n) => actor.bones[n]).find(Boolean);
  if (jawY) {
    jawY.quaternion.copy(actor.rest[jawY.name] || jawY.quaternion);
    jawY.rotateX((voice.open || 0) * 0.30);
  }
  actor.root.updateMatrixWorld(true);
}

// ---------------------------------------------------------------------------
// insert-scene props
// ---------------------------------------------------------------------------
export function buildProps(scene) {
  const props = {};

  // ---- phone (hook + beacon) ----
  const phone = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(INSET_W * 0.30, INSET_W * 0.61, 0.014),
    makeImaxMaterial({ color: '#0d1218', specular: '#dfefff', specPower: 1.0 })
  );
  phone.add(body);

  const scrCv = document.createElement('canvas');
  scrCv.width = 512; scrCv.height = 1064;
  const sctx = scrCv.getContext('2d');
  const sg = sctx.createLinearGradient(0, 0, 0, 1064);
  sg.addColorStop(0, '#0b3b52');
  sg.addColorStop(0.5, '#0d5f7d');
  sg.addColorStop(1, '#08283a');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 512, 1064);
  sctx.strokeStyle = 'rgba(160,240,255,0.55)';
  sctx.lineWidth = 6;
  sctx.strokeRect(18, 18, 476, 1028);
  sctx.fillStyle = '#f2d9c2';
  sctx.fillRect(58, 150, 396, 300);
  sctx.fillStyle = '#8fb6c9';
  sctx.beginPath(); sctx.arc(160, 250, 42, 0, Math.PI * 2); sctx.fill();
  sctx.fillStyle = '#7d9c86';
  sctx.beginPath();
  sctx.moveTo(58, 450); sctx.lineTo(200, 300); sctx.lineTo(300, 400);
  sctx.lineTo(360, 340); sctx.lineTo(454, 450); sctx.closePath(); sctx.fill();
  sctx.fillStyle = '#eaffff';
  sctx.font = '800 56px "Space Grotesk", sans-serif';
  sctx.fillText('DELETED', 58, 570);
  sctx.fillStyle = '#9fd8ef';
  sctx.font = '500 34px "Space Grotesk", sans-serif';
  sctx.fillText('reference removed', 58, 634);
  sctx.fillText('5 copies remain', 58, 688);
  const scrTex = new THREE.CanvasTexture(scrCv);
  scrTex.colorSpace = THREE.SRGBColorSpace;

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(INSET_W * 0.272, INSET_W * 0.565),
    new THREE.MeshBasicMaterial({ map: scrTex })
  );
  screen.position.z = 0.0082;
  phone.add(screen);
  phone.userData.screen = screen;
  scene.add(phone);
  props.phone = phone;

  // ---- gallery grid ----
  const grid = new THREE.Group();
  const tileTex = cardTexture(
    [
      { t: 'DELETED', size: 74, weight: 800, color: '#ff7a6b' },
      { t: 'reference', size: 44, weight: 500, color: '#9fb4c4' },
      { t: 'removed', size: 44, weight: 500, color: '#9fb4c4' },
    ],
    { w: 1, h: 1, accent: '#ff7a6b' }
  );
  const tileW = INSET_W * 0.205;
  const step = INSET_W * 0.232;
  for (let i = 0; i < 12; i++) {
    const tile = slab(tileTex, tileW, tileW * 0.82);
    tile.position.set(-step * 1.5 + (i % 4) * step, step * 0.98 - Math.floor(i / 4) * step * 0.92, 0);
    tile.userData.idx = i;
    grid.add(tile);
  }
  grid.position.set(0, 1.30, INSET.z);
  scene.add(grid);
  props.grid = grid;

  // ---- server rack ----
  const rack = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const drive = new THREE.Mesh(
      new THREE.BoxGeometry(INSET_W * 0.62, INSET_W * 0.155, 0.16),
      makeImaxMaterial({ color: '#1c242b', specular: '#bcd3e4', specPower: 0.7 })
    );
    drive.position.set(0, 1.30 + (i - 2) * 0.105, 0);
    drive.castShadow = true; drive.receiveShadow = true;
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.0075, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#7dffe0' })
    );
    led.position.set(INSET_W * 0.24, 0, 0.083);
    drive.add(led);
    rack.add(drive);
  }
  rack.position.set(0, 0, INSET.z);
  scene.add(rack);
  props.rack = rack;

  // ---- copy cards ----
  const cardCopy = [
    { id: '01', name: 'GALLERY APP' },
    { id: '02', name: 'CHAT APP' },
    { id: '03', name: 'CLOUD ACCOUNT' },
    { id: '04', name: 'BACKUP DRIVE' },
    { id: '05', name: 'SCREENSHOTS' },
  ];
  props.cards = cardCopy.map((c) => {
    const tex = cardTexture(
      [
        { t: `COPY ${c.id}`, size: 88, weight: 800, color: '#7ef0d8' },
        { t: c.name, size: 62, weight: 700 },
        { t: 'status: still there', size: 38, weight: 500, color: '#9fb4c4' },
      ],
      { w: 1.6, h: 1.0, accent: '#7ef0d8' }
    );
    const s = slab(tex, INSET_W * 0.62, INSET_W * 0.62 * 0.62);
    s.position.set(0, 1.44, INSET.z);
    s.visible = false;
    scene.add(s);
    return s;
  });

  // ---- chain: the phone on top, five owners hanging off it ----
  // Drawn as an unlit diagram so it is legible at any exposure: this is
  // information design, not a lit interior.
  const chain = new THREE.Group();
  const CW = 1080, CH = Math.round(1080 * 0.62);
  const dc = document.createElement('canvas');
  dc.width = CW; dc.height = CH;
  const dctx = dc.getContext('2d');

  // hub
  const hubX = CW / 2, hubY = 96;
  dctx.strokeStyle = '#7ef0d8';
  dctx.lineWidth = 5;
  dctx.beginPath();
  dctx.roundRect(hubX - 150, hubY - 58, 300, 104, 22);
  dctx.stroke();
  dctx.fillStyle = '#0b1116';
  dctx.fill();
  dctx.fillStyle = '#7ef0d8';
  dctx.font = '800 52px "Space Grotesk", sans-serif';
  dctx.textAlign = 'center';
  dctx.textBaseline = 'middle';
  dctx.fillText('YOUR PHOTO', hubX, hubY - 6);
  dctx.font = '500 30px "Space Grotesk", sans-serif';
  dctx.fillStyle = '#9fb4c4';
  dctx.fillText('ek asli file', hubX, hubY + 34);

  // five owner cards
  const cardW = 168, gap = 26;
  const totalW = cardW * 5 + gap * 4;
  const startX = (CW - totalW) / 2 + cardW / 2;
  const cardY = CH - 190;
  for (let i = 0; i < 5; i++) {
    const x = startX + i * (cardW + gap);
    dctx.strokeStyle = 'rgba(255,209,135,0.85)';
    dctx.lineWidth = 4;
    dctx.beginPath();
    dctx.roundRect(x - cardW / 2, cardY - 58, cardW, 132, 16);
    dctx.fillStyle = 'rgba(20,16,10,0.92)';
    dctx.fill();
    dctx.stroke();
    dctx.fillStyle = '#ffd187';
    dctx.font = '800 34px "Space Grotesk", sans-serif';
    dctx.fillText(`0${i + 1}`, x, cardY - 22);
    dctx.fillStyle = '#e8eef3';
    dctx.font = '600 24px "Space Grotesk", sans-serif';
    dctx.fillText('OWNER', x, cardY + 16);
    dctx.fillStyle = '#9fb4c4';
    dctx.font = '500 20px "Space Grotesk", sans-serif';
    dctx.fillText('holds a copy', x, cardY + 46);

    // wire from the hub down to each owner
    dctx.strokeStyle = 'rgba(126,240,216,0.75)';
    dctx.lineWidth = 3;
    dctx.beginPath();
    dctx.moveTo(hubX, hubY + 52);
    dctx.lineTo(x, cardY - 62);
    dctx.stroke();
  }
  const diagramTex = new THREE.CanvasTexture(dc);
  diagramTex.colorSpace = THREE.SRGBColorSpace;
  diagramTex.anisotropy = 4;
  const diagram = new THREE.Mesh(
    new THREE.PlaneGeometry(INSET_W * 1.0, INSET_W * 1.0 * 0.62),
    new THREE.MeshBasicMaterial({ map: diagramTex, transparent: true, depthWrite: false })
  );
  diagram.position.set(0, 0, INSET.z);
  diagram.renderOrder = 8;
  scene.add(diagram);
  props.chain = diagram;

  // ---- vault: five doors, four open, one shut (unlit diagram) ----
  const vc = document.createElement('canvas');
  vc.width = 1080; vc.height = Math.round(1080 * 0.62);
  const vctx = vc.getContext('2d');
  vctx.textAlign = 'center';
  vctx.textBaseline = 'middle';
  const dW = 150, dGap = 40;
  const dTotal = dW * 5 + dGap * 4;
  const dStart = (1080 - dTotal) / 2 + dW / 2;
  const dY = 300;
  for (let i = 0; i < 5; i++) {
    const x = dStart + i * (dW + dGap);
    const shut = i === 4;
    const col = shut ? '#ff9a5c' : '#7ef0d8';
    vctx.strokeStyle = col;
    vctx.lineWidth = 5;
    vctx.beginPath();
    vctx.roundRect(x - dW / 2, dY - 130, dW, 260, 18);
    vctx.fillStyle = shut ? 'rgba(48,24,12,0.92)' : 'rgba(10,20,24,0.88)';
    vctx.fill();
    vctx.stroke();
    vctx.fillStyle = col;
    vctx.font = '800 46px "Space Grotesk", sans-serif';
    vctx.fillText(shut ? 'LOCK' : 'OPEN', x, dY - 34);
    vctx.fillStyle = 'rgba(232,238,243,0.9)';
    vctx.font = '500 26px "Space Grotesk", sans-serif';
    vctx.fillText(`0${i + 1}`, x, dY + 40);
    vctx.fillStyle = 'rgba(159,180,196,0.95)';
    vctx.font = '500 22px "Space Grotesk", sans-serif';
    vctx.fillText(shut ? 'owner: you' : 'someone else', x, dY + 76);
  }
  const vaultTex = new THREE.CanvasTexture(vc);
  vaultTex.colorSpace = THREE.SRGBColorSpace;
  const vault = new THREE.Mesh(
    new THREE.PlaneGeometry(INSET_W * 1.0, INSET_W * 1.0 * 0.62),
    new THREE.MeshBasicMaterial({ map: vaultTex, transparent: true, depthWrite: false })
  );
  vault.position.set(0, 1.24, INSET.z);
  vault.renderOrder = 8;
  vault.visible = false;
  scene.add(vault);
  props.vault = vault;
  props.doors = [];

  // ---- end-card slab ----
  const endTex = cardTexture(
    [
      { t: 'COPY CHAIN', size: 104, weight: 800, color: '#7ef0d8' },
      { t: 'ek photo / paanch copies', size: 46, weight: 600 },
      { t: 'delete is not one button', size: 34, weight: 500, color: '#9fb4c4' },
    ],
    { w: 1.5, h: 1.0, accent: '#7ef0d8' }
  );
  const end = slab(endTex, INSET_W * 0.90, INSET_W * 0.90 * 0.66);
  end.position.set(0, 1.24, INSET.z);
  end.visible = false;
  scene.add(end);
  props.end = end;

  return props;
}

// ---------------------------------------------------------------------------
// camera design — one language: push-ins on beats, locked frames on inserts
// ---------------------------------------------------------------------------
export function cameraFor(shot, p, frame) {
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  switch (shot.scene) {
    case 'phoneGlow':
      return { pos: [0.05, 1.18 - p * 0.02, 0.62 - p * 0.05], look: [0, 1.16, -0.50], fov: 40, focus: 1.12 };
    case 'narrator': {
      const push = ease(p) * 0.16;
      return {
        pos: [0.05 + p * 0.02, 1.40 + Math.sin(p * Math.PI) * 0.012, 1.86 - push],
        look: [0.0, 1.28, 0.05],
        fov: 36, focus: 1.86 - push,
      };
    }
    case 'gallery':
      return { pos: [0.02 - p * 0.02, 1.30, INSET.camZ + 0.08], look: [0, 1.22, INSET.z], fov: INSET.fov, focus: INSET.camZ + 0.08 - INSET.z };
    case 'server':
      return { pos: [0.10 - p * 0.04, 1.38 - p * 0.02, INSET.camZ + 0.10], look: [0, 1.30, INSET.z], fov: 46, focus: INSET.camZ + 0.10 - INSET.z };
    case 'card01': case 'card02': case 'card03': case 'card04': case 'card05': {
      const drift = (p - 0.5) * 0.10;
      return { pos: [drift, 1.44 + (p - 0.5) * 0.03, INSET.camZ - p * 0.04], look: [0, 1.40, INSET.z], fov: INSET.fov, focus: INSET.camZ - INSET.z };
    }
    case 'chain':
      return { pos: [Math.sin(p * 0.6) * 0.03, 1.26, INSET.camZ + 0.10 - p * 0.04], look: [0, 1.24, INSET.z], fov: 50, focus: INSET.camZ + 0.10 - INSET.z };
    case 'vault':
      return { pos: [(p - 0.5) * 0.02, 1.26, INSET.camZ + 0.10 - p * 0.04], look: [0, 1.24, INSET.z], fov: 50, focus: INSET.camZ + 0.10 - INSET.z };
    case 'beacon':
      return { pos: [0.02, 0.99 - p * 0.02, 0.50 - p * 0.05], look: [0, 0.98, -0.30], fov: 40, focus: 0.80 };
    case 'endcard':
      return { pos: [0, 1.26, INSET.camZ + 0.24 - p * 0.05], look: [0, 1.24, INSET.z], fov: 46, focus: INSET.camZ + 0.24 - INSET.z };
    default:
      return { pos: [0, 1.4, 2.2], look: [0, 1.3, 0], fov: 38, focus: 2.2 };
  }
}

// ---------------------------------------------------------------------------
// per-frame scene state
// ---------------------------------------------------------------------------
export function updateScene({ actor, props, camera, scene, frame }) {
  const shot = shotAt(frame);
  const p = shotProgress(frame);
  const localT = (frame - shot.f0) / 30;

  const vline = VO_LINES.find((l) => frame >= l.f0 && frame <= l.f1) || null;
  const voice = visemeAt(vline, frame);

  // actor only sells narrator beats; hide it elsewhere so nothing leaks
  const isNarr = shot.scene === 'narrator';
  actor.root.visible = isNarr;
  if (isNarr) {
    const gesture = 0.35 + 0.65 * Math.abs(Math.sin(localT * 1.15));
    const lean = Math.sin(localT * 1.4) * 0.02;
    poseNarrator(actor, localT, voice, { gesture, lean });
    actor.root.position.x = 0.02;
    actor.root.position.z = -0.35;
  }

  // props
  const cardIdx = { card01: 0, card02: 1, card03: 2, card04: 3, card05: 4 }[shot.scene];
  props.cards.forEach((c, i) => { c.visible = i === cardIdx; });
  if (cardIdx != null) {
    const c = props.cards[cardIdx];
    c.rotation.y = Math.sin(p * Math.PI) * 0.10 - 0.06;
    c.position.y = 1.22 + (p - 0.5) * 0.05;
    c.scale.setScalar(1 + p * 0.02);
  }

  props.grid.visible = shot.scene === 'gallery';
  if (props.grid.visible) {
    props.grid.rotation.y = -0.18 + p * 0.06;
    props.grid.children.forEach((t, i) => {
      const jump = Math.max(0, 1 - Math.abs(p * 12 - i) * 1.6);
      t.position.z = jump * 0.05;
    });
  }

  props.rack.visible = shot.scene === 'server';
  if (props.rack.visible) {
    props.rack.rotation.y = -0.22 + p * 0.08;
    props.rack.children.forEach((d, i) => {
      const led = d.children[1];
      if (led) led.material.color.setHSL(0.44, 1, 0.55 + 0.25 * Math.sin(localT * 6 + i));
    });
  }

  props.chain.visible = shot.scene === 'chain';
  if (props.chain.visible) {
    props.chain.position.y = 1.24 + (p - 0.5) * 0.02;
    props.chain.material.opacity = Math.min(1, p * 4);
  }

  props.vault.visible = shot.scene === 'vault';
  if (props.vault.visible) {
    props.vault.position.y = 1.24 + (p - 0.5) * 0.02;
    props.vault.material.opacity = Math.min(1, p * 4);
  }

  props.phone.visible = ['phoneGlow', 'beacon'].includes(shot.scene);
  if (props.phone.visible) {
    // the phone stands up at a readable height and is framed by its own cameras
    props.phone.position.set(0, 1.14, -0.50);
    props.phone.scale.setScalar(1.12);
    if (shot.scene === 'phoneGlow') {
      props.phone.rotation.set(0.05 - p * 0.07, 0.06 + p * 0.20, 0.0);
    } else {
      props.phone.rotation.set(0.02 - p * 0.12, 0.40 + p * 0.60, 0.0);
    }
  }

  props.end.visible = false; // end card is a HUD graphic, not a 3D card
  if (props.end.visible) {
    props.end.position.y = 1.32 + (p - 0.5) * 0.03;
    props.end.rotation.y = Math.sin(p * Math.PI) * 0.05;
  }

  // camera
  const cam = cameraFor(shot, p, frame);
  camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(cam.look[0], cam.look[1], cam.look[2]);
  camera.updateMatrixWorld();

  return { shot, p, localT, voice, focus: cam.focus };
}
