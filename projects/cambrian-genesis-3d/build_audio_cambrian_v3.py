#!/usr/bin/env python3
"""
CAMBRIAN GENESIS V3 — "The Dynasty That Built Us" (dynamics cut)
Trailer-grade 48 kHz / 24-bit sound design, kinetic word-lock & GPU envelope engine.

Design principles (research-backed trailer grammar):
  1. LAYERED HITS      — every impact = transient crack + mid body + sub drop, sample-aligned.
  2. RISER -> IMPACT   — risers peak exactly on picture cuts; silence before the biggest hit.
  3. WHOOSH-HIT COMBO  — every cut carries a stereo-panned movement sweep that lands on the transient.
  4. ONE BRAAM         — the signature braam is reserved for the apex reveal and the fossil finale.
  5. DUCKING           — look-ahead sidechain clears the bed under every VO word.
  6. TEMPO             — 100 BPM pulse (0.6 s grid) with 18-frame beat integers for frame-locked FX.
"""
import json
import math
import os
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")

import numpy as np
import soundfile as sf
from scipy import signal

from audio_imax_dsp import SR, FPS, fade_io, load_wav_48k_stereo, place_clip, write_srt_vtt
from audio_eargasm_v7 import (
    normalize_and_polish_vo_clip,
    synth_bowed_warm_cello_pad,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_shepard_suction_into_vacuum,
    build_and_verify_eargasm_master,
    synth_clean_sub_impact,
)
from audio_singularity_v14 import (
    cinematic_sub_braam_horn,
    crisp_mechanical_ratchet_click,
    hyper_speed_ramp_whoosh,
    visceral_wet_squelch,
    neural_heartbeat_thump,
    crystalline_shatter_burst,
)
from word_aligner_v10 import align_words_in_vo_clip, compute_frame_audio_envelopes

DUR = 30.0
TOTAL_FRAMES = 900
BPM = 100.0
BEAT = 60.0 / BPM            # 0.6 s = 18 frames
OUT_DIR = "/tmp/cambrian_v3_build"
PROJECT_DIR = "/home/user/Top1/projects/cambrian-genesis-3d"
EXPORT_DIR = "/home/user/Top1/exports/cambrian-genesis-3d"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)

N = int(DUR * SR)
TAU = 2 * math.pi


# ----------------------------------------------------------------------------- helpers
def st(x, pan=0.0):
    if isinstance(x, tuple):
        return x
    if x.ndim == 2:
        return x.astype(np.float32)
    ang = (np.clip(pan, -1, 1) + 1) * (math.pi * 0.25)
    return np.column_stack([x * math.cos(ang), x * math.sin(ang)]).astype(np.float32)


def add(bus, sig, t, gain=1.0):
    place_clip(bus, sig, max(0.0, t), gain=gain)


def env_tukey(n, a=0.02, r=0.25):
    e = np.ones(n, dtype=np.float64)
    na, nr = max(1, int(a * n)), max(1, int(r * n))
    e[:na] = np.linspace(0, 1, na) ** 1.5
    e[-nr:] = np.linspace(1, 0, nr) ** 1.6
    return e


def bandpass(x, lo, hi, order=4):
    sos = signal.butter(order, [lo / (SR / 2), hi / (SR / 2)], btype="band", output="sos")
    return signal.sosfilt(sos, x)


def highpass(x, f, order=3):
    sos = signal.butter(order, f / (SR / 2), btype="high", output="sos")
    return signal.sosfilt(sos, x)


def reverb_st(stereo, decay=1.6, mix=0.30, pre=0.02, seed=7):
    """Cheap but musical convolution reverb: decorrelated exponentially-decaying noise IR."""
    rng = np.random.default_rng(seed)
    n_ir = int(decay * SR)
    t = np.arange(n_ir) / SR
    ir = rng.standard_normal(n_ir) * np.exp(-t * (4.2 / decay))
    ir = bandpass(ir, 150.0, 7200.0)
    ir /= np.max(np.abs(ir)) + 1e-9
    ir = np.concatenate([np.zeros(int(pre * SR)), ir])
    out = np.zeros_like(stereo, dtype=np.float64)
    for ch in range(2):
        w = signal.fftconvolve(stereo[:, ch].astype(np.float64), ir, mode="full")[: len(stereo)]
        out[:, ch] = w
    peak = np.max(np.abs(out)) + 1e-9
    out /= peak
    out *= np.max(np.abs(stereo)) + 1e-9
    return (stereo * (1 - mix) + out * mix).astype(np.float32)


# ----------------------------------------------------------------------------- synth voices
def kick_pulse(f0=58.0, f1=38.0, dur=0.42, click=0.35, seed=11):
    n = int(dur * SR)
    t = np.arange(n) / SR
    pitch = f1 + (f0 - f1) * np.exp(-t * 32.0)
    body = np.sin(TAU * np.cumsum(pitch) / SR) * np.exp(-t * 7.5)
    body += 0.35 * np.sin(TAU * np.cumsum(pitch * 2.0) / SR) * np.exp(-t * 18.0)
    rng = np.random.default_rng(seed)
    clk = highpass(rng.standard_normal(n), 1800.0) * np.exp(-t * 240.0) * click
    x = body + clk
    x *= np.clip(t / 0.004, 0, 1)
    return (x / (np.max(np.abs(x)) + 1e-9) * 0.95).astype(np.float32)


def sub_drop(dur=1.6, f0=72.0, f1=24.0, seed=21):
    n = int(dur * SR)
    t = np.arange(n) / SR
    pitch = f1 + (f0 - f1) * np.exp(-t * 2.2)
    x = np.sin(TAU * np.cumsum(pitch) / SR)
    rng = np.random.default_rng(seed)
    air = bandpass(rng.standard_normal(n), 60.0, 420.0) * 0.22
    x = (x + air) * np.exp(-t * (2.6 / dur))
    x *= np.clip(t / 0.01, 0, 1)
    return (x / (np.max(np.abs(x)) + 1e-9) * 0.92).astype(np.float32)


def noise_riser(dur=2.4, f0=220.0, f1=9000.0, seed=31):
    n = int(dur * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    src = rng.standard_normal(n)
    out = np.zeros(n, dtype=np.float64)
    blocks = 28
    seg = int(np.ceil(n / blocks))
    for b in range(blocks):
        u = b / (blocks - 1)
        fc = f0 * (f1 / f0) ** (u ** 1.5)
        i0 = b * seg
        i1 = min(n, i0 + seg + 240)
        if i1 <= i0:
            continue
        bw = fc * 0.55
        w = bandpass(src[i0:i1], max(40.0, fc - bw), min(SR * 0.45, fc + bw), order=2)
        out[i0:i1] += w[: i1 - i0] * (0.15 + u ** 1.8)
    out *= env_tukey(n, 0.55, 0.03)
    out *= np.linspace(0.25, 1.0, n) ** 1.2
    return (out / (np.max(np.abs(out)) + 1e-9) * 0.8).astype(np.float32)


def tone_riser(dur=2.4, f0=110.0, semitones=24.0, seed=41):
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    freq = f0 * 2.0 ** (semitones * (u ** 1.35) / 12.0)
    ph = TAU * np.cumsum(freq) / SR
    x = np.sin(ph) + 0.5 * np.sin(ph * 2.0) + 0.28 * np.sin(ph * 3.01) + 0.16 * np.sin(ph * 4.98)
    x = np.tanh(x * 1.6) * (u ** 2.0)
    return (x / (np.max(np.abs(x)) + 1e-9) * 0.75).astype(np.float32)


def downer(dur=1.2, f0=180.0, f1=42.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    pitch = f1 + (f0 - f1) * np.exp(-t * 1.6)
    x = np.sin(TAU * np.cumsum(pitch) / SR) + 0.4 * np.sin(TAU * np.cumsum(pitch * 1.5) / SR)
    x *= np.exp(-t * (3.0 / dur)) * np.clip(t / 0.006, 0, 1)
    return (x / (np.max(np.abs(x)) + 1e-9) * 0.85).astype(np.float32)


def metal_hit(dur=1.1, f_base=190.0, seed=51):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for k, (ratio, dec, amp) in enumerate([(1.0, 9.0, 1.0), (2.41, 13.0, 0.62), (3.87, 17.0, 0.4), (5.63, 24.0, 0.26), (8.11, 33.0, 0.16)]):
        x += amp * np.sin(TAU * f_base * ratio * t + k) * np.exp(-t * dec)
    rng = np.random.default_rng(seed)
    crack = bandpass(rng.standard_normal(n), 900.0, 5200.0) * np.exp(-t * 190.0) * 0.42
    x = np.tanh((x + crack) * 1.5)
    x *= np.exp(-t * 1.4)
    return (x / (np.max(np.abs(x)) + 1e-9) * 0.9).astype(np.float32)


def sonar_ping(f=640.0, dur=1.5):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.sin(TAU * f * t) * np.exp(-t * 3.6) + 0.35 * np.sin(TAU * f * 1.5 * t) * np.exp(-t * 6.0)
    x *= env_tukey(n, 0.004, 0.5)
    left = x.copy()
    right = np.zeros_like(x)
    d = int(0.09 * SR)
    right[d:] = x[:-d] * 0.6
    right += x * 0.55
    s = np.column_stack([left, right])
    return (s / (np.max(np.abs(s)) + 1e-9) * 0.5).astype(np.float32)


def bubble_pop(f=420.0, dur=0.11, seed=61):
    n = int(dur * SR)
    t = np.arange(n) / SR
    freq = f * (1.0 + 0.8 * (t / dur))
    x = np.sin(TAU * np.cumsum(freq) / SR) * np.exp(-t * 42.0)
    x *= np.clip(t / 0.002, 0, 1)
    return (x / (np.max(np.abs(x)) + 1e-9) * 0.5).astype(np.float32)


def clock_tick(f=2100.0, dur=0.07):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.sin(TAU * f * t) * np.exp(-t * 120.0) + 0.5 * np.sin(TAU * f * 1.87 * t) * np.exp(-t * 210.0)
    return (x / (np.max(np.abs(x)) + 1e-9) * 0.42).astype(np.float32)


def synth_hydrophone_bed(dur, seed=71):
    """Evolving abyssal pressure drone (D minor), gently beating."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    x = np.zeros(n)
    for f, a, det in [(36.71, 0.55, 0.0), (55.00, 0.32, 0.12), (73.42, 0.24, -0.16), (110.0, 0.12, 0.05)]:
        for d in (-det, det):
            x += a * np.sin(TAU * (f + d) * t + rng.uniform(0, TAU)) * (0.7 + 0.3 * np.sin(TAU * 0.07 * t + f))
    rumble = bandpass(rng.standard_normal(n), 30.0, 160.0) * 0.5
    x = (x + rumble) * (0.55 + 0.45 * np.sin(TAU * t / 14.0) ** 2)
    x *= env_tukey(n, 0.06, 0.10)
    return (x / (np.max(np.abs(x)) + 1e-9) * 0.62).astype(np.float32)


# ----------------------------------------------------------------------------- VO load
def trim_vo(raw, max_pause=0.085, thresh=0.0022):
    mono = np.mean(raw ** 2, axis=1)
    win = int(0.012 * SR)
    rms = np.sqrt(np.convolve(mono, np.ones(win, dtype=np.float32) / win, mode="same"))
    voiced = np.flatnonzero(rms > thresh)
    s0, s1 = max(0, voiced[0] - int(0.016 * SR)), min(len(raw), voiced[-1] + int(0.026 * SR))
    seg = raw[s0:s1]
    sil = rms[s0:s1] <= thresh
    mx = int(max_pause * SR)
    fade_n = int(0.006 * SR)
    out, i = [], 0
    while i < len(seg):
        if not sil[i]:
            j = i + 1
            while j < len(seg) and not sil[j]:
                j += 1
            out.append(seg[i:j]); i = j
        else:
            j = i + 1
            while j < len(seg) and sil[j]:
                j += 1
            if j - i <= mx:
                out.append(seg[i:j])
            else:
                ka, kb = mx // 2, mx - mx // 2
                pa, pb = seg[i:i + ka].copy(), seg[j - kb:j].copy()
                if len(pa) > fade_n:
                    pa[-fade_n:] *= np.linspace(1, 0, fade_n, dtype=np.float32)[:, None]
                if len(pb) > fade_n:
                    pb[:fade_n] *= np.linspace(0, 1, fade_n, dtype=np.float32)[:, None]
                out += [pa, pb]
            i = j
    return fade_io(np.vstack(out), 0.010, 0.016)


def load_vo(path):
    st48 = load_wav_48k_stereo(path)
    tight = trim_vo(st48)
    return normalize_and_polish_vo_clip(tight, target_voiced_rms_db=-18.5, tighten=False)


def first_word_clip(path, max_s=0.95):
    """Slice only the first spoken word (used for the final 'Gone.' stinger)."""
    st48 = load_wav_48k_stereo(path)
    mono = np.mean(st48, axis=1)
    hop = int(0.02 * SR)
    n = len(mono) // hop
    rms = np.sqrt(np.mean(mono[: n * hop].reshape(n, hop) ** 2, axis=1))
    thresh = max(0.004, rms.max() * 0.10)
    voiced = np.flatnonzero(rms > thresh)
    if len(voiced) == 0:
        return st48[: int(max_s * SR)]
    start = voiced[0]
    end = start
    for idx in range(start, n):
        if rms[idx] <= thresh:
            run = 0
            for k in range(idx, min(n, idx + 8)):
                if rms[k] <= thresh:
                    run += 1
            if run >= 6:
                end = idx
                break
    end = min(n, max(end, start + 8))
    seg = st48[max(0, (start - 1) * hop): min(len(st48), end * hop)]
    seg = seg[: int(max_s * SR)]
    return normalize_and_polish_vo_clip(seg, target_voiced_rms_db=-18.5, tighten=False)


# ----------------------------------------------------------------------------- build
def main():
    vo_bus = np.zeros((N, 2), dtype=np.float32)
    lines, words = [], []

    cuts = [40, 100, 160, 235, 300, 365, 400, 480, 545, 620, 710, 800]
    shot_defs = [
        ("S01", 0, 40, "IRIS COLD OPEN"),
        ("S02", 40, 100, "DESCENT"),
        ("S03", 100, 160, "SILHOUETTE"),
        ("S04", 160, 235, "APEX REVEAL"),
        ("S05", 235, 300, "RAPTORIAL STRIKE"),
        ("S06", 300, 365, "24,240 LENSES"),
        ("S07", 365, 400, "WAIT / VACUUM"),
        ("S08", 400, 480, "IRIS OPEN"),
        ("S09", 480, 545, "SNAP"),
        ("S10", 545, 620, "THE SWARM"),
        ("S11", 620, 710, "FIVE EYES"),
        ("S12", 710, 800, "BURIAL"),
        ("S13", 800, 900, "BLACK STONE"),
    ]
    shots = [{"id": i, "f0": a, "f1": b, "t0": a / FPS, "t1": b / FPS, "label": lb} for i, a, b, lb in shot_defs]

    # ---------------- VO schedule (frame-locked) ----------------
    look = load_vo("/tmp/cambrian_vo_30/hook_look.wav")
    c01 = load_vo("/tmp/cambrian_vo_30/c01.wav")
    c02 = load_vo("/tmp/cambrian_vo_30/c02.wav")
    c03 = load_vo("/tmp/cambrian_vo_30/c03.wav")
    # V3: the long "24,240 lenses" line is split at its own breath (4.30–4.76 s) and the
    # lenses tail is DROPPED — the type card carries that fact, the voice does not.
    # The film now has three wordless holes; that is where the dynamic range lives.
    c02h = c02[: int(4.55 * SR)]
    c03h = c03[: int(4.65 * SR)]
    c06 = load_vo("/tmp/cambrian_vo/line_07.wav")[int(4.58 * SR):]
    c06 = normalize_and_polish_vo_clip(trim_vo(c06), target_voiced_rms_db=-18.5, tighten=False)
    gone = first_word_clip("/tmp/cambrian_vo_30/end_gone.wav", 0.62)

    plan = [
        ("L00", look, "Look.", 0.30),
        ("L01", c01, "Half a billion years ago, Earth belonged to alien monsters.", 1.10),
        ("L02", c02h, "Meet Anomalocaris, our planet's first apex predator.", 6.20),
        ("L03", c03h, "Beneath its head sat an iris of thirty-two razor plates.", 14.00),
        ("L04", c06, "Vanished into black stone.", 21.50),
        ("L05", gone, "Gone.", 29.34),
    ]

    cursor = 0.0
    for idx, (lid, clip, text, t0) in enumerate(plan):
        dur = len(clip) / SR
        assert t0 >= cursor - 0.02, f"{lid} overlaps previous line ({t0:.2f} < {cursor:.2f})"
        assert t0 + dur <= DUR - 0.02, f"{lid} overruns master ({t0 + dur:.2f}s)"
        add(vo_bus, clip, t0, 1.0)
        lines.append({"id": lid, "t0": round(t0, 4), "t1": round(t0 + dur, 4), "text": text})
        words.extend(align_words_in_vo_clip(np.mean(clip, axis=1), text, t0, sr=SR, line_id=lid))
        cursor = t0 + dur
        print(f"[VO] {lid} {t0:6.2f} → {t0+dur:6.2f}  {text[:52]}…")

    # ---------------- Score / Foley / Impacts / Air ----------------
    score = np.zeros((N, 2), dtype=np.float32)
    foley = np.zeros((N, 2), dtype=np.float32)
    impact = np.zeros((N, 2), dtype=np.float32)
    air = np.zeros((N, 2), dtype=np.float32)

    # Abyssal pressure bed for the whole film
    add(air, synth_hydrophone_bed(DUR), 0.0, 0.42)

    # ---- 100 BPM pulse: enters at 5.33 s, doubles at 13.33, full at 16.0 ----
    kick_times = []
    t = 4.80
    while t < 29.4:
        kick_times.append(t)
        t += BEAT
    for i, kt in enumerate(kick_times):
        g = 0.42 if kt < 13.33 else (0.58 if kt < 16.0 else 0.72)
        if 12.98 <= kt <= 13.52:
            continue  # silence box before "Wait."
        add(impact, st(kick_pulse(58.0 + (i % 3) * 3.0, 38.0, 0.40), 0.0), kt, g)

    # Off-beat hat ticks (precision pulse, very quiet, wide stereo)
    t = 5.10
    i = 0
    while t < 27.0:
        if not (12.98 <= t <= 13.52):
            rng = np.random.default_rng(100 + i)
            n = int(0.05 * SR)
            tt = np.arange(n) / SR
            hat = bandpass(rng.standard_normal(n), 4200.0, 8200.0) * np.exp(-tt * 95.0)
            add(foley, st((hat / (np.abs(hat).max() + 1e-9) * 0.22).astype(np.float32), 0.45 if i % 2 else -0.45), t, 0.16)
        t += BEAT
        i += 1

    # ---- Sub-bass melodic pulse (root D1 / Bb0 alternation) ----
    for i, kt in enumerate(kick_times):
        if 12.98 <= kt <= 13.52:
            continue
        f = 36.71 if i % 4 < 2 else 29.14
        n = int(0.55 * SR)
        tt = np.arange(n) / SR
        sub = np.sin(TAU * f * tt) * np.exp(-tt * 4.2) * np.clip(tt / 0.02, 0, 1)
        add(score, st((sub * 0.9).astype(np.float32), 0.0), kt, 0.36 if kt < 13.33 else 0.5)

    # ---- Harmonic bed: cello progression (Dm → Bb → Gm → A → Dm) ----
    chords = [(0.0, 5.4, 73.42), (5.2, 4.6, 58.27), (9.6, 3.6, 65.41), (13.2, 4.8, 55.00), (17.9, 5.2, 73.42), (23.0, 7.0, 73.42)]
    for tc, dur, root in chords:
        pad = synth_bowed_warm_cello_pad(root, dur)
        fifth = synth_bowed_warm_cello_pad(root * 1.4983, dur) * 0.52
        oct_ = synth_bowed_warm_cello_pad(root * 0.5, dur) * 0.40
        g = 0.30 if tc < 5.0 else 0.36
        add(score, st(pad, -0.18), tc, g)
        add(score, st(fifth, 0.22), tc + 0.04, g * 0.8)
        add(score, st(oct_, 0.0), tc, g * 0.7)

    # ---- Crystalline arpeggio (bioluminescence motif) ----
    arp = [293.66, 349.23, 440.00, 523.25, 659.25, 523.25, 440.00, 349.23]
    idx = 0
    t = 6.0
    while t < 29.0:
        if 12.90 <= t <= 13.60 or 28.6 < t:
            t += BEAT * 0.5
            idx += 1
            continue
        f = arp[idx % len(arp)]
        pan = math.sin(idx * 1.1) * 0.55
        add(score, st(synth_marimba_bar(f, 0.6)[:, 0] if synth_marimba_bar(f, 0.6).ndim == 2 else synth_marimba_bar(f, 0.6), pan), t, 0.16)
        if idx % 2 == 0:
            pl = synth_karplus_strong_pluck(f * 0.5, 0.9)
            add(score, st(pl[:, 0] if pl.ndim == 2 else pl, -pan), t + 0.02, 0.13)
        t += BEAT * 0.5
        idx += 1

    # ---- RISERS: peak exactly on the cut (1 frame before impact) ----
    risers = [
        (5.33, 2.4, "apex"),      # → S04 Anomalocaris reveal
        (10.00, 2.0, "eye"),      # → S06 eye macro
        (16.00, 2.2, "snap"),     # → S09 shutter snap
        (23.67, 2.6, "burial"),   # → S12 burial
        (26.67, 2.2, "finale"),   # → S13 fossil
    ]
    for cut_t, dur, tag in risers:
        nr = noise_riser(dur, 180.0, 8000.0, seed=hash(tag) % 9999)
        tr = tone_riser(dur, 110.0 if tag != "snap" else 146.83, 18.0 if tag == "snap" else 24.0)
        add(score, st(nr, 0.15), cut_t - dur, 0.30)
        add(score, st(tr, -0.15), cut_t - dur, 0.24)

    # ---- HITS: transient + body + sub, aligned sample-exact on the cut ----
    impact_events = []
    hit_specs = [
        (0.067, 0.85, 180.0, "braam"),   # V3 cold-open tease (f2)
        (1.333, 0.55, 165.0, "cut"),
        (3.333, 0.45, 148.0, "cut"),
        (5.333, 0.90, 120.0, "braam"),
        (7.833, 0.55, 138.0, "cut"),
        (10.000, 0.62, 155.0, "cut"),
        (12.167, 0.30, 96.0, "soft"),
        (13.333, 0.35, 110.0, "soft"),
        (16.000, 1.00, 92.0, "braam"),
        (18.167, 0.62, 142.0, "cut"),
        (20.667, 0.55, 128.0, "cut"),
        (23.667, 0.70, 118.0, "cut"),
        (26.667, 1.00, 84.0, "braam"),
        (29.100, 0.55, 74.0, "soft"),
    ]
    for tc, strength, f0, kind in hit_specs:
        mh = metal_hit(1.15, f0, seed=int(tc * 97) % 9999)
        add(impact, st(mh, 0.0), tc, 0.42 * strength)
        add(impact, st(synth_clean_sub_impact(f0 * 0.52, 0.75), 0.0), tc, 0.62 * strength)
        add(impact, st(sub_drop(1.1 + strength, f0 * 0.42, 24.0, seed=int(tc * 31) % 9999), 0.0), tc, 0.55 * strength)
        if kind == "braam":
            br = cinematic_sub_braam_horn(duration_s=1.7, f0_hz=36.71 if tc > 20 else 46.25, sr=SR)
            add(impact, st(br, 0.0), tc, 0.42)
        impact_events.append({"f": int(round(tc * FPS)), "t": round(tc, 4), "strength": round(strength, 3), "kind": kind})

    # ---- WHOOSH-HIT combos: every cut gets a panned movement sweep ----
    for i, fc in enumerate(cuts):
        tc = fc / FPS
        if tc == 13.333:
            continue
        pan0 = -0.8 if i % 2 == 0 else 0.8
        w = hyper_speed_ramp_whoosh(duration_s=0.42, pan_start=pan0, pan_end=-pan0, pitch_hz=230.0 + (i % 4) * 40, sr=SR, seed=700 + i)
        add(foley, w, max(0.0, tc - 0.40), 0.34)

    # ---- V3 WORDLESS HOLES: the score steps back so the picture can breathe ----
    # Each hole is 3+ seconds and the re-entry is a hard (but click-free) swell.
    def hole_env(n_samples):
        env = np.ones(n_samples, dtype=np.float32)
        holes = [(10.50, 14.00, 0.09), (18.45, 21.50, 0.15), (26.20, 29.34, 0.22)]
        ramp = 0.28
        for h0, h1, depth in holes:
            i0, i1 = int(h0 * SR), int(h1 * SR)
            i0r, i1r = int(max(0, h0 - ramp) * SR), int(min(DUR, h1 + ramp) * SR)
            r = i1r - i0r
            seg = np.ones(r, dtype=np.float32)
            fi, fo = i0 - i0r, i1r - i1
            if fi > 1:
                seg[:fi] = np.linspace(1.0, depth, fi, dtype=np.float32) ** 1.5
            if fo > 1:
                seg[-fo:] = np.linspace(depth, 1.0, fo, dtype=np.float32) ** 1.5
            if fo <= 1 and fi > 1:
                seg[fi:] = depth
            elif fi <= 1 and fo > 1:
                seg[:-fo] = depth
            elif fi > 1 and fo > 1:
                seg[fi:r - fo] = depth
            else:
                seg[:] = depth
            env[i0r:i1r] = np.minimum(env[i0r:i1r], seg)
        return env[:, None]

    _hole = hole_env(N)
    score *= _hole
    foley *= _hole * 0.9
    air *= _hole

    # ---- V3 MOTIF: D–F–A–C, stated at the hook, answered in the void, closed at the fossil
    for i, (mt, mf, mg, mp) in enumerate([
        (0.90, 587.33, 0.20, -0.25), (0.99, 698.46, 0.17, 0.10), (1.08, 880.00, 0.15, 0.30), (1.17, 1046.50, 0.13, -0.10),
        (13.62, 880.00, 0.20, 0.0), (14.24, 698.46, 0.16, 0.0),     # answered into the vacuum
        (26.72, 73.42, 0.26, 0.0), (26.90, 110.00, 0.18, 0.0),      # closed on the low motif
    ]):
        bar = synth_marimba_bar(mf, 1.6)
        mono = bar[:, 0] if bar.ndim == 2 else bar
        add(score, st(mono, mp), mt, mg)

    # ---- SILENCE BOX before "Wait." (drop everything, keep a breathing sub) ----
    box0, box1 = 12.98, 13.55   # V3: the deepest point of hole #1
    for bus in (score, foley, impact, air):
        i0, i1 = int(box0 * SR), int(box1 * SR)
        bus[i0:i1] *= np.linspace(1.0, 0.0, i1 - i0, dtype=np.float32)[:, None] ** 2

    # heartbeat under the silence (two beats, very low)
    for hb_t, g in [(12.55, 0.5), (12.95, 0.62)]:
        hb = neural_heartbeat_thump(bpm=52.0, beats=1, sr=SR)
        add(impact, st(hb, 0.0), hb_t, g)

    # ---- Scene-specific foley ----
    add(foley, sonar_ping(660.0, 1.5), 2.10, 0.30)
    add(foley, sonar_ping(587.33, 1.5), 9.30, 0.26)
    add(foley, sonar_ping(493.88, 1.8), 24.10, 0.24)

    # 32-plate shutter: ratchet clicks accelerate into the snap
    for i in range(7):
        t0 = 15.10 + i * 0.115
        clk = crisp_mechanical_ratchet_click(n_clicks=1, spacing_s=0.05, metallic=0.9, sr=SR, seed=810 + i)
        add(foley, st(clk, 0.12 - i * 0.03), t0, 0.22 + i * 0.03)
    snap = crisp_mechanical_ratchet_click(n_clicks=4, spacing_s=0.045, metallic=0.98, sr=SR, seed=830)
    add(foley, st(snap, 0.0), 16.00, 0.52)
    add(foley, st(crystalline_shatter_burst(0.55, 14, SR, 831), 0.0), 16.02, 0.34)

    # Compound-eye lens array servos
    add(foley, st(crisp_mechanical_ratchet_click(n_clicks=9, spacing_s=0.062, metallic=0.72, sr=SR, seed=820), 0.18), 10.35, 0.26)

    # Raptorial strike: wet whip + body slam
    add(foley, st(visceral_wet_squelch(0.30, 0.8, SR, 901), -0.35), 8.05, 0.38)
    add(foley, st(hyper_speed_ramp_whoosh(0.28, -0.9, 0.9, 420.0, SR, 902), 0.0), 7.85, 0.34)

    # Swarm scatter
    add(foley, st(visceral_wet_squelch(0.26, 0.7, SR, 903), 0.4), 18.35, 0.26)
    for i in range(9):
        add(foley, st(bubble_pop(360.0 + i * 55.0, 0.10, seed=910 + i), -0.7 + i * 0.16), 18.30 + i * 0.045, 0.22)

    # Clock ticks during the eye section (psychological tension)
    for i in range(6):
        add(foley, st(clock_tick(), 0.0), 10.55 + i * 0.30, 0.16)

    # Burial: stone grind + muffled boom
    add(foley, st(crystalline_shatter_burst(0.9, 18, SR, 940), 0.0), 23.70, 0.30)
    add(impact, st(synth_clean_sub_impact(42.0, 1.6), 0.0), 23.70, 0.55)

    # Final fossil crystallisation shimmer
    for i in range(7):
        add(score, st(synth_marimba_bar(523.25 * 2 ** (i / 12.0), 1.4)[:, 0], -0.5 + i * 0.16), 26.75 + i * 0.075, 0.13)

    # ---- Reverb tails on design elements (space) ----
    impact = reverb_st(impact, decay=2.1, mix=0.22, seed=3)
    foley = reverb_st(foley, decay=1.2, mix=0.16, seed=5)

    # Master
    out_wav = os.path.join(OUT_DIR, "cambrian_master_v3.wav")
    stats = build_and_verify_eargasm_master(
        vo_bus=vo_bus,
        score_bus=score,
        foley_bus=foley,
        impact_bus=impact,
        sub_air_bus=air,
        line_timings=lines,
        vacuum_window_s=(13.20, 13.54),
        out_wav=out_wav,
        target_lufs=-14.2,
        target_tp=-1.7,
    )
    print("[MASTER]", json.dumps({k: v for k, v in stats.items() if k not in ("vo_lines_db", "mix_lines_db")}))

    pcm, _ = sf.read(out_wav, dtype="float32", always_2d=True)
    frame_env = compute_frame_audio_envelopes(pcm, total_frames=TOTAL_FRAMES, fps=FPS, sr=SR)
    frame_env[0] = [0.0, 0.0]
    frame_env[-1] = [0.0, 0.0]

    write_srt_vtt(lines, os.path.join(EXPORT_DIR, "Cambrian-Genesis-3D-Captions.srt"), os.path.join(EXPORT_DIR, "Cambrian-Genesis-3D-Captions.vtt"))

    lock = {
        "project_id": "cambrian-genesis-3d",
        "version": 3,
        "fps": FPS,
        "bpm": BPM,
        "duration_s": DUR,
        "total_frames": TOTAL_FRAMES,
        "time_stretch_applied": False,
        "vacuum_window_s": [13.20, 13.54],
        "silence_box_s": [12.98, 13.55],
        "audio_stats": stats,
        "shots": shots,
        "shot_cuts": cuts,
        "impacts": impact_events,
        "beats": [round(t, 3) for t in kick_times],
        "lines": lines,
        "words": words,
        "frame_audio_env": frame_env,
    }
    path = os.path.join(PROJECT_DIR, "voice-lock-cambrian.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(lock, f, indent=1)
    print(f"[LOCK] {path} · {len(words)} words · {len(impact_events)} impacts · {len(kick_times)} beats")


if __name__ == "__main__":
    main()
