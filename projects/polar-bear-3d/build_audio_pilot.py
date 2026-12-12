#!/usr/bin/env python3
"""Pilot sound design: wind bed + low drone + whooshes + VS impact + shimmer (44.1k stereo WAV)."""
import numpy as np
import wave
import os

SR = 44100
DUR = 60.0
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(20261208)

os.makedirs("/tmp/polar_bear_pilot", exist_ok=True)

# --- wind bed: lowpassed noise with blizzard swells ---
white = rng.standard_normal(N)
# cheap lowpass via moving average
k = 48
wind = np.convolve(white, np.ones(k) / k, mode="same")
k2 = 220
wind_lp = np.convolve(white, np.ones(k2) / k2, mode="same")
bliz = np.interp(t, [0, 8, 8.2, 20, 20.2, 32, 32.2, 45, 45.2, 60], [0.85, 0.85, 0.32, 0.32, 0.5, 0.5, 0.34, 0.34, 1.0, 1.0])
wind_env = 0.16 + 0.30 * bliz
wind_sig = (wind * 0.55 + wind_lp * 1.1) * wind_env * 0.42

# --- low drone: layered sines with slow AM ---
drone = (np.sin(2 * np.pi * 55.0 * t) * 0.5 + np.sin(2 * np.pi * 82.5 * t + 0.7) * 0.32
         + np.sin(2 * np.pi * 41.2 * t) * 0.28)
drone *= 0.11 * (0.8 + 0.2 * np.sin(2 * np.pi * 0.13 * t))

# --- tension riser into VS card (28 -> 32.5) ---
riser_env = np.clip((t - 27.5) / 5.0, 0, 1) ** 2 * (t < 32.5)
riser = rng.standard_normal(N) * 0.06 * riser_env
# sweep filter feel via amplitude modulated harmonic
riser += np.sin(2 * np.pi * (180 + 620 * np.clip((t - 27.5) / 5, 0, 1)) * t) * 0.05 * riser_env

# --- whooshes + impacts ---
fx = np.zeros(N)
def whoosh(center, dur=1.1, amp=0.5, f0=900, f1=140):
    i0 = int((center - dur * 0.35) * SR)
    n = int(dur * SR)
    if i0 < 0 or i0 + n > N:
        return
    tt = np.arange(n) / SR
    env = np.exp(-((tt - dur * 0.35) ** 2) / (2 * (dur * 0.22) ** 2))
    nz = rng.standard_normal(n)
    sweep = np.sin(2 * np.pi * (f0 * (f1 / f0) ** (tt / dur)) * tt)
    fx[i0:i0 + n] += amp * env * (nz * 0.7 + sweep * 0.5)

def impact(center, amp=1.0):
    i0 = int(center * SR)
    n = int(1.6 * SR)
    if i0 + n > N:
        n = N - i0
    tt = np.arange(n) / SR
    body = np.sin(2 * np.pi * (62 * np.exp(-tt * 2.2) + 34) * tt) * np.exp(-tt * 2.6)
    crack = rng.standard_normal(n) * np.exp(-tt * 22) * 0.5
    fx[i0:i0 + n] += amp * (body * 0.85 + crack)

for c in [8.2, 20.3, 32.3, 45.3, 53.0]:
    whoosh(c, amp=0.42)
impact(32.55, amp=0.95)   # VS card slam
impact(8.15, amp=0.5)     # hero reveal hit
impact(20.4, amp=0.55)    # gauntlet hit
impact(45.5, amp=0.6)     # cliff turn
impact(53.05, amp=0.7)    # CTA

# --- shimmer: aurora sparkle during hero section ---
shimmer = np.zeros(N)
mask = (t > 8) & (t < 21)
shim_t = t[mask]
shimmer[mask] = (np.sin(2 * np.pi * 2450 * shim_t) + np.sin(2 * np.pi * 3220 * shim_t + 1.3)) * 0.016
shimmer[mask] *= 0.6 + 0.4 * np.sin(2 * np.pi * 0.35 * shim_t)

mono = wind_sig + drone + riser + fx + shimmer

# gentle stereo widen (haas-ish)
delay = int(0.012 * SR)
left = mono.copy()
right = np.concatenate([np.zeros(delay), mono[:-delay]]) * 0.92
# normalize softly
peak = max(np.abs(left).max(), np.abs(right).max())
g = 0.72 / peak
left *= g
right *= g

stereo = np.empty(N * 2, dtype=np.int16)
stereo[0::2] = np.clip(left * 32767, -32767, 32767).astype(np.int16)
stereo[1::2] = np.clip(right * 32767, -32767, 32767).astype(np.int16)

out = "/tmp/polar_bear_pilot/master_mix.wav"
with wave.open(out, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(stereo.tobytes())
print("WAV OK", out, f"{N/SR:.1f}s")
