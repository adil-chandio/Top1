// "Akhri 50 Seconds: Chrono-Paradox" — 50.0s Sci-Fi Anime Audio Master (48kHz Stereo WAV)
// Features:
//  - Act I (0-12s): Rain decelerating into pitch-bend time-stop + sub-bass drop + ticking reverse clock
//  - Act II (12-22s): Holographic UI chirps + crystalline glass crackle + dark Zimmer-style arpeggiator
//  - Act III (22-32s): High-octane zero-gravity synth-orchestral sprint + antigravity boot whooshes
//  - Act IV (32-41.5s): Singularity electromagnetic plasma roar + vacuum silence at 39.8s + crystal fusion chime at 40.3s!
//  - Act V (41.5-50s): Golden time-wave boom + rain resuming + soaring Shinkai sunrise piano & strings!
//  - Plus 12fps RMS lip-sync envelope (`voEnvelope`) exported for real-time anime mouth animation!
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CHRONO_DURATION = 50.0;
export const CHRONO_SAMPLE_RATE = 48000;

export const CHRONO_VO_CLIPS = [
  { file: '01-time-freeze.mp3', startAt: 0.35, speed: 1.19 },    // ~11.29s -> ends 11.64s
  { file: '02-hologram-alert.mp3', startAt: 12.20, speed: 1.12 }, // ~8.93s  -> ends 21.13s
  { file: '03-zero-g-sprint.mp3', startAt: 22.15, speed: 1.12 },  // ~8.43s  -> ends 30.58s
  { file: '04-core-fusion.mp3', startAt: 32.15, speed: 1.15 },    // ~7.93s  -> ends 40.08s
  { file: '05-dawn-restored.mp3', startAt: 41.70, speed: 1.18 },  // ~7.90s  -> ends 49.60s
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

export async function buildChronoAudio() {
  const ffmpeg = resolveFfmpeg();
  const voDir = resolve(fileURLToPath(new URL('../.cache/chrono-vo', import.meta.url)));
  const totalSamples = Math.round(CHRONO_DURATION * CHRONO_SAMPLE_RATE);

  const voTrack = new Float32Array(totalSamples);
  for (const clip of CHRONO_VO_CLIPS) {
    const mp3Path = resolve(voDir, clip.file);
    const pcm = execFileSync(ffmpeg, [
      '-v', 'error', '-i', mp3Path,
      '-filter:a', `atempo=${clip.speed}`,
      '-ac', '1', '-ar', String(CHRONO_SAMPLE_RATE), '-f', 's16le', 'pipe:1',
    ], { maxBuffer: 32 * 1024 * 1024 });
    const startIdx = Math.round(clip.startAt * CHRONO_SAMPLE_RATE);
    const count = pcm.length / 2;
    for (let i = 0; i < count && startIdx + i < totalSamples; i++) {
      voTrack[startIdx + i] += pcm.readInt16LE(i * 2) / 32768;
    }
  }

  // Compute 30fps lip-sync RMS envelope (0..1) for deterministic anime mouth animation
  const envFps = 30;
  const envFrames = Math.ceil(CHRONO_DURATION * envFps);
  const voEnvelope = new Float32Array(envFrames);
  const win = Math.round(CHRONO_SAMPLE_RATE / envFps);
  for (let f = 0; f < envFrames; f++) {
    let sumSq = 0;
    const base = f * win;
    let n = 0;
    for (let k = 0; k < win && base + k < totalSamples; k++) {
      const s = voTrack[base + k];
      sumSq += s * s;
      n++;
    }
    const rms = n ? Math.sqrt(sumSq / n) : 0;
    voEnvelope[f] = Math.min(1, rms * 5.2);
  }

  const wav = Buffer.alloc(44 + totalSamples * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(CHRONO_SAMPLE_RATE, 24);
  wav.writeUInt32LE(CHRONO_SAMPLE_RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(totalSamples * 4, 40);

  const PI2 = Math.PI * 2;
  // Sci-fi minor progression (Acts 1-4: Cm9 -> Abmaj7 -> Fm9 -> G7sus4) -> Triumph Major (Act 5: Cmaj9 -> Fmaj7 -> G6 -> Am9)
  const darkChords = [
    [130.81, 196.00, 233.08, 293.66, 392.00], // Cm9
    [103.83, 155.56, 196.00, 261.63, 311.13], // Abmaj7
    [87.31, 130.81, 174.61, 207.65, 261.63],  // Fm9
    [98.00, 146.83, 196.00, 261.63, 293.66],  // G7sus4
  ];
  const dawnChords = [
    [130.81, 196.00, 246.94, 293.66, 392.00], // Cmaj9
    [174.61, 261.63, 329.63, 392.00, 523.25], // Fmaj7
    [196.00, 293.66, 392.00, 493.88, 587.33], // G6
    [220.00, 329.63, 392.00, 493.88, 659.25], // Am9
  ];

  const sixteenth = 60 / 136 / 4; // 136 BPM sci-fi pulse
  const barDur = sixteenth * 16;

  // Leap whoosh timestamps in Act 3
  const leapTimes = [22.8, 25.4, 28.1, 30.4];

  let seed = 0xC4902099;
  let lpRain = 0;
  let lpRumble = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / CHRONO_SAMPLE_RATE;
    const vo = voTrack[i];
    const fade = Math.min(1, t / 0.20, (CHRONO_DURATION - t) / 0.85);

    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    lpRain += 0.14 * (white - lpRain);
    lpRumble += 0.025 * (white - lpRumble);

    const isDawn = t >= 41.5;
    const chords = isDawn ? dawnChords : darkChords;
    const chord = chords[Math.floor(t / barDur) % chords.length];
    const stepIdx = Math.floor(t / sixteenth);
    const stepPh = (t % sixteenth) / sixteenth;
    const arpFreq = chord[(stepIdx % 4) + 1];

    // Vacuum silence right before crystal fusion (40.15s - 41.45s) for maximum cinematic impact!
    let vacuumMul = 1.0;
    if (t >= 40.15 && t < 41.45) {
      const u = (t - 40.15) / 1.30;
      vacuumMul = u < 0.2 ? 1 - u / 0.2 : u > 0.88 ? (u - 0.88) / 0.12 : 0.04;
    }

    // 1. Sci-Fi Synth Arpeggiator / Dawn Piano
    let arpL = 0;
    let arpR = 0;
    if (!isDawn) {
      const env = Math.exp(-stepPh * 5.8) * (t < 2.2 ? 0.2 : t < 22 ? 0.55 : 0.85);
      const saw = Math.sin(PI2 * arpFreq * t) + 0.45 * Math.sin(PI2 * arpFreq * 2 * t) + 0.2 * Math.sin(PI2 * arpFreq * 3 * t);
      const pan = 0.5 + 0.35 * Math.sin(stepIdx * 1.1);
      arpL = saw * env * 0.065 * (1 - pan * 0.4);
      arpR = saw * env * 0.065 * (0.6 + pan * 0.4);
    } else {
      // Radiant Shinkai sunrise piano in Act V
      const eighth = sixteenth * 2;
      const eIdx = Math.floor(t / eighth);
      const ePh = (t % eighth) / eighth;
      const pFreq = chord[(eIdx % 4) + 1];
      const pEnv = Math.exp(-ePh * 3.8) * 0.11;
      const tone = Math.sin(PI2 * pFreq * t) + 0.32 * Math.sin(PI2 * pFreq * 2 * t) * Math.exp(-ePh * 6);
      arpL = tone * pEnv * 0.95;
      arpR = tone * pEnv * 1.05;
    }

    // 2. Deep Hans-Zimmer Sub-Bass & Lush Strings Pad
    const root = chord[0];
    const padGain = isDawn ? 0.095 : t < 12 ? 0.05 : t < 32 ? 0.075 : 0.095;
    const sub = Math.sin(PI2 * (root * 0.5) * t) * 0.075 + Math.sin(PI2 * root * t) * 0.05;
    const stringsL = (Math.sin(PI2 * chord[1] * t) + 0.6 * Math.sin(PI2 * chord[2] * 1.002 * t)) * padGain * 0.5;
    const stringsR = (Math.sin(PI2 * chord[1] * 0.998 * t) + 0.6 * Math.sin(PI2 * chord[3] * t)) * padGain * 0.5;

    // 3. Reverse / Ticking Chronometer Clock (1 Hz crisp metallic tick during frozen time 2.2s..40.2s)
    let clockTick = 0;
    if (t >= 2.2 && t < 40.2) {
      const cPh = (t * 2.0) % 1; // 2 ticks per second
      if (cPh < 0.08) {
        const hi = (Math.floor(t * 2) % 2 === 0) ? 2650 : 2120;
        clockTick = Math.sin(PI2 * hi * cPh) * Math.exp(-cPh * 58) * 0.09;
      }
    }

    // 4. Act-Specific Cinematic SFX
    let fxL = 0;
    let fxR = 0;

    // Act I: Heavy rain (0..2.2s) -> Time-Stop Tape Brake Drop (2.2..3.4s)!
    if (t < 2.3) {
      const rGain = 0.075;
      fxL += (lpRain * 0.7 + white * 0.18) * rGain;
      fxR += (lpRain * 0.65 - white * 0.18) * rGain;
    } else if (t < 3.6) {
      const u = (t - 2.3) / 1.3;
      const dropFreq = 190 * Math.pow(0.18, u);
      const brake = Math.sin(PI2 * dropFreq * (t - 2.3)) * Math.exp(-u * 2.4) * 0.24;
      fxL += brake;
      fxR += brake;
    }

    // Act II: Hologram Gauntlet UI activation chirps (12.2s..14.8s) + Rift crackle
    if (t >= 12.05 && t < 15.0) {
      const dt = t - 12.05;
      const bIdx = Math.floor(dt * 9);
      const bPh = (dt * 9) % 1;
      if (bIdx < 12 && bPh < 0.45) {
        const fUi = 1180 + ((bIdx * 370) % 1400);
        const ui = Math.sin(PI2 * fUi * bPh) * Math.exp(-bPh * 12) * 0.055;
        fxL += ui * 0.7;
        fxR += ui * 1.1;
      }
    }

    // Act III: Zero-G Sprint Kick Drum + Antigravity Boot Whooshes (22s..32s)
    if (t >= 22.0 && t < 32.0) {
      const beatPh = (t * (136 / 60)) % 1;
      if (beatPh < 0.22) {
        const kickF = 120 * Math.exp(-beatPh * 18) + 42;
        const kick = Math.sin(PI2 * kickF * beatPh) * Math.exp(-beatPh * 12) * 0.16;
        fxL += kick;
        fxR += kick;
      }
      for (let k = 0; k < leapTimes.length; k++) {
        const dt = t - leapTimes[k];
        if (dt >= 0 && dt < 0.55) {
          const u = dt / 0.55;
          const wEnv = Math.sin(Math.PI * u) * 0.13;
          const pan = k % 2 === 0 ? u : 1 - u;
          const jet = (lpRain * 0.8 + Math.sin(PI2 * (240 + 480 * u) * dt) * 0.35) * wEnv;
          fxL += jet * (1 - pan * 0.6);
          fxR += jet * (0.4 + pan * 0.6);
        }
      }
    }

    // Act IV: Singularity Electromagnetic Plasma Roar (32s..40.15s) + Crystal Fusion Bell & Golden Boom (41.25s)!
    if (t >= 32.0 && t < 40.2) {
      const swell = 0.4 + 0.6 * ((t - 32.0) / 8.2);
      const plasma = (lpRumble * 1.8 + Math.sin(PI2 * (68 + 18 * Math.sin(t * 9)) * t) * 0.08) * swell;
      fxL += plasma * 0.14;
      fxR += plasma * 0.14;
    }
    if (t >= 41.15 && t < 43.8) {
      const dt = t - 41.15;
      // Crystal lock chime + massive golden shockwave sub-boom
      const chime = (Math.sin(PI2 * 1046.5 * dt) + 0.6 * Math.sin(PI2 * 1567.98 * dt) + 0.4 * Math.sin(PI2 * 2093.0 * dt)) * Math.exp(-dt * 2.1) * 0.14;
      const boom = Math.sin(PI2 * (95 * Math.exp(-dt * 3.2) + 34) * dt) * Math.exp(-dt * 1.9) * 0.24;
      fxL += chime * 0.95 + boom;
      fxR += chime * 1.05 + boom;
    }

    // Act V: Gentle warm rain & sunrise shimmer restored (42.2s..50.0s)
    if (t >= 42.2) {
      const u = Math.min(1, (t - 42.2) / 1.5);
      const rWarm = lpRain * 0.038 * u;
      const shim = (Math.sin(PI2 * 1318.5 * t) * 0.5 + Math.sin(PI2 * 1567.98 * t) * 0.5) * 0.018 * (0.6 + 0.4 * Math.sin(t * 4.5)) * u;
      fxL += rWarm + shim;
      fxR += rWarm + shim * 1.1;
    }

    // Sidechain ducking under Urdu VO so narration stays crystal clear
    const duck = Math.abs(vo) > 0.018 ? 0.34 : 0.92;
    const musicL = (arpL + sub + stringsL + clockTick) * duck * vacuumMul;
    const musicR = (arpR + sub + stringsR + clockTick) * duck * vacuumMul;
    const sfxScale = (Math.abs(vo) > 0.018 ? 0.52 : 1.0);

    const outL = Math.tanh((vo * 1.38 + musicL + fxL * sfxScale) * 1.08) * fade;
    const outR = Math.tanh((vo * 1.38 + musicR + fxR * sfxScale) * 1.08) * fade;

    const off = 44 + i * 4;
    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(outL * 32767))), off);
    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(outR * 32767))), off + 2);
  }

  return { wav, voEnvelope, envFps };
}
