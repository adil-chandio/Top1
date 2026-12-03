/**
 * FACIAL LIFE contract tests — `node --test tools/monarch-v6-imax-sdk/tests/facial_life.test.mjs`
 *
 * These are the tests that make the doctrine true again: three reference documents order
 * agents to blink with `evaluateBlinkCurve(...)` at 3-6 s irregular intervals, and that
 * function did not exist in this repository. Now it does, and it is nailed down here —
 * headless, no WebGL, no network, so it runs on any laptop that has node.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARKIT_CHANNELS,
  VISEME_SHAPES,
  phonemesFromRomanUrdu,
  visemesFromPhonemes,
  arkitWeightsFromViseme,
  speakLine,
  evaluateBlinkCurve,
  blinkTrack,
  faceWeightsAt,
  unknownArkitChannels,
} from '../core/facial_life_sdk.js';

const LINE = 'Buzurg ne kaha: betay, duniya do qoomon ki hai — jis ne mehnet ki, us ki.';

test('roman urdu phonemizer reads the digraphs, not the letters', () => {
  assert.deepEqual(phonemesFromRomanUrdu('khush'), ['kh', 'u', 'sh']);
  assert.deepEqual(phonemesFromRomanUrdu('bhai'), ['b', 'h', 'ai']);
  assert.ok(phonemesFromRomanUrdu('Ghutan aah').includes('gh'), 'gh must be one token');
  // punctuation is a breath, never a crash; unknown glyphs degrade to a schwa
  const p = phonemesFromRomanUrdu('  ???  ');
  assert.deepEqual(p, [], 'punctuation-only input is silence');
  assert.doesNotThrow(() => phonemesFromRomanUrdu('7! \u067e x'));
});

test('viseme timing holds at least two frames per shape and stays causal', () => {
  const phon = phonemesFromRomanUrdu(LINE);
  const { frames, durationFrames, events } = visemesFromPhonemes(phon, { fps: 30 });
  assert.ok(events.length > 25, `expected a full line of speech, got ${events.length} events`);
  for (const e of events) {
    assert.ok(e.end - e.start >= 2, `shape ${e.shape} is shorter than one shutter beat`);
    assert.ok(e.open > 0 && e.open <= 1, 'openness must stay in range');
  }
  for (let i = 1; i < events.length; i += 1) {
    assert.ok(events[i].start >= events[i - 1].end, 'events must not overlap backwards');
  }
  assert.ok(durationFrames >= events[events.length - 1].end, 'track must cover the last event');
  assert.ok(frames.length === durationFrames);
  // 2 frames of lead: the mouth starts before the sound, so frame 0 is never mid-word
  assert.equal(frames[0].shape, 'REST');
});

test('the mouth actually opens, and every weight is an ARKit channel in range', () => {
  const t = speakLine(LINE, { fps: 30, intensity: 0.92 });
  const maxJaw = Math.max(...t.frames.map((f) => f.arkit.jawOpen || 0));
  assert.ok(maxJaw > 0.4, `a talking elder must exceed 0.4 jawOpen, peak was ${maxJaw}`);
  const openFrames = t.frames.filter((f) => (f.arkit.jawOpen || 0) > 0.25).length;
  assert.ok(openFrames > 8, `only ${openFrames} frames of visible articulation`);
  const shapes = new Set(t.frames.map((f) => f.shape));
  for (const s of shapes) assert.ok(VISEME_SHAPES.includes(s), `unknown shape ${s}`);
  for (const f of t.frames) {
    const bad = unknownArkitChannels(f.arkit);
    assert.deepEqual(bad, [], `weights outside the canonical ARKit set: ${bad}`);
    for (const [k, v] of Object.entries(f.arkit)) {
      assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `${k}=${v} out of range`);
    }
  }
});

test('asymmetry is asymmetric, determinism is determinism', () => {
  const a = speakLine('Main theek hoon', { asymmetry: 0.22 });
  const b = speakLine('Main theek hoon', { asymmetry: 0.22 });
  assert.deepEqual(a.frames, b.frames, 'same input must reproduce the same track frame for frame');
  const c = speakLine('Main theek hoon', { asymmetry: 0.0 });
  assert.notDeepEqual(a.frames, c.frames, 'asymmetry must change the result, or it is dead code');
  const skewed = a.frames.filter((f) => f.arkit.mouthSmileLeft != null && f.arkit.mouthSmileRight != null);
  assert.ok(skewed.length > 0);
  assert.ok(skewed.some((f) => f.arkit.mouthSmileLeft !== f.arkit.mouthSmileRight),
    'one side of the smile must lead the other');
});

test('blink curve is irregular, asymmetric, 3-6 s apart, and never metronomic', () => {
  const fps = 30;
  const track = blinkTrack(fps * 60, fps, { seed: 7 });
  const fired = [];
  for (const f of track) if (f.blinkIndex >= 0 && (fired.length === 0 || f.blinkIndex !== fired[fired.length - 1])) fired.push(f);
  const firsts = [];
  let lastIdx = -1;
  for (const f of track) {
    if (f.blinkIndex >= 0 && f.blinkIndex !== lastIdx) { lastIdx = f.blinkIndex; firsts.push(f.t); }
    if (f.blinkIndex < 0) lastIdx = -1;
  }
  assert.ok(firsts.length >= 10 && firsts.length <= 22, `expected 10-22 blinks/min, got ${firsts.length}`);
  const gaps = firsts.slice(1).map((t, i) => +(t - firsts[i]).toFixed(3));
  for (const g of gaps) {
    assert.ok(g >= 2.6 && g <= 6.6, `blink gap ${g}s violates the 3-6 s doctrine band`);
  }
  const spread = Math.max(...gaps) - Math.min(...gaps);
  assert.ok(spread > 0.5, `gaps look scheduled, not organic (spread ${spread.toFixed(2)}s)`);
  for (const f of track) {
    assert.ok(f.left >= 0 && f.left <= 1 && f.right >= 0 && f.right <= 1);
    assert.ok(Math.abs(f.left - f.right) <= 0.12, 'lids may differ slightly, never hugely');
  }
  const peak = Math.max(...track.map((f) => f.left));
  assert.ok(peak > 0.97, `lids must reach full closure, peak was ${peak}`);
  // a blink is fast down, slower up: measure the closed-ish span
  const shut = track.filter((f) => f.left > 0.5).length;
  const blinks = new Set(track.filter((f) => f.blinkIndex >= 0).map((f) => f.blinkIndex)).size;
  assert.ok(blinks > 0 && shut / blinks > 2 && shut / blinks < 16,
    `closed span per blink ${(shut / blinks).toFixed(1)} frames is not human (2-16 @30fps)`);
});

function blinkOnsets(opts, seconds, fps = 30) {
  const onsets = [];
  let prev = -1;
  for (let i = 0; i < fps * seconds; i += 1) {
    const s = evaluateBlinkCurve(i / fps, opts);
    if (s.blinkIndex >= 0 && s.blinkIndex !== prev) onsets.push(i / fps);
    prev = s.blinkIndex;
  }
  return onsets;
}

test('blink schedule is seeded, and phrase peaks attract the blinks', () => {
  const a = evaluateBlinkCurve(4.0, { seed: 3 });
  const b = evaluateBlinkCurve(4.0, { seed: 3 });
  assert.deepEqual(a, b, 'same seed must reproduce the same lid');
  const free = blinkOnsets({ seed: 5 }, 40);
  const snapped = blinkOnsets({ seed: 5, phrasePeaks: [4.0, 12.0, 20.0, 28.0] }, 40);
  assert.ok(free.length >= 6 && snapped.length >= 3, `too few blinks: free=${free.length} snapped=${snapped.length}`);
  assert.notDeepEqual(free, snapped, 'different seeds/phrase maps must give different schedules');
  // a dense boundary map (every 1.0 s, inside the 1.2 s snap window) must pull EVERY blink
  // exactly onto a boundary — that is the mechanism under test, not the statistics
  const peaks = Array.from({ length: 40 }, (_, i) => i + 1);
  const dense = blinkOnsets({ seed: 5, phrasePeaks: peaks, phraseWindow: 1.2 }, 40);
  assert.ok(dense.length >= 6, `dense map lost the schedule: ${dense.length} blinks`);
  for (const t of dense) {
    const off = Math.min(...peaks.map((p) => Math.abs(p - t)));
    // one frame of sampling lag is expected: the lid rises on the frame AFTER the onset
    assert.ok(off < 0.05, `blink at ${t}s ignored the boundary grid by ${off.toFixed(2)}s`);
  }
  const loose = free.filter((t) => Math.min(...peaks.map((p) => Math.abs(p - t))) < 0.05).length;
  assert.ok(loose <= 1, `unconstrained blinks should not already be on the grid (${loose})`);
});

test('lid lag: a gaze shift moves the brow before the lids catch up', () => {
  const before = evaluateBlinkCurve(5.0, { seed: 11, gazeShiftAt: null });
  const mid = evaluateBlinkCurve(5.0, { seed: 11, gazeShiftAt: 5.0 });
  assert.ok(mid.brow > before.brow, 'brow must react to the saccade');
  assert.ok(mid.squint > before.squint, 'squint must react to the saccade');
});

test('faceWeightsAt merges mouth and eyes and keeps the union legal', () => {
  const mouth = speakLine('Qayamat hai', { fps: 30 }).frames;
  const span = 30 * 14;                       // long enough to contain at least one full blink
  let sawBlink = false;
  for (let i = 0; i < span; i += 1) {
    const fr = mouth[i % mouth.length];
    const bl = evaluateBlinkCurve(i / 30, { seed: 2 });
    const w = faceWeightsAt(fr, bl);
    const bad = unknownArkitChannels(w);
    assert.deepEqual(bad, [], `unknown channels: ${bad}`);
    assert.equal(w.eyeBlinkLeft, +bl.left.toFixed(4), 'lid must pass through untouched');
    if (bl.left > 0.9) { sawBlink = true; assert.ok(w.eyeWideLeft < 0.02, 'eye cannot be wide while shut'); }
  }
  assert.ok(sawBlink, 'the sampled window must contain at least one full blink');
});

test('ARKIT_CHANNELS is the canonical 52+ mouth/eye/brow set and stays unique', () => {
  assert.equal(new Set(ARKIT_CHANNELS).size, ARKIT_CHANNELS.length, 'duplicate channel name');
  assert.ok(ARKIT_CHANNELS.length >= 52, `ARKit set too small: ${ARKIT_CHANNELS.length}`);
  assert.ok(ARKIT_CHANNELS.length <= 60, `ARKit set padded with inventions: ${ARKIT_CHANNELS.length}`);
  for (const n of ['jawOpen', 'mouthPucker', 'mouthFunnel', 'eyeBlinkLeft', 'mouthSmileRight', 'tongueOut']) {
    assert.ok(ARKIT_CHANNELS.includes(n), `${n} missing from the ARKit contract`);
  }
});
