/**
 * THE STICK PARADOX — Monarch V15 world builder (Three.js r174)
 * Shared by the final film render AND the contact-sheet stills pipeline.
 * One scene graph, two set groups (street | clinic | workshop), act-toggled per shot.
 * Zero-Box law: every surface carries procedural PBR canvas texture + material response.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/* ------------------------------------------------------------------ */
/* Canvas texture factories                                           */
/* ------------------------------------------------------------------ */
function makeCanvas(w, h, painter) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  painter(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
const rnd = (() => { let s = 1234567; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
const speckle = (ctx, n, colors, sMin, sMax, area) => {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[(rnd() * colors.length) | 0];
    const s = sMin + rnd() * (sMax - sMin);
    ctx.beginPath(); ctx.arc(rnd() * area.w, rnd() * area.h, s, 0, Math.PI * 2); ctx.fill();
  }
};

function cobblestoneTex() {
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#45403a'; ctx.fillRect(0, 0, w, h);
    const rows = 10, cols = 8;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const off = (r % 2) * (w / cols / 2);
        const x = c * (w / cols) + off + (rnd() - 0.5) * 8;
        const y = r * (h / rows) + (rnd() - 0.5) * 6;
        const warm = rnd() < 0.28;
        const g = 96 + ((rnd() * 40) | 0);
        ctx.fillStyle = warm ? `rgb(${g + 22},${g + 2},${g - 14})` : `rgb(${g},${g - 2},${g - 8})`;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x + 3, y + 3, w / cols - 6, h / rows - 6, 12)
                      : ctx.rect(x + 3, y + 3, w / cols - 6, h / rows - 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,244,225,0.10)';
        ctx.fillRect(x + 6, y + 5, w / cols - 12, 4);
      }
    }
    speckle(ctx, 900, ['rgba(0,0,0,0.16)', 'rgba(255,246,230,0.10)'], 0.4, 1.6, { w, h });
  });
}

function plasterTex(base = '#f2ead9', blotch = '#d9cdb6') {
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = blotch; ctx.globalAlpha = 0.16 + rnd() * 0.24;
      const x = rnd() * w, y = rnd() * h, rx = 24 + rnd() * 90, ry = 16 + rnd() * 70;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rnd() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 12; i++) { // hairline cracks
      ctx.strokeStyle = 'rgba(84,74,60,0.55)'; ctx.lineWidth = 0.8 + rnd();
      let x = rnd() * w, y = rnd() * h * 0.4;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 7; k++) { x += (rnd() - 0.5) * 44; y += 26 + rnd() * 44; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    speckle(ctx, 700, ['rgba(60,52,40,0.18)', 'rgba(255,252,240,0.35)'], 0.5, 1.8, { w, h });
  });
}

function terrazzoTex() {
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b9b3a6'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, 1500, ['#8e887c', '#d8d4c8', '#6f6a5f', '#a5988a', '#c4b8a4', '#7d7468'], 0.7, 3.4, { w, h });
    speckle(ctx, 90, ['#5d564c', '#e9e6da'], 2.6, 5.2, { w, h });
  });
}

function galvanizedTex() {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8f979c'; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 3) {
      const v = 118 + ((rnd() * 42) | 0);
      ctx.fillStyle = `rgba(${v},${v + 6},${v + 10},0.5)`;
      ctx.fillRect(x, 0, 2, h);
    }
    speckle(ctx, 320, ['rgba(50,54,58,0.4)', 'rgba(226,232,236,0.35)'], 0.5, 1.5, { w, h });
  });
}

function woodTex(dark = false) {
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = dark ? '#2e2018' : '#5b4028'; ctx.fillRect(0, 0, w, h);
    for (let p = 0; p < 6; p++) {
      const px = p * (w / 6) + (rnd() - 0.5) * 8;
      ctx.fillStyle = `rgba(20,12,8,0.55)`; ctx.fillRect(px, 0, 3, h);
      for (let i = 0; i < 26; i++) { // grain streaks
        ctx.strokeStyle = `rgba(${dark ? '60,42,28' : '150,110,70'},${0.18 + rnd() * 0.3})`;
        ctx.lineWidth = 0.8 + rnd() * 1.6;
        const gx = px + 6 + rnd() * (w / 6 - 12);
        ctx.beginPath(); ctx.moveTo(gx, 0);
        ctx.bezierCurveTo(gx + (rnd() - 0.5) * 16, h * 0.33, gx + (rnd() - 0.5) * 16, h * 0.66, gx + (rnd() - 0.5) * 10, h);
        ctx.stroke();
      }
    }
  });
}

function leatherTex() {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#46291a'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, 550, ['rgba(22,12,6,0.5)', 'rgba(150,100,60,0.4)', 'rgba(96,60,34,0.5)'], 0.6, 2.4, { w, h });
    ctx.strokeStyle = 'rgba(24,12,6,0.6)'; ctx.lineWidth = 1.3;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath(); ctx.moveTo(0, rnd() * h);
      ctx.bezierCurveTo(w * 0.3, rnd() * h, w * 0.7, rnd() * h, w, rnd() * h); ctx.stroke();
    }
  });
}

function clothTex(base, stripe) {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.5; ctx.fillStyle = stripe;
    for (let y = 0; y < h; y += 22) ctx.fillRect(0, y, w, 6);
    ctx.globalAlpha = 0.4;
    for (let x = 0; x < w; x += 4) { ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x, 0, 1, h); }
    ctx.globalAlpha = 1;
    for (let y = 0; y < h; y += 4) { ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(0, y, w, 1); }
  });
}

function kurtaTex() {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e9e3d2'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) { ctx.fillStyle = 'rgba(120,110,90,0.07)'; ctx.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 3) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x, 0, 1, h); }
    speckle(ctx, 140, ['rgba(140,128,100,0.20)', 'rgba(255,255,250,0.5)'], 0.4, 1.4, { w, h });
  });
}

function shawlTex() {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#402a1c'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 34) {
      ctx.fillStyle = 'rgba(214,176,110,0.75)'; ctx.fillRect(0, y + 6, w, 2.4);
      ctx.fillStyle = 'rgba(214,176,110,0.4)';  ctx.fillRect(0, y + 12, w, 1.4);
    }
    ctx.fillStyle = 'rgba(122,86,50,0.5)';
    for (let x = 0; x < w; x += 17) ctx.fillRect(x, 0, 1.5, h);
    speckle(ctx, 160, ['rgba(0,0,0,0.3)', 'rgba(214,176,110,0.18)'], 0.4, 1.2, { w, h });
    ctx.strokeStyle = '#2e1c10'; ctx.lineWidth = 8; ctx.strokeRect(0, 0, w, h);
  });
}

function aoBlobTex() {
  return makeCanvas(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.66)'); g.addColorStop(0.55, 'rgba(0,0,0,0.32)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

function softDotTex() {
  return makeCanvas(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,240,205,1)'); g.addColorStop(0.4, 'rgba(255,236,190,0.55)'); g.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

function streakAOTex() {
  return makeCanvas(128, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.78, 'rgba(0,0,0,0.30)'); g.addColorStop(1, 'rgba(0,0,0,0.52)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

function retinaTex() {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#041614'; ctx.fillRect(0, 0, w, h);
    for (let i = 8; i > 0; i--) {
      ctx.strokeStyle = `rgba(64,226,190,${0.10 + (8 - i) * 0.075})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(w / 2, h / 2, i * 13, i * 8.5, 0.3, 0, Math.PI * 2); ctx.stroke();
    }
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, 34);
    g.addColorStop(0, '#d8fff2'); g.addColorStop(0.35, '#3ce2be'); g.addColorStop(1, 'rgba(60,226,190,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2); ctx.fill();
  });
}

function skyTex() {
  return makeCanvas(1024, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#141d38');
    g.addColorStop(0.28, '#2c2740');
    g.addColorStop(0.46, '#4e3a3c');
    g.addColorStop(0.58, '#7a4e35');
    g.addColorStop(0.68, '#b0722f');
    g.addColorStop(0.77, '#e2a050');
    g.addColorStop(0.85, '#ffd98a');
    g.addColorStop(0.92, '#fff0bd');
    g.addColorStop(1.00, '#fff6d4');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const sg = ctx.createRadialGradient(w * 0.30, h * 0.80, 4, w * 0.30, h * 0.80, 260);
    sg.addColorStop(0, 'rgba(255,250,220,1)'); sg.addColorStop(0.22, 'rgba(255,224,140,0.85)'); sg.addColorStop(1, 'rgba(255,224,140,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
  });
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                      */
/* ------------------------------------------------------------------ */
function shadowify(root) {
  root.traverse((o) => {
    if (o.isMesh || o.isPoints) {
      if (o.userData.noShadow) return;
      o.castShadow = true; o.receiveShadow = true;
    }
  });
}
function aoDecal(tex, x, z, sx, sz, y = 0.012, opacity = 0.9) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.userData.noShadow = true;
  return m;
}
function catenary(a, b, sag, segments) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= sag * Math.sin(Math.PI * t);
    pts.push(p);
  }
  return new THREE.CatmullRomCurve3(pts);
}

/* ------------------------------------------------------------------ */
/* Cane / props                                                       */
/* ------------------------------------------------------------------ */
function buildCane(THREE, { leather, brass, wood }) {
  const g = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({ map: wood, color: '#6b4a30', roughness: 0.42, metalness: 0.06 });
  const leatherMat = new THREE.MeshStandardMaterial({ map: leather, color: '#5a3a26', roughness: 0.72, metalness: 0.02 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c9a24b', roughness: 0.28, metalness: 0.95, envMapIntensity: 1.4 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0215, 0.78, 18), shaftMat);
  shaft.position.y = 0.41; g.add(shaft);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.018, 12, 26, Math.PI * 1.02), leatherMat);
  hook.position.y = 0.805; hook.rotation.z = Math.PI * 0.02; g.add(hook); // crook opening toward -x
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0212, 0.0212, 0.028, 18), brassMat);
  collar.position.y = 0.745; g.add(collar);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, 0.0245, 0.07, 18), brassMat);
  ferrule.position.y = 0.036; g.add(ferrule);
  return g;
}

function buildDustbin(THREE, galvanized) {
  const pts = [];
  const H = 0.56;
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    let r = 0.185 + Math.sin(t * Math.PI * 0.9) * 0.022 - t * 0.028;
    if (i % 5 === 2) r -= 0.018; // dents
    pts.push(new THREE.Vector2(Math.max(0.12, r), t * H));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 40),
    new THREE.MeshStandardMaterial({ map: galvanized, color: '#aab2b8', roughness: 0.34, metalness: 0.88, envMapIntensity: 1.1 }));
  body.position.y = 0;
  const g = new THREE.Group(); g.add(body);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.016, 10, 36),
    new THREE.MeshStandardMaterial({ color: '#c3ccd2', roughness: 0.3, metalness: 0.9 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = H; g.add(rim);
  const lid = new THREE.Group(); // lid resting against wall beside bin
  const lidDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.022, 36),
    new THREE.MeshStandardMaterial({ map: galvanized, color: '#9aa4aa', roughness: 0.4, metalness: 0.85 }));
  const lidKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10),
    new THREE.MeshStandardMaterial({ color: '#7d868c', roughness: 0.35, metalness: 0.9 }));
  lidKnob.position.y = 0.024; lid.add(lidDisc, lidKnob);
  lid.position.set(0.30, 0.158, 0.07); lid.rotation.set(0.12, 0.45, -1.18); g.add(lid);
  return g;
}

function buildWheelchair(THREE, metal, leatherDark) {
  const g = new THREE.Group();
  const tube = new THREE.MeshStandardMaterial({ color: '#c7ccd2', roughness: 0.22, metalness: 0.95 });
  const tire = new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.9 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.045, 0.42),
    new THREE.MeshStandardMaterial({ map: leatherDark, color: '#3a2620', roughness: 0.7 }));
  seat.position.y = 0.47; g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.04), seat.material);
  back.position.set(0, 0.78, -0.21); g.add(back);
  for (const sx of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.024, 10, 30), tire);
    wheel.position.set(sx * 0.27, 0.30, 0); g.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), tube);
    hub.rotation.z = Math.PI / 2; hub.position.copy(wheel.position); g.add(hub);
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.56, 6), tube);
      spoke.position.copy(wheel.position); spoke.rotation.z = Math.PI / 2; spoke.rotation.y = (i * Math.PI) / 6; g.add(spoke);
    }
    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), tire);
    caster.rotation.z = Math.PI / 2; caster.position.set(sx * 0.24, 0.055, 0.24); g.add(caster);
    const frameV = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.46, 8), tube);
    frameV.position.set(sx * 0.24, 0.24, 0.2); g.add(frameV);
  }
  return g;
}

function buildElder(THREE, mats) {
  const P = {}; // pivots
  const root = new THREE.Group(); root.name = 'elder';
  const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips); P.hips = hips;

  // torso — kurta as a lathe of revolution (draped, not a box)
  const torsoPts = [];
  const prof = [[-0.26, 0.335], [-0.16, 0.325], [-0.06, 0.305], [0.08, 0.31], [0.22, 0.325], [0.36, 0.29], [0.50, 0.24], [0.59, 0.175], [0.65, 0.155]];
  for (const [t, r] of prof) torsoPts.push(new THREE.Vector2(r, t));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 26), mats.kurta);
  torso.position.y = 0.02; torso.scale.set(0.78, 1, 0.66); hips.add(torso);
  // shoulder yoke
  const yoke = new THREE.Mesh(new THREE.SphereGeometry(0.182, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), mats.kurta);
  yoke.position.y = 0.578; yoke.scale.set(0.94, 0.52, 0.56); hips.add(yoke);
  // shawl draped over left shoulder → diagonal sash across torso
  // shawl = a soft cape collar flaring from the neck — reads from every angle
  const capePts = [];
  for (const [r, y] of [[0.134, 0.0], [0.152, 0.020], [0.176, 0.040], [0.196, 0.060], [0.210, 0.076], [0.216, 0.086]]) {
    capePts.push(new THREE.Vector2(r, y));
  }
  const cape = new THREE.Mesh(new THREE.LatheGeometry(capePts, 26, 0, Math.PI * 2), mats.shawl);
  cape.position.set(0, 0.452, 0.006); cape.scale.set(1.06, 0.94, 0.92); hips.add(cape);

  // head pivot
  const head = new THREE.Group(); head.position.y = 0.755; hips.add(head); P.head = head;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 26, 20), mats.skin);
  skull.scale.set(0.94, 1.08, 0.99); skull.position.y = 0.055; head.add(skull);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.052, 10), mats.skin);
  nose.position.set(0, 0.035, 0.108); nose.rotation.x = Math.PI * 0.52; head.add(nose);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 12, 10), mats.eyeDark);
    eye.scale.set(1.25, 0.72, 0.6); eye.position.set(sx * 0.043, 0.062, 0.100); head.add(eye);
    const catchLight = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 6, 6), mats.catchlight);
    catchLight.position.set(sx * 0.039 + 0.004, 0.066, 0.1095); catchLight.userData.noShadow = true; head.add(catchLight);
    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0046, 6, 14, Math.PI * 0.70), mats.browHair);
    brow.position.set(sx * 0.041, 0.079, 0.0995); brow.rotation.set(0.18, 0, Math.PI + (sx > 0 ? -0.16 : 0.16) + Math.PI * 0.15); head.add(brow);
  }
  // beard — smooth jaw bowl + chin taper + moustache (stylized, no facets)
  const beardMat = mats.beardHair.clone(); beardMat.color.set('#bdb8ac');
  const jawBeard = new THREE.Mesh(new THREE.SphereGeometry(0.121, 32, 22, 0, Math.PI * 2, Math.PI * 0.565, Math.PI * 0.435), beardMat);
  jawBeard.scale.set(0.88, 1.06, 0.96); jawBeard.position.set(0, 0.006, 0.004); head.add(jawBeard);
  const chinBeard = new THREE.Mesh(new THREE.SphereGeometry(0.072, 24, 18), beardMat);
  chinBeard.scale.set(0.86, 1.46, 0.90); chinBeard.position.set(0, -0.092, 0.020); head.add(chinBeard);
  const moustache = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 14), beardMat);
  moustache.scale.set(1.60, 0.42, 0.66); moustache.position.set(0, 0.012, 0.094); head.add(moustache);
  // white hair — receding: two low side tufts + a crown fringe behind the bald pate
  for (const sx of [-1, 1]) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), mats.beardHair);
    tuft.scale.set(0.44, 0.74, 0.60); tuft.position.set(sx * 0.090, 0.040, -0.040); head.add(tuft);
  }
  const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.106, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.50), mats.beardHair);
  fringe.scale.set(0.93, 0.60, 0.66); fringe.position.set(0, 0.078, -0.044); head.add(fringe);

  // arms with shoulder pivots
  const mkArm = (side) => {
    const s = new THREE.Group(); s.position.set(side * 0.185, 0.545, 0); hips.add(s);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.20, 6, 12), mats.kurta);
    upper.position.y = -0.135; s.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.27; s.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.19, 6, 12), mats.kurta);
    fore.position.y = -0.125; elbow.add(fore);
    const hand = new THREE.Group(); hand.position.y = -0.27; elbow.add(hand);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), mats.skin);
    palm.scale.set(0.86, 1.12, 0.66); hand.add(palm);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.038, 4, 8), mats.skin);
      finger.position.set((f - 1.5) * 0.021, -0.062, 0.012); finger.rotation.x = 0.25; hand.add(finger);
    }
    return { shoulder: s, elbow, hand };
  };
  P.armL = mkArm(-1); P.armR = mkArm(1);

  // legs
  const mkLeg = (side) => {
    const s = new THREE.Group(); s.position.set(side * 0.105, 0.02, 0); hips.add(s);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.067, 0.30, 6, 12), mats.shalwar);
    thigh.position.y = -0.215; s.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.43; s.add(knee);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.32, 6, 12), mats.shalwar);
    shin.position.y = -0.20; knee.add(shin);
    const foot = new THREE.Group(); foot.position.y = -0.42; knee.add(foot);
    const footM = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.045, 0.21), mats.sandal);
    footM.position.set(0, -0.025, 0.045); foot.add(footM);
    return { hip: s, knee, foot };
  };
  P.legL = mkLeg(-1); P.legR = mkLeg(1);

  // root pivot at ground: hips sit at 0.92 → ankle clearance ok for standing
  root.position.y = 0;
  return { root, P };
}

function poseStanding(P) { // arms softly down, cane-holding right arm bent
  P.head.rotation.set(0.05, 0, 0);
  P.armL.shoulder.rotation.set(0.10, 0, 0.16); P.armL.elbow.rotation.x = -0.22;
  P.armR.shoulder.rotation.set(0.42, 0.10, -0.14); P.armR.elbow.rotation.x = -0.78;
  P.legL.hip.rotation.set(-0.06, 0, 0.05); P.legL.knee.rotation.x = 0.10;
  P.legR.hip.rotation.set(0.07, 0, -0.04); P.legR.knee.rotation.x = 0.07;
}
function poseWalk(P) { // mid-stride, left foot forward
  P.head.rotation.set(0.04, 0.08, 0);
  P.armL.shoulder.rotation.set(-0.34, 0, 0.17); P.armL.elbow.rotation.x = -0.35;
  P.armR.shoulder.rotation.set(0.35, 0.06, -0.13); P.armR.elbow.rotation.x = -0.82;
  P.legL.hip.rotation.set(-0.44, 0, 0.05); P.legL.knee.rotation.x = 0.24;
  P.legR.hip.rotation.set(0.38, 0, -0.06); P.legR.knee.rotation.x = 0.34;
}
function poseSeated(P) {
  P.hips.position.y = 0.475;
  P.head.rotation.set(0.10, 0, 0);
  P.legL.hip.rotation.x = -Math.PI * 0.46; P.legL.knee.rotation.x = Math.PI * 0.485; P.legL.foot.rotation.x = Math.PI * 0.05;
  P.legR.hip.rotation.x = -Math.PI * 0.42; P.legR.knee.rotation.x = Math.PI * 0.47;  P.legR.foot.rotation.x = Math.PI * 0.02;
  P.armL.shoulder.rotation.set(0.30, 0, 0.35); P.armL.elbow.rotation.x = -1.05;
  P.armR.shoulder.rotation.set(0.30, 0, -0.30); P.armR.elbow.rotation.x = -1.15;
}
function poseThrowRelease(P) { // cane mid-arc, arm high back-swing
  P.head.rotation.set(-0.16, 0, 0);
  P.torso && 0;
  P.armR.shoulder.rotation.set(-2.35, 0.15, -0.55); P.armR.elbow.rotation.x = -0.28;
  P.armL.shoulder.rotation.set(0.55, 0, 0.42); P.armL.elbow.rotation.x = -0.55;
  P.legL.hip.rotation.set(-0.12, 0, 0.09); P.legL.knee.rotation.x = 0.16;
  P.legR.hip.rotation.set(0.20, 0, -0.09); P.legR.knee.rotation.x = 0.10;
}
function posePreop(P) { // on the trolley: hands folded over the abdomen, chin lifted
  P.head.rotation.set(-0.26, 0.06, 0);
  P.armL.shoulder.rotation.set(0.30, 0, 0.42); P.armL.elbow.rotation.x = -1.05;
  P.armR.shoulder.rotation.set(0.30, 0, -0.42); P.armR.elbow.rotation.x = -1.05;
  P.legL.hip.rotation.set(0.06, 0, 0); P.legL.knee.rotation.x = 0.05;
  P.legR.hip.rotation.set(0.06, 0, 0); P.legR.knee.rotation.x = 0.05;
}

function poseReachEmpty(P) { // phantom reach — palm open in the void where leather used to live
  P.head.rotation.set(0.20, 0.26, 0.02);
  P.armR.shoulder.rotation.set(-1.34, 0, -0.42); P.armR.elbow.rotation.x = -0.10;
  P.armL.shoulder.rotation.set(-0.18, 0, 0.20); P.armL.elbow.rotation.x = -0.45;
  P.armL.shoulder.rotation.set(0.12, 0, 0.17); P.armL.elbow.rotation.x = -0.24;
  P.legL.hip.rotation.set(-0.03, 0, 0.05); P.legL.knee.rotation.x = 0.06;
  P.legR.hip.rotation.set(0.05, 0, -0.05); P.legR.knee.rotation.x = 0.05;
}
function poseChinUp(P) { // stacked spine, eyes closed, inhale
  P.head.rotation.set(-0.20, 0, 0);
  P.armL.shoulder.rotation.set(0.06, 0, 0.14); P.armL.elbow.rotation.x = -0.16;
  P.armR.shoulder.rotation.set(0.06, 0, -0.14); P.armR.elbow.rotation.x = -0.16;
  P.legL.hip.rotation.set(-0.02, 0, 0.04); P.legL.knee.rotation.x = 0.03;
  P.legR.hip.rotation.set(0.02, 0, -0.04); P.legR.knee.rotation.x = 0.03;
}
function poseBandage(P) { // lying back, both hands raised to temples
  poseSeated(P);
  P.head.rotation.set(-0.30, 0, 0.06);
  P.armL.shoulder.rotation.set(-1.65, 0.25, 0.42); P.armL.elbow.rotation.x = -1.95;
  P.armR.shoulder.rotation.set(-1.72, -0.2, -0.40); P.armR.elbow.rotation.x = -2.05;
}

/* ------------------------------------------------------------------ */
/* World assembly                                                     */
/* ------------------------------------------------------------------ */
export function createStickParadoxWorld() {
  const tex = {
    cobble: cobblestoneTex(), plaster: plasterTex(), plasterClinic: plasterTex('#e8e4da', '#cfc9ba'),
    terrazzo: terrazzoTex(), galvanized: galvanizedTex(), woodDark: woodTex(true), wood: woodTex(false),
    leather: leatherTex(), clothRed: clothTex('#a52f2a', '#d8c9a8'), clothBlue: clothTex('#274060', '#c9d4e0'),
    clothWhite: clothTex('#e6e0d0', '#b8b2a0'), clothGreen: clothTex('#2e4a30', '#cfe0cc'), clothSaffron: clothTex('#b06a1e', '#f0d9a0'),
    kurta: kurtaTex(), shawl: shawlTex(), retina: retinaTex(), sky: skyTex(),
    aoBlob: aoBlobTex(), softDot: softDotTex(), streakAO: streakAOTex(),
  };
  tex.cobble.repeat.set(8, 10);
  for (const key of ['cobble','plaster','plasterClinic','terrazzo','galvanized','woodDark','wood','leather','clothRed','clothWhite','clothBlue','clothGreen','clothSaffron','kurta','shawl','retina']) {
    tex[key].colorSpace = THREE.SRGBColorSpace;
  }
  tex.terrazzo.repeat.set(3, 3);
  tex.sky.wrapS = tex.sky.wrapT = THREE.ClampToEdgeWrapping;

  const mats = {
    kurta: new THREE.MeshStandardMaterial({ map: tex.kurta, color: '#d9d0ba', roughness: 0.87, side: THREE.DoubleSide }),
    shalwar: new THREE.MeshStandardMaterial({ map: tex.kurta, color: '#b3a992', roughness: 0.92, side: THREE.DoubleSide }),
    shawl: new THREE.MeshStandardMaterial({ map: tex.shawl, color: '#6a4527', roughness: 0.82, side: THREE.DoubleSide }),
    skin: new THREE.MeshStandardMaterial({ color: '#9c7150', roughness: 0.56, metalness: 0.0, envMapIntensity: 0.4 }),
    beardHair: new THREE.MeshStandardMaterial({ color: '#b0aba0', roughness: 0.95, side: THREE.DoubleSide }),
    browHair: new THREE.MeshStandardMaterial({ color: '#9f9889', roughness: 0.9 }),
    eyeDark: new THREE.MeshStandardMaterial({ color: '#18120c', roughness: 0.18 }),
    catchlight: new THREE.MeshBasicMaterial({ color: '#fff6dc' }),
    sandal: new THREE.MeshStandardMaterial({ color: '#33241a', roughness: 0.82 }),
    whiteCoat: new THREE.MeshStandardMaterial({ color: '#f5f5f2', roughness: 0.62 }),
    doctorSkin: new THREE.MeshStandardMaterial({ color: '#6e4f38', roughness: 0.55 }),
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f5d9a8');
  scene.fog = new THREE.Fog('#f0cf9c', 16, 42);

  const camera = new THREE.PerspectiveCamera(54.4, 9 / 16, 0.06, 120);
  camera.position.set(0, 1.5, 3.6);

  // --- sky dome
  const sky = new THREE.Mesh(new THREE.SphereGeometry(70, 32, 16),
    new THREE.MeshBasicMaterial({ map: tex.sky, side: THREE.BackSide, fog: false }));
  scene.add(sky);

  // ========== STREET SET ==========
  const street = new THREE.Group(); street.name = 'set_street';
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(26, 46),
      new THREE.MeshStandardMaterial({ map: tex.cobble, color: '#c9c2b4', roughness: 0.9 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, 0); street.add(ground);
    // wall helper — long wall with jittered parapet silhouette
    const mkWall = (len) => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      let x = 0;
      const seg = 9;
      for (let i = 0; i < seg; i++) {
        x += len / seg;
        const y = 2.45 + Math.sin(i * 2.7 + len) * 0.16 + (i % 3) * 0.10;
        shape.lineTo(x, y - 0.13); shape.lineTo(x, y); // stepped parapet caps
      }
      shape.lineTo(x, 0); shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false });
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex.plaster, color: '#f6efe0', roughness: 0.92 }));
      return m;
    };
    const wallL = mkWall(26); wallL.position.set(-4.6, 0, 13); wallL.rotation.y = Math.PI / 2; street.add(wallL);
    const wallR = mkWall(26); wallR.position.set(4.6, 0, -13); wallR.rotation.y = -Math.PI / 2; street.add(wallR);
    // far-end mohalla gateway with the rising sun framed inside (Frame-0 tableau anchor)
    {
      const endWallMat = new THREE.MeshStandardMaterial({ map: tex.plaster, color: '#e8dfc9', roughness: 0.95 });
      const leftWing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.12, 0.5), endWallMat);
      leftWing.position.set(-3.6, 1.56, -13.0); street.add(leftWing);
      const rightWing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.36, 0.5), endWallMat);
      rightWing.position.set(3.55, 1.68, -13.0); street.add(rightWing);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.0, 0.5), endWallMat);
      lintel.position.set(-0.55, 2.62, -13.0); street.add(lintel);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.15, 10, 30, Math.PI), endWallMat);
      arch.position.set(-0.55, 2.02, -12.90); street.add(arch);
      // glowing dawn void behind the arch
      const glowCv = document.createElement('canvas'); glowCv.width = 128; glowCv.height = 128;
      const g2 = glowCv.getContext('2d');
      const rg = g2.createRadialGradient(64, 84, 2, 64, 84, 95);
      rg.addColorStop(0, '#fffdf0'); rg.addColorStop(0.28, '#ffe9a6'); rg.addColorStop(0.62, '#f2b95e'); rg.addColorStop(1, 'rgba(242,185,94,0)');
      g2.fillStyle = rg; g2.fillRect(0, 0, 128, 128);
      const glowTex = new THREE.CanvasTexture(glowCv); glowTex.colorSpace = THREE.SRGBColorSpace;
      const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 2.6), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      glowPlane.position.set(-0.55, 1.42, -13.28); glowPlane.userData.noShadow = true; street.add(glowPlane);
    }
    // distant rooftop silhouettes against dawn
    const roofMat = new THREE.MeshStandardMaterial({ color: '#2e251d', roughness: 1 });
    for (const [x, z, w, h] of [[-3.4, -13.5, 4.2, 1.15], [1.1, -14.5, 5.4, 1.5], [5.2, -12.5, 3.4, 1.0], [-6.6, -12.2, 3.6, 0.9]]) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2.2), roofMat);
      roof.position.set(x, h / 2, z); roof.castShadow = false; street.add(roof);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), roofMat);
      dome.position.set(x + w * 0.2, h, z); street.add(dome);
    }
    // door + windows on right wall (glow from within = pre-dawn hearth)
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.95), new THREE.MeshStandardMaterial({ map: tex.wood, color: '#4d3a26', roughness: 0.75 }));
    door.position.set(4.38, 0.975, 1.8); door.rotation.y = -Math.PI / 2; street.add(door);
    const winMat = new THREE.MeshStandardMaterial({ color: '#191411', roughness: 0.4 });
    for (const [z, y] of [[-1.2, 1.55], [3.4, 1.62], [-5.6, 1.5]]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.6), winMat);
      win.position.set(4.38, y, z); win.rotation.y = -Math.PI / 2; street.add(win);
      const bars = new THREE.Group();
      for (let b = -1; b <= 1; b++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), new THREE.MeshStandardMaterial({ color: '#2b241d', roughness: 0.5, metalness: 0.6 }));
        bar.position.set(4.36, y, z + b * 0.22); bars.add(bar);
      }
      street.add(bars);
    }
    // left wall: arched doorway shadow + small poster-free notice board
    const arch = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#241d16', roughness: 1 }));
    arch.position.set(-4.38, 1.28, -2.2); arch.rotation.y = Math.PI / 2; street.add(arch);
    const archBody = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.3), new THREE.MeshStandardMaterial({ color: '#241d16', roughness: 1 }));
    archBody.position.set(-4.38, 0.65, -2.2); archBody.rotation.y = Math.PI / 2; street.add(archBody);
    // electric poles + sagging wires
    const poleMat = new THREE.MeshStandardMaterial({ map: tex.wood, color: '#241a12', roughness: 0.85 });
    for (const px of [-4.1, 4.1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 4.6, 10), poleMat);
      pole.position.set(px, 2.3, px < 0 ? -6.5 : -3.4); street.add(pole);
    }
    const wireMat = new THREE.MeshStandardMaterial({ color: '#0d0d0d', roughness: 0.6 });
    const mkWire = (a, b, sag) => {
      const curve = catenary(a, b, sag, 18);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.016, 5), wireMat);
      street.add(tube);
    };
    mkWire(new THREE.Vector3(-4.1, 4.35, -6.5), new THREE.Vector3(4.1, 4.1, -3.4), 0.55);
    mkWire(new THREE.Vector3(-4.4, 3.6, -1.0), new THREE.Vector3(4.4, 3.9, 1.6), 0.7);
    mkWire(new THREE.Vector3(-4.4, 2.9, -4.9), new THREE.Vector3(-4.15, 4.3, -6.5), 0.3);
    // laundry lines across the street with cloth pieces
    const lineMat = new THREE.LineBasicMaterial({ color: '#d8d2c4' });
    const clothGeo = new THREE.PlaneGeometry(0.46, 0.62, 12, 1);
    {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4.4, 3.05, 2.6), new THREE.Vector3(4.4, 3.3, 2.2)]), lineMat);
      street.add(line);
      const cloths = [tex.clothRed, tex.clothWhite, tex.clothBlue, tex.clothSaffron, tex.clothGreen];
      const clothTs = [0.13, 0.26, 0.71, 0.88];
      for (let i = 0; i < clothTs.length; i++) {
        const t = clothTs[i];
        const p = new THREE.Vector3().lerpVectors(new THREE.Vector3(-4.4, 3.05, 2.6), new THREE.Vector3(4.4, 3.3, 2.2), t);
        const cloth = new THREE.Mesh(clothGeo, new THREE.MeshStandardMaterial({ map: cloths[i], color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide }));
        const pos = cloth.geometry.attributes.position;
        for (let v = 0; v < pos.count; v++) { // gentle flutter ripple baked
          const y = pos.getY(v);
          pos.setZ(v, Math.sin((y + 0.31) * 9 + i * 1.7) * 0.045 * (0.31 - y));
        }
        pos.needsUpdate = true; cloth.geometry.computeVertexNormals();
        cloth.position.set(p.x, p.y - 0.34, p.z); cloth.rotation.y = 0.12 + Math.sin(i * 2.1) * 0.15; street.add(cloth);
      }
    }
    // neem tree — left rear
    const neem = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.30, 2.5, 9), new THREE.MeshStandardMaterial({ map: tex.wood, color: '#3a2c1e', roughness: 0.95 }));
    trunk.position.y = 1.25; neem.add(trunk);
    for (const [ox, oy, oz, s] of [[0, 2.85, 0, 1.15], [-0.85, 2.35, 0.25, 0.8], [0.8, 2.45, -0.2, 0.85], [0.15, 3.5, 0.15, 0.75], [-0.3, 2.1, -0.5, 0.6]]) {
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), new THREE.MeshStandardMaterial({ color: '#1c281c', roughness: 1.0, flatShading: true }));
      blob.position.set(ox, oy, oz); neem.add(blob);
    }
    neem.position.set(-3.6, 0, -7.6); street.add(neem);
    // stall canopies + goods (right side, mid-depth) for bazaar depth
    const stall = new THREE.Group();
    const canopy = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.15, 8, 1),
      new THREE.MeshStandardMaterial({ map: tex.clothSaffron, color: '#8f6b34', roughness: 0.9, side: THREE.DoubleSide }));
    const cp = canopy.geometry.attributes.position;
    for (let v = 0; v < cp.count; v++) { if (cp.getY(v) < 0) cp.setY(v, cp.getY(v) + 0.28); }
    cp.needsUpdate = true; canopy.geometry.computeVertexNormals();
    canopy.position.set(3.3, 2.35, -4.4); canopy.rotation.set(-0.35, -0.5, 0); stall.add(canopy);
    for (let i = 0; i < 4; i++) { // brass pots under canopy
      const pot = new THREE.Mesh(new THREE.LatheGeometry(
        [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.09, 0.02), new THREE.Vector2(0.13, 0.16), new THREE.Vector2(0.07, 0.30), new THREE.Vector2(0.10, 0.34)], 14),
        new THREE.MeshStandardMaterial({ color: '#b08434', roughness: 0.3, metalness: 0.9, envMapIntensity: 1.3 }));
      pot.position.set(2.5 + i * 0.42, 0.78, -4.0 - (i % 2) * 0.4); stall.add(pot);
    }
    const stallTable = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.09, 0.85), new THREE.MeshStandardMaterial({ map: tex.wood, color: '#54402c', roughness: 0.7 }));
    stallTable.position.set(3.15, 0.73, -4.15); stall.add(stallTable);
    const stallLegs = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 0.68), new THREE.MeshStandardMaterial({ map: tex.plaster, color: '#cfc6b2', roughness: 0.9 }));
    stallLegs.position.set(3.15, 0.36, -4.15); stall.add(stallLegs);
    street.add(stall);
    // wall-base contact AO strips
    for (const [x, z, ry] of [[-4.17, 0, Math.PI / 2], [4.17, 0, -Math.PI / 2]]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.8),
        new THREE.MeshBasicMaterial({ map: tex.streakAO, transparent: true, depthWrite: false, opacity: 0.75 }));
      strip.rotation.y = ry; strip.position.set(x, 0.4, z); strip.userData.noShadow = true; street.add(strip);
    }
    // puddle (S05)
    var puddleMesh = new THREE.Mesh(new THREE.CircleGeometry(0.46, 26),
      new THREE.MeshStandardMaterial({ color: '#565d66', roughness: 0.07, metalness: 0.85, envMapIntensity: 1.35 }));
    puddleMesh.scale.set(1.25, 0.75, 1); puddleMesh.rotation.x = -Math.PI / 2; puddleMesh.position.set(0.46, 0.005, 0.98); puddleMesh.userData.noShadow = true; street.add(puddleMesh);
  }

  // ========== CLINIC SET ==========
  const clinic = new THREE.Group(); clinic.name = 'set_clinic';
  {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 9.6),
      new THREE.MeshStandardMaterial({ map: tex.terrazzo, color: '#cfccc2', roughness: 0.32, metalness: 0.06, envMapIntensity: 0.7 }));
    floor.rotation.x = -Math.PI / 2; clinic.add(floor);
    const wallMat = new THREE.MeshStandardMaterial({ map: tex.plasterClinic, color: '#ece8dd', roughness: 0.9 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 2.95), wallMat); back.position.set(0, 1.475, -3.6); clinic.add(back);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.95), wallMat); left.rotation.y = Math.PI / 2; left.position.set(-3.7, 1.475, 0); clinic.add(left);
    const right = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.95), wallMat); right.rotation.y = -Math.PI / 2; right.position.set(3.7, 1.475, 0); clinic.add(right);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 9.6), new THREE.MeshStandardMaterial({ color: '#d8d4c8', roughness: 0.95 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 2.95; clinic.add(ceil);
    // venetian slat window on the right wall + bright emissive gap plane
    const winFrame = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.5), new THREE.MeshStandardMaterial({ color: '#3d3630', roughness: 0.6 }));
    winFrame.rotation.y = -Math.PI / 2; winFrame.position.set(3.68, 1.72, -0.6); clinic.add(winFrame);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.3),
      new THREE.MeshBasicMaterial({ color: '#fff3d0', fog: false }));
    glow.rotation.y = -Math.PI / 2; glow.position.set(3.66, 1.72, -0.6); glow.userData.noShadow = true; clinic.add(glow);
    const slatMat = new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.5 });
    for (let i = 0; i < 7; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.055, 2.3), slatMat);
      slat.position.set(3.63, 1.16 + i * 0.19, -0.6); clinic.add(slat);
    }
    // leaf-shadow gobo on back wall (neem outside the window)
    const goboTex = makeCanvas(256, 256, (ctx, w, h) => { // eslint-disable-line no-use-before-define
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * h, r = 7 + rnd() * 17;
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.66, rnd() * 3, 0, Math.PI * 2); ctx.fill(); }
    });
    const gobo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), new THREE.MeshBasicMaterial({ map: goboTex, transparent: true, depthWrite: false, opacity: 0.55 }));
    gobo.position.set(1.2, 1.7, -3.56); gobo.material.opacity = 0.25; gobo.userData.noShadow = true; clinic.add(gobo);
    // doorway to corridor (bright spill, left-back)
    const corridor = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.35),
      new THREE.MeshBasicMaterial({ color: '#f7ecd9', fog: false }));
    corridor.position.set(-2.2, 1.18, -3.58); corridor.userData.noShadow = true; clinic.add(corridor);
    // steel desk + modesty panel
    const steel = new THREE.MeshStandardMaterial({ color: '#8f959b', roughness: 0.3, metalness: 0.9, envMapIntensity: 1.1 });
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.055, 0.8), steel); deskTop.position.set(0.15, 0.755, -1.35); clinic.add(deskTop);
    for (const [dx, dz] of [[-0.72, -0.28], [0.72, -0.28], [-0.72, 0.28], [0.72, 0.28]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.73, 10), steel);
      leg.position.set(0.15 + dx, 0.365, -1.35 + dz); clinic.add(leg);
    }
    // tablet with retina rings (no text)
    const tablet = new THREE.Group();
    const tabBody = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.014, 0.22), new THREE.MeshStandardMaterial({ color: '#14181c', roughness: 0.35, metalness: 0.4 }));
    const tabScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.265, 0.185), new THREE.MeshBasicMaterial({ map: tex.retina, fog: false }));
    tabScreen.rotation.x = -Math.PI / 2; tabScreen.position.y = 0.0082; tablet.add(tabBody, tabScreen);
    tablet.position.set(-0.05, 0.789, -1.32); tablet.rotation.y = 0.28; clinic.add(tablet);
    // chai glass on side table
    const sideTable = new THREE.Group();
    const stTop = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.04, 18), new THREE.MeshStandardMaterial({ map: tex.wood, color: '#4f3a28', roughness: 0.5 }));
    stTop.position.y = 0.52; sideTable.add(stTop);
    const stLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.5, 12), new THREE.MeshStandardMaterial({ color: '#241a12', roughness: 0.7 }));
    stLeg.position.y = 0.25; sideTable.add(stLeg);
    const chai = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.095, 14, 1, true),
      new THREE.MeshPhysicalMaterial({ color: '#d8c49a', transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0 }));
    chai.position.y = 0.588; sideTable.add(chai);
    const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.030, 0.05, 14),
      new THREE.MeshStandardMaterial({ color: '#5d3418', roughness: 0.25, emissive: '#1a0d04' }));
    tea.position.y = 0.565; sideTable.add(tea);
    sideTable.position.set(-1.7, 0, -1.5); clinic.add(sideTable);
    // two chairs
    const woodChair = new THREE.Group();
    const chairMat = new THREE.MeshStandardMaterial({ map: tex.wood, color: '#4f3826', roughness: 0.55 });
    const seatM = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.44), chairMat); seatM.position.y = 0.455; woodChair.add(seatM);
    const backM = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.05), chairMat); backM.position.set(0, 0.72, -0.2); woodChair.add(backM);
    for (const [dx, dz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.44, 8), chairMat);
      leg.position.set(dx, 0.22, dz); woodChair.add(leg);
    }
    woodChair.position.set(0.05, 0, -1.95); woodChair.rotation.y = Math.PI * 0.03; clinic.add(woodChair); // elder's chair
    const docChair = woodChair.clone(); docChair.position.set(0.25, 0, -0.78); docChair.rotation.y = Math.PI + 0.1; clinic.add(docChair);
    // instruments tray + cylinders
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.26), steel); tray.position.set(1.35, 0.86, -1.3); clinic.add(tray);
    for (let i = 0; i < 3; i++) {
      const inst = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), steel);
      inst.rotation.z = Math.PI / 2 - 0.12 * (i - 1); inst.position.set(1.32 + i * 0.045, 0.885, -1.28 + i * 0.05); clinic.add(inst);
    }
    // wall cabinet
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.08), new THREE.MeshStandardMaterial({ color: '#e2ded2', roughness: 0.6 }));
    cab.position.set(-1.1, 1.55, -3.55); clinic.add(cab);
    const cabGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.98), new THREE.MeshPhysicalMaterial({ color: '#9fb4b8', roughness: 0.06, transparent: true, opacity: 0.55 }));
    cabGlass.position.set(-1.1, 1.55, -3.50); clinic.add(cabGlass);
    // preop trolley (revealed only for the preop-bay beat)
    const trolley = new THREE.Group(); trolley.name = 'preopTrolley';
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.11, 2.02), new THREE.MeshStandardMaterial({ map: tex.kurta, color: '#cfd6d2', roughness: 0.85 }));
    pad.position.y = 0.60; trolley.add(pad);
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.035, 0.92), new THREE.MeshStandardMaterial({ color: '#3f6b5c', roughness: 0.7 }));
    drape.position.set(0, 0.665, -0.42); trolley.add(drape);
    const pillow = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshStandardMaterial({ map: tex.kurta, color: '#e7e4da', roughness: 0.9 }));
    pillow.scale.set(1.5, 0.4, 1.0); pillow.position.set(0, 0.68, 0.72); trolley.add(pillow);
    for (const sz of [-0.86, 0.86]) for (const sx of [-0.26, 0.26]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.55, 10), steel);
      leg.position.set(sx, 0.275, sz); trolley.add(leg);
      const caster = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), steel);
      caster.position.set(sx, 0.045, sz); trolley.add(caster);
    }
    trolley.position.set(0.05, 0, -1.25); trolley.rotation.y = 0.06; trolley.visible = false; clinic.add(trolley);
    clinic.add(aoDecal(tex.aoBlob, 0, -2.0, 1.6, 1.4, 0.008));
    clinic.add(aoDecal(tex.aoBlob, 0.15, -1.15, 2.1, 1.5, 0.006));
  }

  // shared soft-leaf gobo texture (clinic window + workshop wall)
  const goboTex = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * h, r = 7 + rnd() * 17;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.66, rnd() * 3, 0, Math.PI * 2); ctx.fill(); }
  });

  // ========== WORKSHOP / TETRAD SET (S13) ==========
  const workshop = new THREE.Group(); workshop.name = 'set_workshop';
  {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 7), new THREE.MeshStandardMaterial({ map: tex.woodDark, color: '#33241a', roughness: 0.8 }));
    floor.rotation.x = -Math.PI / 2; workshop.add(floor);
    const wallMat = new THREE.MeshStandardMaterial({ map: tex.plaster, color: '#b9a98c', roughness: 0.95 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.1), wallMat); back.position.set(0, 1.55, -2.4); workshop.add(back);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.1), wallMat); left.rotation.y = Math.PI / 2; left.position.set(-3, 1.55, 0); workshop.add(left);
    // shaft of dusty light from high window (right)
    const shaft = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.4, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ffd88e', transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    shaft.position.set(1.4, 1.7, -0.9); shaft.rotation.z = 0.5; shaft.userData.noShadow = true; workshop.add(shaft);
    // leaf-dapple gobo on the back wall
    const wGobo = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.5), new THREE.MeshBasicMaterial({ map: goboTex, transparent: true, depthWrite: false, opacity: 0.32 }));
    wGobo.position.set(0.3, 1.62, -2.38); wGobo.userData.noShadow = true; workshop.add(wGobo);

    // 1) crutch leaning in the doorway
    const crutchMat = new THREE.MeshStandardMaterial({ color: '#7a5a36', roughness: 0.45 });
    const crutchGroup = new THREE.Group();
    for (const dx of [-0.055, 0.055]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.24, 8), crutchMat);
      leg.position.set(dx, 0.62, 0); crutchGroup.add(leg);
    }
    const crutchBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.21, 8), crutchMat);
    crutchBar.rotation.z = Math.PI / 2; crutchBar.position.set(0, 0.58, 0); crutchGroup.add(crutchBar);
    const crutchGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.17, 8), crutchMat);
    crutchGrip.rotation.z = Math.PI / 2; crutchGrip.position.set(0, 0.88, 0); crutchGroup.add(crutchGrip);
    const crutchPad = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, 0.32), new THREE.MeshStandardMaterial({ color: '#2b2019', roughness: 0.9 }));
    crutchPad.position.set(0, 1.24, 0); crutchGroup.add(crutchPad);
    crutchGroup.position.set(-0.13, 0, -1.02); crutchGroup.rotation.z = -0.21; workshop.add(crutchGroup);

    // 2) bicycle with training wheels (frame tubes + torus wheels)
    const bike = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: '#27506e', roughness: 0.3, metalness: 0.75 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#171717', roughness: 0.85 });
    const wheelGeo = new THREE.TorusGeometry(0.26, 0.022, 8, 24);
    const wF = new THREE.Mesh(wheelGeo, tireMat); wF.position.set(0.46, 0.26, 0); bike.add(wF);
    const wR = new THREE.Mesh(wheelGeo, tireMat); wR.position.set(-0.42, 0.26, 0); bike.add(wR);
    const mkTube = (a, b, r = 0.018) => {
      const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length();
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), frameMat);
      tube.position.copy(a).addScaledVector(dir, 0.5);
      tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); bike.add(tube);
    };
    mkTube(new THREE.Vector3(-0.42, 0.26, 0), new THREE.Vector3(-0.08, 0.62, 0));
    mkTube(new THREE.Vector3(-0.08, 0.62, 0), new THREE.Vector3(0.30, 0.56, 0));
    mkTube(new THREE.Vector3(-0.42, 0.26, 0), new THREE.Vector3(0.22, 0.30, 0));
    mkTube(new THREE.Vector3(0.22, 0.30, 0), new THREE.Vector3(0.46, 0.26, 0));
    mkTube(new THREE.Vector3(0.30, 0.56, 0), new THREE.Vector3(0.46, 0.26, 0));
    mkTube(new THREE.Vector3(0.46, 0.26, 0), new THREE.Vector3(0.40, 0.62, 0));
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.30, 8), frameMat);
    bar.rotation.x = Math.PI / 2; bar.position.set(0.40, 0.62, 0); bike.add(bar);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.06), new THREE.MeshStandardMaterial({ color: '#1d1712', roughness: 0.8 }));
    seat.position.set(-0.10, 0.66, 0); bike.add(seat);
    for (const sz of [-1, 1]) { // training wheels
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 14), tireMat);
      tw.rotation.z = Math.PI / 2; tw.position.set(-0.47, 0.075, sz * 0.16); bike.add(tw);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), frameMat);
      arm.rotation.x = Math.PI / 2; arm.position.set(-0.46, 0.12, sz * 0.10); bike.add(arm);
    }
    bike.position.set(0.74, 0, -1.32); bike.rotation.y = -0.74; bike.scale.setScalar(0.85); workshop.add(bike);

    // 3) violin case under a charpoy (woven daybed)
    const charpoy = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ map: tex.wood, color: '#503a28', roughness: 0.6 });
    for (const [dx, dz] of [[-0.75, -0.42], [0.75, -0.42], [-0.75, 0.42], [0.75, 0.42]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.62, 8), woodMat);
      leg.position.set(dx, 0.31, dz); charpoy.add(leg);
    }
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.05, 1.0), woodMat); frameTop.position.y = 0.64; charpoy.add(frameTop);
    const weaveTex = makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#54432e'; ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 13) { ctx.fillStyle = 'rgba(28,20,12,0.5)'; ctx.fillRect(x, 0, 4, h); }
      for (let y = 0; y < h; y += 13) { ctx.fillStyle = 'rgba(120,98,66,0.55)'; ctx.fillRect(0, y, w, 4); }
      speckle(ctx, 220, ['rgba(0,0,0,0.3)', 'rgba(210,190,150,0.25)'], 0.4, 1.4, { w, h });
    });
    weaveTex.colorSpace = THREE.SRGBColorSpace;
    const weave = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.9),
      new THREE.MeshStandardMaterial({ map: weaveTex, color: '#6b563b', roughness: 0.97, side: THREE.DoubleSide }));
    weave.rotation.x = -Math.PI / 2; weave.position.y = 0.668; charpoy.add(weave);
    // pillow
    const pillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 10), new THREE.MeshStandardMaterial({ map: tex.clothWhite, color: '#d8d2c0', roughness: 0.9 }));
    pillow.rotation.z = Math.PI / 2; pillow.position.set(0, 0.72, -0.28); pillow.scale.set(1, 1, 0.6); charpoy.add(pillow);
    // violin case sliding out from under
    const vcase = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 6, 14), new THREE.MeshStandardMaterial({ color: '#241d18', roughness: 0.35, metalness: 0.15 }));
    vcase.rotation.z = Math.PI / 2 - 0.06; vcase.position.set(-0.12, 0.115, 0.98); charpoy.add(vcase);
    charpoy.position.set(-0.78, 0, -1.38); charpoy.rotation.y = 0.30; workshop.add(charpoy);

    // 4) old phone glowing unanswered on the bedside stool
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.46, 14), new THREE.MeshStandardMaterial({ map: tex.wood, color: '#46301f', roughness: 0.6 }));
    stool.position.set(0.62, 0.23, -1.02); workshop.add(stool);
    const phone = new THREE.Group();
    const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.012, 0.155), new THREE.MeshStandardMaterial({ color: '#101418', roughness: 0.3, metalness: 0.3 }));
    const phoneGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.062, 0.14), new THREE.MeshBasicMaterial({ color: '#ffb04a', fog: false }));
    phoneGlow.rotation.x = -Math.PI / 2; phoneGlow.position.y = 0.0072; phone.add(phoneBody, phoneGlow);
    phone.position.set(0.62, 0.472, -1.02); phone.rotation.set(-0.42, 0.45, 0); workshop.add(phone);
    const phoneLight = new THREE.PointLight('#ffb04a', 2.4, 1.2, 2); phoneLight.position.set(0.62, 0.58, -1.02); workshop.add(phoneLight);
  }

  // ========== shared actors & props ==========
  const elder = buildElder(THREE, mats);
  scene.add(elder.root);

  // doctor (clinic shots) — seated figure, white coat, dark hair
  const doctor = (() => {
    const g = new THREE.Group(); g.name = 'doctor';
    const hips = new THREE.Group(); hips.position.y = 0.475; g.add(hips);
    const coatPts = [[0, 0.185], [0.16, 0.20], [0.30, 0.235], [0.44, 0.205], [0.52, 0.155], [0.58, 0.14]];
    const coat = new THREE.Mesh(new THREE.LatheGeometry(coatPts.map(p => new THREE.Vector2(p[0], p[1])), 20), mats.whiteCoat);
    coat.position.y = 0.02; hips.add(coat);
    const dHead = new THREE.Group(); dHead.position.y = 0.665; hips.add(dHead);
    const dSkull = new THREE.Mesh(new THREE.SphereGeometry(0.104, 20, 16), mats.doctorSkin);
    dSkull.scale.set(0.92, 1.06, 0.97); dSkull.position.y = 0.05; dHead.add(dSkull);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.1095, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.40), new THREE.MeshStandardMaterial({ color: '#191412', roughness: 0.82 }));
    hair.scale.set(0.925, 1.065, 0.975); hair.position.y = 0.05; dHead.add(hair);
    const dNose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.045, 8), mats.doctorSkin);
    dNose.position.set(0, 0.032, 0.097); dNose.rotation.x = Math.PI * 0.52; dHead.add(dNose);
    const steth = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.4, metalness: 0.6 }));
    steth.position.set(0, 0.315, 0.155); steth.rotation.x = 0.28; hips.add(steth);
    const mkDArm = (side) => {
      const s = new THREE.Group(); s.position.set(side * 0.165, 0.475, 0); hips.add(s);
      const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.17, 4, 10), mats.whiteCoat);
      up.position.y = -0.12; s.add(up);
      const el = new THREE.Group(); el.position.y = -0.235; s.add(el);
      const fo = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.165, 4, 10), mats.whiteCoat);
      fo.position.y = -0.11; el.add(fo);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.047, 12, 10), mats.doctorSkin);
      hand.position.y = -0.225; hand.scale.set(0.85, 1.05, 0.65); el.add(hand);
      return { shoulder: s, elbow: el };
    };
    const aL = mkDArm(-1), aR = mkDArm(1);
    aL.shoulder.rotation.set(0.82, 0, 0.30); aL.elbow.rotation.x = -1.32; // forearm rests on desk toward tablet
    aR.shoulder.rotation.set(0.28, 0, -0.34); aR.elbow.rotation.x = -0.95;
    const mkDLeg = (side) => {
      const s = new THREE.Group(); s.position.set(side * 0.095, 0.02, 0); hips.add(s);
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.26, 4, 10), new THREE.MeshStandardMaterial({ color: '#2c3138', roughness: 0.7 }));
      th.position.y = -0.20; s.add(th);
      const kn = new THREE.Group(); kn.position.y = -0.40; s.add(kn);
      const sh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.28, 4, 10), new THREE.MeshStandardMaterial({ color: '#23272e', roughness: 0.7 }));
      sh.position.y = -0.19; kn.add(sh);
      s.rotation.x = -Math.PI * 0.46; kn.rotation.x = Math.PI * 0.49;
    };
    mkDLeg(-1); mkDLeg(1);
    g.rotation.y = Math.PI + 0.1;
    return g;
  })();
  clinic.add(doctor);
  doctor.position.set(0.25, 0, -0.82);

  // gauze bandage strip — visible only during the S09 bandage-lift beat
  const bandage = new THREE.Mesh(new THREE.PlaneGeometry(0.235, 0.052, 10, 1),
    new THREE.MeshStandardMaterial({ map: clothTex('#e9e6dd', '#c9c5b8'), color: '#f2efe6', roughness: 0.95, side: THREE.DoubleSide }));
  {
    const bp = bandage.geometry.attributes.position;
    for (let v = 0; v < bp.count; v++) bp.setZ(v, Math.sin((bp.getX(v) / 0.235 + 0.5) * Math.PI) * 0.018);
    bp.needsUpdate = true; bandage.geometry.computeVertexNormals();
  }
  bandage.name = 'bandage_strip';
  bandage.position.set(0, 0.078, 0.104); bandage.rotation.x = -0.06; bandage.visible = false;
  elder.P.head.add(bandage);

  const cane = buildCane(THREE, { leather: tex.leather, wood: tex.woodDark });
  scene.add(cane);
  const dustbin = buildDustbin(THREE, tex.galvanized);
  scene.add(dustbin);
  const wheelchair = buildWheelchair(THREE, steelLike(), tex.leather);
  clinic.add(wheelchair);
  function steelLike() { return new THREE.MeshStandardMaterial({ color: '#c7ccd2', roughness: 0.2, metalness: 0.95 }); }
  wheelchair.position.set(-1.18, 0, -0.78); wheelchair.rotation.y = 0.62;

  // ---- dust motes (additive)
  const moteGeo = new THREE.BufferGeometry();
  const N = 130, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (rnd() - 0.5) * 7; pos[i * 3 + 1] = rnd() * 2.7 + 0.15; pos[i * 3 + 2] = (rnd() - 0.5) * 8; }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: tex.softDot, size: 0.021, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
  scene.add(motes);

  // ---- god-ray cones (street sun)
  const rayMat = new THREE.MeshBasicMaterial({ color: '#ffd98e', transparent: true, opacity: 0.03, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const ray1 = new THREE.Mesh(new THREE.ConeGeometry(0.62, 8.0, 14, 1, true), rayMat);
  ray1.position.set(-1.15, 1.95, -7.6); ray1.rotation.set(1.18, 0.28, 0.12); ray1.userData.noShadow = true; street.add(ray1);

  // ---- sun disc
  const sun = new THREE.Mesh(new THREE.CircleGeometry(0.58, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }));
  sun.position.set(-0.55, 1.18, -13.62); street.add(sun);

  shadowify(scene);

  scene.add(street); scene.add(clinic); scene.add(workshop);

  // ---------- per-shot staging ----------
  const elderAO = aoDecal(tex.aoBlob, 0, 0, 1.5, 1.15, 0.010, 0.62); street.add(elderAO);
  const caneAO = aoDecal(tex.aoBlob, 0, 0, 0.42, 0.42, 0.011, 0.7); street.add(caneAO);
  const binAO = aoDecal(tex.aoBlob, 0, 0, 0.7, 0.7, 0.011, 0.7); street.add(binAO);

  const puddleRef = typeof puddleMesh !== 'undefined' ? puddleMesh : null;
  const sets = { street, clinic, workshop };
  function placeShot(shotId) {
    // reset all
    for (const s of Object.values(sets)) s.visible = false;
    elder.root.visible = true; doctor.visible = false;
    cane.visible = true; dustbin.visible = false;
    const tr0 = clinic.getObjectByName('preopTrolley'); if (tr0) tr0.visible = false;
    elder.root.visible = true; elder.root.rotation.set(0, 0, 0); elder.root.position.set(0, 0, 0);
    const bd = elder.P.head.getObjectByName('bandage_strip'); if (bd) bd.visible = false;
    elder.root.position.set(0, 0, 0); elder.root.rotation.set(0, 0, 0);
    elder.P.hips.position.y = 0.92;
    doctor.visible = false;

    const put = (set) => { sets[set].visible = true; };
    const placeAO = (x, z, caneX, caneZ, binX, binZ) => {
      elderAO.position.set(x, 0.010, z); caneAO.position.set(caneX, 0.011, caneZ); binAO.position.set(binX, 0.011, binZ);
      elderAO.visible = true; caneAO.visible = cane.visible; binAO.visible = dustbin.visible;
    };
    switch (shotId) {
      case 'S01': put('street'); cane.position.set(0.42, 0, 0.18); cane.rotation.set(0.10, 0.4, 0.10); poseStanding(elder.P); elder.root.position.set(-0.38, 0, 0.15); elder.root.rotation.y = 0.72; elder.P.head.rotation.set(-0.24, 0.22, 0.05); break;
      case 'S02': put('street'); poseStanding(elder.P); elder.root.position.set(0.55, 0, 0.4); cane.position.set(0.02, 0, 0.02); cane.rotation.set(0.05, 0, 0.05); dustbin.visible = false; break;
      case 'S03': put('street');
        elder.root.position.set(0, 0, -0.18); elder.root.rotation.y = 0.42;
        poseStanding(elder.P);
        elder.P.armR.shoulder.rotation.set(0.56, 0.30, -0.60); elder.P.armR.elbow.rotation.x = -1.02;
        cane.position.set(0.10, 0.05, 0.10); cane.rotation.set(0.05, 0.15, 0.05); break;
      case 'S04': put('street'); poseWalk(elder.P); elder.root.position.set(0.15, 0, 0.6); cane.position.set(0.43, 0.47, 0.42); cane.rotation.set(0.10, 0, 0.62); dustbin.visible = false; break;
      case 'S05': put('street'); poseWalk(elder.P); elder.root.position.set(-0.10, 0, -0.42); elder.root.rotation.y = 0.30; cane.position.set(0.34, 0.34, 0.30); cane.rotation.set(0.30, 0, 0.26); break;
      case 'S06': put('clinic'); doctor.visible = true;
        doctor.position.set(0.62, 0, 0.62); doctor.rotation.y = Math.PI + 0.30;
        poseSeated(elder.P); elder.root.position.set(-0.55, 0, -1.48); elder.root.rotation.y = 0.18;
        cane.position.set(0.55, 0.02, -1.28); cane.rotation.set(-Math.PI / 2 + 0.12, 0.4, 0); break;
      case 'S07': put('clinic'); poseSeated(elder.P); elder.root.position.set(0.0, 0, -0.30); elder.root.rotation.y = 0.10; cane.position.set(0.55, 0.02, -0.05); cane.rotation.set(-Math.PI / 2 + 0.12, 0.4, 0); break;
      case 'S08': put('clinic'); {
        const tr = clinic.getObjectByName('preopTrolley'); if (tr) { tr.visible = true; tr.position.set(1.05, 0, -1.05); tr.rotation.y = Math.PI / 2 + 0.1; }
        poseSeated(elder.P); elder.root.position.set(-0.22, 0, -1.62); elder.root.rotation.y = 0.42;
        cane.position.set(0.55, 0.02, -1.28); cane.rotation.set(-0.10, 0.2, -0.06);
      } break;
      case 'S09': put('clinic'); doctor.visible = false; poseBandage(elder.P); elder.root.position.set(0.02, 0, -0.32); elder.root.rotation.y = -0.06; cane.position.set(0.55, 0.02, -0.08); cane.rotation.set(-Math.PI / 2 + 0.12, 0.4, 0);
        elder.P.head.getObjectByName('bandage_strip').visible = true; break;
      case 'S10': put('street'); poseStanding(elder.P); elder.root.position.set(0, 0, -0.35); elder.root.rotation.y = 0.06; elder.P.armR.shoulder.rotation.set(0.30, 0, -0.18); // hand hovering near crook
        cane.position.set(0.30, 0.02, -0.28); cane.rotation.set(0.05, 0.2, 0.05);
        dustbin.position.set(0.82, 0, -0.62); dustbin.visible = true; break;
      case 'S11': put('street'); poseThrowRelease(elder.P); elder.root.position.set(-0.32, 0, 0.35); elder.root.rotation.y = 0.30;
        // cane detached, arcing down toward the bin at frame right
        cane.position.set(0.82, 1.78, 0.9); cane.rotation.set(0.72, 0.25, 0.98); dustbin.position.set(1.08, 0, 0.02); dustbin.visible = true; break;
      case 'S12': put('street'); poseReachEmpty(elder.P); cane.visible = false; dustbin.visible = false;
        elder.root.position.set(0, 0, -0.30); elder.root.rotation.y = 0.50;
        elder.root.updateMatrixWorld(true); // 85mm CU: solve x/y only — the arm enters diagonally, never down the lens
        { const hv = new THREE.Vector3(); elder.P.armR.hand.getWorldPosition(hv);
          elder.root.position.set(0.02 - hv.x, 1.03 - hv.y, -0.30); } break;
      case 'S13': put('workshop'); elder.root.visible = false; cane.visible = false; dustbin.visible = false; break;
      case 'S14': put('street'); poseChinUp(elder.P); elder.root.position.set(0.1, 0, 0.3); cane.visible = false; dustbin.visible = false; break;
      case 'S15': put('street'); poseWalk(elder.P); elder.root.position.set(0, 0, 0.2); elder.root.rotation.y = 0.12; cane.visible = false; dustbin.visible = false; break;
      case 'S16': put('street'); elder.root.visible = false; dustbin.visible = true; dustbin.position.set(0.15, 0, -0.15);
        // cane resting at ~33° inside the bin — leather grip catching the dawn
        cane.position.set(0.15, 0.70, -0.16); cane.rotation.set(0.10, 0.5, 0.58); break;
      default: put('street');
    }
    // keep contact AO glued to wherever the actors landed
    elderAO.position.set(elder.root.position.x, 0.010, elder.root.position.z);
    caneAO.position.set(cane.position.x, 0.011, cane.position.z);
    binAO.position.set(dustbin.position.x, 0.011, dustbin.position.z);
    elderAO.visible = elder.root.visible;
    caneAO.visible = cane.visible;
    binAO.visible = dustbin.visible;
    if (puddleRef) puddleRef.visible = (shotId === 'S05');
  }

  return { scene, camera, sets, elder, doctor, cane, dustbin, motes, placeShot };
}
