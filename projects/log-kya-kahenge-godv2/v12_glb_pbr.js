import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildNormalFromCanvas, mulberry32 } from '/tools/monarch-v6-imax-sdk/core/pbr_shadow_sdk.js';
import { makeGodV2Material } from '/tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js';

/**
 * GOD V2 (V12.0) `.glb` Loader, Procedural South-Asian PBR Normal Maps & 240 Hz Bake Loader
 * (`projects/log-kya-kahenge-godv2/v12_glb_pbr.js`).
 */

export function buildTerracottaBrickNormal() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const rnd = mulberry32(2201);
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, S, S);

  const rows = 8;
  const cols = 4;
  const rh = S / rows;
  const cw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * cw + off;
      const y = r * rh;
      const lum = Math.round(145 + (rnd() - 0.5) * 44);
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(x + 4, y + 4, cw - 8, rh - 8);
    }
  }
  for (let i = 0; i < 4500; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const v = Math.round(110 + rnd() * 75);
    ctx.fillStyle = `rgba(${v},${v},${v},0.28)`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = buildNormalFromCanvas(c, 2.6, S);
  tex.repeat.set(4, 4);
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
    ctx.fillStyle = y % 8 === 0 ? '#a8a8a8' : '#646464';
    ctx.fillRect(0, y, S, 2);
  }
  for (let x = 0; x < S; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? '#9e9e9e' : '#6c6c6c';
    ctx.fillRect(x, 0, 2, S);
  }
  const tex = buildNormalFromCanvas(c, 0.85, S);
  tex.repeat.set(32, 32);
  return tex;
}

export async function loadGodV2Glb(url, matOverrides = {}) {
  const loader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  const byName = {};

  gltf.scene.traverse((obj) => {
    if (obj.name) byName[obj.name] = obj;
    if (obj.isMesh) {
      const srcMat = obj.material;
      const baseCol = srcMat && srcMat.color ? srcMat.color.clone() : new THREE.Color(0xcccccc);
      const mName = (srcMat && srcMat.name) || obj.name || '';
      const cleanMatName = mName.replace(/_\d+$/, '');
      const ov = matOverrides[mName] || matOverrides[cleanMatName] || matOverrides[obj.name] || matOverrides.default || {};

      // Bake vertex COLOR_0 cavity AO directly into vertex color if present, or modulate nicely
      const hasCol = !!obj.geometry.getAttribute('color');
      const mat = makeGodV2Material({
        color: ov.color ?? baseCol,
        specular: ov.specular ?? '#484c56',
        specPower: ov.specPower ?? 0.28,
        normalMap: ov.normalMap ?? null,
        normalScale: ov.normalScale ?? 0.55,
        rimTint: ov.rimTint ?? '#8bb8ff',
        rimStrength: ov.rimStrength ?? 0.28,
        subsurface: ov.subsurface ?? 0.0,
        subsurfaceColor: ov.subsurfaceColor ?? '#ff8c42',
        sheen: ov.sheen ?? 0.0,
        sheenColor: ov.sheenColor ?? '#dce8ff',
        emissive: ov.emissive ?? '#000000',
        emissiveStrength: ov.emissiveStrength ?? 0.0,
        vertexColors: hasCol,
      });

      // Inject vertex `COLOR_0` AO multiplication if `color` attribute exists on `.glb`
      if (hasCol) {
        mat.vertexShader = mat.vertexShader
          .replace('varying vec3 vWorldPos;', 'attribute vec3 color;\nvarying vec3 vVaoCol;\nvarying vec3 vWorldPos;')
          .replace('void main() {', 'void main() {\n  vVaoCol = color;');
        mat.fragmentShader = mat.fragmentShader
          .replace('varying vec3 vWorldPos;', 'varying vec3 vVaoCol;\nvarying vec3 vWorldPos;')
          .replace(
            'gl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);',
            'color *= mix(vec3(1.0), vVaoCol, 0.72);\ngl_FragColor = vec4(sqrt(clamp(color, 0.0, 1.0)), uOpacity);'
          );
        mat.needsUpdate = true;
      }

      obj.material = mat;
      obj.castShadow = ov.castShadow !== undefined ? ov.castShadow : true;
      obj.receiveShadow = ov.receiveShadow !== undefined ? ov.receiveShadow : true;
    }
  });

  return { root: gltf.scene, byName };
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
