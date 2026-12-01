import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * SINGULARITY V14 minimal GodV2 GLB + 240 Hz physics-bake loader.
 * Keeps authored PBR materials; COLOR_0 cavity AO rides vertex colors.
 */
export async function loadGodV2Glb(url, matOverrides = {}) {
  const loader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  const byName = {};
  gltf.scene.traverse((obj) => {
    if (obj.name) byName[obj.name] = obj;
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      const ov = matOverrides[obj.name];
      if (ov && obj.material && obj.material.isMeshStandardMaterial) {
        if (ov.color) obj.material.color.set(ov.color);
        if (ov.emissive) obj.material.emissive.set(ov.emissive);
        if (ov.emissiveIntensity !== undefined) obj.material.emissiveIntensity = ov.emissiveIntensity;
        if (ov.transparent !== undefined) obj.material.transparent = ov.transparent;
        if (ov.opacity !== undefined) obj.material.opacity = ov.opacity;
      }
      if (obj.material && obj.material.isMeshStandardMaterial) {
        obj.material.vertexColors = true;
      }
    }
  });
  return { scene: gltf.scene, byName };
}

export async function loadPhysicsBakeV14(baseDir = '/projects/dopamine-ka-jaal-v14/assets_glb') {
  const [metaResp, binResp] = await Promise.all([
    fetch(`${baseDir}/physics_bake_v14.json`),
    fetch(`${baseDir}/physics_bake_v14.bin`),
  ]);
  if (!metaResp.ok || !binResp.ok) {
    throw new Error('[SINGULARITY-V14-PHYSICS] Failed to fetch physics_bake_v14.{json,bin}');
  }
  const meta = await metaResp.json();
  const buf = await binResp.arrayBuffer();
  return { meta, data: new Float32Array(buf) };
}
