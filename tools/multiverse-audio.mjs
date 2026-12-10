// Multiverse Odyssey Audio Master (48kHz Stereo WAV + Era-Adaptive Synth Score + Signature Transition Foley)
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MULTI_DURATION = 56.0;
export const MULTI_SAMPLE_RATE = 48000;

export const MULTI_VO_CLIPS = [
  { file: '01-kinetic-story.mp3', startAt: 0.45 }, // 0.45 -> 12.01s
  { file: '02-vox.mp3', startAt: 12.80 },          // 12.80 -> 22.08s
  { file: '03-kurzgesagt.mp3', startAt: 22.85 },   // 22.85 -> 32.93s
  { file: '04-3b1b.mp3', startAt: 33.75 },         // 33.75 -> 42.11s
  { file: '05-8bit-shinkai.mp3', startAt: 42.90 }, // 42.90 -> 54.14s
];

export const MULTI_SFX = [
  { at: 0.35, type: 'kineticSlam' },   // Y5 Kinetic Type Page 1 slam
  { at: 2.15, type: 'wipeSnap' },      // Y5 Color Ribbon Wipe
  { at: 4.10, type: 'wipeSnap' },      // Wipe into Y4 Storytime Desk!
  { at: 10.45, type: 'portalButton' }, // Stickman slams glowing red Time-Portal button!
  { at: 12.15, type: 'voxSlap' },      // Signature TRANSITIONS.vox_slap paper drop!
  { at: 16.40, type: 'markerSwipe' },  // Vox highlighter & red circle sweep!
  { at: 22.15, type: 'kzBloom' },      // Signature TRANSITIONS.kzBloom golden flare!
  { at: 27.50, type: 'sonarPing' },    // Kurzgesagt glowing ocean ping
  { at: 33.00, type: 'cardFlip' },     // Signature TRANSITIONS.cardFlip 3D flip into 3Blue1Brown!
  { at: 37.80, type: 'mathChime' },    // Equation TransformMatchingTex chime!
  { at: 42.20, type: 'pixelWarp' },    // NES 8-Bit Warp Pipe / Coin jump!
  { at: 45.20, type: 'coinJump' },     // 8-Bit Mario-style Stickman brick coin hit!
  { at: 47.60, type: 'shinkaiBloom' }, // Golden Sunburst Bloom into 35_shinkai Sky!
  { at: 51.80, type: 'finaleChord' },  // Grand Multiverse Finale Chord!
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

export async function buildMultiverseAudio({ writeEnvPath = null } = {}) {
  const ffmpeg = resolveFfmpeg();
  const voDir = resolve(fileURLToPath(new URL('../.cache/multiverse-vo', import.meta.url)));
  const totalSamples = Math.round(MULTI_DURATION * MULTI_SAMPLE_RATE);

  const voTrack = new Float32Array(totalSamples);
  for (const clip of MULTI_VO_CLIPS) {
    const mp3Path = resolve(voDir, clip.file);
    const pcm = execFileSync(ffmpeg, [
      '-v', 'error', '-i', mp3Path,
      '-ac', '1', '-ar', String(MULTI_SAMPLE_RATE), '-f', 's16le', 'pipe:1',
    ], { maxBuffer: 32 * 1024 * 1024 });
    const startIdx = Math.round(clip.startAt * MULTI_SAMPLE_RATE);
    const count = pcm.length / 2;
    for (let i = 0; i < count && startIdx + i < totalSamples; i++) {
      voTrack[startIdx + i] += pcm.readInt16LE(i * 2) / 32768;
    }
  }

  // Export 24fps RMS envelope for Y4 Storytime lip-sync!
  const envFrames = Math.round(MULTI_DURATION * 24);
  const spf = Math.floor(MULTI_SAMPLE_RATE / 24);
  const voEnv = new Array(envFrames).fill(0);
  let peakRms = 0.001;
  for (let f = 0; f < envFrames; f++) {
    let sumSq = 0;
    const base = f * spf;
    for (let k = 0; k < spf && base + k < totalSamples; k++) {
      const v = voTrack[base + k];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / spf);
    voEnv[f] = rms;
    if (rms > peakRms) peakRms = rms;
  }
  const normEnv = voEnv.map((v) => Number(Math.min(1, v / (peakRms * 0.72)).toFixed(3)));
  if (writeEnvPath) {
    await writeFile(writeEnvPath, `// Auto-generated 24fps Urdu VO RMS envelope for Multiverse Odyssey\nexport const MULTI_VO_ENV = ${JSON.stringify(normEnv)};\n`);
  }

  const wav = Buffer.alloc(44 + totalSamples * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(MULTI_SAMPLE_RATE, 24);
  wav.writeUInt32LE(MULTI_SAMPLE_RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(totalSamples * 4, 40);

  const PI2 = Math.PI * 2;
  const chords = [
    [130.81, 196.00, 261.63, 329.63, 392.00], // Cmaj7
    [174.61, 220.00, 261.63, 349.23, 440.00], // Fmaj7
    [110.00, 164.81, 220.00, 261.63, 329.63], // Am7
    [146.83, 196.00, 246.94, 293.66, 392.00], // G6
  ];
  const stepDur = 60 / 120 / 2; // 120 BPM eighth notes
  const barDur = stepDur * 8;

  let seed = 0x77A5C3;
  let lp = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / MULTI_SAMPLE_RATE;
    const vo = voTrack[i];
    const fade = Math.min(1, t / 0.2, (MULTI_DURATION - t) / 0.9);

    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    lp += 0.08 * (white - lp);

    const chord = chords[Math.floor(t / barDur) % chords.length];
    const stepIdx = Math.floor(t / stepDur);
    const stepPh = (t % stepDur) / stepDur;
    const arpFreq = chord[(stepIdx % 4) + 1];
    const duck = Math.abs(vo) > 0.02 ? 0.56 : 0.95;

    // Era-adaptive instrument timbre!
    let musL = 0;
    let musR = 0;
    if (t >= 42.35 && t < 47.75) {
      // 14_8bit Era: Authentic NES Square-Wave Chiptune Arpeggio + Triangle Bass!
      const sq = Math.sin(PI2 * arpFreq * 2 * t) >= 0 ? 1 : -1;
      const tri = (2 / Math.PI) * Math.asin(Math.sin(PI2 * chord[0] * t));
      const env = Math.exp(-stepPh * 4.5) * 0.045 * duck;
      musL = (sq * env + tri * 0.048 * duck);
      musR = (sq * env * 0.9 + tri * 0.048 * duck);
    } else if (t >= 47.75) {
      // 35_shinkai Era: Soaring RADWIMPS-inspired Piano/Strings Shimmer Pad!
      const pad = (
        Math.sin(PI2 * chord[0] * t) * 0.45 +
        Math.sin(PI2 * chord[2] * t) * 0.35 +
        Math.sin(PI2 * chord[3] * t) * 0.32 +
        Math.sin(PI2 * chord[4] * 2 * t) * 0.18
      ) * 0.068 * duck;
      const bell = Math.sin(PI2 * arpFreq * 2 * t) * Math.exp(-stepPh * 3.2) * 0.042 * duck;
      musL = pad + bell;
      musR = pad * 1.03 + bell * 0.85;
    } else {
      // Modern Explainer/Vox/Kurzgesagt/3b1b Warm Pluck + Sub Bass
      const pad = (Math.sin(PI2 * chord[0] * t) * 0.045 + Math.sin(PI2 * chord[2] * 0.5 * t) * 0.032) * duck;
      const pluck = (Math.sin(PI2 * arpFreq * t) + 0.3 * Math.sin(PI2 * arpFreq * 2 * t)) * Math.exp(-stepPh * 5.8) * 0.045 * duck;
      musL = pad + pluck;
      musR = pad * 1.02 + pluck * 0.92;
    }

    // Signature Transition & Action SFX
    let fxL = 0;
    let fxR = 0;
    for (const ev of MULTI_SFX) {
      const dt = t - ev.at;
      if (dt < 0 || dt > 1.8) continue;

      if (ev.type === 'kineticSlam' || ev.type === 'portalButton') {
        if (dt < 0.32) {
          const sub = Math.sin(PI2 * (110 * dt + 14 * (1 - Math.exp(-26 * dt)))) * Math.exp(-dt * 12) * 0.34;
          const click = white * Math.exp(-dt * 45) * 0.18;
          fxL += sub + click;
          fxR += sub + click;
        }
      } else if (ev.type === 'wipeSnap' || ev.type === 'cardFlip') {
        if (dt < 0.45) {
          const sw = lp * Math.sin((dt / 0.45) * Math.PI) * 0.32;
          fxL += sw * 1.1;
          fxR += sw * 0.85;
        }
      } else if (ev.type === 'voxSlap') {
        // Crisp cardboard slap onto wooden desk
        if (dt < 0.28) {
          const slap = (white * 0.65 + Math.sin(PI2 * 185 * dt) * 0.45) * Math.exp(-dt * 24) * 0.32;
          fxL += slap;
          fxR += slap * 0.92;
        }
      } else if (ev.type === 'markerSwipe') {
        if (dt < 0.40) {
          const mk = lp * Math.exp(-dt * 7) * 0.18;
          fxL += mk;
          fxR += mk * 1.1;
        }
      } else if (ev.type === 'kzBloom' || ev.type === 'shinkaiBloom' || ev.type === 'finaleChord') {
        if (dt < 1.6) {
          const env = Math.min(1, dt * 7) * Math.exp(-dt * 1.7) * 0.14;
          const ch = Math.sin(PI2 * 523.25 * dt) + 0.75 * Math.sin(PI2 * 659.25 * dt) + 0.65 * Math.sin(PI2 * 783.99 * dt) + 0.45 * Math.sin(PI2 * 1046.5 * dt);
          fxL += ch * env;
          fxR += ch * env * 1.05;
        }
      } else if (ev.type === 'sonarPing' || ev.type === 'mathChime') {
        if (dt < 0.9) {
          const p = Math.sin(PI2 * 987.77 * dt) * Math.exp(-dt * 5.2) * 0.14;
          fxL += p;
          fxR += p * 0.88;
        }
      } else if (ev.type === 'pixelWarp') {
        // Classic 3-step 8-bit pipe warp down!
        for (let k = 0; k < 3; k++) {
          const kd = dt - k * 0.11;
          if (kd >= 0 && kd < 0.09) {
            const f = 540 - k * 130;
            const sq = (Math.sin(PI2 * f * kd) >= 0 ? 1 : -1) * 0.16;
            fxL += sq;
            fxR += sq;
          }
        }
      } else if (ev.type === 'coinJump') {
        // Classic B5 -> E6 8-bit coin ding!
        if (dt < 0.42) {
          const cf = dt < 0.09 ? 987.77 : 1318.51;
          const sq = (Math.sin(PI2 * cf * dt) >= 0 ? 1 : -1) * Math.exp(-dt * 6.5) * 0.16;
          fxL += sq;
          fxR += sq;
        }
      }
    }

    const voice = vo * 1.30;
    const left = Math.tanh((voice + musL + fxL) * 1.08) * fade;
    const right = Math.tanh((voice + musR + fxR) * 1.08) * fade;

    wav.writeInt16LE(Math.round(left * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(right * 32767), 46 + i * 4);
  }

  return { wav, normEnv };
}
