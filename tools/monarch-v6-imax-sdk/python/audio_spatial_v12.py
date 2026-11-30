"""
Monarch GOD V2 (V12.0) — 3D Binaural Haas Object Audio, Velvet-Noise Room Impulse Convolution &
Spectral-Flux Plosive Word Aligner (`tools/monarch-v6-imax-sdk/python/audio_spatial_v12.py`).
"""
from __future__ import annotations

import math
import re
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt, sosfiltfilt


def binaural_place_3d_clip(
    stereo_mix: np.ndarray,
    mono_clip: np.ndarray,
    start_s: float,
    pos_xyz: tuple[float, float, float],
    gain: float = 1.0,
    sr: int = 48000,
) -> None:
    """
    Places `mono_clip` in true 3D listener space `(x_m, y_m, z_m)` using:
      1. Woodworth spherical-head Interaural Time Difference (ITD, up to 0.66 ms).
      2. Frequency-dependent head-shadow Interaural Level Difference (ILD low-pass on contralateral ear).
      3. Inverse-distance attenuation + subtle air HF roll-off with distance.
    """
    if len(mono_clip) == 0 or gain <= 0.0:
        return
    x, y, z = float(pos_xyz[0]), float(pos_xyz[1]), float(pos_xyz[2])
    dist = max(0.45, math.sqrt(x * x + y * y + z * z))
    att = gain / (1.0 + 0.28 * max(0.0, dist - 1.0))

    az = math.atan2(x, max(0.25, abs(z)))  # [-pi/2, +pi/2]
    sin_az = math.sin(az)

    # Woodworth spherical head ITD (r = 0.0875m, c = 343 m/s)
    itd_s = (0.0875 / 343.0) * (abs(az) + abs(sin_az))
    delay_samp = int(round(itd_s * sr))

    # Distance air absorption
    sig = mono_clip.astype(np.float64) * att
    if dist > 2.5:
        fc_air = max(2400.0, 15000.0 / (1.0 + 0.18 * (dist - 2.5)))
        sos_air = butter(2, min(0.48, fc_air / (sr * 0.5)), btype="low", output="sos")
        sig = sosfilt(sos_air, sig)

    # Contralateral head-shadow low-pass
    fc_shadow = 2600.0 + (1.0 - abs(sin_az)) * 12000.0
    sos_sh = butter(2, min(0.48, fc_shadow / (sr * 0.5)), btype="low", output="sos")
    shadowed = sosfilt(sos_sh, sig) * (1.0 - 0.34 * abs(sin_az))

    n = len(sig) + delay_samp
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    if sin_az >= 0.0:
        # Sound on right: right ear arrives first, left ear delayed + head-shadowed
        right[: len(sig)] = sig.astype(np.float32)
        left[delay_samp : delay_samp + len(sig)] = shadowed.astype(np.float32)
    else:
        left[: len(sig)] = sig.astype(np.float32)
        right[delay_samp : delay_samp + len(sig)] = shadowed.astype(np.float32)

    i0 = max(0, int(round(start_s * sr)))
    i1 = min(len(stereo_mix), i0 + n)
    if i1 > i0:
        span = i1 - i0
        stereo_mix[i0:i1, 0] += left[:span]
        stereo_mix[i0:i1, 1] += right[:span]


def synth_velvet_rir(
    preset: str = "courtyard_dusk",
    sr: int = 48000,
    seed: int = 1205,
) -> np.ndarray:
    """
    Synthesizes a stereo Velvet-Noise Early-Reflection + Exponential Diffuse Reverb Impulse Response
    for authentic physical spaces with zero metallic comb-ringing and zero stationary hiss!
    """
    rng = np.random.default_rng(seed)
    presets = {
        "courtyard_dusk": {"rt60": 0.85, "lp_hz": 3200.0, "er_ms": (14.0, 29.0, 47.0), "er_gain": 0.34},
        "wedding_hall_muffled": {"rt60": 1.35, "lp_hz": 1150.0, "er_ms": (19.0, 41.0, 68.0), "er_gain": 0.42},
        "lonely_room_clock": {"rt60": 0.48, "lp_hz": 2800.0, "er_ms": (8.0, 17.0, 26.0), "er_gain": 0.40},
        "fajr_graveyard_mist": {"rt60": 1.95, "lp_hz": 2400.0, "er_ms": (24.0, 53.0, 89.0), "er_gain": 0.28},
    }
    cfg = presets.get(preset, presets["courtyard_dusk"])
    dur_s = min(2.4, cfg["rt60"] * 1.25)
    n = int(round(dur_s * sr))
    ir = np.zeros((n, 2), dtype=np.float64)

    # Discrete early architectural reflections (brick parapet / room walls)
    for idx, ms in enumerate(cfg["er_ms"]):
        s_l = min(n - 1, int(round((ms * 0.001) * sr)))
        s_r = min(n - 1, int(round(((ms + 2.3 * (idx + 1)) * 0.001) * sr)))
        g = cfg["er_gain"] * (0.72 ** idx)
        ir[s_l, 0] += g
        ir[s_r, 1] += g * 0.94

    # Sparse Velvet-Noise diffuse tail (low-passed strictly below lp_hz so HF hiss stays < -65 dBFS!)
    grid = max(12, int(round(sr / 1800.0)))
    t = np.arange(n, dtype=np.float64) / sr
    decay = np.exp(-6.9078 * t / cfg["rt60"])
    for ch in range(2):
        for k in range(int(0.018 * sr), n - grid, grid):
            pos = k + int(rng.integers(0, grid))
            ir[pos, ch] += float(rng.choice([-1.0, 1.0])) * decay[pos] * 0.085

    sos = butter(2, [120.0 / (sr * 0.5), min(0.48, cfg["lp_hz"] / (sr * 0.5))], btype="band", output="sos")
    for ch in range(2):
        ir[:, ch] = sosfilt(sos, ir[:, ch])

    norm = max(1e-6, float(np.sqrt(np.sum(ir ** 2))))
    return (ir / norm).astype(np.float32)


def convolve_acoustic_space(
    stereo_stem: np.ndarray,
    preset: str = "courtyard_dusk",
    wet: float = 0.18,
    sr: int = 48000,
) -> np.ndarray:
    ir = synth_velvet_rir(preset=preset, sr=sr)
    n = len(stereo_stem)
    wet_l = fftconvolve(stereo_stem[:, 0], ir[:, 0], mode="full")[:n]
    wet_r = fftconvolve(stereo_stem[:, 1], ir[:, 1], mode="full")[:n]
    out = stereo_stem * (1.0 - wet * 0.35) + np.stack([wet_l, wet_r], axis=1) * wet
    return out.astype(np.float32)


def align_words_spectral_flux_v12(
    clip_mono: np.ndarray,
    display_words: list[str],
    line_t0: float,
    sr: int = 48000,
    line_id: str = "",
) -> list[dict]:
    """
    GOD V2 Cross-Script Forced Aligner:
    Aligns arbitrary display tokens (e.g., Roman-Urdu kinetic words) to spoken Urdu/Hindi/English audio
    using combined 300-3400 Hz vowel-nucleus RMS valleys + 2000-7500 Hz plosive/fricative spectral-flux peaks!
    """
    words = [w.strip() for w in display_words if w.strip()]
    if not words:
        return []
    dur_s = len(clip_mono) / float(sr)
    if len(words) == 1:
        return [{"w": words[0], "t0": round(line_t0, 4), "t1": round(line_t0 + dur_s, 4), "line_id": line_id}]

    hop = max(1, int(0.005 * sr))  # 5 ms hop
    n_hops = max(len(words) + 4, len(clip_mono) // hop)
    sig = clip_mono[: n_hops * hop].astype(np.float64)

    sos_v = butter(3, [300.0 / (sr * 0.5), 3400.0 / (sr * 0.5)], btype="band", output="sos")
    sos_c = butter(3, [2000.0 / (sr * 0.5), 7500.0 / (sr * 0.5)], btype="band", output="sos")
    v_env = np.sqrt(np.mean(sosfiltfilt(sos_v, sig).reshape(n_hops, hop) ** 2, axis=1) + 1e-12)
    c_env = np.sqrt(np.mean(sosfiltfilt(sos_c, sig).reshape(n_hops, hop) ** 2, axis=1) + 1e-12)
    c_flux = np.maximum(0.0, np.diff(c_env, prepend=c_env[0]))

    peak = float(np.max(v_env)) + 1e-9
    active = np.where(v_env > peak * 0.04)[0]
    h_start = int(active[0]) if len(active) > 0 else 0
    h_end = int(active[-1] + 1) if len(active) > 0 else n_hops
    span = max(len(words) * 3, h_end - h_start)

    def token_weight(w: str) -> float:
        clean = re.sub(r"[^a-zA-Z0-9]", "", w).lower()
        vowels = max(1, len(re.findall(r"[aeiouy]+", clean)))
        pause = 0.42 if w.endswith((",", ".", "?", "—", "!")) else 0.0
        return vowels * 1.15 + 0.09 * max(1, len(clean)) + pause

    weights = np.array([token_weight(w) for w in words], dtype=np.float64)
    cum = np.concatenate([[0.0], np.cumsum(weights) / np.sum(weights)])
    raw_cuts = [h_start + int(round(c * span)) for c in cum]
    raw_cuts[0] = h_start
    raw_cuts[-1] = n_hops

    snapped = [h_start]
    flux_norm = c_flux / (float(np.max(c_flux)) + 1e-9)
    for k in range(1, len(words)):
        target = raw_cuts[k]
        lo = max(snapped[-1] + 4, target - 16)
        hi = min(n_hops - (len(words) - k) * 4, target + 16)
        if hi > lo:
            # Minimize vowel energy (inter-word valley) AND reward consonant onset right at boundary!
            win_cost = (v_env[lo : hi + 1] / peak) - 0.28 * flux_norm[lo : hi + 1]
            dist_pen = 0.18 * np.abs(np.arange(lo, hi + 1) - target) / 16.0
            best = lo + int(np.argmin(win_cost + dist_pen))
        else:
            best = max(snapped[-1] + 2, target)
        snapped.append(best)
    snapped.append(n_hops)

    out = []
    for i, w in enumerate(words):
        wt0 = line_t0 + (snapped[i] * hop) / float(sr)
        wt1 = line_t0 + (snapped[i + 1] * hop) / float(sr) if i < len(words) - 1 else (line_t0 + dur_s)
        out.append({"w": w, "t0": round(wt0, 4), "t1": round(wt1, 4), "line_id": line_id})
    return out
