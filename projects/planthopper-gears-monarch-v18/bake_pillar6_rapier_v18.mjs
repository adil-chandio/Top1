#!/usr/bin/env node
/**
 * MONARCH CAM V18 — Pillar 6B: Rapier 0.21 (Apache-2.0) 240 Hz CCD Bake.
 *
 * Sim 1 `midflank_snap`: intact 5th-tooth cap + 4 Voronoi splinters detach from the L trochanter
 *   mid-flank stub under overload impulse, collide with opposing R gear rim & ventral cuticle shelf.
 * Sim 2 `moult_shed`: 7 shed gear-tooth fragments detach from the final-instar exuvia during S15/S16
 *   final moult and tumble onto the exuvial cathedral floor.
 * Records every simulated body pose at 240 Hz (seek-safe float32 bin) + real collision contact
 * impulses (`contact_events`) consumed directly by Pillar 7 modal audio synthesis.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const req = createRequire('/tmp/v18_runtime/package.json');
const RAPIER = req('@dimforge/rapier3d-compat');
await RAPIER.init();

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.join(HERE, 'assets_v18');
const fea = JSON.parse(fs.readFileSync(path.join(ASSETS, 'pillar6_fea_v18.json'), 'utf8'));
const UM = 1e-6;
const RATE = 240;

// Rapier solves stably at millimeter scale internally, then we convert back to meters.
const S = 1000.0; // m -> mm

function simulateMidflankSnap() {
  const world = new RAPIER.World({ x: 0, y: -9.81 * S, z: 0 });
  world.lengthUnit = 1.0; // 1 Rapier unit = 1 mm -> default allowedLinearError 0.001 units = 1 um (sub-0.001 breaks vel clamp!)
  world.timestep = 1 / RATE;
  world.numSolverIterations = 8;
  const eventQueue = new RAPIER.EventQueue(true);

  // Opposing R trochanter rim collider (vertical cylinder r~188 um at x=+200 um) + ventral shelf z=-12 um
  const rimBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(200 * UM * S, 0, -20 * UM * S));
  world.createCollider(
    RAPIER.ColliderDesc.cylinder(8 * UM * S, 186 * UM * S).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })
      .setFriction(0.42).setRestitution(0.28).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
    rimBody
  );
  const shelf = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -180 * UM * S, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.45, 0.01, 0.25).setFriction(0.55).setRestitution(0.22)
    .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), shelf);

  const roll0 = -4.25 * Math.PI / 180;
  const cs = Math.cos(roll0), sn = Math.sin(roll0);
  const bodies = [];
  fea.chunks.forEach((c, idx) => {
    const [lx, ly, lz] = c.centroid_L_um;
    // Pivot L at (-200, 0, 0) um, rotated roll0 around Z
    const wx = (-200 + lx * cs - ly * sn) * UM;
    const wy = (lx * sn + ly * cs) * UM;
    const wz = lz * UM;
    const qz = { x: 0, y: 0, z: Math.sin(roll0 / 2), w: Math.cos(roll0 / 2) };
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(wx * S, wy * S, wz * S)
      .setRotation(qz)
      .setCcdEnabled(true)
      .setLinearDamping(0.12)
      .setAngularDamping(0.18);
    const rb = world.createRigidBody(desc);
    const he = c.half_extents_m.map((v) => Math.max(v * S * 0.42, 0.0012));
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(he[0], he[1], he[2])
        .setDensity(1.3) // 1.3 mg/mm^3 = 1300 kg/m^3 (Rapier mass unit = 1 mg)
        .setFriction(0.38).setRestitution(0.34)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      rb
    );
    // Ejection impulse from elastic recoil of loaded flank: cap kicks outward/forward, splinters scatter
    const isCap = c.kind === 'cap';
    const ang = idx * 2.39996;
    // 35–55 mm/s elastic recoil: cap crosses 29 um gap to R rim in ~0.6 ms (0.4 s film @ 650x dilation)
    rb.setLinvel({
      x: (isCap ? 0.048 : 0.034 + 0.018 * Math.cos(ang)) * S,
      y: (isCap ? -0.022 : -0.016 + 0.018 * Math.sin(ang)) * S,
      z: (isCap ? 0.014 : 0.010 + 0.012 * Math.cos(ang * 1.7)) * S,
    }, true);
    rb.setAngvel({ x: 7 * Math.sin(ang + 0.4), y: 6 * Math.cos(ang), z: isCap ? -9 : 8 * Math.sin(ang * 1.3) }, true);
    bodies.push({ name: c.name, kind: c.kind, rb });
  });

  const frames = 96; // 0.40 s @ 240 Hz
  const poses = [];
  const contacts = [];
  const colMap = new Map();
  world.colliders.forEach((col) => {
    const parent = col.parent();
    const idx = bodies.findIndex((b) => b.rb.handle === parent?.handle);
    if (idx >= 0) colMap.set(col.handle, idx);
  });
  const preSpd = new Float64Array(bodies.length);
  const lastHit = new Map();
  for (let f = 0; f < frames; f++) {
    // Snapshot PRE-SOLVER speeds: after world.step() the impact has already absorbed velocity!
    bodies.forEach((b, i) => {
      const v = b.rb.linvel();
      preSpd[i] = Math.hypot(v.x, v.y, v.z) / S;
    });
    world.step(eventQueue);
    for (const b of bodies) {
      const p = b.rb.translation();
      const q = b.rb.rotation();
      poses.push(p.x / S, p.y / S, p.z / S, q.x, q.y, q.z, q.w);
    }
    eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const key = h1 < h2 ? `${h1}:${h2}` : `${h2}:${h1}`;
      if (f - (lastHit.get(key) ?? -99) < 8) return;
      lastHit.set(key, f);
      for (const i of [colMap.get(h1), colMap.get(h2)]) {
        if (i === undefined || preSpd[i] < 0.005) continue;
        const massKg = bodies[i].rb.mass() * 1e-6;
        contacts.push({
          t_s: +(f / RATE).toFixed(5), body: i, speed_mps: +preSpd[i].toFixed(5),
          mass_kg: +massKg.toExponential(4), impulse_ns: +(massKg * preSpd[i] * 1e9).toFixed(5),
        });
      }
    });
  }
  world.free();
  return { bodies: bodies.map((b) => ({ name: b.name, kind: b.kind })), frames, sample_rate: RATE, poses, contacts };
}

function simulateMoultShed() {
  const world = new RAPIER.World({ x: 0, y: -9.81 * S, z: 0 });
  world.lengthUnit = 1.0; // 1 unit = 1 mm -> contact slop = 1 um
  world.timestep = 1 / RATE;
  world.numSolverIterations = 6;
  const eventQueue = new RAPIER.EventQueue(true);

  const floor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -280 * UM * S, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.5, 0.02, 1.5).setFriction(0.62).setRestitution(0.18)
    .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), floor);

  const capChunk = fea.chunks[0];
  const bodies = [];
  for (let i = 0; i < 7; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const th = (-0.55 + (i / 6) * 1.10);
    const px = side * 200 * UM + (side < 0 ? 1 : -1) * Math.cos(th) * 198 * UM;
    const py = Math.sin(th) * 198 * UM + 40 * UM;
    const pz = (14 + (i % 3) * 6) * UM;
    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(px * S, py * S, pz * S)
        .setRotation({ x: 0, y: 0, z: Math.sin(th / 2), w: Math.cos(th / 2) })
        .setCcdEnabled(true).setLinearDamping(0.25).setAngularDamping(0.3)
    );
    const he = capChunk.half_extents_m.map((v) => Math.max(v * S * 0.42, 0.0012));
    world.createCollider(RAPIER.ColliderDesc.cuboid(he[0], he[1], he[2]).setDensity(1.3)
      .setFriction(0.5).setRestitution(0.25).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), rb);
    rb.setLinvel({ x: side * -0.012 * S, y: (-0.025 - 0.005 * i) * S, z: (0.006 + 0.002 * i) * S }, true);
    rb.setAngvel({ x: 4 * Math.sin(i), y: 6 * Math.cos(i * 1.3), z: side * 9 }, true);
    bodies.push({ name: `shed_tooth_${i}`, kind: 'shed', rb });
  }

  const frames = 180; // 0.75 s @ 240 Hz
  const poses = [];
  const contacts = [];
  const colMap = new Map();
  world.colliders.forEach((col) => {
    const parent = col.parent();
    const idx = bodies.findIndex((b) => b.rb.handle === parent?.handle);
    if (idx >= 0) colMap.set(col.handle, idx);
  });
  const preSpd = new Float64Array(bodies.length);
  const lastHit = new Map();
  for (let f = 0; f < frames; f++) {
    bodies.forEach((b, i) => {
      const v = b.rb.linvel();
      preSpd[i] = Math.hypot(v.x, v.y, v.z) / S;
    });
    world.step(eventQueue);
    for (const b of bodies) {
      const p = b.rb.translation();
      const q = b.rb.rotation();
      poses.push(p.x / S, p.y / S, p.z / S, q.x, q.y, q.z, q.w);
    }
    eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const key = h1 < h2 ? `${h1}:${h2}` : `${h2}:${h1}`;
      if (f - (lastHit.get(key) ?? -99) < 10) return;
      lastHit.set(key, f);
      for (const i of [colMap.get(h1), colMap.get(h2)]) {
        if (i === undefined || preSpd[i] < 0.002) continue;
        const massKg = bodies[i].rb.mass() * 1e-6;
        contacts.push({
          t_s: +(f / RATE).toFixed(5), body: i, speed_mps: +preSpd[i].toFixed(5),
          mass_kg: +massKg.toExponential(4), impulse_ns: +(massKg * preSpd[i] * 1e9).toFixed(5),
        });
      }
    });
  }
  world.free();
  return { bodies: bodies.map((b) => ({ name: b.name, kind: b.kind })), frames, sample_rate: RATE, poses, contacts };
}

const sims = { midflank_snap: simulateMidflankSnap(), moult_shed: simulateMoultShed() };
const floats = [];
const meta = { schema: 'pillar6_rapier_v18', rate_hz: RATE, engine: '@dimforge/rapier3d-compat@0.21.0 (Apache-2.0)', sims: {} };
for (const [id, s] of Object.entries(sims)) {
  meta.sims[id] = {
    bodies: s.bodies,
    frames: s.frames,
    sample_rate: s.sample_rate,
    offset_floats: floats.length,
    contact_events: s.contacts,
  };
  floats.push(...s.poses);
}
const bin = new Float32Array(floats);
fs.writeFileSync(path.join(ASSETS, 'pillar6_rapier_v18.bin'), Buffer.from(bin.buffer));
fs.writeFileSync(path.join(ASSETS, 'pillar6_rapier_v18.json'), JSON.stringify(meta, null, 2));
console.log(JSON.stringify({
  sims: Object.fromEntries(Object.entries(meta.sims).map(([k, v]) => [k, {
    bodies: v.bodies.length, frames: v.frames, contacts: v.contact_events.length,
  }])),
  bin_kb: +(bin.byteLength / 1024).toFixed(1),
}, null, 2));
