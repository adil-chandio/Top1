#!/usr/bin/env python3
"""
THE VERDICT ENGINE — 10.00 s sound bed, built from the same frame grid as the picture.
Nothing here is sampled and nothing is licensed: every event is synthesised from the film's own
timing (a reveal per plate pair, the riser on the push, the impact on the hero verdict), so the
audio is a function of the edit exactly like the pixels are.

    /home/user/Top1/.venv-look/bin/python projects/verdict-wall/build_verdict_wall_audio.py

Writes /tmp/vw_audio/master.wav (48 kHz stereo, 300 frames @ 30 fps = 480000 samples exactly),
then loudness-normalises it in place with ffmpeg (EBU R128 -14 LUFS, true peak -1.5 dBFS), which is
the house target. The tail decays to silence and the head starts in silence, so the loop has no
audio seam either — same law as the picture.
"""
from __future__ import annotations

import os
import subprocess
import wave

import numpy as np

def find_ffmpeg():
    d = "/tmp/py/imageio_ffmpeg/binaries"
    if os.path.isdir(d):
        for n in os.listdir(d):
            if n.startswith("ffmpeg"):
                return os.path.join(d, n)
    return "ffmpeg"


FFMPEG = find_ffmpeg()
SR = 48_000
FPS = 30.0
FRAMES = 300
N = int(round(SR * FRAMES / FPS))          # 480000 - an exact whole number of frames
OUT_DIR = "/tmp/vw_audio"
OUT = os.path.join(OUT_DIR, "master.wav")
ff = lambda f: f / FPS                      # frames -> seconds


def t_axis():
    return np.arange(N) / SR


def env_exp(t, attack, decay):
    """Fast attack, exponential tail - the only envelope a transient needs."""
    e = np.where(t < attack, np.clip(t / max(attack, 1e-9), 0, 1),
                 np.exp(-np.clip(t - attack, 0, None) / max(decay, 1e-6)))
    return e


def lowpass_fast(x, alpha):
    """Vectorised two-pass one-pole via lfilter-free exponential kernel (numpy-only, no scipy)."""
    n = len(x)
    k = max(3, int(np.ceil(-np.log(1e-4) / max(alpha, 1e-6))))
    h = alpha * (1 - alpha) ** np.arange(k)
    h /= h.sum()
    return np.convolve(np.pad(x, (k, k), mode="edge"), h, mode="same")[k:-k] / 1.0


def add(dst, t0, sig):
    """Place a short buffer on the master grid at sample t0, with a 3 ms gate either side."""
    i0 = int(round(t0))
    i1 = min(N, i0 + len(sig))
    if i0 >= N or i1 <= 0:
        return
    a, b = max(0, i0), i1
    seg = sig[(a - i0):(b - i0)]
    gate = np.ones(len(seg))
    g = int(0.003 * SR)
    if len(gate) > 2 * g:
        gate[:g] = np.linspace(0, 1, g)
        gate[-g:] = np.linspace(1, 0, g)
    dst[a:b] += seg * gate


def build():
    t = t_axis()
    L = np.zeros(N)
    R = np.zeros(N)

    # ---- room: a 42 Hz corridor standing wave, breathing at 0.13 Hz -------------------------
    drone = (np.sin(2 * np.pi * 42.0 * t) * 0.6 + np.sin(2 * np.pi * 63.5 * t) * 0.34
             + np.sin(2 * np.pi * 84.0 * t) * 0.16)
    breathe = 0.35 + 0.65 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.13 * t - 1.1))
    ramp = np.clip(t / ff(26), 0, 1) * np.clip((10.0 - t) / ff(28), 0, 1)
    drone = lowpass_fast(drone * breathe * ramp, 0.06) * 0.11
    L += drone
    R += drone * 0.92

    # ---- air floor: pink-ish, far under everything, so black frames are not digital zeros ----
    rng = np.random.default_rng(20261203)
    air = rng.standard_normal(N)
    air = lowpass_fast(air, 0.02)
    air *= np.clip(t / ff(20), 0, 1) * np.clip((10.0 - t) / ff(30), 0, 1)
    a_std = float(np.std(air)) or 1.0
    air = air / a_std * 0.012
    L += air
    R += air                                  # mono: a room has exactly one noise field

    # ---- reveals: one per plate pair, alternating walls (8 of them) ---------------------------
    pairs = 8
    for i in range(pairs):
        at = ff(26 + i * 24.5)
        dur = int(0.30 * SR)
        tt = np.arange(dur) / SR
        thud = np.sin(2 * np.pi * (178.0 - 46.0 * tt / 0.3) * tt) * env_exp(tt, 0.004, 0.085)
        scuff = lowpass_fast(rng.standard_normal(dur), 0.16) * env_exp(tt, 0.002, 0.11)
        hit = (thud * 0.5 + scuff * 0.30) * 0.30
        pan = 0.5 - 0.42 * (1 if i % 2 == 0 else -1)     # the corridor swings, so the ear does too
        add(L, at, hit * np.cos(pan * np.pi / 2) * 1.414)
        add(R, at, hit * np.sin(pan * np.pi / 2) * 1.414)

    # ---- the push: a riser under the camera move (frames 206..246) ---------------------------
    r0, r1 = int(ff(206) * SR), int(ff(247) * SR)
    tr = np.arange(r1 - r0) / SR
    span = tr / (tr[-1] if len(tr) else 1.0)
    f0 = 110.0 * (440.0 / 110.0) ** span
    phase = 2 * np.pi * np.cumsum(f0) / SR
    riser = (np.sin(phase) + 0.45 * np.sin(2 * phase) + 0.22 * np.sin(3 * phase)) * span ** 1.6
    riser += lowpass_fast(rng.standard_normal(len(tr)), 0.10) * (0.10 + 0.55 * span ** 2)
    riser *= 0.20 * np.clip(1 - (span - 0.93) / 0.07, 0, 1)
    L[r0:r1] += riser * 0.9
    R[r0:r1] += riser

    # ---- the hero verdict: one impact, then the room swallows it ------------------------------
    at = ff(247.5)
    dur = int(1.45 * SR)
    tt = np.arange(dur) / SR
    boom = np.sin(2 * np.pi * (58.0 - 12.0 * np.clip(tt / 0.5, 0, 1)) * tt) * env_exp(tt, 0.005, 0.42)
    plate = np.sin(2 * np.pi * 412.0 * tt) * env_exp(tt, 0.002, 0.20)
    trans = lowpass_fast(rng.standard_normal(dur), 0.35) * env_exp(tt, 0.001, 0.05)
    impact = (boom * 0.62 + plate * 0.26 + trans * 0.4) * 0.62
    add(L, at, impact)
    add(R, at, impact * 0.95)

    # ---- the out-breath that lets the loop close in silence ----------------------------------
    out = np.clip((10.0 - t) / ff(24), 0, 1)
    mix = np.stack([L, R]) * out

    peak = float(np.max(np.abs(mix))) or 1.0
    peak_db = round(20 * np.log10(peak), 2)
    mix = mix / peak * (10 ** (-1.5 / 20))               # headroom before loudnorm moves it again
    pcm = (np.clip(mix, -1, 1) * 32767.0).astype("<i2")
    os.makedirs(OUT_DIR, exist_ok=True)
    interleaved = np.empty(N * 2, dtype="<i2")
    interleaved[0::2] = pcm[0]
    interleaved[1::2] = pcm[1]
    with wave.open(OUT, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(interleaved.tobytes())
    return {"samples": N, "seconds": N / SR, "peak_dbfs_before_norm": peak_db}


def loudnorm():
    """EBU R128 -14 LUFS / -1.5 dBFS true peak, the house delivery target. Two-pass, linear."""
    probe = subprocess.run([FFMPEG, "-hide_banner", "-i", OUT, "-af",
                            "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
                           capture_output=True, text=True)
    txt = probe.stderr
    try:
        j = txt[txt.rindex("{"):txt.rindex("}") + 1]
        import json
        meas = json.loads(j)
        af = ("loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:print_format=json"
              f":measured_I={meas['input_i']}:measured_TP={meas['input_tp']}"
              f":measured_LRA={meas['input_lra']}:measured_thresh={meas['input_threshold']}")
    except Exception:
        af = "loudnorm=I=-14:TP=-1.5:LRA=11"
    tmp = OUT + ".norm.wav"
    subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-i", OUT,
                    "-af", af, "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", tmp], check=True)
    os.replace(tmp, OUT)
    return af


if __name__ == "__main__":
    info = build()
    print("wav", OUT, info)
    print("loudnorm:", loudnorm())
    rep = subprocess.run([FFMPEG, "-hide_banner", "-i", OUT, "-af",
                          "ebur128=framelog=quiet,volumedetect", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    for line in rep.splitlines():
        if any(k in line for k in ("I:", "LRA:", "Peak:", "RMS:")):
            print(line.strip())
