import { createCanvas } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
import { renderMonsterFilmFrame } from '../../src/monster-engine.js';
import { loadMonsterFrames } from '../monster-plates.mjs';
await loadMonsterFrames('public/plates/monster');
const cv = createCanvas(1920, 1080);
const c = cv.getContext('2d');
const times = process.argv.slice(2).map(Number);
for (const ts of times) {
  renderMonsterFilmFrame(c, ts, {});
  await writeFile(`.cache/monster-stills/v3-${ts.toFixed(1)}.png`, cv.toBuffer('image/png'));
}
console.log('ok', times.join(','));
