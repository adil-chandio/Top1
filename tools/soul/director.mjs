#!/usr/bin/env node
// Monarch AUTONOMOUS DIRECTOR (Phase 3) — one command, topic to final cut.
//
//   node tools/soul/director.mjs "Metal ka chamach zyada thanda kyun lagta hai?" \
//        --duration 30 --style mechanical --seed 42 --width 540 --height 960
//
// Pipeline (all real, all gated):
//   topic -> retention beats -> sound design -> camera plan
//         -> Node draft master -> BODY eargasm kernel master
//         -> Three.js render manifest -> full frame render + mux
//         -> monarch-final-package.json + final report
//
// --no-render stops after the manifest (fast plan/BODY pass).
// --no-body uses the Node draft mix instead of the BODY kernel master.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { orchestrate } from './monarch.mjs';
import { renderBody } from './body-render.mjs';
import { writeRenderManifest } from './visual-pipeline.mjs';
import { renderVisual } from './render-visual.mjs';

export function direct({
  topic,
  durationSec = 30,
  style = 'tension',
  seed = 7,
  rate = 48000,
  fps = 30,
  width = 1080,
  height = 1920,
  workers = 2,
  music = true,
  body = true,
  render = true,
  outDir,
} = {}) {
  if (!topic || !String(topic).trim()) throw new Error('topic is required (positional argument)');

  const { pkg, wav, report, slug } = orchestrate({ topic, durationSec, style, seed, rate, music });
  const projectDir = outDir ? resolve(outDir) : resolve(process.cwd(), '.cache/monarch-soul', `${slug}-${seed}`);
  mkdirSync(projectDir, { recursive: true });

  const packagePath = join(projectDir, 'monarch-soul-package.json');
  const draftWavPath = join(projectDir, 'monarch-soul-mix.wav');
  const reportPath = join(projectDir, 'monarch-soul-report.md');
  writeFileSync(packagePath, JSON.stringify(pkg, null, 2));
  writeFileSync(draftWavPath, wav);
  writeFileSync(reportPath, report);

  const stages = {
    plan: {
      ok: true,
      retentionScore: pkg.retention.score,
      cameraAudit: pkg.camera.audit.ok,
      cues: pkg.sound.cueCount,
      beats: pkg.retention.beats.length,
    },
  };

  let bodyStats = null;
  if (body) {
    bodyStats = renderBody({ packagePath, outDir: projectDir });
    stages.body = {
      ok: bodyStats.ok,
      cuesRendered: bodyStats.cuesRendered,
      integratedLufs: bodyStats.measured.integratedLufs,
      truePeakDb: bodyStats.measured.truePeakDb,
      finalVacuumDb: bodyStats.finalVacuumDb,
    };
    if (!bodyStats.ok) throw new Error('BODY master failed LUFS/true-peak gates — see monarch-body-render.json');
  } else {
    stages.body = { ok: true, skipped: true, source: 'node-draft' };
  }

  const { manifest, path: manifestPath } = writeRenderManifest({
    pkg, outDir: projectDir, fps, width, height,
  });
  stages.manifest = {
    ok: true,
    shots: manifest.shots.length,
    frames: manifest.frameCount,
    cadenceMarks: manifest.cadence.marks.length,
  };

  let visual = null;
  if (render) {
    visual = renderVisual({ packagePath, mode: 'full', outDir: projectDir, fps, width, height, workers });
    stages.render = { ok: true, mp4: visual.mp4, frames: visual.frames, width, height, fps };
  } else {
    stages.render = { ok: true, skipped: true };
  }

  const audio = bodyStats
    ? { source: 'body-kernels', ...bodyStats.measured, finalVacuumDb: bodyStats.finalVacuumDb }
    : { source: 'node-draft', rmsDb: pkg.audio.rmsDbBefore + pkg.audio.appliedGainDb, peakDb: pkg.audio.peakDb };

  const finalPkg = {
    schema: 'monarch-autonomous-final/v1',
    topic,
    slug,
    style,
    seed,
    durationSec,
    rate,
    fps,
    width,
    height,
    deterministic: true,
    retention: { score: pkg.retention.score, meanRetention: pkg.retention.meanRetention, endHold: pkg.retention.endHold },
    camera: { audit: pkg.camera.audit, shots: pkg.camera.shots.length, whipPans: pkg.camera.whipPans },
    sound: { cueCount: pkg.sound.cueCount, counts: pkg.sound.counts, musicBed: pkg.sound.musicBed },
    audio,
    stages,
    artifacts: {
      package: packagePath,
      draftWav: draftWavPath,
      bodyWav: bodyStats ? join(projectDir, 'monarch-body-mix.wav') : null,
      bodyRender: bodyStats ? join(projectDir, 'monarch-body-render.json') : null,
      manifest: manifestPath,
      mp4: visual?.mp4 ?? null,
      report: reportPath,
    },
    integration: pkg.integration,
  };

  const finalPkgPath = join(projectDir, 'monarch-final-package.json');
  writeFileSync(finalPkgPath, JSON.stringify(finalPkg, null, 2));

  const lines = [];
  lines.push(`# Monarch Autonomous Director — ${topic}`);
  lines.push('');
  lines.push(`Duration ${durationSec}s | style \`${style}\` | seed ${seed} | ${width}x${height} @ ${fps}fps | deterministic.`);
  lines.push('');
  lines.push('## Gates');
  lines.push('');
  lines.push(`- Retention score: **${pkg.retention.score}/100** (mean ${(pkg.retention.meanRetention * 100).toFixed(1)}%, end hold ${(pkg.retention.endHold * 100).toFixed(1)}%)`);
  lines.push(`- Camera audit: **${pkg.camera.audit.ok ? 'PASS' : 'FAIL'}** (${pkg.camera.shots.length} shots, ${pkg.camera.whipPans} whip-pan)`);
  lines.push(`- Sound design: **${pkg.sound.cueCount} cues** on a ${pkg.sound.librarySize}-type library, music bed \`${pkg.sound.musicBed}\``);
  if (bodyStats) {
    lines.push(`- BODY master: **${bodyStats.ok ? 'PASS' : 'FAIL'}** — ${bodyStats.measured.integratedLufs} LUFS, ${bodyStats.measured.truePeakDb} dBTP, vacuum ${bodyStats.finalVacuumDb} dBFS`);
  } else {
    lines.push('- BODY master: skipped (Node draft mix used)');
  }
  lines.push(`- Visual manifest: **${manifest.shots.length} shots / ${manifest.frameCount} frames / ${manifest.cadence.marks.length} cadence marks**`);
  lines.push(`- Final cut: ${visual?.mp4 ? `\`${visual.mp4}\`` : 'skipped (--no-render)'}`);
  lines.push('');
  lines.push('## Artifacts');
  lines.push('');
  for (const [name, path] of Object.entries(finalPkg.artifacts)) {
    if (path) lines.push(`- ${name}: \`${path}\``);
  }
  lines.push('');
  const finalReport = lines.join('\n');
  const finalReportPath = join(projectDir, 'monarch-final-report.md');
  writeFileSync(finalReportPath, finalReport);

  return { finalPkg, finalPkgPath, finalReportPath, projectDir };
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--duration') args.duration = Number(argv[++i]);
    else if (a === '--style') args.style = argv[++i];
    else if (a === '--seed') args.seed = Number(argv[++i]);
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--fps') args.fps = Number(argv[++i]);
    else if (a === '--width') args.width = Number(argv[++i]);
    else if (a === '--height') args.height = Number(argv[++i]);
    else if (a === '--workers') args.workers = Number(argv[++i]);
    else if (a === '--rate') args.rate = Number(argv[++i]);
    else if (a === '--no-body') args.noBody = true;
    else if (a === '--no-render') args.noRender = true;
    else if (a === '--no-music') args.noMusic = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else args._.push(a);
  }
  return args;
}

export function main(argv) {
  const args = parseArgs(argv);
  if (args.help) {
    process.stdout.write(`Monarch Autonomous Director — topic to final cut

Usage:
  node tools/soul/director.mjs "<topic>" [options]

Options:
  --duration <sec>   target duration (default 30)
  --style <name>     tension | wonder | mechanical | emotional | nature
  --seed <n>         deterministic seed (default 7)
  --out <dir>        project output directory (default .cache/monarch-soul/<slug>-<seed>)
  --width <px>       render width (default 1080)
  --height <px>      render height (default 1920)
  --fps <n>          frames per second (default 30)
  --workers <n>      parallel render workers (default 2)
  --no-body          skip BODY kernel render (use Node draft mix)
  --no-render        stop after plan + BODY master + manifest
  --no-music         skip the music bed
`);
    return 0;
  }
  if (!args._.length) throw new Error('topic is required (positional argument)');
  const { finalPkg, finalPkgPath, finalReportPath, projectDir } = direct({
    topic: args._.join(' '),
    durationSec: Number.isFinite(args.duration) && args.duration > 0 ? args.duration : 30,
    style: args.style ?? 'tension',
    seed: Number.isFinite(args.seed) ? args.seed : 7,
    rate: Number.isFinite(args.rate) ? args.rate : 48000,
    fps: Number.isFinite(args.fps) ? args.fps : 30,
    width: Number.isFinite(args.width) ? args.width : 1080,
    height: Number.isFinite(args.height) ? args.height : 1920,
    workers: Number.isFinite(args.workers) ? args.workers : 2,
    music: !args.noMusic,
    body: !args.noBody,
    render: !args.noRender,
    outDir: args.out,
  });
  process.stdout.write(`Monarch final cut ready: ${projectDir}
  retention ${finalPkg.retention.score}/100 | ${finalPkg.sound.cueCount} cues | camera ${finalPkg.camera.audit.ok ? 'PASS' : 'FAIL'}
  audio: ${finalPkg.audio.source} | ${finalPkg.audio.integratedLufs ?? finalPkg.audio.rmsDb} ${finalPkg.audio.integratedLufs ? 'LUFS' : 'dB RMS'}
  visual: ${finalPkg.stages.render.skipped ? 'manifest only' : finalPkg.artifacts.mp4}
  final package: ${finalPkgPath}
  final report: ${finalReportPath}
`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main(process.argv.slice(2)));
}