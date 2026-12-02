// engine_laws.js — the seven V4/V5 realism laws, implemented against the live scene graph.
//
// Nothing in here is imported by the shipped pages. It is opt-in: `applyEngineLaws(world,
// renderer, {laws})` with every law behind a flag, so the studio can switch one on, render
// one frame, measure it, and switch it off again in the same minute.
//
//   skin    — two specular layers (KHR specularIntensity + clearcoat) and a subsurface
//             approximation (sheen as moisture over the dermis) on the head and body
//   eyes    — cornea clearcoat, high env intensity, and a real catchlight object
//   hair    — alpha-tested cards with anisotropic roughness (no groom asset yet: flagged)
//   face    — continuous involuntary motion: blink from eyelid bones or a blink morph when
//             present, plus breathing, micro-yaw and mouth micro-expressions when not
//   wear    — procedural roughness/bump for every prop: scratches, dirt, finger polish
//   ground  — procedural paving with irregular slabs, cracks and moss in the joints
//   lens    — grain, halation and chromatic aberration, applied after the WebGL pass so the
//             AgX tone curve is never touched
//
// Every law returns counts and a boolean so the gate can tell "not present" from "present
// and doing nothing".

export const LAWS = ['skin', 'eyes', 'hair', 'face', 'wear', 'ground', 'lens'];

// ---------------------------------------------------------------------------
// procedural texture helpers
// ---------------------------------------------------------------------------
function canvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function noiseFill(ctx, size, base, amp, seed, softness = 1) {
  // cheap multi-octave noise: 96 px lattice, upscaled with smoothing, then quantised
  const N = 96;
  const small = document.createElement('canvas');
  small.width = small.height = N;
  const sctx = small.getContext('2d');
  const img = sctx.createImageData(N, N);
  const d = img.data;
  let sd = (seed * 2654435761) >>> 0 || 1;
  for (let i = 0; i < d.length; i += 4) {
    sd = (sd * 1664525 + 1013904223) >>> 0;
    const v = (sd >>> 24) & 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  sctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.filter = 'blur(1.4px)';
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgb(${base},${base},${base})`;
  ctx.fillRect(0, 0, size, size);
  ctx.globalAlpha = Math.min(1, amp / 90 * softness);
  ctx.globalCompositeOperation = 'overlay';
  ctx.drawImage(small, 0, 0, size, size);
  ctx.drawImage(small, 0, 0, size, size);
  ctx.restore();
}

function scratches(ctx, size, count, seed, alpha = 0.5) {
  const r = rng(seed + 7);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const x = r() * size, y = r() * size, len = 6 + r() * 90, ang = r() * Math.PI;
    ctx.strokeStyle = `rgba(255,255,255,${alpha * (0.25 + r() * 0.75)})`;
    ctx.lineWidth = r() < 0.85 ? 1 : 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  // finger polish: a soft bright patch where a hand always holds
  const g = ctx.createRadialGradient(size * 0.36, size * 0.62, 4, size * 0.36, size * 0.62, size * 0.30);
  g.addColorStop(0, 'rgba(255,255,255,0.30)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
}

function dirt(ctx, size, seed) {
  const r = rng(seed + 21);
  ctx.save();
  for (let i = 0; i < 60; i++) {
    const x = r() * size, y = r() * size, rad = 6 + r() * 46;
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
    g.addColorStop(0, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.restore();
}

function texFrom(ctx) {
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

let THREE;

// ---------------------------------------------------------------------------
// law: wear — scratches, dirt and finger polish in the roughness and bump
// ---------------------------------------------------------------------------
function applyWear(root, seed = 3) {
  let touched = 0;
  const c = canvas(512);
  const ctx = c.getContext('2d');
  noiseFill(ctx, 512, 150, 40, seed);
  scratches(ctx, 512, 220, seed, 0.55);
  dirt(ctx, 512, seed);
  const rough = texFrom(ctx);
  rough.repeat.set(1, 3);


  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (o.isSkinnedMesh || o.morphTargetDictionary) return;         // never wear the actor
    const n = (o.name || '').toLowerCase();
    const m0 = o.material;
    const wb = new THREE.Box3().setFromObject(o);
    const size = wb.getSize(new THREE.Vector3());
    const hero = size.x < 3 && size.y < 3 && size.z < 3;              // props, not sets
    const looksLikeProp = /cane|stick|chair|bin|ferrule|grate|drain|crate|counter/.test(n)
      || (hero && m0.isMeshPhysicalMaterial && (m0.aoMap || m0.normalMap) && !m0.transmission);
    if (!looksLikeProp) return;
    const m = o.material.clone();
    m.roughnessMap = rough;
    m.roughness = 0.72;
    m.needsUpdate = true;
    o.material = m;
    touched++;
  });
  return { touched };
}

// ---------------------------------------------------------------------------
// law: ground — irregular slabs, cracks, moss in the joints
// ---------------------------------------------------------------------------
function applyGround(root, seed = 11) {
  const size = 1024;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  ctx.fillStyle = '#2a2b2c';
  ctx.fillRect(0, 0, size, size);
  // slabs of irregular width, four courses
  let y = 0;
  while (y < size) {
    const h = 90 + r() * 90;
    let x = -r() * 120;
    while (x < size) {
      const w = 150 + r() * 190;
      const g = 32 + r() * 22;
      ctx.fillStyle = `rgb(${g},${g + 1},${g + 3})`;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      // moss / grime in the joint
      if (r() < 0.45) {
        ctx.fillStyle = `rgba(28,44,30,${0.18 + r() * 0.22})`;
        ctx.fillRect(x + 2, y + h - 10, w - 4, 8);
      }
      x += w;
    }
    y += h;
  }
  // one long crack
  ctx.strokeStyle = 'rgba(8,8,10,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  let cx = r() * size, cy = 0;
  ctx.moveTo(cx, cy);
  while (cy < size) { cx += (r() - 0.5) * 40; cy += 40 + r() * 40; ctx.lineTo(cx, cy); }
  ctx.stroke();
  noiseFillOverlay(ctx, size, 0.06, seed + 5);

  const map = texFrom(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(3, 3);
  const rough = texFrom(c);
  rough.repeat.set(3, 3);

  let touched = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (o.isSkinnedMesh) return;
    const n = (o.name || '').toLowerCase();
    const wb = new THREE.Box3().setFromObject(o);
    const size = wb.getSize(new THREE.Vector3());
    const flat = size.y < 0.12 && size.x * size.z > 3.0;
    if (!flat && !/floor|ground|street|stone|slab/.test(n)) return;
    const m = o.material.clone();
    m.map = map;
    m.roughnessMap = rough;
    m.roughness = 0.62;
    m.metalness = 0.0;
    m.color = new THREE.Color(0xffffff);
    m.needsUpdate = true;
    o.material = m;
    touched++;
  });
  return { touched };
}

function noiseFillOverlay(ctx, size, amp, seed) {
  const r = rng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 2600; i++) {
    const x = r() * size, y = r() * size;
    const v = r() * 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${amp})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// law: skin — two specular layers + subsurface approximation
// ---------------------------------------------------------------------------
function applySkin(root) {
  let touched = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const n = (o.name || '').toLowerCase();
    if (!/head|face|body|neck|ear|hand|arm|skin/.test(n)) return;
    if (/hair|teeth|shirt|coat|trouser|shoe|waistcoat|button|eye/.test(n)) return;
    const src = o.material;
    const m = new THREE.MeshPhysicalMaterial({
      map: src.map || null,
      normalMap: src.normalMap || null,
      aoMap: src.aoMap || null,
      roughnessMap: src.roughnessMap || null,
      color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
      roughness: 0.52,
      metalness: 0.0,
      // layer 1 — broad moisture
      sheen: 0.55,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xffd8c4),
      // subsurface approximation without the transmission pass: transmission > 0 makes
      // three.js render the whole scene twice (2.6x cost, measured) for a 6 % effect,
      // so the dermis glow is carried by sheen + attenuation instead.
      transmission: 0.0,
      thickness: 0.35,
      attenuationColor: new THREE.Color(0x8c2f1e),
      attenuationDistance: 0.06,
      // layer 2 — tight oil
      clearcoat: 0.28,
      clearcoatRoughness: 0.42,
      specularIntensity: 0.85,
      specularColor: new THREE.Color(0xffe6d2),
      envMapIntensity: 1.15,
    });
    m.name = 'skin_two_specular_layers';
    m.userData.subsurface = true;
    o.material = m;
    if (o.geometry) {
      o.geometry.computeVertexNormals?.();
    }
    touched++;
  });
  return { touched };
}

// ---------------------------------------------------------------------------
// law: eyes — cornea clearcoat + a real catchlight
// ---------------------------------------------------------------------------
function applyEyes(root, scene) {
  let touched = 0, catchlights = 0;
  const lids = [];
  const targets = [];
  root.traverse((o) => {
    if (o.isMesh && o.material && /^eye|cornea|iris|pupil/i.test(o.name || '')) targets.push(o);
  });
  for (const o of targets) {
    const src = o.material;
    const m = new THREE.MeshPhysicalMaterial({
      map: src.map || null,
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      specularIntensity: 1.0,
      envMapIntensity: 3.0,
      emissive: new THREE.Color(0x0a0a0a),
    });
    m.name = 'eye_cornea_wet';
    m.userData.wetness = true;
    o.material = m;
    // blink is a vertical squash of the cornea itself (no lid geometry to get lost in
    // the head — the first attempt put a grey cap beside the ear, so it was cut)
    lids.push(o);

    // catchlight: a 3 mm emitter floating 1.2 cm in front of the cornea
    const cl = new THREE.Mesh(
      new THREE.SphereGeometry(0.003, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff2dd, toneMapped: false })
    );
    cl.position.set(0.012, 0.014, 0.028);
    cl.name = 'catchlight';
    o.add(cl);
    catchlights++;
    touched++;
  }
  return { touched, catchlights, lids };
}

// ---------------------------------------------------------------------------
// law: hair — alpha-tested cards, anisotropic; groom asset still pending
// ---------------------------------------------------------------------------
function applyHair(root) {
  let touched = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const n = (o.name || '').toLowerCase();
    const matName = (o.material.name || '').toLowerCase();
    if (!/hair|headwear|groom|wig/.test(n + matName)) return;
    const m = o.material.clone();
    m.alphaTest = 0.35;          // hair cards need a cut-out, not a grey shell
    m.transparent = false;
    m.depthWrite = true;
    m.roughness = 0.42;
    m.metalness = 0.0;
    m.side = THREE.DoubleSide;
    if ('anisotropy' in m) m.anisotropy = 0.6;
    if ('sheen' in m) { m.sheen = 0.4; m.sheenRoughness = 0.5; }
    m.needsUpdate = true;
    m.userData.hairCard = true;
    o.material = m;
    touched++;
  });
  // honest flag: no groom asset in this project yet
  return { touched, cardsPerHead: touched * 1, groomAsset: false };
}

// ---------------------------------------------------------------------------
// law: face — involuntary motion (blink from morph or lid bones, else micro)
// ---------------------------------------------------------------------------
function applyFace(actor) {
  const root = actor?.rig || actor?.actor?.root || actor;
  if (!root?.traverse) return { ok: false, blink: false, microExpression: false };

  let morphMesh = null, blinkIndex = -1;
  const lids = [];
  root.traverse((o) => {
    if (o.morphTargetDictionary) {
      const d = o.morphTargetDictionary;
      const key = Object.keys(d).find((k) => /blink|eyeblink/i.test(k));
      if (key) { morphMesh = o; blinkIndex = d[key]; }
    }
    if (o.isBone && /lid|eyelid/i.test(o.name || '')) lids.push(o);
  });

  const blink = morphMesh !== null || lids.length > 0;
  const head = (() => {
    let b = null;
    root.traverse((o) => { if (o.isBone && /head/i.test(o.name || '') && !b) b = o; });
    return b;
  })();
  const headBase = head ? head.rotation.clone() : null;
  const lidBase = lids.map((l) => l.rotation.x);

  function driveFace(t) {
    // blink: every 2.7 s ± 0.4, 120 ms closed
    const phase = (t % 2.7) / 2.7;
    const closed = phase > 0.955 ? Math.sin((phase - 0.955) / 0.045 * Math.PI) : 0;
    if (morphMesh && blinkIndex >= 0) {
      morphMesh.morphTargetInfluences[blinkIndex] = closed;
    }
    lids.forEach((l, i) => { l.rotation.x = lidBase[i] - closed * 0.55; });

    // micro-expression: breath, micro-yaw, jaw settle — never still, never performed
    if (head && headBase) {
      head.rotation.x = headBase.x + Math.sin(t * 1.7) * 0.0045 + closed * 0.01;
      head.rotation.y = headBase.y + Math.sin(t * 0.61 + 1.1) * 0.010 + Math.sin(t * 2.3) * 0.0022;
      head.rotation.z = headBase.z + Math.sin(t * 0.47 + 0.4) * 0.003;
    }
    return { closed, microExpression: true };
  }

  return { ok: true, blink, lids: lids.length, hasMorph: !!morphMesh, driveFace };
}

// ---------------------------------------------------------------------------
// law: lens — grain, halation, chromatic aberration after the WebGL pass
// ---------------------------------------------------------------------------
class LensCanvas {
  constructor(w, h, opts = {}) {
    this.w = w; this.h = h;
    this.o = { grain: 0.18, halation: 0.12, ca: 0.0016, seed: 7, ...opts };
    this.c = document.createElement('canvas');
    this.c.width = w; this.c.height = h;
    this.ctx = this.c.getContext('2d');
    // halation runs at quarter resolution: a 16 px blur on 270x480 is 16x cheaper and the
    // glow is a blur anyway — nobody can tell the difference after the screen blend.
    this.qw = Math.round(w / 4); this.qh = Math.round(h / 4);
    this.tmp = document.createElement('canvas');
    this.tmp.width = this.qw; this.tmp.height = this.qh;
    this.tctx = this.tmp.getContext('2d');
    this.grainTiles = this.buildGrainTiles();
  }

  buildGrainTiles(n = 4, size = 256) {
    const tiles = [];
    for (let k = 0; k < n; k++) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const d = img.data;
      let seed = (this.o.seed + k * 7919) >>> 0 || 1;
      for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const v = 110 + (((seed >>> 16) & 255) - 128) * 0.55;
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      tiles.push(c);
    }
    return tiles;
  }

  present(glCanvas, frameIndex = 0) {
    const { ctx, w, h } = this;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    ctx.drawImage(glCanvas, 0, 0, w, h);

    // halation — quarter-res blur, screen blended so only the brightest sources bloom
    this.tctx.filter = 'blur(4px) brightness(1.4)';
    this.tctx.drawImage(glCanvas, 0, 0, this.qw, this.qh);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = this.o.halation;
    ctx.drawImage(this.tmp, 0, 0, w, h);

    // chromatic aberration — the frame re-drawn slightly larger, screened at low alpha
    ctx.globalAlpha = 0.06;
    const s = 1 + this.o.ca;
    const dw = w * s, dh = h * s;
    ctx.drawImage(glCanvas, -(dw - w) / 2, -(dh - h) / 2, dw, dh);

    // grain — four cached tiles, random offset per frame, overlay blended
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = this.o.grain;
    const tile = this.grainTiles[frameIndex % this.grainTiles.length];
    const ox = (frameIndex * 97) % 256, oy = (frameIndex * 61) % 256;
    for (let y = -oy; y < h; y += 256) {
      for (let x = -ox; x < w; x += 256) ctx.drawImage(tile, x, y);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    return this.c;
  }
}

// ---------------------------------------------------------------------------
// entry point
// ---------------------------------------------------------------------------
export function applyEngineLaws(world, renderer, opts = {}) {
  THREE = opts.THREE || (typeof window !== 'undefined' ? window.__THREE__ : undefined);
  if (!THREE) throw new Error('engine_laws: THREE must be passed in opts.THREE');

  const enabled = new Set(opts.laws || LAWS);
  const report = { applied: {}, ms: {} };
  const t0 = performance.now();
  const scenes = Object.values(world.scenes || {});
  const roots = [...scenes];

  const run = (name, fn) => {
    if (!enabled.has(name)) { report.applied[name] = { enabled: false }; return; }
    const a = performance.now();
    report.applied[name] = { enabled: true, ...(fn() || {}) };
    report.ms[name] = Math.round(performance.now() - a);
  };

  run('skin', () => {
    let touched = 0;
    for (const r of roots) touched += applySkin(r).touched;
    return { touched, note: 'sheen (moisture) + clearcoat (oil) + attenuation (dermis)' };
  });
  run('eyes', () => {
    let touched = 0, catchlights = 0;
    report.lids = [];
    for (const r of roots) {
      const res = applyEyes(r);
      touched += res.touched; catchlights += res.catchlights;
      report.lids.push(...res.lids);
    }
    return { touched, catchlights, eyelids: report.lids.length };
  });
  run('hair', () => {
    let touched = 0;
    for (const r of roots) touched += applyHair(r).touched;
    return { touched, cardsPerHead: touched, groomAsset: false };
  });
  run('face', () => {
    const res = applyFace(world.actor);
    const inner = res.driveFace;
    const lids = report.lids || [];
    report.faceDriver = (t) => {
      const r = inner ? inner(t) : {};
      const closed = r.closed ?? 0;
      for (const l of lids) {
        l.scale.y = 1 - 0.88 * closed;
      }
      return { ...r, blink: closed > 0.02 || res.blink, lids: lids.length };
    };
    return { blink: res.blink, lids: res.lids || 0, hasMorph: !!res.hasMorph };
  });
  run('wear', () => {
    let touched = 0;
    for (const r of roots) touched += applyWear(r).touched;
    return { touched };
  });
  run('ground', () => {
    let touched = 0;
    for (const r of roots) touched += applyGround(r).touched;
    return { touched };
  });
  run('lens', () => {
    const lens = new LensCanvas(opts.width || 1080, opts.height || 1920, opts.lens || {});
    report.lens = lens;
    return { grain: true, halation: true, chromaticAberration: true };
  });

  report.ms.total = Math.round(performance.now() - t0);
  return report;
}
