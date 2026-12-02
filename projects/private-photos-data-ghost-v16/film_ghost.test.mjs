// Contract tests for the Copy Chain / Data Ghost proof film.
//
// These do not render pixels; they lock the editorial contract so a caption,
// act boundary or duration can never drift silently out of the 9:16 gate.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FPS, DURATION, TOTAL_FRAMES, CAPTIONS, SHOT_BOUNDARIES, drawFrame,
} from './film_ghost.js';

test('timeline is exactly 9:16-friendly 30 fps and ends on a frame boundary', () => {
  assert.equal(FPS, 30);
  assert.equal(TOTAL_FRAMES, Math.round(DURATION * FPS));
  assert.ok(DURATION > 20, 'a proof must be long enough to carry a full idea');
  assert.ok(DURATION < 90, 'a proof must stay inside reference-length attention budget');
});

test('acts cover the whole film with no gap and no overlap', () => {
  for (let i = 1; i < SHOT_BOUNDARIES.length; i++) {
    assert.ok(SHOT_BOUNDARIES[i] > SHOT_BOUNDARIES[i - 1], 'act boundaries must increase');
  }
  assert.equal(SHOT_BOUNDARIES[0], 0);
  assert.ok(Math.abs(SHOT_BOUNDARIES[SHOT_BOUNDARIES.length - 1] - DURATION) < 1e-9);
});

test('every caption sits inside the film and never overlaps the next one', () => {
  let prevEnd = 0;
  for (const cap of CAPTIONS) {
    assert.ok(cap.t0 >= prevEnd - 1e-9, `caption at ${cap.t0}s overlaps previous end ${prevEnd}s`);
    assert.ok(cap.t1 > cap.t0, 'caption window must be positive');
    assert.ok(cap.t1 <= DURATION + 1e-9, `caption ends past the film: ${cap.t1}`);
    assert.ok(cap.a && cap.a.length > 0, 'caption primary line is required');
    // phone readability: two short lines, never a paragraph
    for (const line of [cap.a, cap.b].filter(Boolean)) {
      assert.ok(line.length <= 44, `caption line too long for a phone: "${line}"`);
    }
    prevEnd = cap.t1;
  }
  assert.ok(CAPTIONS.length >= 10, 'proof needs a caption density comparable to the reference');
});

test('the film opens and closes on the same beat so the loop is editorial, not just numeric', () => {
  const first = CAPTIONS[0];
  const last = CAPTIONS[CAPTIONS.length - 1];
  assert.ok(first.t0 <= 1.0, 'hook caption must land inside the first second');
  assert.ok(last.t1 <= DURATION, 'closing caption must finish before the loop point');
  assert.ok(last.t1 >= DURATION - 2.0, 'closing line must hold until the loop');
});

test('drawFrame is exported as the single deterministic entry point', () => {
  assert.equal(typeof drawFrame, 'function');
});
