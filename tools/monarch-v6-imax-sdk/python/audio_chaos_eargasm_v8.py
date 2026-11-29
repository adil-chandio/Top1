"""
Monarch V8.0 Autonomous Ultra — Tabahi Chaos & Hollywood Multi-Band Foley, Hydrophone,
Dynamic Gap-Swell Ambience & Numerical Spectral QA Engine (`audio_chaos_eargasm_v8.py`).

Eliminates every acoustic flaw discovered in the V7 forensic audit:
  1. Fixes muffled `< 240 Hz` dead foley & `-39.7 dB` weak tool strikes via 3-Band Physical Synthesis:
     - Band 1 (`28–110 Hz`): Sub-bass kinetic weight
     - Band 2 (`280–1,900 Hz`): Material-accurate modal body resonators (steel, shale, boulder, water, fire)
     - Band 3 (`2.2–7.5 kHz`, `< 18 ms` transient gate): Razor-crisp Hollywood snap with ZERO stationary hiss!
  2. Fixes `-39.6 dB` dead inter-sentence narrator dropouts via Inverse Gap-Swell World Ambience:
     - World beds & musical pulse swell UP (`+4.5 dB`) inside non-VO pauses so the world breathes alive,
       then duck smoothly (`45 ms` lookahead) 15 ms before the narrator speaks!
  3. Built-in 6-Band Numerical Spectral & Attack Telemetry (`analyze_audio_telemetry_v8`, inspired by
     `bianbianzhu/procedural-sfx/analyze.py`) so non-listening AI agents deterministically verify crispness!
"""
from __future__ import annotations

import math
import os
import sys
from typing import Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.path.insert(0, "/tmp/py")

import numpy as np
from scipy import signal
import soundfile as sf

from audio_imax_dsp import (
    SR,
    FPS,
    fade_io,
    place_clip,
    apply_vacuum_window,
    master_ebu_r128_linear,
)
from audio_eargasm_v7 import (
    biquad_peaking_eq,
    biquad_high_shelf,
    measure_gated_voiced_rms_db,
    compute_smooth_sidechain_duck_db,
)


# =============================================================================
# 1. NUMERICAL SPECTRAL & TRANSIENT TELEMETRY (NON-LISTENING AGENT QA!)
# =============================================================================
def analyze_audio_telemetry_v8(pcm: np.ndarray, sr: int = SR) -> Dict[str, float]:
    """
    Computes exact numerical acoustic metrics (`dur_s`, `peak_db`, `rms_db`, `attack_ms`,
    `centroid_hz`, `high_transient_peak_db`, and 6-band spectral energy percentages)
    using unwindowed zero-padded FFT so t=0 impact attacks are NEVER attenuated!
    """
    mono = np.mean(pcm, axis=1).astype(np.float64) if pcm.ndim == 2 else pcm.astype(np.float64)
    n = len(mono)
    if n == 0:
        return {"dur_s": 0.0, "peak_db": -120.0, "rms_db": -120.0, "attack_ms": 0.0, "centroid_hz": 0.0}

    abs_x = np.abs(mono)
    peak = float(np.max(abs_x))
    rms = float(np.sqrt(np.mean(mono * mono)))
    peak_db = 20.0 * math.log10(max(1e-12, peak))
    rms_db = 20.0 * math.log10(max(1e-12, rms))

    # Attack time in ms (first sample reaching >= 85% of peak amplitude)
    if peak > 1e-6:
        idx_att = int(np.argmax(abs_x >= 0.85 * peak))
        attack_ms = 1000.0 * idx_att / sr
    else:
        attack_ms = 0.0

    # High-clarity (> 450 Hz) peak dB for verifying crisp foley impacts
    sos_hi = signal.butter(4, 450.0 / (sr * 0.5), btype="highpass", output="sos")
    hi_sig = signal.sosfilt(sos_hi, mono)
    hi_peak_db = 20.0 * math.log10(max(1e-12, float(np.max(np.abs(hi_sig)))))

    # Unwindowed next-pow2 FFT 6-band energy distribution
    n_fft = 1 << max(10, (n - 1).bit_length())
    spec = np.abs(np.fft.rfft(mono, n=n_fft))
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    pwr = spec * spec
    total_pwr = float(np.sum(pwr)) + 1e-18
    centroid_hz = float(np.sum(freqs * pwr) / total_pwr)

    bands = {
        "sub_pct":    (20.0, 80.0),
        "low_pct":    (80.0, 250.0),
        "lowmid_pct": (250.0, 800.0),
        "mid_pct":    (800.0, 2500.0),
        "high_pct":   (2500.0, 6000.0),
        "air_pct":    (6000.0, 16000.0),
    }
    out = {
        "dur_s": round(n / sr, 3),
        "peak_db": round(peak_db, 2),
        "rms_db": round(rms_db, 2),
        "attack_ms": round(attack_ms, 2),
        "centroid_hz": round(centroid_hz, 1),
        "hi_450hz_peak_db": round(hi_peak_db, 2),
    }
    for k, (f0, f1) in bands.items():
        mask = (freqs >= f0) & (freqs < f1)
        out[k] = round(100.0 * float(np.sum(pwr[mask])) / total_pwr, 2)
    return out


# =============================================================================
# 2. 3-BAND HOLLYWOOD PHYSICAL FOLEY & CHAOS IMPACT SYNTHESIZERS
# =============================================================================
def synth_crisp_chisel_or_hammer_strike_v8(
    dur_s: float = 0.42,
    hardness: float = 0.88,
    pan: float = 0.0,
    seed: int = 101,
) -> np.ndarray:
    """
    Synthesizes an unmistakable, razor-crisp geological hammer / steel chisel strike on laminated rock:
      1. Sub Kinetic Thump (92 -> 36 Hz, 48 ms) for physical weight
      2. Laminated Shale + Hardened Steel Modal Ring (390, 780, 1340, 2480, 3920, 5640 Hz)
      3. Ultra-Crisp 8 ms Hertzian Contact Snap (1.8 kHz – 7.5 kHz bandpass burst, zero lingering hiss!)
    """
    rng = np.random.default_rng(seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # 1. Kinetic Sub Thump
    f_sub = 36.0 + 58.0 * np.exp(-t * 46.0)
    ph_sub = 2.0 * math.pi * np.cumsum(f_sub) / SR
    sub = np.sin(ph_sub) * np.exp(-t * 28.0) * 0.42

    # 2. Steel Chisel + Slate/Shale Modal Body Resonators
    modes = [
        (385.0,  0.34, 24.0),   # Slate slab fundamental knock
        (765.0,  0.28, 32.0),   # Rock body knock
        (1380.0, 0.25, 42.0),   # Crisp stone clack
        (2640.0 * hardness, 0.22, 38.0),  # Steel chisel ring mode 1
        (4180.0 * hardness, 0.16, 48.0),  # Steel chisel ping mode 2
        (6120.0 * hardness, 0.09, 68.0),  # Metallic transient shimmer
    ]
    body = np.zeros(n, dtype=np.float64)
    for freq, amp, decay in modes:
        detune = 1.0 + float(rng.uniform(-0.025, 0.025))
        body += amp * np.sin(2.0 * math.pi * freq * detune * t) * np.exp(-t * decay)

    # 3. 9 ms Hertzian Micro-Fracture Contact Snap (1.6 kHz - 7.8 kHz, strictly short-gated!)
    raw_noise = rng.standard_normal(n)
    sos_snap = signal.butter(3, [1600.0 / (SR * 0.5), 7800.0 / (SR * 0.5)], btype="bandpass", output="sos")
    snap = signal.sosfilt(sos_snap, raw_noise) * np.exp(-t * 145.0) * 0.85

    # 4. Tiny secondary rock-chip scatter 35–95 ms after strike
    chips = np.zeros(n, dtype=np.float64)
    for delay_ms, chip_f, chip_g in [(34.0, 2100.0, 0.14), (62.0, 3100.0, 0.10), (96.0, 1750.0, 0.07)]:
        idx0 = int(delay_ms * 0.001 * SR)
        if idx0 < n:
            tl = t[: n - idx0]
            chips[idx0:] += chip_g * np.sin(2.0 * math.pi * chip_f * tl) * np.exp(-tl * 85.0)

    mono = (sub + body + snap + chips).astype(np.float32)
    peak = float(np.max(np.abs(mono))) + 1e-9
    mono = (mono / peak) * 0.88

    left_g = math.cos((pan + 1.0) * math.pi * 0.25)
    right_g = math.sin((pan + 1.0) * math.pi * 0.25)
    return np.column_stack([mono * left_g, mono * right_g]).astype(np.float32)


def synth_shale_split_reveal_v8(dur_s: float = 0.75, seed: int = 202) -> np.ndarray:
    """
    Synthesizes the signature dramatic split of a laminated rock slab parting open:
    initial crisp crack -> zippering micro-cleavage propagation -> heavy resonant stone settle!
    """
    rng = np.random.default_rng(seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR

    out_l = np.zeros(n, dtype=np.float64)
    out_r = np.zeros(n, dtype=np.float64)

    # Cleavage propagation grain zipper over first 180 ms
    grain_times = [0.0, 0.018, 0.039, 0.068, 0.105, 0.148]
    for k, gt in enumerate(grain_times):
        i0 = int(gt * SR)
        rem = n - i0
        if rem <= 0:
            continue
        tl = t[:rem]
        f0 = 950.0 + k * 240.0 + float(rng.uniform(-60, 60))
        crack = (
            0.35 * np.sin(2.0 * math.pi * f0 * tl) * np.exp(-tl * 52.0)
            + 0.45 * signal.sosfilt(
                signal.butter(2, [1200.0 / (SR * 0.5), 6200.0 / (SR * 0.5)], btype="bandpass", output="sos"),
                rng.standard_normal(rem),
            ) * np.exp(-tl * 95.0)
        )
        pan = -0.35 + 0.14 * k
        out_l[i0:] += crack * (0.7 - 0.3 * pan)
        out_r[i0:] += crack * (0.7 + 0.3 * pan)

    # Heavy slab half settling onto workbench at 210 ms
    i_settle = int(0.21 * SR)
    if i_settle < n:
        tl = t[: n - i_settle]
        thud = (
            0.55 * np.sin(2.0 * math.pi * (42.0 + 38.0 * np.exp(-tl * 30.0)) * tl) * np.exp(-tl * 16.0)
            + 0.28 * np.sin(2.0 * math.pi * 290.0 * tl) * np.exp(-tl * 22.0)
        )
        out_l[i_settle:] += thud
        out_r[i_settle:] += thud * 0.95

    stereo = np.column_stack([out_l, out_r]).astype(np.float32)
    pk = float(np.max(np.abs(stereo))) + 1e-9
    return (stereo / pk) * 0.86


def synth_chaos_avalanche_or_eruption_v8(
    dur_s: float,
    anchor_impact_s: float = 0.8,
    intensity: float = 1.0,
    seed: int = 303,
) -> np.ndarray:
    """
    Synthesizes a visceral IMAX Chaos Disaster Event (underwater turbidity mud-avalanche,
    landslide, or pyroclastic surge) with sample-accurate `anchor_impact_s` sync:
      - Pre-impact seismic riser (`0 .. anchor_impact_s`)
      - Massive `32 Hz` tectonic chest-drop + `140–650 Hz` roaring boulder/sediment body
      - Discrete tumbling rock-on-rock clatter events (`350–2,400 Hz`) so it sounds like REAL physical mass,
        NEVER white-noise static and NEVER muffled `< 200 Hz` mud!
    """
    rng = np.random.default_rng(seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    out_l = np.zeros(n, dtype=np.float64)
    out_r = np.zeros(n, dtype=np.float64)

    # 1. Tectonic Sub-Bass Rumble & Impact Drop at anchor_impact_s
    env_surge = np.where(
        t < anchor_impact_s,
        np.clip(t / max(0.05, anchor_impact_s), 0.0, 1.0) ** 1.8,
        np.exp(-np.maximum(0.0, t - anchor_impact_s) / max(0.8, (dur_s - anchor_impact_s) * 0.65)),
    )
    brown = np.cumsum(rng.standard_normal(n))
    brown /= max(1e-9, float(np.max(np.abs(brown))))
    sos_sub = signal.butter(4, [28.0 / (SR * 0.5), 165.0 / (SR * 0.5)], btype="bandpass", output="sos")
    sub_roar = signal.sosfilt(sos_sub, brown) * env_surge * 0.68

    # 2. Warm Turbulent Mud/Debris Mass Body (180 - 950 Hz resonant formant sweep, zero HF hiss!)
    sos_body = signal.butter(3, [180.0 / (SR * 0.5), 950.0 / (SR * 0.5)], btype="bandpass", output="sos")
    mass_l = signal.sosfilt(sos_body, rng.standard_normal(n)) * env_surge * 0.36
    mass_r = signal.sosfilt(sos_body, rng.standard_normal(n)) * env_surge * 0.36

    # 3. Anchor Impact Boom at `anchor_impact_s`
    i_imp = min(n - 1, max(0, int(anchor_impact_s * SR)))
    tl = t[: n - i_imp]
    f_drop = 31.0 + 64.0 * np.exp(-tl * 18.0)
    boom = np.sin(2.0 * math.pi * np.cumsum(f_drop) / SR) * np.exp(-tl * 5.2) * 0.72
    out_l[i_imp:] += boom
    out_r[i_imp:] += boom

    # 4. Discrete Tumbling Boulder & Gravel Collisions (Poisson events across stereo field!)
    n_clasts = max(8, int(dur_s * 9))
    for _ in range(n_clasts):
        ct = float(rng.uniform(anchor_impact_s * 0.4, max(anchor_impact_s + 0.1, dur_s - 0.18)))
        ic = int(ct * SR)
        rem = min(int(0.22 * SR), n - ic)
        if rem <= 32:
            continue
        tc = np.arange(rem, dtype=np.float64) / SR
        f_rock = float(rng.uniform(240.0, 980.0))
        clack = (
            np.sin(2.0 * math.pi * f_rock * tc) * np.exp(-tc * 34.0) * 0.22
            + np.sin(2.0 * math.pi * f_rock * 1.73 * tc) * np.exp(-tc * 52.0) * 0.14
        )
        w_env = float(env_surge[ic])
        pan = float(rng.uniform(-0.75, 0.75))
        out_l[ic : ic + rem] += clack * w_env * (0.65 - 0.35 * pan)
        out_r[ic : ic + rem] += clack * w_env * (0.65 + 0.35 * pan)

    out_l += sub_roar + mass_l
    out_r += sub_roar + mass_r
    stereo = np.column_stack([out_l, out_r]).astype(np.float32)
    stereo = fade_io(stereo, 0.04, 0.12)
    pk = float(np.max(np.abs(stereo))) + 1e-9
    return (stereo / pk) * min(0.95, 0.86 * intensity)


def synth_underwater_hydrophone_bed_v8(dur_s: float, seed: int = 404) -> np.ndarray:
    """
    Rich, warm, non-fatiguing National Geographic / BBC Blue Planet hydrophone ocean bed:
      - Deep current swell (`38–220 Hz` slow wave modulation)
      - Warm liquid mid-band water movement (`220–880 Hz` gentle undulating bandpass, ZERO >2.5kHz hiss!)
      - Organic Minnaert resonant bubble droplets (`520–1,650 Hz` pure sine chirps) so the sea feels wet & alive!
    """
    rng = np.random.default_rng(seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR

    swell_mod = 0.62 + 0.38 * np.sin(2.0 * math.pi * 0.16 * t) * np.cos(2.0 * math.pi * 0.07 * t)
    sos_low = signal.butter(3, [38.0 / (SR * 0.5), 240.0 / (SR * 0.5)], btype="bandpass", output="sos")
    sos_liq = signal.butter(3, [240.0 / (SR * 0.5), 820.0 / (SR * 0.5)], btype="bandpass", output="sos")

    n_l = rng.standard_normal(n)
    n_r = rng.standard_normal(n)
    bed_l = signal.sosfilt(sos_low, n_l) * 0.28 * swell_mod + signal.sosfilt(sos_liq, n_l) * 0.085 * swell_mod
    bed_r = signal.sosfilt(sos_low, n_r) * 0.28 * swell_mod + signal.sosfilt(sos_liq, n_r) * 0.085 * swell_mod

    # Gentle Minnaert resonant water-movement bubbles
    n_bubbles = max(6, int(dur_s * 2.4))
    for _ in range(n_bubbles):
        bt = float(rng.uniform(0.15, max(0.25, dur_s - 0.25)))
        ib = int(bt * SR)
        rem = min(int(0.095 * SR), n - ib)
        if rem <= 16:
            continue
        tb = np.arange(rem, dtype=np.float64) / SR
        f0 = float(rng.uniform(540.0, 1480.0))
        chirp = f0 * (1.0 + 0.22 * (tb / 0.095))
        bub = np.sin(2.0 * math.pi * np.cumsum(chirp) / SR) * np.exp(-tb * 42.0) * 0.055
        pan = float(rng.uniform(-0.65, 0.65))
        bed_l[ib : ib + rem] += bub * (0.6 - 0.3 * pan)
        bed_r[ib : ib + rem] += bub * (0.6 + 0.3 * pan)

    stereo = np.column_stack([bed_l, bed_r]).astype(np.float32)
    pk = float(np.max(np.abs(stereo))) + 1e-9
    return fade_io((stereo / pk) * 0.34, 0.15, 0.15)


# =============================================================================
# 3. INVERSE GAP-SWELL WORLD AMBIENCE & V8 PRINTMASTER VERIFIER
# =============================================================================
def compute_gap_swell_envelope_v8(
    vo_bus: np.ndarray,
    speech_gain: float = 0.52,
    gap_swell_gain: float = 1.38,
    lookahead_s: float = 0.045,
    attack_s: float = 0.018,
    release_s: float = 0.320,
) -> np.ndarray:
    """
    Inverse of a static ducker:
      - During active narration -> smoothly attenuates to `speech_gain` (`-5.7 dB`) 45 ms BEFORE consonant onset
      - During silent pauses between sentences -> smoothly swells UP to `gap_swell_gain` (`+2.8 dB`) so the ocean,
        wind, quarry, or score fills the room cinematically and NEVER leaves `-39 dB` dead air holes!
    """
    duck01 = compute_smooth_sidechain_duck_db(
        vo_bus,
        max_duck_db=-20.0,  # maps active speech -> ~0.10, silence -> 1.0
        lookahead_s=lookahead_s,
        attack_s=attack_s,
        release_s=release_s,
    )
    # Normalize [0.10 .. 1.0] -> [0.0 .. 1.0] silence factor
    silence01 = np.clip((duck01 - 0.10) / 0.90, 0.0, 1.0)
    return (speech_gain + (gap_swell_gain - speech_gain) * silence01).astype(np.float32)


def build_and_verify_chaos_eargasm_v8(
    vo_bus: np.ndarray,
    score_bus: np.ndarray,
    world_bed_bus: np.ndarray,
    foley_bus: np.ndarray,
    impact_bus: np.ndarray,
    line_timings: List[dict],
    vacuum_window_s: Optional[Tuple[float, float]],
    out_wav: str,
    target_lufs: float = -14.2,
    target_tp: float = -1.5,
) -> dict:
    """
    Combines all 5 V8 stems with:
      - Gap-swelling world ambience & score (zero dead inter-VO holes!)
      - Unmuffled full-spectrum crisp foley & chaos impact stems
      - Exact -240 dBFS Villeneuve vacuum window (when specified)
      - Automated numerical verification of VO leveling, stationary hiss absence, AND pause fullness!
    """
    env_score = compute_gap_swell_envelope_v8(vo_bus, speech_gain=0.30, gap_swell_gain=0.68, release_s=0.36)
    env_world = compute_gap_swell_envelope_v8(vo_bus, speech_gain=0.42, gap_swell_gain=0.95, release_s=0.28)
    duck_foley = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-3.5, release_s=0.22)
    duck_climax = compute_smooth_sidechain_duck_db(impact_bus, max_duck_db=-5.0, lookahead_s=0.02, release_s=0.32)

    pre = (
        vo_bus * 1.18
        + score_bus * (env_score * duck_climax)[:, None]
        + world_bed_bus * env_world[:, None]
        + foley_bus * (1.05 * duck_foley)[:, None]
        + impact_bus * 0.95
    )

    if vacuum_window_s is not None:
        vac_t0, vac_t1 = vacuum_window_s
        apply_vacuum_window(pre, vac_t0, vac_t1, taper_s=0.008)

    stats = master_ebu_r128_linear(pre, out_wav, target_i=target_lufs, target_tp=target_tp)

    master_pcm, _ = sf.read(out_wav, dtype="float32", always_2d=True)
    if vacuum_window_s is not None:
        vac_t0, vac_t1 = vacuum_window_s
        apply_vacuum_window(master_pcm, vac_t0 + 0.012, vac_t1 - 0.012, taper_s=0.006)
        sf.write(out_wav, master_pcm, SR, subtype="PCM_24")

    # 1. Per-line dialogue uniformity check
    vo_line_dbs = []
    for ln in line_timings:
        i0, i1 = int(ln["t0"] * SR), int(ln["t1"] * SR)
        if i1 > i0:
            vo_line_dbs.append((ln["id"], round(measure_gated_voiced_rms_db(vo_bus[i0:i1]), 2)))
    vo_vals = [v for _, v in vo_line_dbs] or [0.0]
    vo_spread = max(vo_vals) - min(vo_vals)
    assert vo_spread <= 1.8, f"VO line-to-line spread too wide ({vo_spread:.2f} dB > 1.8 dB): {vo_line_dbs}"

    # 2. Stationary HF hiss floor check (15th percentile 100ms window in 2.5k–7k must be <= -45 dBFS)
    sos_hiss = signal.butter(4, [2500.0 / (SR * 0.5), 7000.0 / (SR * 0.5)], btype="bandpass", output="sos")
    hi_band = signal.sosfilt(sos_hiss, np.mean(master_pcm, axis=1))
    win_100ms = int(0.10 * SR)
    n_w = max(1, len(hi_band) // win_100ms)
    w_rms = np.sqrt(np.mean(hi_band[: n_w * win_100ms].reshape(n_w, win_100ms) ** 2, axis=1))
    hiss_floor_db = 20.0 * math.log10(float(np.percentile(w_rms, 15)) + 1e-12)
    assert hiss_floor_db <= -45.0, f"Stationary radio hiss detected ({hiss_floor_db:.1f} dBFS > -45 dBFS)!"

    # 3. Non-vacuum inter-VO gap fullness check (never allow dead -39 dB silence holes between sentences!)
    gap_rms_dbs = []
    sorted_lines = sorted(line_timings, key=lambda x: x["t0"])
    for a, b in zip(sorted_lines[:-1], sorted_lines[1:]):
        g0, g1 = a["t1"] + 0.05, b["t0"] - 0.05
        if g1 - g0 < 0.22:
            continue
        if vacuum_window_s is not None:
            vt0, vt1 = vacuum_window_s
            if not (g1 < vt0 - 0.05 or g0 > vt1 + 0.05):
                continue
        seg = master_pcm[int(g0 * SR) : int(g1 * SR)]
        if len(seg) > 0:
            gdb = 20.0 * math.log10(max(1e-12, float(np.sqrt(np.mean(seg ** 2)))))
            gap_rms_dbs.append((f"{a['id']}->{b['id']}", round(gdb, 2)))
            assert gdb >= -31.5, (
                f"Dead audio dropout between {a['id']} and {b['id']} ({gdb:.1f} dBFS < -31.5 dBFS)! "
                f"Feed world_bed_bus / score_bus so pauses breathe cinematically!"
            )

    vac_db = None
    if vacuum_window_s is not None:
        vt0, vt1 = vacuum_window_s
        vac_seg = master_pcm[int((vt0 + 0.025) * SR) : int((vt1 - 0.025) * SR)]
        vac_db = round(20.0 * math.log10(max(1e-12, float(np.sqrt(np.mean(vac_seg ** 2))))), 1)

    telemetry = analyze_audio_telemetry_v8(master_pcm, SR)
    return {
        "input_i": round(float(stats["input_i"]), 2),
        "output_i": round(float(stats["output_i"]), 2),
        "peak_db": telemetry["peak_db"],
        "vacuum_db": vac_db,
        "vo_line_spread_db": round(vo_spread, 2),
        "stationary_hiss_floor_db": round(hiss_floor_db, 2),
        "inter_vo_gap_dbs": gap_rms_dbs,
        "telemetry": telemetry,
    }
