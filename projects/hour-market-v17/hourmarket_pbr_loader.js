// V17 'THE HOUR MARKET' — PBR loader + procedural retail material maps.
// Written for this production: loads the six bespoke V17 .glb sets and applies
// per-material overrides, plus canvas-generated linoleum / brushed-steel / receipt
// paper maps. No V15/V16 loader code is imported.
import * as THREE from 'three';

const _loaderPromises = new Map();

function getGltfLoader() {
  return import('three/examples/jsm/loaders/GLTFLoader.js').then((m) => new m.GLTFLoader());
}

export async function loadHourMarketGlb(url, overrides = {}) {
  if (!_loaderPromises.has(url)) {
    _loaderPromises.set(url, getGltfLoader().then((loader) => loader.loadAsync(url)));
  }
  const gltf = await _loaderPromises.get(url);
  const root = gltf.scene.clone(true);

  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    const src = o.material;
    const list = Array.isArray(src) ? src : [src];
    const next = list.map((m) => {
      const ov = overrides[m.name] || {};
      const mat = new THREE.MeshPhysicalMaterial({
        name: m.name,
        color: ov.color !== undefined ? new THREE.Color(ov.color) : (m.color ? m.color.clone() : new THREE.Color('#9aa3a0')),
        metalness: ov.metalness !== undefined ? ov.metalness : (m.metalness !== undefined ? m.metalness : 0.1),
        roughness: ov.roughness !== undefined ? ov.roughness : (m.roughness !== undefined ? m.roughness : 0.6),
        vertexColors: !!m.vertexColors,
        clearcoat: ov.clearcoat !== undefined ? ov.clearcoat : 0.0,
        clearcoatRoughness: ov.clearcoatRoughness !== undefined ? ov.clearcoatRoughness : 0.35,
        transmission: 0.0,
        side: ov.side !== undefined ? ov.side : THREE.FrontSide,
        transparent: !!ov.transparent,
        opacity: ov.opacity !== undefined ? ov.opacity : 1.0,
      });
      if (m.map) {
        mat.map = m.map;
        mat.map.colorSpace = THREE.SRGBColorSpace;
      }
      if (ov.normalMap) { mat.normalMap = ov.normalMap; mat.normalScale = new THREE.Vector2(ov.normalScale ?? 1, ov.normalScale ?? 1); }
      else if (m.normalMap) mat.normalMap = m.normalMap;
      if (ov.roughnessMap) mat.roughnessMap = ov.roughnessMap;
      else if (m.roughnessMap) mat.roughnessMap = m.roughnessMap;
      if (ov.emissive) {
        mat.emissive = new THREE.Color(ov.emissive);
        mat.emissiveIntensity = ov.emissiveIntensity ?? 1.0;
      }
      mat.needsUpdate = true;
      return mat;
    });
    o.material = Array.isArray(src) ? next : next[0];
  });

  const byName = {};
  root.traverse((o) => {
    if (o.name) byName[o.name] = o;
  });

  return { scene: root, byName };
}

export function findNodeByName(root, name) {
  let hit = null;
  root.traverse((o) => {
    if (!hit && o.name === name) hit = o;
  });
  return hit;
}

function canvas2d(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return { c, ctx: c.getContext('2d') };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Grey-green linoleum with scuff streaks and dried mop residue. */
export function buildLinoScuffMaps(size = 512) {
  const { c, ctx } = canvas2d(size);
  ctx.fillStyle = '#b8bdb2';
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(17017);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const w = 1 + rnd() * 3;
    const h = 8 + rnd() * 90;
    ctx.fillStyle = `rgba(${70 + rnd() * 60 | 0},${74 + rnd() * 60 | 0},${70 + rnd() * 50 | 0},${0.02 + rnd() * 0.07})`;
    ctx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${0.02 + rnd() * 0.05})`;
    ctx.lineWidth = 1 + rnd() * 2;
    ctx.beginPath();
    ctx.arc(rnd() * size, rnd() * size, 30 + rnd() * 200, rnd() * 6.28, rnd() * 6.28);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 26);
  map.colorSpace = THREE.SRGBColorSpace;

  const rm = canvas2d(size);
  rm.ctx.fillStyle = '#a8a8a8';
  rm.ctx.fillRect(0, 0, size, size);
  const rnd2 = mulberry32(90210);
  for (let i = 0; i < 1400; i++) {
    rm.ctx.fillStyle = `rgba(${120 + rnd2() * 90 | 0},${120 + rnd2() * 90 | 0},${120 + rnd2() * 90 | 0},0.10)`;
    rm.ctx.fillRect(rnd2() * size, rnd2() * size, 2 + rnd2() * 26, 1 + rnd2() * 2);
  }
  const roughnessMap = new THREE.CanvasTexture(rm.c);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 26);

  return { map, roughnessMap };
}

/** Fine anisotropic brush streaks for the checkout steel. */
export function buildBrushedSteelNormal(size = 256) {
  const { c, ctx } = canvas2d(size);
  ctx.fillStyle = '#8080ff';
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(4242);
  for (let i = 0; i < 3000; i++) {
    const y = rnd() * size;
    const shade = 120 + rnd() * 70;
    ctx.strokeStyle = `rgba(${shade | 0},${shade | 0},255,0.20)`;
    ctx.lineWidth = 0.6 + rnd();
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (rnd() - 0.5) * 1.6);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

/** Thermal receipt paper: faint dot-matrix print rows. */
export function buildReceiptPrintMap(size = 512) {
  const { c, ctx } = canvas2d(size);
  ctx.fillStyle = '#efece4';
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(555);
  ctx.fillStyle = 'rgba(30,34,38,0.55)';
  for (let row = 0; row < 44; row++) {
    const y = 10 + row * 11;
    let x = 14;
    while (x < size - 20) {
      const w = 4 + rnd() * 26;
      ctx.fillRect(x, y, w, 2);
      x += w + 5 + rnd() * 14;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Diegetic shelf price tag: "4 HOURS / $0.00 / FREE". */
export function buildPriceTagTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#C8FF1E';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = 'rgba(12,16,10,0.92)';
  ctx.textAlign = 'left';
  ctx.font = '800 46px "Montserrat", sans-serif';
  ctx.fillText('SCROLL PACK', 26, 58);
  ctx.font = '800 108px "Bebas Neue", Impact, sans-serif';
  ctx.fillText('4 HOURS', 24, 156);
  ctx.font = '800 74px "Bebas Neue", Impact, sans-serif';
  ctx.fillText('$0.00', 24, 232);
  ctx.font = '800 40px "Montserrat", sans-serif';
  ctx.fillStyle = 'rgba(12,16,10,0.75)';
  ctx.fillText('FREE', 300, 232);
  ctx.strokeStyle = 'rgba(12,16,10,0.85)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 240);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
