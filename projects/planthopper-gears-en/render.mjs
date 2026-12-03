#!/usr/bin/env node
// Planthopper Gears — direct render driver using the V6 universal renderer.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const HARNESS = 'tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs';
const manifest = JSON.parse(readFileSync(join(HERE, 'visual/manifest.json'), 'utf8'));

function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === '--mode') a.mode = argv[++i];
    else if (x === '--out') a.out = argv[++i];
    else if (x === '--width') a.width = Number(argv[++i]);
    else if (x === '--height') a.height = Number(argv[++i]);
    else if (x === '--workers') a.workers = Number(argv[++i]);
    else a._.push(x);
  }
  return a;
}
const args = parseArgs(process.argv.slice(2));
const mode = args.mode || 'preflight';
const out = resolve(args.out || join(HERE, 'final'));
mkdirSync(out, { recursive: true });
const beats = manifest.shots.map((s) => ({
  f: Math.min(manifest.frameCount - 1, Math.round((s.frameStart + s.frameEnd) / 2)),
  label: `${String(s.index + 1).padStart(2, '0')}_${s.id}_${s.sceneId.replace('SET_', '')}`,
}));
const beatsPath = join(out, 'render-beats.json');
writeFileSync(beatsPath, JSON.stringify(beats, null, 2));
const audio = join(HERE, 'audio/planthopper-gears-en-master.wav');
const cli = [
  HARNESS,
  '--page', '/projects/planthopper-gears-en/visual/page.html',
  '--mode', mode === 'full' ? 'full' : 'preflight',
  '--w', String(args.width || manifest.width),
  '--h', String(args.height || manifest.height),
  '--frames', String(manifest.frameCount),
  '--fps', String(manifest.fps),
  '--beats', beatsPath,
  '--export-dir', out,
  '--build-dir', join('/tmp', `planthopper-gears-${process.pid}`),
  '--workers', String(args.workers || 3),
  '--chunk', '60',
  '--out-name', 'planthopper-gears-en.mp4',
  '--cover-name', 'planthopper-gears-en-cover.png',
  '--qa-name', 'planthopper-gears-en-qa.jpg',
  '--crf', '16',
];nif_dummy: {
  if (mode === 'full' && existsSync(audio)) cli.push('--audio', audio);
}
const r = spawnSync(process.execPath, cli, { stdio: 'inherit', cwd: ROOT });
if (r.status !== 0) throw new Error(`render failed (exit ${r.status})`);
const result = {
  schema: 'planthopper-gears-en-render/v1', mode, outDir: out,
  width: args.width || manifest.width, height: args.height || manifest.height,
  fps: manifest.fps, frames: manifest.frameCount, shots: manifest.shots.length,
  audio: mode === 'full' && existsSync(audio) ? audio : null,
  mp4: mode === 'full' ? join(out, 'planthopper-gears-en.mp4') : null,
};
writeFileSync(join(out, `render-${mode}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
