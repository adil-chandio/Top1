// "THE CONTROLLED MONSTER" — 36.0s Dark Cinematic Philosophy Anime Audio Master (48kHz Stereo WAV)
// Vibe & Sound Design matched 1:1 to the exact script:
//   - Deep slowed dark-trap / Hans-Zimmer sub-bass drone + eerie minor cello + midnight rain & distant thunder
//   - Heartbeat tension pulse under "A rabbit is harmless... we call it weak"
//   - Volcanic monster-roar bass swell + metallic katana/chain lock ("shing-CLANK!") at "control his power"
//   - Dead-cold Abyss Vacuum Silence right before "...You're just USELESS." -> Seismic Sub-Drop Impact!
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MONSTER_DURATION = 36.0;
export const MONSTER_SAMPLE_RATE = 48000;

export const MONSTER_VO_CLIPS = [
  { file: '01-harmless-test.mp3', startAt: 0.55, speed: 0.98 },      // ~10.61s -> ends 11.16s
  { file: '02-rabbit-weak.mp3', startAt: 12.15, speed: 0.96 },       // ~6.25s  -> ends 18.40s
  { file: '03-controlled-monster.mp3', startAt: 19.65, speed: 0.95 },// ~5.94s  -> ends 25.59s
  { file: '04a-if-not-dangerous.mp3', startAt: 26.85, speed: 0.96 }, // ~4.46s  -> ends 31.31s
  { file: '04b-use-less.mp3', startAt: 32.05, speed: 0.96 },         // ~3.42s  -> ends 35.47s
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

export async function buildMonsterAudio() {
  const ffmpeg = resolveFfmpeg();
  const voDir = resolve(fileURLToPath(new URL('../.cache/monster-vo', import.meta.url)));
  const totalSamples = Math.round(MONSTER_DURATION * MONSTER_SAMPLE_RATE);

  // Give the voiceover a deep, authoritative cinematic dark-trailer chest resonance (`asetrate` subtle -4% warmth compensated by tempo + gentle compression)
  const voTrack = new Float32Array(totalSamples);
  for (const clip of MONSTER_VO_CLIPS) {
    const mp3Path = resolve(voDir, clip.file);
    const pcm = execFileSync(ffmpeg, [
      '-v', 'error', '-i', mp3Path,
      '-filter:a', `atempo=${clip.speed},equalizer=f=135:width_type=o:width=1.2:g=3.5,equalizer=f=3600:width_type=o:width=1.4:g=2.2`,
      '-ac', '1', '-ar', String(MONSTER_SAMPLE_RATE), '-f', 's16le', 'pipe:1',
    ], { maxBuffer: 32 * 1024 * 1024 });
    const startIdx = Math.round(clip.startAt * MONSTER_SAMPLE_RATE);
    const count = pcm.length / 2;
    for (let i = 0; i < count && startIdx + i < totalSamples; i++) {
      voTrack[startIdx + i] += pcm.readInt16LE(i * 2) / 32768;
    }
  }

  // 30fps RMS lip-sync envelope for deterministic anime jaw/mouth performance
  const envFps = 30;
  const envFrames = Math.ceil(MONSTER_DURATION * envFps);
  const voEnvelope = new Float32Array(envFrames);
  const win = Math.round(MONSTER_SAMPLE_RATE / envFps);
  for (let f = 0; f < envFrames; f++) {
    let sumSq = 0;
    const base = f * win;
    let n = 0;
    for (let k = 0; k < win && base + k < totalSamples; k++) {
      const s = voTrack[base + k];
      sumSq += s * s;
      n++;
    }
    voEnvelope[f] = Math.min(1, (n ? Math.sqrt(sumSq / n) : 0) * 5.4);
  }

  const wav = Buffer.alloc(44 + totalSamples * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(MONSTER_SAMPLE_RATE, 24);
  wav.writeUInt32LE(MONSTER_SAMPLE_RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(totalSamples * 4, 40);

  const PI2 = Math.PI * 2;
  // Dark Phrygian / Harmonic Minor Dark-Edit Progression (Dm -> Bbmaj7 -> Gm -> A7b9)
  const chords = [
    [73.42, 146.83, 174.61, 220.00, 293.66], // Dm
    [58.27, 116.54, 174.61, 220.00, 261.63], // Bbmaj7
    [49.00, 98.00, 146.83, 174.61, 220.00],  // Gm
    [55.00, 110.00, 138.59, 164.81, 233.08], // A7b9 (tense dark dominant!)
  ];

  // Impact boom timestamps matching script turning points!
  //  - 9.2s: "You are confused, bro."
  //  - 16.6s: "...we call it WEAK."
  //  - 19.45s: Monster shadow awakens!
  //  - 24.15s: Chains/katana sheath LOCK ("control his power"!)
  //  - 33.15s: Final verdict ("...USELESS.")!
  const boomHits = [9.25, 16.65, 19.45, 26.75, 33.15];

  let seed = 0xDEAD2026;
  let lpRain = 0;
  let lpThunder = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / MONSTER_SAMPLE_RATE;
    const vo = voTrack[i];
    const fade = Math.min(1, t / 0.22, (MONSTER_DURATION - t) / 0.70);

    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    lpRain += 0.11 * (white - lpRain);
    lpThunder += 0.015 * (white - lpThunder);

    // Abyss Vacuum Silence right before "You're just... use less." (31.35s – 32.05s)
    let vacuum = 1.0;
    if (t >= 31.32 && t < 32.05) {
      const u = (t - 31.32) / 0.73;
      vacuum = u < 0.22 ? 1 - u / 0.22 : 0.03;
    }

    const barDur = 3.0; // Slow, heavy 80 BPM half-time dark edit!
    const chord = chords[Math.floor(t / barDur) % chords.length];
    const root = chord[0];

    // 1. Menacing Dark Reeses / Zimmer Sub-Bass Drone (detuned dual saw-sine)
    const intensity = t < 11.6 ? 0.52 : t < 19.2 ? 0.70 : t < 26.6 ? 1.0 : 0.88;
    const reeseL = (Math.sin(PI2 * root * 0.996 * t) + 0.35 * Math.sin(PI2 * root * 2.004 * t)) * 0.085 * intensity;
    const reeseR = (Math.sin(PI2 * root * 1.004 * t) + 0.35 * Math.sin(PI2 * root * 1.996 * t)) * 0.085 * intensity;
    const subSine = Math.sin(PI2 * (root * 0.5) * t) * 0.075 * intensity;

    // 2. Haunting Slowed Dark Piano / Bell Pluck (every 0.75s)
    const pluckDur = 0.75;
    const pIdx = Math.floor(t / pluckDur);
    const pPh = (t % pluckDur) / pluckDur;
    const pFreq = chord[(pIdx % 4) + 1];
    const pEnv = Math.exp(-pPh * 4.2) * (t >= 19.2 && t < 26.5 ? 0.085 : 0.062);
    const bellL = (Math.sin(PI2 * pFreq * t) + 0.28 * Math.sin(PI2 * pFreq * 2 * t) * Math.exp(-pPh * 7)) * pEnv * 0.92;
    const bellR = (Math.sin(PI2 * pFreq * 1.002 * t) + 0.28 * Math.sin(PI2 * pFreq * 2 * t) * Math.exp(-pPh * 7)) * pEnv * 1.08;

    // 3. Dark Cello / Choir Swell in Act III ("Monster who has learned to control his power")
    let choirL = 0;
    let choirR = 0;
    if (t >= 19.2 && t < 31.3) {
      const sw = Math.min(1, (t - 19.2) / 1.4);
      choirL = (Math.sin(PI2 * chord[2] * t) + 0.55 * Math.sin(PI2 * chord[3] * 1.003 * t)) * 0.048 * sw;
      choirR = (Math.sin(PI2 * chord[2] * 0.997 * t) + 0.55 * Math.sin(PI2 * chord[4] * t)) * 0.048 * sw;
    }

    // 4. Cinematic Foley & Impact Hits
    let fxL = 0;
    let fxR = 0;

    // Cold midnight rain throughout Acts I & II (0 – 19.2s)
    if (t < 19.5) {
      const rGain = t < 11.6 ? 0.052 : 0.038;
      fxL += (lpRain * 0.75 + white * 0.14) * rGain;
      fxR += (lpRain * 0.70 - white * 0.14) * rGain;
    }

    // Tense Predator Heartbeat during Act II ("A rabbit is harmless... we call it weak", 11.8s – 19.1s)
    if (t >= 11.8 && t < 19.1) {
      const hb = (t * 1.15) % 1;
      if (hb < 0.12) {
        const thump = Math.sin(PI2 * (68 * Math.exp(-hb * 16) + 34) * hb) * Math.exp(-hb * 18) * 0.18;
        fxL += thump; fxR += thump;
      } else if (hb >= 0.22 && hb < 0.34) {
        const u = hb - 0.22;
        const thump2 = Math.sin(PI2 * (58 * Math.exp(-u * 16) + 30) * u) * Math.exp(-u * 20) * 0.13;
        fxL += thump2; fxR += thump2;
      }
    }

    // Act III (23.85s): Metallic Katana Sheath Click & Heavy Iron Chain Lock ("control his power"!)
    if (t >= 23.85 && t < 25.10) {
      const dt = t - 23.85;
      const shing = (Math.sin(PI2 * 2480 * dt) + 0.65 * Math.sin(PI2 * 3720 * dt) + 0.4 * Math.sin(PI2 * 5180 * dt)) * Math.exp(-dt * 7.5) * 0.11;
      const clank = dt > 0.18 ? Math.sin(PI2 * (420 * Math.exp(-(dt - 0.18) * 22) + 140) * (dt - 0.18)) * Math.exp(-(dt - 0.18) * 14) * 0.19 : 0;
      fxL += shing * 0.85 + clank;
      fxR += shing * 1.15 + clank;
    }

    // Seismic Dark-Trailer Sub-Boom Impacts on key punchlines!
    for (const hitT of boomHits) {
      const dt = t - hitT;
      if (dt >= 0 && dt < 1.65) {
        const fDrop = 105 * Math.exp(-dt * 4.2) + 31;
        const boom = Math.sin(PI2 * fDrop * dt) * Math.exp(-dt * 2.3) * (hitT > 32 ? 0.30 : 0.22);
        const rumble = lpThunder * Math.exp(-dt * 2.8) * 0.24;
        fxL += boom + rumble;
        fxR += boom + rumble * 0.92;
      }
    }

    // Sidechain ducking so every word of the script hits like a razor blade!
    const duck = Math.abs(vo) > 0.015 ? 0.32 : 0.94;
    const musicL = (reeseL + subSine + bellL + choirL) * duck * vacuum;
    const musicR = (reeseR + subSine + bellR + choirR) * duck * vacuum;
    const sfxMul = Math.abs(vo) > 0.015 ? 0.56 : 1.0;

    const outL = Math.tanh((vo * 1.46 + musicL + fxL * sfxMul) * 1.08) * fade;
    const outR = Math.tanh((vo * 1.46 + musicR + fxR * sfxMul) * 1.08) * fade;

    const off = 44 + i * 4;
    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(outL * 32767))), off);
    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(outR * 32767))), off + 2);
  }

  return { wav, voEnvelope, envFps };
}
