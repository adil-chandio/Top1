#!/usr/bin/env node
/**
 * MONARCH GOD V2 (V12.0) — 240 Hz NEWTONIAN 3D VORONOI SHATTER & BURDEN SCALE PHYSICS BAKE (`cannon-es`)
 * Project: `projects/log-kya-kahenge-godv2`
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const CANNON = req('cannon-es');

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT_DIR = path.join(DIR, 'assets_glb');
const lock = JSON.parse(fs.readFileSync(path.join(DIR, 'voice-lock-log-kya-v12.json'), 'utf8'));
const voronoiRest = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'voronoi_rest_poses.json'), 'utf8'));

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

// 1. 36-SHARD EXACT VORONOI GLASS MONOLITH SHATTER (S05..S06)
function bakeVoronoiShatter() {
  const rng = mulberry32(1206);
  const frames = 135;
  const startF = Math.max(0, lock.shatter_f - 22);
  const triggerLocalF = lock.shatter_f - startF;

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: false });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 20;

  const matGlass = new CANNON.Material('glass');
  const matFloor = new CANNON.Material('floor');
  world.addContactMaterial(new CANNON.ContactMaterial(matGlass, matFloor, { friction: 0.42, restitution: 0.44 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matGlass, matGlass, { friction: 0.28, restitution: 0.36 }));

  const ground = new CANNON.Body({ mass: 0, material: matFloor });
  ground.addShape(new CANNON.Box(new CANNON.Vec3(9.0, 0.25, 9.0)), new CANNON.Vec3(0, -0.25, 0));
  // Basalt plinth collider
  ground.addShape(new CANNON.Box(new CANNON.Vec3(0.925, 0.09, 0.36)), new CANNON.Vec3(0, 0.09, 0));
  world.addBody(ground);

  const bodies = [];
  const collisions = [];
  const shards = voronoiRest.shards;

  for (let i = 0; i < shards.length; i++) {
    const sh = shards[i];
    const he = sh.halfExtents;
    const b = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: matGlass,
      linearDamping: 0.08,
      angularDamping: 0.14,
    });
    b.addShape(new CANNON.Box(new CANNON.Vec3(he[0] * 0.92, he[1] * 0.92, he[2] * 0.92)));
    b.position.set(sh.restPos[0], sh.restPos[1], sh.restPos[2]);
    b.addEventListener('collide', (ev) => {
      const relV = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (relV > 1.35 && collisions.length < 48) {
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
        b.mass = Math.max(0.45, sh.volume * 24.0);
        b.updateMassProperties();

        // Radial blast outward from monolith core (0, 1.52, -0.10) toward camera & sides!
        const dx = sh.restPos[0];
        const dy = sh.restPos[1] - 1.48;
        const dz = sh.restPos[2] + 0.14;
        const dist = Math.hypot(dx, dy * 0.55, dz) + 0.12;
        const speed = 3.8 + rng() * 3.6;
        b.velocity.set(
          (dx / dist) * speed * 1.25 + (rng() - 0.5) * 1.4,
          (dy / dist) * speed * 0.72 + 1.85 + rng() * 1.2,
          Math.abs(dz / dist) * speed * 0.95 + (rng() - 0.35) * 2.4
        );
        b.angularVelocity.set(
          (rng() - 0.5) * 9.5,
          (rng() - 0.5) * 9.5,
          (rng() - 0.5) * 9.5
        );
      }
    } else if (!exploded && f >= triggerLocalF - 10) {
      // Subtle pre-fracture tremor right before vacuum explosion!
      const u = (f - (triggerLocalF - 10)) / 10.0;
      for (let i = 0; i < bodies.length; i++) {
        const sh = shards[i];
        const j = 0.004 * u * Math.sin(f * 2.7 + i * 1.9);
        bodies[i].position.set(sh.restPos[0] + j, sh.restPos[1] + j * 0.5, sh.restPos[2] + j);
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

// 2. 6 BASALT BURDEN STONES DROPPING ONTO IRON SCALE TRAY (S08)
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

  // Iron scale pan collider centered at (-0.82, 0.54, 0.15) with raised lip walls so stones pile up!
  const tray = new CANNON.Body({ mass: 0, material: matTray });
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.32, 0.04, 0.32)), new CANNON.Vec3(-0.82, 0.52, 0.15));
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.34, 0.16, 0.03)), new CANNON.Vec3(-0.82, 0.64, -0.17));
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.34, 0.16, 0.03)), new CANNON.Vec3(-0.82, 0.64, 0.47));
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.03, 0.16, 0.34)), new CANNON.Vec3(-1.14, 0.64, 0.15));
  tray.addShape(new CANNON.Box(new CANNON.Vec3(0.03, 0.16, 0.34)), new CANNON.Vec3(-0.50, 0.64, 0.15));
  world.addBody(tray);

  const count = 6;
  const bodies = [];
  const releaseFrames = [];
  const collisions = [];

  for (let i = 0; i < count; i++) {
    const ox = -0.82 + ((i % 2) - 0.5) * 0.18 + (rng() - 0.5) * 0.04;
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

const sVoronoi = bakeVoronoiShatter();
const sStones = bakeBurdenStones();

const allFloats = new Float32Array(sVoronoi.floats.length + sStones.floats.length);
allFloats.set(sVoronoi.floats, 0);
allFloats.set(sStones.floats, sVoronoi.floats.length);

const binPath = path.join(OUT_DIR, 'physics_bake_v12.bin');
fs.writeFileSync(binPath, Buffer.from(allFloats.buffer));

const meta = {
  engine: 'cannon-es-240Hz',
  fps: FPS,
  substepsPerFrame: SUBSTEPS,
  gravity_mps2: -9.81,
  totalFloats: allFloats.length,
  voronoiShatter: {
    offsetFloats: 0,
    startFrame: sVoronoi.startFrame,
    triggerFrame: sVoronoi.triggerFrame,
    frames: sVoronoi.frames,
    bodyCount: sVoronoi.bodyCount,
    collisions: sVoronoi.collisions,
  },
  burdenStones: {
    offsetFloats: sVoronoi.floats.length,
    startFrame: sStones.startFrame,
    frames: sStones.frames,
    bodyCount: sStones.bodyCount,
    collisions: sStones.collisions,
  },
};

const jsonPath = path.join(OUT_DIR, 'physics_bake_v12.json');
fs.writeFileSync(jsonPath, JSON.stringify(meta, null, 2));
console.log(
  `[GOD V2 240Hz PHYSICS BAKE READY] floats=${allFloats.length} | voronoiCollisions=${sVoronoi.collisions.length} | stoneCollisions=${sStones.collisions.length}`
);
