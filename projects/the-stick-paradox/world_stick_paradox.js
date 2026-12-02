/**
 * THE STICK PARADOX — Monarch V15 world builder (Three.js r174)
 * Shared by the final film render AND the contact-sheet stills pipeline.
 * One scene graph, two set groups (street | clinic | workshop), act-toggled per shot.
 * Zero-Box law: every surface carries procedural PBR canvas texture + material response.
 */
import * as THREE from 'three';
import { createSurfaceForge } from './surface_forge_v15.js';
/* V15 PRESTIGE CINEMA SDK — the mandated actor/biomechanics layer (no primitive humans) */
import {
  loadV15PrestigeDesiActor,
  attachSkinnedCulturalGarments,
  poseCharacterStandingIK,
  poseCharacterSeatedIK,
  auditActorBiomechanicsWorld,
} from '/tools/monarch-v6-imax-sdk/index.js';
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
  // worn leather, not a black blob: the crook is the one object he touches all day, so
  // it has to catch the dawn as a soft sheen where the hand is NOT
  const leatherMat = new THREE.MeshPhysicalMaterial({ map: leather, color: '#77502f', roughness: 0.52, metalness: 0.0,
    sheen: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.55, envMapIntensity: 0.8 });
  leatherMat.sheenColor = new THREE.Color('#d9b98a');
  const brassMat = new THREE.MeshPhysicalMaterial({ color: '#a9863d', roughness: 0.22, metalness: 1.0, envMapIntensity: 1.55 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0215, 0.78, 18), shaftMat);
  shaft.position.y = 0.41; g.add(shaft);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.018, 12, 26, Math.PI * 1.02), leatherMat);
  hook.position.y = 0.805; hook.rotation.z = Math.PI * 0.02; g.add(hook); // crook opening toward -x
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0212, 0.0212, 0.028, 18), brassMat);
  collar.position.y = 0.745; g.add(collar);
  // a real ferrule is a SHORT tapered socket with a rim, ~4.5 cm up the shaft. At 7 cm of
  // flat orange cylinder it read as a plastic cap in the S02 ECU
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0226, 0.0252, 0.046, 18), brassMat);
  ferrule.position.y = 0.024; g.add(ferrule);
  const ferruleRim = new THREE.Mesh(new THREE.TorusGeometry(0.0248, 0.0028, 8, 22), brassMat);
  ferruleRim.rotation.x = Math.PI / 2; ferruleRim.position.y = 0.0045; g.add(ferruleRim);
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
  const lid = new THREE.Group(); // lid dropped beside the bin after the throw
  const lidDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.022, 36),
    new THREE.MeshStandardMaterial({ map: galvanized, color: '#9aa4aa', roughness: 0.4, metalness: 0.85 }));
  const lidKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10),
    new THREE.MeshStandardMaterial({ color: '#7d868c', roughness: 0.35, metalness: 0.9 }));
  lidKnob.position.y = 0.024; lid.add(lidDisc, lidKnob);
  // stood on edge (rotation.z -1.18) the disc read as a grey hover-plate floating off the
  // bin; a thrown lid lands flat on the stone with one rim edge still lifted
  // propped on one rim edge at ~24° — flat on the stone it read as a shadow smear,
  // and the beat needs the lid still ringing after the clang
  lid.position.set(0.335, 0.052, 0.055); lid.rotation.set(0.10, 0.45, -0.42); g.add(lid);
  const lidShadow = new THREE.Mesh(new THREE.CircleGeometry(0.20, 24),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.24, depthWrite: false }));
  lidShadow.rotation.x = -Math.PI / 2; lidShadow.position.set(0.335, 0.004, 0.055); lidShadow.scale.set(1.0, 0.86, 1); g.add(lidShadow);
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




/* ------------------------------------------------------------------ */
/* World assembly                                                     */
/* ------------------------------------------------------------------ */
const smoothstep01 = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export async function createStickParadoxWorld() {
  const forge = createSurfaceForge(THREE, { size: 512, skySize: 1024 });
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
    kurta: forge.cloth(6, 6, [241, 235, 222], [200, 193, 178]),
    shalwar: forge.cloth(6, 6, [214, 206, 190], [172, 165, 151]),
    shawl: forge.cloth(4, 4, [146, 96, 58], [96, 60, 38]),
    skin: forge.skinDetail(26),
    beardHair: forge.cloth(9, 9, [206, 202, 194], [150, 147, 141]),
    browHair: forge.cloth(10, 10, [188, 184, 176], [138, 135, 130]),
    eyeDark: new THREE.MeshPhysicalMaterial({ color: '#171009', roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6 }),
    catchlight: new THREE.MeshBasicMaterial({ color: '#fff6dc' }),
    sandal: forge.leather ? forge.leather() : forge.wood(2, 2),
    whiteCoat: forge.cloth(5, 5, [246, 246, 243], [206, 208, 206]),
    doctorSkin: forge.skinDetail(26),
  };
  for (const m of Object.values(mats)) { m.envMapIntensity = m.envMapIntensity ?? 0.6; }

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
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(26, 46), forge.paving(30.0, 53.0));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, 0); street.add(ground);
    // ONE profile function drives both the wall and its coping - a straight 26 m coping
    // box can never follow the sawtooth, so it showed as a bright tab floating above
    // every parapet that stepped down
    const PSEG = 9, PLEN = 26;
    const parapetTop = (i, len) => 3.92 + Math.sin(i * 2.7 + len) * 0.11 + (i % 3) * 0.13;
    // wall helper — long wall with jittered parapet silhouette
    const mkWall = (len) => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      let x = 0;
      const seg = PSEG;
      // a real two-storey mohalla section: parapets near 4 m so the lane reads as a
      // canyon (in the 9:16 frame the sky is then a slot, not a flat plate)
      for (let i = 0; i < seg; i++) {
        x += len / seg;
        const y = parapetTop(i, len);
        shape.lineTo(x, y - 0.13); shape.lineTo(x, y); // stepped parapet caps
      }
      shape.lineTo(x, 0); shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false });
      const m = new THREE.Mesh(geo, forge.plaster(0.85, 0.85));
      return m;
    };
    const wallL = mkWall(26); wallL.position.set(-4.6, 0, 13); wallL.rotation.y = Math.PI / 2; street.add(wallL);
    const wallR = mkWall(26); wallR.position.set(4.6, 0, -13); wallR.rotation.y = -Math.PI / 2; street.add(wallR);
    // far-end mohalla gateway with the rising sun framed inside (Frame-0 tableau anchor)
    {
      const endWallMat = forge.plaster(2.6, 2.6);
      const leftWing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.42, 0.5), endWallMat);
      leftWing.position.set(-3.6, 2.21, -13.0); street.add(leftWing);
      const rightWing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.76, 0.5), endWallMat);
      rightWing.position.set(3.55, 2.38, -13.0); street.add(rightWing);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.15, 0.5), endWallMat);
      lintel.position.set(-0.55, 3.62, -13.0); street.add(lintel);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.15, 10, 30, Math.PI), endWallMat);
      arch.position.set(-0.55, 3.02, -12.90); street.add(arch);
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
    const roofMat = new THREE.MeshStandardMaterial({ map: tex.plaster, color: '#9d8571', roughness: 1 });
    for (const [x, z, w, h] of [[-3.4, -15.2, 4.2, 1.9], [1.1, -16.4, 5.4, 2.35], [5.9, -16.4, 3.4, 1.5], [-6.9, -16.0, 3.6, 1.3], [0.2, -20.2, 6.0, 2.4]]) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2.2), roofMat);
      roof.position.set(x, h / 2, z); roof.castShadow = false; street.add(roof);
      // a parapet cap catches the first light and gives the box a built top edge
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.10, 2.32), roofMat);
      cap.position.set(x, h + 0.04, z); cap.castShadow = false; street.add(cap);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), roofMat);
      dome.position.set(x + w * 0.2, h, z); street.add(dome);
    }
    // door + windows on right wall (glow from within = pre-dawn hearth)
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.95), new THREE.MeshStandardMaterial({ map: tex.wood, color: '#4d3a26', roughness: 0.75 }));
    door.position.set(4.16, 0.975, 1.8); door.rotation.y = -Math.PI / 2; street.add(door);
    const winMat = new THREE.MeshStandardMaterial({ color: '#191411', roughness: 0.4 });
    for (const [z, y] of [[-1.2, 1.55], [3.4, 1.62], [-5.6, 1.5]]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.6), winMat);
      win.position.set(4.16, y, z); win.rotation.y = -Math.PI / 2; street.add(win);
      const bars = new THREE.Group();
      for (let b = -1; b <= 1; b++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), new THREE.MeshStandardMaterial({ color: '#2b241d', roughness: 0.5, metalness: 0.6 }));
        bar.position.set(4.14, y, z + b * 0.22); bars.add(bar);
      }
      street.add(bars);
    }
    // upper storey: a second row of voids and three projecting wooden balconies per
    // side — the vertical rhythm that turns a flat wall into a lane people live in
    {
      const timber = new THREE.MeshStandardMaterial({ map: tex.wood, color: '#5b4028', roughness: 0.78, metalness: 0.02 });
      const upperVoid = new THREE.MeshStandardMaterial({ color: '#3a2213', roughness: 0.7, emissive: new THREE.Color('#2a1408'), emissiveIntensity: 0.35 });
      for (const sx of [-1, 1]) {
        for (const z of [-7.4, -2.6, 2.4, 7.2]) {
          const h = 0.86 + ((z * 7) % 1) * 0.1;
          const o = new THREE.Mesh(new THREE.PlaneGeometry(0.78, h), upperVoid);
          o.scale.set(1, 1, 1);
          o.position.set(sx * 4.16, 3.02 + (z % 1) * 0.06, z); o.rotation.y = -sx * Math.PI / 2; street.add(o);
          const shut = new THREE.Mesh(new THREE.BoxGeometry(0.045, h * 0.98, 0.40), timber);
          shut.position.set(sx * 4.10, 3.02, z + 0.56); street.add(shut);
        }
        for (const z of [-5.0, 0.6, 5.8]) {   // balcony: a slab, a rail, two brackets
          const slab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.075, 1.06), timber);
          slab.position.set(sx * 3.90, 2.42, z); slab.castShadow = true; street.add(slab);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 1.06), timber);
          rail.position.set(sx * 4.10, 2.66, z); street.add(rail);
          for (const dz of [-0.42, 0.42]) {
            const br = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.055, 0.06), timber);
            br.position.set(sx * 3.96, 2.36, z + dz); br.rotation.z = sx * 0.30; street.add(br);
          }
        }
      }
    }
    // architecture, not noise: a stone coping along the parapet and a lime dado band
    // at 1.1 m — the two horizontal shadow lines that make a wall read as built work.
    {
      const copingMat = forge.plaster(2.2, 0.6); copingMat.color.multiplyScalar(0.86);
      const dadoMat = forge.plaster(2.2, 0.5); dadoMat.color.multiplyScalar(0.80);
      const capRun = (mat, wall) => {
        const g = new THREE.Group();
        for (let i = 1; i < PSEG; i++) {        // segment 0 rakes up from the ground behind camera
          const x0 = i * PLEN / PSEG, x1 = (i + 1) * PLEN / PSEG;
          const y0 = parapetTop(i - 1, PLEN), y1 = parapetTop(i, PLEN) - 0.13;
          const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
          const b = new THREE.Mesh(new THREE.BoxGeometry(L + 0.03, 0.09, 0.54), mat);
          b.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.028, 0.2);
          b.rotation.z = Math.atan2(dy, dx);
          g.add(b);
        }
        g.position.copy(wall.position); g.rotation.y = wall.rotation.y;   // into the wall's frame
        street.add(g);
        return g;
      };
      capRun(copingMat, wallL); capRun(copingMat, wallR);
      for (const sx of [-1, 1]) {
        const dado = new THREE.Mesh(new THREE.BoxGeometry(25.6, 1.02, 0.05), dadoMat);
        dado.position.set(sx * 4.35, 0.53, 0); dado.rotation.y = Math.PI / 2; street.add(dado);
        const dadoLine = new THREE.Mesh(new THREE.BoxGeometry(25.6, 0.03, 0.075), copingMat);
        dadoLine.position.set(sx * 4.34, 1.045, 0); dadoLine.rotation.y = Math.PI / 2; street.add(dadoLine);
      }
      // doorway + window reveals: the black holes were reading as missing pixels, so
      // every opening now has a jamb, a lintel and an interior that holds a little light
      const revealMat = forge.plaster(1.6, 1.2); revealMat.color.multiplyScalar(0.62);
      const insideMat = new THREE.MeshStandardMaterial({ color: '#4a382a', roughness: 0.95, metalness: 0 });
      for (const [x, z, w, hgt] of [[4.30, 1.80, 1.05, 1.95], [-4.30, -2.20, 1.24, 1.90]]) {
        const room = new THREE.Mesh(new THREE.BoxGeometry(0.85, hgt * 0.92, w * 0.92), insideMat);
        room.position.set(x + (x > 0 ? 0.60 : -0.60), hgt / 2 - 0.05, z); street.add(room);
        for (const dz of [-w / 2 - 0.055, w / 2 + 0.055]) {
          const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.15, hgt + 0.2, 0.12), revealMat);
          jamb.position.set(x, (hgt + 0.2) / 2, z + dz); street.add(jamb);
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, w + 0.42), revealMat);
        lintel.position.set(x, hgt + 0.09, z); street.add(lintel);
      }
      // windows get wooden shutters, half open, instead of a flat black rectangle
      const shutterMat = forge.wood(1.4, 2.2);
      for (const [z, y] of [[-1.2, 1.55], [3.4, 1.62], [-5.6, 1.5]]) {
        for (const s of [-1, 1]) {
          const sh = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.6, 0.38), shutterMat);
          sh.position.set(4.28, y, z + s * 0.21); sh.rotation.y = s * 0.42; street.add(sh);
        }
      }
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
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.30, 2.5, 12), forge.bark(1.4, 5));
    trunk.position.y = 1.25; neem.add(trunk);
    // bare upper branches, then a canopy of alpha leaf cards: silhouette that breathes
    const branchMat = forge.bark(1, 8);
    for (const [bx, by, bz, sx, sy, sz, rot] of [
      [0.05, 2.35, 0.02, 0.055, 0.9, 0.055, 0.55], [-0.10, 2.45, -0.06, 0.045, 0.8, 0.045, -0.7],
      [0.0, 2.9, 0.0, 0.04, 0.7, 0.04, 0.2],
    ]) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(sx * 0.6, sx, sy, 7), branchMat);
      br.position.set(bx, by, bz); br.rotation.z = rot; br.scale.z = sz / sx; neem.add(br);
    }
    const leafTex = forge.leafCard();
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex, alphaMap: leafTex, transparent: true, alphaTest: 0.24, side: THREE.DoubleSide,
      color: '#4d6142', roughness: 1.0, envMapIntensity: 0.5, depthWrite: true,
    });
    { let ls = 987654321;
      const rndLeaf = () => { ls = (ls * 1664525 + 1013904223) >>> 0; return ls / 4294967296; };
      const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.55, 1.55), leafMat, 46);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 46; i++) {
        const a = rndLeaf() * Math.PI * 2, rr = Math.pow(rndLeaf(), 0.55) * 1.42;
        dummy.position.set(Math.cos(a) * rr, 3.05 + rndLeaf() * 1.05 - rr * 0.16, Math.sin(a) * rr * 0.85);
        dummy.rotation.set(rndLeaf() * 0.5 - 0.25, rndLeaf() * Math.PI, rndLeaf() * 0.4 - 0.2);
        const sc = 0.72 + rndLeaf() * 0.62;
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        cards.setMatrixAt(i, dummy.matrix);
      }
      cards.instanceMatrix.needsUpdate = true;
      cards.userData.noShadow = true;   // cards self-shadow the trunk into a black mat; the dappled
      cards.castShadow = false;         // light comes from the shafts instead
      cards.receiveShadow = false;
      neem.add(cards);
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
    // polished terrazzo with REAL chip scale. tex.terrazzo tiled 3x across 7.4 m made the
    // aggregate the size of dinner plates - a speckle field that read as snow in S08.
    const floorMat = forge.terrazzo(17, 22);
    floorMat.color.set('#d9d5ca'); floorMat.envMapIntensity = 0.8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 9.6), floorMat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; clinic.add(floor);
    // one tile per wall height so the trowel arcs and the crack read as a plastered room,
    // not as scribbles on a pink card
    const wallMat = forge.plaster(4.6, 1.8, [240, 238, 232]);
    wallMat.roughness = 0.95; wallMat.envMapIntensity = 0.4; wallMat.normalScale.set(0.3, 0.3);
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
    // a mirrored desk top reflected the whole warm room and turned the consulting
    // table purple; clinic furniture is pale laminate over steel edging
    const laminate = new THREE.MeshStandardMaterial({ color: '#c9ccc6', roughness: 0.42, metalness: 0.12, envMapIntensity: 0.5 });
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.055, 0.8), laminate); deskTop.position.set(0.15, 0.755, -1.35); clinic.add(deskTop);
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
    // worn plank floor: forged grain at plank scale and a low-sheen finish, so the shaft
    // from the window POOLS on it instead of dying on a matte black plate
    const floorMat = forge.wood(2.4, 7.0); floorMat.color.set('#7a5636'); floorMat.roughness = 0.62; floorMat.envMapIntensity = 0.5;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 7), floorMat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; workshop.add(floor);
    // lime-plaster forge at room scale: the shared tex.plaster plate is a 4 m crop, so
    // its trowel marks arrive at wallpaper size on a 6 x 3.1 m wall
    // one tile across the 3.1 m height, so the forged damp band sits AT the floor and the
    // soot band under the ceiling; tiled vertically it repeated as two shelf-like stripes
    const wallMat = forge.plaster(2.0, 1.0, [196, 176, 146]);
    wallMat.roughness = 0.96; wallMat.envMapIntensity = 0.3;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.1), wallMat); back.position.set(0, 1.55, -2.4); workshop.add(back);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.1), wallMat); left.rotation.y = Math.PI / 2; left.position.set(-3, 1.55, 0); workshop.add(left);
    // shaft of dusty light from high window (right)
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.6),
      new THREE.MeshBasicMaterial({ map: tex.softDot, color: '#ffd88e', transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    shaft.position.set(1.5, 1.6, -1.0); shaft.rotation.set(0.10, -0.55, 0.42); shaft.userData.noShadow = true; workshop.add(shaft);
    // leaf-dapple gobo on the back wall
    const wGobo = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), new THREE.MeshBasicMaterial({ map: goboTex, transparent: true, depthWrite: false, opacity: 0.14 }));
    wGobo.position.set(1.05, 1.85, -2.38); wGobo.userData.noShadow = true; workshop.add(wGobo);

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
    // leans in the doorway on the left, off the sight-line of the charpai — dead centre
    // it read as a ladder laid across the frame
    crutchGroup.position.set(-2.62, 0, -1.05); crutchGroup.rotation.set(0.10, 1.15, -0.26);
    crutchGroup.scale.setScalar(0.92); workshop.add(crutchGroup);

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
    bike.position.set(0.62, 0, -0.60); bike.rotation.y = -0.74; bike.scale.setScalar(0.85); workshop.add(bike);

    // 3) violin case under a charpoy (woven daybed)
    const charpoy = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ map: tex.wood, color: '#7e6042', roughness: 0.62 });
    for (const [dx, dz] of [[-0.75, -0.42], [0.75, -0.42], [-0.75, 0.42], [0.75, 0.42]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.62, 8), woodMat);
      leg.position.set(dx, 0.31, dz); charpoy.add(leg);
    }
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.05, 1.0), woodMat); frameTop.position.y = 0.64; charpoy.add(frameTop);
    const weaveTex = makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#7a6242'; ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 13) { ctx.fillStyle = 'rgba(46,34,20,0.42)'; ctx.fillRect(x, 0, 4, h); }
      for (let y = 0; y < h; y += 13) { ctx.fillStyle = 'rgba(196,166,120,0.5)'; ctx.fillRect(0, y, w, 4); }
      for (let y = 6; y < h; y += 13) { ctx.fillStyle = 'rgba(255,236,196,0.16)'; ctx.fillRect(0, y, w, 1.6); }
      speckle(ctx, 220, ['rgba(0,0,0,0.3)', 'rgba(210,190,150,0.25)'], 0.4, 1.4, { w, h });
    });
    weaveTex.colorSpace = THREE.SRGBColorSpace;
    const weave = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.9),
      new THREE.MeshStandardMaterial({ map: weaveTex, color: '#a98c62', roughness: 0.95, side: THREE.DoubleSide }));
    weave.rotation.x = -Math.PI / 2; weave.position.y = 0.668; charpoy.add(weave);
    {   // the rope bed sags between the rails - a flat plane was what made the cot read
        // as a black slab with a pillow hovering over it
      const wp = weave.geometry.attributes.position;
      for (let i = 0; i < wp.count; i++) {
        const px = wp.getX(i), py = wp.getY(i);
        wp.setZ(i, -0.028 * Math.cos(px / 0.78 * Math.PI / 2) * Math.cos(py / 0.45 * Math.PI / 2) * Math.sign(1));
      }
      wp.needsUpdate = true; weave.geometry.computeVertexNormals();
    }
    // pillow
    const pillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 10), new THREE.MeshStandardMaterial({ map: tex.clothWhite, color: '#d8d2c0', roughness: 0.9 }));
    pillow.rotation.z = Math.PI / 2; pillow.position.set(0.02, 0.695, -0.28); pillow.scale.set(1, 1, 0.6); charpoy.add(pillow);
    // violin case sliding out from under
    const vcase = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 6, 14), new THREE.MeshStandardMaterial({ color: '#241d18', roughness: 0.35, metalness: 0.15 }));
    // on the floor, tipped against the near leg - held at rail height it read as
    // a slab of meat floating under a table
    vcase.rotation.set(0, 0.24, Math.PI / 2 - 0.20); vcase.position.set(-0.30, 0.115, 0.46); charpoy.add(vcase);
    charpoy.position.set(-0.52, 0, -0.72); charpoy.rotation.y = 0.30; workshop.add(charpoy);

    // 4) old phone glowing unanswered on the bedside stool
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.46, 14), new THREE.MeshStandardMaterial({ map: tex.wood, color: '#46301f', roughness: 0.6 }));
    stool.position.set(0.62, 0.23, -1.02); workshop.add(stool);
    const phone = new THREE.Group();
    const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.012, 0.155), new THREE.MeshStandardMaterial({ color: '#101418', roughness: 0.3, metalness: 0.3 }));
    const phoneGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.062, 0.14), new THREE.MeshBasicMaterial({ color: '#ffb04a', fog: false }));
    phoneGlow.rotation.x = -Math.PI / 2; phoneGlow.position.y = 0.0072; phone.add(phoneBody, phoneGlow);
    phone.position.set(0.50, 0.472, -0.30); phone.rotation.set(-0.42, 0.45, 0); workshop.add(phone);
    const phoneLight = new THREE.PointLight('#ffb04a', 2.4, 1.2, 2); phoneLight.position.set(0.62, 0.58, -1.02); workshop.add(phoneLight);
  }

  // ========== shared actors & props ==========
  /* =============== V15 PRESTIGE CAST (65-joint skinned humans, SDK IK) ===============
     The bespoke primitive rig that lived here is DELETED: Zero-Box + prestige-fidelity law
     forbids sphere/cylinder humans. Cast is loaded from the SDK actor system and re-skinned
     to THIS film's palette (qasba-dawn bone khadi + charcoal pashmina) — no prior film's
     colors, garments or props are reused.                                            */
  const CAST_URL = '/projects/the-stick-paradox/assets_glb/stick_paradox_cast_v15.glb';

  const PAL_ELDER = { kurta: '#c8bda1', shalwar: '#b9ae91', shawl: '#39424f', sadri: '#4a3a29', buttons: '#a4823c', skin: '#9c7150' };
  const PAL_DOCTOR = { kurta: '#eef0ee', shalwar: '#3b4048', shawl: null, skin: '#7d5a41' };

  const paint = (mesh, hex, rough, metal = 0.0) => {
    if (!mesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mm of list) {
      if (!mm || !mm.color) continue;
      mm.color.set(hex); mm.roughness = rough; mm.metalness = metal;
      if ('envMapIntensity' in mm) mm.envMapIntensity = metal > 0.4 ? 1.15 : 0.35;
      mm.needsUpdate = true;
    }
  };

  /* ---- ELDER: SDK prestige cast dressed as a Sindhi mohalla elder ----
     withShawl drives the tailored pashmina chadar over the whole upper body (the
     GLB's own skinned garment stack) — the body meshes stay visible: hiding them is
     how the earlier build lost its legs. Palette is this film's: nightshade-indigo
     chadar over bone khaddar, deliberately not any prior film's warm cream/walnut. */
  const elder = await loadV15PrestigeDesiActor(CAST_URL, 'elder', { heightM: 1.66, withShawl: false });
  {
    const m = elder.actor.meshes;
    // NOTE: Actor_SherwaniCoat is the cast's SKINNED BODY shell, not a jacket — hiding it
    // disembowels the character (torso + forearms vanish). It is therefore re-painted, never culled.
    paint(m.Actor_SherwaniCoat, PAL_ELDER.kurta, 0.93);               // bone khadi kurta (body shell)
    paint(m.Actor_Waistcoat, PAL_ELDER.sadri, 0.86);                  // the Sadri waistcoat reads him as a mohalla elder
    paint(m.Actor_Buttons, PAL_ELDER.buttons, 0.34, 0.85);           // brass studs catch the dawn
    paint(m.Actor_Shirt, PAL_ELDER.kurta, 0.93);
    paint(m.Actor_Trousers, PAL_ELDER.shalwar, 0.95);                // shalwar
    paint(m.Actor_Head, PAL_ELDER.skin, 0.55);
    paint(m.Actor_Shoes, '#2e2118', 0.80);

    // ---- V15 next-level pass: the cast must be CLOTH, not a painted mannequin.
    // The forged khadi/brass/skin materials replace the flat paints, the body shell and
    // the shalwar get real drape (fold displacement on the bind-pose geometry, so the
    // skinned deformation is untouched), and a pashmina is bone-parented over the
    // shoulders. Wrapped in try/catch: a beauty pass must never break the film.
    try {
      const kurtaMat = forge.cloth(1.7, 1.7, [236, 230, 217], [221, 215, 201]);
      kurtaMat.color.set(PAL_ELDER.kurta); kurtaMat.side = THREE.DoubleSide; kurtaMat.normalScale.set(0.10, 0.10);
      const shalwarMat = forge.cloth(1.6, 1.6, [219, 212, 196], [203, 197, 182]);
      shalwarMat.color.set(PAL_ELDER.shalwar); shalwarMat.side = THREE.DoubleSide; shalwarMat.normalScale.set(0.10, 0.10);
      const sadriMat = forge.cloth(1.9, 1.9, [78, 60, 42], [50, 38, 27]);
      sadriMat.color.set(PAL_ELDER.sadri); sadriMat.side = THREE.DoubleSide; sadriMat.normalScale.set(0.10, 0.10);
      const brassMat = forge.brass(1.4, 1.4); brassMat.color.set(PAL_ELDER.buttons);

      // NOTE (kept from the trial): bind-pose fold displacement and a bone-parented
      // chadar were both tried on this shell. On a Ready Player Me torso there are not
      // enough vertices for creases - they facet into corduroy - and a rigid drape
      // floats off the chest. The honest look is real cloth SHADING at garment scale,
      // so the weave stays and the geometry displacement goes.
      m.Actor_SherwaniCoat.material = kurtaMat;
      if (m.Actor_Shirt) m.Actor_Shirt.material = kurtaMat;
      if (m.Actor_Trousers) m.Actor_Trousers.material = shalwarMat;
      if (m.Actor_Waistcoat) m.Actor_Waistcoat.material = sadriMat;
      if (m.Actor_Buttons) m.Actor_Buttons.material = brassMat;
      // head / hands / hair / beard keep their PAINTED atlas material - swapping the
      // material wipes the face texture and leaves a flat tan mask (seen in -n13/-n14).
      // Only the response is nudged: matte skin, warm bounce, no plastic highlight.
      for (const [mesh, rough] of [[m.Actor_Head, 0.62], [m.Actor_Hands, 0.60], [m.Actor_Hair, 0.9], [m.Wolf3D_Beard, 0.88]]) {
        if (!mesh || !mesh.material) continue;
        mesh.material.roughness = Math.max(mesh.material.roughness ?? 0.5, rough);
        mesh.material.metalness = 0.0;
        mesh.material.envMapIntensity = 0.5;
        if (mesh === m.Wolf3D_Beard || mesh === m.Actor_Hair) {
          if (mesh.material.color) mesh.material.color.multiplyScalar(mesh === m.Actor_Hair ? 0.62 : 0.74);
        }
        mesh.material.needsUpdate = true;
      }

    } catch (err) {
      console.warn('[stick-paradox] cast beauty pass skipped:', err.message);
    }

    // The GLB cast already arrives skinned-dressed (kurta shell, Sadri, Karakuli topi, beard).
    // NOTE: attachSkinnedCulturalGarments finds no bodyMesh in this cast (it needs a >3k-vert
    // SkinnedMesh) and would return {} — calling it also clobbers cast.garments, so we use the
    // loader's own garment set and only re-colour it. (A bone-parented pashmina drape was
    // tried and reverted - see the NOTE in the material block above.)
    if (elder.garments.headCapMesh) elder.garments.headCapMesh.visible = true; // Karakuli topi

    elder.rig.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  }
  scene.add(elder.rig);

  /* ---- DOCTOR: clinical white coat over charcoal shalwar, clean-shaven ---- */
  const doctor = await loadV15PrestigeDesiActor(CAST_URL, 'elder', { heightM: 1.74, withShawl: false });
  {
    const m = doctor.actor.meshes;
    paint(m.Actor_SherwaniCoat, PAL_DOCTOR.kurta, 0.62, 0.04);   // crisp coat, slight sheen
    paint(m.Actor_Shirt, '#dfe3e6', 0.70);
    paint(m.Actor_Trousers, PAL_DOCTOR.shalwar, 0.80);
    if (m.Actor_Waistcoat) m.Actor_Waistcoat.visible = false;
    if (m.Actor_Buttons) m.Actor_Buttons.visible = false;
    if (doctor.garments.beardMesh) doctor.garments.beardMesh.visible = false;
    paint(m.Actor_Head, PAL_DOCTOR.skin, 0.55);
    doctor.rig.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  }
  doctor.rig.visible = false;
  clinic.add(doctor.rig);

  // gauze bandage strip — shown only on the S09 bandage-lift beat (world-space, head-followed)
  const bandage = new THREE.Mesh(new THREE.PlaneGeometry(0.245, 0.062, 14, 1),
    new THREE.MeshStandardMaterial({ map: clothTex('#e9e6dd', '#c9c5b8'), color: '#f2efe6', roughness: 0.95, side: THREE.DoubleSide }));
  {
    const bp = bandage.geometry.attributes.position;
    for (let v = 0; v < bp.count; v++) bp.setZ(v, -Math.abs(bp.getX(v)) * 0.30); // wrap around the skull
    bp.needsUpdate = true; bandage.geometry.computeVertexNormals();
  }
  bandage.name = 'bandage_strip'; bandage.visible = false;
  scene.add(bandage);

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
  const N = 150, pos = new Float32Array(N * 3);
  // dust lives in the light, not everywhere. Sampled from a GAUSSIAN around the shaft
  // axis (three dice, not a box) so it fades out instead of ending in a hard triangle -
  // a box-sampled column rendered as a visible wedge of additive dots.
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 0.82;
  let w = 0;
  while (w < N) {
    const band = rnd();                                       // 0 at the arch, 1 at the man
    const along = -11.6 + band * 10.8;
    const spread = 0.55 + band * 1.35;
    const lx = gauss(), ly = gauss(), lz = gauss();
    if (Math.hypot(lx, ly) > 1.55) continue;                   // thin the tails out
    pos[w * 3] = -1.0 + band * 0.7 + lx * spread * 1.15;
    pos[w * 3 + 1] = 0.14 + (1.15 + band * 2.3) * (0.5 + ly * 0.5) + spread * 0.2;
    pos[w * 3 + 2] = along + lz * spread * 0.9;
    w++;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: tex.softDot, size: 0.0062, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.22 }));
  scene.add(motes);

  // ---- god-ray cones (street sun)
  const rayMat = new THREE.MeshBasicMaterial({ color: '#ffd98e', transparent: true, opacity: 0.03, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  // A cone reads as a hard-edged wedge over the sky. The honest version is a SHEET of
  // haze with a radial falloff on all four sides, so it dissolves into the air instead
  // of drawing a triangle across the frame.
  const hazeMat = rayMat.clone();
  hazeMat.map = tex.softDot; hazeMat.opacity = 0.055;
  const ray1 = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 8.6), hazeMat);
  ray1.position.set(-1.55, 2.15, -6.6); ray1.rotation.set(-0.10, 0.52, 0.62);
  ray1.userData.noShadow = true; street.add(ray1);

  // ---- sun disc
  // pure white clipped to a hard pancake under ACES at exposure 0.955; a warm disc keeps
  // the highlight rolloff instead
  const sun = new THREE.Mesh(new THREE.CircleGeometry(0.58, 40), new THREE.MeshBasicMaterial({ color: '#ffe9c0', fog: false }));
  sun.position.set(-0.55, 1.18, -13.62); street.add(sun);

  shadowify(scene);

  scene.add(street); scene.add(clinic); scene.add(workshop);

  // ---------- per-shot staging ----------
  const elderAO = aoDecal(tex.aoBlob, 0, 0, 1.12, 0.78, 0.009, 0.86); street.add(elderAO);
  const caneAO = aoDecal(tex.aoBlob, 0, 0, 0.42, 0.42, 0.011, 0.7); street.add(caneAO);
  // the bin is on the same ground plane with no feet and no cavity — without a contact
  // shadow it floats. One decal under the body, one under the dropped lid.
  const binAO = aoDecal(tex.aoBlob, 0.60, -1.32, 0.86, 0.78, 0.012, 0.8); street.add(binAO);
  const lidAO = aoDecal(tex.aoBlob, 0.62, -1.29, 0.58, 0.54, 0.013, 0.62); street.add(lidAO);

  const puddleRef = typeof puddleMesh !== 'undefined' ? puddleMesh : null;
  const sets = { street, clinic, workshop };
  /* ---- grade: saturation authored on the material, cached once, lerped per shot ---- */
  const _satCache = new Map();
  function applyGrade(k, tint) {
    scene.traverse((o) => {
      if (!o.isMesh && !o.isPoints) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (!m || !m.color) continue;
        if (!_satCache.has(m)) _satCache.set(m, m.color.clone());
        const base = _satCache.get(m);
        const l = 0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b;
        m.color.setRGB(
          (l + (base.r - l) * k) * tint[0],
          (l + (base.g - l) * k) * tint[1],
          (l + (base.b - l) * k) * tint[2]);
      }
    });
    if (scene.fog) {
      if (!_satCache.has(scene.fog)) _satCache.set(scene.fog, scene.fog.color.clone());
      const fb = _satCache.get(scene.fog);
      const fl = 0.2126 * fb.r + 0.7152 * fb.g + 0.0722 * fb.b;
      scene.fog.color.setRGB((fl + (fb.r - fl) * k) * tint[0], (fl + (fb.g - fl) * k) * tint[1], (fl + (fb.b - fl) * k) * tint[2]);
    }
  }

  /* ------------------------------------------------------------------
     Per-shot staging — V15 SDK inverse kinematics (NO hand-keyed primitives)
     Every pose goes through poseCharacterStandingIK / poseCharacterSeatedIK and
     is then audited with auditActorBiomechanicsWorld; the render harness fails
     the shot on any biomechanics violation.
     ------------------------------------------------------------------ */
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const shotAudit = {};

  const setCane = (pos, rot) => { cane.position.set(pos.x, pos.y, pos.z); cane.rotation.set(rot.x, rot.y, rot.z, 'XYZ'); cane.updateMatrixWorld(true); };
  const caneGripWorld = () => cane.localToWorld(V3(0, 0.80, 0)); // crook height in cane-local space
  // plant the cane where a hand can actually reach it: forward+right of the hips
  const plant = (p, yaw, lat = 0.26, fw = 0.32) => V3(
    p.x + Math.sin(yaw) * fw + Math.cos(yaw) * lat, 0, p.z + Math.cos(yaw) * fw - Math.sin(yaw) * lat);
  const boneWorld = (cast, bone) => cast.actor.bones[bone].getWorldPosition(new THREE.Vector3());

  function poseCast(cast, mode, o) {
    const common = {
      floorY: 0, timeSec: o.t ?? poseTime, spineLean: o.lean ?? 0.10, breathAmp: o.breath ?? 0.018,
      fingerCurl: o.curl ?? 0.45, leftHandWorld: o.lh || null, rightHandWorld: o.rh || null,
      gazeTargetWorld: o.gaze || null, allowCrossedArms: false,
    };
    if (mode === 'seated') {
      poseCharacterSeatedIK(cast, Object.assign({}, common, {
        seatPosWorld: o.pos, facingYaw: o.yaw, seatHeightY: o.seatY ?? 0.45, seatFrontOffset: o.front ?? 0.40,
      }));
    } else {
      poseCharacterStandingIK(cast, Object.assign({}, common, {
        standPosWorld: o.pos, facingYaw: o.yaw, walkPhase: o.walk ?? null, strideLength: o.stride ?? 0.22,
        claspedHands: !!o.clasp,
      }));
    }
    cast.rig.updateMatrixWorld(true);
    cast.rig.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
    return auditActorBiomechanicsWorld(cast, mode, 0);
  }

  // ---- per-frame temporal driver: every IK pose breathes at `poseTime`, so a still
  // (poseTime 0) and frame 1379 of the film share the identical solver path.
  let poseTime = 0;
  let handOverride = null;

  // Colour IS the story: B1-B3 are graded near-monochrome cold, sight arrives warm at S09.
  const COOL = [0.965, 0.985, 1.045], WARM = [1.055, 1.0, 0.935];
  const GRADE = {
    S01: [0.58, COOL], S02: [0.55, COOL], S03: [0.60, COOL], S04: [0.60, COOL], S05: [0.62, COOL],
    S06: [0.54, COOL], S07: [0.62, COOL], S08: [0.52, COOL],
    S09: [0.66, WARM], S10: [1.0, WARM], S11: [1.0, WARM], S12: [1.0, WARM],
    S13: [0.82, WARM], S14: [1.0, WARM], S15: [1.0, WARM], S16: [1.0, WARM],
  };

  function placeShot(shotId, tSec = 0) {
    poseTime = tSec;
    const A = {};
    for (const s of Object.values(sets)) s.visible = false;
    cane.visible = true; dustbin.visible = false; bandage.visible = false;
    elder.rig.visible = true; doctor.rig.visible = false;
    const tr0 = clinic.getObjectByName('preopTrolley'); if (tr0) tr0.visible = false;
    wheelchair.position.set(-1.18, 0, -0.78); wheelchair.rotation.y = 0.62;
    const put = (set) => { sets[set].visible = true; };
    // blind gaze: unfocused, fixed far point — NEVER converging on near objects (B1-B2)
    const VOID = V3(-6.0, 2.6, -10.0);

    switch (shotId) {
      case 'S01': { // Frame-0 tableau: the mohalla, the cane, a man who has never seen it
        put('street');
        const p = V3(-0.25, 0, 0.10), yaw = 0.72;
        setCane(plant(p, yaw), V3(0.06, yaw * 0.2, -0.05));
        A.elder = poseCast(elder, 'standing', { pos: p, yaw, rh: caneGripWorld(), lean: 0.20, gaze: VOID });
        break;
      }
      case 'S02': { // ECU: brass ferrule kissing stone — the film's first sound made visible
        put('street');
        const p = V3(0.0, 0, -0.35), yaw = 0.35;
        setCane(V3(-0.02, 0, -0.02), V3(0.03, 0.2, -0.02));
        A.elder = poseCast(elder, 'standing', { pos: p, yaw, rh: caneGripWorld(), lean: 0.22, gaze: VOID });
        break;
      }
      case 'S03': { // CU: both hands on the crook — forty years of grip worn into the leather
        put('street');
        const p = V3(0, 0, -0.30), yaw = 0.30;
        setCane(V3(0.05, 0.02, 0.0), V3(0.04, 0.15, 0.03));
        const g = caneGripWorld();
        A.elder = poseCast(elder, 'standing', {
          pos: p, yaw, rh: g.clone().add(V3(0.05, -0.02, 0.02)), lh: g.clone().add(V3(-0.13, -0.05, -0.02)),
          lean: 0.26, curl: 0.86, gaze: VOID,
        });
        break;
      }
      case 'S04': { // MS tracking: the habit loop — cane, step, cane, step
        put('street');
        const p = V3(0.15, 0, 0.35), yaw = 0.55;
        setCane(plant(p, yaw, 0.24, 0.44), V3(0.10, 0.2, -0.10));
        A.elder = poseCast(elder, 'standing', { pos: p, yaw, walk: 1.15, stride: 0.26, rh: caneGripWorld(), lean: 0.16, gaze: VOID });
        break;
      }
      case 'S05': { // MCU: rain-slick puddle reads the cane before he does
        put('street');
        const p = V3(-0.10, 0, -0.35), yaw = 0.30;
        setCane(plant(p, yaw, 0.28, 0.40), V3(0.14, 0.15, -0.12));
        A.elder = poseCast(elder, 'standing', { pos: p, yaw, walk: 2.45, stride: 0.24, rh: caneGripWorld(), lean: 0.18, gaze: VOID });
        break;
      }
      case 'S06': { // clinic MS: the diagnosis, over the doctor's shoulder
        put('clinic'); doctor.rig.visible = true;
        A.elder = poseCast(elder, 'seated', { pos: V3(0.05, 0, -1.95), yaw: 0.10, seatY: 0.45, lean: 0.12, gaze: VOID });
        A.doctor = poseCast(doctor, 'seated', {
          pos: V3(0.62, 0, -0.70), yaw: Math.PI + 0.30, seatY: 0.45, lean: 0.16,
          lh: V3(-0.02, 0.80, -1.28), gaze: V3(0.05, 1.10, -1.95),
        });
        setCane(V3(0.58, 0.02, -1.30), V3(-Math.PI / 2 + 0.14, 0.4, 0));
        break;
      }
      case 'S07': { // CU: "you will see" — a face that has never been shown a face
        put('clinic');
        A.elder = poseCast(elder, 'seated', { pos: V3(0.0, 0, -0.05), yaw: 0.10, seatY: 0.45, lean: 0.10, gaze: V3(0.30, 1.30, 1.60) });
        setCane(V3(0.58, 0.02, -0.06), V3(-Math.PI / 2 + 0.14, 0.4, 0));
        break;
      }
      case 'S08': { // MS high angle: pre-op bay, gurney waiting, cane left standing
        put('clinic');
        const tr = clinic.getObjectByName('preopTrolley'); if (tr) { tr.visible = true; tr.position.set(1.05, 0, -1.05); tr.rotation.y = Math.PI / 2 + 0.1; }
        A.elder = poseCast(elder, 'seated', { pos: V3(0.05, 0, -1.95), yaw: 0.42, seatY: 0.45, lean: 0.08, gaze: VOID, clasp: true });
        setCane(V3(0.74, 0.02, -1.34), V3(-0.10, 0.2, -0.06));
        break;
      }
      case 'S09': { // THE DETONATION: bandage lifted off the eyes at the centre of the frame
        put('clinic');
        poseCast(elder, 'seated', { pos: V3(0.02, 0, -0.10), yaw: -0.06, seatY: 0.45, lean: 0.06 }); // pass 1: locate the head
        const h = boneWorld(elder, 'Head');
        A.elder = poseCast(elder, 'seated', {
          pos: V3(0.02, 0, -0.10), yaw: -0.06, seatY: 0.45, lean: 0.06, curl: 0.25,
          rh: h.clone().add(V3(0.115, 0.015, 0.095)), lh: h.clone().add(V3(-0.115, 0.015, 0.095)),
          gaze: V3(0.2, 1.25, 1.8),
        });
        const h2 = boneWorld(elder, 'Head');
        bandage.visible = true; bandage.position.copy(h2).add(V3(0.012, 0.112, 0.086)); bandage.rotation.set(-0.10, 0.12, 0.30);
        setCane(V3(0.58, 0.02, -0.08), V3(-Math.PI / 2 + 0.14, 0.4, 0));
        break;
      }
      case 'S10': { // the bin enters frame exactly where new eyes land
        put('street');
        const p = V3(0, 0, -0.30), yaw = 0.10;
        setCane(plant(p, yaw), V3(0.05, 0.2, -0.04));
        A.elder = poseCast(elder, 'standing', { pos: p, yaw, rh: caneGripWorld().add(V3(0.0, 0.07, 0.0)), lean: 0.10, curl: 0.15, gaze: V3(0.82, 0.55, -0.62) });
        dustbin.position.set(0.82, 0, -0.62); dustbin.visible = true;
        break;
      }
      case 'S11': { // THE THROW: a lifetime of trust released in one arcing clang
        put('street');
        const p = V3(-0.32, 0, 0.35), yaw = 0.30;
        // The follow-through is frame-driven: the page feeds the releasing hand target so the
        // arm keeps its weight after the cane leaves it instead of freezing mid-throw.
        A.elder = poseCast(elder, 'standing', { pos: p, yaw, rh: handOverride || V3(0.42, 1.98, 0.86), lean: -0.12, curl: 0.05, gaze: V3(1.08, 0.5, 0.02) });
        setCane(V3(0.82, 1.78, 0.9), V3(0.72, 0.25, 0.98)); // detached, mid-arc
        dustbin.position.set(1.08, 0, 0.02); dustbin.visible = true;
        break;
      }
      case 'S12': { // the body betrays the memory: the hand searches for a grip that is gone
        put('street');
        const p = V3(0, 0, -0.30), yaw = 0.45;
        A.elder = poseCast(elder, 'standing', { pos: p, yaw, rh: V3(0.16, 1.28, 0.10), lean: 0.14, curl: 0.04, gaze: V3(0.45, 1.20, 1.4) });
        cane.visible = false; dustbin.visible = false;
        break;
      }
      case 'S13': { // flash tetrad: charpoy, bicycle, crutch, phone — four lifelines, now artifacts
        put('workshop'); elder.rig.visible = false; cane.visible = false; dustbin.visible = false;
        break;
      }
      case 'S14': { // upright, unassisted, chin to the light
        put('street');
        A.elder = poseCast(elder, 'standing', { pos: V3(0.1, 0, 0.30), yaw: 0.0, lean: 0.0, gazed: true, gaze: V3(0.2, 3.4, -4.0), clasp: true });
        cane.visible = false; dustbin.visible = false;
        break;
      }
      case 'S15': { // walking out of the mohalla with nothing in his hand
        put('street');
        A.elder = poseCast(elder, 'standing', { pos: V3(0, 0, 0.2), yaw: 0.12, walk: 0.80, stride: 0.28, lean: 0.04, gaze: V3(0.0, 1.6, -6.0) });
        cane.visible = false; dustbin.visible = false;
        break;
      }
      case 'S16': { // B7 the loop closes ON Frame 0: the same tableau, one breath changed
        // Everything S01 owns is reproduced exactly - position, yaw, grip, the planted cane, the empty
        // street props, the grade - and only ONE thing differs: he is looking, not groping. The drum he
        // threw the stick into stays off-frame (Frame 0 has no drum), so the seam is quiet in the lower
        // third too, where the forensic ROI band does not look. It was never about the stick, and the
        // stick is back in his hand: the loop is the argument.
        put('street');
        const p = V3(-0.25, 0, 0.10), yaw = 0.72;                       // the S01 tableau, exactly
        setCane(plant(p, yaw), V3(0.06, yaw * 0.2, -0.05));             // where the stick always was
        const grip = caneGripWorld();                                    // the grip his hand remembers
        A.elder = poseCast(elder, 'standing', {
          pos: p, yaw, rh: grip, lean: 0.20, curl: 0.10,
          gaze: V3(-6.0, 2.15, -10.0),                                   // same azimuth as the blind VOID gaze, 0.45 m lower: focus, not drift
        });
        break;
      }
      default: put('street');
    }
    // contact AO follows the posed cast, never a guess
    elderAO.position.set(elder.rig.position.x, 0.010, elder.rig.position.z);
    elderAO.visible = elder.rig.visible;
    caneAO.position.set(cane.position.x, 0.011, cane.position.z);
    binAO.position.set(dustbin.position.x, 0.011, dustbin.position.z);
    caneAO.visible = cane.visible;
    binAO.visible = dustbin.visible;
    if (puddleRef) puddleRef.visible = (shotId === 'S05');

    const [gk, gt] = GRADE[shotId] ?? [1.0, WARM];
    applyGrade(gk, gt);

    const violations = [];
    for (const [who, rep] of Object.entries(A)) if (rep && !rep.ok) for (const v of rep.violations) violations.push(`${shotId} ${who}: ${v}`);
    shotAudit.current = { shotId, perActor: A, violations };
    shotAudit[shotId] = shotAudit.current;
    return shotAudit.current;
  }

  return {
    scene, camera, sets, elder, doctor, cane, dustbin, bandage, motes,
    placeShot, getShotAudit: () => shotAudit.current,
    // frame-driver API (used by the film renderer; the stills pipeline ignores it)
    GRADE, COOL, WARM,
    setGrade: (k, tint) => applyGrade(k, tint),
    setRightHandOverride: (v) => { handOverride = v; },
    boneWorld: (cast, bone) => boneWorld(cast, bone),
    caneGripWorld: () => caneGripWorld(),
    poseTime: () => poseTime,
    forge, skyTexture: () => forge.skyTexture(),
  };
}
