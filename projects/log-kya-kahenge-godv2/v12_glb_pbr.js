import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { buildNormalFromCanvas, mulberry32 } from '/tools/monarch-v6-imax-sdk/core/pbr_shadow_sdk.js';

/**
 * V15.0 Prestige Linear-HDR `.glb` PBR Loader, Procedural Architectural Normal/Roughness Maps
 * & 240 Hz Physics Bake Loader (`projects/log-kya-kahenge-godv2/v12_glb_pbr.js`).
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

export function buildTerracottaBrickNormal() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const rnd = mulberry32(2201);
  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, S, S);

  const rows = 10;
  const cols = 5;
  const rh = S / rows;
  const cw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * cw + off;
      const y = r * rh;
      const lum = Math.round(148 + (rnd() - 0.5) * 42);
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
    }
  }
  for (let i = 0; i < 5500; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const v = Math.round(105 + rnd() * 85);
    ctx.fillStyle = `rgba(${v},${v},${v},0.30)`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = buildNormalFromCanvas(c, 2.4, S);
  tex.repeat.set(5, 5);
  return tex;
}

export function buildWetSlatePuddleMaps() {
  const S = 512;
  const cH = document.createElement('canvas');
  cH.width = S;
  cH.height = S;
  const ctxH = cH.getContext('2d');

  const cR = document.createElement('canvas');
  cR.width = S;
  cR.height = S;
  const ctxR = cR.getContext('2d');

  const rnd = mulberry32(7712);
  ctxH.fillStyle = '#707070';
  ctxH.fillRect(0, 0, S, S);
  ctxR.fillStyle = '#888888';
  ctxR.fillRect(0, 0, S, S);

  // Architectural courtyard stone tiles (8x8 grid)
  const N = 8;
  const step = S / N;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const lum = Math.round(142 + (rnd() - 0.5) * 28);
      ctxH.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctxH.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);

      const rough = Math.round(95 + rnd() * 65);
      ctxR.fillStyle = `rgb(${rough},${rough},${rough})`;
      ctxR.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
    }
  }
  // Smooth glossy monsoon rain puddles (low roughness = dark pixels in roughnessMap!)
  for (let p = 0; p < 18; p++) {
    const px = rnd() * S;
    const py = rnd() * S;
    const pr = 26 + rnd() * 64;
    const grad = ctxR.createRadialGradient(px, py, 2, px, py, pr);
    grad.addColorStop(0.0, 'rgba(14,14,14,0.92)');
    grad.addColorStop(0.65, 'rgba(28,28,28,0.75)');
    grad.addColorStop(1.0, 'rgba(110,110,110,0.0)');
    ctxR.fillStyle = grad;
    ctxR.beginPath();
    ctxR.arc(px, py, pr, 0, Math.PI * 2);
    ctxR.fill();
  }

  const normalMap = buildNormalFromCanvas(cH, 1.8, S);
  normalMap.repeat.set(4, 4);
  const roughnessMap = new THREE.CanvasTexture(cR);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);
  return { normalMap, roughnessMap };
}

export function buildWoodGrainNormal() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const rnd = mulberry32(3109);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    const v = Math.round(120 + 22 * Math.sin(y * 0.24 + rnd() * 0.5) + (rnd() - 0.5) * 14);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, S, 1);
  }
  const tex = buildNormalFromCanvas(c, 1.35, S);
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

/**
 * Loads a glTF 2.0 `.glb` asset and upgrades every mesh to `THREE.MeshPhysicalMaterial`
 * for true linear-HDR IBL (`PMREM`), `RectAreaLight` sheen, and `PCFSoftShadowMap` shadows!
 */
export async function loadGodV2Glb(url, matOverrides = {}) {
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

      // Soften vertex COLOR_0 AO in-place on geometry (`mix(1.0, col, 0.55)`) so cavities have rich depth without crushing PBR albedo!
      const colAttr = obj.geometry.getAttribute('color');
      const useVertexCol = !!colAttr && ov.ignoreVertexColors !== true;
      if (useVertexCol && !obj.geometry.userData._v15AoNormalized) {
        for (let i = 0; i < colAttr.count; i++) {
          colAttr.setXYZ(
            i,
            THREE.MathUtils.lerp(1.0, colAttr.getX(i), 0.52),
            THREE.MathUtils.lerp(1.0, colAttr.getY(i), 0.52),
            THREE.MathUtils.lerp(1.0, colAttr.getZ(i), 0.52)
          );
        }
        colAttr.needsUpdate = true;
        obj.geometry.userData._v15AoNormalized = true;
      }

      const srcRough = srcMat && typeof srcMat.roughness === 'number' ? srcMat.roughness : 0.68;
      const srcMetal = srcMat && typeof srcMat.metalness === 'number' ? srcMat.metalness : 0.04;
      const inferredRough = ov.roughness !== undefined
        ? ov.roughness
        : (ov.specPower !== undefined ? THREE.MathUtils.clamp(1.0 - ov.specPower * 0.95, 0.06, 0.94) : srcRough);
      const inferredMetal = ov.metalness !== undefined ? ov.metalness : srcMetal;

      const needsPhysical = (ov.clearcoat ?? 0) > 0.01 || (ov.sheen ?? 0) > 0.01 || (ov.transmission ?? 0) > 0.01 || (ov.iridescence ?? 0) > 0.01;
      const baseOpts = {
        color: ov.color !== undefined ? new THREE.Color(ov.color) : baseCol,
        map: ov.map ?? (srcMat && srcMat.map ? srcMat.map : null),
        normalMap: ov.normalMap ?? (srcMat && srcMat.normalMap ? srcMat.normalMap : null),
        normalScale: new THREE.Vector2(ov.normalScale ?? 0.65, ov.normalScale ?? 0.65),
        roughnessMap: ov.roughnessMap ?? (srcMat && srcMat.roughnessMap ? srcMat.roughnessMap : null),
        roughness: inferredRough,
        metalness: inferredMetal,
        emissive: new THREE.Color(ov.emissive ?? '#000000'),
        emissiveIntensity: ov.emissiveStrength ?? ov.emissiveIntensity ?? 0.0,
        vertexColors: useVertexCol,
        envMapIntensity: ov.envMapIntensity ?? 1.0,
      };
      const mat = needsPhysical
        ? new THREE.MeshPhysicalMaterial({
            ...baseOpts,
            sheen: ov.sheen ?? 0.0,
            sheenRoughness: ov.sheenRoughness ?? 0.52,
            sheenColor: new THREE.Color(ov.sheenColor ?? '#e2e8f0'),
            clearcoat: ov.clearcoat ?? 0.0,
            clearcoatRoughness: ov.clearcoatRoughness ?? 0.22,
            iridescence: ov.iridescence ?? 0.0,
            transmission: ov.transmission ?? 0.0,
            ior: ov.ior ?? 1.50,
          })
        : new THREE.MeshStandardMaterial(baseOpts);

      obj.material = mat;
      obj.castShadow = ov.castShadow !== undefined ? ov.castShadow : false;
      obj.receiveShadow = ov.receiveShadow !== undefined ? ov.receiveShadow : true;
    }
  });

  return { root: gltf.scene, byName };
}

export async function loadRawPbrGlb(url) {
  const loader = getSharedGltfLoader();
  const gltf = await loader.loadAsync(url);
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m && m.transmission && m.transmission > 0) {
          m.transmission = 0;
          m.transparent = true;
          m.opacity = Math.min(m.opacity ?? 0.22, 0.22);
          m.depthWrite = false;
        }
      }
    }
  });
  return gltf.scene;
}

export async function loadPhysicsBakeV12(baseDir = '/projects/log-kya-kahenge-godv2/assets_glb') {
  const [metaResp, binResp] = await Promise.all([
    fetch(`${baseDir}/physics_bake_v12.json`),
    fetch(`${baseDir}/physics_bake_v12.bin`),
  ]);
  if (!metaResp.ok || !binResp.ok) {
    throw new Error('[GOD-V2-PHYSICS] Failed to fetch physics_bake_v12.{json,bin}');
  }
  const meta = await metaResp.json();
  const floats = new Float32Array(await binResp.arrayBuffer());
  return { meta, floats };
}
