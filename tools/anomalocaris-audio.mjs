// Kurzgesagt-Style Atmospheric Science Synth & Underwater Scale-Dive Audio Master (48kHz Stereo WAV)
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ANOM_DURATION = 51.0;
export const ANOM_SAMPLE_RATE = 48000;

export const ANOM_VO_CLIPS = [
  { file: '01-hook.mp3', startAt: 0.45 },   // 0.45 -> 12.57s
  { file: '02-scale.mp3', startAt: 13.05 }, // 13.05 -> 25.01s
  { file: '03-eye.mp3', startAt: 25.85 },   // 25.85 -> 37.61s
  { file: '04-jaw.mp3', startAt: 38.20 },   // 38.20 -> 50.24s
];

export const ANOM_SFX = [
  { at: 0.45, type: 'sonarPing' },     // 500 MYA timeline pill pop
  { at: 7.40, type: 'glowReveal' },    // Anomalocaris silhouette -> glowing full reveal!
  { at: 10.20, type: 'pillPop' },      // Name badge "ANOMALOCARIS"
  { at: 13.10, type: 'pillPop' },      // "Ajeeb Jheenga (Strange Shrimp)"
  { at: 17.50, type: 'rulerSnap' },    // ~1.0 METER scale bar
  { at: 20.60, type: 'bubbleIn' },     // Stickman Scuba Diver swims in!
  { at: 24.90, type: 'zoomDive' },     // Logarithmic Y1 Scale-Dive INTO Compound Eye!
  { at: 29.80, type: 'lensSparkle' },  // 16,000+ Hexagonal Lenses light up in staggered cascade!
  { at: 37.55, type: 'zoomPull' },     // Scale Pull-out to Circular Saw Mouth & Raptorial Arms!
  { at: 41.80, type: 'jawSnap' },      // Circular pineapple-ring jaw iris snap + spiky arm grab!
  { at: 46.20, type: 'apexChord' },    // "EARTH'S FIRST SUPER-PREDATOR" finale badge!
];

function resolveFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    const py = resolve(fileURLToPath(new URL('../.venv/bin/python', import.meta.url)));
    return execFileSync(py, ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8' }).trim();
  }
}

export async function buildAnomalocarisAudio() {
  const ffmpeg = resolveFfmpeg();
  const voDir = resolve(fileURLToPath(new URL('../.cache/anomalocaris-vo', import.meta.url)));
  const totalSamples = Math.round(ANOM_DURATION * ANOM_SAMPLE_RATE);

  const voTrack = new Float32Array(totalSamples);
  for (const clip of ANOM_VO_CLIPS) {
    const mp3Path = resolve(voDir, clip.file);
    const pcm = execFileSync(ffmpeg, [
      '-v', 'error', '-i', mp3Path,
      '-ac', '1', '-ar', String(ANOM_SAMPLE_RATE), '-f', 's16le', 'pipe:1',
    ], { maxBuffer: 32 * 1024 * 1024 });
    const startIdx = Math.round(clip.startAt * ANOM_SAMPLE_RATE);
    const count = pcm.length / 2;
    for (let i = 0; i < count && startIdx + i < totalSamples; i++) {
      voTrack[startIdx + i] += pcm.readInt16LE(i * 2) / 32768;
    }
  }

  const wav = Buffer.alloc(44 + totalSamples * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(ANOM_SAMPLE_RATE, 24);
  wav.writeUInt32LE(ANOM_SAMPLE_RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(totalSamples * 4, 40);

  const PI2 = Math.PI * 2;
  // Kurzgesagt Epic-Curious Arpeggio (Epic Mountain inspired warm analog pluck + deep sub pad)
  // C minor -> Ab major -> Eb major -> Bb major progression
  const chords = [
    [130.81, 196.00, 261.63, 311.13, 392.00], // Cm9
    [103.83, 155.56, 207.65, 261.63, 311.13], // Abmaj7
    [155.56, 233.08, 311.13, 392.00, 466.16], // Ebmaj7
    [116.54, 174.61, 233.08, 293.66, 349.23], // Bb6
  ];
  const arpStep = 60 / 112 / 2; // 112 BPM eighth notes
  const barDur = arpStep * 8;

  let seed = 0x500C4B;
  let lp = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / ANOM_SAMPLE_RATE;
    const vo = voTrack[i];
    const fade = Math.min(1, t / 0.25, (ANOM_DURATION - t) / 0.85);

    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    lp += 0.06 * (white - lp);

    const chord = chords[Math.floor(t / barDur) % chords.length];
    const stepIdx = Math.floor(t / arpStep);
    const stepPh = (t % arpStep) / arpStep;
    const noteFreq = chord[(stepIdx % 4) + 1];

    // Duck music gently when VO is speaking so narration stays crystal clear
    const duck = Math.abs(vo) > 0.02 ? 0.58 : 0.92;

    // Warm Kurzgesagt bell-pluck + deep ocean pad
    const padL = (Math.sin(PI2 * chord[0] * t) * 0.045 + Math.sin(PI2 * chord[1] * 0.5 * t) * 0.032) * duck;
    const padR = (Math.sin(PI2 * chord[0] * 1.002 * t) * 0.045 + Math.sin(PI2 * chord[2] * 0.5 * t) * 0.030) * duck;

    const pluckEnv = Math.exp(-stepPh * 5.2) * 0.042 * duck;
    const pluckL = (Math.sin(PI2 * noteFreq * t) + 0.25 * Math.sin(PI2 * noteFreq * 2 * t)) * pluckEnv;
    const pluckR = (Math.sin(PI2 * noteFreq * 1.003 * t + 0.5) + 0.25 * Math.sin(PI2 * noteFreq * 2 * t)) * pluckEnv;

    // SFX Layer
    let fxL = 0;
    let fxR = 0;
    for (const ev of ANOM_SFX) {
      const dt = t - ev.at;
      if (dt < 0 || dt > 1.8) continue;

      if (ev.type === 'sonarPing') {
        if (dt < 1.1) {
          const s = Math.sin(PI2 * 880 * dt) * Math.exp(-dt * 4.2) * 0.14;
          fxL += s;
          fxR += s * 0.85;
        }
      } else if (ev.type === 'pillPop' || ev.type === 'rulerSnap') {
        if (dt < 0.18) {
          const f = 420 + 520 * (dt / 0.18);
          const p = Math.sin(PI2 * f * dt) * Math.exp(-dt * 22) * 0.18;
          fxL += p;
          fxR += p;
        }
      } else if (ev.type === 'glowReveal' || ev.type === 'apexChord') {
        if (dt < 1.5) {
          const env = Math.min(1, dt * 8) * Math.exp(-dt * 1.8) * 0.12;
          const shimmer = Math.sin(PI2 * 523.25 * dt) + 0.7 * Math.sin(PI2 * 659.25 * dt) + 0.6 * Math.sin(PI2 * 783.99 * dt);
          fxL += shimmer * env;
          fxR += shimmer * env * 1.04;
        }
      } else if (ev.type === 'bubbleIn') {
        for (const bOff of [0, 0.11, 0.23, 0.34]) {
          const bd = dt - bOff;
          if (bd >= 0 && bd < 0.09) {
            const bf = 340 + 620 * (bd / 0.09);
            const b = Math.sin(PI2 * bf * bd) * Math.exp(-bd * 30) * 0.14;
            fxL += b;
            fxR += b * 0.9;
          }
        }
      } else if (ev.type === 'zoomDive' || ev.type === 'zoomPull') {
        // Signature Y1 Scale-Transition Whoosh + Sub Swell!
        if (dt < 1.35) {
          const curve = Math.sin((dt / 1.35) * Math.PI) ** 1.4;
          const f0 = ev.type === 'zoomDive' ? 140 + 480 * (dt / 1.35) : 620 - 460 * (dt / 1.35);
          const sweep = (lp * 0.85 + Math.sin(PI2 * f0 * dt) * 0.28) * curve * 0.28;
          fxL += sweep * 1.05;
          fxR += sweep * 0.92;
        }
      } else if (ev.type === 'lensSparkle') {
        // Staggered crystalline chimes as ommatidia facets light up!
        for (let k = 0; k < 7; k++) {
          const kd = dt - k * 0.085;
          if (kd >= 0 && kd < 0.35) {
            const cf = 1046.5 + k * 140;
            const ch = Math.sin(PI2 * cf * kd) * Math.exp(-kd * 11) * 0.09;
            fxL += k % 2 === 0 ? ch : ch * 0.6;
            fxR += k % 2 === 1 ? ch : ch * 0.6;
          }
        }
      } else if (ev.type === 'jawSnap') {
        if (dt < 0.38) {
          const snap = Math.sin(PI2 * (92 * dt + 18 * (1 - Math.exp(-28 * dt)))) * Math.exp(-dt * 14) * 0.34;
          const click = white * Math.exp(-dt * 55) * 0.22;
          fxL += snap + click;
          fxR += snap + click * 0.95;
        }
      }
    }

    const voice = vo * 1.30;
    const left = Math.tanh((voice + padL + pluckL + fxL) * 1.08) * fade;
    const right = Math.tanh((voice + padR + pluckR + fxR) * 1.08) * fade;

    wav.writeInt16LE(Math.round(left * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(right * 32767), 46 + i * 4);
  }

  return wav;
}
