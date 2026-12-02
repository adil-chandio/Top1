import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { buildNormalFromCanvas, mulberry32 } from '/tools/monarch-v6-imax-sdk/core/pbr_shadow_sdk.js';

/**
 * V15.0 Prestige PBR `.glb` & 240 Hz Physics Loader for:
 * 'Log Kya Kahenge — The Amphitheater of 1,000 Eyes' (`W20_STARK_CHIAROSCURO_VOID_SPOTLIGHT`)
 * Enforces `transmission = 0` everywhere per SwiftShader V15.0 Law.
 */

let _sharedDracoLoader = null;
export function getSharedGltfLoader() {
  const loader = new GLTFLoader();
  if (!_sharedDracoLoader) {
    _sharedDracoLoader = new DRACOLoader();
    _sharedDracoLoader.setDecoderPath('/tools/monarch-v6-imax-sdk/draco/');
  }
  loader.setDRACOLoader(_sharedDracoLoader);
  return loader;
}

export function buildObsidianMarbleMaps() {
  const S = 512;
  const cH = document.createElement('canvas');
  cH.width = S;
  cH.height = S;
  const ctxH = cH.getContext('2d');

  const cR = document.createElement('canvas');
  cR.width = S;
  cR.height = S;
  const ctxR = cR.getContext('2d');

  const rnd = mulberry32(2026);
  ctxH.fillStyle = '#787878';
  ctxH.fillRect(0, 0, S, S);
  ctxR.fillStyle = '#525252';
  ctxR.fillRect(0, 0, S, S);

  // Subtle Italian Nero Marquina / gold-ivory marble veins
  for (let v = 0; v < 26; v++) {
    ctxH.strokeStyle = v % 3 === 0 ? 'rgba(215,215,215,0.42)' : 'rgba(42,42,42,0.38)';
    ctxH.lineWidth = 1.0 + rnd() * 2.4;
    ctxH.beginPath();
    let x = rnd() * S;
    let y = 0;
    ctxH.moveTo(x, y);
    for (let s = 1; s <= 12; s++) {
      x += (rnd() - 0.5) * 68;
      y = (s / 12) * S;
      ctxH.lineTo(x, y);
    }
    ctxH.stroke();
  }

  // Polished vs honed stone variation
  for (let p = 0; p < 16; p++) {
    const px = rnd() * S;
    const py = rnd() * S;
    const pr = 36 + rnd() * 75;
    const grad = ctxR.createRadialGradient(px, py, 2, px, py, pr);
    grad.addColorStop(0.0, 'rgba(24,24,24,0.85)');
    grad.addColorStop(1.0, 'rgba(92,92,92,0.0)');
    ctxR.fillStyle = grad;
    ctxR.beginPath();
    ctxR.arc(px, py, pr, 0, Math.PI * 2);
    ctxR.fill();
  }

  const normalMap = buildNormalFromCanvas(cH, 1.45, S);
  normalMap.repeat.set(4, 4);
  const roughnessMap = new THREE.CanvasTexture(cR);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);
  return { normalMap, roughnessMap };
}

export function buildWetSlateMaps() {
  const S = 512;
  const cH = document.createElement('canvas');
  cH.width = S;
  cH.height = S;
  const ctxH = cH.getContext('2d');

  const cR = document.createElement('canvas');
  cR.width = S;
  cR.height = S;
  const ctxR = cR.getContext('2d');

  const rnd = mulberry32(8812);
  ctxH.fillStyle = '#727272';
  ctxH.fillRect(0, 0, S, S);
  ctxR.fillStyle = '#747474';
  ctxR.fillRect(0, 0, S, S);

  const N = 8;
  const step = S / N;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const lum = Math.round(138 + (rnd() - 0.5) * 26);
      ctxH.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctxH.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
    }
  }
  for (let p = 0; p < 22; p++) {
    const px = rnd() * S;
    const py = rnd() * S;
    const pr = 28 + rnd() * 68;
    const grad = ctxR.createRadialGradient(px, py, 2, px, py, pr);
    grad.addColorStop(0.0, 'rgba(12,12,12,0.94)');
    grad.addColorStop(0.68, 'rgba(26,26,26,0.78)');
    grad.addColorStop(1.0, 'rgba(110,110,110,0.0)');
    ctxR.fillStyle = grad;
    ctxR.beginPath();
    ctxR.arc(px, py, pr, 0, Math.PI * 2);
    ctxR.fill();
  }

  const normalMap = buildNormalFromCanvas(cH, 1.65, S);
  normalMap.repeat.set(4, 4);
  const roughnessMap = new THREE.CanvasTexture(cR);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);
  return { normalMap, roughnessMap };
}

export function buildWalnutNormal() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const rnd = mulberry32(4109);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    const v = Math.round(120 + 22 * Math.sin(y * 0.24 + rnd() * 0.5) + (rnd() - 0.5) * 14);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, S, 1);
  }
  const tex = buildNormalFromCanvas(c, 1.3, S);
  tex.repeat.set(3, 3);
  return tex;
}

export function buildWovenFabricNormal() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? '#a4a4a4' : '#686868';
    ctx.fillRect(0, y, S, 2);
  }
  for (let x = 0; x < S; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? '#9c9c9c' : '#6e6e6e';
    ctx.fillRect(x, 0, 2, S);
  }
  const tex = buildNormalFromCanvas(c, 0.85, S);
  tex.repeat.set(28, 28);
  return tex;
}

export async function loadAmphitheaterGlb(url, matOverrides = {}) {
  const loader = getSharedGltfLoader();
  const gltf = await loader.loadAsync(url);
  const byName = {};

  gltf.scene.traverse((obj) => {
    if (obj.name) byName[obj.name] = obj;
    if (obj.isMesh) {
      const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const baseCol = srcMat && srcMat.color ? srcMat.color.clone() : new THREE.Color(0xcccccc);
      const mName = (srcMat && srcMat.name) || obj.name || '';
      const cleanMatName = mName.replace(/_\d+$/, '');
      const ov = matOverrides[mName] || matOverrides[cleanMatName] || matOverrides[obj.name] || matOverrides.default || {};

      const colAttr = obj.geometry.getAttribute('color');
      const useVertexCol = !!colAttr && ov.ignoreVertexColors !== true;
      if (useVertexCol && !obj.geometry.userData._v15AoNormalized) {
        for (let i = 0; i < colAttr.count; i++) {
          colAttr.setXYZ(
            i,
            THREE.MathUtils.lerp(1.0, colAttr.getX(i), 0.48),
            THREE.MathUtils.lerp(1.0, colAttr.getY(i), 0.48),
            THREE.MathUtils.lerp(1.0, colAttr.getZ(i), 0.48)
          );
        }
        colAttr.needsUpdate = true;
        obj.geometry.userData._v15AoNormalized = true;
      }

      const pbrMat = new THREE.MeshPhysicalMaterial({
        name: cleanMatName || mName,
        color: ov.color ? new THREE.Color(ov.color) : baseCol,
        roughness: ov.roughness ?? (srcMat && srcMat.roughness !== undefined ? srcMat.roughness : 0.48),
        metalness: ov.metalness ?? (srcMat && srcMat.metalness !== undefined ? srcMat.metalness : 0.08),
        normalMap: ov.normalMap || null,
        normalScale: new THREE.Vector2(ov.normalScale ?? 0.55, ov.normalScale ?? 0.55),
        roughnessMap: ov.roughnessMap || null,
        clearcoat: ov.clearcoat ?? 0.0,
        clearcoatRoughness: ov.clearcoatRoughness ?? 0.22,
        sheen: ov.sheen ?? 0.0,
        sheenRoughness: ov.sheenRoughness ?? 0.55,
        sheenColor: ov.sheenColor ? new THREE.Color(ov.sheenColor) : new THREE.Color(0x000000),
        emissive: ov.emissive ? new THREE.Color(ov.emissive) : new THREE.Color(0x000000),
        emissiveIntensity: ov.emissiveIntensity ?? 1.0,
        transparent: ov.transparent ?? false,
        opacity: ov.opacity ?? 1.0,
        depthWrite: ov.depthWrite ?? !(ov.transparent ?? false),
        transmission: 0.0, // Strict V15.0 SwiftShader Law!
        vertexColors: useVertexCol,
        side: ov.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
        envMapIntensity: ov.envMapIntensity ?? 0.55,
      });

      obj.material = pbrMat;
      obj.castShadow = ov.castShadow !== false && !(ov.transparent ?? false);
      obj.receiveShadow = ov.receiveShadow !== false;
    }
  });

  return { scene: gltf.scene, byName };
}

export async function loadRawPbrGlb(url, { castShadow = true, receiveShadow = true } = {}) {
  const loader = getSharedGltfLoader();
  const gltf = await loader.loadAsync(url);
  const byName = {};
  gltf.scene.traverse((obj) => {
    if (obj.name) byName[obj.name] = obj;
    if (obj.isMesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = receiveShadow;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) {
          if ('transmission' in m) m.transmission = 0.0;
          if (m.transparent) m.depthWrite = false;
        }
      }
    }
  });
  return { scene: gltf.scene, byName };
}

export async function loadAmphitheaterPhysics(baseDir = '/projects/log-kya-kahenge-amphitheater/assets_glb') {
  const [meta, buf] = await Promise.all([
    fetch(`${baseDir}/amphitheater_physics_v15.json`).then((r) => r.json()),
    fetch(`${baseDir}/amphitheater_physics_v15.bin`).then((r) => r.arrayBuffer()),
  ]);
  const floats = new Float32Array(buf);
  return { meta, floats };
}
