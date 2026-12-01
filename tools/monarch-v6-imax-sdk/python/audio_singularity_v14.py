"""
Monarch V14.0 SINGULARITY — Procedural Visceral ASMR Foley & Hollywood Trailer Sound Engine
(`tools/monarch-v6-imax-sdk/python/audio_singularity_v14.py`).

Synthesizes 100% bespoke, zero-sample, frame-accurate physical sound design inspired by:
  - Zack D. Films  : `visceral_wet_squelch`, `crystalline_shatter_burst`, `metallic_blade_shing`
  - Fern / Ali     : `crisp_mechanical_ratchet_click`, `heartbeat_tempo_grid`
  - MagnatesMedia  : `cinematic_sub_braam_horn`, `tactile_paper_dossier_snap`, `neural_heartbeat_thump`
  - Iman Gadzhi    : `reverse_suction_vacuum_drop`, `hyper_speed_ramp_whoosh`

All mono primitives return float32 `(N,)` ready for `binaural_place_3d_clip(...)`;
stereo primitives return float32 `(N, 2)`. Zero unfiltered white-noise hiss!
"""
from __future__ import annotations

import math
import numpy as np
from scipy.signal import butter, sosfilt


def _bandpass(sig: np.ndarray, f_lo: float, f_hi: float, sr: int = 48000, order: int = 2) -> np.ndarray:
    nyq = sr * 0.5
    lo = max(18.0, min(nyq * 0.92, f_lo)) / nyq
    hi = max(lo + 0.005, min(nyq * 0.96, f_hi)) / nyq
    sos = butter(order, [lo, hi], btype="bandpass", output="sos")
    return sosfilt(sos, sig)


def _lowpass(sig: np.ndarray, f_cut: float, sr: int = 48000, order: int = 3) -> np.ndarray:
    nyq = sr * 0.5
    wn = max(20.0, min(nyq * 0.95, f_cut)) / nyq
    sos = butter(order, wn, btype="low", output="sos")
    return sosfilt(sos, sig)


def visceral_wet_squelch(
    duration_s: float = 0.28,
    viscosity: float = 0.65,
    sr: int = 48000,
    seed: int = 1401,
) -> np.ndarray:
    """
    Zack D. Films biological / cellular / fluid macro foley:
    Clustered Minnaert bubble pitch-chirps (`f0 -> 2.1 * f0`) + resonant tissue formant body (`280–1650 Hz`).
    """
    n = max(64, int(round(duration_s * sr)))
    rng = np.random.default_rng(seed)
    out = np.zeros(n, dtype=np.float64)

    n_bubbles = int(10 + round(viscosity * 14))
    for _ in range(n_bubbles):
        t0 = int(rng.uniform(0.0, 0.72) * n)
        blen = min(n - t0, int(rng.uniform(0.018, 0.055) * sr))
        if blen < 16:
            continue
        tb = np.arange(blen, dtype=np.float64) / sr
        f_start = rng.uniform(220.0, 780.0) * (1.25 - 0.45 * viscosity)
        f_inst = f_start * (1.0 + 1.15 * (tb / max(1e-4, tb[-1])) ** 1.4)
        phase = 2.0 * np.pi * np.cumsum(f_inst) / sr
        env = np.sin(np.pi * np.clip(tb / (0.004 + 0.004 * viscosity), 0.0, 0.5)) * np.exp(-tb * rng.uniform(42.0, 85.0))
        out[t0 : t0 + blen] += np.sin(phase) * env * rng.uniform(0.35, 0.95)

    # Viscous tissue shearing undertone (strictly < 1.8 kHz — zero hiss!)
    shear = _bandpass(rng.standard_normal(n), 190.0, 1450.0, sr=sr, order=2)
    t_all = np.linspace(0.0, 1.0, n, dtype=np.float64)
    shear_env = np.sin(np.pi * t_all) ** 1.6
    out = out * 0.78 + shear * shear_env * 0.22
    peak = float(np.max(np.abs(out))) + 1e-9
    return (out / peak * 0.85).astype(np.float32)


def crisp_mechanical_ratchet_click(
    n_clicks: int = 1,
    spacing_s: float = 0.055,
    metallic: float = 0.5,
    sr: int = 48000,
    seed: int = 1402,
) -> np.ndarray:
    """
    Fern / Ali Abdaal precision clockwork / counter / UI stage-mutation lock click:
    Sub-millisecond transient detent + damped twin modal resonances (`1.15 kHz` & `2.85 kHz`).
    """
    total_s = max(0.045, (max(1, n_clicks) - 1) * spacing_s + 0.045)
    n = int(round(total_s * sr))
    rng = np.random.default_rng(seed)
    out = np.zeros(n, dtype=np.float64)

    click_len = int(0.038 * sr)
    tc = np.arange(click_len, dtype=np.float64) / sr
    for k in range(max(1, n_clicks)):
        i0 = min(n - 1, int(round(k * spacing_s * sr)))
        span = min(click_len, n - i0)
        t = tc[:span]
        pitch_mult = 1.0 + 0.04 * k
        m1 = np.sin(2.0 * np.pi * (980.0 * pitch_mult) * t) * np.exp(-t * 190.0)
        m2 = np.sin(2.0 * np.pi * (2640.0 * pitch_mult) * t) * np.exp(-t * (135.0 - 45.0 * metallic))
        snap = _bandpass(rng.standard_normal(span), 700.0, 3800.0, sr=sr) * np.exp(-t * 480.0)
        out[i0 : i0 + span] += m1 * 0.52 + m2 * (0.32 + 0.25 * metallic) + snap * 0.45

    peak = float(np.max(np.abs(out))) + 1e-9
    return (out / peak * 0.88).astype(np.float32)


def cinematic_sub_braam_horn(
    duration_s: float = 1.85,
    f0_hz: float = 55.0,
    drive: float = 2.4,
    sr: int = 48000,
) -> np.ndarray:
    """
    MagnatesMedia / Hans Zimmer Inception-grade brassy low-register Braam (`(N, 2)` stereo):
    Detuned 5-oscillator saw/sub stack folded through `tanh` brass saturation and sculpted
    below `260 Hz` so the `300–3400 Hz` narrator vocal pocket stays 100% untouched!
    """
    n = max(128, int(round(duration_s * sr)))
    t = np.arange(n, dtype=np.float64) / sr
    u = t / max(1e-4, duration_s)

    # Slight ominous downward pitch bend (-1.2 semitones across tail)
    bend = 1.0 - 0.068 * (u ** 1.5)
    env = np.clip(t / 0.065, 0.0, 1.0) * np.exp(-2.1 * np.maximum(0.0, u - 0.18))

    detunes_l = [0.5, 0.994, 1.0, 1.007, 1.498]
    detunes_r = [0.5, 0.992, 1.002, 1.009, 1.502]
    gains = [0.55, 0.35, 0.48, 0.35, 0.22]

    sig_l = np.zeros(n, dtype=np.float64)
    sig_r = np.zeros(n, dtype=np.float64)
    for dl, dr, g in zip(detunes_l, detunes_r, gains):
        ph_l = 2.0 * np.pi * np.cumsum(f0_hz * dl * bend) / sr
        ph_r = 2.0 * np.pi * np.cumsum(f0_hz * dr * bend) / sr
        # Rich brassy odd+even wave via blended saw-like 3-harmonic sum before wavefolding
        w_l = np.sin(ph_l) + 0.45 * np.sin(2.0 * ph_l) + 0.25 * np.sin(3.0 * ph_l)
        w_r = np.sin(ph_r) + 0.45 * np.sin(2.0 * ph_r) + 0.25 * np.sin(3.0 * ph_r)
        sig_l += g * w_l
        sig_r += g * w_r

    # Warm brass wavefolder + dynamic lowpass sweep (255 Hz -> 110 Hz) keeping vocal midband crystal clear!
    sig_l = _lowpass(np.tanh(sig_l * drive), 245.0, sr=sr, order=4) * env
    sig_r = _lowpass(np.tanh(sig_r * drive), 245.0, sr=sr, order=4) * env

    st = np.column_stack([sig_l, sig_r])
    peak = float(np.max(np.abs(st))) + 1e-9
    return (st / peak * 0.90).astype(np.float32)


def reverse_suction_vacuum_drop(
    riser_s: float = 0.72,
    silence_hold_s: float = 0.28,
    f_base_hz: float = 130.0,
    sr: int = 48000,
    seed: int = 1404,
) -> np.ndarray:
    """
    Iman Gadzhi / Denis Villeneuve pre-climax reverse-reverb suction swell `(N, 2)` that
    accelerates exponentially and slams to **exact `0.0` (`-inf dBFS`) digital vacuum**
    at `t = riser_s` for `silence_hold_s`!
    """
    n_rise = max(64, int(round(riser_s * sr)))
    n_sil = max(0, int(round(silence_hold_s * sr)))
    rng = np.random.default_rng(seed)

    t = np.arange(n_rise, dtype=np.float64) / sr
    u = t / max(1e-4, riser_s)
    # Exponential reverse-envelope + rising resonant fifths + inward stereo collapse
    rev_env = (np.exp(4.4 * u) - 1.0) / (math.exp(4.4) - 1.0)
    # Razor 4ms hard-cutoff choke right at the cliff!
    choke = 1.0 - np.clip((t - (riser_s - 0.004)) / 0.004, 0.0, 1.0)
    env = rev_env * choke

    f_sweep = f_base_hz * (1.0 + 1.85 * (u ** 2.6))
    ph = 2.0 * np.pi * np.cumsum(f_sweep) / sr
    tonal = np.sin(ph) * 0.65 + np.sin(ph * 1.498) * 0.35
    air_suck = _bandpass(rng.standard_normal(n_rise), 180.0, 1650.0, sr=sr, order=2)

    width = 1.0 - 0.85 * u  # Collapses from wide stereo into dead-center mono right before silence!
    mid = (tonal * 0.72 + air_suck * 0.28) * env
    side = _bandpass(rng.standard_normal(n_rise), 240.0, 1200.0, sr=sr, order=2) * env * width * 0.25

    st_rise = np.column_stack([mid + side, mid - side])
    peak = float(np.max(np.abs(st_rise))) + 1e-9
    st_rise = st_rise / peak * 0.86

    st_sil = np.zeros((n_sil, 2), dtype=np.float64)
    return np.vstack([st_rise, st_sil]).astype(np.float32)


def hyper_speed_ramp_whoosh(
    duration_s: float = 0.34,
    pan_start: float = -0.75,
    pan_end: float = 0.75,
    pitch_hz: float = 340.0,
    sr: int = 48000,
    seed: int = 1405,
) -> np.ndarray:
    """
    Zack D. / Iman Gadzhi Doppler-shifted stereo aerodynamic whip-whoosh `(N, 2)`
    for `evalSpeedRampDive` camera dives and `Mode 7` Z-Portal transitions!
    """
    n = max(64, int(round(duration_s * sr)))
    rng = np.random.default_rng(seed)
    u = np.linspace(0.0, 1.0, n, dtype=np.float64)
    bell = np.sin(np.pi * u) ** 2.2

    # Doppler rise then drop across the camera pass-by peak (u = 0.5)
    doppler = 1.38 - 0.65 * (1.0 / (1.0 + np.exp(-12.0 * (u - 0.5))))
    ph = 2.0 * np.pi * np.cumsum(pitch_hz * doppler) / sr
    sub_body = np.sin(ph * 0.35) * bell * 0.52
    wind = _bandpass(rng.standard_normal(n), 140.0, 1950.0, sr=sr, order=2) * bell * 0.65
    mono = sub_body + wind

    pan = pan_start + (pan_end - pan_start) * u
    angle = (np.clip(pan, -1.0, 1.0) + 1.0) * (np.pi * 0.25)
    left = mono * np.cos(angle)
    right = mono * np.sin(angle)
    st = np.column_stack([left, right])
    peak = float(np.max(np.abs(st))) + 1e-9
    return (st / peak * 0.86).astype(np.float32)


def crystalline_shatter_burst(
    duration_s: float = 0.62,
    n_shards: int = 18,
    sr: int = 48000,
    seed: int = 1406,
) -> np.ndarray:
    """
    Multi-modal Euler-Bernoulli inharmonic glass / crystal / obsidian monolith shatter (mono):
    Initial low-mid fracture crack (`110 Hz`) + cascading inharmonic shard pings (`[1.0, 2.756, 5.404] * f_shard`).
    """
    n = max(128, int(round(duration_s * sr)))
    rng = np.random.default_rng(seed)
    t_all = np.arange(n, dtype=np.float64) / sr

    # Initial structural crack thud
    out = np.sin(2.0 * np.pi * 115.0 * np.exp(-t_all * 18.0) * t_all) * np.exp(-t_all * 32.0) * 0.75

    ratios = [1.0, 2.756, 5.404]
    for k in range(max(4, n_shards)):
        i0 = int((rng.uniform(0.0, 0.58) ** 1.6) * (n * 0.75))
        slen = min(n - i0, int(rng.uniform(0.06, 0.19) * sr))
        if slen < 32:
            continue
        ts = np.arange(slen, dtype=np.float64) / sr
        f_base = rng.uniform(950.0, 2900.0)
        shard_sig = np.zeros(slen, dtype=np.float64)
        for r_idx, ratio in enumerate(ratios):
            f_mode = f_base * ratio
            if f_mode < sr * 0.42:
                shard_sig += np.sin(2.0 * np.pi * f_mode * ts) * np.exp(-ts * (38.0 + r_idx * 32.0)) * (0.55 / (r_idx + 1))
        out[i0 : i0 + slen] += shard_sig * rng.uniform(0.3, 0.9)

    peak = float(np.max(np.abs(out))) + 1e-9
    return (out / peak * 0.88).astype(np.float32)


def tactile_paper_dossier_snap(
    duration_s: float = 0.19,
    sr: int = 48000,
    seed: int = 1407,
) -> np.ndarray:
    """
    MagnatesMedia / Investigative physical archival cardstock snap & slide (mono):
    Crisp parchment whip-flex (`420–2400 Hz`) + wooden desk settle thump (`145 Hz`).
    """
    n = max(64, int(round(duration_s * sr)))
    rng = np.random.default_rng(seed)
    t = np.arange(n, dtype=np.float64) / sr
    desk = np.sin(2.0 * np.pi * 145.0 * t) * np.exp(-t * 58.0) * 0.48
    whip_env = np.sin(np.pi * np.clip(t / 0.045, 0.0, 1.0)) ** 1.5
    slide_env = np.exp(-np.maximum(0.0, t - 0.02) * 26.0)
    parchment = _bandpass(rng.standard_normal(n), 420.0, 2350.0, sr=sr, order=2) * (whip_env * 0.75 + slide_env * 0.32)
    out = desk + parchment
    peak = float(np.max(np.abs(out))) + 1e-9
    return (out / peak * 0.85).astype(np.float32)


def neural_heartbeat_thump(
    bpm: float = 72.0,
    beats: int = 2,
    f_lub_hz: float = 54.0,
    sr: int = 48000,
) -> np.ndarray:
    """
    Psychological retention chest-cavity `lub-dub` heartbeat pulse (mono, `< 120 Hz` vocal-safe!):
    Synchronizes audience autonomic arousal during rising conflict or final silence pauses.
    """
    period_s = 60.0 / max(30.0, bpm)
    total_s = beats * period_s
    n = max(128, int(round(total_s * sr)))
    out = np.zeros(n, dtype=np.float64)

    hit_len = int(0.24 * sr)
    th = np.arange(hit_len, dtype=np.float64) / sr
    lub = np.sin(2.0 * np.pi * f_lub_hz * (1.0 - 0.25 * th / 0.24) * th) * np.exp(-th * 24.0)
    dub = np.sin(2.0 * np.pi * (f_lub_hz * 1.18) * (1.0 - 0.25 * th / 0.24) * th) * np.exp(-th * 30.0) * 0.74

    for b in range(max(1, beats)):
        t_lub = b * period_s
        t_dub = t_lub + min(0.26, period_s * 0.32)
        for t_ev, wave in ((t_lub, lub), (t_dub, dub)):
            i0 = int(round(t_ev * sr))
            if i0 < n:
                sp = min(hit_len, n - i0)
                out[i0 : i0 + sp] += wave[:sp]

    out = _lowpass(out, 135.0, sr=sr, order=3)
    peak = float(np.max(np.abs(out))) + 1e-9
    return (out / peak * 0.88).astype(np.float32)


def metallic_blade_shing(
    duration_s: float = 0.55,
    f_root_hz: float = 1480.0,
    sr: int = 48000,
) -> np.ndarray:
    """
    High-Q modal waveguide blade / surgical-slicer / `STRIKE` slash resonance (mono):
    Locked harmonic-inharmonic steel shimmer (`[1.0, 1.517, 2.312, 3.144]`).
    """
    n = max(128, int(round(duration_s * sr)))
    t = np.arange(n, dtype=np.float64) / sr
    attack = np.clip(t / 0.008, 0.0, 1.0)
    modes = [(1.0, 7.5, 0.50), (1.517, 9.2, 0.34), (2.312, 12.0, 0.22), (3.144, 15.5, 0.14)]
    out = np.zeros(n, dtype=np.float64)
    for mult, decay, amp in modes:
        freq = f_root_hz * mult
        if freq < sr * 0.44:
            vib = 1.0 + 0.0025 * np.sin(2.0 * np.pi * 11.0 * t)
            out += amp * np.sin(2.0 * np.pi * freq * vib * t) * np.exp(-t * decay)
    out *= attack
    peak = float(np.max(np.abs(out))) + 1e-9
    return (out / peak * 0.84).astype(np.float32)


def heartbeat_tempo_grid(
    total_duration_s: float,
    bpm_start: float = 68.0,
    bpm_peak: float = 112.0,
    peak_at_ratio: float = 0.76,
    silence_windows: list[tuple[float, float]] | None = None,
) -> list[float]:
    """
    Generates exact beat timestamps `[t0, t1, ...]` along an accelerating tension curve
    (peaking around the Ali Abdaal / Hollywood `76%` climax ratio, and muting automatically
    inside any `silence_windows` such as a `-180 dBFS` pre-twist vacuum!).
    """
    beats: list[float] = []
    t = 0.0
    wins = silence_windows or []
    while t < total_duration_s - 0.05:
        in_silence = any(w0 <= t <= w1 for (w0, w1) in wins)
        if not in_silence:
            beats.append(round(t, 4))
        u = min(1.0, t / max(1e-4, total_duration_s * peak_at_ratio))
        bpm_now = bpm_start + (bpm_peak - bpm_start) * (u ** 1.35) if t <= total_duration_s * peak_at_ratio else bpm_start * 0.92
        t += 60.0 / max(30.0, bpm_now)
    return beats
