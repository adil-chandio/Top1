#!/usr/bin/env node
// Monarch SOUL — Autonomous Director Conductor (V1, zero-dependency).
//
// The BODY of this repo (V6 IMAX SDK + director-producer-os + eargasm DSP organs)
// is complete. What was missing was the SOUL: a single conductor that turns ANY
// topic into a full autonomous pre-production package without a human in the loop:
//
//   topic -> retention beats -> camera plan -> automatic sound design
//         -> mixed + loudness-normalized stereo WAV -> project package + report
//
// Usage:
//   node tools/soul/monarch.mjs "metal ka chamach zyada thanda kyun lagta hai" \
//        --duration 30 --style tension --seed 42 --out .cache/monarch-soul
//
// Outputs (under <out>/<slug>-<seed>/):
//   monarch-soul-mix.wav      48 kHz stereo master, -14.2 LUFS target
//   monarch-soul-package.json beats + camera + cue sheet + stats
//   monarch-soul-report.md    human-readable production report
//
// Everything is deterministic for a given (topic, duration, style, seed).

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { planRetention } from './retention-engine.mjs';
import { buildCameraPlan, validateCameraPlan } from './camera-engine.mjs';
import { designSound, STYLE_NAMES } from './sound-designer.mjs';
import { CUE_LIBRARY, mixProject, writeWav } from './sfx-engine.mjs';
import { renderBody } from './body-render.mjs';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--duration') args.duration = Number(argv[++i]);
    else if (a === '--style') args.style = argv[++i];
    else if (a === '--seed') args.seed = Number(argv[++i]);
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--rate') args.rate = Number(argv[++i]);
    else if (a === '--no-music') args.noMusic = true;
    else if (a === '--body') args.body = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else args._.push(a);
  }
  return args;
}

function slugify(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'monarch-soul';
}

export function orchestrate({ topic, durationSec = 30, style = 'tension', seed = 7, rate = 48000, music = true }) {
  if (!topic || !String(topic).trim()) throw new Error('topic is required (positional argument)');
  if (!STYLE_NAMES.includes(style)) throw new Error(`unknown style "${style}" — expected one of: ${STYLE_NAMES.join(', ')}`);

  const retention = planRetention({ topic, durationSec, seed });
  if (!retention.valid) {
    throw new Error(`retention beat sheet invalid: ${retention.problems.join('; ')}`);
  }
  const camera = buildCameraPlan({ beats: retention.beats, seed, aspect: '9:16' });
  const cameraAudit = validateCameraPlan(camera);
  const sound = designSound({ beats: retention.beats, style, durationSec, seed });

  const mix = mixProject({
    durationSec,
    rate,
    seed,
    cues: sound.cues,
    musicStyle: music ? sound.musicBed : null,
    normalizeDbfs: -14.2,
  });

  const wav = writeWav(mix.L, mix.R, rate);
  const slug = slugify(topic);

  const pkg = {
    schema: 'monarch-soul-package/v1',
    topic,
    slug,
    durationSec,
    rate,
    style,
    seed,
    deterministic: true,
    retention: {
      score: retention.score,
      meanRetention: retention.meanRetention,
      endHold: retention.endHold,
      diagnostics: retention.diagnostics,
      beats: retention.beats,
    },
    camera: {
      audit: cameraAudit,
      whipPans: camera.whipPans,
      shots: camera.shots,
      curves: camera.curves,
    },
    sound: {
      musicBed: sound.musicBed,
      cueCount: sound.cueCount,
      counts: sound.counts,
      librarySize: sound.librarySize,
      cueDefaults: CUE_LIBRARY,
      diagnostics: sound.diagnostics,
      cues: sound.cues,
    },
    audio: mix.stats,
    integration: {
      renderManifest: 'tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs',
      cameraOptics: 'tools/monarch-v6-imax-sdk/core/director_optics_sdk.js#lensMmToThreeFovY',
      heavyDspEngine: 'tools/monarch-v6-imax-sdk/python/audio_eargasm_v7.py',
      bodyRenderer: 'tools/soul/body_renderer.py',
      bodyRenderCli: 'tools/soul/body-render.mjs',
      cueKernelMap: 'tools/soul/body-kernel-map.json',
      visualPipeline: 'tools/soul/visual-pipeline.mjs',
      visualPage: '/tools/soul/visual/page.html',
      visualRenderCli: 'tools/soul/render-visual.mjs',
      directorCli: 'tools/soul/director.mjs',
      duckingSeam: 'tools/monarch-v6-imax-sdk/python/audio_eargasm_v7.py#lookahead_sidechain_duck',
      masteringSeam: 'tools/monarch-v6-imax-sdk/python/audio_eargasm_v7.py#build_and_verify_eargasm_master',
      directorPlanNextStep: 'author projects/<slug>/director-plan.json and run tools/director-producer-os/validators/director_linter.py',
    },
  };

  const lines = [];
  lines.push(`# Monarch SOUL Report — ${topic}`);
  lines.push('');
  lines.push(`Duration ${durationSec} s | style \`${style}\` | seed ${seed} | deterministic output.`);
  lines.push('');
  lines.push(`## Retention plan (score ${retention.score}/100)`);
  lines.push('');
  lines.push('| # | Role | t0 - t1 | Intensity | Interrupt | Note |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  retention.beats.forEach((b, i) => {
    lines.push(`| ${i + 1} | ${b.role} | ${b.t0.toFixed(2)} - ${b.t1.toFixed(2)} | ${b.intensity.toFixed(2)} | ${b.interrupt ?? '-'} | ${b.note ?? ''} |`);
  });
  lines.push('');
  lines.push(`Mean simulated retention ${(retention.meanRetention * 100).toFixed(1)}%, end hold ${(retention.endHold * 100).toFixed(1)}%.`);
  if (retention.diagnostics.length) {
    lines.push('');
    lines.push('Diagnostics:');
    for (const d of retention.diagnostics) lines.push(`- ${d}`);
  }
  lines.push('');
  lines.push(`## Camera plan (audit ${cameraAudit.ok ? 'PASS' : 'FAIL'})`);
  lines.push('');
  lines.push('| # | Role | t0 - t1 | Move | Focal | Ease | Shake |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  camera.shots.forEach((s, i) => {
    lines.push(`| ${i + 1} | ${s.role} | ${s.t0.toFixed(2)} - ${s.t1.toFixed(2)} | ${s.move} | ${s.focalMm} mm | ${s.ease} | ${s.shake} |`);
  });
  if (!cameraAudit.ok) {
    lines.push('');
    lines.push('Camera problems:');
    for (const p of cameraAudit.problems) lines.push(`- ${p}`);
  }
  lines.push('');
  lines.push('## Sound design (automatic cue sheet)');
  lines.push('');
  lines.push(`${sound.cueCount} cues composed across a ${sound.librarySize}-type library; music bed \`${sound.musicBed}\`.`);
  lines.push('');
  lines.push('| Type | Count |');
  lines.push('| --- | --- |');
  for (const [type, count] of Object.entries(sound.counts)) lines.push(`| ${type} | ${count} |`);
  if (sound.diagnostics.length) {
    lines.push('');
    lines.push('Sound diagnostics:');
    for (const d of sound.diagnostics) lines.push(`- ${d}`);
  }
  lines.push('');
  lines.push('## Master');
  lines.push('');
  lines.push(`RMS before normalize ${mix.stats.rmsDbBefore.toFixed(1)} dB, applied gain ${mix.stats.appliedGainDb.toFixed(1)} dB, true peak ${mix.stats.peakDb.toFixed(1)} dBFS, vacuum windows ${mix.stats.silenceWindows}. Target -14.2 LUFS (RMS-approximated), -1.0 dBTP guard.`);
  lines.push('');

  return { pkg, wav, report: lines.join('\n'), slug };
}

export function main(argv) {
  const args = parseArgs(argv);
  if (args.help) {
    process.stdout.write(`Monarch SOUL — autonomous director conductor

Usage:
  node tools/soul/monarch.mjs "<topic>" [options]

Options:
  --duration <sec>   target duration (default 30)
  --style <name>     ${STYLE_NAMES.join(' | ')}  (default tension)
  --seed <n>         deterministic seed (default 7)
  --rate <hz>        sample rate (default 48000)
  --out <dir>        output directory (default .cache/monarch-soul)
  --no-music         skip the music bed (SFX-only master)
  --body             also render the cue sheet on the BODY Python eargasm kernels
  -h, --help         this help
`);
    return 0;
  }
  if (args._.length === 0) throw new Error('topic is required (positional argument)');
  const topic = args._.join(' ');
  const durationSec = Number.isFinite(args.duration) && args.duration > 0 ? args.duration : 30;
  const style = args.style ?? 'tension';
  const seed = Number.isFinite(args.seed) ? args.seed : 7;
  const rate = Number.isFinite(args.rate) && args.rate >= 8000 ? args.rate : 48000;

  const { pkg, wav, report, slug } = orchestrate({ topic, durationSec, style, seed, rate, music: !args.noMusic });
  const outDir = resolve(process.cwd(), args.out ?? '.cache/monarch-soul');
  const projectDir = join(outDir, `${slug}-${seed}`);
  mkdirSync(projectDir, { recursive: true });
  const wavPath = join(projectDir, 'monarch-soul-mix.wav');
  const pkgPath = join(projectDir, 'monarch-soul-package.json');
  const reportPath = join(projectDir, 'monarch-soul-report.md');
  writeFileSync(wavPath, wav);
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
  writeFileSync(reportPath, report);

  let bodyLine = '';
  if (args.body) {
    const bodyStats = renderBody({ packagePath: pkgPath, outDir: projectDir });
    bodyLine = `\n  BODY master: ${bodyStats.wav} (LUFS ${bodyStats.measured.integratedLufs}, true peak ${bodyStats.measured.truePeakDb} dBTP, ${bodyStats.ok ? 'PASS' : 'FAIL'})`;
    if (!bodyStats.ok) throw new Error('BODY master missed LUFS/true-peak targets — see monarch-body-render.json');
  }

  process.stdout.write(`Monarch SOUL package ready: ${projectDir}
  retention score ${pkg.retention.score}/100 | ${pkg.sound.cueCount} cues | camera audit ${pkg.camera.audit.ok ? 'PASS' : 'FAIL'}
  wav: ${wavPath}
  package: ${pkgPath}
  report: ${reportPath}${bodyLine}
`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main(process.argv.slice(2)));
}
