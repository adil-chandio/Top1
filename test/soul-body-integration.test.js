// Monarch SOUL ↔ BODY integration tests (node --test, zero dependencies).
// Proves the cue sheet really renders on the BODY's Python eargasm kernels:
// mapping coverage, kernel existence, deterministic WAV, and LUFS/true-peak law.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { CUE_LIBRARY } from '../tools/soul/sfx-engine.mjs';
import { orchestrate } from '../tools/soul/monarch.mjs';
import {
  BODY_KERNEL_MAP,
  BODY_RENDERER,
  checkBodyRuntime,
  checkKernelMap,
  pythonEnv,
  renderBody,
} from '../tools/soul/body-render.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const BOOTSTRAP = join(ROOT, 'tools/soul/bootstrap_body_runtime.sh');
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function ensureBodyRuntime() {
  if (checkBodyRuntime()) return;
  const r = spawnSync('bash', [BOOTSTRAP], { encoding: 'utf8', timeout: 300000 });
  if (!checkBodyRuntime()) {
    throw new Error(`BODY DSP runtime unavailable.\n${r.stdout || ''}${r.stderr || ''}`);
  }
}

test('kernel map covers every SOUL cue type + special seams', () => {
  const mapped = Object.keys(BODY_KERNEL_MAP.cues);
  for (const type of Object.keys(CUE_LIBRARY)) {
    assert.ok(BODY_KERNEL_MAP.cues[type], `cue "${type}" has no BODY kernel mapping`);
    const entry = BODY_KERNEL_MAP.cues[type];
    assert.ok(BODY_KERNEL_MAP.modules[entry.module], `${type}: unknown module ${entry.module}`);
    assert.ok(entry.kernel && entry.bus, `${type}: incomplete mapping`);
  }
  assert.equal(mapped.length, Object.keys(CUE_LIBRARY).length);
  for (const seam of ['silence', 'ducking', 'mastering']) {
    assert.ok(BODY_KERNEL_MAP.special[seam], `missing special seam ${seam}`);
  }
});

test('every mapped kernel resolves inside the real BODY modules', () => {
  ensureBodyRuntime();
  assert.ok(existsSync(BODY_RENDERER), 'body_renderer.py missing');
  const result = checkKernelMap();
  assert.equal(result.ok, true, JSON.stringify(result.result ?? result.stderr));
  assert.equal(result.result.cueMappings, Object.keys(CUE_LIBRARY).length);
});

test('package exposes BODY integration seams + cue defaults', () => {
  const { pkg } = orchestrate({ topic: 'body seam check', durationSec: 12, style: 'mechanical', seed: 42 });
  assert.equal(pkg.integration.bodyRenderer, 'tools/soul/body_renderer.py');
  assert.equal(pkg.integration.bodyRenderCli, 'tools/soul/body-render.mjs');
  assert.equal(pkg.integration.cueKernelMap, 'tools/soul/body-kernel-map.json');
  assert.match(pkg.integration.duckingSeam, /lookahead_sidechain_duck/);
  assert.match(pkg.integration.masteringSeam, /build_and_verify_eargasm_master/);
  assert.deepEqual(pkg.sound.cueDefaults, CUE_LIBRARY);
  for (const rel of [
    pkg.integration.bodyRenderer,
    pkg.integration.bodyRenderCli,
    pkg.integration.cueKernelMap,
    pkg.integration.heavyDspEngine,
  ]) {
    assert.ok(existsSync(join(ROOT, rel)), `missing integration file ${rel}`);
  }
});

test('new BODY kernels are real: shepard_riser + lookahead_sidechain_duck', () => {
  ensureBodyRuntime();
  const code = `
import sys, numpy as np
sys.path.insert(0, ${JSON.stringify(join(ROOT, 'tools/monarch-v6-imax-sdk/python'))})
import audio_eargasm_v7 as a
r1 = a.shepard_riser(0.5, seed=7)
r2 = a.shepard_riser(0.5, seed=7)
assert r1.shape == (24000, 2), r1.shape
assert np.array_equal(r1, r2), 'shepard_riser not deterministic'
assert float(np.sqrt(np.mean(r1 ** 2))) > 1e-3, 'shepard_riser silent'
bus = np.ones((4800, 2), dtype=np.float32)
key = np.ones((4800, 2), dtype=np.float32)
d = a.lookahead_sidechain_duck(bus, key, max_duck_db=-12.0)
assert d.shape == bus.shape
assert float(d.min()) < 0.99 and float(d.max()) <= 1.0, (d.min(), d.max())
assert np.array_equal(bus, np.ones((4800, 2), dtype=np.float32)), 'duck mutated input'
print('kernels-ok')
`;
  const r = spawnSync('python3', ['-c', code], { env: pythonEnv(), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /kernels-ok/);
});

test('BODY render: cue sheet -> 48kHz WAV, deterministic, LUFS/true-peak law', () => {
  ensureBodyRuntime();
  const dir = mkdtempSync(join(tmpdir(), 'monarch-body-'));
  const { pkg } = orchestrate({
    topic: 'Metal ka chamach zyada thanda kyun lagta hai?',
    durationSec: 12, style: 'mechanical', seed: 42,
  });
  const pkgPath = join(dir, 'monarch-soul-package.json');
  writeFileSync(pkgPath, JSON.stringify(pkg));

  const first = renderBody({ packagePath: pkgPath, outDir: join(dir, 'a') });
  const second = renderBody({ packagePath: pkgPath, outDir: join(dir, 'b') });

  assert.equal(first.ok, true, JSON.stringify(first.measured));
  assert.equal(first.rate, 48000);
  assert.equal(first.channels, 2);
  assert.ok(Math.abs(first.durationSec - 12) < 0.02, `duration ${first.durationSec}`);
  assert.ok(first.measured.integratedLufs >= -15.2 && first.measured.integratedLufs <= -13.2,
    `LUFS ${first.measured.integratedLufs}`);
  assert.ok(first.measured.truePeakDb <= -1.0, `true peak ${first.measured.truePeakDb}`);
  assert.ok(first.measured.rmsDb > -20 && first.measured.rmsDb < -10, `RMS ${first.measured.rmsDb}`);
  assert.equal(first.mastering, 'build_and_verify_eargasm_master');
  assert.equal(first.deliveryPass, 'loudnorm dynamic I=-14.2 TP=-1.2');
  assert.equal(first.ducking, 'lookahead_sidechain_duck');
  assert.ok(first.bodyMaster.vacuumDb <= -120, `vacuum ${first.bodyMaster.vacuumDb}`);
  assert.ok(first.finalVacuumDb <= -120, `final vacuum ${first.finalVacuumDb}`);

  // The heavy kernels really ran for the cue types present in this package.
  for (const type of ['whoosh', 'riser', 'braam', 'glass-shatter', 'silence']) {
    assert.ok(first.kernelsUsed[type], `kernel for ${type} was not used`);
  }
  assert.equal(first.kernelsUsed.whoosh, 'synth_strouhal_whoosh');
  assert.equal(first.kernelsUsed.braam, 'cinematic_sub_braam_horn');
  assert.equal(first.kernelsUsed['glass-shatter'], 'crystalline_shatter_burst');
  assert.equal(first.kernelsUsed.riser, 'shepard_riser');

  // Byte-identical output across runs (mulberry32-class determinism on the BODY).
  const wavA = readFileSync(join(dir, 'a', 'monarch-body-mix.wav'));
  const wavB = readFileSync(join(dir, 'b', 'monarch-body-mix.wav'));
  assert.equal(sha256(wavA), sha256(wavB), 'BODY render is not byte-deterministic');
  assert.equal(wavA.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wavA.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wavA.readUInt32LE(24), 48000);
  assert.equal(wavA.readUInt16LE(22), 2);
  assert.equal(wavA.readUInt16LE(34), 24);
});

test('BODY render rejects a cue type with no kernel mapping', () => {
  ensureBodyRuntime();
  const dir = mkdtempSync(join(tmpdir(), 'monarch-body-bad-'));
  const { pkg } = orchestrate({ topic: 'bad cue', durationSec: 12, style: 'tension', seed: 42 });
  pkg.sound.cues = [{ type: 'not-a-real-cue', at: 0.1 }];
  const pkgPath = join(dir, 'bad-package.json');
  writeFileSync(pkgPath, JSON.stringify(pkg));
  assert.throws(() => renderBody({ packagePath: pkgPath, outDir: dir }), /no BODY kernel mapping|BODY render failed/);
});