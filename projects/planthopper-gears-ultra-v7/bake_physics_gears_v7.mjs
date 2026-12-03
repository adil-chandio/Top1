#!/usr/bin/env node
/**
 * MONARCH ULTRA — PLANTHOPPER GEARS: REAL 240 Hz cannon-es rigid-body bake
 * SIM A (S05 twist, 44.70s): the 4 discarded nymphal GEAR TEETH break free from the
 * splitting exuvia and thunk onto the glass bench (restitution 0.38, Coulomb μ=0.5).
 * Output:
 *   assets_glb/physics_bake_gears_v7.bin  — Float32[S05_FRAMES][4 bodies][7] (pos xyz + quat xyzw... wait 7 = pos3+quat4)
 *   assets_glb/physics_bake_gears_v7.json — metadata
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const CANNON = req('cannon-es');

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT_DIR = path.join(DIR, 'assets_glb');
fs.mkdirSync(OUT_DIR, { recursive: true });

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FPS = 30;
const FRAMES = 96; // 3.2 s of sim @30 fps capture from 44.70s
const DT = 1 / 240;
const SUB = 8; // 8 * 30 = 240 Hz
const rng = mulberry32(20261203);

const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;
world.solver.iterations = 24;

const benchMat = new CANNON.Material('bench');
const toothMat = new CANNON.Material('tooth');
world.addContactMaterial(new CANNON.ContactMaterial(benchMat, toothMat, {
  friction: 0.5, restitution: 0.38, contactEquationStiffness: 1.0e8, contactEquationRelaxation: 3.4,
}));

const bench = new CANNON.Body({ type: CANNON.Body.STATIC, material: benchMat });
bench.addShape(new CANNON.Plane());
bench.quaternion.setFromEuler(-Math.PI / 2, 0, 0); // normal = +y
world.addBody(bench);

// 4 teeth, released from the splitting shell line (~y 0.52..0.62) with a small outward scatter
const teeth = [];
const release = [
  { p: [-0.42, 0.62,  0.34], v: [-0.55,  0.4,  0.28], w: [ 4.0, 2.0, -6.5] },
  { p: [-0.16, 0.68, -0.28], v: [-0.18,  0.9, -0.75], w: [-6.0, 3.5,  4.7] },
  { p: [ 0.21, 0.66,  0.30], v: [ 0.34,  0.75,  0.55], w: [ 5.3,-4.1,  5.8] },
  { p: [ 0.46, 0.60, -0.30], v: [ 0.62,  0.25, -0.40], w: [-3.6, 5.4, -4.4] },
];
for (const cfg of release) {
  const body = new CANNON.Body({
    mass: 0.0006, // 0.6 g insect cuticle tooth
    material: toothMat,
    shape: new CANNON.Box(new CANNON.Vec3(0.027, 0.0775, 0.045)),
    angularDamping: 0.02,
    linearDamping: 0.01,
    allowSleep: true,
    sleepSpeedLimit: 0.05,
    sleepTimeLimit: 0.6,
  });
  body.position.set(cfg.p[0], cfg.p[1], cfg.p[2]);
  body.velocity.set(cfg.v[0], cfg.v[1], cfg.v[2]);
  body.angularVelocity.set(cfg.w[0], cfg.w[1], cfg.w[2]);
  world.addBody(body);
  teeth.push(body);
}

const data = new Float32Array(FRAMES * 4 * 7);
let frame = 0;
const collisions = [];
teeth.forEach((b, i) => b.addEventListener('collide', (e) => {
  const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
  if (impact > 0.35) collisions.push({ frame: frame + (world.time * FPS) % 1 * 0, body: i, impulse: impact });
}));

for (let f = 0; f < FRAMES; f++) {
  for (let s = 0; s < SUB; s++) world.step(DT, DT, 1);
  for (let i = 0; i < 4; i++) {
    const b = teeth[i];
    const o = (f * 4 + i) * 7;
    data[o + 0] = b.position.x; data[o + 1] = b.position.y; data[o + 2] = b.position.z;
    data[o + 3] = b.quaternion.x; data[o + 4] = b.quaternion.y; data[o + 5] = b.quaternion.z; data[o + 6] = b.quaternion.w;
  }
  frame = f;
}

fs.writeFileSync(path.join(OUT_DIR, 'physics_bake_gears_v7.bin'), Buffer.from(data.buffer));
const meta = {
  engine: 'cannon-es@0.20.0 240Hz',
  generated: '2026-12-03',
  s05Teeth: { startT: 44.70, frames: FRAMES, stride: 7, count: 4, fps: FPS, geometry: 'three tooth prism AABB approx' },
  collisions: collisions.map((c) => ({ frame: c.frame, body: c.body, impulse: +c.impulse.toFixed(3) })),
};
fs.writeFileSync(path.join(OUT_DIR, 'physics_bake_gears_v7.json'), JSON.stringify(meta, null, 2));
console.log(`[240Hz] baked ${FRAMES} frames x 4 teeth -> ${OUT_DIR}/physics_bake_gears_v7.bin (${data.byteLength} bytes) | collisions=${collisions.length}`);
