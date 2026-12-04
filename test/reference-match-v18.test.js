import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.join(HERE, '..', 'projects', 'reference-match-v17');
const ASSETS = path.join(PROJECT, 'assets');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('V18 lip-sync artifacts exist and are in sync with the 30fps cut', () => {
  for (const f of ['vo_v18.json', 'jaw_v18.json', 'vo_v18.wav']) {
    assert.ok(fs.existsSync(path.join(ASSETS, f)), `missing assets/${f}`);
  }
  const jaw = readJson(path.join(ASSETS, 'jaw_v18.json'));
  assert.equal(jaw.fps, 30, 'jaw curve must be baked at film frame rate');
  assert.equal(jaw.jaw.length, 720, 'one jaw sample per film frame');
  assert.ok(jaw.jaw.every((v) => v >= 0 && v <= 1), 'jaw weights must stay normalised');
  assert.ok(Math.max(...jaw.jaw) > 0.2, 'jaw never opens — the face would not speak');
  const speaking = jaw.jaw.filter((v) => v > 0.02).length;
  assert.ok(speaking > 120, `only ${speaking} frames with an open mouth`);
});

test('every cue line has real word timings inside the film', () => {
  const vo = readJson(path.join(ASSETS, 'vo_v18.json'));
  assert.equal(vo.lines.length, 5, 'the five L01..L05 cue lines');
  for (const line of vo.lines) {
    assert.ok(line.words.length >= 4, `${line.id} has too few word events`);
    for (const w of line.words) {
      assert.ok(w.text && w.text.length > 0, `${line.id} has an empty word`);
      assert.ok(!/\s{2,}/.test(w.text), `${line.id} word "${w.text}" was sliced badly`);
      assert.ok(w.t >= line.start - 0.001, `${line.id} word before its line start`);
      assert.ok(w.end > w.t, `${line.id} word "${w.text}" has no duration`);
      assert.ok(w.end <= vo.duration, `${line.id} word runs past the film`);
    }
    const mono = line.words.every((w, i) => i === 0 || w.t >= line.words[i - 1].t);
    assert.ok(mono, `${line.id} word onsets are not monotonic`);
  }
});

test('the V18 plate drives the face from the baked curve, not from a viseme table', () => {
  const page = fs.readFileSync(path.join(PROJECT, 'page_v18_test.html'), 'utf8');
  assert.match(page, /assets\/jaw_v18\.json/, 'page must load the baked jaw curve');
  assert.match(page, /morphTargetInfluences\[0\]/, 'page must drive the jaw morph');
  assert.match(page, /JAW2/, 'page must author the extra geometric jaw target');
  assert.match(page, /Math\.min\(0\.62,/, 'authored jaw must be capped before it re-closes');
  assert.doesNotMatch(page, /visemeAt/, 'V18 must not fall back to the V17 viseme table');
});

test('the QA script measures mouth area against the jaw curve and demands lag 0', () => {
  const qa = fs.readFileSync(path.join(PROJECT, 'qa_lipsync_v18.py'), 'utf8');
  assert.match(qa, /open_area/, 'must measure mouth-open area in the encoded file');
  assert.match(qa, /best == 0/, 'a pass requires the correlation peak at zero lag');
  assert.match(qa, /at_zero > 0\.85/, 'a pass requires a strong zero-lag correlation');
});

test('the voice builder never slices espeak offsets directly', () => {
  const py = fs.readFileSync(path.join(PROJECT, 'build_voice_v18.py'), 'utf8');
  assert.match(py, /len\(tokens\) == len\(words\)/, 'must zip tokens to word events');
  assert.match(py, /WARN word\/event count mismatch/, 'must log a mismatch instead of guessing');
  assert.match(py, /--voice.*user/s, 'must support the owner take path');
});
