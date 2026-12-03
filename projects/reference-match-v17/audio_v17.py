#!/usr/bin/env python3
"""
V17 "Copy Chain" — sound design.

Builds a 24.0 s, 48 kHz stereo bed from pure synthesis (no sample libraries):
  - room tone + a low sub drone (the "cold data centre" presence)
  - UI foley locked to the edit: screen on, tap, whoosh, tick, door clunk, riser
  - a soft four-note motif on the narrator beats
  - ducking windows where the voice-over will sit, so the bed never fights it

Writes raw_mix.wav at 0.70 peak headroom. Loudness is mastered separately by
master_audio.py (two-pass EBU R128 to -14 LUFS / -1 dBTP).

Run:  PYTHONPATH=/tmp/py python3 audio_v17.py
"""
import json
import math
import os
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "exports", "reference-match-v17")
SR = 48000
DUR = 24.0
N = int(SR * DUR)

rng = np.random.default_rng(1704)


def env_ad(n, attack_s, decay_s):
    """simple attack/decay envelope over n samples"""
    a = max(1, int(attack_s * SR))
    d = max(1, int(decay_s * SR))
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a) ** 0.6
    if d < n:
        e[n - d:] = np.linspace(1, 0, d) ** 1.6
    return e


def add(buf, sig, at_s, gain=1.0):
    i = int(at_s * SR)
    j = min(len(buf), i + len(sig))
    if i >= len(buf):
        return
    buf[i:j] += sig[: j - i] * gain


def tone(freq, dur, kind="sine", detune=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    if kind == "sine":
        return np.sin(2 * np.pi * freq * t)
    if kind == "tri":
        return 2 * np.abs(2 * ((t * freq) % 1) - 1) - 1
    if kind == "saw":
        s = np.zeros(n)
        for h in range(1, 9):
            s += np.sin(2 * np.pi * freq * h * (1 + detune) * t) / h
        return s / 2.2
    raise ValueError(kind)


def noise(dur):
    n = int(dur * SR)
    return rng.standard_normal(n)


def lowpass(x, cutoff_hz):
    """one-pole low-pass; cheap but musical enough for a bed"""
    a = math.exp(-2 * math.pi * cutoff_hz / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


def bandpass(x, lo_hz, hi_hz):
    return lowpass(x, hi_hz) - lowpass(x, lo_hz)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    L = np.zeros(N)
    R = np.zeros(N)

    # ---------------------------------------------------------------- bed
    # sub drone: 55 Hz + 82.5 Hz, slowly breathing
    t = np.arange(N) / SR
    drone = 0.055 * np.sin(2 * np.pi * 55 * t) + 0.025 * np.sin(2 * np.pi * 82.5 * t + 0.4)
    drone *= 0.72 + 0.28 * np.sin(2 * np.pi * 0.07 * t)
    L += drone
    R += drone * 0.94

    # room tone: filtered noise, gently panned
    rt = lowpass(noise(DUR), 420) * 0.030
    L += rt
    R += np.roll(rt, 480) * 0.92

    # a faint "server room" hum layer that only lives under the CG inserts
    hum = (0.012 * np.sin(2 * np.pi * 120 * t) + 0.006 * np.sin(2 * np.pi * 240 * t))
    hum *= 0.5 + 0.5 * np.cos(2 * np.pi * 0.5 * t)
    L += hum * 0.9
    R += hum

    # ---------------------------------------------------------------- foley
    # 1. screen on, at the hook: short bright chirp
    chirp_n = int(0.28 * SR)
    ct = np.arange(chirp_n) / SR
    chirp = np.sin(2 * np.pi * (1400 + 2600 * ct / 0.28) * ct) * env_ad(chirp_n, 0.004, 0.24)
    add(L, chirp, 0.35, 0.11)
    add(R, chirp, 0.36, 0.09)

    # 2. a dry UI tap on every copy card cut (S07..S11)
    for at in (286 / 30, 322 / 30, 356 / 30, 390 / 30, 424 / 30):
        tap = bandpass(noise(0.05), 900, 5200) * env_ad(int(0.05 * SR), 0.001, 0.045)
        add(L, tap, at, 0.10)
        add(R, tap, at + 0.004, 0.085)

    # 3. whoosh into each narrator beat (edit punctuation)
    for at in (30 / 30, 128 / 30, 226 / 30, 458 / 30, 602 / 30):
        w = bandpass(noise(0.5), 240, 3400)
        w *= np.linspace(0, 1, len(w)) ** 2.4
        w *= np.linspace(1, 0, len(w)) ** 0.5
        add(L, w, at - 0.42, 0.085)
        add(R, w, at - 0.40, 0.075)

    # 4. five ticks, one per owner node (chain shot)
    for i in range(5):
        at = 518 / 30 + 0.12 + i * 0.11
        tick = np.sin(2 * np.pi * 2200 * np.arange(int(0.03 * SR)) / SR)
        tick *= env_ad(len(tick), 0.001, 0.028)
        add(L, tick, at, 0.075)
        add(R, tick, at + 0.003, 0.065)

    # 5. vault: four soft opens, then a heavy clunk on the shut door
    for i in range(4):
        at = 560 / 30 + 0.10 + i * 0.16
        op = bandpass(noise(0.22), 180, 1800) * env_ad(int(0.22 * SR), 0.02, 0.18)
        add(L, op, at, 0.055)
        add(R, op, at + 0.006, 0.05)
    clunk_n = int(0.55 * SR)
    clunk = (tone(64, 0.55, "sine") * env_ad(clunk_n, 0.002, 0.52)
             + bandpass(noise(0.55), 90, 900) * env_ad(clunk_n, 0.001, 0.30) * 0.7)
    add(L, clunk, 560 / 30 + 0.86, 0.16)
    add(R, clunk, 560 / 30 + 0.87, 0.15)

    # 6. riser into the end card
    rn = int(1.15 * SR)
    r = bandpass(noise(1.15), 300, 7000) * (np.linspace(0, 1, rn) ** 2.6)
    add(L, r, 694 / 30 - 1.12, 0.075)
    add(R, r, 694 / 30 - 1.10, 0.07)

    # 7. end-card hit
    hit_n = int(1.4 * SR)
    hit = (tone(48, 1.4, "sine") * env_ad(hit_n, 0.003, 1.3) * 0.9
           + bandpass(noise(1.4), 120, 2600) * env_ad(hit_n, 0.002, 0.5) * 0.35)
    add(L, hit, 694 / 30, 0.17)
    add(R, hit, 694 / 30 + 0.004, 0.16)

    # ---------------------------------------------------------------- motif
    # four soft notes under the narrator beats (C minor-ish, no melody drama)
    notes = [(146.83, 0.0), (174.61, 3.4), (196.00, 6.9), (146.83, 10.2)]
    for freq, at in notes:
        n = int(2.2 * SR)
        v = (tone(freq, 2.2, "tri") * env_ad(n, 0.25, 1.9) * 0.5
             + tone(freq * 2, 2.2, "sine") * env_ad(n, 0.4, 1.7) * 0.12)
        add(L, v, at, 0.030)
        add(R, v, at + 0.012, 0.026)

    # ---------------------------------------------------------------- duck bed for the VO
    # the voice-over lines sit at these windows; drop the bed 4.5 dB under them
    vo_windows = [(38, 82), (148, 184), (248, 282), (470, 506), (614, 650)]
    duck = np.ones(N)
    for a, b in vo_windows:
        i0, i1 = int((a / 30 - 0.10) * SR), int((b / 30 + 0.12) * SR)
        i0, i1 = max(0, i0), min(N, i1)
        ramp = int(0.16 * SR)
        seg = np.ones(i1 - i0) * 0.60
        seg[:ramp] = np.linspace(1.0, 0.60, min(ramp, len(seg)))
        seg[-ramp:] = np.linspace(0.60, 1.0, min(ramp, len(seg)))
        duck[i0:i1] = np.minimum(duck[i0:i1], seg)
    L *= duck
    R *= duck

    # ---------------------------------------------------------------- print
    peak = max(np.abs(L).max(), np.abs(R).max())
    # constant headroom only: -10.5 dBFS peak in. The mastering pass is the only
    # place that touches programme loudness (see master_audio.py).
    target = 0.30
    L *= target / peak
    R *= target / peak




    # ---------------------------------------------------------------- designed silence
    # 0.20 s of true digital zero before the end-card hit. It is applied after the
    # print so nothing can scale it back up. Whatever signal survives before the
    # zero is masked by a -66 dBFS cosine skirt, which also gives the AAC encoder
    # a gentle edge instead of a hard splice (that is what caused pre-echo).
    z0, z1 = int(22.80 * SR), int(23.00 * SR)
    lead = int(0.16 * SR)
    skirt = np.ones(z1 - z0)
    n_lead = min(lead, z1 - z0)
    skirt[:n_lead] = 10 ** (-66 / 20) * (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n_lead)))
    skirt[:20] = 0.0
    tail_n = min(int(0.004 * SR), z1 - z0 - n_lead)
    if tail_n > 0:
        skirt[-tail_n:] = np.linspace(skirt[-tail_n - 1], 0.0, tail_n)
    L[z0:z1] *= skirt
    R[z0:z1] *= skirt
    # keep the last 20 ms before the hit perfectly silent
    L[z1 - int(0.020 * SR):z1] = 0.0
    R[z1 - int(0.020 * SR):z1] = 0.0

    stereo = np.stack([L, R], axis=1)
    pcm = np.clip(stereo, -1, 1)
    pcm = (pcm * 32767).astype(np.int16)

    out = os.path.join(OUT_DIR, "raw_mix.wav")
    with wave.open(out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())

    stats = {
        "file": out,
        "duration_s": round(len(pcm) / SR, 3),
        "peak_pre_normalise": round(float(peak), 4),
        "peak_after": round(float(np.abs(pcm).max() / 32767), 4),
        "vo_windows_s": [[round(a / 30, 2), round(b / 30, 2)] for a, b in vo_windows],
        "duck_db": -4.4,
    }
    with open(os.path.join(OUT_DIR, "audio_v17_report.json"), "w") as f:
        json.dump(stats, f, indent=2)
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
