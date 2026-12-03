// Planthopper Gears — procedural micro-CT cinema world.
// Deterministic: every frame is a pure function of (manifest, frame).
import * as THREE from 'three';
import {
  makeImaxMaterial,
  setImaxLightingPreset,
} from '/tools/monarch-v6-imax-sdk/index.js';

const V3 = THREE.Vector3;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const lerp = (a, b, p) => a + (b - a) * p;
const easeInOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeOutQuart = (p) => 1 - Math.pow(1 - p, 4);
const EASE = { easeInOutCubic, easeOutQuart };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ellipsoid(parent, radii, pos, mat, segments = 24) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segments, Math.floor(segments * 0.7)), mat);
  mesh.scale.set(radii[0], radii[1], radii[2]);
  mesh.position.set(pos[0], pos[1], pos[2]);
  parent.add(mesh);
  return mesh;
}

function segment(parent, a, b, r, mat, rEnd = r * 0.72) {
  const va = new V3(...a), vb = new V3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rEnd, r, len, 8, 1), mat);
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

function glowSphere(parent, radius, color, pos, opacity = 0.85) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 16, 12),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  m.position.set(...pos);
  parent.add(m);
  return m;
}

function makeMaterials(xray) {
  return {
    shell: makeImaxMaterial({
      color: xray ? '#1b6b70' : '#6f8246', emissive: xray ? '#14545a' : '#000000', specular: '#d8fff4', specPower: 0.72,
      rimTint: xray ? [0.2, 0.95, 0.9] : [0.55, 0.78, 0.32], rimStrength: 0.58,
      translucent: xray ? 0.62 : 0.14, transparent: xray, opacity: xray ? 0.5 : 1,
    }),
    shellDark: makeImaxMaterial({
      color: xray ? '#0d3c44' : '#3d4a2c', emissive: xray ? '#0d3a40' : '#000000', specular: '#a8e8dd', specPower: 0.5,
      rimTint: [0.25, 0.75, 0.7], rimStrength: 0.42, translucent: 0.3,
      transparent: xray, opacity: xray ? 0.42 : 1,
    }),
    eye: makeImaxMaterial({ color: '#050708', specular: '#9fe8ff', specPower: 0.95, rimStrength: 0.3 }),
    gear: makeImaxMaterial({
      color: '#ffb02e', emissive: '#ff8a1a', specular: '#fff3c4', specPower: 0.92,
      rimTint: [1.0, 0.62, 0.12], rimStrength: 0.85, translucent: 0.05,
    }),
    joint: makeImaxMaterial({
      color: xray ? '#0f4a52' : '#39452d', specular: '#b8e8dd', specPower: 0.55,
      rimTint: [0.3, 0.8, 0.72], rimStrength: 0.4, translucent: 0.4,
      transparent: xray, opacity: xray ? 0.35 : 1,
    }),
  };
}

// Curved gear rack: arc in the XY plane with teeth facing the midline (Z).
function createGearRack({ teeth = 12, radius = 0.42, arc = Math.PI * 0.95, side = 1, mat }) {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.075, 6, 48, arc), mat);
  rim.rotation.z = Math.PI / 2 - arc / 2;
  g.add(rim);
  const toothGeo = new THREE.BoxGeometry(0.15, 0.19, 0.24);
  for (let i = 0; i < teeth; i++) {
    const a = Math.PI / 2 - arc / 2 + (arc * i) / (teeth - 1);
    const tooth = new THREE.Mesh(toothGeo, mat);
    tooth.position.set(Math.cos(a) * radius, Math.sin(a) * radius, side * 0.08);
    tooth.rotation.z = a - Math.PI / 2;
    tooth.scale.set(1, 1, 1 + 0.12 * Math.sin(i * 1.7));
    g.add(tooth);
  }
  return g;
}

function createPlanthopper({ xray = false } = {}) {
  const mats = makeMaterials(xray);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  ellipsoid(body, [2.15, 1.0, 0.92], [-0.55, 0, 0], mats.shell);
  ellipsoid(body, [0.95, 0.82, 0.8], [0.85, 0.05, 0], mats.shell);
  ellipsoid(body, [0.68, 0.6, 0.62], [1.85, 0.1, 0], mats.shellDark);
  ellipsoid(body, [0.24, 0.24, 0.24], [2.18, 0.28, 0.38], mats.eye, 16);
  ellipsoid(body, [0.24, 0.24, 0.24], [2.18, 0.28, -0.38], mats.eye, 16);

  // Six articulated legs. Hind pair carries the gear racks at the hip.
  const legPairs = [
    { x: 1.15, reach: 1.1, lift: 0.9, spread: 0.85, r: 0.09 },
    { x: 0.45, reach: 1.35, lift: 1.15, spread: 1.1, r: 0.1 },
    { x: -0.55, reach: 1.85, lift: 1.55, spread: 1.35, r: 0.13 },
  ];
  const hind = [];
  for (const side of [-1, 1]) {
    for (const [idx, cfg] of legPairs.entries()) {
      const hip = [cfg.x, 0.1, side * 0.45];
      const knee = [cfg.x - cfg.reach * 0.35, cfg.lift, side * cfg.spread];
      const ankle = [cfg.x + cfg.reach * 0.45, cfg.lift * 0.28, side * (cfg.spread + 0.25)];
      const foot = [cfg.x + cfg.reach * 0.75, -0.05, side * (cfg.spread + 0.35)];
      segment(body, hip, knee, cfg.r, mats.shellDark);
      segment(body, knee, ankle, cfg.r * 0.72, mats.shell);
      segment(body, ankle, foot, cfg.r * 0.42, mats.shellDark);
      if (idx === 2) hind.push({ hip, knee, ankle, foot });
    }
  }

  const gearLeft = createGearRack({ teeth: 12, radius: 0.42, side: 1, mat: mats.gear });
  const gearRight = createGearRack({ teeth: 12, radius: 0.42, side: -1, mat: mats.gear });
  gearLeft.position.set(-0.55, 0.12, 0.22);
  gearRight.position.set(-0.55, 0.12, -0.22);
  gearLeft.rotation.y = Math.PI / 2;
  gearRight.rotation.y = -Math.PI / 2;
  if (!xray) { gearLeft.visible = false; gearRight.visible = false; }
  body.add(gearLeft, gearRight);

  return { root, body, gearLeft, gearRight, mats, hind };
}

function createHeroGearPair() {
  const mats = makeMaterials(true);
  const root = new THREE.Group();
  const left = new THREE.Group();
  const right = new THREE.Group();
  const R = 0.26;
  const teethL = 12, teethR = 13;
  for (const [g, teeth, side] of [[left, teethL, 1], [right, teethR, -1]]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 8, 64), mats.gear);
    g.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 20), mats.gear);
    hub.rotation.x = Math.PI / 2;
    g.add(hub);
    const toothGeo = new THREE.BoxGeometry(0.1, 0.12, 0.16);
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const tooth = new THREE.Mesh(toothGeo, mats.gear);
      tooth.position.set(Math.cos(a) * (R + 0.045), Math.sin(a) * (R + 0.045), side * 0.02);
      tooth.rotation.z = a - Math.PI / 2;
      g.add(tooth);
    }
  }
  left.position.x = -0.23;
  right.position.x = 0.23;
  root.add(left, right);

  const shell = ellipsoid(root, [0.82, 0.62, 0.48], [0, 0, 0], makeImaxMaterial({
    color: '#0e4a52', specular: '#8fe8dd', specPower: 0.5, rimTint: [0.2, 0.85, 0.8],
    rimStrength: 0.5, translucent: 0.7, transparent: true, opacity: 0.2,
    side: THREE.DoubleSide,
  }), 32);
  const contact = glowSphere(root, 0.09, '#ffd27a', [0, 0, 0.12], 0.75);
  return { root, left, right, shell, contact, mats };
}

function makeParticleCloud({ count = 90, bounds, color, size, seed = 7 }) {
  const rand = mulberry32(seed);
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = bounds.x0 + rand() * bounds.x1;
    pos[i * 3 + 1] = bounds.y0 + rand() * bounds.y1;
    pos[i * 3 + 2] = bounds.z0 + rand() * bounds.z1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color, size, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  return new THREE.Points(geo, mat);
}

function createCTSet() {
  const group = new THREE.Group();
  const insect = createPlanthopper({ xray: true });
  group.add(insect.root);

  const ringMat = makeImaxMaterial({ color: '#173c44', specular: '#7fe8dd', specPower: 0.8, rimTint: [0.3, 0.9, 0.9], rimStrength: 0.5, translucent: 0.1 });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(20, 0.7, 8, 96), ringMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(20, 0.45, 8, 96), ringMat);
  ring2.rotation.y = Math.PI / 3;
  group.add(ring1, ring2);

  const turntable = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.5, 1.0, 48), makeImaxMaterial({
    color: '#10181d', specular: '#8fb4c8', specPower: 0.6, rimStrength: 0.2,
  }));
  turntable.position.y = -11;
  group.add(turntable);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), makeImaxMaterial({
    color: '#070b0e', specular: '#3a6a72', specPower: 0.2, rimStrength: 0.08,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -11.6;
  group.add(floor);

  const scan = new THREE.Mesh(new THREE.BoxGeometry(34, 0.06, 20), new THREE.MeshBasicMaterial({
    color: '#5ff2e2', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  group.add(scan);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 44, 16, 1, true), new THREE.MeshBasicMaterial({
    color: '#5ff2e2', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  group.add(beam);
  const calib = ellipsoid(group, [1, 1, 1], [-11, -9.8, 0], makeImaxMaterial({
    color: '#a8b8bd', specular: '#ffffff', specPower: 0.9, rimTint: [0.7, 0.9, 1], rimStrength: 0.5,
  }), 20);
  const dust = makeParticleCloud({
    count: 100, bounds: { x0: -30, x1: 60, y0: -12, y1: 40, z0: -30, z1: 60 },
    color: '#8ff5e8', size: 0.12, seed: 19,
  });
  group.add(dust);
  return { group, insect, ring1, ring2, scan, beam, calib, dust };
}

function createMeadowSet() {
  const group = new THREE.Group();
  const insect = createPlanthopper({ xray: false });
  group.add(insect.root);
  const stemMat = makeImaxMaterial({ color: '#3d5a2c', specular: '#c8e8a8', specPower: 0.35, rimTint: [0.5, 0.8, 0.28], rimStrength: 0.4, translucent: 0.22 });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(240, 160), new THREE.MeshBasicMaterial({ color: '#7d9068' }));
  backdrop.position.set(0, 10, -48);
  group.add(backdrop);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.4, 52, 12), stemMat);
  stem.position.y = -13;
  group.add(stem);
  const leafMat = makeImaxMaterial({ color: '#315027', specular: '#b8d898', specPower: 0.3, rimTint: [0.45, 0.75, 0.25], rimStrength: 0.38, translucent: 0.3 });
  const leaves = [];
  for (const [x, y, z, s, rz] of [[-6, -8, -2, 1.0, 0.5], [7, -2, -4, 1.2, -0.55], [-8, 5, -7, 0.9, 0.7], [9, 9, -10, 1.4, -0.4]]) {
    const leaf = ellipsoid(group, [7 * s, 0.35, 2.0 * s], [x, y, z], leafMat, 20);
    leaf.rotation.z = rz;
    leaves.push(leaf);
  }
  for (const [x, z, h] of [[-18, -16, 40], [16, -20, 52], [-12, -28, 34], [22, -12, 44], [8, -35, 60]]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.8, h, 10), stemMat);
    st.position.set(x, -10, z);
    group.add(st);
  }
  const sun = glowSphere(group, 12, '#f2fbd8', [15, 22, -35], 0.5);
  const pollen = makeParticleCloud({
    count: 70, bounds: { x0: -30, x1: 60, y0: -15, y1: 40, z0: -35, z1: 35 },
    color: '#d8f0b0', size: 0.16, seed: 23,
  });
  group.add(pollen);
  return { group, insect, stem, leaves, pollen, sun };
}

function createGearSet() {
  const group = new THREE.Group();
  const hero = createHeroGearPair();
  group.add(hero.root);
  const ringMat = makeImaxMaterial({ color: '#0d343b', specular: '#5fd8cd', specPower: 0.7, rimTint: [0.2, 0.8, 0.75], rimStrength: 0.45, translucent: 0.15, transparent: true, opacity: 0.55 });
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3 + i * 0.35, 0.025, 6, 80), ringMat);
    ring.position.z = -1.2 - i * 0.25;
    group.add(ring);
  }
  const dust = makeParticleCloud({
    count: 110, bounds: { x0: -10, x1: 20, y0: -8, y1: 16, z0: -10, z1: 14 },
    color: '#5fd8cd', size: 0.07, seed: 31,
  });
  group.add(dust);
  return { group, hero, dust };
}

export function createPlanthopperWorld({ renderer, manifest }) {
  setImaxLightingPreset('cinema_lab');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#04080b');
  const subjectRoot = new THREE.Group();
  scene.add(subjectRoot);

  const ct = createCTSet();
  const meadow = createMeadowSet();
  const gear = createGearSet();
  subjectRoot.add(ct.group, meadow.group, gear.group);

  return { scene, subjectRoot, ct, meadow, gear, renderer, manifest };
}

const MOVE = {
  static: () => ({}),
  probe_macro_glide: (e) => ({ radius: 1 - 0.06 * e, lateral: 0.1 * e }),
  tracking_follow: (e) => ({ radius: 1 - 0.08 * e, lateral: -0.1 * e, lift: 0.03 * e }),
  truck_lateral: (e) => ({ lateral: 0.16 * e }),
  push_in: (e) => ({ radius: 1 - 0.14 * e }),
  pull_out: (e) => ({ radius: 1 + 0.16 * e, lift: 0.06 * e }),
  orbit_arc: (e) => ({ angle: 0.28 * e, radius: 1 - 0.04 * e }),
  crane_arc: (e) => ({ angle: -0.22 * e, lift: 0.18 * e, radius: 1 + 0.06 * e }),
  rack_focus_locked: () => ({}),
  dolly_zoom: (e) => ({ radius: 1 + 0.28 * e, fov: 1 - 0.22 * e }),
};

export function createPlanthopperDirector({ world, camera, manifest }) {
  const target = new V3();
  const base = new V3();
  const dir = new V3();
  const side = new V3();
  const up = new V3(0, 1, 0);

  function evaluateFrame(frame) {
    const t = frame / manifest.fps;
    let shot = manifest.shots[manifest.shots.length - 1];
    for (const s of manifest.shots) {
      if (frame >= s.frameStart && frame < s.frameEnd) { shot = s; break; }
    }
    const span = Math.max(1e-3, shot.t1 - shot.t0);
    const p = clamp((t - shot.t0) / span, 0, 1);
    const ease = EASE[shot.ease] || easeInOutCubic;
    const e = clamp(ease(p), 0, 1);

    const isCT = shot.sceneId === 'SET_CT_SCANNER';
    const isMeadow = shot.sceneId === 'SET_MEADOW_STEM';
    const isGear = shot.sceneId === 'SET_GEAR_VOID';
    world.ct.group.visible = isCT;
    world.meadow.group.visible = isMeadow;
    world.gear.group.visible = isGear;
    sceneBackground(world.scene, isCT, isMeadow, isGear);
    if (isMeadow) setImaxLightingPreset('rainforest_canopy', { fogStart: 500, fogRange: 2000 });
    else if (isCT) setImaxLightingPreset('abyssal_biolum');
    else setImaxLightingPreset('cinema_lab');

    target.set(shot.lookAt[0] * 1000, shot.lookAt[1] * 1000, shot.lookAt[2] * 1000);
    world.subjectRoot.position.copy(target);
    base.set(shot.cameraPos[0] * 1000, shot.cameraPos[1] * 1000, shot.cameraPos[2] * 1000);
    dir.copy(base).sub(target);
    const dist = Math.max(0.001, dir.length());
    dir.normalize();
    side.crossVectors(dir, up).normalize();

    const mv = (MOVE[shot.move] || MOVE.static)(e);
    const radius = dist * (mv.radius ?? 1);
    const angle = mv.angle ?? 0;
    const cosA = Math.cos(angle), sinA = Math.sin(angle);
    const rx = dir.x * cosA + dir.z * sinA;
    const rz = -dir.x * sinA + dir.z * cosA;
    const jitter = shot.move === 'static' ? 0 : 0.0015;
    const jx = jitter * dist * Math.sin(t * 7.3);
    const jy = jitter * dist * Math.cos(t * 5.1);
    camera.position.set(
      target.x + rx * radius + side.x * dist * (mv.lateral ?? 0) + jx,
      target.y + dir.y * radius + dist * (mv.lift ?? 0) + jy,
      target.z + rz * radius + side.z * dist * (mv.lateral ?? 0),
    );
    camera.near = 0.4;
    camera.far = 2500;
    camera.fov = clamp(shot.fovY * (mv.fov ?? 1), 10, 100);
    camera.updateProjectionMatrix();
    camera.lookAt(target);

    // Mechanism animation.
    const gearPhase = t * (shot.beatId === 'B7_SPEED_TEST' ? 9.5 : 2.4);
    for (const pair of [world.gear.hero, world.ct.insect]) {
      if (pair.left && pair.right) {
        pair.left.rotation.z = gearPhase;
        pair.right.rotation.z = -gearPhase * (12 / 13) + 0.12;
      }
    }
    if (world.gear.hero.contact) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 11.0);
      world.gear.hero.contact.scale.setScalar(0.7 + pulse * 0.8);
      world.gear.hero.contact.material.opacity = 0.35 + pulse * 0.55;
      world.gear.hero.shell.rotation.y = t * 0.12;
    }
    world.ct.scan.position.y = Math.sin(t * 1.7) * 7.5;
    world.ct.scan.material.opacity = 0.12 + 0.12 * (0.5 + 0.5 * Math.sin(t * 3.4));
    world.ct.ring1.rotation.z = t * 0.08;
    world.ct.ring2.rotation.z = -t * 0.06;
    world.ct.insect.root.rotation.y = shot.move === 'static' ? 0 : t * 0.16;
    world.ct.beam.material.opacity = 0.05 + 0.03 * Math.sin(t * 2.1);
    world.ct.dust.rotation.y = t * 0.01;
    world.meadow.pollen.rotation.y = -t * 0.015;
    world.gear.dust.rotation.y = t * 0.02;

    // Insect performance in meadow shots.
    const insect = world.meadow.insect.root;
    insect.position.set(0, 0, 0);
    if (shot.id === 'S03' || shot.id === 'S12') insect.position.y = -0.25 * Math.sin(p * Math.PI);
    if (shot.id === 'S05') {
      insect.position.x = lerp(-1.5, 2.0, e);
      insect.position.y = Math.sin(p * Math.PI) * 2.2;
      insect.rotation.z = -0.22 * Math.sin(p * Math.PI);
    }
    if (shot.id === 'S10') {
      insect.position.x = lerp(1.5, 0, e);
      insect.position.y = Math.sin((1 - p) * Math.PI * 0.5) * 1.5;
    }
    if (shot.id === 'S14') {
      const cyc = (t * 0.85) % 1;
      insect.position.x = lerp(-2.5, 2.5, cyc);
      insect.position.y = Math.abs(Math.sin(cyc * Math.PI)) * 2.6;
    }

    const focusDist = camera.position.distanceTo(target);
    const shallow = shot.dofMode === 'shallow';
    return {
      frame, time: t, shot, shotIndex: shot.index,
      fovY: camera.fov, focusDist,
      post: {
        focusDist,
        dofRange: shallow ? 14 : 60,
        maxBlur: shallow ? 2.8 : 1.1,
        bloomAmt: 0.28 + shot.intensity * 0.22,
        exposure: isMeadow ? 1.32 : isCT ? 1.24 : 1.18,
        time: t,
      },
    };
  }
  return { evaluateFrame };
}

function sceneBackground(scene, isCT, isMeadow, isGear) {
  const hex = isMeadow ? '#5f7352' : isGear ? '#030708' : '#04080b';
  if (scene.background.getHex() !== new THREE.Color(hex).getHex()) scene.background.set(hex);
}

function activeCaption(manifest, t) {
  for (const c of manifest.captions) if (t >= c.t0 && t < c.t1) return c;
  return null;
}

function protectedAt(manifest, t) {
  return manifest.protectedWindows.some(([a, b]) => t >= a && t < b);
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawPlanthopperHud(ctx, state, manifest) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  const { shot, time } = state;
  const hudFree = protectedAt(manifest, time);

  ctx.save();
  if (!hudFree) {
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(4,12,16,0.62)';
    ctx.fillRect(44, 48, 610, 118);
    ctx.strokeStyle = 'rgba(95,216,205,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(44, 48, 610, 118);
    ctx.fillStyle = '#7fe8dd';
    ctx.font = '700 27px "DejaVu Sans", sans-serif';
    ctx.fillText('TOP1 // MICRO-CT FORENSICS', 66, 66);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '600 23px "DejaVu Sans", sans-serif';
    ctx.fillText(`${shot.id}  ${shot.shotSize}  ${shot.focalMm}mm  ${shot.move.replace(/_/g, ' ')}`, 66, 106);
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.font = '500 20px "DejaVu Sans", sans-serif';
    ctx.fillText(`t=${time.toFixed(2)}s  f=${state.frame}  fovY ${state.fovY.toFixed(1)}`, 66, 138);

    // Forensic reticle on the mechanism.
    const cx = W * 0.5, cy = H * 0.46;
    ctx.strokeStyle = 'rgba(127,232,221,0.34)';
    ctx.lineWidth = 2;
    const r = Math.min(W, H) * 0.16;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r - 30, cy); ctx.lineTo(cx - r + 20, cy);
    ctx.moveTo(cx + r - 20, cy); ctx.lineTo(cx + r + 30, cy);
    ctx.stroke();
    ctx.fillStyle = 'rgba(127,232,221,0.75)';
    ctx.font = '600 19px "DejaVu Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ISSUS // HINDLEG GEAR PAIR', cx, cy + r + 18);
    ctx.textAlign = 'left';

    // Cadence strip.
    const barX = 80, barY = H - 110, barW = W - 160;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(barX, barY, barW, 3);
    for (const b of manifest.beats) {
      const x = barX + (b.t0 / manifest.durationSec) * barW;
      ctx.fillStyle = b.id === 'B4_GEAR_REVEAL' ? '#ffb02e' : '#5fd8cd';
      ctx.fillRect(x, barY - 12, 3, 20);
    }
    const px = barX + (time / manifest.durationSec) * barW;
    ctx.fillStyle = '#ff7a7a';
    ctx.fillRect(px - 1, barY - 20, 3, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '500 20px "DejaVu Sans", sans-serif';
    ctx.fillText('PLANTHOPPER GEARS // ENGLISH MASTER', barX, barY + 24);
  }

  // English captions — always on for accessibility.
  const cap = activeCaption(manifest, time);
  if (cap) {
    ctx.textAlign = 'center';
    ctx.font = '700 52px "DejaVu Sans", sans-serif';
    const lines = wrapText(ctx, cap.text, W - 170);
    const lineH = 64;
    const boxH = lines.length * lineH + 44;
    const boxY = H - 250 - boxH;
    ctx.fillStyle = 'rgba(3,8,10,0.74)';
    ctx.fillRect(70, boxY, W - 140, boxH);
    ctx.fillStyle = 'rgba(255,176,46,0.9)';
    ctx.fillRect(70, boxY, 7, boxH);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'top';
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, boxY + 22 + i * lineH));
    ctx.textAlign = 'left';
  }
  ctx.restore();
}
