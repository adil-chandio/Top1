"""
Monarch V10.5 God-Level DSP Forced Syllable-Valley Word Aligner & GPU Audio-Envelope Exporter
(`tools/monarch-v6-imax-sdk/python/word_aligner_v10.py`).

Provides zero-time-stretch (`1.000x` natural speech) millisecond word-boundary alignment
using `300-3400 Hz` vowel-nucleus envelope valley search + per-frame `[sub, trans]` GPU shader telemetry
and dynamic psychoacoustic burial low-pass muffle sweeps!
"""
from __future__ import annotations

import re
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt


def count_syllables_approx(word: str) -> int:
    clean = re.sub(r"[^a-zA-Z]", "", word).lower()
    if not clean:
        return 1
    groups = re.findall(r"[aeiouy]+", clean)
    n = len(groups)
    if clean.endswith("e") and n > 1 and not clean.endswith("le"):
        n -= 1
    return max(1, n)


def align_words_in_vo_clip(
    clip_mono: np.ndarray,
    text: str,
    line_t0: float,
    sr: int = 48000,
    line_id: str = "",
) -> list[dict]:
    """
    Forced-aligns `text` words inside `clip_mono` using 5 ms RMS vowel-energy valley snapping
    weighted by phoneme/syllable duration, returning `[{'w', 't0', 't1', 'line_id'}, ...]`.
    """
    words = [w for w in text.strip().split() if w]
    if not words:
        return []
    dur_s = len(clip_mono) / float(sr)
    if len(words) == 1:
        return [{"w": words[0].upper(), "t0": round(line_t0, 4), "t1": round(line_t0 + dur_s, 4), "line_id": line_id}]

    sos_v = butter(3, [300.0 / (sr * 0.5), 3400.0 / (sr * 0.5)], btype="band", output="sos")
    v_sig = sosfiltfilt(sos_v, clip_mono.astype(np.float64))
    hop = max(1, int(0.005 * sr))  # 5 ms resolution
    n_hops = max(len(words) + 2, len(v_sig) // hop)
    trimmed = v_sig[: n_hops * hop].reshape(n_hops, hop)
    env = np.sqrt(np.mean(trimmed * trimmed, axis=1) + 1e-12)

    peak = float(np.max(env)) + 1e-9
    active_idx = np.where(env > peak * 0.045)[0]
    h_start = int(active_idx[0]) if len(active_idx) > 0 else 0
    h_end = int(active_idx[-1] + 1) if len(active_idx) > 0 else n_hops
    span = max(len(words), h_end - h_start)

    weights = np.array(
        [count_syllables_approx(w) * 1.15 + 0.10 * len(re.sub(r"[^a-zA-Z0-9]", "", w)) + (0.35 if w.endswith((",", ".", "—")) else 0.0) for w in words],
        dtype=np.float64,
    )
    cum = np.concatenate([[0.0], np.cumsum(weights) / np.sum(weights)])
    raw_cuts = [h_start + int(round(c * span)) for c in cum]
    raw_cuts[0] = 0
    raw_cuts[-1] = n_hops

    snapped = [0]
    for k in range(1, len(words)):
        target = raw_cuts[k]
        lo = max(snapped[-1] + 4, target - 14)
        hi = min(n_hops - (len(words) - k) * 4, target + 14)
        if hi > lo:
            window = env[lo : hi + 1]
            dist_pen = 0.15 * peak * np.abs(np.arange(lo, hi + 1) - target) / 14.0
            best = lo + int(np.argmin(window + dist_pen))
        else:
            best = max(snapped[-1] + 2, target)
        snapped.append(best)
    snapped.append(n_hops)

    out = []
    for i, w in enumerate(words):
        wt0 = line_t0 + (snapped[i] * hop) / float(sr)
        wt1 = line_t0 + (snapped[i + 1] * hop) / float(sr) if i < len(words) - 1 else (line_t0 + dur_s)
        out.append({"w": w.upper(), "t0": round(wt0, 4), "t1": round(wt1, 4), "line_id": line_id})
    return out


def compute_frame_audio_envelopes(
    stereo_mix: np.ndarray,
    total_frames: int,
    fps: float = 30.0,
    sr: int = 48000,
) -> list[list[float]]:
    """
    Computes normalized `[sub_0_1, trans_0_1]` envelopes per video frame so WebGL2 GLSL shaders
    and kinetic hero words pulse deterministically with sub-bass (`24-120 Hz`) and transients (`1.2-6 kHz`).
    """
    mono = 0.5 * (stereo_mix[:, 0].astype(np.float64) + stereo_mix[:, 1].astype(np.float64))
    sos_sub = butter(3, [24.0 / (sr * 0.5), 120.0 / (sr * 0.5)], btype="band", output="sos")
    sos_tr = butter(3, [1200.0 / (sr * 0.5), 6000.0 / (sr * 0.5)], btype="band", output="sos")
    sub_sig = sosfiltfilt(sos_sub, mono)
    tr_sig = sosfiltfilt(sos_tr, mono)

    spf = int(round(sr / fps))
    sub_arr = np.zeros(total_frames, dtype=np.float64)
    tr_arr = np.zeros(total_frames, dtype=np.float64)
    for f in range(total_frames):
        i0 = f * spf
        i1 = min(len(mono), i0 + spf)
        if i1 > i0:
            sub_arr[f] = np.sqrt(np.mean(sub_sig[i0:i1] ** 2))
            tr_arr[f] = np.sqrt(np.mean(tr_sig[i0:i1] ** 2))

    sub_p98 = max(1e-6, float(np.percentile(sub_arr, 98)))
    tr_p98 = max(1e-6, float(np.percentile(tr_arr, 98)))
    sub_n = np.clip(sub_arr / sub_p98, 0.0, 1.0)
    tr_n = np.clip(tr_arr / tr_p98, 0.0, 1.0)
    return [[round(float(sub_n[f]), 3), round(float(tr_n[f]), 3)] for f in range(total_frames)]


def apply_burial_lowpass_sweep(
    stereo_stem: np.ndarray,
    t_start: float,
    t_end: float,
    sr: int = 48000,
    f_hi: float = 16000.0,
    f_lo: float = 240.0,
    steps: int = 24,
) -> None:
    """
    Time-varying sub-permafrost / underwater occlusion low-pass filter (`16 kHz -> 240 Hz`)
    right before a Villeneuve dead-vacuum silence drop!
    """
    i0 = max(0, int(round(t_start * sr)))
    i1 = min(len(stereo_stem), int(round(t_end * sr)))
    if i1 <= i0 + 64:
        return
    edges = np.linspace(i0, i1, steps + 1, dtype=int)
    for k in range(steps):
        a, b = int(edges[k]), int(edges[k + 1])
        if b <= a + 8:
            continue
        u = (k + 0.5) / steps
        fc = f_hi * ((f_lo / f_hi) ** (u ** 1.35))
        sos = butter(2, min(0.48, fc / (sr * 0.5)), btype="low", output="sos")
        for ch in range(stereo_stem.shape[1]):
            stereo_stem[a:b, ch] = sosfilt(sos, stereo_stem[a:b, ch]).astype(stereo_stem.dtype)
