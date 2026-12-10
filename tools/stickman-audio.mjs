// Procedural 48kHz Stereo Soundtrack & Combat Foley Synthesizer for Stickman Rooftop Duel
// Inspired by huashu-art-motion's BPM-grid code-synthesized audio + Top1's WAV generator.

import { BPM, DURATION, IMPACT_EVENTS } from '../src/stickman-engine.js';

const PI2 = Math.PI * 2;
const sin = (freq, t, phase = 0) => Math.sin(PI2 * freq * t + phase);

export function synthesizeStickmanAudio(duration = DURATION, sampleRate = 48000) {
  const totalSamples = Math.round(duration * sampleRate);
  const wav = Buffer.alloc(44 + totalSamples * 4);

  // RIFF WAVE PCM 16-bit Stereo Header
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(totalSamples * 4, 40);

  const beatDur = 60 / BPM;
  // Driving D-minor bassline notes (D2, F2, G2, A2, Bb2)
  const bassNotes = [73.42, 73.42, 87.31, 98.0, 110.0, 116.54, 110.0, 87.31];
  const arpNotes = [293.66, 349.23, 440.0, 587.33, 523.25, 440.0, 349.23, 329.63];

  let seed = 0x51C4A9;
  let lpNoise = 0;
  let hpPrev = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const masterFade = Math.min(1, t / 0.18, (duration - t) / 0.65);

    // Deterministic white/filtered noise
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    lpNoise += 0.11 * (white - lpNoise);
    const crisp = white - hpPrev;
    hpPrev = white * 0.65;

    // Duck music during Bullet-Time (10.20s - 12.15s) and after Mega-Slam (14.60s)
    const inBullet = t >= 10.18 && t <= 12.12;
    const postSlam = t >= 14.60;
    const musicDuck = inBullet ? 0.22 : postSlam ? (t > 15.8 ? 0.65 : 0.18) : 0.88;

    // 132 BPM Beat Grid
    const beatIdx = Math.floor(t / beatDur);
    const beatPhase = (t % beatDur) / beatDur;
    const eighthIdx = Math.floor(t / (beatDur * 0.5));
    const eighthPhase = (t % (beatDur * 0.5)) / (beatDur * 0.5);

    // Punchy electronic kick on every beat (except bullet-time vacuum)
    const kickFreq = 52 + 125 * Math.exp(-beatPhase * 26);
    const kickAmp = Math.exp(-beatPhase * 8.5) * (inBullet ? 0.15 : 0.26);
    const kick = Math.sin(PI2 * kickFreq * (beatPhase * beatDur)) * kickAmp;

    // Crisp snare on beats 2 & 4
    let snare = 0;
    if (beatIdx % 2 === 1 && !inBullet) {
      snare = (crisp * 0.22 + sin(195, beatPhase * beatDur) * 0.09) * Math.exp(-beatPhase * 16);
    }

    // Driving synth bass + stereo cyber arpeggio
    const bFreq = bassNotes[beatIdx % bassNotes.length];
    const bass = Math.tanh(sin(bFreq, t) * 2.1 + sin(bFreq * 2, t) * 0.6) * 0.11 * (1 - 0.35 * beatPhase) * musicDuck;

    const aFreq = arpNotes[eighthIdx % arpNotes.length];
    const arpEnv = Math.exp(-eighthPhase * 5.5) * 0.055 * musicDuck;
    const arpL = sin(aFreq, t, 0.2 * sin(3, t)) * arpEnv;
    const arpR = sin(aFreq * 1.003, t, 0.7) * arpEnv;

    // Sample-accurate Foley & Impact Cues from IMPACT_EVENTS
    let foleyL = 0;
    let foleyR = 0;

    for (const ev of IMPACT_EVENTS) {
      const dt = t - ev.at;
      if (dt < 0 || dt > 1.6) continue;

      if (ev.type === 'whoosh' || ev.type === 'jump' || ev.type === 'superJump' || ev.type === 'heroCape') {
        const dur = ev.type === 'superJump' ? 0.55 : 0.32;
        if (dt < dur) {
          const env = Math.sin((dt / dur) * Math.PI) ** 1.6 * 0.26 * ev.power;
          const sweep = sin(180 + 420 * (dt / dur), dt) * 0.08;
          foleyL += (lpNoise * 0.9 + sweep) * env;
          foleyR += (lpNoise * 0.75 + crisp * 0.2 + sweep) * env;
        }
      } else if (ev.type === 'land') {
        if (dt < 0.28) {
          const thud = Math.sin(PI2 * (68 * dt + 14 * (1 - Math.exp(-22 * dt)))) * Math.exp(-dt * 14) * 0.32;
          const grit = lpNoise * Math.exp(-dt * 24) * 0.18;
          foleyL += thud + grit;
          foleyR += thud + grit * 0.9;
        }
      } else if (ev.type === 'clash') {
        if (dt < 0.36) {
          // Metallic anime parry clang + punch transient!
          const punch = Math.sin(PI2 * (95 * dt + 22 * (1 - Math.exp(-30 * dt)))) * Math.exp(-dt * 16) * 0.34;
          const ring = (sin(1180, dt) * 0.11 + sin(1760, dt) * 0.08 + sin(2640, dt) * 0.05) * Math.exp(-dt * 12);
          const snap = crisp * Math.exp(-dt * 42) * 0.28;
          foleyL += (punch + ring + snap) * ev.power;
          foleyR += (punch + ring * 0.85 + snap * 1.1) * ev.power;
        }
      } else if (ev.type === 'heavyHit' || ev.type === 'counterKick') {
        if (dt < 0.58) {
          const boom = Math.sin(PI2 * (46 * dt + 26 * (1 - Math.exp(-18 * dt)))) * Math.exp(-dt * 7.5) * 0.46;
          const crack = (crisp * 0.38 + lpNoise * 0.24) * Math.exp(-dt * 22);
          foleyL += (boom + crack) * Math.min(1.3, ev.power);
          foleyR += (boom + crack * 0.92) * Math.min(1.3, ev.power);
        }
      } else if (ev.type === 'slomoIn') {
        // Time-warp pitch drop + deep heartbeat pulse
        if (dt < 1.5) {
          const dropFreq = 320 * Math.exp(-dt * 1.8) + 42;
          const warp = Math.sin(PI2 * dropFreq * dt) * Math.exp(-dt * 1.9) * 0.28;
          const shimmer = sin(880, dt, sin(14, dt) * 1.5) * Math.exp(-dt * 1.6) * 0.06;
          foleyL += warp + shimmer;
          foleyR += warp - shimmer;
        }
      } else if (ev.type === 'megaSlam') {
        // Cinema Sub-Drop + Crater Shatter + Electric Shockwave!
        const sub = Math.sin(PI2 * (38 * dt + 28 * (1 - Math.exp(-12 * dt)))) * Math.exp(-dt * 3.2) * 0.62;
        const shatter = (crisp * 0.42 + lpNoise * 0.38) * Math.exp(-dt * 6.8);
        const choir = (sin(146.83, dt) + sin(220.0, dt) * 0.7 + sin(293.66, dt) * 0.5) * Math.min(1, dt * 6) * Math.exp(-dt * 1.3) * 0.12;
        foleyL += sub + shatter + choir;
        foleyR += sub + shatter * 0.94 + choir * 1.05;
      }
    }

    const left = Math.tanh((kick + snare + bass + arpL + foleyL) * 1.18) * masterFade;
    const right = Math.tanh((kick + snare * 0.95 + bass + arpR + foleyR) * 1.18) * masterFade;

    wav.writeInt16LE(Math.round(left * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(right * 32767), 46 + i * 4);
  }

  return wav;
}
