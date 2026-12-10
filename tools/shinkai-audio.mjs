// Pure `35_shinkai` Emotional Anime Audio Master (40.0s, 48kHz Stereo WAV)
// Features: Soft Rain Patter -> Japanese Railway Crossing Bell (Kan-kan-kan!) + Train Pass -> Soaring RADWIMPS-inspired Piano & Strings Crescendo!
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SHINKAI_DURATION = 40.0;
export const SHINKAI_SAMPLE_RATE = 48000;

export const SHINKAI_VO_CLIPS = [
  { file: '01-rain-night.mp3', startAt: 0.35, speed: 1.15 },      // ~11.4s -> ends 11.75s
  { file: '02-dawn-crossing.mp3', startAt: 12.10, speed: 1.15 },  // ~9.6s  -> ends 21.70s
  { file: '03-cloud-break.mp3', startAt: 22.05, speed: 1.15 },    // ~9.4s  -> ends 31.45s
  { file: '04-rooftop-sunrise.mp3', startAt: 31.80, speed: 1.14 }, // ~7.95s -> ends 39.75s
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

export async function buildShinkaiAudio() {
  const ffmpeg = resolveFfmpeg();
  const voDir = resolve(fileURLToPath(new URL('../.cache/shinkai-vo', import.meta.url)));
  const totalSamples = Math.round(SHINKAI_DURATION * SHINKAI_SAMPLE_RATE);

  const voTrack = new Float32Array(totalSamples);
  for (const clip of SHINKAI_VO_CLIPS) {
    const mp3Path = resolve(voDir, clip.file);
    const pcm = execFileSync(ffmpeg, [
      '-v', 'error', '-i', mp3Path,
      '-filter:a', `atempo=${clip.speed}`,
      '-ac', '1', '-ar', String(SHINKAI_SAMPLE_RATE), '-f', 's16le', 'pipe:1',
    ], { maxBuffer: 32 * 1024 * 1024 });
    const startIdx = Math.round(clip.startAt * SHINKAI_SAMPLE_RATE);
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
  wav.writeUInt32LE(SHINKAI_SAMPLE_RATE, 24);
  wav.writeUInt32LE(SHINKAI_SAMPLE_RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(totalSamples * 4, 40);

  const PI2 = Math.PI * 2;
  // Emotional Japanese Anime Chord Progression (IV -> V -> iii -> vi in Db/C#: F#maj7 -> G#6 -> Fm7 -> A#m7, transposed to warm C major: Fmaj7 -> G6 -> Em7 -> Am9)
  const chords = [
    [174.61, 261.63, 329.63, 392.00, 523.25], // Fmaj7
    [196.00, 293.66, 392.00, 493.88, 587.33], // G6
    [164.81, 246.94, 329.63, 392.00, 493.88], // Em7
    [220.00, 329.63, 392.00, 493.88, 659.25], // Am9
  ];
  const eighth = 60 / 128 / 2; // 128 BPM emotional anime piano arpeggio
  const barDur = eighth * 8;

  let seed = 0x3551A1;
  let rainLp = 0;
  let trainLp = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SHINKAI_SAMPLE_RATE;
    const vo = voTrack[i];
    const fade = Math.min(1, t / 0.25, (SHINKAI_DURATION - t) / 0.90);

    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    rainLp += 0.12 * (white - rainLp);
    trainLp += 0.04 * (white - trainLp);

    const chord = chords[Math.floor(t / barDur) % chords.length];
    const stepIdx = Math.floor(t / eighth);
    const stepPh = (t % eighth) / eighth;
    const noteFreq = chord[(stepIdx % 4) + 1];
    const duck = Math.abs(vo) > 0.02 ? 0.56 : 0.94;

    // Emotional Piano Felt-Hammer Synthesis (fundamental + 2nd + 3rd harmonic with soft exponential decay)
    const pianoVel = t < 11.8 ? 0.042 : t < 21.8 ? 0.052 : 0.068;
    const pEnv = Math.exp(-stepPh * 3.6) * pianoVel * duck;
    const piano = (
      Math.sin(PI2 * noteFreq * t) +
      0.32 * Math.sin(PI2 * noteFreq * 2 * t) * Math.exp(-stepPh * 6) +
      0.10 * Math.sin(PI2 * noteFreq * 3 * t) * Math.exp(-stepPh * 9)
    ) * pEnv;

    // Warm Cello / Strings Swell (grows lush in Acts 3 & 4 when the sun breaks through!)
    const stringLevel = t < 11.8 ? 0.025 : t < 21.8 ? 0.038 : 0.062;
    const stringsL = (
      Math.sin(PI2 * chord[0] * t) * 0.50 +
      Math.sin(PI2 * chord[1] * 0.5 * t) * 0.35 +
      Math.sin(PI2 * chord[2] * t) * 0.25
    ) * stringLevel * duck;
    const stringsR = (
      Math.sin(PI2 * chord[0] * 1.002 * t) * 0.50 +
      Math.sin(PI2 * chord[1] * 0.501 * t) * 0.35 +
      Math.sin(PI2 * chord[3] * t) * 0.24
    ) * stringLevel * duck;

    // Ambient World Foley per Act!
    let fxL = 0;
    let fxR = 0;

    // Act 1 (0.0 -> 11.8s): Gentle Midnight Window Rain Patter
    if (t < 12.2) {
      const rFade = t > 11.2 ? Math.max(0, 1 - (t - 11.2) / 1.0) : 1;
      const rain = rainLp * 0.035 * rFade;
      fxL += rain;
      fxR += rain * 0.92;
    }

    // Act 2 (11.8 -> 21.8s): Iconic Japanese Fumikiri Railway Crossing Bell ("Kan-kan-kan") + Express Train Pass!
    if (t >= 11.9 && t < 19.5) {
      const bellPeriod = 0.52;
      const bp = (t - 11.9) % bellPeriod;
      const bFade = t > 17.5 ? Math.max(0, 1 - (t - 17.5) / 2.0) : 1;
      const bell = (Math.sin(PI2 * 745 * bp) + 0.55 * Math.sin(PI2 * 1188 * bp)) * Math.exp(-bp * 9.5) * 0.048 * bFade;
      fxL += bell * 0.85;
      fxR += bell * 1.05;
    }
    if (t >= 14.2 && t < 19.8) {
      // Express commuter train rhythmic whoosh!
      const env = Math.sin(((t - 14.2) / 5.6) * Math.PI) ** 1.3;
      const clack = Math.exp(-((t * 7.5) % 1) * 8) * 0.035;
      const tr = (trainLp * 0.14 + clack) * env;
      const pan = (t - 14.2) / 5.6; // pans left to right!
      fxL += tr * (1 - pan * 0.6);
      fxR += tr * (0.4 + pan * 0.6);
    }

    // Act 3 Cloud-Break Shimmer (22.0s) & Act 4 Golden Rooftop Crescendo (31.6s)!
    for (const [at, gain] of [[22.0, 0.12], [31.6, 0.15]]) {
      const dt = t - at;
      if (dt >= 0 && dt < 2.2) {
        const sw = Math.min(1, dt * 5) * Math.exp(-dt * 1.3) * gain;
        const ch = Math.sin(PI2 * 523.25 * dt) + 0.8 * Math.sin(PI2 * 659.25 * dt) + 0.7 * Math.sin(PI2 * 783.99 * dt) + 0.5 * Math.sin(PI2 * 1046.5 * dt);
        fxL += ch * sw;
        fxR += ch * sw * 1.04;
      }
    }

    const voice = vo * 1.32;
    const left = Math.tanh((voice + piano * 0.96 + stringsL + fxL) * 1.06) * fade;
    const right = Math.tanh((voice + piano * 1.04 + stringsR + fxR) * 1.06) * fade;

    wav.writeInt16LE(Math.round(left * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(right * 32767), 46 + i * 4);
  }

  return wav;
}
