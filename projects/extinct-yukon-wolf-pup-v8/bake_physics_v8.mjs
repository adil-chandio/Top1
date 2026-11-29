#!/usr/bin/env node
/**
 * MONARCH V8.5 ULTRA CHAOS REAL 240 Hz NEWTONIAN 3D RIGID-BODY PHYSICS ENGINE (`cannon-es`)
 * Project: `extinct-yukon-wolf-pup-v8` ("This puppy is fifty-seven thousand years old.")
 *
 * Simulates 4 high-density 240 Hz (`8` substeps/frame @ 30fps, `g = -9.81 m/s^2`) physical systems:
 *   1. `s02HydraulicThaw` (`130` frames): Hinged brass hydraulic water monitor high-pressure recoil +
 *      `72` thawing Klondike permafrost mud clods & ice wedges blasting & slumping down the cliff.
 *   2. `s05DenCollapse`   (`120` frames): `8` precursor ceiling pebbles + catastrophic keystone failure
 *      of `88` (`96` total) heavy permafrost-loess boulders crashing down to seal the burrow arch.
 *   3. `s08SalmonRiver`   (`165` frames): `4.2 kg` Chinook salmon carcass + `44` loose Klondike river
 *      cobbles jostling & sliding under `7` energetic wolf-pup feeding bite-tugs.
 *   4. `s11IceCladeCleave`(`125` frames): `56` crystalline blue-ice monoliths & shards cleaving off the
 *      ancient Beringian glacial spur and ricocheting into the glowing crevasse abyss.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const CANNON = req('cannon-es');

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT_DIR = path.join(DIR, 'assets_glb');
fs.mkdirSync(OUT_DIR, { recursive: true });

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

function pushBodyPose(arr, body) {
  arr.push(
    body.position.x, body.position.y, body.position.z,
    body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w
  );
}

// =============================================================================
// SIM 1: S02 KLONDIKE HYDRAULIC MONITOR RECOIL + 72 EXPLOSIVE PERMAFROST MUD CLODS
// =============================================================================
function bakeS02HydraulicThaw(frames = 130, s02StartS = 3.7667) {
  const rng = mulberry32(201607);
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: false });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 22;

  const matMud = new CANNON.Material('mud');
  const matGravel = new CANNON.Material('gravel');
  world.addContactMaterial(new CANNON.ContactMaterial(matMud, matGravel, { friction: 0.72, restitution: 0.16 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matMud, matMud, { friction: 0.68, restitution: 0.14 }));

  const ground = new CANNON.Body({ mass: 0, material: matGravel });
  ground.addShape(new CANNON.Box(new CANNON.Vec3(8.0, 0.25, 8.0)), new CANNON.Vec3(0, -0.25, 0));
  const slopeQ = new CANNON.Quaternion();
  slopeQ.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), 0.34);
  ground.addShape(new CANNON.Box(new CANNON.Vec3(5.0, 2.8, 0.25)), new CANNON.Vec3(0, 1.35, -1.62), slopeQ);
  world.addBody(ground);

  const clodCount = 72;
  const clods = [];
  const releaseTimes = [];
  const collisions = [];

  for (let i = 0; i < clodCount; i++) {
    const ringR = 0.05 + 0.68 * Math.sqrt(i / clodCount);
    const ang = i * 2.39996 + rng() * 0.25;
    const x0 = 0.35 + Math.cos(ang) * ringR * 1.25;
    const y0 = 1.06 + Math.sin(ang) * ringR * 0.92;
    const z0 = -0.60 - (y0 - 0.5) * 0.22 + (rng() - 0.5) * 0.10;
    const r = 0.058 + rng() * 0.072;

    const b = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: matMud,
      linearDamping: 0.20,
      angularDamping: 0.38,
    });
    b.addShape(new CANNON.Box(new CANNON.Vec3(r * 1.15, r * 0.85, r * 0.95)));
    b.position.set(x0, y0, z0);
    b.quaternion.setFromEuler(rng() * 3.1, rng() * 3.1, rng() * 3.1);
    b.userData = { massTarget: 0.8 + rng() * 2.8, released: false, hitLogged: false, idx: i };

    b.addEventListener('collide', (ev) => {
      if (b.userData.hitLogged) return;
      const vn = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (vn > 1.35 && collisions.length < 24) {
        b.userData.hitLogged = true;
        collisions.push({
          type: 'mud_clod_slump',
          tGlobal: Number((s02StartS + world.time).toFixed(4)),
          speed: Number(vn.toFixed(3)),
        });
      }
    });

    world.addBody(b);
    clods.push(b);
    releaseTimes.push(0.06 + (i / clodCount) * 1.78 + rng() * 0.10);
  }

  let yaw = 0.24, wy = 0.0;
  let pitch = -0.06, wp = 0.0;
  const floatsPerFrame = 2 + clodCount * 7;
  const data = new Float32Array(frames * floatsPerFrame);

  for (let f = 0; f < frames; f++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      const t = (f * SUBSTEPS + s) * DT;
      const targetYaw = t < 2.20 ? 0.24 + 0.15 * Math.sin(t * 3.2) : 0.12;
      const targetPitch = t < 2.20 ? -0.06 + 0.07 * Math.cos(t * 3.8) : 0.15;
      const jetTurbulence = t < 2.30 ? (Math.sin(t * 48.0) * 0.65 + Math.cos(t * 73.0) * 0.38) : 0.05 * Math.sin(t * 14.0);
      wy += ((targetYaw - yaw) * 30.0 - wy * 7.0 + jetTurbulence * 0.28) * DT;
      wp += ((targetPitch - pitch) * 28.0 - wp * 6.8 + jetTurbulence * 0.22) * DT;
      yaw += wy * DT;
      pitch += wp * DT;

      for (let i = 0; i < clodCount; i++) {
        const b = clods[i];
        if (!b.userData.released && t >= releaseTimes[i]) {
          b.userData.released = true;
          b.type = CANNON.Body.DYNAMIC;
          b.mass = b.userData.massTarget;
          b.updateMassProperties();
          const dx = b.position.x - 0.35;
          const dy = b.position.y - 1.04;
          b.velocity.set(
            dx * 1.95 + (rng() - 0.5) * 0.95,
            dy * 0.85 + 0.35 - rng() * 0.55,
            1.45 + rng() * 1.25
          );
          b.angularVelocity.set((rng() - 0.5) * 6.5, (rng() - 0.5) * 6.5, (rng() - 0.5) * 6.5);
        }
      }
      world.step(DT);
    }

    const base = f * floatsPerFrame;
    data[base + 0] = yaw;
    data[base + 1] = pitch;
    const tmp = [];
    for (let i = 0; i < clodCount; i++) pushBodyPose(tmp, clods[i]);
    data.set(tmp, base + 2);
  }

  return { frames, clodCount, floatsPerFrame, data, collisions };
}

// =============================================================================
// SIM 2: S05 CATASTROPHIC SUBTERRANEAN DEN ROOF COLLAPSE (96 BOULDERS & ICE SLABS)
// =============================================================================
function bakeS05DenCollapse(frames = 120, s05StartS = 10.7667) {
  const rng = mulberry32(57005);
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: false });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 28;

  const matEarth = new CANNON.Material('loess');
  world.addContactMaterial(new CANNON.ContactMaterial(matEarth, matEarth, { friction: 0.64, restitution: 0.16 }));

  const env = new CANNON.Body({ mass: 0, material: matEarth });
  env.addShape(new CANNON.Box(new CANNON.Vec3(4.0, 0.3, 5.0)), new CANNON.Vec3(0, -0.3, 0));
  env.addShape(new CANNON.Box(new CANNON.Vec3(0.25, 2.5, 4.0)), new CANNON.Vec3(-1.55, 1.0, 0));
  env.addShape(new CANNON.Box(new CANNON.Vec3(0.25, 2.5, 4.0)), new CANNON.Vec3(1.55, 1.0, 0));
  // Protective earthen lip (`z = 0.02`) so foreground arch rubble stacks dramatically in front of the pup (`z = +0.20..+1.55`)!
  env.addShape(new CANNON.Box(new CANNON.Vec3(1.6, 0.58, 0.14)), new CANNON.Vec3(0, 0.26, 0.02));
  world.addBody(env);

  const blockCount = 96;
  const blocks = [];
  const dropTimes = [];
  const collisions = [];
  let primarySlamLogged = false;

  for (let i = 0; i < blockCount; i++) {
    const isPrecursor = i < 8; // 8 trembling warning pebbles rain down first!
    const u = ((i - 8) % 11) / 10 - 0.5;
    const layer = Math.max(0, Math.floor((i - 8) / 11));
    const x0 = isPrecursor ? ((rng() - 0.5) * 1.45) : (u * 1.96 + (rng() - 0.5) * 0.16);
    const y0 = isPrecursor ? (1.06 + rng() * 0.10) : (1.14 + layer * 0.13 + rng() * 0.06);
    const z0 = isPrecursor ? (0.42 + (rng() - 0.5) * 0.45) : (0.26 + (layer % 4) * 0.30 + (rng() - 0.5) * 0.14);
    const sx = isPrecursor ? 0.048 : (0.12 + rng() * 0.10);
    const sy = isPrecursor ? 0.040 : (0.09 + rng() * 0.08);
    const sz = isPrecursor ? 0.048 : (0.11 + rng() * 0.09);

    const b = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: matEarth,
      linearDamping: 0.12,
      angularDamping: 0.34,
    });
    b.addShape(new CANNON.Box(new CANNON.Vec3(sx, sy, sz)));
    b.position.set(x0, y0, z0);
    b.quaternion.setFromEuler(rng() * 3.1, rng() * 3.1, rng() * 3.1);
    b.userData = {
      massTarget: isPrecursor ? 0.32 : (3.2 + rng() * 7.5),
      released: false,
      hitCount: 0,
      x0, y0, z0,
    };

    b.addEventListener('collide', (ev) => {
      const vn = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (vn > 2.6 && b.userData.hitCount === 0) {
        b.userData.hitCount++;
        if (!primarySlamLogged && !isPrecursor && vn > 4.2) {
          primarySlamLogged = true;
          collisions.push({
            type: 'den_roof_primary_slam',
            tGlobal: Number((s05StartS + world.time).toFixed(4)),
            speed: Number(vn.toFixed(3)),
          });
        } else if (collisions.length < 28) {
          collisions.push({
            type: isPrecursor ? 'den_precursor_pebble' : 'den_loess_block_impact',
            tGlobal: Number((s05StartS + world.time).toFixed(4)),
            speed: Number(vn.toFixed(3)),
          });
        }
      }
    });

    world.addBody(b);
    blocks.push(b);
    if (isPrecursor) {
      dropTimes.push(0.08 + i * 0.075);
    } else {
      const distFromKeystone = Math.abs(x0) * 0.19 + layer * 0.038;
      dropTimes.push(0.68 + distFromKeystone + rng() * 0.07);
    }
  }

  collisions.push({ type: 'den_keystone_crack', tGlobal: Number((s05StartS + 0.64).toFixed(4)), speed: 5.8 });

  const floatsPerFrame = blockCount * 7;
  const data = new Float32Array(frames * floatsPerFrame);

  for (let f = 0; f < frames; f++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      const t = (f * SUBSTEPS + s) * DT;
      for (let i = 0; i < blockCount; i++) {
        const b = blocks[i];
        if (!b.userData.released) {
          if (t > 0.32 && t < dropTimes[i]) {
            b.position.x = b.userData.x0 + Math.sin(t * 92.0 + i) * 0.0065;
            b.position.y = b.userData.y0 + Math.cos(t * 78.0 + i * 1.7) * 0.003;
          }
          if (t >= dropTimes[i]) {
            b.userData.released = true;
            b.type = CANNON.Body.DYNAMIC;
            b.mass = b.userData.massTarget;
            b.updateMassProperties();
            b.velocity.set((rng() - 0.5) * 0.65, -0.95 - rng() * 0.85, (rng() - 0.5) * 0.45);
            b.angularVelocity.set((rng() - 0.5) * 5.2, (rng() - 0.5) * 4.2, (rng() - 0.5) * 5.2);
          }
        }
      }
      world.step(DT);
    }
    const tmp = [];
    for (let i = 0; i < blockCount; i++) pushBodyPose(tmp, blocks[i]);
    data.set(tmp, f * floatsPerFrame);
  }

  return { frames, blockCount, floatsPerFrame, data, collisions };
}

// =============================================================================
// SIM 3: S08-S09 SPAWNING CHINOOK SALMON + 44 WET RIVER COBBLES (7 ENERGETIC BITE TUGS)
// =============================================================================
function bakeS08SalmonRiver(frames = 165, s08StartS = 19.4333) {
  const rng = mulberry32(57008);
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: false });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 20;

  const matCobble = new CANNON.Material('cobble');
  const matFish = new CANNON.Material('salmon');
  world.addContactMaterial(new CANNON.ContactMaterial(matCobble, matCobble, { friction: 0.64, restitution: 0.22 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matCobble, matFish, { friction: 0.40, restitution: 0.18 }));

  const bed = new CANNON.Body({ mass: 0, material: matCobble });
  bed.addShape(new CANNON.Box(new CANNON.Vec3(6.0, 0.25, 6.0)), new CANNON.Vec3(0, -0.20, 0));
  world.addBody(bed);

  const salmon = new CANNON.Body({
    mass: 4.2,
    material: matFish,
    linearDamping: 0.52,
    angularDamping: 0.62,
  });
  salmon.addShape(new CANNON.Box(new CANNON.Vec3(0.24, 0.042, 0.072)));
  salmon.position.set(0.06, 0.095, 0.16);
  salmon.quaternion.setFromEuler(1.38, 0.28, -0.08);
  world.addBody(salmon);

  const anchorPos = new CANNON.Vec3(0.06, 0.088, 0.16);

  const cobbleCount = 44;
  const cobbles = [];
  for (let i = 0; i < cobbleCount; i++) {
    const ang = (i / cobbleCount) * Math.PI * 2.0 + rng() * 0.22;
    const rad = 0.20 + (i % 4) * 0.10 + rng() * 0.08;
    const r = 0.026 + rng() * 0.025;
    const cb = new CANNON.Body({
      mass: 0.20 + rng() * 0.35,
      material: matCobble,
      linearDamping: 0.32,
      angularDamping: 0.48,
    });
    cb.addShape(new CANNON.Sphere(r));
    cb.position.set(0.04 + Math.cos(ang) * rad * 1.28, 0.05 + r, 0.16 + Math.sin(ang) * rad * 0.88);
    world.addBody(cb);
    cobbles.push(cb);
  }

  for (let k = 0; k < 48; k++) world.step(DT);

  const tugTimes = [0.22, 0.78, 1.36, 1.98, 2.62, 3.28, 3.95];
  const tugTriggered = new Set();
  const collisions = [];

  const floatsPerFrame = (1 + cobbleCount) * 7;
  const data = new Float32Array(frames * floatsPerFrame);

  for (let f = 0; f < frames; f++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      const t = (f * SUBSTEPS + s) * DT;
      const dx = anchorPos.x - salmon.position.x;
      const dz = anchorPos.z - salmon.position.z;
      salmon.force.x += dx * 98.0;
      salmon.force.z += dz * 98.0;

      for (let ti = 0; ti < tugTimes.length; ti++) {
        if (!tugTriggered.has(ti) && t >= tugTimes[ti]) {
          tugTriggered.add(ti);
          salmon.applyImpulse(
            new CANNON.Vec3(-3.1 + (ti % 2) * 1.0, 4.4, -1.35 + (ti % 3) * 0.45),
            new CANNON.Vec3(0.05, 0.04, 0.02)
          );
          for (let k = 0; k < 4; k++) {
            const cIdx = (ti * 5 + k * 3) % cobbleCount;
            cobbles[cIdx].applyImpulse(new CANNON.Vec3((rng() - 0.5) * 0.34, 0.22, (rng() - 0.5) * 0.34));
          }
          collisions.push({
            type: 'salmon_bite_tug',
            tGlobal: Number((s08StartS + t).toFixed(4)),
            speed: 2.9,
          });
        }
      }
      world.step(DT);
    }
    const tmp = [];
    pushBodyPose(tmp, salmon);
    for (let i = 0; i < cobbleCount; i++) pushBodyPose(tmp, cobbles[i]);
    data.set(tmp, f * floatsPerFrame);
  }

  return { frames, cobbleCount, floatsPerFrame, data, collisions };
}

// =============================================================================
// SIM 4: S11 BERINGIAN ICE CLADE SPUR FRACTURE (56 CRYSTALLINE ICE MONOLITHS)
// =============================================================================
function bakeS11IceCladeCleave(frames = 125, s11StartS = 27.25) {
  const rng = mulberry32(57011);
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: false });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 20;

  const matIce = new CANNON.Material('ice');
  world.addContactMaterial(new CANNON.ContactMaterial(matIce, matIce, { friction: 0.12, restitution: 0.42 }));

  const wall = new CANNON.Body({ mass: 0, material: matIce });
  const ledgeQ = new CANNON.Quaternion();
  ledgeQ.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), -0.46);
  wall.addShape(new CANNON.Box(new CANNON.Vec3(0.55, 0.18, 2.4)), new CANNON.Vec3(-0.76, -0.72, -0.15), ledgeQ);
  const ledgeQ2 = new CANNON.Quaternion();
  ledgeQ2.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), 0.38);
  wall.addShape(new CANNON.Box(new CANNON.Vec3(0.48, 0.18, 2.4)), new CANNON.Vec3(-0.18, -1.45, -0.15), ledgeQ2);
  world.addBody(wall);

  const shardCount = 56;
  const shards = [];
  const cleaveTimes = [];
  const collisions = [{ type: 'ice_clade_fracture_crack', tGlobal: Number((s11StartS + 0.14).toFixed(4)), speed: 5.6 }];

  for (let i = 0; i < shardCount; i++) {
    const col = i % 8;
    const row = Math.floor(i / 8);
    const x0 = -0.18 - col * 0.19 + (rng() - 0.5) * 0.06;
    const y0 = 0.84 - row * 0.20 + (rng() - 0.5) * 0.05;
    const z0 = -0.15 + ((i % 4) - 1.5) * 0.32 + (rng() - 0.5) * 0.08;

    const b = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: matIce,
      linearDamping: 0.04,
      angularDamping: 0.14,
    });
    b.addShape(new CANNON.Box(new CANNON.Vec3(0.085, 0.115, 0.075)));
    b.position.set(x0, y0, z0);
    b.quaternion.setFromEuler(rng() * 0.5, rng() * 1.4, rng() * 0.5);
    b.userData = { released: false, massTarget: 3.4 + rng() * 5.2, hitLogged: false };

    b.addEventListener('collide', (ev) => {
      if (b.userData.hitLogged) return;
      const vn = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (vn > 2.0 && collisions.length < 20) {
        b.userData.hitLogged = true;
        collisions.push({
          type: 'ice_shard_ricochet',
          tGlobal: Number((s11StartS + world.time).toFixed(4)),
          speed: Number(vn.toFixed(3)),
        });
      }
    });

    world.addBody(b);
    shards.push(b);
    cleaveTimes.push(0.14 + col * 0.13 + row * 0.038 + rng() * 0.05);
  }

  const floatsPerFrame = shardCount * 7;
  const data = new Float32Array(frames * floatsPerFrame);

  for (let f = 0; f < frames; f++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      const t = (f * SUBSTEPS + s) * DT;
      for (let i = 0; i < shardCount; i++) {
        const b = shards[i];
        if (!b.userData.released && t >= cleaveTimes[i]) {
          b.userData.released = true;
          b.type = CANNON.Body.DYNAMIC;
          b.mass = b.userData.massTarget;
          b.updateMassProperties();
          b.velocity.set(0.45 + rng() * 0.55, -0.45 - rng() * 0.35, (rng() - 0.5) * 0.55);
          b.angularVelocity.set((rng() - 0.5) * 5.2, (rng() - 0.5) * 3.8, -1.6 - rng() * 2.8);
        }
      }
      world.step(DT);
    }
    const tmp = [];
    for (let i = 0; i < shardCount; i++) pushBodyPose(tmp, shards[i]);
    data.set(tmp, f * floatsPerFrame);
  }

  return { frames, shardCount, floatsPerFrame, data, collisions };
}

const s02Frames = Number(process.env.S02_FRAMES || 130);
const s05Frames = Number(process.env.S05_FRAMES || 120);
const s08Frames = Number(process.env.S08_FRAMES || 165);
const s11Frames = Number(process.env.S11_FRAMES || 125);
const s02StartS = Number(process.env.S02_START_S || 3.7667);
const s05StartS = Number(process.env.S05_START_S || 10.7667);
const s08StartS = Number(process.env.S08_START_S || 19.4333);
const s11StartS = Number(process.env.S11_START_S || 27.2500);

console.log('[PHYSICS V8.5 ULTRA CHAOS] Running 240 Hz cannon-es rigid-body simulations...');
const sim1 = bakeS02HydraulicThaw(s02Frames, s02StartS);
const sim2 = bakeS05DenCollapse(s05Frames, s05StartS);
const sim3 = bakeS08SalmonRiver(s08Frames, s08StartS);
const sim4 = bakeS11IceCladeCleave(s11Frames, s11StartS);

const totalFloats = sim1.data.length + sim2.data.length + sim3.data.length + sim4.data.length;
const packed = new Float32Array(totalFloats);
let offset = 0;
const off1 = offset; packed.set(sim1.data, offset); offset += sim1.data.length;
const off2 = offset; packed.set(sim2.data, offset); offset += sim2.data.length;
const off3 = offset; packed.set(sim3.data, offset); offset += sim3.data.length;
const off4 = offset; packed.set(sim4.data, offset); offset += sim4.data.length;

const binPath = path.join(OUT_DIR, 'physics_bake_v8.bin');
fs.writeFileSync(binPath, Buffer.from(packed.buffer));

const meta = {
  engine: 'cannon-es-240Hz',
  fps: FPS,
  substepsPerFrame: SUBSTEPS,
  gravity_mps2: -9.81,
  totalFloats,
  s02HydraulicThaw: {
    startS: s02StartS,
    frames: sim1.frames,
    clodCount: sim1.clodCount,
    floatsPerFrame: sim1.floatsPerFrame,
    floatOffset: off1,
    collisions: sim1.collisions,
  },
  s05DenCollapse: {
    startS: s05StartS,
    frames: sim2.frames,
    blockCount: sim2.blockCount,
    floatsPerFrame: sim2.floatsPerFrame,
    floatOffset: off2,
    collisions: sim2.collisions,
  },
  s08SalmonRiver: {
    startS: s08StartS,
    frames: sim3.frames,
    cobbleCount: sim3.cobbleCount,
    floatsPerFrame: sim3.floatsPerFrame,
    floatOffset: off3,
    collisions: sim3.collisions,
  },
  s11IceCladeCleave: {
    startS: s11StartS,
    frames: sim4.frames,
    shardCount: sim4.shardCount,
    floatsPerFrame: sim4.floatsPerFrame,
    floatOffset: off4,
    collisions: sim4.collisions,
  },
};

const jsonPath = path.join(OUT_DIR, 'physics_bake_v8.json');
fs.writeFileSync(jsonPath, JSON.stringify(meta, null, 2));

console.log(
  `[PHYSICS V8.5 ULTRA CHAOS OK] Wrote ${(fs.statSync(binPath).size / 1024).toFixed(1)} KB -> ` +
  `S02(${sim1.collisions.length} hits), S05(${sim2.collisions.length} hits), ` +
  `S08(${sim3.collisions.length} tugs), S11(${sim4.collisions.length} hits)`
);
