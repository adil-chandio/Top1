#!/usr/bin/env python3
"""
CAMBRIAN GENESIS — V3 PUNCH-UP REMASTER (`punch_up_master_v3.py`)

Additive remaster of an existing master WAV, no re-score:
  1. sample-aligned SUB-DROP + transient crack under every locked impact
  2. look-ahead sidechain duck of the bed around every impact (impact reads bigger)
  3. deeper true-silence box before the drop
  4. dynamic shaping so the quiet stretches are genuinely quiet (LRA up, not down)
  5. saturated impact bus (tanh) to glue layers + add midrange harmonics for phone speakers
  6. re-master to target loudness / true peak and report LRA

Usage:
  python3 projects/cambrian-genesis-3d/punch_up_master_v3.py \
      --in /tmp/cambrian_v2_build/cambrian_master_v2.wav \
      --out /tmp/cambrian_v3_build/cambrian_master_v3.wav
"""
import argparse
import json
import os
import subprocess
import sys

import numpy as np

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "tools", "monarch-v6-imax-sdk", "python"))
from audio_imax_dsp import SR, find_ffmpeg, load_wav_48k_stereo, master_ebu_r128_linear  # noqa: E402

LOCK = os.path.join(os.path.dirname(__file__), "voice-lock-cambrian.json")


def st(mono: np.ndarray, pan: float = 0.0) -> np.ndarray:
    """Mono → stereo with constant-power pan (pan −1..1)."""
    a = (pan + 1.0) * 0.5
    l = np.cos(a * np.pi * 0.5)
    r = np.sin(a * np.pi * 0.5)
    return np.stack([mono * l, mono * r], axis=1).astype(np.float32)


def sub_drop(strength: float = 1.0, dur_s: float = 0.62) -> np.ndarray:
    """60 → 22 Hz phase-continuous sine sweep, mono-safe, 3 ms fade-in so it punches."""
    n = int(dur_s * SR)
    t = np.arange(n) / SR
    f = 22.0 + 38.0 * np.exp(-t * 3.4)
    ph = 2.0 * np.pi * np.cumsum(f) / SR
    env = np.exp(-t * 4.6)
    x = np.sin(ph) * env
    fi = int(0.003 * SR)
    x[:fi] *= np.linspace(0.0, 1.0, fi)
    return (x * strength).astype(np.float32)


def transient_crack(strength: float = 1.0, dur_s: float = 0.045, seed: int = 0) -> np.ndarray:
    """2.5–9 kHz noise crack, mono, 3 ms decay."""
    rng = np.random.default_rng(7100 + seed)
    n = int(dur_s * SR)
    x = rng.standard_normal(n)
    # crude band-pass via FFT mask
    spec = np.fft.rfft(x)
    fr = np.fft.rfftfreq(n, 1 / SR)
    mask = (fr > 2500) & (fr < 9000)
    spec[~mask] *= 0.02
    x = np.fft.irfft(spec, n)
    x /= np.abs(x).max() + 1e-9
    x *= np.exp(-np.arange(n) / (0.006 * SR))
    return (x * strength).astype(np.float32)


def duck_env(n_total: int, impacts: list, depth: float = 0.55, pre_s: float = 0.012, hold_s: float = 0.085, rel_s: float = 0.16) -> np.ndarray:
    """Gain curve (1 = untouched) that dips around each impact — look-ahead style."""
    g = np.ones(n_total, dtype=np.float32)
    for im in impacts:
        c = int(im["t"] * SR)
        a = max(0, c - int(pre_s * SR))
        b = min(n_total, c + int(hold_s * SR))
        r = min(n_total, b + int(rel_s * SR))
        d = 1.0 - depth * float(im["strength"])
        g[a:b] = np.minimum(g[a:b], d)
        if r > b:
            ramp = np.linspace(d, 1.0, r - b, dtype=np.float32)
            g[b:r] = np.minimum(g[b:r], ramp)
        # short pre-ramp so the duck itself never clicks
        if a > 0:
            k = min(64, a)
            g[a - k : a] = np.minimum(g[a - k : a], np.linspace(1.0, d, k, dtype=np.float32))
    return g


def smooth_gain(n: int, points: list) -> np.ndarray:
    """Piecewise-smooth gain automation from [(t_seconds, gain_db), ...]."""
    ts = np.array([p[0] for p in points], dtype=np.float64)
    gs = np.array([p[1] for p in points], dtype=np.float64)
    t = np.arange(n) / SR
    db = np.interp(t, ts, gs)
    # 120 ms smoothing to avoid zipper noise
    win = int(0.12 * SR)
    if win > 3:
        k = np.ones(win, dtype=np.float64) / win
        db = np.convolve(db, k, mode="same")
    return (10.0 ** (db / 20.0)).astype(np.float32)


def saturate(x: np.ndarray, drive: float = 1.55) -> np.ndarray:
    return (np.tanh(x * drive) / np.tanh(drive)).astype(np.float32)


def measure(path: str) -> dict:
    ff = find_ffmpeg()
    out = subprocess.run(
        [ff, "-hide_banner", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True,
    ).stderr
    res = {}
    for key, pat in (("I", "I:"), ("LRA", "LRA:"), ("TP", "Peak:")):
        for line in out.splitlines():
            if line.strip().startswith(pat):
                try:
                    res[key] = float(line.split(":")[1].strip().split()[0])
                except Exception:
                    pass
    return res


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="src", default="/tmp/cambrian_v2_build/cambrian_master_v2.wav")
    ap.add_argument("--out", dest="dst", default="/tmp/cambrian_v3_build/cambrian_master_v3.wav")
    ap.add_argument("--target-i", type=float, default=-14.2)
    ap.add_argument("--target-tp", type=float, default=-1.7)
    args = ap.parse_args()

    os.makedirs(os.path.dirname(args.dst), exist_ok=True)
    bus = load_wav_48k_stereo(args.src)
    n = bus.shape[0]
    lock = json.load(open(LOCK, encoding="utf-8"))
    v0, v1 = float(lock["vacuum_window_s"][0]), float(lock["vacuum_window_s"][1])
    # the vacuum is a designed hole: never punch a hit inside it, or the silence stops reading
    impacts = [im for im in lock.get("impacts", []) if not (v0 - 0.12 <= float(im["t"]) <= v1 + 0.12)]

    before = measure(args.src)

    # ---- 1/2. impact package: duck the bed, then fire sub + crack on the same sample ----
    duck = duck_env(n, impacts, depth=0.42)
    bed = bus * duck[:, None]

    hit_bus = np.zeros_like(bus)
    for i, im in enumerate(impacts):
        s = float(im["strength"])
        c = int(round(im["t"] * SR))
        sub = sub_drop(strength=0.30 + 0.26 * s, dur_s=0.70 if s > 0.7 else 0.55)
        crk = transient_crack(strength=0.10 + 0.12 * s, seed=i)
        for clip, g, pan in ((sub, 1.0, 0.0), (crk, 1.0, 0.12 if i % 2 else -0.12)):
            a = c
            b = min(n, c + len(clip))
            hit_bus[a:b] += st(clip[: b - a] * g, pan)

    # saturated impact bus: glues layers, adds harmonics that survive phone speakers
    hit_bus = saturate(hit_bus, 2.1) * 0.42

    # ---- 3. true silence box before the drop (lock: vacuum 13.2–13.54) ----
    silence = smooth_gain(n, [(0.0, 0.0), (v0 - 0.06, 0.0), (v0 + 0.05, -34.0), (v1 - 0.04, -34.0), (v1 + 0.12, 0.0), (30.0, 0.0)])

    # ---- 4. dynamic shaping: quiet passages quieter, assaults hotter (LRA ↑) ----
    shape_db = smooth_gain(
        n,
        [
            (0.0, 0.0), (1.30, 0.0), (1.55, -1.2), (3.40, -1.2), (3.60, 0.0),
            (7.70, 0.0), (7.95, 1.1), (10.00, 1.1), (10.20, 0.0),
            (12.60, 0.0), (12.95, -11.0), (13.40, -11.0), (13.62, 0.0),  # vacuum breath (VO-free)
            (15.90, 0.0), (16.10, 2.4), (18.10, 2.4), (18.40, 0.0),     # the snap
            (23.55, 0.0), (23.72, -7.5), (24.86, -7.5), (24.99, 0.0),   # burial breath (VO-free)
            (26.30, 0.0), (26.60, 1.8), (27.40, 1.8), (27.80, 0.0),
            (30.0, 0.0),
        ],
    )

    out = (bed * shape_db[:, None] * silence[:, None]) + hit_bus
    out = np.clip(out, -4.0, 4.0).astype(np.float32)

    stats = master_ebu_r128_linear(out, args.dst, target_i=args.target_i, target_tp=args.target_tp)
    after = measure(args.dst)

    print(f"[V3 REMASTER] {args.dst}")
    print(f"  before: I={before.get('I')} LUFS  LRA={before.get('LRA')} LU  TP={before.get('TP')} dBFS")
    print(f"  after : I={after.get('I')} LUFS  LRA={after.get('LRA')} LU  TP={after.get('TP')} dBFS")
    print(f"  impacts punched: {len(impacts)} (vacuum protected) · sub-drop 60→22 Hz · tanh impact bus")


if __name__ == "__main__":
    main()
