// Node-only plate loader: decodes the shipped keyframe webp plates off disk and hands them to
// the engine. Kept out of src/ so the browser build never pulls in native canvas bindings.
import { loadImage } from '@napi-rs/canvas';
import { SHOTS, setMonsterFrames } from '../src/monster-engine.js';

export async function loadMonsterFrames(dir) {
  const map = {};
  for (const shot of SHOTS) map[shot.file] = await loadImage(`${dir}/${shot.file}.webp`);
  setMonsterFrames(map);
  return map;
}
