#!/usr/bin/env node
// Monarch SOUL — Visual render driver (Phase 2).
//
// Builds the frame-accurate manifest and drives the BODY's universal renderer:
//
//   node tools/soul/render-visual.mjs <monarch-soul-package.json> \
//        [--mode preflight|full] [--width 1080] [--height 1920] [--fps 30] \
//        [--out <dir>] [--workers 2]
//
// preflight: one PNG per camera shot + 12-beat QA contact sheet.
// full:      complete frame render + optional master-audio mux -> MP4.

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CURRENT_MANIFEST,
  RENDER_HARNESS,
  buildRenderManifest,
  writeRenderManifest,
} from './visual-pipeline.mjs';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--mode') args.mode = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--fps') args.fps = Number(argv[++i]);
    else if (a === '--width') args.width = Number(argv[++i]);
    else if (a === '--height') args.height = Number(argv[++i]);
    else if (a === '--workers') args.workers = Number(argv[++i]);
    else if (a === '--audio') args.audio = argv[++i];
    else if (a === '--help' || a === '-h') args.help = true;
    else args._.push(a);
  }
  return args;
}

export function renderVisual({ packagePath, mode = 'preflight', outDir, fps = 30, width = 1080, height = 1920, workers = 2, audio } = {}) {
  if (!packagePath) throw new Error('packagePath is required');
  const pkgPath = resolve(packagePath);
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const out = outDir ? resolve(outDir) : dirname(pkgPath);
  mkdirSync(out, { recursive: true });

  const { manifest, path: manifestPath } = writeRenderManifest({ pkg, outDir: out, fps, width, height });
  // The page always reads this fixed path; the per-project manifest stays in out/.
  copyFileSync(manifestPath, CURRENT_MANIFEST);

  const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

  const beats = manifest.shots.map((s) => ({
    f: Math.min(manifest.frameCount - 1, Math.round((s.frameStart + s.frameEnd) / 2)),
    label: `${String(s.index + 1).padStart(2, '0')}_${s.role}_${s.move}`,
  }));
  const beatsPath = join(out, 'monarch-render-beats.json');
  writeFileSync(beatsPath, JSON.stringify(beats, null, 2));

  const buildDir = join('/tmp', `soul-visual-${process.pid}`);
  mkdirSync(buildDir, { recursive: true });
  const args = [
    RENDER_HARNESS,
    '--page', manifest.page,
    '--mode', mode === 'full' ? 'full' : 'preflight',
    '--w', String(width),
    '--h', String(height),
    '--frames', String(manifest.frameCount),
    '--beats', beatsPath,
    '--export-dir', out,
    '--build-dir', buildDir,
    '--workers', String(workers),
    '--chunk', '75',
    '--out-name', 'monarch-soul-visual.mp4',
  ];
  const bodyWav = join(dirname(pkgPath), 'monarch-body-mix.wav');
  const draftWav = join(dirname(pkgPath), 'monarch-soul-mix.wav');
  const audioPath = audio ? resolve(audio) : (existsSync(bodyWav) ? bodyWav : draftWav);
  if (mode === 'full' && existsSync(audioPath)) args.push('--audio', audioPath);

  const r = spawnSync(process.execPath, args, { stdio: 'inherit', cwd: REPO_ROOT });
  if (r.status !== 0) throw new Error(`visual render failed (exit ${r.status})`);

  const result = {
    schema: 'monarch-soul-visual-render/v1',
    mode,
    manifest: manifestPath,
    page: manifest.page,
    width,
    height,
    fps,
    frames: manifest.frameCount,
    shots: manifest.shots.length,
    cadenceMarks: manifest.cadence.marks.length,
    outDir: out,
    audio: mode === 'full' && existsSync(audioPath) ? audioPath : null,
    mp4: mode === 'full' ? join(out, 'monarch-soul-visual.mp4') : null,
  };
  writeFileSync(join(out, `monarch-visual-${mode}.json`), JSON.stringify(result, null, 2));
  return result;
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.help) {
    process.stdout.write(`Monarch SOUL visual renderer

Usage:
  node tools/soul/render-visual.mjs <monarch-soul-package.json> [options]

Options:
  --mode <preflight|full>  shot stills (default) or full MP4 render
  --out <dir>              output directory (default: package directory)
  --width <px>             render width (default 1080)
  --height <px>            render height (default 1920)
  --fps <n>                frames per second (default 30)
  --workers <n>            parallel render workers for full mode (default 2)
  --audio <wav>            audio to mux in full mode (default: BODY mix if present)
`);
    return 0;
  }
  if (!args._.length) throw new Error('package path is required (positional argument)');
  const result = renderVisual({
    packagePath: args._[0],
    mode: args.mode === 'full' ? 'full' : 'preflight',
    outDir: args.out,
    fps: Number.isFinite(args.fps) ? args.fps : 30,
    width: Number.isFinite(args.width) ? args.width : 1080,
    height: Number.isFinite(args.height) ? args.height : 1920,
    workers: Number.isFinite(args.workers) ? args.workers : 2,
    audio: args.audio,
  });
  process.stdout.write(`Visual ${result.mode} ready: ${result.outDir}
  ${result.shots} shots | ${result.frames} frames @ ${result.fps}fps | ${result.cadenceMarks} cadence marks
${result.mp4 ? `  mp4: ${result.mp4}\n` : ''}`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main(process.argv.slice(2)));
}