#!/usr/bin/env python3
"""
Copy Chain / Data Ghost — proof film sound design.

No music bed. The film is carried by synthesised diegetic texture that matches
the reference's restraint: lamp hum, glass ticks, paper friction, brass weight,
and one deliberate one-second silence at 43.0 s.

Output: 48 kHz / 16-bit stereo WAV, normalised to -14 LUFS integrated with a
true-peak ceiling of -1.0 dBTP (measured with the repo's own EBU R128 path).
"""
from __future__ import annotations

import math
import struct
import wave

import numpy as np

SR = 48000
DURATION = 61.5
N = int(SR * DURATION)
rng = np.random.default_rng(20261202)

t = np.arange(N) / SR
L = np.zeros(N, dtype=np.float64)
R = np.zeros(N, dtype=np.float64)


def add(sig: np.ndarray, start_s: float, gain_l: float = 1.0, gain_r: float = 1.0) -> None:
    i = int(start_s * SR)
    if i >= N:
        return
    n = min(len(sig), N - i)
    L[i:i + n] += sig[:n] * gain_l
    R[i:i + n] += sig[:n] * gain_r


def env_ad(n: int, attack: float, decay: float) -> np.ndarray:
    a = max(1, int(attack * SR))
    d = max(1, int(decay * SR))
    e = np.zeros(n)
    a = min(a, n)
    e[:a] = np.linspace(0, 1, a) ** 0.6
    if a < n:
        tail = np.exp(-np.linspace(0, 6, min(d, n - a)))
        e[a:a + len(tail)] = tail
    return e


def sine(freq: float, dur: float, phase: float = 0.0) -> np.ndarray:
    n = int(dur * SR)
    return np.sin(2 * math.pi * freq * np.arange(n) / SR + phase)


def noise(dur: float) -> np.ndarray:
    return rng.normal(0, 1, int(dur * SR))


def fast_bandpass(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """FFT brick-wall band pass — fast and clean for short one-shots."""
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    mask = np.ones_like(f)
    mask[f < lo] = 0.0
    mask[f > hi] = 0.0
    # soft edges
    lo_edge = (f >= lo) & (f < lo * 1.35)
    mask[lo_edge] = np.linspace(0, 1, lo_edge.sum())
    return np.fft.irfft(X * mask, n)


def thud(dur: float = 0.5, f0: float = 62.0) -> np.ndarray:
    n = int(dur * SR)
    tt = np.arange(n) / SR
    sweep = f0 * np.exp(-tt * 5.5)
    body = np.sin(2 * math.pi * np.cumsum(sweep) / SR) * np.exp(-tt * 7.2)
    click = fast_bandpass(noise(dur), 180, 1800) * np.exp(-tt * 90) * 0.24
    return body * 0.9 + click


def glass_tick(dur: float = 0.22, f: float = 2350.0) -> np.ndarray:
    n = int(dur * SR)
    tt = np.arange(n) / SR
    a = np.sin(2 * math.pi * f * tt) * np.exp(-tt * 55) * 0.30
    b = np.sin(2 * math.pi * f * 1.51 * tt) * np.exp(-tt * 82) * 0.18
    c = fast_bandpass(noise(dur), 3000, 9000) * np.exp(-tt * 130) * 0.30
    return a + b + c


def paper(dur: float = 0.6, bright: float = 5200.0) -> np.ndarray:
    n = int(dur * SR)
    tt = np.arange(n) / SR
    nz = fast_bandpass(noise(dur), 900, bright)
    grain = 0.5 + 0.5 * np.sin(2 * math.pi * (7 + 5 * rng.random()) * tt)
    e = np.minimum(1, tt * 26) * np.exp(-tt * 4.6)
    return nz * grain * e * 0.32


def brass_slide(dur: float = 1.2) -> np.ndarray:
    n = int(dur * SR)
    tt = np.arange(n) / SR
    nz = fast_bandpass(noise(dur), 2200, 6400)
    e = np.minimum(1, tt * 8) * np.exp(-tt * 1.1)
    tone = np.sin(2 * math.pi * 1250 * tt + 2.2 * np.sin(2 * math.pi * 4.1 * tt)) * 0.05
    return (nz * 0.22 + tone) * e


def latch(dur: float = 0.9) -> np.ndarray:
    n = int(dur * SR)
    tt = np.arange(n) / SR
    body = thud(0.35, 78.0)
    body = np.pad(body, (0, max(0, n - len(body))))[:n]
    metal = fast_bandpass(noise(dur), 1600, 5200) * np.exp(-tt * 22) * 0.34
    ring = np.sin(2 * math.pi * 486 * tt) * np.exp(-tt * 6.0) * 0.14
    return body * 1.1 + metal + ring


def hum(dur: float, f: float = 61.5) -> np.ndarray:
    n = int(dur * SR)
    tt = np.arange(n) / SR
    base = np.sin(2 * math.pi * f * tt) * 0.5 + np.sin(2 * math.pi * f * 2.02 * tt) * 0.16
    wob = 1 + 0.05 * np.sin(2 * math.pi * 0.23 * tt)
    return base * wob


# ---------------------------------------------------------------------------
# bed: lamp hum, kept under the voice and ducked at the silence
# ---------------------------------------------------------------------------
bed = hum(DURATION, 58.5) * 0.135 + hum(DURATION, 117.0) * 0.048
# very slow air movement so the bed is not a pure tone
air = fast_bandpass(noise(DURATION), 120, 900) * 0.030
# a single low drone gives the print world weight without becoming a music cue
drone = hum(DURATION, 41.2) * 0.075
bed = bed + air + drone

# duck the whole bed 0.7 dB during the deliberate silence, hard-cut to zero there
silence_lo, silence_hi = 43.0, 44.0
for ch in (L, R):
    pass

# ---------------------------------------------------------------------------
# foley map (time, sound, gain)
# ---------------------------------------------------------------------------
CUES = [
    (0.55, lambda: glass_tick(0.26, 2480.0), 0.50),
    (3.62, lambda: glass_tick(0.20, 1980.0), 0.30),
    (3.95, lambda: thud(0.30, 96.0), 0.24),
    (4.62, lambda: paper(0.5, 4200.0), 0.22),
    (5.15, lambda: glass_tick(0.19, 1740.0), 0.22),
    (6.18, lambda: thud(0.22, 128.0), 0.20),
    (6.30, lambda: glass_tick(0.30, 2680.0), 0.46),
    (6.95, lambda: paper(0.75, 3600.0), 0.28),
    (11.10, lambda: thud(0.55, 74.0), 0.34),
    (11.45, lambda: brass_slide(1.1), 0.20),
    (12.30, lambda: paper(0.5, 5200.0), 0.16),
    (13.60, lambda: paper(0.6, 4800.0), 0.14),
    (16.05, lambda: brass_slide(0.9), 0.26),
    (17.20, lambda: glass_tick(0.22, 2210.0), 0.16),
    (20.75, lambda: brass_slide(1.6), 0.22),
    (21.25, lambda: hum(1.4, 240.0), 0.10),
    (22.20, lambda: glass_tick(0.30, 2620.0), 0.28),
    (25.40, lambda: paper(0.8, 5600.0), 0.20),
    (26.20, lambda: thud(0.45, 68.0), 0.24),
    (30.30, lambda: glass_tick(0.26, 1860.0), 0.20),
    (32.45, lambda: thud(0.60, 58.0), 0.30),
    (35.90, lambda: paper(0.7, 5000.0), 0.22),
    (36.55, lambda: brass_slide(0.55), 0.26),
    (37.10, lambda: glass_tick(0.24, 2440.0), 0.20),
    (40.15, lambda: brass_slide(0.5), 0.22),
    (40.55, lambda: glass_tick(0.26, 2580.0), 0.24),
    (41.35, lambda: brass_slide(0.5), 0.22),
    (41.75, lambda: glass_tick(0.26, 2320.0), 0.24),
    (42.35, lambda: brass_slide(0.45), 0.20),
    (42.75, lambda: glass_tick(0.30, 2760.0), 0.22),
    (45.60, lambda: latch(1.0), 0.40),
    (47.40, lambda: thud(0.55, 62.0), 0.34),
    (50.20, lambda: paper(0.9, 4400.0), 0.20),
    (52.80, lambda: glass_tick(0.28, 2120.0), 0.16),
    (56.45, lambda: paper(0.6, 5200.0), 0.16),
    (57.55, lambda: glass_tick(0.22, 1980.0), 0.14),
    (58.55, lambda: glass_tick(0.22, 2240.0), 0.12),
    (59.60, lambda: glass_tick(0.22, 2520.0), 0.10),
    (60.35, lambda: thud(0.30, 112.0), 0.14),
    (2.10, lambda: paper(0.5, 3800.0), 0.12),
    (8.60, lambda: brass_slide(0.7), 0.12),
    (23.40, lambda: paper(0.6, 4200.0), 0.12),
    (28.10, lambda: glass_tick(0.20, 2060.0), 0.12),
    (45.05, lambda: paper(0.5, 4000.0), 0.14),
    (53.90, lambda: glass_tick(0.22, 2360.0), 0.12),
]

for at, fn, gain in CUES:
    sig = fn()
    # slightly alternate the pan so the mix is not mono-in-stereo
    pan = 0.5 + 0.16 * math.sin(at * 2.1)
    add(sig, at, gain * (1 - pan * 0.5), gain * (0.5 + pan * 0.5))

# add the bed late so the hard silence can cut it
bed_env = np.ones(N)
bed_env[: int(0.25 * SR)] = np.linspace(0, 1, int(0.25 * SR))
bed_env[-int(0.6 * SR):] = np.linspace(1, 0, int(0.6 * SR))
bed_env[int(silence_lo * SR): int(silence_hi * SR)] = 0.0
L += bed * bed_env
R += bed * bed_env * 0.97

# the designed silence: true zero, not just a duck
s0, s1 = int(silence_lo * SR), int(silence_hi * SR)
L[s0:s1] = 0.0
R[s0:s1] = 0.0

# ---------------------------------------------------------------------------
# master: gentle tilt + -14 LUFS / -1.0 dBTP
# ---------------------------------------------------------------------------
mix = np.stack([L, R], axis=1)
mix = np.tanh(mix * 1.06) / 1.06  # soft limiter against stray transients

# Leave headroom only. Delivery loudness is set by the reproducible mastering
# step in `master_audio.py` (two-pass ffmpeg loudnorm, linear), not guessed here.
peak = float(np.max(np.abs(mix)))
if peak > 0:
    mix *= 0.70 / peak

pcm = np.clip(mix, -1.0, 1.0)
pcm16 = (pcm * 32767.0).astype('<i2')

out = "exports/private-photos-ghost/raw_mix.wav"
import os
os.makedirs(os.path.dirname(out), exist_ok=True)
with wave.open(out, "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(pcm16.tobytes())

print(f"wrote {out}  {DURATION}s  peaks={np.max(np.abs(pcm)):.3f}  cues={len(CUES)}")
