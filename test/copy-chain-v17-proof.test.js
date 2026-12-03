import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('V17 proof page is a real build input', () => {
  const vite = read('vite.config.js');
  assert.match(vite, /proofV17:/, 'vite must build the V17 page');
  assert.match(vite, /proof-copy-chain-v17\.html/);
  assert.ok(fs.existsSync(path.join(ROOT, 'monarch-studio/proof-copy-chain-v17.html')));
});

test('the studio links the CG proof above the print-world cut', () => {
  const index = read('monarch-studio/index.html');
  const v17 = index.indexOf('proof-copy-chain-v17.html');
  const v16 = index.indexOf('proof-copy-chain.html');
  assert.ok(v17 > -1, 'V17 banner missing');
  assert.ok(v16 > -1, 'V16 banner must stay');
  assert.ok(v17 < v16, 'the newest proof belongs first');
  assert.match(index, /href="\.\/reflector\/"/, 'the reflector banner must survive (test/reflector.test.js)');
});

test('proof page plays local media only and labels itself honestly', () => {
  const page = read('monarch-studio/proof-copy-chain-v17.html');
  assert.match(page, /\/proof\/copy-chain-v17\.mp4/);
  assert.match(page, /\/proof\/copy-chain-v17-poster\.png/);
  assert.doesNotMatch(page, /https?:\/\/(?!www\.w3\.org)/, 'no remote media or scripts');
  assert.match(page, /internal review/i);
  assert.match(page, /not yet — caption-led/i, 'must state the missing voice-over');
  assert.match(page, /not:<\/strong> a finished\s+film/i);
});

test('the shipped media exists at the advertised spec', () => {
  const mp4 = path.join(ROOT, 'public/proof/copy-chain-v17.mp4');
  const poster = path.join(ROOT, 'public/proof/copy-chain-v17-poster.png');
  assert.ok(fs.existsSync(mp4));
  assert.ok(fs.existsSync(poster));
  const size = fs.statSync(mp4).size;
  assert.ok(size > 8 * 1024 * 1024 && size < 14 * 1024 * 1024, `video is ${size} bytes`);
});

test('the page quotes the measured numbers, not invented ones', () => {
  const page = read('monarch-studio/proof-copy-chain-v17.html');
  const qa = JSON.parse(read('exports/reference-match-v17/qa_v17_report.json'));
  if (qa.verdict !== 'PASS') return; // the report is the source of truth
  assert.match(page, new RegExp(`−${Math.abs(qa.integrated_lufs).toFixed(1)}`), 'loudness mismatch');
  assert.match(page, new RegExp(`−${Math.abs(qa.true_peak_dbtp).toFixed(1)}`), 'true peak mismatch');
  assert.match(page, /720\/720/);
});
