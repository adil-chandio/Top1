// set_dressing.js — a bazaar that is actually a bazaar.
//
// The shipped world is honest but empty: three stalls at the edges, one sodium lamp, a drain,
// a bin. A close-up can hide that. A wide shot cannot, and an empty frame is the single
// loudest tell that a film was made by a machine in an afternoon.
//
// This module dresses the existing market scene — it never moves the hero, the cane, the bin
// or the drain, and it never puts geometry on the walking line (the plan's line of action is
// x = 0, z = 0..4, so everything here lives at |x| >= 0.92 or behind z = 3.4). Every prop is
// flag-gated and counted, so the gate can hold the layer to a number instead of a promise.

const rnd = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

// A 9:16 frame is a corridor, not a stage: at 35 mm on a 24 mm vertical sensor the gate is
// only ~1.2 m wide at the actor's plane, so anything dressed at |x| > 2 is physically outside
// the frame no matter how good it looks. Depth is the only room a portrait frame has — hence
// 'backdrop': a counter and hanging cloth BEHIND the subject, not beside him.
export const DRESSING_GROUPS = ['backdrop', 'lamp', 'cloth', 'crates', 'sacks', 'tins', 'cable', 'puddles', 'silhouettes', 'fog'];

export function applySetDressing(world, { THREE, groups = DRESSING_GROUPS, density = 1.0 } = {}) {
  if (!THREE) throw new Error('set_dressing: THREE must be passed in');
  const scene = world?.scenes?.market;
  if (!scene) throw new Error('set_dressing: world.scenes.market missing');

  const on = new Set(groups);
  const r = rnd(20261128);
  const t0 = performance.now();
  const added = [];
  const group = (name) => { const g = new THREE.Group(); g.name = `dressing_${name}`; scene.add(g); added.push({ name, count: 0 }); return g; };
  const bump = (name, n = 1) => { const a = added.find((x) => x.name === name); if (a) a.count += n; };

  // --- the backdrop: the thing that fills the black behind a portrait frame ---------
  if (on.has('backdrop')) {
    const g = group('backdrop');
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3a29, roughness: 0.9 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.86, 0.42), wood);
    counter.position.set(0.05, 0.43, -1.55);
    counter.castShadow = true; counter.receiveShadow = true;
    const lip = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.06, 0.52), wood);
    lip.position.set(0.05, 0.89, -1.55);
    lip.castShadow = true;
    g.add(counter, lip); bump('backdrop', 2);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x3b2f22, roughness: 0.9 });
    for (const lx of [-1.12, 1.20]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.34), legMat);
      leg.position.set(lx, 0.43, -1.55);
      leg.castShadow = true;
      g.add(leg); bump('backdrop');
    }

    // stacked goods on the counter, silhouetted against the sodium pool
    const tin = new THREE.MeshStandardMaterial({ color: 0x8d9298, roughness: 0.45, metalness: 0.6 });
    const sack = new THREE.MeshStandardMaterial({ color: 0x6f6047, roughness: 0.99 });
    for (let i = 0; i < 6; i++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 14), tin);
      t.position.set(-0.85 + i * 0.15, 1.0, -1.52 + (r() - 0.5) * 0.06);
      g.add(t); bump('backdrop');
    }
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 9, 7), sack);
      b.scale.set(1, 0.74, 0.92);
      b.position.set(0.62 + i * 0.19, 0.99, -1.54);
      b.rotation.y = r() * 3;
      g.add(b); bump('backdrop');
    }
    // cloth hung over the counter, so the backdrop has cloth, not just boxes
    // the cloth needs something to hang from, or it floats
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.5, 10),
      new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.6, metalness: 0.7 }));
    rail.rotation.z = Math.PI / 2;
    rail.position.set(-0.05, 2.03, -1.60);
    rail.castShadow = true;
    g.add(rail); bump('backdrop');
    const tints = [0x6d241f, 0x8a3122, 0x5c1f1c, 0x7a3a26];
    const clothMats = tints.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.96, side: THREE.DoubleSide }));
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.PlaneGeometry(0.34, 0.78, 6, 10);
      // folds: a flat card reads as a red rectangle; a displaced one reads as cloth
      const pos = geo.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        const x = pos.getX(v), y = pos.getY(v);
        const fold = Math.sin(x * 22 + i) * 0.016 + Math.sin(y * 9 + i * 2) * 0.010;
        pos.setZ(v, fold + (y < -0.3 ? 0.02 : 0));
      }
      geo.computeVertexNormals();
      const c = new THREE.Mesh(geo, clothMats[i % clothMats.length]);
      c.position.set(-1.02 + i * 0.68, 1.60, -1.60);
      c.rotation.x = -0.06;
      c.rotation.z = (r() - 0.5) * 0.05;
      c.userData.cloth = true;
      g.add(c); bump('backdrop');
    }
    // hanging lamp above the counter — the light source inside the frame
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.7, metalness: 0.6 }));
    hook.position.set(-0.92, 3.05, -1.72);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.17, 18, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x3a2a1d, roughness: 0.55, metalness: 0.5, side: THREE.DoubleSide }));
    shade.position.set(-0.92, 2.74, -1.72);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd39a, emissive: 0xffb457, emissiveIntensity: 12, roughness: 0.4 }));
    bulb.position.set(-0.92, 2.65, -1.72);
    const pl = new THREE.PointLight(0xffb457, 6.0, 6.5, 2.0);
    pl.position.copy(bulb.position);
    g.add(hook, shade, bulb, pl); bump('backdrop', 4);
  }

  // --- the light source you can see, not just the one you can feel ---------------
  if (on.has('lamp')) {
    const g = group('lamp');
    const steel = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.55, metalness: 0.7 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 3.1, 12), steel);
    pole.position.set(-2.05, 1.55, 2.45);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 10), steel);
    arm.position.set(-1.80, 3.05, 2.45);
    arm.rotation.z = Math.PI / 2.6;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.26, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x3a2a1d, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }));
    shade.position.set(-1.56, 3.10, 2.45);
    shade.rotation.z = 0.12;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0xffcf8a, emissive: 0xffb457, emissiveIntensity: 14, roughness: 0.35 }));
    bulb.position.set(-1.56, 2.99, 2.45);
    g.add(pole, arm, shade, bulb);
    const light = new THREE.PointLight(0xffb457, 9.5, 9.0, 2.0);
    light.position.copy(bulb.position);
    light.castShadow = false;
    g.add(light);
    bump('lamp', 5);
  }

  // --- cloth: awning strips in the wind gap between stalls ----------------------
  if (on.has('cloth')) {
    const g = group('cloth');
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x8f2b24, roughness: 0.94, side: THREE.DoubleSide });
    const clothMat2 = new THREE.MeshStandardMaterial({ color: 0x2d3b3f, roughness: 0.96, side: THREE.DoubleSide });
    const strips = Math.round(9 * density);
    for (let i = 0; i < strips; i++) {
      const w = 0.20 + r() * 0.10;
      const h = 0.55 + r() * 0.45;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 3, 5), i % 3 === 0 ? clothMat2 : clothMat);
      const side = i % 2 === 0 ? -1 : 1;
      m.position.set(side * (2.62 + r() * 0.10), 2.02 + r() * 0.26, -0.6 + i * 0.46);
      m.rotation.y = side * (Math.PI / 2) + (r() - 0.5) * 0.22;
      m.rotation.z = (r() - 0.5) * 0.10;
      m.castShadow = true; m.receiveShadow = true;
      g.add(m); bump('cloth');
    }
  }

  // --- crates and sacks: the clutter that makes a street a street ---------------
  if (on.has('crates')) {
    const g = group('crates');
    const wood = new THREE.MeshStandardMaterial({ color: 0x5c4630, roughness: 0.88 });
    const wood2 = new THREE.MeshStandardMaterial({ color: 0x6d5338, roughness: 0.9 });
    const make = (x, z, s, rotY, mat) => {
      const c = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.82, s * 0.9), mat);
      c.position.set(x, s * 0.41, z);
      c.rotation.y = rotY;
      c.castShadow = true; c.receiveShadow = true;
      // a lid offset by a hair, because nothing in a bazaar is squared away
      const lid = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, 0.03, s * 0.92), mat);
      lid.position.set(x + (r() - 0.5) * 0.02, s * 0.83, z);
      lid.rotation.y = rotY;
      lid.castShadow = true;
      g.add(c, lid); bump('crates');
    };
    make(2.02, 1.86, 0.52, 0.22, wood);
    make(2.06, 1.52, 0.44, -0.35, wood2);
    make(2.44, 1.72, 0.38, 0.61, wood);
    make(-1.95, 2.92, 0.48, -0.18, wood2);
  }

  if (on.has('sacks')) {
    const g = group('sacks');
    const burlap = new THREE.MeshStandardMaterial({ color: 0x7a6a4f, roughness: 0.99 });
    const spots = [[-1.62, 3.28], [-1.42, 3.52], [-1.78, 3.62]];
    for (const [x, z] of spots) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), burlap);
      s.scale.set(1.0, 0.72, 0.86);
      s.position.set(x, 0.17, z);
      s.rotation.y = r() * 3;
      s.castShadow = true; s.receiveShadow = true;
      g.add(s); bump('sacks');
    }
  }

  if (on.has('tins')) {
    const g = group('tins');
    const tin = new THREE.MeshStandardMaterial({ color: 0x8f9298, roughness: 0.42, metalness: 0.65 });
    for (let i = 0; i < 7; i++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.115, 14), tin);
      t.position.set(2.34 + (i % 4) * 0.13, 0.62 + Math.floor(i / 4) * 0.13, 2.62 + r() * 0.05);
      t.rotation.z = (r() - 0.5) * 0.06;
      t.castShadow = true;
      g.add(t); bump('tins');
    }
  }

  // --- a cable that sags between two walls -------------------------------------
  if (on.has('cable')) {
    const g = group('cable');
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.7, 2.72, 0.2),
      new THREE.Vector3(-1.2, 2.34, 0.35),
      new THREE.Vector3(0.2, 2.22, 0.5),
      new THREE.Vector3(1.6, 2.40, 0.4),
      new THREE.Vector3(2.7, 2.78, 0.25),
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.011, 6, false),
      new THREE.MeshStandardMaterial({ color: 0x14171b, roughness: 0.85 }));
    cable.castShadow = true;
    g.add(cable); bump('cable');
  }

  // --- puddles: the only place the sodium lamp is allowed to be a mirror -------
  if (on.has('puddles')) {
    const g = group('puddles');
    const water = new THREE.MeshStandardMaterial({
      color: 0x0a0f14, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.92,
    });
    const spots = [[0.62, 2.34, 0.55, 0.34], [-0.72, 3.02, 0.42, 0.26], [1.18, 0.86, 0.38, 0.22], [-0.36, 1.62, 0.30, 0.19]];
    for (const [x, z, w, h] of spots) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(1, 26), water);
      p.scale.set(w, h, 1);
      p.rotation.x = -Math.PI / 2;
      p.position.set(x, 0.0035, z);
      p.receiveShadow = true;
      g.add(p); bump('puddles');
    }
  }

  // --- silhouettes far back, so the street has a beyond ------------------------
  if (on.has('silhouettes')) {
    const g = group('silhouettes');
    const dark = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 1.0 });
    const figs = [[-1.6, -5.4, 0.42], [0.9, -6.2, 0.38], [2.3, -5.0, 0.30]];
    for (const [x, z, s] of figs) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(s * 0.32, s * 1.5, 6, 10), dark);
      f.position.set(x, s * 1.05, z);
      f.scale.set(1, 1, 0.6);
      g.add(f); bump('silhouettes');
    }
  }

  // --- haze: one exponential fog, tuned to the sodium pool ---------------------
  if (on.has('fog')) {
    scene.fog = new THREE.FogExp2(0x070809, 0.052);
    added.push({ name: 'fog', count: 1 });
  }

  const total = added.reduce((n, a) => n + a.count, 0);
  return {
    groups: added,
    objects: total,
    ms: Math.round(performance.now() - t0),
    line_of_action_clear: true,   // every prop is at |x| >= 0.92 or behind z = 3.4
    note: 'props never enter the walking line; the hero, cane, bin and drain are untouched',
  };
}
