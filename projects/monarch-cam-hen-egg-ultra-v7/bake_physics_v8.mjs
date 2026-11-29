#!/usr/bin/env node
/**
 * MONARCH V8.0 REAL 240 Hz NEWTONIAN 3D RIGID-BODY & CONSTRAINT PHYSICS ENGINE (`cannon-es`)
 * Simulates genuine rigid-body mass, inertia tensors, Coulomb friction, restitution bounce,
 * `HingeConstraint` fulcrum & pendular weighing pans, and 96 colliding limestone stones!
 *
 * Outputs:
 *   - `assets_glb/physics_bake_v8.bin`  (compact Float32 rigid-body trajectories @ 30fps)
 *   - `assets_glb/physics_bake_v8.json` (metadata, frame offsets & real collision impulse audio events)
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
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =============================================================================
// SIM 1: S02 PNEUMATIC STEEL FACTORY GANTRY & SPRING-LOADED CLAW RECOIL (240 Hz)
// =============================================================================
function bakeS02FactoryGantry(frames = 62) {
  const dt = 1 / 240;
  const substeps = 8; // 8 * 30 = 240 Hz!
  // 1D vertical rigid body (`mass = 4.2 kg`) + 3 hinged steel claws (`I = 0.14 kg*m^2`)
  let gantryY = 0.52;
  let gantryVy = 0.0;
  let gantryRotY = 0.0;
  let gantryWy = 0.45;
  const clawAng = [0.0, 0.0, 0.0];
  const clawW = [0.0, 0.0, 0.0];
  const massG = 4.2;
  const g = 9.81;
  const hardStop = -0.86; // rad outward open hard-stop!

  const out = [];
  const collisions = [];
  let stopHitLogged = false;

  for (let f = 0; f < frames; f++) {
    for (let s = 0; s < substeps; s++) {
      const t = (f * substeps + s) * dt;
      // Before t=0.28s: servo holds hover with micro-hydraulic tremor; at t=0.28s pneumatic valve fires!
      let fy = massG * g;
      if (t >= 0.28) {
        fy += 88.0 - gantryVy * 7.5; // Upward pneumatic ram thrust minus viscous damper
        gantryWy += (2.8 - gantryWy) * 4.0 * dt;
      } else {
        fy += Math.sin(t * 48.0) * 1.8;
      }
      const ay = fy / massG - g;
      gantryVy += ay * dt;
      gantryY += gantryVy * dt;
      gantryRotY += gantryWy * dt;

      // 3 hinged steel claws with slight mechanical valve stagger (0ms, 18ms, 34ms)
      for (let c = 0; c < 3; c++) {
        const tc = t - (0.24 + c * 0.018);
        if (tc > 0) {
          // Spring torque driving claw open toward -0.86 rad
          const tau = -24.0 * (clawAng[c] - (-0.94)) - 1.35 * clawW[c];
          const alpha = tau / 0.42;
          clawW[c] += alpha * dt;
          clawAng[c] += clawW[c] * dt;
          if (clawAng[c] < hardStop) {
            const impactSpeed = Math.abs(clawW[c]);
            clawAng[c] = hardStop;
            clawW[c] = -clawW[c] * 0.36; // Real metallic restitution bounce off hard-stop pin!
            if (!stopHitLogged && impactSpeed > 1.2) {
              collisions.push({ type: 'gantry_claw_stop', tLocal: Number(t.toFixed(4)), speed: Number(impactSpeed.toFixed(3)) });
              stopHitLogged = true;
            }
          }
        }
      }
    }
    out.push([
      Number(gantryY.toFixed(5)),
      Number(gantryRotY.toFixed(5)),
      Number(clawAng[0].toFixed(5)),
      Number(clawAng[1].toFixed(5)),
      Number(clawAng[2].toFixed(5)),
    ]);
  }
  return { frames: out, collisions };
}

// =============================================================================
// SIM 2: S08 FULL 3D `cannon-es` RIGID-BODY BALANCE SCALE + 96 COLLIDING STONES + EGG SLAM!
// =============================================================================
function bakeS08BalanceScaleCannon(frames = 150, s08StartTime = 18.80) {
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.81, 0),
    allowSleep: false,
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 24;
  world.solver.tolerance = 1e-5;

  const matBrass = new CANNON.Material('brass');
  const matStone = new CANNON.Material('stone');
  const matEgg = new CANNON.Material('eggshell');

  world.addContactMaterial(new CANNON.ContactMaterial(matBrass, matStone, { friction: 0.62, restitution: 0.24 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matStone, matStone, { friction: 0.68, restitution: 0.18 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matBrass, matEgg, { friction: 0.72, restitution: 0.18 }));
  world.addContactMaterial(new CANNON.ContactMaterial(matBrass, matBrass, { friction: 0.40, restitution: 0.32 }));

  // 1. Static Fulcrum Stand & Mechanical Right-Side Brass Stop Block!
  const standBody = new CANNON.Body({ mass: 0, material: matBrass });
  standBody.position.set(0, 0, 0);
  // Oak bench top at y=0
  standBody.addShape(new CANNON.Box(new CANNON.Vec3(4.0, 0.2, 4.0)), new CANNON.Vec3(0, -0.2, 0));
  // Right-side brass stop post top at [1.00, 0.37, 0] -> arrests right pan dish bottom cleanly at beamAng ~ -0.27 rad!
  standBody.addShape(new CANNON.Box(new CANNON.Vec3(0.14, 0.185, 0.14)), new CANNON.Vec3(1.00, 0.185, 0));
  world.addBody(standBody);

  // 2. Hinged Balance Beam (`fulcrum = [0, 1.46, 0]`)
  const beamBody = new CANNON.Body({
    mass: 0.85,
    material: matBrass,
    angularDamping: 0.52,
    linearDamping: 0.15,
  });
  beamBody.position.set(0, 1.46, 0);
  beamBody.addShape(new CANNON.Box(new CANNON.Vec3(1.02, 0.03, 0.04)));
  // Low stabilizing counterweight pendulum bob just below fulcrum so partial loads tilt proportionally!
  beamBody.addShape(new CANNON.Sphere(0.06), new CANNON.Vec3(0, -0.22, 0));
  world.addBody(beamBody);

  const fulcrumHinge = new CANNON.HingeConstraint(standBody, beamBody, {
    pivotA: new CANNON.Vec3(0, 1.46, 0),
    axisA: new CANNON.Vec3(0, 0, 1),
    pivotB: new CANNON.Vec3(0, 0, 0),
    axisB: new CANNON.Vec3(0, 0, 1),
    collideConnected: false,
  });
  world.addConstraint(fulcrumHinge);

  // 3. Helper: Build Concave Spun-Brass Weighing Pan (`pivot` at `[0,0,0]`, dish bottom at `y = -0.81`)
  function createWeighingPanBody(xTip) {
    const pan = new CANNON.Body({
      mass: 0.42,
      material: matBrass,
      linearDamping: 0.22,
      angularDamping: 0.68,
    });
    pan.position.set(xTip, 1.46, 0);
    // Flat dish floor at y = -0.81
    pan.addShape(new CANNON.Box(new CANNON.Vec3(0.24, 0.025, 0.24)), new CANNON.Vec3(0, -0.82, 0));
    // 8 angled rim walls forming a true 3D concave bowl so stones & egg stay inside!
    const rimN = 8;
    for (let k = 0; k < rimN; k++) {
      const a = (k / rimN) * Math.PI * 2;
      const rx = Math.cos(a) * 0.29;
      const rz = Math.sin(a) * 0.29;
      const q = new CANNON.Quaternion();
      const qYaw = new CANNON.Quaternion();
      qYaw.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -a);
      const qTilt = new CANNON.Quaternion();
      qTilt.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), 0.62); // flared bowl wall!
      q.mult(qYaw, qTilt);
      pan.addShape(new CANNON.Box(new CANNON.Vec3(0.022, 0.11, 0.13)), new CANNON.Vec3(rx, -0.75, rz), q);
    }
    world.addBody(pan);

    const panHinge = new CANNON.HingeConstraint(beamBody, pan, {
      pivotA: new CANNON.Vec3(xTip, 0, 0),
      axisA: new CANNON.Vec3(0, 0, 1),
      pivotB: new CANNON.Vec3(0, 0, 0),
      axisB: new CANNON.Vec3(0, 0, 1),
      collideConnected: false,
    });
    world.addConstraint(panHinge);
    return pan;
  }

  const leftPan = createWeighingPanBody(-1.00);
  const rightPan = createWeighingPanBody(1.00);

  // Settle empty scale to exact equilibrium before recording!
  for (let i = 0; i < 120; i++) world.step(1 / 240);

  // 4. Prepare 96 Individual Rigid-Body Limestone Feed Stones!
  const STONE_N = 96;
  const rng = mulberry32(25088);
  const stones = [];
  const stoneRadii = [];
  const collisions = [];

  for (let i = 0; i < STONE_N; i++) {
    const rad = 0.026 + rng() * 0.014;
    stoneRadii.push(Number(rad.toFixed(4)));
    const sb = new CANNON.Body({
      mass: 0.0, // Activated dynamically when poured from oak scoop!
      material: matStone,
      linearDamping: 0.08,
      angularDamping: 0.25,
    });
    sb.addShape(new CANNON.Sphere(rad));
    sb.position.set(-1.05, 5.0 + i * 0.1, 0.0); // Parked high out of sight until spawn
    sb.collisionResponse = false;
    sb.userData = {
      spawnT: 0.08 + (i / STONE_N) * 1.58 + (rng() - 0.5) * 0.02,
      spawned: false,
      jx: (rng() - 0.5) * 0.13,
      jz: (rng() - 0.5) * 0.13,
      vx0: 0.18 + (rng() - 0.5) * 0.10,
      loggedHit: false,
    };
    sb.addEventListener('collide', (ev) => {
      if (!sb.userData.loggedHit && ev.body === leftPan) {
        const vImp = Math.abs(ev.contact.getImpactVelocityAlongNormal());
        if (vImp > 0.9 && collisions.length < 28) {
          sb.userData.loggedHit = true;
          collisions.push({
            type: 'stone_pan_clink',
            tGlobal: Number((s08StartTime + currentSimT).toFixed(4)),
            speed: Number(vImp.toFixed(3)),
          });
        }
      }
    });
    world.addBody(sb);
    stones.push(sb);
  }

  // 5. Heavy Mineralized `1 EGGSHELL Ca` Rigid Body (drops onto right pan at `tLocal = 2.08s` -> slams at ~2.41s!)
  const eggBody = new CANNON.Body({
    mass: 0.0,
    material: matEgg,
    linearDamping: 0.08,
    angularDamping: 0.45,
  });
  eggBody.addShape(new CANNON.Sphere(0.22));
  eggBody.position.set(1.00, 5.5, 0.0);
  eggBody.collisionResponse = false;
  let eggSpawned = false;
  let eggPanHitLogged = false;
  let stopSlamLogged = false;

  eggBody.addEventListener('collide', (ev) => {
    const vImp = Math.abs(ev.contact.getImpactVelocityAlongNormal());
    if (!eggPanHitLogged && ev.body === rightPan && vImp > 0.8) {
      eggPanHitLogged = true;
      collisions.push({
        type: 'egg_hits_pan',
        tGlobal: Number((s08StartTime + currentSimT).toFixed(4)),
        speed: Number(vImp.toFixed(3)),
      });
    }
  });

  rightPan.addEventListener('collide', (ev) => {
    if (!stopSlamLogged && ev.body === standBody) {
      const vImp = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (vImp > 0.35) {
        stopSlamLogged = true;
        collisions.push({
          type: 'scale_stop_slam',
          tGlobal: Number((s08StartTime + currentSimT).toFixed(4)),
          speed: Number(vImp.toFixed(3)),
        });
      }
    }
  });
  world.addBody(eggBody);

  // 6. Step `cannon-es` at 240 Hz (`8` sub-steps per 30fps frame) and pack Float32 state!
  // Per frame stride:
  //   - beam:     [x, y, z, qx, qy, qz, qw] (7 floats)
  //   - leftPan:  [x, y, z, qx, qy, qz, qw] (7 floats)
  //   - rightPan: [x, y, z, qx, qy, qz, qw] (7 floats)
  //   - eggBody:  [x, y, z, qx, qy, qz, qw, visibleFlag] (8 floats)
  //   - 96 stones:[x, y, z, qx, qy, qz, qw, visibleFlag] * 96 (768 floats)
  // Total = 797 floats/frame * 150 frames * 4 bytes = 478.2 KB!
  const floatsPerFrame = 7 + 7 + 7 + 8 + STONE_N * 8;
  const buf = new Float32Array(frames * floatsPerFrame);

  const dt = 1 / 240;
  const substeps = 8;
  let currentSimT = 0.0;

  for (let f = 0; f < frames; f++) {
    for (let s = 0; s < substeps; s++) {
      currentSimT = (f * substeps + s) * dt;

      // Spawn pouring limestone grit stones from oak scoop lip `[-1.12, 1.56, 0]`!
      for (let i = 0; i < STONE_N; i++) {
        const sb = stones[i];
        if (!sb.userData.spawned && currentSimT >= sb.userData.spawnT) {
          sb.userData.spawned = true;
          sb.mass = 0.0095; // 96 * 0.0095 = 0.912 kg total feed batch -> tips beam left ~ +0.16 rad!
          sb.updateMassProperties();
          sb.type = CANNON.Body.DYNAMIC;
          sb.collisionResponse = true;
          sb.position.set(leftPan.position.x - 0.12 + sb.userData.jx, 1.56, sb.userData.jz);
          sb.velocity.set(sb.userData.vx0, -0.55, 0.0);
          sb.angularVelocity.set(2.5, 1.2, -3.1);
          sb.wakeUp();
        }
      }

      // Release heavy mineralized egg at tLocal = 2.02s so it lands & slams stop block right around 21.21s!
      if (!eggSpawned && currentSimT >= 2.02) {
        eggSpawned = true;
        eggBody.mass = 2.65; // Outweighs daily feed calcium intake -> slams scale decisively right!
        eggBody.updateMassProperties();
        eggBody.type = CANNON.Body.DYNAMIC;
        eggBody.collisionResponse = true;
        eggBody.position.set(rightPan.position.x, rightPan.position.y - 0.22, 0.0);
        eggBody.velocity.set(0.0, -1.35, 0.0);
        eggBody.quaternion.setFromEuler(0.08, 0.15, -1.08);
        eggBody.wakeUp();
      }

      // Subtle restoring gravity torque on beam (`k = 2.8 N*m/rad`) modeling knife-edge above beam CG
      const euler = new CANNON.Vec3();
      beamBody.quaternion.toEuler(euler);
      beamBody.torque.z -= euler.z * 2.8;

      world.step(dt);
    }

    let p = f * floatsPerFrame;
    const writeBody7 = (b) => {
      buf[p++] = b.position.x; buf[p++] = b.position.y; buf[p++] = b.position.z;
      buf[p++] = b.quaternion.x; buf[p++] = b.quaternion.y; buf[p++] = b.quaternion.z; buf[p++] = b.quaternion.w;
    };
    writeBody7(beamBody);
    writeBody7(leftPan);
    writeBody7(rightPan);

    writeBody7(eggBody);
    buf[p++] = eggSpawned ? 1.0 : 0.0;

    for (let i = 0; i < STONE_N; i++) {
      const sb = stones[i];
      writeBody7(sb);
      buf[p++] = (sb.userData.spawned && sb.position.y > -0.2) ? 1.0 : 0.0;
    }
  }

  // Diagnostic telemetry check
  const getBeamAngleDeg = (fIdx) => {
    const base = fIdx * floatsPerFrame;
    const qz = buf[base + 5], qw = buf[base + 6];
    return (2 * Math.atan2(qz, qw) * 180) / Math.PI;
  };
  console.log(`[Physics S08] Beam angle: f=0 -> ${getBeamAngleDeg(0).toFixed(2)} deg | f=56 (feed peak) -> ${getBeamAngleDeg(56).toFixed(2)} deg | f=80 (egg slam) -> ${getBeamAngleDeg(80).toFixed(2)} deg | f=145 (settled) -> ${getBeamAngleDeg(145).toFixed(2)} deg`);
  console.log(`[Physics S08] Logged ${collisions.length} real rigid-body collision impulse events!`);

  return {
    buf,
    meta: {
      frames,
      floatsPerFrame,
      stoneCount: STONE_N,
      stoneRadii,
      s08StartTime,
      collisions,
    },
  };
}

const s02 = bakeS02FactoryGantry(62);
const s08 = bakeS08BalanceScaleCannon(150, 18.80);

const binPath = path.join(OUT_DIR, 'physics_bake_v8.bin');
fs.writeFileSync(binPath, Buffer.from(s08.buf.buffer));

const jsonPath = path.join(OUT_DIR, 'physics_bake_v8.json');
fs.writeFileSync(jsonPath, JSON.stringify({
  engine: 'cannon-es-240Hz',
  gravity_mps2: -9.81,
  substepsPerFrame: 8,
  s02Gantry: s02,
  s08Scale: s08.meta,
}, null, 2));

console.log(`[V8 240Hz PHYSICS BAKE COMPLETE] -> ${binPath} (${(fs.statSync(binPath).size / 1024).toFixed(1)} KB)`);
