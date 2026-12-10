// ONE SECOND — score + transition Foley (48 kHz stereo, pure code, no samples).
// Era-adaptive: measured pad for the storm/heart, bright plucks for light/orbit,
// full string-pad finale for the sky.
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const SECOND_DURATION = 54.0;
export const SECOND_SR = 48000;

const TAU = Math.PI * 2;

export const SECOND_SFX = [
  { at: 0.10, type: 'typeSlam' },
  { at: 1.05, type: 'shimmer' },
  { at: 3.98, type: 'wipeSwish' },
  { at: 4.12, type: 'shatter' },
  { at: 5.05, type: 'thunder' },
  { at: 6.30, type: 'thunder', gain: 0.45 },
  { at: 11.42, type: 'heartKick' },
  { at: 11.78, type: 'pulseRip' },
  { at: 12.42, type: 'heartKick' },
  { at: 13.42, type: 'heartKick', gain: 0.6 },
  { at: 14.42, type: 'heartKick', gain: 0.5 },
  { at: 15.42, type: 'heartKick', gain: 0.42 },
  { at: 16.42, type: 'heartKick', gain: 0.34 },
  { at: 17.42, type: 'heartKick', gain: 0.3 },
  { at: 18.42, type: 'heartKick', gain: 0.26 },
  { at: 19.45, type: 'feather' },
  { at: 21.10, type: 'wingBurst' },
  { at: 27.15, type: 'prism' },
  { at: 28.60, type: 'photon' },
  { at: 34.95, type: 'crush' },
  { at: 36.20, type: 'orbitChime' },
  { at: 42.70, type: 'sunburst' },
  { at: 48.00, type: 'finalChord' },
  { at: 52.20, type: 'finalChord', gain: 0.5 },
];

function resolveFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    try {
      return execFileSync('/tmp/py/bin/python3', ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8' }).trim();
    } catch {
      return '/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2';
    }
  }
}

export async function buildSecondAudio() {
  const total = Math.round(SECOND_DURATION * SECOND_SR);
  const L = new Float32Array(total);
  const R = new Float32Array(total);

  const PI2 = TAU;

  // chord bed: A-minor leaning, rising as the film climbs
  const barDur = 60 / 96 * 4; // 96 BPM, 4 beats per bar
  const chords = [
    [110.0, 164.81, 220.0, 261.63], // Am7
    [98.0, 146.83, 196.0, 246.94], // G
    [130.81, 196.0, 261.63, 329.63], // C
    [87.31, 130.81, 174.61, 220.0], // F
  ];

  let seed = 0x51C0DE;
  let lp = 0;
  let lp2 = 0;

  for (let i = 0; i < total; i++) {
    const t = i / SECOND_SR;
    const fade = Math.min(1, t / 0.6, (SECOND_DURATION - t) / 1.4);

    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    lp += 0.06 * (white - lp);
    lp2 += 0.18 * (white - lp2);

    const barIdx = Math.floor(t / barDur) % chords.length;
    const chord = chords[barIdx];
    const stepDur = barDur / 8;
    const stepIdx = Math.floor(t / stepDur);
    const stepPh = (t % stepDur) / stepDur;
    const arp = chord[(stepIdx % 4)];

    // era timbre
    let mL = 0;
    let mR = 0;
    if (t < 11.75) {
      // storm: low drone + heartbeat pulse + wind noise
      const drone = (Math.sin(PI2 * chord[0] * 0.5 * t) * 0.055 + Math.sin(PI2 * chord[1] * 0.5 * t) * 0.028);
      const wind = lp * Math.sin(t * 0.7) * 0.16;
      const pulse = Math.exp(-((t % 1.0) * 6.0)) * Math.sin(PI2 * 62 * t) * 0.10;
      mL = drone + wind + pulse;
      mR = drone * 1.02 + wind * 0.86 + pulse * 0.94;
    } else if (t < 19.45) {
      // heart: sub thump + soft pad, no arp
      const pad = (Math.sin(PI2 * chord[0] * t) * 0.038 + Math.sin(PI2 * chord[2] * t) * 0.026);
      const thump = Math.exp(-((t % 1.0) * 8.0)) * Math.sin(PI2 * 48 * t) * 0.16;
      mL = pad + thump;
      mR = pad * 1.03 + thump;
    } else if (t < 27.15) {
      // macro nature: airy plucks, wide stereo, tiny bell
      const pluck = (Math.sin(PI2 * arp * 2 * t) + 0.35 * Math.sin(PI2 * arp * 3 * t)) * Math.exp(-stepPh * 6.2) * 0.042;
      const air = lp2 * 0.05 * (0.5 + 0.5 * Math.sin(t * 1.7));
      mL = pluck + air * 1.2;
      mR = pluck * 0.82 + air;
    } else if (t < 34.95) {
      // light: bright shimmering arp, wider intervals
      const sh = Math.sin(PI2 * arp * 4 * t) * Math.exp(-stepPh * 4.0) * 0.030;
      const glass = Math.sin(PI2 * chord[3] * 2 * t) * 0.022;
      const pad = Math.sin(PI2 * chord[0] * t) * 0.030;
      mL = sh + glass + pad;
      mR = sh * 0.85 + glass * 1.1 + pad * 1.02;
    } else if (t < 42.70) {
      // orbital: clockwork 8ths, ticking
      const tick = Math.exp(-stepPh * 22) * (white * 0.5 + Math.sin(PI2 * 1200 * t) * 0.3) * 0.05;
      const bass = Math.sin(PI2 * chord[0] * 0.5 * t) * 0.055;
      const arpN = Math.sin(PI2 * arp * 2 * t) * Math.exp(-stepPh * 3.2) * 0.028;
      mL = tick * 0.7 + bass + arpN;
      mR = tick * 1.1 + bass * 1.02 + arpN * 0.9;
    } else {
      // finale: full pad + bells, the film exhales
      const pad =
        Math.sin(PI2 * chord[0] * t) * 0.052 +
        Math.sin(PI2 * chord[1] * t) * 0.036 +
        Math.sin(PI2 * chord[2] * t) * 0.030 +
        Math.sin(PI2 * chord[3] * 0.5 * t) * 0.026;
      const bell = Math.sin(PI2 * arp * 2 * t) * Math.exp(-stepPh * 2.6) * 0.034;
      mL = pad + bell * 1.1;
      mR = pad * 1.04 + bell * 0.84;
    }

    // per-era level trim so no world drops out of the mix
    // (measured RMS: macro was ~6 dB under the rest before this)
    let eraGain = 1.0;
    if (t >= 19.45 && t < 27.15) eraGain = 3.15;
    else if (t >= 27.15 && t < 34.95) eraGain = 1.57;
    else if (t >= 34.95 && t < 42.70) eraGain = 0.72;
    else if (t >= 42.70) eraGain = 0.92;

    // ── Foley ────────────────────────────────────────────────────────────
    let fL = 0;
    let fR = 0;
    for (const ev of SECOND_SFX) {
      const dt = t - ev.at;
      if (dt < 0 || dt > 2.2) continue;
      const g = ev.gain ?? 1;

      switch (ev.type) {
        case 'typeSlam': {
          if (dt < 0.4) {
            const sub = Math.sin(PI2 * (96 * dt + 18 * (1 - Math.exp(-30 * dt)))) * Math.exp(-dt * 11) * 0.30;
            fL += sub + white * Math.exp(-dt * 60) * 0.10;
            fR += sub + white * Math.exp(-dt * 60) * 0.10;
          }
          break;
        }
        case 'shimmer': {
          if (dt < 0.9) {
            const env = Math.sin((dt / 0.9) * Math.PI);
            const s = (Math.sin(PI2 * 2093 * dt) + Math.sin(PI2 * 3136 * dt) * 0.6) * env * 0.03;
            fL += s;
            fR += s * 0.8;
          }
          break;
        }
        case 'wipeSwish': {
          if (dt < 0.5) fL += lp * Math.sin((dt / 0.5) * Math.PI) * 0.22;
          if (dt < 0.5) fR += lp * Math.sin((dt / 0.5) * Math.PI) * 0.16;
          break;
        }
        case 'shatter': {
          if (dt < 1.1) {
            const env = Math.exp(-dt * 4.2);
            const shards = lp2 * env * 0.26;
            const glass = (Math.sin(PI2 * 2800 * dt) * 0.4 + Math.sin(PI2 * 4100 * dt) * 0.3) * Math.exp(-dt * 7) * 0.08;
            fL += shards * 0.9 + glass;
            fR += shards * 1.1 + glass;
          }
          break;
        }
        case 'thunder': {
          if (dt < 2.2) {
            const env = Math.exp(-dt * 1.3) * (1 - Math.exp(-dt * 22));
            const rumble = lp * env * 0.85 * g;
            const crack = Math.exp(-dt * 9) * white * 0.14 * g;
            fL += rumble + crack;
            fR += rumble * 0.94 + crack * 0.8;
          }
          break;
        }
        case 'heartKick': {
          if (dt < 0.45) {
            const f = 58 - 18 * Math.min(1, dt * 6);
            const s = Math.sin(PI2 * f * dt) * Math.exp(-dt * 13) * 0.26;
            fL += s * g;
            fR += s * g;
          }
          break;
        }
        case 'pulseRip': {
          if (dt < 0.7) {
            const env = Math.exp(-dt * 6);
            const s = (Math.sin(PI2 * 1320 * dt) + Math.sin(PI2 * 1980 * dt) * 0.5) * env * 0.10;
            const swoosh = lp2 * env * 0.16;
            fL += s + swoosh;
            fR += s * 0.85 + swoosh;
          }
          break;
        }
        case 'feather': {
          if (dt < 0.8) {
            const env = Math.sin((dt / 0.8) * Math.PI);
            const s = lp2 * env * 0.20;
            fL += s;
            fR += s * 0.7;
          }
          break;
        }
        case 'wingBurst': {
          if (dt < 0.6) {
            // a wingbeat train: 6 fast flaps
            for (let k = 0; k < 6; k++) {
              const kd = dt - k * 0.072;
              if (kd >= 0 && kd < 0.05) {
                fL += lp2 * Math.exp(-kd * 60) * 0.18;
                fR += lp2 * Math.exp(-kd * 60) * 0.14;
              }
            }
          }
          break;
        }
        case 'prism': {
          if (dt < 1.0) {
            const env = Math.exp(-dt * 3.4) * Math.min(1, dt * 30);
            const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
            let s = 0;
            notes.forEach((n, i) => { s += Math.sin(PI2 * n * dt) * Math.exp(-dt * (2.0 + i * 0.5)) * 0.05; });
            fL += s * env * 4;
            fR += s * env * 3.4;
          }
          break;
        }
        case 'photon': {
          if (dt < 1.2) {
            const sweep = 400 + dt * 2600;
            const s = Math.sin(PI2 * sweep * dt) * Math.exp(-dt * 2.6) * 0.06;
            fL += s;
            fR += s * 1.1;
          }
          break;
        }
        case 'crush': {
          if (dt < 0.9) {
            const e = dt < 0.45 ? Math.exp(-dt * 2.2) : Math.exp(-(0.45 - (dt - 0.45)) * 2.2);
            const s = Math.sin(PI2 * (60 + 120 * Math.exp(-dt * 8)) * dt) * e * 0.32;
            fL += s;
            fR += s;
            fL += lp * Math.exp(-dt * 3) * 0.12;
            fR += lp * Math.exp(-dt * 3) * 0.12;
          }
          break;
        }
        case 'orbitChime': {
          if (dt < 1.4) {
            const s = (Math.sin(PI2 * 880 * dt) * 0.55 + Math.sin(PI2 * 1320 * dt) * 0.35) * Math.exp(-dt * 3.0) * 0.10;
            fL += s;
            fR += s * 0.9;
          }
          break;
        }
        case 'sunburst': {
          if (dt < 2.0) {
            const env = Math.min(1, dt * 5) * Math.exp(-dt * 1.5);
            const ch =
              Math.sin(PI2 * 261.63 * dt) * 0.8 +
              Math.sin(PI2 * 329.63 * dt) * 0.7 +
              Math.sin(PI2 * 392.0 * dt) * 0.6 +
              Math.sin(PI2 * 523.25 * dt) * 0.5;
            fL += ch * env * 0.10;
            fR += ch * env * 0.106;
          }
          break;
        }
        case 'finalChord': {
          if (dt < 2.2) {
            const env = Math.min(1, dt * 3.5) * Math.exp(-dt * 1.1);
            const ch =
              Math.sin(PI2 * 174.61 * dt) * 0.7 +
              Math.sin(PI2 * 261.63 * dt) * 0.55 +
              Math.sin(PI2 * 349.23 * dt) * 0.5 +
              Math.sin(PI2 * 523.25 * dt) * 0.4;
            fL += ch * env * 0.11 * g;
            fR += ch * env * 0.115 * g;
          }
          break;
        }
        default:
          break;
      }
    }

    // gentle side-chain against the type hits so they read
    const duck = 1.0;
    L[i] = Math.tanh((mL * eraGain + fL) * 1.06) * fade * duck;
    R[i] = Math.tanh((mR * eraGain + fR) * 1.06) * fade * duck;
  }

  // soft-clip safety + light stereo width
  const wav = Buffer.alloc(44 + total * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SECOND_SR, 24);
  wav.writeUInt32LE(SECOND_SR * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(total * 4, 40);
  for (let i = 0; i < total; i++) {
    wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }

  // master to a temp mp3-free 48k wav, loudness-normalised through ffmpeg
  const dir = await mkdtemp(join(tmpdir(), 'second-audio-'));
  const rawPath = join(dir, 'raw.wav');
  const outPath = join(dir, 'master.wav');
  const { writeFile } = await import('node:fs/promises');
  await writeFile(rawPath, wav);
  const ffmpeg = resolveFfmpeg();
  execFileSync(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', rawPath,
    '-af', 'loudnorm=I=-14.5:TP=-1.4:LRA=9,alimiter=limit=0.708:level=disabled',
    '-ar', '48000', '-ac', '2', outPath,
  ], { stdio: 'inherit' });
  const { readFile } = await import('node:fs/promises');
  const master = await readFile(outPath);
  await rm(dir, { recursive: true, force: true });
  return { wav: master };
}
