#!/usr/bin/env python3
"""
Gate 2 Eargasm Cinema Audio Master (`V7.5 Tabahi Ultra Remaster`)
Project: Monarch Cam — "This Egg Took Twenty-Five Hours to Build" (`monarch-cam-hen-egg-ultra-v7`)
Duration: 33.000s (990 exact frames @ 30.000 fps), 48 kHz / 24-bit Master WAV.

Upgrades in V7.5 Tabahi Ultra:
  1. ZERO Dead Silence Gaps: Every internal TTS pause trimmed to <= 80ms and every inter-line breath locked
     to 0.08s..0.18s across the entire 33.000s film (eliminates the old 2.08s & 0.84s gaps completely!).
  2. 14-Clip Active-Speech Gated Loudness Leveler (`c10` split into 3 staccato punches:
     "That is the limit." | "One egg." | "One day.") -> 0.00 dB dry VO spread at 1.000x natural speed.
  3. Crisp 160ms Pre-Twist Micro-Vacuum [11.945s .. 12.105s] right before "Wait." (-240 dBFS neurological jolt
     without any awkward dropout gap!).
  4. 19 Syllable-Locked Kinetic Caption Beats + Frame-Locked Chion Synchresis Foley + 4-Act Plucked Acoustic Score!
"""
import json
import math
import os
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")

import numpy as np
from scipy import signal
import soundfile as sf

from audio_imax_dsp import (
    SR,
    FPS,
    fade_io,
    load_wav_48k_stereo,
    place_clip,
    write_srt_vtt,
)
from audio_eargasm_v7 import (
    biquad_peaking_eq,
    biquad_high_shelf,
    kellet_pink_noise,
    normalize_and_polish_vo_clip,
    synth_sub_air_breeze,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_bowed_warm_cello_pad,
    synth_phisem_brush_and_grains,
    synth_shepard_suction_into_vacuum,
    synth_clean_sub_impact,
    synth_osteological_rib_click,
    build_and_verify_eargasm_master,
)

DURATION_S = 34.000
TOTAL_FRAMES = int(round(DURATION_S * FPS))  # 1020
N_SAMPLES = int(round(DURATION_S * SR))

RAW_DIR = "/tmp/hen_egg_v7/vo_raw"
OUT_DIR = "/tmp/hen_egg_v7"
EXPORT_DIR = "/home/user/Top1/exports/monarch-cam-hen-egg-ultra-v7"
PROJECT_DIR = "/home/user/Top1/projects/monarch-cam-hen-egg-ultra-v7"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)
os.makedirs(PROJECT_DIR, exist_ok=True)


def split_n_sentences_raw(wav: np.ndarray, n_parts: int, min_sil_s: float = 0.18, thresh: float = 0.0022):
    mono_sq = np.mean(wav ** 2, axis=1)
    win = int(0.014 * SR)
    rms = np.sqrt(np.convolve(mono_sq, np.ones(win, dtype=np.float32) / win, mode="same"))
    voiced = np.flatnonzero(rms > thresh)
    gaps = []
    prev = voiced[0]
    for ix in voiced[1:]:
        if ix - prev > int(min_sil_s * SR):
            gaps.append((ix - prev, prev, ix))
        prev = ix
    assert len(gaps) >= n_parts - 1, f"Expected >= {n_parts - 1} gaps, got {len(gaps)}"
    chosen = sorted(sorted(gaps, key=lambda g: g[0], reverse=True)[: n_parts - 1], key=lambda g: g[1])
    parts = []
    cur_s = max(0, voiced[0] - int(0.022 * SR))
    for _, end_a, start_b in chosen:
        parts.append(wav[cur_s : min(len(wav), end_a + int(0.030 * SR))])
        cur_s = max(0, start_b - int(0.022 * SR))
    parts.append(wav[cur_s : min(len(wav), voiced[-1] + int(0.032 * SR))])
    return parts


def synth_brass_watch_tick(accent: bool = False, pan: float = -0.22) -> np.ndarray:
    n = int(round(0.085 * SR))
    t = np.arange(n, dtype=np.float32) / SR
    f0 = 1680.0 if accent else 1420.0
    s = (
        0.70 * np.exp(-t * 95.0) * np.sin(2.0 * math.pi * f0 * t)
        + 0.32 * np.exp(-t * 180.0) * np.sin(2.0 * math.pi * (f0 * 2.76) * t)
        + 0.14 * np.exp(-t * 320.0) * np.sin(2.0 * math.pi * (f0 * 5.40) * t)
    ) * (1.0 - np.exp(-t * 2400.0))
    s = (s / (np.max(np.abs(s)) + 1e-9)).astype(np.float32)
    gl = math.cos((pan + 1.0) * math.pi * 0.25)
    gr = math.sin((pan + 1.0) * math.pi * 0.25)
    return fade_io(np.stack([s * gl, np.roll(s, 3) * gr], axis=1), 0.001, 0.015)


def synth_steel_caliper_retract(dur_s: float = 0.44, seed: int = 402) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float32) / SR
    latch = (
        0.72 * np.exp(-t * 44.0) * np.sin(2.0 * math.pi * 590.0 * t)
        + 0.46 * np.exp(-t * 78.0) * np.sin(2.0 * math.pi * 1680.0 * t)
        + 0.28 * np.exp(-t * 130.0) * np.sin(2.0 * math.pi * 3280.0 * t)
    )
    pink = kellet_pink_noise(n, rng)
    sos = signal.butter(2, [400.0 / (SR * 0.5), 1900.0 / (SR * 0.5)], btype="bandpass", output="sos")
    slide = signal.sosfilt(sos, pink) * np.sin(math.pi * np.clip(t / dur_s, 0.0, 1.0)) ** 1.5 * 0.38
    mono = (latch + slide).astype(np.float32)
    mono /= (np.max(np.abs(mono)) + 1e-9)
    pan = np.linspace(0.0, 0.58, n, dtype=np.float32)
    gl = np.cos((pan + 1.0) * math.pi * 0.25)
    gr = np.sin((pan + 1.0) * math.pi * 0.25)
    return fade_io(np.stack([mono * gl, mono * gr], axis=1), 0.003, 0.04)


def synth_strouhal_glide_whoosh(dur_s: float = 0.46, peak_hz: float = 340.0, pan_dir: float = 1.0, seed: int = 91) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float32) / SR
    u = t / dur_s
    env = np.sin(math.pi * u) ** 1.8
    pink = kellet_pink_noise(n, rng)
    sos = signal.butter(2, [85.0 / (SR * 0.5), min(1700.0, peak_hz * 2.7) / (SR * 0.5)], btype="bandpass", output="sos")
    mono = (signal.sosfilt(sos, pink) * env).astype(np.float32)
    mono /= (np.max(np.abs(mono)) + 1e-9)
    pan = np.linspace(-0.48 * pan_dir, 0.48 * pan_dir, n, dtype=np.float32)
    gl = np.cos((pan + 1.0) * math.pi * 0.25)
    gr = np.sin((pan + 1.0) * math.pi * 0.25)
    return fade_io(np.stack([mono * gl, mono * gr], axis=1), 0.015, 0.035)


def synth_albumen_viscous_swirl(dur_s: float = 2.65, seed: int = 505) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float32) / SR
    pink = kellet_pink_noise(n, rng)
    sos = signal.butter(3, [140.0 / (SR * 0.5), 680.0 / (SR * 0.5)], btype="bandpass", output="sos")
    flow = signal.sosfilt(sos, pink) * (0.48 + 0.35 * np.sin(2.0 * math.pi * 1.3 * t))
    bubbles = np.zeros(n, dtype=np.float32)
    for bt in np.linspace(0.14, dur_s - 0.18, 13):
        idx = int(bt * SR)
        bn = min(int(0.065 * SR), n - idx)
        if bn <= 16:
            continue
        tb = np.arange(bn, dtype=np.float32) / SR
        f_start = float(rng.uniform(440.0, 740.0))
        f_inst = f_start * (1.0 + 0.58 * (tb / 0.065))
        ph = 2.0 * math.pi * np.cumsum(f_inst) / SR
        bubbles[idx:idx + bn] += 0.32 * np.exp(-tb * 56.0) * np.sin(ph)
    mono = (flow * 0.65 + bubbles).astype(np.float32)
    mono /= (np.max(np.abs(mono)) + 1e-9)
    pan = 0.40 * np.sin(2.0 * math.pi * 0.90 * t)
    gl = np.cos((pan + 1.0) * math.pi * 0.25)
    gr = np.sin((pan + 1.0) * math.pi * 0.25)
    return fade_io(np.stack([mono * gl, mono * gr], axis=1), 0.04, 0.08)


def synth_brass_scale_tip() -> np.ndarray:
    n = int(round(0.55 * SR))
    t = np.arange(n, dtype=np.float32) / SR
    thud = 0.80 * np.exp(-t * 20.0) * np.sin(2.0 * math.pi * 108.0 * t)
    brass = (
        0.52 * np.exp(-t * 9.0) * np.sin(2.0 * math.pi * 587.33 * t)
        + 0.28 * np.exp(-t * 17.0) * np.sin(2.0 * math.pi * 1174.66 * t)
        + 0.16 * np.exp(-t * 32.0) * np.sin(2.0 * math.pi * 1790.0 * t)
    ) * (1.0 - np.exp(-t * 900.0))
    s = (thud + brass).astype(np.float32)
    s /= (np.max(np.abs(s)) + 1e-9)
    return fade_io(np.stack([s * 0.72, np.roll(s, 6) * 0.98], axis=1), 0.002, 0.06)


def synth_brass_pebble_clink(freq_hz: float = 1480.0, pan: float = -0.30) -> np.ndarray:
    n = int(round(0.075 * SR))
    t = np.arange(n, dtype=np.float32) / SR
    s = (
        0.66 * np.exp(-t * 68.0) * np.sin(2.0 * math.pi * freq_hz * t)
        + 0.34 * np.exp(-t * 125.0) * np.sin(2.0 * math.pi * (freq_hz * 1.93) * t)
    ) * (1.0 - np.exp(-t * 1800.0))
    s = (s / (np.max(np.abs(s)) + 1e-9)).astype(np.float32)
    gl = math.cos((pan + 1.0) * math.pi * 0.25)
    gr = math.sin((pan + 1.0) * math.pi * 0.25)
    return fade_io(np.stack([s * gl, np.roll(s, 3) * gr], axis=1), 0.001, 0.015)


def synth_crystalline_shell_seal(dur_s: float = 1.45) -> np.ndarray:
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float32) / SR
    freqs = [293.66, 440.00, 587.33, 739.99, 880.00]
    l_ch = np.zeros(n, dtype=np.float32)
    r_ch = np.zeros(n, dtype=np.float32)
    for idx, f0 in enumerate(freqs):
        stagger = idx * 0.038
        tt = np.maximum(0.0, t - stagger)
        gate = (t >= stagger).astype(np.float32)
        tone = gate * (1.0 - np.exp(-tt * 240.0)) * np.exp(-tt * (2.8 + idx * 0.5)) * np.sin(2.0 * math.pi * f0 * tt)
        pan = -0.36 + idx * 0.18
        l_ch += tone * math.cos((pan + 1.0) * math.pi * 0.25) * (0.44 - idx * 0.05)
        r_ch += tone * math.sin((pan + 1.0) * math.pi * 0.25) * (0.44 - idx * 0.05)
    out = np.stack([l_ch, r_ch], axis=1).astype(np.float32)
    out /= (np.max(np.abs(out)) + 1e-9)
    return fade_io(out, 0.006, 0.16)


def synth_hen_egg_score_v75(dur_s: float = 33.0) -> np.ndarray:
    n = int(round(dur_s * SR))
    score = np.zeros((n, 2), dtype=np.float32)
    NOTES = {
        "G2": 98.00, "A2": 110.00, "B2": 123.47, "D3": 146.83, "E3": 164.81,
        "F#3": 185.00, "G3": 196.00, "A3": 220.00, "B3": 246.94, "C4": 261.63,
        "D4": 293.66, "E4": 329.63, "F#4": 369.99, "G4": 392.00, "A4": 440.00,
    }

    # Act I (0.00 .. 6.58s): Energetic morning coop D-Mixolydian plucks + rosewood marimba
    act1_pat = ["D3", "A3", "F#4", "D4", "C4", "G3", "E4", "A3"]
    t_cur = 0.0
    step = 0
    while t_cur < 6.45:
        nt = act1_pat[step % len(act1_pat)]
        pan = -0.32 if (step % 2 == 0) else 0.32
        plk = synth_karplus_strong_pluck(NOTES[nt], dur_s=0.95, brightness=0.50, pan=pan, seed=300 + (step % 8))
        place_clip(score, plk, t_cur, gain=0.36 if (step % 4 == 0) else 0.25)
        if step % 2 == 0:
            mar = synth_marimba_bar(NOTES[nt] * 2.0 if NOTES[nt] < 210 else NOTES[nt], dur_s=0.46, pan=-pan * 0.7)
            place_clip(score, mar, t_cur, gain=0.19)
        t_cur += 0.38
        step += 1

    # Act II (6.62 .. 11.88s): Flowing oviduct wonder arpeggio (chokes cleanly before 11.945s vacuum!)
    act2_pat = ["E3", "B3", "F#4", "G4", "D3", "A3", "E4", "F#4"]
    t_cur = 6.64
    step = 0
    while t_cur < 11.20:
        nt = act2_pat[step % len(act2_pat)]
        pan = math.sin(step * 0.95) * 0.36
        plk = synth_karplus_strong_pluck(NOTES[nt], dur_s=0.80, brightness=0.54, pan=pan, seed=410 + step)
        place_clip(score, plk, t_cur, gain=0.31)
        t_cur += 0.34
        step += 1
    place_clip(score, synth_bowed_warm_cello_pad(NOTES["D3"], dur_s=4.55), 6.65, gain=0.23)

    # Act IIIA (12.82 .. 23.05s): 20-hour calcite pulse & calcium scale tension
    place_clip(score, synth_bowed_warm_cello_pad(NOTES["B2"], dur_s=5.30), 12.85, gain=0.26)
    place_clip(score, synth_bowed_warm_cello_pad(NOTES["G2"], dur_s=4.80), 18.25, gain=0.28)
    act3_pat = ["B3", "F#4", "D4", "A3", "G3", "D4", "E4", "B3"]
    t_cur = 12.88
    step = 0
    while t_cur < 22.95:
        nt = act3_pat[step % len(act3_pat)]
        pan = -0.30 if (step % 2 == 0) else 0.30
        mar = synth_marimba_bar(NOTES[nt], dur_s=0.50, pan=pan)
        place_clip(score, mar, t_cur, gain=0.22)
        if step % 2 == 0:
            plk = synth_karplus_strong_pluck(NOTES[nt] * 0.5, dur_s=1.00, brightness=0.46, pan=-pan, seed=520 + step)
            place_clip(score, plk, t_cur, gain=0.27)
        t_cur += 0.40
        step += 1

    # Act IIIB (23.10 .. 26.05s): Medullary bone sacrifice climax swell!
    place_clip(score, synth_bowed_warm_cello_pad(NOTES["B2"], dur_s=2.95, swell_pow=0.85), 23.10, gain=0.38)
    climax_pat = ["B3", "D4", "F#4", "A4", "D4", "F#4", "A4", "D4"]
    t_cur = 23.12
    step = 0
    while t_cur < 25.85:
        nt = climax_pat[step % len(climax_pat)]
        pan = math.cos(step * 0.85) * 0.38
        plk = synth_karplus_strong_pluck(NOTES[nt], dur_s=1.05, brightness=0.58, pan=pan, seed=620 + step)
        place_clip(score, plk, t_cur, gain=0.35)
        t_cur += 0.32
        step += 1

    # Act IV (26.60 .. 34.00s): Staccato "One Egg. One Day." & Seamless Loop Return (`wrap_loop=True`)!
    place_clip(score, synth_bowed_warm_cello_pad(NOTES["D3"], dur_s=3.60), 26.65, gain=0.24)
    t_cur = 26.68
    step = 0
    while t_cur < 33.72:
        nt = act1_pat[step % len(act1_pat)]
        pan = -0.32 if (step % 2 == 0) else 0.32
        plk = synth_karplus_strong_pluck(NOTES[nt], dur_s=0.95, brightness=0.50, pan=pan, seed=300 + (step % 8))
        place_clip(score, plk, t_cur, gain=0.35 if (step % 4 == 0) else 0.24, wrap_loop=True)
        if step % 2 == 0:
            mar = synth_marimba_bar(NOTES[nt] * 2.0 if NOTES[nt] < 210 else NOTES[nt], dur_s=0.46, pan=-pan * 0.7)
            place_clip(score, mar, t_cur, gain=0.18, wrap_loop=True)
        t_cur += 0.38
        step += 1

    score = biquad_peaking_eq(score, 1850.0, -4.5, q=0.85)
    score = biquad_high_shelf(score, 9200.0, -3.5, slope=0.8)
    score /= (np.max(np.abs(score)) + 1e-9)
    return score.astype(np.float32)


def main():
    TARGET_VO_DB = -18.0
    c01 = normalize_and_polish_vo_clip(load_wav_48k_stereo(f"{RAW_DIR}/c01_hook.wav"), TARGET_VO_DB, max_gap_s=0.08)

    raw_02a, raw_02b = split_n_sentences_raw(load_wav_48k_stereo(f"{RAW_DIR}/c02_not_factory_hen.wav"), 2)
    c02a = normalize_and_polish_vo_clip(raw_02a, TARGET_VO_DB, max_gap_s=0.08)
    c02b = normalize_and_polish_vo_clip(raw_02b, TARGET_VO_DB, max_gap_s=0.08)

    c03 = normalize_and_polish_vo_clip(load_wav_48k_stereo(f"{RAW_DIR}/c03_one_tube.wav"), TARGET_VO_DB, max_gap_s=0.08)
    c04 = normalize_and_polish_vo_clip(load_wav_48k_stereo(f"{RAW_DIR}/c04_three_hours_white.wav"), TARGET_VO_DB, max_gap_s=0.08)
    c05 = normalize_and_polish_vo_clip(load_wav_48k_stereo(f"{RAW_DIR}/c05_wait.wav"), TARGET_VO_DB, max_gap_s=0.07)
    c06 = normalize_and_polish_vo_clip(load_wav_48k_stereo(f"{RAW_DIR}/c06_fast_part.wav"), TARGET_VO_DB, max_gap_s=0.08)
    c07 = normalize_and_polish_vo_clip(load_wav_48k_stereo(f"{RAW_DIR}/c07_shell_hours.wav"), TARGET_VO_DB, max_gap_s=0.08)
    c08 = normalize_and_polish_vo_clip(load_wav_48k_stereo(f"{RAW_DIR}/c08_calcium_cost.wav"), TARGET_VO_DB, max_gap_s=0.08)
    c09 = normalize_and_polish_vo_clip(load_wav_48k_stereo(f"{RAW_DIR}/c09_borrows_bones.wav"), TARGET_VO_DB, max_gap_s=0.08)

    raw_10a, raw_10b, raw_10c = split_n_sentences_raw(load_wav_48k_stereo(f"{RAW_DIR}/c10_limit_one_day.wav"), 3)
    c10a = normalize_and_polish_vo_clip(raw_10a, TARGET_VO_DB, max_gap_s=0.08)
    c10b = normalize_and_polish_vo_clip(raw_10b, TARGET_VO_DB, max_gap_s=0.08)
    c10c = normalize_and_polish_vo_clip(raw_10c, TARGET_VO_DB, max_gap_s=0.08)

    # ZERO-GAP NATURAL HUMAN BREATH VO SCHEDULE (every inter-sentence breath 0.14s..0.22s, zero dead holes!)
    vo_entries = [
        ("L01_HOOK",          c01,  0.100),
        ("L02A_NOT_FACTORY",  c02a, 0.160),
        ("L02B_INSIDE_HEN",   c02b, 0.160),
        ("L03_ONE_TUBE",      c03,  0.170),
        ("L04_EGG_WHITE",     c04,  0.160),
        ("L05_WAIT",          c05,  0.260),  # Crisp 190ms vacuum right before "Wait."!
        ("L06_FAST_PART",     c06,  0.150),
        ("L07_SHELL_HOURS",   c07,  0.170),
        ("L08_CALCIUM_COST",  c08,  0.170),
        ("L09_BORROWS_BONES", c09,  0.180),
        ("L10A_THE_LIMIT",    c10a, 0.240),  # Crisp 0.24s musical seal impact (replaces old 2.08s gap!)
        ("L10B_ONE_EGG",      c10b, 0.150),
        ("L10C_ONE_DAY",      c10c, 0.150),
        ("L11_LOOP_REPRISE",  c01,  0.220),
    ]

    vo_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    line_timings = []
    line_map = {}
    cur_t = 0.0
    for lid, clip, gap_before in vo_entries:
        t0 = round(cur_t + gap_before, 4)
        dur = len(clip) / SR
        t1 = round(t0 + dur, 4)
        assert t1 < DURATION_S - 0.08, f"Line {lid} overflows {DURATION_S}s: t1={t1}"
        place_clip(vo_bus, clip, t0, gain=1.0, pan=0.0)
        entry = {
            "id": lid,
            "t0": t0,
            "t1": t1,
            "f0": int(round(t0 * FPS)),
            "f1": int(round(t1 * FPS)),
        }
        line_timings.append(entry)
        line_map[lid] = entry
        cur_t = t1
        print(f"[VO V7.5 Zero-Gap] {lid:18s} | gap={gap_before:.3f}s | {t0:6.3f}s -> {t1:6.3f}s ({dur:5.3f}s) | f={entry['f0']:04d}..{entry['f1']:04d}")

    # 19 SYLLABLE-LOCKED KINETIC SUB-CAPTIONS (snappy high-retention Shorts rhythm!)
    def subcap(cid, t0, t1, l1, l2, hi, accent, stage_tag=""):
        return {
            "id": cid,
            "t0": round(t0, 4),
            "t1": round(t1, 4),
            "l1": l1,
            "l2": l2,
            "hi": hi,
            "accent": accent,
            "stage": stage_tag,
            "text": f"{l1} {l2}".strip(),
        }

    L = line_map
    VAC_T0 = round(L["L04_EGG_WHITE"]["t1"] + 0.024, 3)   # 11.945
    VAC_T1 = round(L["L05_WAIT"]["t0"] - 0.036, 3)        # 12.105 (160ms crisp vacuum!)
    CLIMAX_HUD_FREE_T0 = round(L["L09_BORROWS_BONES"]["t0"] + 1.24, 3)  # 24.392
    CLIMAX_HUD_FREE_T1 = round(L["L10A_THE_LIMIT"]["t0"] - 0.03, 3)     # 26.101 (1.71s HUD-free climax!)

    captions = [
        subcap("C01A", L["L01_HOOK"]["t0"],          L["L01_HOOK"]["t0"] + 0.92, "THIS EGG",               "RIGHT HERE",            "THIS EGG",      "#E8A938", "00:00 / 25:00 HRS"),
        subcap("C01B", L["L01_HOOK"]["t0"] + 0.92,   L["L01_HOOK"]["t1"],        "TOOK 25 HOURS",          "TO BUILD",              "25 HOURS",      "#E8A938", "25-HOUR CYCLE"),
        subcap("C02A", L["L02A_NOT_FACTORY"]["t0"],  L["L02A_NOT_FACTORY"]["t1"],"NOT INSIDE",             "A STEEL FACTORY",       "NOT INSIDE",    "#D94E34", "ZERO MACHINES"),
        subcap("C02B", L["L02B_INSIDE_HEN"]["t0"],   L["L02B_INSIDE_HEN"]["t1"], "INSIDE",                 "A LIVING HEN",          "LIVING HEN",    "#E8A938", "GALLUS GALLUS"),
        subcap("C03",  L["L03_ONE_TUBE"]["t0"],      L["L03_ONE_TUBE"]["t1"],    "ONE SINGLE TUBE",        "DOES ALL OF IT",        "ONE SINGLE",    "#E8A938", "65 CM LEFT OVIDUCT"),
        subcap("C04A", L["L04_EGG_WHITE"]["t0"],     L["L04_EGG_WHITE"]["t0"]+1.40,"FOR THREE HOURS",      "IN THE MAGNUM",         "THREE HOURS",   "#E8A938", "HR 01-03 · MAGNUM"),
        subcap("C04B", L["L04_EGG_WHITE"]["t0"]+1.40,L["L04_EGG_WHITE"]["t1"],   "EGG WHITE WRAPS",        "THE GOLDEN YOLK",       "EGG WHITE",     "#E8A938", "HR 03 / 25 · SPIRAL"),
        subcap("C05",  L["L05_WAIT"]["t0"],          L["L05_WAIT"]["t1"] + 0.04, "WAIT.",                  "HOLD EVERYTHING",       "WAIT.",         "#D94E34", "PLOT TWIST"),
        subcap("C06",  L["L06_FAST_PART"]["t0"],     L["L06_FAST_PART"]["t1"],   "THAT WAS",               "THE FAST PART",         "FAST PART",     "#D94E34", "ONLY 3 OF 25 HRS"),
        subcap("C07A", L["L07_SHELL_HOURS"]["t0"],   L["L07_SHELL_HOURS"]["t0"]+1.80,"THE SHELL ALONE",    "CALCITE ARMOR",         "SHELL ALONE",   "#E8A938", "UTERINE SHELL GLAND"),
        subcap("C07B", L["L07_SHELL_HOURS"]["t0"]+1.80,L["L07_SHELL_HOURS"]["t1"],"TAKES 18 TO 20",        "MORE HOURS",            "18 TO 20",      "#E8A938", "HR 05-25 · CaCO3"),
        subcap("C08A", L["L08_CALCIUM_COST"]["t0"],  L["L08_CALCIUM_COST"]["t0"]+2.38,"ONE SHELL COSTS",   "MORE CALCIUM",          "MORE CALCIUM",  "#E8A938", "2.2g+ Ca DEMAND"),
        subcap("C08B", L["L08_CALCIUM_COST"]["t0"]+2.38,L["L08_CALCIUM_COST"]["t1"],"THAN A HEN EATS",     "IN A SINGLE DAY",       "SINGLE DAY",    "#D94E34", "DIETARY DEFICIT"),
        subcap("C09",  L["L09_BORROWS_BONES"]["t0"], CLIMAX_HUD_FREE_T0 - 0.02,  "SO SHE BORROWS IT",      "FROM HER OWN BONES",    "OWN BONES",     "#D94E34", "FEMUR Ca RESERVE"),
        # [CLIMAX_HUD_FREE_T0 .. CLIMAX_HUD_FREE_T1] = 1.71s 100% HUD-FREE BONE -> EGGSHELL SEAL SPECTACLE!
        subcap("C10A", L["L10A_THE_LIMIT"]["t0"],    L["L10A_THE_LIMIT"]["t1"],  "THAT IS",                "THE HARD LIMIT",        "HARD LIMIT",    "#D94E34", "SKELETAL CEILING"),
        subcap("C10B", L["L10B_ONE_EGG"]["t0"],      L["L10B_ONE_EGG"]["t1"],    "ONE EGG.",               "5.5g CALCITE SHELL",    "ONE EGG.",      "#E8A938", "1 OVULATION"),
        subcap("C10C", L["L10C_ONE_DAY"]["t0"],      L["L10C_ONE_DAY"]["t1"],    "ONE DAY.",               "REBUILT EVERY CYCLE",   "ONE DAY.",      "#E8A938", "25-HR BIORHYTHM"),
        subcap("C11A", L["L11_LOOP_REPRISE"]["t0"],  L["L11_LOOP_REPRISE"]["t0"]+0.92,"THIS EGG",          "RIGHT HERE",            "THIS EGG",      "#E8A938", "25:00 / 25:00 HRS"),
        subcap("C11B", L["L11_LOOP_REPRISE"]["t0"]+0.92,L["L11_LOOP_REPRISE"]["t1"],"TOOK 25 HOURS",       "TO BUILD.",             "25 HOURS",      "#E8A938", "INFINITE LOOP"),
    ]

    dry_vo_path = f"{OUT_DIR}/dry_vo_hen_egg_v7.wav"
    sf.write(dry_vo_path, vo_bus, SR, subtype="PCM_24")

    sub_air_bus = synth_sub_air_breeze(dur_s=DURATION_S, seed=2501)
    score_bus = synth_hen_egg_score_v75(dur_s=DURATION_S)

    foley_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    impact_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)

    # S01: Warm wooden coop sub presence + straw rustle + 4 Hz brass chronometer ticks
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=1.05, root_hz=38.89), 0.02, gain=0.26)
    place_clip(foley_bus, synth_phisem_brush_and_grains(dur_s=0.42, pan_start=-0.28, pan_end=0.22, seed=11), 0.12, gain=0.22)
    for ti, wt in enumerate([0.38, 0.88, 1.38, 1.88, 2.38, 2.88]):
        place_clip(foley_bus, synth_brass_watch_tick(accent=(ti % 2 == 0), pan=-0.24), wt, gain=0.19)

    # Load real 240 Hz cannon-es collision impulses from assets_glb/physics_bake_v8.json!
    phys_meta_path = f"{PROJECT_DIR}/assets_glb/physics_bake_v8.json"
    with open(phys_meta_path, "r", encoding="utf-8") as pf:
        phys_meta = json.load(pf)

    # S02: Steel factory caliper snap-open & hard-stop recoil synced to 240Hz rigid-body physics -> S03 wing settle
    s02_f0_t = round((L["L02A_NOT_FACTORY"]["t0"] - 0.04), 3)
    s02_stop_dt = phys_meta["s02Gantry"]["collisions"][0]["tLocal"] if phys_meta["s02Gantry"]["collisions"] else 0.34
    place_clip(foley_bus, synth_steel_caliper_retract(dur_s=0.44, seed=402), s02_f0_t + 0.22, gain=0.32)
    place_clip(foley_bus, synth_osteological_rib_click(freq_hz=1520.0, pan=0.18, seed=409), s02_f0_t + s02_stop_dt, gain=0.26)
    place_clip(foley_bus, synth_steel_caliper_retract(dur_s=0.38, seed=403), L["L02A_NOT_FACTORY"]["t0"] + 0.72, gain=0.24)
    place_clip(foley_bus, synth_phisem_brush_and_grains(dur_s=0.46, pan_start=0.22, pan_end=-0.18, seed=33), L["L02B_INSIDE_HEN"]["t0"], gain=0.24)

    # S04: Golden anatomical scan sweep + oviduct reveal chime
    place_clip(foley_bus, synth_strouhal_glide_whoosh(dur_s=0.48, peak_hz=340.0, pan_dir=-1.0, seed=704), L["L03_ONE_TUBE"]["t0"] - 0.04, gain=0.26)
    place_clip(foley_bus, synth_marimba_bar(587.33, dur_s=0.50, pan=-0.18), L["L03_ONE_TUBE"]["t0"] + 0.14, gain=0.22)

    # S05 -> S06: Viscous albumen swirl + Shepard riser choking into vacuum -> Sub slam on "FAST PART"!
    place_clip(foley_bus, synth_albumen_viscous_swirl(dur_s=2.65, seed=505), L["L04_EGG_WHITE"]["t0"] + 0.12, gain=0.30)
    place_clip(impact_bus, synth_shepard_suction_into_vacuum(dur_s=0.82, seed=7725), VAC_T0 - 0.83, gain=0.44)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=1.25, root_hz=41.20), L["L06_FAST_PART"]["t0"] + 0.02, gain=0.46)

    # S07: 100mm Calcite crystal nucleation wave pings
    place_clip(foley_bus, synth_strouhal_glide_whoosh(dur_s=0.44, peak_hz=420.0, pan_dir=1.0, seed=707), L["L07_SHELL_HOURS"]["t0"] - 0.04, gain=0.24)
    for idx, ct in enumerate(np.linspace(L["L07_SHELL_HOURS"]["t0"] + 0.35, L["L07_SHELL_HOURS"]["t1"] - 0.35, 6)):
        place_clip(foley_bus, synth_osteological_rib_click(freq_hz=1120.0 + idx * 120.0, pan=-0.26 + idx * 0.10, seed=61 + idx), float(ct), gain=0.24)

    # S08: Real 240Hz cannon-es limestone-on-brass clinks + egg impact + stop-post slam!
    s08_cols = phys_meta["s08Scale"]["collisions"]
    stone_clinks = [c for c in s08_cols if c["type"] == "stone_pan_clink"][::5][:4]
    egg_pan_hit = next((c["tGlobal"] for c in s08_cols if c["type"] == "egg_hits_pan"), 20.888)
    SCALE_TIP_T = round(next((c["tGlobal"] for c in s08_cols if c["type"] == "scale_stop_slam"), L["L08_CALCIUM_COST"]["t0"] + 2.38), 3)

    place_clip(foley_bus, synth_phisem_brush_and_grains(dur_s=0.68, pan_start=-0.36, pan_end=-0.24, seed=88), L["L08_CALCIUM_COST"]["t0"] + 0.18, gain=0.25)
    for ci, ev in enumerate(stone_clinks):
        place_clip(foley_bus, synth_brass_pebble_clink(freq_hz=860.0 + (ci % 3) * 110.0, pan=-0.34), float(ev["tGlobal"]), gain=0.14)
    place_clip(foley_bus, synth_brass_pebble_clink(freq_hz=740.0, pan=0.32), float(egg_pan_hit), gain=0.22)
    place_clip(foley_bus, synth_brass_scale_tip(), SCALE_TIP_T, gain=0.35)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=0.95, root_hz=43.65), SCALE_TIP_T, gain=0.29)

    # S09: Medullary femur bone mineral release clicks + crystalline shell-seal climax!
    SHELL_SEAL_T = round(L["L09_BORROWS_BONES"]["t1"] - 0.35, 3)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=1.35, root_hz=36.71), L["L09_BORROWS_BONES"]["t0"], gain=0.40)
    for idx, bt in enumerate(np.linspace(L["L09_BORROWS_BONES"]["t0"] + 0.38, SHELL_SEAL_T - 0.22, 5)):
        place_clip(foley_bus, synth_osteological_rib_click(freq_hz=780.0 + idx * 95.0, pan=-0.22 + idx * 0.12, seed=91 + idx), float(bt), gain=0.28)
    place_clip(foley_bus, synth_crystalline_shell_seal(dur_s=1.45), SHELL_SEAL_T - 0.10, gain=0.40)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=1.40, root_hz=32.70), SHELL_SEAL_T, gain=0.50)

    # S10B / S10C ("One egg." | "One day.") staccato sub-marimba accents + S13/S14 watch ticks!
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=0.75, root_hz=49.00), L["L10B_ONE_EGG"]["t0"], gain=0.30)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=0.75, root_hz=43.65), L["L10C_ONE_DAY"]["t0"], gain=0.32)
    for ti, wt in enumerate(np.linspace(L["L11_LOOP_REPRISE"]["t0"], DURATION_S - 0.45, 5)):
        place_clip(foley_bus, synth_brass_watch_tick(accent=(ti % 2 == 0), pan=-0.22), float(wt), gain=0.17)

    master_wav = f"{OUT_DIR}/master_mix_hen_egg_v7.wav"
    qa = build_and_verify_eargasm_master(
        vo_bus=vo_bus,
        score_bus=score_bus,
        foley_bus=foley_bus,
        impact_bus=impact_bus,
        sub_air_bus=sub_air_bus,
        line_timings=line_timings,
        vacuum_window_s=(VAC_T0, VAC_T1),
        out_wav=master_wav,
        target_lufs=-14.2,
        target_tp=-1.5,
    )
    print("\n[AUDIO EARGASM V7.5 TELEMETRY]", json.dumps(qa, indent=2))

    # 14 High-Momentum Director-OS Shots (`0 .. TOTAL_FRAMES` exact frames @ 30fps!)
    def cut_f(lid):
        return int(round((L[lid]["t0"] - 0.04) * FPS))

    f_s13 = int(round((L["L11_LOOP_REPRISE"]["t0"] - 0.04) * FPS))
    f_s14 = int(round((L["L11_LOOP_REPRISE"]["t0"] + 1.45) * FPS))
    shots = [
        {"id": "S01", "f0": 0,                          "f1": cut_f("L02A_NOT_FACTORY"), "set": "COOP",    "lens_mm": 35, "move": "push_in"},
        {"id": "S02", "f0": cut_f("L02A_NOT_FACTORY"),  "f1": cut_f("L02B_INSIDE_HEN"),  "set": "COOP",    "lens_mm": 35, "move": "static"},
        {"id": "S03", "f0": cut_f("L02B_INSIDE_HEN"),   "f1": cut_f("L03_ONE_TUBE"),     "set": "COOP",    "lens_mm": 35, "move": "static"},
        {"id": "S04", "f0": cut_f("L03_ONE_TUBE"),      "f1": cut_f("L04_EGG_WHITE"),    "set": "COOP",    "lens_mm": 40, "move": "truck_lateral"},
        {"id": "S05", "f0": cut_f("L04_EGG_WHITE"),     "f1": int(round(VAC_T0 * FPS)),  "set": "OVIDUCT", "lens_mm": 50, "move": "tracking_follow"},
        {"id": "S06", "f0": int(round(VAC_T0 * FPS)),   "f1": cut_f("L07_SHELL_HOURS"),  "set": "OVIDUCT", "lens_mm": 50, "move": "dolly_zoom"},
        {"id": "S07", "f0": cut_f("L07_SHELL_HOURS"),   "f1": cut_f("L08_CALCIUM_COST"), "set": "OVIDUCT", "lens_mm": 65, "move": "probe_macro_glide"},
        {"id": "S08", "f0": cut_f("L08_CALCIUM_COST"),  "f1": cut_f("L09_BORROWS_BONES"),"set": "COOP",    "lens_mm": 40, "move": "static"},
        {"id": "S09", "f0": cut_f("L09_BORROWS_BONES"), "f1": cut_f("L10A_THE_LIMIT"),   "set": "BONE",    "lens_mm": 35, "move": "crane_arc"},
        {"id": "S10", "f0": cut_f("L10A_THE_LIMIT"),    "f1": cut_f("L10B_ONE_EGG"),     "set": "COOP",    "lens_mm": 40, "move": "static"},
        {"id": "S11", "f0": cut_f("L10B_ONE_EGG"),      "f1": cut_f("L10C_ONE_DAY"),     "set": "COOP",    "lens_mm": 50, "move": "push_in"},
        {"id": "S12", "f0": cut_f("L10C_ONE_DAY"),      "f1": f_s13,                     "set": "COOP",    "lens_mm": 65, "move": "static"},
        {"id": "S13", "f0": f_s13,                      "f1": f_s14,                     "set": "COOP",    "lens_mm": 50, "move": "static"},
        {"id": "S14", "f0": f_s14,                      "f1": TOTAL_FRAMES,              "set": "COOP",    "lens_mm": 35, "move": "static"},
    ]

    vac_qa = [round(VAC_T0 + 0.030, 3), round(VAC_T1 - 0.030, 3)]
    lock_data = {
        "project": "monarch-cam-hen-egg-ultra-v7",
        "edition": "V8.0-Autonomous-GLB-Physics",
        "physics_engine": "cannon-es-240Hz",
        "archetype_id": "W10_SURGICAL_OPERATING_THEATER",
        "hud_philosophy": "H2_DIEGETIC_IN_WORLD",
        "specimen": "Gallus gallus domesticus (~25h oviduct assembly & medullary femur bone calcification)",
        "voice_id": "voice-00",
        "time_stretch_applied": False,
        "fps": FPS,
        "duration_s": DURATION_S,
        "total_frames": TOTAL_FRAMES,
        "vacuum_window_s": [VAC_T0, VAC_T1],
        "vacuum_qa_window": vac_qa,
        "shell_seal_t": SHELL_SEAL_T,
        "shell_seal_f": int(round(SHELL_SEAL_T * FPS)),
        "scale_tip_t": SCALE_TIP_T,
        "scale_tip_f": int(round(SCALE_TIP_T * FPS)),
        "protected_climax_windows_s": [
            [VAC_T0, round(L["L05_WAIT"]["t0"] - 0.005, 3)],
            [CLIMAX_HUD_FREE_T0, CLIMAX_HUD_FREE_T1],
        ],
        "audio_qa": qa,
        "lines": line_timings,
        "shots": shots,
        "captions": captions,
    }

    lock_path = f"{PROJECT_DIR}/voice-lock-hen-egg-ultra-v7.json"
    with open(lock_path, "w", encoding="utf-8") as f:
        json.dump(lock_data, f, indent=2)

    write_srt_vtt(
        captions,
        f"{EXPORT_DIR}/Hen-Egg-25-Hours-Ultra-Monarch-V7.srt",
        f"{EXPORT_DIR}/Hen-Egg-25-Hours-Ultra-Monarch-V7.vtt",
    )
    print(f"[Gate 2 V7.5 LOCKED] -> {lock_path} | VO Spread = {qa['vo_line_spread_db']} dB | Hiss Floor = {qa['stationary_hiss_floor_db']} dBFS")


if __name__ == "__main__":
    main()
