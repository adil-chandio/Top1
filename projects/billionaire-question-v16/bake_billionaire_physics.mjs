#!/usr/bin/env node
/**
 * V15.0 Prestige 240 Hz Rigid-Body Physics Bake (`cannon-es`)
 * Project: `projects/log-kya-kahenge-amphitheater` ("The Amphitheater of 1,000 Eyes")
 *
 * Bakes:
 *  1. 36 Sculpted Ivory-Porcelain Tribunal Masks shattering & tumbling outward at `f = 494` (`16.46s`)
 *  2. 6 Cleaved Basalt Burden Stones crashing onto the iron scale pan at `f = 649` (`21.645s`)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const CANNON = req('cannon-es');

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT_DIR = path.join(DIR, 'assets_glb');
const lock = JSON.parse(
  fs.readFileSync(path.join(DIR, '../log-kya-kahenge-godv2/voice-lock-log-kya-v12.json'), 'utf8')
);
const masksRest = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'masks_rest_poses.json'), 'utf8'));

const FPS = 30;
const SUBSTEPS = 8;
const DT = 1 / (FPS * SUBSTEPS); // 1/240s exact!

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
  arr.push(
    b.position.x, b.position.y, b.position.z,
    b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w
  );
}

function bakeMasksShatter() {
  const rng = mulberry32(1509);
  const frames = 135;
  const startF = Math.max(0, lock.shatter_f - 22);
  const triggerLocalF = lock.shatter_f - startF;

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: false });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 20;

  const matPorcelain = new CANNON.Material('porcelain');
  const matMarble = new CANNON.Material('marble');
  world.addContactMaterial(new CANNON.ContactMaterial(matPorcelain, matMarble, { friction: 0.38, restitution: 0.48 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matPorcelain, matPorcelain, { friction: 0.25, restitution: 0.40 }));

  const ground = new CANNON.Body({ mass: 0, material: matMarble });
  ground.addShape(new CANNON.Box(new CANNON.Vec3(10.0, 0.25, 10.0)), new CANNON.Vec3(0, -0.25, 0));
  // Central judgment dais collider (y = 0..0.16m)
  ground.addShape(new CANNON.Cylinder(1.48, 1.48, 0.16, 24), new CANNON.Vec3(0, 0.08, 0));
  world.addBody(ground);

  const bodies = [];
  const collisions = [];
  const shards = masksRest.shards;

  for (let i = 0; i < shards.length; i++) {
    const sh = shards[i];
    const he = sh.halfExtents;
    const b = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: matPorcelain,
      linearDamping: 0.06,
      angularDamping: 0.12,
    });
    b.addShape(new CANNON.Box(new CANNON.Vec3(he[0] * 0.9, he[1] * 0.9, he[2] * 0.9)));
    b.position.set(sh.restPos[0], sh.restPos[1], sh.restPos[2]);
    b.addEventListener('collide', (ev) => {
      const relV = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (relV > 1.3 && collisions.length < 48) {
        collisions.push({
          shard: i,
          tGlobal: Number(((startF + world._curFrame) / FPS).toFixed(4)),
          v: Number(relV.toFixed(2)),
          x: Number(b.position.x.toFixed(3)),
          z: Number(b.position.z.toFixed(3)),
        });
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
        const sh = shards[i];
        b.type = CANNON.Body.DYNAMIC;
        b.mass = 0.52;
        b.updateMassProperties();

        const dx = sh.restPos[0];
        const dy = sh.restPos[1] - 1.44;
        const dz = sh.restPos[2] + 0.42;
        const dist = Math.hypot(dx, dy * 0.55, dz) + 0.14;
        const speed = 4.2 + rng() * 3.8;
        b.velocity.set(
          (dx / dist) * speed * 1.32 + (rng() - 0.5) * 1.5,
          (dy / dist) * speed * 0.78 + 1.95 + rng() * 1.3,
          Math.abs(dz / dist) * speed * 1.05 + (rng() - 0.30) * 2.5
        );
        b.angularVelocity.set(
          (rng() - 0.5) * 10.5,
          (rng() - 0.5) * 10.5,
          (rng() - 0.5) * 10.5
        );
      }
    } else if (!exploded && f >= triggerLocalF - 12) {
      // High-tension society mask tremor during the -240 dBFS vacuum!
      const u = (f - (triggerLocalF - 12)) / 12.0;
      for (let i = 0; i < bodies.length; i++) {
        const sh = shards[i];
        const j = 0.006 * u * Math.sin(f * 3.1 + i * 1.7);
        bodies[i].position.set(sh.restPos[0] + j, sh.restPos[1] + j * 0.6, sh.restPos[2] + j);
      }
    }

    for (let s = 0; s < SUBSTEPS; s++) world.step(DT);
    for (let i = 0; i < bodies.length; i++) pushPose(floats, bodies[i]);
  }

  return {
    startFrame: startF,
    triggerFrame: lock.shatter_f,
    frames,
    bodyCount: bodies.length,
    collisions,
    floats,
  };
}

function bakeBurdenStones() {
  const rng = mulberry32(2026);
  const frames = 130;
  const startF = Math.max(0, lock.stone_drop_f - 18);

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: false });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 20;

  const matStone = new CANNON.Material('stone');
  const matTray = new CANNON.Material('tray');
  world.addContactMaterial(new CANNON.ContactMaterial(matStone, matTray, { friction: 0.76, restitution: 0.22 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matStone, matStone, { friction: 0.72, restitution: 0.16 }));

  // Iron scale pan collider centered at (-0.68, 0.54, 0.15)
  const tray = new CANNON.Body({ mass: 0, material: matTray });
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.32, 0.04, 0.32)), new CANNON.Vec3(-0.68, 0.52, 0.15));
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.34, 0.16, 0.03)), new CANNON.Vec3(-0.68, 0.64, -0.17));
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.34, 0.16, 0.03)), new CANNON.Vec3(-0.68, 0.64, 0.47));
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.03, 0.16, 0.34)), new CANNON.Vec3(-1.00, 0.64, 0.15));
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.03, 0.16, 0.34)), new CANNON.Vec3(-0.36, 0.64, 0.15));
  world.addBody(tray);

  const count = 6;
  const bodies = [];
  const releaseFrames = [];
  const collisions = [];

  for (let i = 0; i < count; i++) {
    const ox = -0.68 + ((i % 2) - 0.5) * 0.18 + (rng() - 0.5) * 0.04;
    const oz = 0.15 + (Math.floor(i / 2) - 1) * 0.14 + (rng() - 0.5) * 0.04;
    const oy = 1.72 + i * 0.28;
    releaseFrames.push(6 + i * 9);

    const b = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: matStone,
      linearDamping: 0.16,
      angularDamping: 0.32,
    });
    b.addShape(new CANNON.Box(new CANNON.Vec3(0.11, 0.08, 0.10)));
    b.position.set(ox, oy, oz);
    b.addEventListener('collide', (ev) => {
      const relV = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (relV > 1.2 && collisions.length < 24) {
        collisions.push({
          stone: i,
          tGlobal: Number(((startF + world._curFrame) / FPS).toFixed(4)),
          v: Number(relV.toFixed(2)),
          x: Number(b.position.x.toFixed(3)),
          z: Number(b.position.z.toFixed(3)),
        });
      }
    });
    world.addBody(b);
    bodies.push(b);
  }

  const floats = [];
  for (let f = 0; f < frames; f++) {
    world._curFrame = f;
    for (let i = 0; i < count; i++) {
      if (f === releaseFrames[i]) {
        bodies[i].type = CANNON.Body.DYNAMIC;
        bodies[i].mass = 4.5;
        bodies[i].updateMassProperties();
        bodies[i].velocity.set(0, -1.6, 0);
        bodies[i].angularVelocity.set((rng() - 0.5) * 2.5, (rng() - 0.5) * 2.5, (rng() - 0.5) * 2.5);
      }
    }
    for (let s = 0; s < SUBSTEPS; s++) world.step(DT);
    for (let i = 0; i < count; i++) pushPose(floats, bodies[i]);
  }

  return {
    startFrame: startF,
    frames,
    bodyCount: count,
    collisions,
    floats,
  };
}

const sMasks = bakeMasksShatter();
const sStones = bakeBurdenStones();

const allFloats = new Float32Array(sMasks.floats.length + sStones.floats.length);
allFloats.set(sMasks.floats, 0);
allFloats.set(sStones.floats, sMasks.floats.length);

const binPath = path.join(OUT_DIR, 'amphitheater_physics_v15.bin');
fs.writeFileSync(binPath, Buffer.from(allFloats.buffer));

const meta = {
  engine: 'cannon-es-240Hz',
  fps: FPS,
  substepsPerFrame: SUBSTEPS,
  gravity_mps2: -9.81,
  totalFloats: allFloats.length,
  masksShatter: {
    offsetFloats: 0,
    startFrame: sMasks.startFrame,
    triggerFrame: sMasks.triggerFrame,
    frames: sMasks.frames,
    bodyCount: sMasks.bodyCount,
    collisions: sMasks.collisions,
  },
  burdenStones: {
    offsetFloats: sMasks.floats.length,
    startFrame: sStones.startFrame,
    frames: sStones.frames,
    bodyCount: sStones.bodyCount,
    collisions: sStones.collisions,
  },
};

const jsonPath = path.join(OUT_DIR, 'amphitheater_physics_v15.json');
fs.writeFileSync(jsonPath, JSON.stringify(meta, null, 2));
console.log(
  `[AMPHITHEATER 240Hz PHYSICS BAKE READY] floats=${allFloats.length} | maskCollisions=${sMasks.collisions.length} | stoneCollisions=${sStones.collisions.length}`
);
