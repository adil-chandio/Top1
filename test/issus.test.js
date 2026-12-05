import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = path.join(ROOT, 'monarch-studio/issus/index.html');
const FILM = path.join(ROOT, 'public/demos/issus-gears.mp4');
const POSTER = path.join(ROOT, 'public/demos/issus-gears.webp');

const read = (p) => readFile(p, 'utf8');

test('Project 003 page exists and screens a real local master', async () => {
  const html = await read(PAGE);
  assert.ok(html.includes('href="/demos/issus-gears.mp4"'), 'page links the film');
  assert.ok(html.includes('poster="/demos/issus-gears.webp"'), 'page sets a poster');
  assert.ok(html.includes('width="1080"') && html.includes('height="1920"'), 'vertical frame is declared');
  assert.ok(statSync(FILM).size > 5 * 1024 * 1024, 'master is a real file');
  assert.ok(statSync(POSTER).size > 10 * 1024, 'poster is a real file');
});

test('Project 003 is discoverable from the studio index', async () => {
  const studio = await read(path.join(ROOT, 'monarch-studio/index.html'));
  assert.ok(studio.includes('href="./issus/"'), 'studio index links to project 003');
  assert.ok(studio.includes('href="./reflector/"'), 'project 002 stays discoverable');
});

test('Project 003 keeps the honesty rules on screen and on the page', async () => {
  const html = await read(PAGE);
  assert.ok(html.includes('3D ILLUSTRATION'), 'illustration label is described');
  assert.ok(/H1[\s\S]*Hypothesis/.test(html), 'the gear-loss reason is labelled as a hypothesis');
  assert.ok(html.includes('10.1126/science.1240284'), 'primary source is cited');
  assert.ok(html.includes('Not lab footage'), 'the page never implies real footage');
  assert.ok(!/subscribe/i.test(html), 'no subscribe ask');
});

test('The film renders the honest label and the exact numbers', async () => {
  const js = await read(path.join(ROOT, 'projects/planthopper-gears/film_planthopper.js'));
  assert.ok(js.includes("'3D ILLUSTRATION'"), 'corner label is drawn by the HUD');
  for (const card of ['GEARS?!', '11 TEETH', '30 \u00b5s', 'GEARS: OFF', 'FILLET BASE', 'HYPOTHESIS']) {
    assert.ok(js.includes(card), `number card present: ${card}`);
  }
  assert.ok(js.includes('3D RE-ENACTMENT - Burrows & Sutton, 2013'), 're-enactment label present');
  assert.ok(!/subscribe|like and share/i.test(js), 'no subscribe ask in the film');
});

test('Eight beats keep the shipped timings', async () => {
  const js = await read(path.join(ROOT, 'projects/planthopper-gears/film_planthopper.js'));
  const expect = [
    [0, 89], [90, 329], [330, 779], [780, 1139],
    [1140, 1469], [1470, 1889], [1890, 2249], [2250, 2579],
  ];
  for (const [from, to] of expect) {
    assert.ok(
      js.includes(`start: ${from}, end: ${to + 1}`),
      `beat starts at frame ${from} and ends at ${to}`,
    );
  }
  assert.ok(js.includes('TOTAL_FRAMES') || js.includes('2580'), '86 s at 30 fps');
});
