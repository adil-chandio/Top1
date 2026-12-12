import re

# ============ 1) film_polar_v10.js += createDirector10 ============
s = open('projects/polar-bear-3d/film_polar_v10.js').read()
s += '''

// ==================== DIRECTOR 10 (4-minute timeline!) ====================
export function createDirector10(world, camera) {
  const SH = [
    { id: 'A', f0: 0, f1: 192, from: { pos: [8.5, 3.2, 9.5], look: [1.2, 1.5, 0.5], fov: 42 }, to: { pos: [7.2, 2.8, 8.2], look: [1.2, 1.5, 0.5], fov: 42 } },
    { id: 'B', f0: 192, f1: 403, from: { pos: [6.2, 2.4, 7.2], look: [1.16, 1.5, 0.3], fov: 44 }, to: { pos: [5.0, 2.1, 6.0], look: [1.16, 1.56, 0.05], fov: 46 } },
    { id: 'C', f0: 403, f1: 576, from: { pos: [3.2, 1.2, 3.6], look: [1.16, 1.56, 0.05], fov: 46 }, to: { pos: [2.7, 1.35, 3.1], look: [1.16, 1.56, 0.05], fov: 44 } },
    { id: 'D', f0: 576, f1: 744, from: { pos: [0.2, 1.7, 4.4], look: [1.16, 1.56, 0.05], fov: 44 }, to: { pos: [-1.2, 1.9, 3.9], look: [1.16, 1.56, 0.05], fov: 44 } },
    { id: 'E', f0: 744, f1: 893, from: { pos: [2.2, 1.15, 5.2], look: [1.2, 1.4, 0.4], fov: 42 }, to: { pos: [3.1, 1.25, 4.8], look: [1.2, 1.4, 0.4], fov: 42 } },
    { id: 'F', f0: 893, f1: 1104, from: { pos: [5.2, 1.9, 6.8], look: [4.2, 1.4, 1.8], fov: 46 }, to: { pos: [5.9, 1.75, 6.1], look: [4.2, 1.4, 1.8], fov: 46 } },
    { id: 'G', f0: 1104, f1: 1272, from: { pos: [6.4, 1.5, 4.2], look: [4.2, 1.35, 1.6], fov: 48 }, to: { pos: [5.6, 1.7, 3.6], look: [4.2, 1.35, 1.6], fov: 48 } },
    { id: 'H', f0: 1272, f1: 1416, from: { pos: [3.4, 1.1, 4.8], look: [1.4, 1.4, 1.0], fov: 44 }, to: { pos: [4.0, 1.35, 4.4], look: [1.4, 1.4, 1.0], fov: 44 } },
    { id: 'I', f0: 1416, f1: 1680, from: { pos: [7.5, 5.5, 7.5], look: [1.0, 0.8, 0.8], fov: 46 }, to: { pos: [6.2, 5.0, 6.4], look: [1.0, 0.8, 0.8], fov: 46 } },
    { id: 'J', f0: 1680, f1: 1920, from: { pos: [3.8, 1.2, 4.2], look: [1.2, 1.1, 1.0], fov: 48 }, to: { pos: [3.0, 1.4, 3.6], look: [1.2, 1.1, 1.0], fov: 48 } },
    { id: 'K', f0: 1920, f1: 2131, from: { pos: [2.4, 1.6, 3.2], look: [1.16, 1.56, 0.05], fov: 46 }, to: { pos: [2.9, 1.45, 3.8], look: [1.16, 1.56, 0.05], fov: 46 } },
    { id: 'L', f0: 2131, f1: 2400, from: { pos: [6.8, 2.6, 8.2], look: [5.5, 1.8, 3.2], fov: 48 }, to: { pos: [5.6, 2.3, 7.2], look: [5.5, 1.8, 3.2], fov: 48 } },
    { id: 'M', f0: 2400, f1: 2640, from: { pos: [2.2, 1.1, 3.0], look: [7.5, 2.6, 5.0], fov: 50 }, to: { pos: [2.8, 1.3, 3.6], look: [7.5, 2.6, 5.0], fov: 50 } },
    { id: 'N', f0: 2640, f1: 2837, from: { pos: [8.2, 3.0, 9.0], look: [4, 1.5, 3], fov: 44 }, to: { pos: [7.0, 2.7, 8.0], look: [4, 1.5, 3], fov: 44 } },
    { id: 'O', f0: 2837, f1: 3024, from: { pos: [4.2, 1.6, 3.2], look: [5.4, 1.5, -1.5], fov: 46 }, to: { pos: [3.6, 1.75, 2.8], look: [5.4, 1.5, -1.5], fov: 46 } },
  ];
  const ease = (x) => 1 - Math.pow(1 - x, 2.2);
  function evaluateFrame(frame) {
    const t = frame / FPS24;
    world.update(t);
    const shot = SH.find((s) => frame >= s.f0 && frame < s.f1) || SH[SH.length - 1];
    const k = ease(clamp01((frame - shot.f0) / Math.max(shot.f1 - shot.f0, 1)));
    const lp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    const pos = lp(shot.from.pos, shot.to.pos, k);
    const look = lp(shot.from.look, shot.to.look, k);
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(look[0], look[1], look[2]);
    camera.fov = shot.from.fov + (shot.to.fov - shot.from.fov) * k;
    camera.updateProjectionMatrix();
    return { t, shot };
  }
  return { evaluateFrame };
}
'''
open('projects/polar-bear-3d/film_polar_v10.js', 'w').write(s)
print('OK director10 appended')

# ============ 2) page_v10.html patches ============
p = open('projects/polar-bear-3d/page_v10.html').read()

# import swap!
old = "import { createDirector8, drawHUD8, drawVFX8, drawGrade8, drawKinetic8, drawTitleCard8, drawSpecCard8, drawGradeExtra7, FPS24, TOTAL20, clamp01 } from '/projects/polar-bear-3d/film_polar_v8.js';"
new = "import { createDirector10, drawKinetic10, drawTitle10, drawStatSlams, drawVerdict10, drawTease10, drawCutFX10, clamp01 } from '/projects/polar-bear-3d/film_polar_v10.js';\nimport { drawHUD8, drawVFX8, drawGrade8, drawGradeExtra7 } from '/projects/polar-bear-3d/film_polar_v8.js';"
assert p.count(old) == 1, 'import'
p = p.replace(old, new); print('OK import')

old = "const director = createDirector8(world, camera);"
new = "const director = createDirector10(world, camera);"
assert p.count(old) == 1, 'dir'
p = p.replace(old, new); print('OK director')

# ============ OPPONENTS + FACE KIT insert (before animateCast!) ============
old = "function animateCast(t) {"
new = '''// ==================== V10: FACE KIT (bear readability!!!) + OPPONENTS ====================
const faceKit = new THREE.Group();
{
  const dark = new THREE.MeshStandardMaterial({ color: 0x0b0d13, roughness: 0.22, metalness: 0.12 });
  const eyeG = new THREE.SphereGeometry(0.052, 12, 10);
  const hlG = new THREE.SphereGeometry(0.019, 8, 6);
  const hlM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const sd of [-1, 1]) {
    const e = new THREE.Mesh(eyeG, dark); e.position.set(0.30, 0.10, sd * 0.17); faceKit.add(e);
    const h = new THREE.Mesh(hlG, hlM); h.position.set(0.335, 0.13, sd * 0.185); faceKit.add(h);
  }
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.17), dark); nose.position.set(0.52, -0.015, 0); faceKit.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.022, 0.032), dark); mouth.position.set(0.42, -0.135, 0); faceKit.add(mouth);
  for (const sd of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe8eef6, roughness: 0.82 }));
    ear.position.set(0.02, 0.30, sd * 0.21); ear.scale.set(0.75, 1, 0.9); faceKit.add(ear);
  }
}
{
  // attach to the bear's highest BONE (head!) = follows animation!!!
  bearMixer.setTime(0.1);
  bear.updateMatrixWorld(true);
  let headBone = null, bestY = -1;
  bear.traverse((o) => {
    if (o.isBone) {
      const wp = o.getWorldPosition(new THREE.Vector3());
      if (wp.y > bestY) { bestY = wp.y; headBone = o; }
    }
  });
  const hp = headBone ? headBone.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(1.16, 1.58, 0.05);
  faceKit.position.copy(hp);
  if (headBone) headBone.attach(faceKit);
  else world.scene.add(faceKit);
}

// ---- SMILODON (lion + SABERS!) ----
const smilodon = new THREE.Group();
{
  const g = await new GLTFLoader().loadAsync('/assets/animals/lion-base.glb');
  const m = g.scene;
  const bb = new THREE.Box3().setFromObject(m);
  m.scale.setScalar(1.55 / (bb.max.y - bb.min.y));
  m.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color: 0xc9a577, roughness: 0.75, flatShading: true }); } });
  smilodon.add(m);
  const saberM = new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.35 });
  for (const sd of [-1, 1]) {
    const sab = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.66, 8), saberM);
    sab.position.set(sd * 0.11, 1.02, 1.28);
    sab.rotation.x = Math.PI * 0.97;   // point DOWN-forward!
    smilodon.add(sab);
  }
  smilodon.position.set(7.2, 0, 3.2);
  smilodon.lookAt(0, 1.1, 0);
  world.scene.add(smilodon);
}

// ---- CAVE HYENA PACK (dogs x10!) ----
const hyenas = [];
{
  const g = await new GLTFLoader().loadAsync('/assets/animals/dog-base.glb');
  for (let i = 0; i < 10; i++) {
    const m = g.scene.clone();
    m.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color: 0x59524e, roughness: 0.82, flatShading: true, emissive: 0x180a05 }); } });
    const ang = (i / 10) * Math.PI * 2 + 0.35;
    const r = 4.6 + (i % 3) * 0.9;
    m.position.set(1.0 + Math.cos(ang) * r, 0, 0.8 + Math.sin(ang) * r);
    m.lookAt(1.0, 0.7, 0.8);
    m.scale.setScalar(1.05 + (i % 2) * 0.12);
    world.scene.add(m);
    hyenas.push(m);
  }
}

// ---- MEGATHERIUM (elephant + GIANT CLAWS!) ----
const mega = new THREE.Group();
{
  const g = await new GLTFLoader().loadAsync('/assets/animals/elephant-base.glb');
  const m = g.scene;
  const bb = new THREE.Box3().setFromObject(m);
  m.scale.setScalar(3.4 / (bb.max.y - bb.min.y));
  m.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color: 0x8a7a66, roughness: 0.86, flatShading: true }); } });
  mega.add(m);
  const clawM = new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.4 });
  for (const sd of [-1, 1]) for (let ci = 0; ci < 3; ci++) {
    const cl = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.95, 8), clawM);
    cl.position.set(sd * 0.95, 0.55, 1.62 + (ci - 1) * 0.26);
    cl.rotation.x = Math.PI * 0.52;
    mega.add(cl);
  }
  mega.position.set(10.5, 0, 6.5);
  mega.lookAt(1, 2, 1);
  world.scene.add(mega);
}

// ---- MYSTERY (spear + silhouette!) ----
const mystery = new THREE.Group();
{
  const silM = new THREE.MeshBasicMaterial({ color: 0x060a12 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 1.05, 6, 12), silM);
  body.position.set(0, 1.1, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), silM);
  head.position.set(0, 2.0, 0);
  mystery.add(body, head);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 2.7, 8), new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.7 }));
  shaft.position.set(0.45, 1.4, 0.12); shaft.rotation.z = 0.20;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.32, 8), new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.65, roughness: 0.3 }));
  tip.position.set(0.75, 2.72, 0.12); tip.rotation.z = 0.20;
  mystery.add(shaft, tip);
  mystery.position.set(5.4, 0, -2.2);
  mystery.rotation.y = -0.7;
  world.scene.add(mystery);
}

function updateCastVis(t) {
  smilodon.visible = t > 35.5 && t < 60.5;
  for (const h of hyenas) h.visible = t > 57.5 && t < 91;
  mega.visible = t > 87.5 && t < 120.5;
  mystery.visible = t > 116.5;
}

// x-ray overlay image (the MOAT spike in hero stats!)!
const xrayImg = new Image();
xrayImg.src = '/projects/polar-bear-3d/hybrid_art/xray_skull.jpg';

function animateCast(t) {'''
assert p.count(old) == 1, 'insert'
p = p.replace(old, new); print('OK opponents+facekit')

# ============ renderCompleteFrame swaps ============
old = "  setBearMode((state.t < 2.6 || (state.t > 12.8 && state.t < 15.6)) ? 'walk' : 'idle');"
new = "  setBearMode((state.t < 15 || (state.t > 36.5 && state.t < 38.5) || (state.t > 57.5 && state.t < 59.5) || (state.t > 87.5 && state.t < 89.5)) ? 'walk' : 'idle');\n  updateCastVis(state.t);"
assert p.count(old) == 1, 'bearmode'
p = p.replace(old, new); print('OK bearmode+vis')

old = """    drawKinetic8(capCtx, state);        // word-level kinetic captions!
    // (spec card REMOVED v9e — user: cards hatao!!!)
    drawTitleCard8(capCtx, state);      // 3D slam title (S8!)"""
new = """    drawKinetic10(capCtx, state);       // V10 captions (the 8-min script!)!
    drawStatSlams(capCtx, state);       // hero stats slams!
    drawTitle10(capCtx, state);         // TITLE SLAM!
    drawVerdict10(capCtx, state);       // verdict IMPACTS!
    drawTease10(capCtx, state);         // mystery tease vignette!
  }
  drawCutFX10(capCtx, state);           // shot-cut energy streaks!
  if (state.t > 21.5 && state.t < 28 && xrayImg.complete && xrayImg.naturalWidth) {
    const a = clamp01((state.t - 21.5) / 0.4) * clamp01((28 - state.t) / 0.5) * 0.62;
    capCtx.save(); capCtx.globalAlpha = a;
    capCtx.drawImage(xrayImg, 1170, 290, 580, 400);
    const s = ((state.t - 21.5) * 0.55) % 1;
    const lg = capCtx.createLinearGradient(1170, 0, 1750, 0);
    lg.addColorStop(Math.max(0, s - 0.05), 'rgba(255,212,0,0)');
    lg.addColorStop(s, 'rgba(255,212,0,0.8)');
    lg.addColorStop(Math.min(1, s + 0.05), 'rgba(255,212,0,0)');
    capCtx.fillStyle = lg; capCtx.fillRect(1170, 290, 580, 400);
    capCtx.restore();
  }
  {"""
assert p.count(old) == 1, 'hooks'
p = p.replace(old, new); print('OK hooks')

open('projects/polar-bear-3d/page_v10.html', 'w').write(p)
print('PAGE_V10 PATCHED!!!')
