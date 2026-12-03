// Monarch SOUL — engine tests (node --test, zero dependencies).
// Proves the SOUL is alive: cue synthesis, stereo imaging, ducking, vacuum,
// determinism, retention doctrine, camera doctrine, and the autonomous conductor.

import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync, mkdtempSync } from 'node:fs';

import { CUE_LIBRARY, renderCue, renderSfxBed, renderMusicBed, applySidechainDuck, mixProject, writeWav } from '../tools/soul/sfx-engine.mjs';
import { planRetention, buildBeats, validateBeats, simulateRetention, scoreRetention } from '../tools/soul/retention-engine.mjs';
import { buildCameraPlan, validateCameraPlan, easeOutBack } from '../tools/soul/camera-engine.mjs';
import { designSound, STYLE_NAMES } from '../tools/soul/sound-designer.mjs';
import { orchestrate, main } from '../tools/soul/monarch.mjs';

const RATE = 48000;
const rms = (arr) => Math.sqrt(arr.reduce((s, x) => s + x * x, 0) / arr.length);
const peak = (arr) => arr.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

test('cue library exposes 25+ layered types', () => {
  assert.ok(Object.keys(CUE_LIBRARY).length >= 25, `got ${Object.keys(CUE_LIBRARY).length}`);
});

for (const type of Object.keys(CUE_LIBRARY)) {
  test(`cue "${type}" renders non-silent stereo signal`, () => {
    const { L, R, frames } = renderCue({ type, at: 0 }, { rate: RATE, seed: 3 });
    assert.equal(frames, Math.round(CUE_LIBRARY[type].dur * RATE));
    assert.ok(rms(L) > 1e-4, `${type} left channel is silent`);
    assert.ok(rms(R) > 1e-4, `${type} right channel is silent`);
    assert.ok(peak(L) <= 1.01 && peak(R) <= 1.01, `${type} exceeds clipping bound`);
  });
}

test('whoosh is stereo-decorrelated (Haas/pan width)', () => {
  const { L, R } = renderCue({ type: 'whoosh', at: 0, width: 0.9 }, { rate: RATE, seed: 9 });
  // Correlation of L vs R must be below 0.98 for a wide cue.
  let dot = 0, el = 0, er = 0;
  for (let i = 0; i < L.length; i++) { dot += L[i] * R[i]; el += L[i] * L[i]; er += R[i] * R[i]; }
  const corr = dot / Math.sqrt(el * er);
  assert.ok(corr < 0.98, `correlation ${corr.toFixed(3)} too high for wide cue`);
});

test('distance model attenuates far cues', () => {
  const near = renderCue({ type: 'impact-hard', at: 0, distance: 0 }, { rate: RATE, seed: 5 });
  const far = renderCue({ type: 'impact-hard', at: 0, distance: 0.9 }, { rate: RATE, seed: 5 });
  assert.ok(rms(far.L) < rms(near.L) * 0.5, 'distance did not attenuate');
});

test('rendering is deterministic per seed', () => {
  const a = renderCue({ type: 'braam', at: 0 }, { rate: 22050, seed: 42 });
  const b = renderCue({ type: 'braam', at: 0 }, { rate: 22050, seed: 42 });
  assert.deepEqual(Array.from(a.L.slice(0, 1000)), Array.from(b.L.slice(0, 1000)));
});

test('sfx bed places cues on the timeline', () => {
  const cues = [
    { type: 'tick', at: 1.0 },
    { type: 'impact-hard', at: 2.0 },
  ];
  const bed = renderSfxBed(cues, { durationSec: 4, rate: RATE, seed: 1 });
  assert.equal(bed.frames, 4 * RATE);
  const early = bed.L.slice(0, Math.round(0.8 * RATE));
  const atTick = bed.L.slice(Math.round(0.95 * RATE), Math.round(1.15 * RATE));
  const atImpact = bed.L.slice(Math.round(1.9 * RATE), Math.round(2.4 * RATE));
  assert.ok(rms(atImpact) > rms(atTick), 'impact should dominate tick window');
  assert.ok(rms(early) < rms(atTick), 'pre-cue window should be quieter');
});

test('sidechain ducking carves the music under SFX', () => {
  const bed = renderMusicBed('tension', 3, { rate: RATE, seed: 4 });
  const clone = { L: Float32Array.from(bed.L), R: Float32Array.from(bed.R), frames: bed.frames };
  const sfxEnv = new Float32Array(3 * RATE);
  sfxEnv.fill(0.6, Math.round(1.2 * RATE), Math.round(1.8 * RATE));
  applySidechainDuck(clone, sfxEnv, { rate: RATE });
  const before = rms(clone.L.slice(Math.round(1.0 * RATE), Math.round(1.15 * RATE)));
  const during = rms(clone.L.slice(Math.round(1.3 * RATE), Math.round(1.7 * RATE)));
  assert.ok(during < before * 0.6, `ducking too weak: during=${during.toFixed(4)} before=${before.toFixed(4)}`);
});

test('vacuum silence cue creates a real abyss in the master', () => {
  const cues = [
    { type: 'impact-hard', at: 0.5 },
    { type: 'silence', at: 1.0, dur: 0.18 },
    { type: 'braam', at: 1.18 },
  ];
  const mix = mixProject({ durationSec: 3, rate: RATE, seed: 2, cues, musicStyle: 'tension' });
  const window = mix.L.slice(Math.round(1.03 * RATE), Math.round(1.15 * RATE));
  assert.ok(peak(window) < 1e-4, `vacuum not silent: peak=${peak(window).toExponential(2)}`);
});

test('master respects loudness + true-peak guards', () => {
  const cues = [{ type: 'impact-hard', at: 0.2 }, { type: 'whoosh', at: 1.2 }, { type: 'braam', at: 2.0 }];
  const mix = mixProject({ durationSec: 4, rate: RATE, seed: 6, cues, musicStyle: 'tension' });
  const p = Math.max(peak(mix.L), peak(mix.R));
  assert.ok(p <= 0.891, `peak ${p.toFixed(3)} above -1 dBFS guard`);
  const level = 20 * Math.log10(rms(mix.L));
  assert.ok(level > -18 && level < -10, `master RMS ${level.toFixed(1)} dB outside -14.2 target window`);
});

test('writeWav emits a valid RIFF header', () => {
  const mix = mixProject({ durationSec: 1, rate: RATE, seed: 8, cues: [{ type: 'tick', at: 0.2 }], musicStyle: null });
  const wav = writeWav(mix.L, mix.R, RATE);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.toString('ascii', 12, 16), 'fmt ');
  assert.equal(wav.readUInt32LE(24), RATE);
  assert.equal(wav.readUInt32LE(40), mix.frames * 4);
  assert.equal(wav.length, 44 + mix.frames * 4);
});

// ---------------------------------------------------------------------------
// Retention doctrine
// ---------------------------------------------------------------------------

test('retention beats: hook <= 1.8s, cadence <= 2.5s, vacuum before payoff, full coverage', () => {
  for (const D of [15, 30, 60]) {
    const beats = buildBeats({ topic: 'test topic', durationSec: D, seed: 11 });
    const v = validateBeats(beats, D);
    assert.deepEqual(v.problems, [], `duration ${D}: ${v.problems.join('; ')}`);
    assert.ok(beats[0].t1 <= 1.8);
    const vacuum = beats.find((b) => b.role === 'vacuum');
    const payoff = beats.find((b) => b.role === 'payoff');
    assert.ok(vacuum && payoff && Math.abs(vacuum.t1 - payoff.t0) < 0.02);
  }
});

test('retention curve scores a well-formed plan above 55', () => {
  const plan = planRetention({ topic: 'score test', durationSec: 30, seed: 3 });
  assert.ok(plan.valid, plan.problems.join('; '));
  assert.ok(plan.score >= 55 && plan.score <= 100, `score ${plan.score}`);
  assert.ok(plan.curve.length > 50);
});

test('planner stays gapless when the resolution window is short (regression)', () => {
  // seed 3 / 12 s used to skip the resolution beat while the CTA still started
  // at resolutionEnd, leaving a 0.24 s hole the validator rejected.
  const beats = buildBeats({ topic: 'bad cue', durationSec: 12, seed: 3 });
  const v = validateBeats(beats, 12);
  assert.deepEqual(v.problems, [], v.problems.join('; '));
  assert.ok(beats.some((b) => b.role === 'resolution'));
});

test('planner is deterministic for a fixed seed', () => {
  const a = planRetention({ topic: 'determinism', durationSec: 30, seed: 21 });
  const b = planRetention({ topic: 'determinism', durationSec: 30, seed: 21 });
  assert.deepEqual(a.beats, b.beats);
  assert.equal(a.score, b.score);
});

test('simulate + score helpers agree with planRetention', () => {
  const beats = buildBeats({ topic: 'helper', durationSec: 30, seed: 5 });
  const curve = simulateRetention(beats, { durationSec: 30 });
  const { score } = scoreRetention(curve, beats);
  const plan = planRetention({ topic: 'helper', durationSec: 30, seed: 5 });
  assert.equal(score, plan.score);
});

// ---------------------------------------------------------------------------
// Camera doctrine
// ---------------------------------------------------------------------------

test('camera plan: no duplicate consecutive moves, vacuum frozen, single dolly-zoom', () => {
  const beats = buildBeats({ topic: 'camera test', durationSec: 40, seed: 13 });
  const plan = buildCameraPlan({ beats, seed: 13 });
  const audit = validateCameraPlan(plan);
  assert.deepEqual(audit.problems, [], audit.problems.join('; '));
  assert.ok(plan.shots.length >= 6);
  assert.ok(plan.shots.every((s) => s.focalMm >= 24 && s.focalMm <= 85));
});

test('easeOutBack overshoots past 1 (momentum law, 0.24 spring)', () => {
  let maxVal = 0;
  for (let p = 0; p <= 1; p += 0.01) maxVal = Math.max(maxVal, easeOutBack(p, 0.24));
  assert.ok(maxVal > 1.0 && maxVal < 1.2, `overshoot peak ${maxVal.toFixed(3)}`);
});

// ---------------------------------------------------------------------------
// Sound designer
// ---------------------------------------------------------------------------

test('sound designer composes hooks, transitions, vacuum, payoff automatically', () => {
  const beats = buildBeats({ topic: 'sound design test', durationSec: 30, seed: 17 });
  const design = designSound({ beats, style: 'tension', durationSec: 30, seed: 17 });
  assert.ok(design.cueCount >= 15, `only ${design.cueCount} cues`);
  assert.ok(design.counts.whoosh >= 3, 'cut transitions missing');
  assert.ok(design.counts['impact-hard'] >= 1, 'payoff impact missing');
  assert.ok(design.counts.silence >= 1, 'villeneuve vacuum missing');
  assert.ok(design.counts.braam >= 1, 'payoff braam missing');
  // All cues inside the timeline.
  for (const c of design.cues) assert.ok(c.at >= 0 && c.at <= 30, `cue outside timeline at ${c.at}`);
  // Sorted by time.
  for (let i = 1; i < design.cues.length; i++) assert.ok(design.cues[i].at >= design.cues[i - 1].at);
});

test('all five styles produce valid sheets', () => {
  for (const style of STYLE_NAMES) {
    const beats = buildBeats({ topic: `style ${style}`, durationSec: 25, seed: 9 });
    const design = designSound({ beats, style, durationSec: 25, seed: 9 });
    assert.ok(design.cueCount > 10, `${style}: ${design.cueCount}`);
  }
});

test('unknown style is rejected loudly', () => {
  const beats = buildBeats({ topic: 'bad style', durationSec: 20, seed: 2 });
  assert.throws(() => designSound({ beats, style: 'nope', durationSec: 20, seed: 2 }), /unknown style/);
});

// ---------------------------------------------------------------------------
// Conductor (full autonomous pipeline)
// ---------------------------------------------------------------------------

test('orchestrate() produces the full package end-to-end', () => {
  const { pkg, wav, report } = orchestrate({
    topic: 'metal ka chamach zyada thanda kyun lagta hai',
    durationSec: 30, style: 'mechanical', seed: 42,
  });
  assert.equal(pkg.schema, 'monarch-soul-package/v1');
  assert.ok(pkg.retention.valid !== false);
  assert.ok(pkg.retention.score >= 55);
  assert.equal(pkg.camera.audit.ok, true);
  assert.ok(pkg.sound.cueCount >= 15);
  assert.ok(pkg.audio.peakDb <= -0.9, `peak ${pkg.audio.peakDb}`);
  assert.ok(wav.length > 44 + RATE * 1 * 4);
  assert.match(report, /Monarch SOUL Report/);
  assert.match(report, /Sound design/);
  assert.ok(!report.includes('TODO') && !report.includes('XXX'));
});

test('orchestrate() is byte-deterministic for the same seed', () => {
  const a = orchestrate({ topic: 'seed check', durationSec: 12, style: 'wonder', seed: 77 });
  const b = orchestrate({ topic: 'seed check', durationSec: 12, style: 'wonder', seed: 77 });
  assert.equal(a.wav.length, b.wav.length);
  assert.deepEqual(Buffer.compare(a.wav, b.wav), 0);
});

test('orchestrate() differs across seeds (anti-clone)', () => {
  const a = orchestrate({ topic: 'anti clone', durationSec: 12, style: 'tension', seed: 1 });
  const b = orchestrate({ topic: 'anti clone', durationSec: 12, style: 'tension', seed: 2 });
  assert.notEqual(Buffer.compare(a.wav, b.wav), 0);
});

test('CLI main() writes the project package to disk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'monarch-soul-'));
  const code = main(['test topic conductor', '--duration', '12', '--seed', '5', '--out', dir]);
  assert.equal(code, 0);
  const entries = readFileSync(join(dir, 'test-topic-conductor-5', 'monarch-soul-package.json'), 'utf8');
  const pkg = JSON.parse(entries);
  assert.equal(pkg.topic, 'test topic conductor');
  const wav = readFileSync(join(dir, 'test-topic-conductor-5', 'monarch-soul-mix.wav'));
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
});

test('CLI rejects empty topic', () => {
  assert.throws(() => main(['--duration', '10']), /topic is required/);
});
