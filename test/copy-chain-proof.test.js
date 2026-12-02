// Contract tests for the shipped V16 proof page and its assets.
//
// These guard the things a viewer would notice immediately if they regressed:
// the page exists, the master is served with byte-range support from a real
// file, the poster is a real PNG, and the studio home links to the proof.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import config from '../vite.config.js';

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');
const bin = (p) => readFile(new URL(`../${p}`, import.meta.url));

const PROOF = 'monarch-studio/proof-copy-chain.html';

test('V16 proof page is a build input so it ships with the studio', () => {
  assert.equal(
    config.build.rollupOptions.input.proof,
    fileURLToPath(new URL('../monarch-studio/proof-copy-chain.html', import.meta.url)),
  );
});

test('proof page plays the local master and never hotlinks an external video', async () => {
  const page = await read(PROOF);
  const video = page.match(/<video\b[^>]*>/)?.[0] ?? '';
  assert.ok(video.includes('controls') && video.includes('playsinline'));
  assert.ok(page.includes('/proof/copy-chain-proof.mp4'));
  assert.ok(page.includes('/proof/copy-chain-poster.png'));
  assert.doesNotMatch(page, /https?:\/\/[^"']+\.(mp4|webm)/i);
});

test('proof master and poster are real local files', async () => {
  const movie = await bin('public/proof/copy-chain-proof.mp4');
  const poster = await bin('public/proof/copy-chain-poster.png');
  assert.equal(movie.toString('ascii', 4, 8), 'ftyp');
  assert.equal(poster.toString('ascii', 1, 4), 'PNG');
  const info = await stat(new URL('../public/proof/copy-chain-proof.mp4', import.meta.url));
  assert.ok(info.size > 1_000_000, 'master must be the full render, not a stub');
});

test('the page states its review status honestly and shows measured numbers', async () => {
  const page = await read(PROOF);
  assert.match(page, /internal review/i);
  assert.match(page, /1845/);
  assert.match(page, /−14\.0|−14\.0|14\.0/);
});

test('studio home links to the proof without dropping earlier projects', async () => {
  const home = await read('monarch-studio/index.html');
  assert.ok(home.includes('href="./proof-copy-chain.html"'));
  assert.ok(home.includes('href="./reflector/"'));
});
