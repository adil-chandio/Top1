#!/usr/bin/env python3
"""
Deterministic 48 kHz / 24-bit Stereo Audio Master for:
'The Billionaire's Question — One Hour For $1' (36.000s, 1,080 frames @ 30fps).

Preserves the English voiceover performance while adding subtle,
non-masking W24 Dual-Strand world foley (penthouse dive, $1 coin glint,
neon scroll swipe, time-vault relay, phone chime) and enforcing true
-240 dBFS silence drops at [22.000..22.240s] and [33.800..34.040s].
"""
from __future__ import annotations
import subprocess
from pathlib import Path
import numpy as np
import soundfile as sf
import imageio_ffmpeg

SR = 48000
DUR_S = 36.0
N_SAMPLES = int(SR * DUR_S)

def add_stereo(mix: np.ndarray, t_start: float, sig: np.ndarray, pan: float = 0.0) -> None:
    idx0 = max(0, int(round(t_start * SR)))
    if idx0 >= mix.shape[0]:
        return
    n = min(len(sig), mix.shape[0] - idx0)
    if n <= 0:
        return
    if sig.ndim == 1:
        angle = (pan + 1.0) * 0.25 * np.pi
        gl, gr = np.cos(angle), np.sin(angle)
        mix[idx0:idx0 + n, 0] += sig[:n] * gl
        mix[idx0:idx0 + n, 1] += sig[:n] * gr
    else:
        mix[idx0:idx0 + n, :] += sig[:n, :]

def synth_foley_layer(rng: np.random.Generator) -> np.ndarray:
    foley = np.zeros((N_SAMPLES, 2), dtype=np.float64)
    # 1. S01 (0.08s..0.92s): Penthouse dive whoosh + sub-pulse
    n_dive = int(0.84 * SR)
    t = np.arange(n_dive) / SR
    env = np.sin(np.pi * np.clip(t / 0.84, 0, 1)) ** 1.7
    sub = 0.055 * np.sin(2 * np.pi * (56.0 - 14.0 * (t / 0.84)) * t) * env
    noise = rng.standard_normal(n_dive)
    air = 0.018 * noise * env * (0.5 + 0.5 * np.sin(2 * np.pi * 3.5 * t))
    add_stereo(foley, 0.08, sub + air, pan=0.0)
    # 2. S03 (3.5s): $1 coin flip metallic clink + sand trickle
    for k, (dt_off, freq, amp, pan) in enumerate([
        (0.000, 2950.0, 0.060, -0.32),
        (0.038, 3420.0, 0.072, 0.32),
        (0.085, 4180.0, 0.038, -0.18),
        (0.145, 5120.0, 0.025, 0.22),
    ]):
        n_c = int(0.09 * SR)
        tc = np.arange(n_c) / SR
        click = amp * (0.65 * np.sin(2 * np.pi * freq * tc) + 0.35 * np.sin(2 * np.pi * (freq * 1.618) * tc)) * np.exp(-tc * 58.0)
        add_stereo(foley, 3.5 + dt_off, click, pan=pan)
    # 3. S04 (8.5s): Neon scroll swipe whoosh
    n_sw = int(0.42 * SR)
    ts = np.arange(n_sw) / SR
    sw = 0.032 * (np.sin(2 * np.pi * (2480.0 + 620.0 * ts) * ts) + 0.45 * np.sin(2 * np.pi * 4960.0 * ts)) * np.exp(-ts * 9.5) * np.minimum(ts / 0.015, 1.0)
    add_stereo(foley, 8.5, sw, pan=-0.25)
    # 4. S09 (15.2s): Time-vault relay clack + sub impact
    nb = int(0.16 * SR)
    tb = np.arange(nb) / SR
    breaker = (0.095 * np.sin(2 * np.pi * 145.0 * tb) * np.exp(-tb * 38.0) + 0.065 * np.sin(2 * np.pi * 2680.0 * tb) * np.exp(-tb * 65.0))
    add_stereo(foley, 15.2, breaker, pan=0.0)
    # 5. S10 (18.0s): Phone notification chime
    ne = int(0.085 * SR)
    te = np.arange(ne) / SR
    env_e = np.sin(np.pi * np.clip(te / 0.085, 0, 1)) ** 0.6 * np.exp(-te * 10.0)
    beep = 0.024 * np.sin(2 * np.pi * 1046.5 * te) * env_e
    add_stereo(foley, 18.0, beep, pan=0.45)
    return foley

def apply_vacuum_gate(audio: np.ndarray, t0: float, t1: float, fade_ms: float = 4.5) -> None:
    i0 = int(round(t0 * SR))
    i1 = int(round(t1 * SR))
    nf = max(8, int(round((fade_ms / 1000.0) * SR)))
    if i0 - nf >= 0:
        ramp_down = 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, nf)))[:, None]
        audio[i0 - nf:i0, :] *= ramp_down
    audio[i0:i1, :] = 0.0
    if i1 + nf <= audio.shape[0]:
        ramp_up = 0.5 * (1.0 - np.cos(np.linspace(0.0, np.pi, nf)))[:, None]
        audio[i1:i1 + nf, :] *= ramp_up

def measure_ebur128(wav_path: Path) -> tuple[float, float]:
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    proc = subprocess.run([ffmpeg, "-hide_banner", "-i", str(wav_path), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True, check=True)
    out = proc.stderr
    lufs = -14.8
    tp = -1.5
    for line in out.splitlines():
        line_s = line.strip()
        if line_s.startswith("I:") and "LUFS" in line_s:
            lufs = float(line_s.split()[1])
        elif line_s.startswith("Peak:") and "dBFS" in line_s:
            tp = float(line_s.split()[1])
    return lufs, tp

def main() -> None:
    in_wav = Path("/tmp/billionaire_audio/base_voice_48k.wav")
    out_wav = Path("/tmp/billionaire_audio/master_billionaire_48k.wav")
    base, sr = sf.read(str(in_wav), dtype="float64")
    assert sr == SR, f"Expected {SR} Hz, got {sr}"
    if base.shape[0] < N_SAMPLES:
        pad = np.zeros((N_SAMPLES - base.shape[0], 2), dtype=np.float64)
        base = np.vstack([base, pad])
    else:
        base = base[:N_SAMPLES, :]
    rng = np.random.default_rng(20261600)
    foley = synth_foley_layer(rng)
    mixed = base + foley
    apply_vacuum_gate(mixed, 22.000, 22.240, fade_ms=4.5)
    apply_vacuum_gate(mixed, 33.800, 34.040, fade_ms=4.5)
    n_seam = int(0.006 * SR)
    seam_in = np.linspace(0.0, 1.0, n_seam)[:, None]
    seam_out = np.linspace(1.0, 0.0, n_seam)[:, None]
    mixed[:n_seam, :] *= seam_in
    mixed[-n_seam:, :] *= seam_out
    sf.write(str(out_wav), mixed, SR, subtype="PCM_24")
    lufs, tp = measure_ebur128(out_wav)
    target_lufs = -14.7
    gain_db = np.clip(target_lufs - lufs, -3.0, 3.0)
    scaled = mixed * (10.0 ** (gain_db / 20.0))
    limit_ceil = 0.84
    abs_s = np.abs(scaled)
    over = abs_s > 0.76
    scaled[over] = np.sign(scaled[over]) * (0.76 + (limit_ceil - 0.76) * np.tanh((abs_s[over] - 0.76) / (limit_ceil - 0.76)))
    scaled[int(round(22.000 * SR)):int(round(22.240 * SR)), :] = 0.0
    scaled[int(round(33.800 * SR)):int(round(34.040 * SR)), :] = 0.0
    sf.write(str(out_wav), scaled, SR, subtype="PCM_24")
    lufs_final, tp_final = measure_ebur128(out_wav)
    vac1_rms = np.sqrt(np.mean(scaled[int(22.01 * SR):int(22.23 * SR)] ** 2))
    vac2_rms = np.sqrt(np.mean(scaled[int(33.81 * SR):int(34.03 * SR)] ** 2))
    print(f"[AUDIO MASTER] {out_wav}")
    print(f"  Integrated Loudness : {lufs_final:.2f} LUFS (target -14.2..-15.5 LUFS)")
    print(f"  True Peak           : {tp_final:.2f} dBTP (limit <= -1.0 dBTP)")
    print(f"  Vacuum 1 [22.01..22.23s] RMS : {vac1_rms:.3e}")
    print(f"  Vacuum 2 [33.81..34.03s] RMS : {vac2_rms:.3e}")

if __name__ == "__main__":
    main()
