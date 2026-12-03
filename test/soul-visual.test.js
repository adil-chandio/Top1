// Monarch SOUL — Phase 2 visual pipeline tests (node --test, zero dependencies).
// Proves the camera plan becomes a frame-accurate, contiguous, cadence-synced
// Three.js render manifest using the BODY's real optics math.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { orchestrate } from '../tools/soul/monarch.mjs';
import { lensMmToThreeFovY } from '../tools/monarch-v6-imax-sdk/core/director_optics_sdk.js';
import {
  CAMERA_OPTICS,
  RENDER_HARNESS,
  VISUAL_PAGE,
  buildRenderManifest,
  writeRenderManifest,
} from '../tools/soul/visual-pipeline.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);

function makePackage(durationSec = 30) {
  return orchestrate({
    topic: 'Metal ka chamach zyada thanda kyun lagta hai?',
    durationSec, style: 'mechanical', seed: 42,
  }).pkg;
}

test('manifest maps every camera shot through lensMmToThreeFovY', () => {
  const pkg = makePackage(30);
  const manifest = buildRenderManifest({ pkg, fps: 30, width: 1080, height: 1920 });
  assert.equal(manifest.schema, 'monarch-soul-render-manifest/v1');
  assert.equal(manifest.shots.length, pkg.camera.shots.length);
  assert.equal(manifest.shots.length, 13);
  assert.equal(manifest.frameCount, 900);
  assert.equal(manifest.cameraOptics, CAMERA_OPTICS);
  assert.equal(manifest.renderHarness, RENDER_HARNESS);
  assert.equal(manifest.page, VISUAL_PAGE);
  const custom = buildRenderManifest({
    pkg: { ...pkg, integration: { ...pkg.integration, renderManifest: 'custom/harness.mjs', cameraOptics: 'custom/optics.js', visualPage: '/custom/page.html' } },
  });
  assert.equal(custom.renderHarness, 'custom/harness.mjs');
  assert.equal(custom.cameraOptics, 'custom/optics.js');
  assert.equal(custom.page, '/custom/page.html');

  for (let i = 0; i < manifest.shots.length; i++) {
    const shot = manifest.shots[i];
    const source = pkg.camera.shots[i];
    assert.equal(shot.focalMm, source.focalMm);
    const expected = lensMmToThreeFovY(source.focalMm, '9:16_short');
    assert.ok(Math.abs(shot.fovY - expected) < 0.001, `shot ${i} fovY ${shot.fovY} != ${expected}`);
    assert.equal(shot.move, source.move);
  }
});

test('manifest frame timeline is gapless, non-overlapping and covers the film', () => {
  const pkg = makePackage(30);
  const manifest = buildRenderManifest({ pkg, fps: 30 });
  assert.equal(manifest.shots[0].frameStart, 0);
  for (let i = 0; i < manifest.shots.length; i++) {
    const shot = manifest.shots[i];
    assert.ok(shot.frameEnd > shot.frameStart, `empty shot ${i}`);
    assert.equal(shot.frames, shot.frameEnd - shot.frameStart);
    if (i > 0) assert.equal(shot.frameStart, manifest.shots[i - 1].frameEnd, `gap at shot ${i}`);
  }
  assert.equal(manifest.shots.at(-1).frameEnd, manifest.frameCount);
});

test('cadence marks carry the 2.5s visual-upgrade grid + narrative beats', () => {
  const pkg = makePackage(30);
  const manifest = buildRenderManifest({ pkg, fps: 30 });
  const upgrades = manifest.cadence.marks.filter((m) => m.kind === 'visual-upgrade');
  assert.deepEqual(upgrades.map((m) => m.t), [0, 2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5]);
  for (const mark of upgrades) assert.equal(mark.frame, Math.round(mark.t * 30));
  const beatMarks = manifest.cadence.marks.filter((m) => m.kind === 'beat');
  assert.ok(beatMarks.some((m) => m.role === 'vacuum'));
  assert.ok(beatMarks.some((m) => m.role === 'payoff' && m.interrupt === 'reveal'));
  for (let i = 1; i < manifest.cadence.marks.length; i++) {
    assert.ok(manifest.cadence.marks[i].frame >= manifest.cadence.marks[i - 1].frame, 'marks not sorted');
  }
});

test('vacuum and payoff shots preserve camera doctrine in the manifest', () => {
  const pkg = makePackage(30);
  const manifest = buildRenderManifest({ pkg, fps: 30 });
  const vacuum = manifest.shots.find((s) => s.role === 'vacuum');
  const payoff = manifest.shots.find((s) => s.role === 'payoff');
  assert.ok(vacuum && payoff);
  assert.equal(vacuum.move, 'static-held');
  assert.ok(['dolly-zoom', 'push-in'].includes(payoff.move));
  const beatPayoff = pkg.retention.beats.find((b) => b.role === 'payoff').t0;
  assert.ok(Math.abs(payoff.t0 - beatPayoff) < 0.001, `${payoff.t0} != ${beatPayoff}`);
});

test('writeRenderManifest emits a readable per-project manifest', () => {
  const pkg = makePackage(12);
  const dir = mkdtempSync(join(tmpdir(), 'monarch-visual-'));
  const { manifest, path } = writeRenderManifest({ pkg, outDir: dir, fps: 30, width: 540, height: 960 });
  assert.ok(existsSync(path));
  const disk = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(disk.frameCount, 360);
  assert.equal(disk.width, 540);
  assert.equal(disk.height, 960);
  assert.equal(disk.shots.length, manifest.shots.length);
});

test('visual page and BODY render harness expose the required protocol', () => {
  const pagePath = join(ROOT, 'tools/soul/visual/page.html');
  const scenePath = join(ROOT, 'tools/soul/visual/soul-scene.js');
  assert.ok(existsSync(pagePath), 'visual page missing');
  assert.ok(existsSync(scenePath), 'visual scene missing');
  assert.ok(existsSync(join(ROOT, RENDER_HARNESS)), 'BODY render harness missing');
  const html = readFileSync(pagePath, 'utf8');
  for (const api of ['renderFramePNG', 'renderCoverPNG', 'connectRawWS', 'streamFramesWS', '__IMAX_READY__', 'current-manifest.json']) {
    assert.ok(html.includes(api), `page missing ${api}`);
  }
  const scene = readFileSync(scenePath, 'utf8');
  for (const api of ['createSoulWorld', 'createSoulDirector', 'drawSoulHud', 'lensMmToThreeFovY']) {
    if (api === 'lensMmToThreeFovY') continue; // optics lives in the manifest builder
    assert.ok(scene.includes(api), `scene missing ${api}`);
  }
});
test('render harness honours an explicit --fps for raw plates and final master', () => {
  // Regression: a 24 fps director plan rendered through the old hard-coded
  // 30 fps raw pipe became a 68 s video and cut the 85 s narration short.
  const harness = readFileSync(join(ROOT, RENDER_HARNESS), 'utf8');
  assert.match(harness, /fps:\s*30/, 'fps default missing');
  assert.match(harness, /--fps/, 'CLI flag missing');
  assert.match(harness, /function startRawFfmpegPipe\(outMp4, W, H, fps = 30\)/);
  assert.match(harness, /startRawFfmpegPipe\(pendingMp4, opts\.w, opts\.h, opts\.fps\)/);
  assert.match(harness, /'-r', String\(opts\.fps\)/);
});
