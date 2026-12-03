// Monarch AUTONOMOUS DIRECTOR — Phase 3 tests (node --test, zero dependencies).
// Proves one command really chains plan -> BODY master -> manifest -> final
// package. The browser render is exercised by the end-to-end demo, not here.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { direct, main } from '../tools/soul/director.mjs';

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

test('director chains plan -> BODY master -> manifest -> final package', () => {
  const dir = mkdtempSync(join(tmpdir(), 'monarch-director-'));
  const { finalPkg, finalPkgPath, finalReportPath, projectDir } = direct({
    topic: 'Metal ka chamach zyada thanda kyun lagta hai?',
    durationSec: 12,
    style: 'mechanical',
    seed: 42,
    outDir: dir,
    body: true,
    render: false,
  });

  assert.equal(finalPkg.schema, 'monarch-autonomous-final/v1');
  assert.equal(finalPkg.deterministic, true);
  assert.equal(projectDir, dir);
  assert.equal(finalPkg.stages.plan.ok, true);
  assert.equal(finalPkg.stages.plan.cameraAudit, true);
  assert.ok(finalPkg.stages.plan.cues >= 15);
  assert.equal(finalPkg.stages.body.ok, true);
  assert.equal(finalPkg.stages.manifest.ok, true);
  assert.equal(finalPkg.stages.manifest.frames, 360);
  assert.equal(finalPkg.stages.render.skipped, true);

  assert.equal(finalPkg.audio.source, 'body-kernels');
  assert.ok(finalPkg.audio.integratedLufs >= -15.2 && finalPkg.audio.integratedLufs <= -13.2,
    `LUFS ${finalPkg.audio.integratedLufs}`);
  assert.ok(finalPkg.audio.truePeakDb <= -1.0, `dBTP ${finalPkg.audio.truePeakDb}`);
  assert.ok(finalPkg.audio.finalVacuumDb <= -120, `vacuum ${finalPkg.audio.finalVacuumDb}`);

  for (const key of ['package', 'draftWav', 'bodyWav', 'bodyRender', 'manifest', 'report']) {
    assert.ok(finalPkg.artifacts[key] && existsSync(finalPkg.artifacts[key]), `missing artifact ${key}`);
  }
  assert.equal(finalPkg.artifacts.mp4, null);
  assert.ok(existsSync(finalPkgPath));
  assert.ok(existsSync(finalReportPath));
  const report = readFileSync(finalReportPath, 'utf8');
  assert.match(report, /Monarch Autonomous Director/);
  assert.match(report, /BODY master: \*\*PASS\*\*/);
  assert.match(report, /Final cut: skipped/);
});

test('director is deterministic end-to-end for a fixed seed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'monarch-director-det-'));
  const opts = {
    topic: 'deterministic director', durationSec: 12, style: 'wonder', seed: 77,
    outDir: dir, body: false, render: false,
  };
  const a = direct(opts);
  const hashA = sha256(readFileSync(a.finalPkg.artifacts.draftWav));
  const pkgA = readFileSync(a.finalPkgPath, 'utf8');
  const b = direct(opts);
  const hashB = sha256(readFileSync(b.finalPkg.artifacts.draftWav));
  const pkgB = readFileSync(b.finalPkgPath, 'utf8');
  assert.equal(hashA, hashB, 'draft master differs across identical runs');
  assert.equal(pkgA, pkgB, 'final package differs across identical runs');
  assert.equal(b.finalPkg.audio.source, 'node-draft');
});

test('director rejects an empty topic loudly', () => {
  assert.throws(() => direct({ topic: '   ', render: false }), /topic is required/);
  assert.throws(() => main(['--duration', '10']), /topic is required/);
});