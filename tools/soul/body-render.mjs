#!/usr/bin/env node
// Monarch SOUL — BODY renderer bridge (zero-dependency ESM).
//
// The Node engine is the always-runnable draft/reference mix. This bridge sends
// the same package cue sheet to the BODY's Python eargasm kernels:
//
//   node tools/soul/body-render.mjs <monarch-soul-package.json> [--out <dir>]
//
// It never fabricates a result: if the Python DSP runtime is missing or the
// render/master fails, it throws with the real stderr.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const BODY_RENDERER = join(HERE, 'body_renderer.py');
export const BODY_KERNEL_MAP = JSON.parse(readFileSync(join(HERE, 'body-kernel-map.json'), 'utf8'));

export function pythonEnv(extra = {}) {
  const pythonPath = ['/tmp/py', process.env.PYTHONPATH].filter(Boolean).join(':');
  return { ...process.env, PYTHONPATH: pythonPath, ...extra };
}

export function checkBodyRuntime(python = 'python3') {
  const r = spawnSync(python, ['-c', 'import numpy, scipy, soundfile; print("ok")'], {
    env: pythonEnv(), encoding: 'utf8',
  });
  return r.status === 0;
}

export function checkKernelMap({ python = 'python3' } = {}) {
  const r = spawnSync(python, [BODY_RENDERER, '--check-map'], { env: pythonEnv(), encoding: 'utf8' });
  const line = (r.stdout || '').trim().split('\n').filter(Boolean).pop();
  let parsed = null;
  try { parsed = line ? JSON.parse(line) : null; } catch { /* fall through */ }
  return { ok: r.status === 0 && parsed?.ok === true, status: r.status, result: parsed, stderr: r.stderr };
}

export function renderBody({ packagePath, outDir, python = 'python3' } = {}) {
  if (!packagePath) throw new Error('packagePath is required');
  if (!checkBodyRuntime(python)) {
    throw new Error(
      'BODY DSP runtime missing (numpy/scipy/soundfile). Run: ' +
      'bash tools/soul/bootstrap_body_runtime.sh',
    );
  }
  const args = [BODY_RENDERER, resolve(packagePath)];
  if (outDir) args.push('--out', resolve(outDir));
  const r = spawnSync(python, args, {
    env: pythonEnv(), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  const stdout = (r.stdout || '').trim();
  const lastLine = stdout.split('\n').filter(Boolean).pop();
  let stats = null;
  try { stats = lastLine ? JSON.parse(lastLine) : null; } catch { /* fall through */ }
  if (r.status !== 0 || !stats) {
    throw new Error(`BODY render failed (exit ${r.status}):\n${r.stderr || stdout || 'no output'}`);
  }
  return stats;
}

function main(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') args.out = argv[++i];
    else if (a === '--python') args.python = argv[++i];
    else if (a === '--check-map') args.checkMap = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else args._.push(a);
  }
  if (args.help) {
    process.stdout.write(`Monarch SOUL -> BODY renderer

Usage:
  node tools/soul/body-render.mjs <monarch-soul-package.json> [--out <dir>]
  node tools/soul/body-render.mjs --check-map

Options:
  --out <dir>      output directory (default: package directory)
  --python <bin>   python interpreter (default python3)
  --check-map      verify all cue -> kernel mappings resolve
`);
    return 0;
  }
  if (args.checkMap) {
    const result = checkKernelMap({ python: args.python });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return result.ok ? 0 : 1;
  }
  if (args._.length === 0) throw new Error('package path is required (positional argument)');
  const stats = renderBody({ packagePath: args._[0], outDir: args.out, python: args.python });
  process.stdout.write(`BODY master ready: ${stats.wav}
  ${stats.cuesRendered} cues on BODY kernels | LUFS ${stats.measured.integratedLufs} | true peak ${stats.measured.truePeakDb} dBTP | ${stats.ok ? 'PASS' : 'FAIL'}
`);
  return stats.ok ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main(process.argv.slice(2)));
}