import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  FPS, DURATION, TOTAL_FRAMES, SHOTS, CAPTIONS, VO_LINES,
  shotAt, shotProgress, captionAt, visemeAt, isCut, VISEMES,
} from '../projects/reference-match-v17/film_v17.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.join(HERE, '..', 'projects', 'reference-match-v17');

test('V17 ships a 9:16 30fps 24s cut', () => {
  assert.equal(FPS, 30);
  assert.equal(DURATION, 24);
  assert.equal(TOTAL_FRAMES, 720);
});

test('the edit is 17 contiguous shots, none shorter than a second', () => {
  assert.equal(SHOTS.length, 17);
  assert.equal(SHOTS[0].f0, 0);
  for (let i = 0; i < SHOTS.length; i++) {
    const s = SHOTS[i];
    assert.ok(s.f1 > s.f0, `${s.id} has no duration`);
    assert.ok(s.f1 - s.f0 >= 30, `${s.id} is shorter than 1s`);
    assert.ok(s.f1 - s.f0 <= 70, `${s.id} overstays its welcome`);
    if (i > 0) assert.equal(s.f0, SHOTS[i - 1].f1, `${s.id} does not butt-join ${SHOTS[i - 1].id}`);
  }
  assert.equal(SHOTS.at(-1).f1, TOTAL_FRAMES);
});

test('every frame resolves to exactly one shot, and cuts are declared', () => {
  for (let f = 0; f < TOTAL_FRAMES; f++) {
    const s = shotAt(f);
    assert.ok(f >= s.f0 && f < s.f1, `frame ${f} fell outside its shot`);
    assert.ok(shotProgress(f) >= 0 && shotProgress(f) <= 1);
  }
  assert.equal(shotAt(0).id, 'S01');
  assert.equal(shotAt(TOTAL_FRAMES - 1).id, 'S17');
  assert.ok(isCut(0));
  assert.ok(!isCut(5));
});

test('voice-over: five lines, each inside its own narrator shot, <= 15 cps', () => {
  assert.equal(VO_LINES.length, 5);
  for (const line of VO_LINES) {
    const cps = line.text.length / ((line.f1 - line.f0) / FPS);
    assert.ok(cps <= 15.0, `${line.id} reads at ${cps.toFixed(1)} cps`);
    const shot = SHOTS.find((s) => s.line === line.id);
    assert.ok(shot, `${line.id} has no shot`);
    assert.ok(line.f0 >= shot.f0 + 8, `${line.id} starts too close to the cut`);
    assert.ok(line.f1 <= shot.f1 - 8, `${line.id} runs past its shot`);
    assert.equal(shot.scene, 'narrator');
  }
});

test('captions are word-locked, two rows max, five words max, 80% coverage', () => {
  for (const c of CAPTIONS) {
    assert.ok(c.f1 > c.f0);
    for (const row of [c.l1, c.l2]) {
      if (!row) continue;
      assert.ok(row.trim().split(/\s+/).length <= 5, `"${row}" is too long for the safe zone`);
    }
    assert.ok(c.hi, 'every caption carries a highlighted word');
    // the highlight must actually appear in the line
    const hay = `${c.l1} ${c.l2}`.toLowerCase();
    assert.ok(hay.includes(c.hi.toLowerCase()), `highlight "${c.hi}" is not in the caption`);
  }
  const covered = CAPTIONS.reduce((a, c) => a + (c.f1 - c.f0 + 1), 0);
  assert.ok(covered / TOTAL_FRAMES >= 0.8, 'caption coverage below 80%');
  // captions never straddle a shot cut by more than one frame
  for (const c of CAPTIONS) {
    const at = shotAt(c.f0);
    assert.ok(c.f1 < at.f1 + 2, 'caption spills across a cut');
  }
});

test('captionAt is total on the frame range and visemes are deterministic', () => {
  for (let f = 0; f < TOTAL_FRAMES; f++) {
    const c = captionAt(f);
    if (c) assert.ok(f >= c.f0 && f <= c.f1);
  }
  const line = VO_LINES[0];
  const a = visemeAt(line, line.f0 + 5);
  const b = visemeAt(line, line.f0 + 5);
  assert.deepEqual(a, b, 'viseme solver must be pure for parallel chunk rendering');
  assert.ok(VISEMES.includes(a.vis));
  assert.ok(a.open >= 0 && a.open <= 1);
  assert.deepEqual(visemeAt(null, 0), { vis: 'MM', open: 0.02 });
  assert.equal(visemeAt(line, 0).vis, 'MM', 'outside the line the mouth is closed');
});

test('the film is wired to the real SDK, not to placeholder art', () => {
  const world = fs.readFileSync(path.join(PROJECT, 'film_v17_world.js'), 'utf8');
  const page = fs.readFileSync(path.join(PROJECT, 'page_v17.html'), 'utf8');
  assert.match(world, /GLTFLoader/, 'actors must be real glTF');
  assert.match(world, /actor_desi_rig_v15\.glb/);
  assert.match(world, /makeImaxMaterial/);
  assert.match(world, /aim\(/, 'the rig is posed by aim, not by magic numbers');
  assert.doesNotMatch(page, /http:\/\/|https:\/\//, 'the render page must be local-only');
  assert.match(page, /window\.streamFramesWS/);
  assert.match(page, /window\.renderFramePNG/);
});

test('sound design exists, is 24 s, and leaves the loudness to the master pass', () => {
  const audio = fs.readFileSync(path.join(PROJECT, 'audio_v17.py'), 'utf8');
  const master = fs.readFileSync(path.join(PROJECT, 'master_audio.py'), 'utf8');
  assert.match(audio, /DUR = 24\.0/);
  assert.match(audio, /voice-over|vo_windows/);
  assert.doesNotMatch(audio, /loudnorm/, 'loudness belongs only in master_audio.py');
  assert.match(master, /loudnorm=I=/);
  assert.match(master, /measured_I=/);
});
