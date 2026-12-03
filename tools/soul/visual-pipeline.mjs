#!/usr/bin/env node
// Monarch SOUL — Visual Pipeline (Phase 2, zero-dependency ESM).
//
// Turns the SOUL camera plan into a frame-accurate Three.js render manifest:
//
//   camera.shots[] (focalMm) --lensMmToThreeFovY--> fovY per shot
//   retention beats + 2.5 s visual-upgrade grid --> cadence marks
//   shots + cadence + render settings --> monarch-render-manifest.json
//
// The manifest is consumed by tools/soul/visual/page.html through the BODY's
// universal renderer (tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs).
//
// Usage:
//   node tools/soul/visual-pipeline.mjs <monarch-soul-package.json> [--out <dir>]
//        [--fps 30] [--width 1080] [--height 1920]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lensMmToThreeFovY } from '../monarch-v6-imax-sdk/core/director_optics_sdk.js';

const HERE = dirname(fileURLToPath(import.meta.url));
export const VISUAL_PAGE = '/tools/soul/visual/page.html';
export const CURRENT_MANIFEST = join(HERE, 'visual', 'current-manifest.json');
export const RENDER_HARNESS = 'tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs';
export const CAMERA_OPTICS = 'tools/monarch-v6-imax-sdk/core/director_optics_sdk.js#lensMmToThreeFovY';

const round = (x, n = 4) => Number(x.toFixed(n));

export function buildRenderManifest({
  pkg,
  fps = 30,
  width = 1080,
  height = 1920,
  page = VISUAL_PAGE,
} = {}) {
  if (!pkg?.camera?.shots?.length) throw new Error('package has no camera shots');
  const durationSec = Number(pkg.durationSec);
  const frameCount = Math.round(durationSec * fps);

  const shots = pkg.camera.shots.map((shot, index) => {
    const frameStart = Math.round(Number(shot.t0) * fps);
    const frameEnd = Math.max(frameStart + 1, Math.round(Number(shot.t1) * fps));
    const fovY = lensMmToThreeFovY(Number(shot.focalMm), '9:16_short');
    return {
      index,
      role: shot.role,
      t0: Number(shot.t0),
      t1: Number(shot.t1),
      frameStart,
      frameEnd,
      frames: frameEnd - frameStart,
      move: shot.move,
      focalMm: Number(shot.focalMm),
      fovY: round(fovY),
      ease: shot.ease,
      overshoot: Number(shot.overshoot ?? 0),
      shake: Number(shot.shake ?? 0),
      intensity: Number(shot.intensity ?? 0.5),
      aspect: shot.aspect ?? '9:16',
    };
  });

  // Rounding can leave a one-frame hole/overlap between adjacent shots. Make the
  // timeline exactly contiguous so every rendered frame has one owning shot.
  for (let i = 1; i < shots.length; i++) {
    if (shots[i].frameStart !== shots[i - 1].frameEnd) {
      shots[i].frameStart = shots[i - 1].frameEnd;
      shots[i].frames = shots[i].frameEnd - shots[i].frameStart;
    }
  }
  if (shots[0].frameStart !== 0) {
    shots[0].frameStart = 0;
    shots[0].frames = shots[0].frameEnd;
  }
  const last = shots[shots.length - 1];
  if (last.frameEnd !== frameCount) {
    last.frameEnd = frameCount;
    last.frames = last.frameEnd - last.frameStart;
  }

  const marks = [];
  for (let t = 0; t < durationSec - 1e-6; t += 2.5) {
    marks.push({ t: round(t, 3), frame: Math.round(t * fps), kind: 'visual-upgrade', label: `UPGRADE_${round(t, 1)}s` });
  }
  for (const beat of pkg.retention?.beats ?? []) {
    marks.push({
      t: round(Number(beat.t0), 3),
      frame: Math.round(Number(beat.t0) * fps),
      kind: 'beat',
      role: beat.role,
      interrupt: beat.interrupt ?? null,
      label: `${beat.role}${beat.interrupt ? `:${beat.interrupt}` : ''}`,
    });
  }
  marks.sort((a, b) => a.frame - b.frame || (a.kind === 'beat' ? -1 : 1));

  return {
    schema: 'monarch-soul-render-manifest/v1',
    topic: pkg.topic,
    slug: pkg.slug,
    seed: pkg.seed,
    style: pkg.style,
    fps,
    width,
    height,
    durationSec,
    frameCount,
    page: pkg.integration?.visualPage ?? page,
    readyFlag: '__SOUL_READY__',
    renderHarness: pkg.integration?.renderManifest ?? RENDER_HARNESS,
    cameraOptics: pkg.integration?.cameraOptics ?? CAMERA_OPTICS,
    cadence: { gridSec: 2.5, marks },
    shots,
  };
}

export function writeRenderManifest({ pkg, outDir, fps, width, height, page } = {}) {
  const manifest = buildRenderManifest({ pkg, fps, width, height, page });
  const dir = outDir ?? process.cwd();
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'monarch-render-manifest.json');
  writeFileSync(path, JSON.stringify(manifest, null, 2));
  return { manifest, path };
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') args.out = argv[++i];
    else if (a === '--fps') args.fps = Number(argv[++i]);
    else if (a === '--width') args.width = Number(argv[++i]);
    else if (a === '--height') args.height = Number(argv[++i]);
    else if (a === '--page') args.page = argv[++i];
    else if (a === '--help' || a === '-h') args.help = true;
    else args._.push(a);
  }
  return args;
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.help) {
    process.stdout.write(`Monarch SOUL visual pipeline

Usage:
  node tools/soul/visual-pipeline.mjs <monarch-soul-package.json> [options]

Options:
  --out <dir>      output directory (default: package directory)
  --fps <n>        frames per second (default 30)
  --width <px>     render width (default 1080)
  --height <px>    render height (default 1920)
  --page <path>    visual page path (default /tools/soul/visual/page.html)
`);
    return 0;
  }
  if (!args._.length) throw new Error('package path is required (positional argument)');
  const pkgPath = resolve(args._[0]);
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const { manifest, path } = writeRenderManifest({
    pkg,
    outDir: args.out ? resolve(args.out) : dirname(pkgPath),
    fps: Number.isFinite(args.fps) ? args.fps : 30,
    width: Number.isFinite(args.width) ? args.width : 1080,
    height: Number.isFinite(args.height) ? args.height : 1920,
    page: args.page,
  });
  process.stdout.write(`Render manifest ready: ${path}
  ${manifest.shots.length} shots | ${manifest.frameCount} frames @ ${manifest.fps}fps | ${manifest.cadence.marks.length} cadence marks
`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main(process.argv.slice(2)));
}