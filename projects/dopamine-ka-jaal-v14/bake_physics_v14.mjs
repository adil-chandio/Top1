#!/usr/bin/env node
/**
 * MONARCH SINGULARITY (V14.0) - 240 Hz NEWTONIAN PHONE-GLASS RUPTURE & CHAIN-BLAST PHYSICS BAKE (`cannon-es`)
 * Project: `projects/dopamine-ka-jaal-v14`
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const CANNON = req('cannon-es');

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT_DIR = path.join(DIR, 'assets_glb');
const lock = JSON.parse(fs.readFileSync(path.join(DIR, 'voice-lock-dopamine-v14.json'), 'utf8'));
const phoneRest = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'phone_rest_poses.json'), 'utf8'));
const chainRest = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'chain_rest_poses.json'), 'utf8'));

const FPS = 30;
const SUBSTEPS = 8;
const DT = 1 / (FPS * SUBSTEPS); // 1/240s exact!
const PHONE_ANCHOR = [0.05, 0.78, 0.62];
const PHONE_SCALE = 0.1;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pushPose(arr, b) {
  arr.push(b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
}

// 1. 24-SHARD EXACT VORONOI PHONE-GLASS RUPTURE (S12 vacuum cliff -> S13 bullet-time)
function bakeRuptureShards() {
  const rng = mulberry32(1407);
  const frames = 135;
  const startF = Math.max(0, lock.rupture_f - 22);
  const triggerLocalF = lock.rupture_f - startF;

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: false });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 20;

  const matGlass = new CANNON.Material('glass');
  const matFloor = new CANNON.Material('floor');
  world.addContactMaterial(new CANNON.ContactMaterial(matGlass, matFloor, { friction: 0.42, restitution: 0.44 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matGlass, matGlass, { friction: 0.28, restitution: 0.36 }));

  const ground = new CANNON.Body({ mass: 0, material: matFloor });
  ground.addShape(new CANNON.Box(new CANNON.Vec3(9.0, 0.25, 9.0)), new CANNON.Vec3(0, -0.25, 0));
  world.addBody(ground);

  const bodies = [];
  const collisions = [];
  const shards = phoneRest.shards;
  const restWorld = shards.map((sh) => ([
    sh.restPos[0] * PHONE_SCALE + PHONE_ANCHOR[0],
    sh.restPos[1] * PHONE_SCALE + PHONE_ANCHOR[1],
    sh.restPos[2] * PHONE_SCALE + PHONE_ANCHOR[2],
  ]));

  for (let i = 0; i < shards.length; i++) {
    const sh = shards[i];
    const he = sh.halfExtents;
    const b = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: matGlass, linearDamping: 0.08, angularDamping: 0.14 });
    b.addShape(new CANNON.Box(new CANNON.Vec3(he[0] * PHONE_SCALE * 0.92, he[1] * PHONE_SCALE * 0.92, he[2] * PHONE_SCALE * 0.92)));
    b.position.set(restWorld[i][0], restWorld[i][1], restWorld[i][2]);
    b.addEventListener('collide', (ev) => {
      const relV = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (relV > 1.35 && collisions.length < 48) {
        collisions.push({ shard: i, tGlobal: Number(((startF + world._curFrame) / FPS).toFixed(4)),
          v: Number(relV.toFixed(2)), x: Number(b.position.x.toFixed(3)), z: Number(b.position.z.toFixed(3)) });
      }
    });
    world.addBody(b);
    bodies.push(b);
  }

  const floats = [];
  let exploded = false;
  for (let f = 0; f < frames; f++) {
    world._curFrame = f;
    if (!exploded && f >= triggerLocalF) {
      exploded = true;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const rw = restWorld[i];
        b.type = CANNON.Body.DYNAMIC;
        b.mass = Math.max(0.05, shards[i].volume * 24.0);
        b.updateMassProperties();
        const dx = rw[0] - PHONE_ANCHOR[0];
        const dy = rw[1] - (PHONE_ANCHOR[1] + 0.08);
        const dz = rw[2] - PHONE_ANCHOR[2];
        const dist = Math.hypot(dx, dy * 0.55, dz) + 0.02;
        const speed = 2.6 + rng() * 2.8;
        b.velocity.set(
          (dx / dist) * speed * 1.35 + (rng() - 0.5) * 1.6,
          Math.abs(dy / dist) * speed * 0.8 + 2.1 + rng() * 1.4,
          Math.abs(dz / dist) * speed * 1.1 + (rng() - 0.3) * 2.6 + 1.2
        );
        b.angularVelocity.set((rng() - 0.5) * 11.0, (rng() - 0.5) * 11.0, (rng() - 0.5) * 11.0);
      }
    } else if (!exploded && f >= triggerLocalF - 10) {
      const u = (f - (triggerLocalF - 10)) / 10.0;
      for (let i = 0; i < bodies.length; i++) {
        const j = 0.0012 * u * Math.sin(f * 2.7 + i * 1.9);
        bodies[i].position.set(restWorld[i][0] + j, restWorld[i][1] + j * 0.5, restWorld[i][2] + j);
      }
    }
    for (let s = 0; s < SUBSTEPS; s++) world.step(DT);
    for (let i = 0; i < bodies.length; i++) pushPose(floats, bodies[i]);
  }
  return { startFrame: startF, triggerFrame: lock.rupture_f, frames, bodyCount: bodies.length, collisions, floats };
}

// 2. 5-SNAP CHAIN-LINK BLAST OFF THE WRIST TOTEM (rupture + 8 frames)
function bakeChainBlast() {
  const rng = mulberry32(2027);
  const frames = 110;
  const startF = Math.max(0, lock.rupture_f - 14);
  const triggerLocalF = lock.rupture_f + 8 - startF;

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: false });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 20;

  const matIron = new CANNON.Material('iron');
  const matFloor = new CANNON.Material('floor');
  world.addContactMaterial(new CANNON.ContactMaterial(matIron, matFloor, { friction: 0.62, restitution: 0.30 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matIron, matIron, { friction: 0.55, restitution: 0.24 }));

  const ground = new CANNON.Body({ mass: 0, material: matFloor });
  ground.addShape(new CANNON.Box(new CANNON.Vec3(9.0, 0.25, 9.0)), new CANNON.Vec3(0, -0.25, 0));
  world.addBody(ground);

  const links = chainRest.links;
  const bodies = [];
  const collisions = [];
  for (let i = 0; i < links.length; i++) {
    const lk = links[i];
    const b = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: matIron, linearDamping: 0.12, angularDamping: 0.22 });
    b.addShape(new CANNON.Box(new CANNON.Vec3(0.09, 0.09, 0.045)));
    b.position.set(lk.restPos[0], lk.restPos[1], lk.restPos[2]);
    b.addEventListener('collide', (ev) => {
      const relV = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (relV > 1.0 && collisions.length < 24) {
        collisions.push({ link: i, tGlobal: Number(((startF + world._curFrame) / FPS).toFixed(4)),
          v: Number(relV.toFixed(2)), x: Number(b.position.x.toFixed(3)), z: Number(b.position.z.toFixed(3)) });
      }
    });
    world.addBody(b);
    bodies.push(b);
  }

  const floats = [];
  let blasted = false;
  for (let f = 0; f < frames; f++) {
    world._curFrame = f;
    if (!blasted && f >= triggerLocalF) {
      blasted = true;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        b.type = CANNON.Body.DYNAMIC;
        b.mass = 0.6;
        b.updateMassProperties();
        const dir = (i % 2 === 0) ? 1.0 : -1.0;
        b.velocity.set(dir * (1.6 + rng() * 1.8), 2.4 + rng() * 1.6, 1.1 + rng() * 1.4);
        b.angularVelocity.set((rng() - 0.5) * 12.0, (rng() - 0.5) * 12.0, (rng() - 0.5) * 12.0);
      }
    }
    for (let s = 0; s < SUBSTEPS; s++) world.step(DT);
    for (let i = 0; i < bodies.length; i++) pushPose(floats, bodies[i]);
  }
  return { startFrame: startF, triggerFrame: lock.rupture_f + 8, frames, bodyCount: bodies.length, collisions, floats };
}

const sRupture = bakeRuptureShards();
const sChain = bakeChainBlast();

const allFloats = new Float32Array(sRupture.floats.length + sChain.floats.length);
allFloats.set(sRupture.floats, 0);
allFloats.set(sChain.floats, sRupture.floats.length);

const binPath = path.join(OUT_DIR, 'physics_bake_v14.bin');
fs.writeFileSync(binPath, Buffer.from(allFloats.buffer));

const meta = {
  engine: 'cannon-es-240Hz',
  fps: FPS,
  substepsPerFrame: SUBSTEPS,
  gravity_mps2: -9.81,
  phoneAnchor: PHONE_ANCHOR,
  phoneScale: PHONE_SCALE,
  totalFloats: allFloats.length,
  ruptureShards: {
    offsetFloats: 0,
    startFrame: sRupture.startFrame,
    triggerFrame: sRupture.triggerFrame,
    frames: sRupture.frames,
    bodyCount: sRupture.bodyCount,
    collisions: sRupture.collisions,
  },
  chainBlast: {
    offsetFloats: sRupture.floats.length,
    startFrame: sChain.startFrame,
    triggerFrame: sChain.triggerFrame,
    frames: sChain.frames,
    bodyCount: sChain.bodyCount,
    collisions: sChain.collisions,
  },
};

const jsonPath = path.join(OUT_DIR, 'physics_bake_v14.json');
fs.writeFileSync(jsonPath, JSON.stringify(meta, null, 2));
console.log(`[SINGULARITY V14 240Hz PHYSICS BAKE READY] floats=${allFloats.length} | ruptureCollisions=${sRupture.collisions.length} | chainCollisions=${sChain.collisions.length}`);
