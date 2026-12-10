// Assemble narrated audio master (48kHz stereo WAV) + 24fps lip-sync RMS envelope (VO_ENV)
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const STORY_DURATION = 40.0;
export const SAMPLE_RATE = 48000;

export const VO_CLIPS = [
  { file: '01-intro.mp3', startAt: 0.35 },
  { file: '02-screen.mp3', startAt: 7.15 },
  { file: '03-wide.mp3', startAt: 20.40 },
  { file: '04-punchline.mp3', startAt: 28.40 },
];

// Comedy SFX beats synced to y4_storytime cuts & jokes!
export const STORY_SFX = [
  { at: 0.35, type: 'pop' },         // First speech bubble pop
  { at: 7.00, type: 'whip' },        // Whip-pan cut to computer monitor
  { at: 8.10, type: 'keys' },        // Deleting semicolon keystrokes
  { at: 10.65, type: 'click' },      // Run build click
  { at: 13.75, type: 'slam' },       // "POORI SCREEN LAAL!" monitor shake
  { at: 15.25, type: 'errorBoom' },  // "3,400 ERRORS!" big slam number
  { at: 18.05, type: 'smash' },      // Smash-cut to deadpan reaction close-up ("噔" low comedic thud)
  { at: 18.45, type: 'sweat' },      // Sweat drop slide whistle down
  { at: 20.25, type: 'cutPop' },     // Hard cut to tiny wide room shot
  { at: 28.25, type: 'pop' },        // Jump back to medium desk shot
  { at: 29.80, type: 'click' },      // Ctrl+Z tap!
  { at: 34.05, type: 'ding' },       // "AUR SAB CHAL PARA!" green success chime!
  { at: 35.60, type: 'questionPop' },// "?!" comic mark pop ("4 ghantay kha gaya!")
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

export async function buildStorytimeMaster() {
  const ffmpeg = resolveFfmpeg();
  const voDir = resolve(fileURLToPath(new URL('../.cache/storytime-vo', import.meta.url)));
  const totalSamples = Math.round(STORY_DURATION * SAMPLE_RATE);

  // 1. Decode & place all 4 voiceover clips onto a mono 48kHz float timeline
  const voTrack = new Float32Array(totalSamples);
  for (const clip of VO_CLIPS) {
    const mp3Path = resolve(voDir, clip.file);
    const pcm = execFileSync(ffmpeg, [
      '-v', 'error', '-i', mp3Path,
      '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 's16le', 'pipe:1',
    ]);
    const startIdx = Math.round(clip.startAt * SAMPLE_RATE);
    const count = pcm.length / 2;
    for (let i = 0; i < count && startIdx + i < totalSamples; i++) {
      voTrack[startIdx + i] += pcm.readInt16LE(i * 2) / 32768;
    }
  }

  // 2. Compute 24fps RMS envelope (VO_ENV = { fps: 24, a: [...] }) exactly like huashu TOON.mouth!
  const envFps = 24;
  const envFrames = Math.ceil(STORY_DURATION * envFps);
  const win = Math.floor(SAMPLE_RATE / envFps);
  const envArr = [];
  for (let f = 0; f < envFrames; f++) {
    const s0 = f * win;
    let sum = 0;
    let n = 0;
    for (let i = s0; i < Math.min(totalSamples, s0 + win); i++) {
      sum += voTrack[i] * voTrack[i];
      n++;
    }
    const rms = n > 0 ? Math.sqrt(sum / n) : 0;
    // Normalize for crisp 0 / 1 / 2 mouth thresholds (<0.06 closed, <0.22 half, >=0.22 wide)
    envArr.push(Number(Math.min(1, rms * 1.95).toFixed(3)));
  }

  // 3. Synthesize light quirky storytime plucked-ukulele/pizzicato bed + comedy SFX + ducking
  const wav = Buffer.alloc(44 + totalSamples * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(totalSamples * 4, 40);

  const PI2 = Math.PI * 2;
  // Light C-major / A-minor storytime pizzicato notes (muted completely during reaction silence 18.05-20.25!)
  const pluckNotes = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 349.23];
  const stepDur = 60 / 108 / 2; // gentle 108 BPM eighth-note plucks

  let seed = 0x994211;
  let lp = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const vo = voTrack[i];
    const fade = Math.min(1, t / 0.12, (STORY_DURATION - t) / 0.65);

    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    lp += 0.14 * (white - lp);

    // Complete comedic silence during the awkward close-up reaction shot (18.05s -> 20.25s)!
    const inAwkwardSilence = t >= 18.02 && t < 20.25;
    const inErrorChaos = t >= 13.70 && t < 18.02;

    let bgmL = 0;
    let bgmR = 0;
    if (!inAwkwardSilence && !inErrorChaos) {
      const idx = Math.floor(t / stepDur);
      const ph = (t % stepDur) / stepDur;
      const freq = pluckNotes[idx % pluckNotes.length];
      const env = Math.exp(-ph * 7.5) * 0.042;
      const tone = Math.sin(PI2 * freq * (ph * stepDur)) + 0.35 * Math.sin(PI2 * freq * 2 * (ph * stepDur));
      bgmL = tone * env;
      bgmR = tone * env * 0.92;
    }

    // Comedy SFX
    let fxL = 0;
    let fxR = 0;
    for (const ev of STORY_SFX) {
      const dt = t - ev.at;
      if (dt < 0 || dt > 1.2) continue;

      if (ev.type === 'pop' || ev.type === 'cutPop' || ev.type === 'questionPop') {
        if (dt < 0.16) {
          const f = 360 + 480 * (dt / 0.16);
          const p = Math.sin(PI2 * f * dt) * Math.exp(-dt * 24) * 0.22;
          fxL += p;
          fxR += p;
        }
      } else if (ev.type === 'whip') {
        if (dt < 0.26) {
          const w = lp * Math.sin((dt / 0.26) * Math.PI) ** 1.5 * 0.32;
          fxL += w * 1.1;
          fxR += w * 0.85;
        }
      } else if (ev.type === 'keys') {
        // 4 rapid mechanical keyboard clicks
        for (const kOff of [0, 0.09, 0.19, 0.28]) {
          const kd = dt - kOff;
          if (kd >= 0 && kd < 0.05) {
            const clk = (white * 0.25 + Math.sin(PI2 * 1400 * kd) * 0.12) * Math.exp(-kd * 80);
            fxL += clk;
            fxR += clk;
          }
        }
      } else if (ev.type === 'click') {
        if (dt < 0.06) {
          const c = (white * 0.28 + Math.sin(PI2 * 1100 * dt) * 0.16) * Math.exp(-dt * 70);
          fxL += c;
          fxR += c;
        }
      } else if (ev.type === 'slam' || ev.type === 'errorBoom') {
        const pwr = ev.type === 'errorBoom' ? 1.35 : 0.9;
        if (dt < 0.55) {
          const thud = Math.sin(PI2 * (58 * dt + 18 * (1 - Math.exp(-20 * dt)))) * Math.exp(-dt * 7.5) * 0.34 * pwr;
          const buzz = Math.tanh(Math.sin(PI2 * 146.8 * dt) * 2.5) * Math.exp(-dt * 9) * 0.12 * pwr;
          fxL += thud + buzz;
          fxR += thud + buzz * 0.94;
        }
      } else if (ev.type === 'smash') {
        // Classic storytime "噔" low comedic thud into deadpan stare!
        if (dt < 0.45) {
          const deng = Math.sin(PI2 * (72 * dt + 9 * (1 - Math.exp(-25 * dt)))) * Math.exp(-dt * 8.5) * 0.42;
          fxL += deng;
          fxR += deng;
        }
      } else if (ev.type === 'sweat') {
        if (dt < 0.65) {
          const f = 920 - 460 * (dt / 0.65);
          const sw = Math.sin(PI2 * f * dt) * Math.sin((dt / 0.65) * Math.PI) * 0.075;
          fxL += sw;
          fxR += sw;
        }
      } else if (ev.type === 'ding') {
        if (dt < 0.85) {
          const chime = (Math.sin(PI2 * 1046.5 * dt) * 0.18 + Math.sin(PI2 * 1318.5 * dt) * 0.14 + Math.sin(PI2 * 1567.98 * dt) * 0.12) * Math.exp(-dt * 4.5);
          fxL += chime;
          fxR += chime * 1.05;
        }
      }
    }

    // Voiceover crisp center presence (1.28x gain, clean soft limiter)
    const voiceSample = vo * 1.28;
    const left = Math.tanh((voiceSample + bgmL + fxL) * 1.08) * fade;
    const right = Math.tanh((voiceSample + bgmR + fxR) * 1.08) * fade;

    wav.writeInt16LE(Math.round(left * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(right * 32767), 46 + i * 4);
  }

  return { wav, voEnv: { fps: envFps, a: envArr } };
}

// Allow standalone generation of src/storytime-vo-env.js + public/demos/storytime-vo.wav if needed
if (import.meta.url === `file://${process.argv[1]}`) {
  const { voEnv } = await buildStorytimeMaster();
  const outJs = resolve(fileURLToPath(new URL('../src/storytime-vo-env.js', import.meta.url)));
  await mkdir(resolve(fileURLToPath(new URL('../src', import.meta.url))), { recursive: true });
  await writeFile(outJs, `// Auto-generated 24fps RMS lip-sync envelope from Urdu voiceover\nexport const STORY_VO_ENV = ${JSON.stringify(voEnv)};\n`);
  console.log(`Wrote ${outJs} (${voEnv.a.length} frames @ ${voEnv.fps}fps)`);
}
