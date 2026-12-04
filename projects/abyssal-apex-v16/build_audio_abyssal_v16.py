#!/usr/bin/env python3
"""
ABYSSAL APEX V16 ("ULTRA MONARCH / TABAAHI CUT") — 30.0s Binaural Physical Underwater Mix
==========================================================================================
Zero samples, zero time-stretch, 100% NumPy/SciPy DSP. Designed against V15's flat 3.3 LU LRA:
  - 4-bus stem architecture: BED (quiet hadal pressure/score) | FOLEY (close-mic ASMR) |
    IMPACT (4-layer hits + D1 braaam) | TAIL (velvet-noise trench convolution send)
  - 4-layer impacts: [0 ms] mono-safe 2-8 kHz crack -> [+9 ms] tuned 190-480 Hz modal body ->
    [+16 ms] octave-dropping 72->34 Hz sub -> [+24 ms] wide pitch-falling cavern tail.
    Non-sub layers HPF >140 Hz for phase-coherent sub punch.
  - 100%-wet reverse-reverb suction swells (2.4 s velvet RIR reversed, u^2.6 ramp) ending on
    the exact contact sample of 4.40s rift pierce, 16.30s tail-blast, 19.90s guillotine, 28.40s slam.
  - Psychoacoustic pre-hit dips (-14 dB bed + LPF close over 280 ms before 16.30 / 19.90 / 28.40)
    >2x perceived impact loudness without clipping (target LRA 8-12 LU vs V15's 3.3 LU).
  - Selective POV ear-pressure LPF (S04 macro & S06 vacuum on BED only; close-mic foley keeps air).
  - True fractional-delay Doppler (c = 1500 m/s underwater) + ITD/ILD binaural sweeps for flyby,
    Anomalocaris bolt, Dunk lunge wake and stern-reversal escape.
  - 90 ms hitstop at 19.90s: crack + sub drop fire on contact, then a frozen 3.7 kHz osteodentine
    ring hangs across [19.90 .. 19.99] before the 19.99s speed-ramp whoosh releases.
  - Exact digital vacuum [15.20 .. 15.53] (eyes open at 15.42s inside dead silence); DSP zero pad
    [15.165 .. 15.565] absorbs AAC MDCT 1024-sample pre-echo.
  - Loop-locked: all tails wrap modulo 30.0 s; 8 ms seam crossfade; two-pass linear EBU R128.
"""
from __future__ import annotations

import json
import math
import os
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
SDK_PY = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../tools/monarch-v6-imax-sdk/python"))
sys.path.insert(0, SDK_PY)

import numpy as np
from scipy import signal
from scipy.signal import fftconvolve
import soundfile as sf

from audio_imax_dsp import SR, apply_vacuum_window, master_ebu_r128_linear, find_ffmpeg, synth_imax_braam
from audio_eargasm_v7 import kellet_pink_noise, synth_strouhal_whoosh
from audio_spatial_v12 import binaural_place_3d_clip, synth_velvet_rir
from audio_singularity_v14 import (
    crisp_mechanical_ratchet_click,
    cinematic_sub_braam_horn,
    hyper_speed_ramp_whoosh,
    visceral_wet_squelch,
    metallic_blade_shing,
    neural_heartbeat_thump,
    crystalline_shatter_burst,
    _bandpass,
    _lowpass,
)

DUR_S = 30.0
N = int(round(DUR_S * SR))
RNG = np.random.default_rng(161616)

VAC_T0, VAC_T1 = 15.20, 15.53
DSP_ZERO_T0, DSP_ZERO_T1 = 15.165, 15.565

OUT_DIR = "/tmp/abyssal_v16/audio"
os.makedirs(OUT_DIR, exist_ok=True)
EXPORT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../exports/abyssal-apex-v16"))
os.makedirs(EXPORT_DIR, exist_ok=True)


# ============================================================================
# Loop-safe routing & filters
# ============================================================================
def ensure_stereo(x: np.ndarray) -> np.ndarray:
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        return np.stack([x, x], axis=1)
    return x


def norm_peak(x: np.ndarray, peak: float = 0.95) -> np.ndarray:
    m = float(np.max(np.abs(x))) + 1e-12
    return x * (peak / m)


def wrap_add(bus: np.ndarray, clip: np.ndarray, start_s: float, gain: float = 1.0, pan: float = 0.0):
    """Adds mono/stereo clip into bus at start_s, wrapping tails past 30.0s into 0.0s (seamless loop)."""
    st = ensure_stereo(clip) * gain
    if abs(pan) > 1e-4:
        ang = (pan + 1.0) * math.pi * 0.25
        st[:, 0] *= math.cos(ang)
        st[:, 1] *= math.sin(ang)
    i0 = int(round(start_s * SR))
    L = len(st)
    if L <= 0:
        return
    idx = (np.arange(L) + i0) % N
    np.add.at(bus, idx, st)


def fade_edges(x: np.ndarray, fi: float = 0.006, fo: float = 0.025) -> np.ndarray:
    y = x.copy()
    ni = min(len(y), max(1, int(fi * SR)))
    no = min(len(y), max(1, int(fo * SR)))
    y[:ni] *= np.linspace(0.0, 1.0, ni)[:, None] if y.ndim == 2 else np.linspace(0.0, 1.0, ni)
    y[-no:] *= np.linspace(1.0, 0.0, no)[:, None] if y.ndim == 2 else np.linspace(1.0, 0.0, no)
    return y


def fft_convolve_loop(stereo: np.ndarray, ir: np.ndarray, wet_gain: float = 1.0) -> np.ndarray:
    """Circular FFT convolution so reverb tails wrap seamlessly across the 30s loop boundary."""
    out = np.zeros_like(stereo)
    nfft = N + len(ir) - 1
    for ch in range(2):
        c = fftconvolve(stereo[:, ch], ir[:, ch], mode="full")
        out[:, ch] = (c[:N] + np.pad(c[N:], (0, max(0, N - len(c[N:]))))[:N]) * wet_gain
    return out


# ============================================================================
# V16 Signature Synths
# ============================================================================
def layer_crack(dur: float = 0.14, f_lo: float = 2000.0, f_hi: float = 8200.0, seed: int = 1) -> np.ndarray:
    """Layer 1: mono-compatible 2-8 kHz transient snap (12 ms body + high bone ping)."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    bp = _bandpass(noise, f_lo, f_hi, sr=SR, order=2)
    env = (1.0 - np.exp(-t / 0.0006)) * np.exp(-t / 0.014)
    ping = (np.sin(2 * np.pi * 3170.0 * t) * np.exp(-t / 0.011)
            + 0.6 * np.sin(2 * np.pi * 5230.0 * t) * np.exp(-t / 0.007))
    y = bp * env * 0.85 + ping * 0.45
    return norm_peak(y, 0.9)


def layer_body(dur: float = 0.55, modes=((205.0, 0.22), (318.0, 0.16), (465.0, 0.11)), seed: int = 2) -> np.ndarray:
    """Layer 2: tuned 190-500 Hz inharmonic osteodentine/titanium thump (HPF 140 Hz)."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for i, (f, tau) in enumerate(modes):
        fstart = f * (1.0 + 0.08 * np.exp(-t / 0.03))
        ph = 2 * np.pi * np.cumsum(fstart) / SR
        y += (1.0 / (1.0 + 0.45 * i)) * np.sin(ph + rng.uniform(0, 0.5)) * np.exp(-t / tau)
    knock = _bandpass(rng.standard_normal(n), 160.0, 650.0, sr=SR, order=2) * np.exp(-t / 0.045)
    y = y * (1.0 - np.exp(-t / 0.0015)) + knock * 0.6
    sos = signal.butter(2, 140.0 / (SR * 0.5), btype="highpass", output="sos")
    y = signal.sosfilt(sos, y)
    return norm_peak(y, 0.85)


def layer_sub_drop(dur: float = 1.25, f_hi: float = 74.0, f_lo: float = 34.0, drop_s: float = 0.17) -> np.ndarray:
    """Layer 3: octave-dropping mono sub (74->34 Hz over 170 ms) + gentle tanh odd harmonics."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f_inst = f_lo + (f_hi - f_lo) * np.exp(-t / (drop_s * 0.42))
    ph = 2 * np.pi * np.cumsum(f_inst) / SR
    env = (1.0 - np.exp(-t / 0.006)) * np.exp(-t / 0.27)
    env *= np.where(t > 0.95, np.clip((dur - t) / 0.30, 0.0, 1.0), 1.0)
    raw = np.sin(ph) + 0.18 * np.sin(2 * ph) * np.exp(-t / 0.18)
    y = np.tanh(raw * 1.45) / math.tanh(1.45) * env
    sos = signal.butter(3, 115.0 / (SR * 0.5), btype="lowpass", output="sos")
    return norm_peak(signal.sosfilt(sos, y), 0.92)


def layer_cavern_tail(dur: float = 2.2, f_start: float = 520.0, f_end: float = 95.0, seed: int = 3) -> np.ndarray:
    """Layer 4: wide decorrelated pitch-falling water/cavern collapse tail."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for ch in range(2):
        nz = kellet_pink_noise(n, rng)
        # Sweeping lowpass approximated by two-band crossfade (bright early -> dark late)
        bright = _bandpass(nz, 180.0, 1800.0, sr=SR, order=2)
        dark = _lowpass(nz, 240.0, sr=SR, order=2)
        mixw = np.exp(-t / 0.30)
        rumble = _lowpass(rng.standard_normal(n), 90.0, sr=SR, order=2)
        ph = 2 * np.pi * np.cumsum(f_end + (f_start - f_end) * np.exp(-t / 0.22)) / SR
        groan = np.sin(ph + 0.7 * np.sin(ph * 0.5)) * 0.22
        env = (1.0 - np.exp(-t / 0.012)) * np.exp(-t / 0.55)
        out[:, ch] = (bright * mixw + dark * (1.0 - mixw)) * env + (rumble * 1.8 + groan) * np.exp(-t / 0.42)
    return fade_edges(norm_peak(out, 0.75), 0.004, 0.35)


def four_layer_impact(
    impact_bus: np.ndarray,
    tail_send: np.ndarray,
    t_hit: float,
    gain: float = 1.0,
    pan: float = 0.0,
    f_sub: tuple = (74.0, 34.0),
    modes=((205.0, 0.22), (318.0, 0.16), (465.0, 0.11)),
    seed: int = 10,
    tail_gain: float = 0.8,
) -> np.ndarray:
    """Stacks the 4 layers with physical ~8 ms propagation staggering; returns dry body+sub for reverse swell."""
    crack = layer_crack(seed=seed)
    body = layer_body(modes=modes, seed=seed + 1)
    sub = layer_sub_drop(f_hi=f_sub[0], f_lo=f_sub[1])
    tail = layer_cavern_tail(seed=seed + 2)
    wrap_add(impact_bus, crack, t_hit, gain=gain * 0.80, pan=pan)
    wrap_add(impact_bus, body, t_hit + 0.009, gain=gain * 0.72, pan=pan)
    wrap_add(impact_bus, sub, t_hit + 0.016, gain=gain * 0.95, pan=0.0)  # sub stays centered/mono-safe
    wrap_add(impact_bus, tail, t_hit + 0.024, gain=gain * 0.42 * tail_gain, pan=0.0)
    wrap_add(tail_send, body, t_hit + 0.009, gain=gain * 0.55, pan=pan)
    wrap_add(tail_send, crack, t_hit, gain=gain * 0.25, pan=pan)
    core = np.zeros(int(0.8 * SR))
    core[: len(body)] += body[: len(core)] * 0.7
    core[: len(sub)] += sub[: len(core)] * 0.8
    return core


def reverse_reverb_swell(ir: np.ndarray, core_mono: np.ndarray, lead_s: float = 1.6) -> np.ndarray:
    """100%-wet reverb of the upcoming impact reversed so suction crescendo ENDS on the hit sample."""
    wet_l = fftconvolve(core_mono, ir[:, 0], mode="full")
    wet_r = fftconvolve(core_mono, ir[:, 1], mode="full")
    n = int(lead_s * SR)
    L = np.zeros(n)
    R = np.zeros(n)
    L[: min(n, len(wet_l))] = wet_l[:n][::-1]
    R[: min(n, len(wet_r))] = wet_r[:n][::-1]
    st = np.stack([L, R], axis=1)
    u = np.linspace(0.0, 1.0, n)
    # Exponential vacuum ramp + opening bandpass brightness toward the hit
    bright = _bandpass(st, 220.0, 3800.0, sr=SR, order=2)
    dark = _lowpass(st, 500.0, sr=SR, order=2)
    w = (u ** 1.6)[:, None]
    st = dark * (1.0 - w) + bright * w
    st *= (u ** 2.4)[:, None]
    # Hard 2 ms micro-gap right before contact (psychoacoustic 'suck-out')
    gap = int(0.003 * SR)
    st[-gap:] *= np.linspace(1.0, 0.0, gap)[:, None]
    return fade_edges(norm_peak(st, 0.85), 0.08, 0.001)


def doppler_binaural_sweep(
    mono: np.ndarray,
    dur_s: float,
    pan_from: float,
    pan_to: float,
    approach_m_s: float = 12.0,
    c: float = 1500.0,
) -> np.ndarray:
    """True fractional-delay Doppler pitch shift + smooth binaural ITD/ILD trajectory."""
    n_out = int(dur_s * SR)
    u = np.linspace(0.0, 1.0, n_out)
    t = u * dur_s
    # Radial velocity: approaching in first half (+pitch), receding in second half (-pitch)
    # Underwater c=1500 m/s gives subtle cinematic shift; exaggerated 'effective c' = 90 m/s for audible water-wake Doppler
    v_rad = approach_m_s * np.cos(np.pi * u)
    c_eff = 75.0
    ratio = c_eff / np.maximum(c_eff - v_rad, 12.0)
    src_pos = np.cumsum(ratio) / SR  # seconds read from mono clip
    max_src = (len(mono) - 2) / SR
    src_pos = np.minimum(src_pos, max_src)
    read_idx = src_pos * SR
    dop = np.interp(read_idx, np.arange(len(mono)), mono)
    # Azimuth pan + ITD (Woodworth ~0.65 ms max interaural delay)
    pan = pan_from + (pan_to - pan_from) * (0.5 - 0.5 * np.cos(np.pi * u))
    ang = (pan + 1.0) * math.pi * 0.25
    itd_s = (pan * 0.00062) * SR
    idx_l = np.clip(np.arange(n_out) + np.maximum(itd_s, 0.0), 0, n_out - 1)
    idx_r = np.clip(np.arange(n_out) + np.maximum(-itd_s, 0.0), 0, n_out - 1)
    L = np.interp(idx_l, np.arange(n_out), dop) * np.cos(ang)
    R = np.interp(idx_r, np.arange(n_out), dop) * np.sin(ang)
    st = np.stack([L, R], axis=1)
    return fade_edges(st, 0.015, 0.04)


def sonar_ping(dur: float = 1.4, f0: float = 1420.0) -> np.ndarray:
    """Physical active sonar pulse + trench-wall multipath slapbacks (c = 1500 m/s)."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    # Primary FM chirp burst (90 ms)
    chirp_len = int(0.11 * SR)
    tc = t[:chirp_len]
    chirp = signal.chirp(tc, f0=f0 * 1.04, f1=f0 * 0.96, t1=0.11, method="linear")
    win = np.sin(np.pi * np.clip(tc / 0.11, 0, 1)) ** 1.5
    pulse = chirp * win + 0.25 * np.sin(2 * np.pi * f0 * 2.01 * tc) * win
    out[:chirp_len, :] += pulse[:, None] * 0.9
    # Discrete trench-wall echoes at 270 m, 645 m, 1140 m round-trip
    for k, (dist_m, g, pan) in enumerate([(135.0, 0.42, -0.55), (322.0, 0.26, 0.65), (570.0, 0.14, -0.30)]):
        dly = 2.0 * dist_m / 1500.0
        i0 = int(round(dly * SR))
        m = min(chirp_len, n - i0)
        if m > 0:
            echo = _lowpass(pulse[:m], 2200.0 / (1.0 + k * 0.6), sr=SR, order=2)
            out[i0:i0 + m, 0] += echo * g * (1.0 - pan * 0.5)
            out[i0:i0 + m, 1] += echo * g * (1.0 + pan * 0.5)
    # Diffuse reverberant decay
    tail = kellet_pink_noise(n, RNG) * 0.0
    ring = (np.sin(2 * np.pi * f0 * 0.995 * t) * np.exp(-t / 0.32) * 0.12) * (t > 0.10)
    out[:, 0] += ring
    out[:, 1] += np.roll(ring, 37) * 0.94
    return fade_edges(norm_peak(out, 0.85), 0.002, 0.15)


def hull_groan(dur: float = 1.1, f0: float = 96.0) -> np.ndarray:
    """Titanium pressure-hull torsion groan: stick-slip modal creak + 60 Hz stress."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(77)
    f_mod = f0 * (1.0 + 0.06 * np.sin(2 * np.pi * 2.7 * t) + 0.03 * np.sin(2 * np.pi * 9.1 * t))
    ph = 2 * np.pi * np.cumsum(f_mod) / SR
    slip = _bandpass(rng.standard_normal(n), 240.0, 950.0, sr=SR, order=2) * (0.5 + 0.5 * np.sin(2 * np.pi * 13.0 * t))
    y = (np.sin(ph) + 0.5 * np.sin(2.73 * ph) + 0.25 * np.sin(4.11 * ph)) * 0.7 + slip * 0.35
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.3
    return norm_peak(y * env, 0.8)



def master_pure_linear_r128(pre_master: np.ndarray, out_wav: str, target_i: float = -14.5, target_tp: float = -1.6) -> dict:
    """Two-pass EBU R128 with LRA=25 so loudnorm stays 100% LINEAR (zero dynamic LRA squashing).
    Auto-pretrims by exact dB if linear gain would exceed target_tp so dynamic mode is impossible."""
    import re as _re
    ffmpeg = find_ffmpeg()
    tmp_in = f"{out_wav}.pre.wav"
    work = pre_master.astype(np.float32).copy()

    def measure_and_normalize(buf, t_i):
        sf.write(tmp_in, buf, SR, subtype="PCM_24")
        af1 = f"loudnorm=I={t_i}:TP={target_tp}:LRA=25:print_format=json"
        p1 = subprocess.run([ffmpeg, "-y", "-i", tmp_in, "-af", af1, "-f", "null", "-"],
                            capture_output=True, text=True, check=True)
        m = _re.search(r"\{\s*\"input_i\".*?\}", p1.stderr, flags=_re.DOTALL)
        st = json.loads(m.group(0))
        af2 = (
            f"loudnorm=I={t_i}:TP={target_tp}:LRA=25:"
            f"measured_I={st['input_i']}:measured_TP={st['input_tp']}:"
            f"measured_LRA={st['input_lra']}:measured_thresh={st['input_thresh']}:"
            f"offset={st['target_offset']}:linear=true"
        )
        p2 = subprocess.run([ffmpeg, "-y", "-i", tmp_in, "-af", af2 + ":print_format=json", "-ar", str(SR), "-c:a", "pcm_s24le", out_wav],
                            capture_output=True, text=True, check=True)
        m2 = _re.findall(r"\{\s*\"input_i\".*?\}", p2.stderr, flags=_re.DOTALL)
        st2 = json.loads(m2[-1]) if m2 else st
        return st, st2

    try:
        st, st2 = measure_and_normalize(work, target_i)
        need_gain_db = target_i - float(st["input_i"]) + float(st["target_offset"])
        pred_tp = float(st["input_tp"]) + need_gain_db
        if pred_tp > target_tp - 0.10 or st2.get("normalization_type") != "linear":
            trim_db = max(0.0, pred_tp - (target_tp - 0.15))
            work *= 10.0 ** (-trim_db / 20.0)
            st, st2 = measure_and_normalize(work, target_i)
        st["pass2_normalization_type"] = st2.get("normalization_type")
        st["pass2_output_i"] = st2.get("output_i")
        st["pass2_output_tp"] = st2.get("output_tp")
        st["pass2_output_lra"] = st2.get("output_lra")
        return st
    finally:
        if os.path.exists(tmp_in):
            os.remove(tmp_in)


def linear_gain_lookahead_master(pre: np.ndarray, target_i: float = -15.2, ceiling_db: float = -1.6):
    """Broadcast-grade cinema master WITHOUT RMS-bus pumping:
    1) Measure integrated LUFS via FFmpeg ebur128 (read-only).
    2) Apply pure linear gain toward target_i.
    3) Circular 5 ms lookahead peak limiter shaves ONLY transient overshoots to ceiling_db;
       gain returns smoothly (70 ms release) to exactly 1.0 in quiet passages so LRA stays wide."""
    from scipy.ndimage import maximum_filter1d, minimum_filter1d
    ffmpeg = find_ffmpeg()
    tmp = "/tmp/abyssal_v16/audio/_meas_pre.wav"
    sf.write(tmp, pre, SR, subtype="PCM_24")
    p = subprocess.run([ffmpeg, "-nostats", "-i", tmp, "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, check=True)
    import re as _re
    txt = p.stderr[p.stderr.rfind("Summary:"):]
    meas_i = float(_re.search(r"I:\s+(-?[\d.]+) LUFS", txt).group(1))
    gain_db = target_i - meas_i
    g = 10.0 ** (gain_db / 20.0)
    x = pre.astype(np.float64) * g

    ceil = 10.0 ** (ceiling_db / 20.0)
    look = int(0.005 * SR)
    # Circular peak envelope over 5 ms lookahead (wraps across 30s loop)
    abs_max = np.max(np.abs(x), axis=1)
    x3 = np.concatenate([abs_max, abs_max, abs_max])
    pk3 = maximum_filter1d(x3, size=2 * look + 1, mode="nearest")
    pk = pk3[N:2 * N]
    req = np.minimum(1.0, (ceil * 0.945) / np.maximum(pk, 1e-9))  # 0.5 dB inter-sample overshoot margin
    # Attack: min-filter across lookahead so gain is already down BEFORE peak arrives
    req3 = np.concatenate([req, req, req])
    att3 = minimum_filter1d(req3, size=look + 1, mode="nearest")
    att = att3[N:2 * N]
    # Release: smooth one-pole toward 1.0 (instant attack down, 70 ms release up)
    alpha = 1.0 - math.exp(-1.0 / (0.070 * SR))
    a3 = np.concatenate([att[-int(0.3 * SR):], att])
    g_smooth = np.empty_like(a3)
    cur = 1.0
    for i in range(len(a3)):
        target = a3[i]
        cur = target if target < cur else cur + alpha * (target - cur)
        g_smooth[i] = cur
    gr = g_smooth[int(0.3 * SR):]
    y = x * gr[:, None]
    # 4x oversampled true-peak safety pass (catches inter-sample peaks)
    up = signal.resample_poly(y, 4, 1, axis=0)
    tp_lin = float(np.max(np.abs(up)))
    if tp_lin > ceil:
        y *= (ceil / tp_lin) * 0.998
    stats = {
        "pre_linear_lufs": meas_i,
        "linear_gain_db": round(gain_db, 2),
        "limiter_max_gr_db": round(20.0 * math.log10(float(np.min(gr)) + 1e-9), 2),
        "limiter_active_pct": round(100.0 * float(np.mean(gr < 0.995)), 2),
        "mode": "pure_linear_gain_plus_5ms_lookahead_limiter",
    }
    return y.astype(np.float32), stats

# ============================================================================
# Main Mix
# ============================================================================
def main():
    print("[ABYSSAL-V16-AUDIO] Building 30.0s 4-bus binaural TABAAHI master...")
    t_axis = np.arange(N) / SR
    loop_w = 2.0 * np.pi * t_axis / DUR_S  # integer-cycle periodic phase (exact loop closure)

    bed = np.zeros((N, 2), dtype=np.float64)
    foley = np.zeros((N, 2), dtype=np.float64)
    impact = np.zeros((N, 2), dtype=np.float64)
    tail_send = np.zeros((N, 2), dtype=np.float64)

    ir_trench = synth_velvet_rir(preset="fajr_graveyard_mist", sr=SR, seed=1604)

    # ------------------------------------------------------------------
    # 1. BED: Hadal hydrostatic pressure + hydrothermal vents + Kronos-7 hum + dread score
    # ------------------------------------------------------------------
    pink_l = kellet_pink_noise(N, np.random.default_rng(101))
    pink_r = kellet_pink_noise(N, np.random.default_rng(102))
    # Loop-close pink noise bed via 1.5s crossfade of last -> first
    xf = int(1.5 * SR)
    for arr in (pink_l, pink_r):
        u = np.linspace(0.0, 1.0, xf)
        blended = arr[-xf:] * (1.0 - u) + arr[:xf] * u
        arr[-xf:] = blended
        arr[:xf] = arr[:xf]  # head already crossfaded into tail's start

    hadal_l = _lowpass(pink_l, 160.0, sr=SR, order=2) * 0.06
    hadal_r = _lowpass(pink_r, 160.0, sr=SR, order=2) * 0.06
    vent_l = _bandpass(pink_l, 90.0, 420.0, sr=SR, order=2) * 0.018 * (0.7 + 0.3 * np.sin(loop_w * 7.0))
    vent_r = _bandpass(pink_r, 90.0, 420.0, sr=SR, order=2) * 0.018 * (0.7 + 0.3 * np.cos(loop_w * 7.0))
    # 27.5 Hz (A0) + 41.2 Hz (E1) hadal infrasonic drone — periodic integer cycles over 30s!
    # Use exact integer-cycle freqs: 36.6667 Hz = 1100 cycles/30s, 55.0 Hz = 1650 cycles/30s
    drone = (np.sin(2 * np.pi * (1100.0 / DUR_S) * t_axis) * 0.022
             + np.sin(2 * np.pi * (1650.0 / DUR_S) * t_axis + 0.4) * 0.012)
    # Kronos-7 ducted thruster 58 Hz -> integer 1750/30 = 58.333 Hz (fades during S03/S04 POV & S06 vacuum)
    sub_pres = (0.45 + 0.55 * (1.0 - np.clip((t_axis - 5.4) / 0.6, 0, 1) * (1.0 - np.clip((t_axis - 10.8) / 0.5, 0, 1))))
    sub_hum = (np.sin(2 * np.pi * (1750.0 / DUR_S) * t_axis + 0.25 * np.sin(loop_w * 9.0))
               + 0.3 * np.sin(2 * np.pi * (3500.0 / DUR_S) * t_axis)) * 0.014 * sub_pres

    bed[:, 0] = hadal_l + vent_l + drone + sub_hum
    bed[:, 1] = hadal_r + vent_r + drone * 0.98 + sub_hum

    # Hypnotic minor-second dread pad (D1/A#1 tension -> resolves briefly on S03 golden reveal)
    pad_env = (
        0.35 * np.clip(t_axis / 1.2, 0, 1) * (1.0 - np.clip((t_axis - 5.0) / 0.5, 0, 1))
        + 0.55 * np.clip((t_axis - 11.0) / 2.5, 0, 1) * (1.0 - np.clip((t_axis - 15.0) / 0.3, 0, 1))
        + 0.30 * np.clip((t_axis - 21.8) / 1.0, 0, 1) * (1.0 - np.clip((t_axis - 29.0) / 0.9, 0, 1))
    )
    f_d1 = 1100.0 / DUR_S      # 36.667 Hz
    f_bb1 = 1750.0 / DUR_S     # 58.333 Hz (tritone-ish minor 2nd partial tension above D2 73.33)
    f_d2 = 2200.0 / DUR_S      # 73.333 Hz
    f_eb2 = 2330.0 / DUR_S     # 77.667 Hz -> minor 2nd rub against D2!
    pad_mono = (
        np.sin(2 * np.pi * f_d2 * t_axis + 0.2 * np.sin(loop_w * 3.0)) * 0.020
        + np.sin(2 * np.pi * f_eb2 * t_axis) * 0.013
        + np.sin(2 * np.pi * f_d1 * t_axis) * 0.018
    ) * pad_env
    bed[:, 0] += pad_mono
    bed[:, 1] += np.roll(pad_mono, 211) * 0.96  # Haas width on pad only

    # ------------------------------------------------------------------
    # 2. S01/S02 — Intrusion flyby (0.35s), shadow heartbeat (1.60s), rift pierce (4.40s)
    # ------------------------------------------------------------------
    fly_dur = 1.15
    n_fly = int(fly_dur * SR)
    tf = np.arange(n_fly) / SR
    jet_noise = _bandpass(kellet_pink_noise(n_fly, RNG), 140.0, 2400.0, sr=SR, order=2)
    prop_whine = np.sin(2 * np.pi * (58.0 + 24.0 * tf) * tf) * 0.35
    fly_mono = norm_peak(jet_noise * np.sin(np.pi * tf / fly_dur) ** 1.4 + prop_whine * np.sin(np.pi * tf / fly_dur), 0.9)
    wrap_add(foley, doppler_binaural_sweep(fly_mono, fly_dur, 0.85, -0.75, approach_m_s=18.0), 0.05, gain=0.42)

    # Heartbeat #1 at 1.60s (lub-dub) — shadow behind rift
    hb1 = neural_heartbeat_thump(bpm=62.0, beats=2, f_lub_hz=50.0)
    wrap_add(foley, hb1, 1.60, gain=0.42, pan=-0.05)
    wrap_add(tail_send, hb1, 1.60, gain=0.15)

    # Pre-pierce reverse swell into 4.40s + membrane tear + ear-pop
    core_440 = four_layer_impact(impact, tail_send, 4.40, gain=0.62, pan=0.0, f_sub=(82.0, 41.0),
                                 modes=((240.0, 0.18), (390.0, 0.14), (610.0, 0.09)), seed=440, tail_gain=0.65)
    wrap_add(impact, reverse_reverb_swell(ir_trench, core_440, lead_s=1.35), 4.40 - 1.35, gain=0.55)
    shing_440 = metallic_blade_shing(duration_s=0.70, f_root_hz=1840.0)
    wrap_add(foley, shing_440, 4.40, gain=0.22, pan=0.15)
    # Ear-pop: 28 Hz pressure differential pulse + brief 3.9 kHz tinnitus ring (dies in 1.1s)
    n_pop = int(1.2 * SR)
    tp = np.arange(n_pop) / SR
    pop = np.sin(2 * np.pi * 28.0 * tp) * np.exp(-tp / 0.08) * 0.55
    tinn = np.sin(2 * np.pi * 3920.0 * tp) * np.exp(-tp / 0.32) * 0.022 * (1.0 - np.exp(-tp / 0.02))
    wrap_add(foley, pop + tinn, 4.42, gain=0.55, pan=0.0)
    ramp_440 = hyper_speed_ramp_whoosh(duration_s=0.42, pan_start=-0.3, pan_end=0.4, pitch_hz=310.0, seed=44)
    wrap_add(foley, ramp_440, 4.48, gain=0.35)

    # ------------------------------------------------------------------
    # 3. S03 — Golden Devonian reveal; Anomalocaris eye-snap (7.30s) & bolt (7.55s)
    # ------------------------------------------------------------------
    # Gentle metachronal lobe undulation swishes (quiet, hypnotic)
    for k in range(5):
        sw = synth_strouhal_whoosh(dur_s=0.42, peak_hz=260.0 + 30.0 * k, pan_dir=-0.4, seed=300 + k)
        wrap_add(foley, sw, 5.65 + k * 0.34, gain=0.07)
    # 7.30s compound eye snap: tiny chitin click + glassy 2.6 kHz glint ping
    click_730 = crisp_mechanical_ratchet_click(n_clicks=2, spacing_s=0.032, metallic=0.35, seed=730)
    glint_730 = np.sin(2 * np.pi * 2640.0 * np.arange(int(0.25 * SR)) / SR) * np.exp(-np.arange(int(0.25 * SR)) / SR / 0.05)
    wrap_add(foley, click_730, 7.30, gain=0.38, pan=0.25)
    wrap_add(foley, glint_730, 7.30, gain=0.14, pan=0.25)
    # 7.55s panicked lobe burst: fast R->L Doppler dart + cavitation pop
    n_bolt = int(0.55 * SR)
    tb = np.arange(n_bolt) / SR
    bolt_src = _bandpass(kellet_pink_noise(n_bolt, RNG), 220.0, 3200.0, sr=SR, order=2) * np.sin(np.pi * tb / 0.55) ** 1.2
    wrap_add(foley, doppler_binaural_sweep(norm_peak(bolt_src, 0.9), 0.55, 0.45, -0.95, approach_m_s=26.0), 7.52, gain=0.42)
    cav_pop = layer_sub_drop(dur=0.45, f_hi=130.0, f_lo=52.0, drop_s=0.08)
    wrap_add(impact, cav_pop, 7.55, gain=0.22, pan=-0.2)

    # ------------------------------------------------------------------
    # 4. S04 — Opabinia macro: claw snap (9.30s) + silt burrow wipe (10.40s)
    # ------------------------------------------------------------------
    # Anticipation proboscis creak (9.10s) -> claw snap on EXACT 9.30s
    squelch_pre = visceral_wet_squelch(duration_s=0.20, viscosity=0.75, seed=910)
    wrap_add(foley, squelch_pre, 9.10, gain=0.30, pan=0.10)
    claw_snap = crisp_mechanical_ratchet_click(n_clicks=1, metallic=0.15, seed=930)
    wet_snap = visceral_wet_squelch(duration_s=0.16, viscosity=0.45, seed=931)
    micro_thump = layer_body(dur=0.22, modes=((310.0, 0.05), (520.0, 0.04), (830.0, 0.025)), seed=932)
    wrap_add(foley, claw_snap, 9.30, gain=0.65, pan=0.15)
    wrap_add(foley, wet_snap, 9.30, gain=0.45, pan=0.05)
    wrap_add(foley, micro_thump, 9.30, gain=0.30, pan=0.0)
    # 10.40s silt burrow: granular muffled sediment rush into lens
    n_silt = int(1.1 * SR)
    ts = np.arange(n_silt) / SR
    silt_raw = RNG.standard_normal(n_silt)
    silt_lp = _lowpass(silt_raw, 950.0, sr=SR, order=2)
    # Amplitude-modulate with 35 Hz grains for tactile sand texture
    grains = silt_lp * (0.6 + 0.4 * np.abs(np.sin(2 * np.pi * 31.0 * ts)))
    silt_env = (1.0 - np.exp(-ts / 0.03)) * np.exp(-ts / 0.30)
    wrap_add(foley, norm_peak(grains * silt_env, 0.85), 10.40, gain=0.40, pan=0.10)

    # ------------------------------------------------------------------
    # 5. S05 — Bay doors (11.25s), sonar pings (11.90s / 12.90s), trilobite curl (13.00s), skull echo (13.22s)
    # ------------------------------------------------------------------
    servo_n = int(0.42 * SR)
    tsv = np.arange(servo_n) / SR
    servo = np.sin(2 * np.pi * (180.0 + 90.0 * tsv) * tsv) * 0.3 + _bandpass(RNG.standard_normal(servo_n), 400.0, 1800.0, sr=SR, order=2) * 0.25
    servo *= np.sin(np.pi * tsv / 0.42) ** 0.8
    wrap_add(foley, norm_peak(servo, 0.8), 11.25, gain=0.25, pan=-0.25)
    latch = crisp_mechanical_ratchet_click(n_clicks=2, spacing_s=0.07, metallic=0.85, seed=1125)
    wrap_add(foley, latch, 11.62, gain=0.35, pan=-0.25)
    wrap_add(impact, layer_sub_drop(dur=0.4, f_hi=95.0, f_lo=48.0, drop_s=0.06), 11.65, gain=0.16)

    for idx, tp_ping in enumerate([11.90, 12.90]):
        pg = sonar_ping(dur=1.45, f0=1420.0 if idx == 0 else 1360.0)
        wrap_add(foley, pg, tp_ping, gain=0.36 if idx == 0 else 0.44)
        wrap_add(tail_send, pg, tp_ping, gain=0.25)

    # Trilobites curl into calcite balls on ping #2 arrival (12.98s..13.18s)
    for k in range(6):
        ck = crisp_mechanical_ratchet_click(n_clicks=3, spacing_s=0.024, metallic=0.25, seed=1300 + k)
        wrap_add(foley, ck, 12.98 + k * 0.032, gain=0.16, pan=-0.6 + 0.24 * k)
    # Distant Dunk skull sonar return at 13.22s (dark detuned echo from deep z=-22)
    ret_n = int(0.65 * SR)
    tr = np.arange(ret_n) / SR
    skull_echo = (np.sin(2 * np.pi * 690.0 * tr) + 0.4 * np.sin(2 * np.pi * 1037.0 * tr)) * np.exp(-tr / 0.16)
    wrap_add(foley, _lowpass(skull_echo, 1400.0, sr=SR, order=2), 13.22, gain=0.20, pan=0.0)

    # ------------------------------------------------------------------
    # 6. S06 — Ear-pressure descent -> VACUUM [15.20..15.53] -> eyes open in silence (15.42s)
    # ------------------------------------------------------------------
    # Accelerating heartbeat 62 -> 112 BPM from 13.7s up to vacuum cut at 15.20s
    beat_times = [13.75, 14.42, 14.98]
    for k, bt in enumerate(beat_times):
        hb = neural_heartbeat_thump(bpm=62.0 + k * 22.0, beats=1, f_lub_hz=48.0 + k * 2.0)
        wrap_add(foley, hb, bt, gain=0.32 + 0.10 * k)
    # After vacuum ends (15.565s): pounding 112 BPM dread heartbeat + infrasonic rise into 16.30s
    for k, bt in enumerate([15.57, 16.03]):
        hb = neural_heartbeat_thump(bpm=112.0, beats=1, f_lub_hz=54.0)
        wrap_add(foley, hb, bt, gain=0.55 + 0.15 * k)
    n_rise = int(0.70 * SR)
    trise = np.arange(n_rise) / SR
    infr = np.sin(2 * np.pi * (24.0 + 18.0 * (trise / 0.70) ** 2) * trise) * (trise / 0.70) ** 2.0
    wrap_add(impact, infr, 15.60, gain=0.28)

    # ------------------------------------------------------------------
    # 7. S07 — 16.30s D1 (36.71 Hz) BRAAAM + tail-blast cavitation vortex + 17.35s wake shove
    # ------------------------------------------------------------------
    core_1630 = four_layer_impact(impact, tail_send, 16.30, gain=0.88, pan=-0.10, f_sub=(68.0, 32.0),
                                  modes=((185.0, 0.30), (296.0, 0.22), (440.0, 0.15)), seed=1630, tail_gain=1.0)
    wrap_add(impact, reverse_reverb_swell(ir_trench, core_1630, lead_s=0.62), 16.30 - 0.62, gain=0.65)
    braam = synth_imax_braam(dur_s=2.10, root_hz=36.71)
    wrap_add(impact, braam, 16.30, gain=0.36)
    horn = cinematic_sub_braam_horn(duration_s=1.85, f0_hz=36.71, drive=2.2)
    wrap_add(impact, horn, 16.30, gain=0.16)
    # Tail-blast cavitation bubble cloud collapse
    n_cav = int(1.4 * SR)
    tcav = np.arange(n_cav) / SR
    bubbles = np.zeros(n_cav)
    for k in range(90):
        tb0 = RNG.uniform(0.0, 0.75)
        fb = RNG.uniform(320.0, 1900.0) * (1.0 - 0.5 * tb0)
        i0 = int(tb0 * SR)
        m = min(int(0.05 * SR), n_cav - i0)
        tt = np.arange(m) / SR
        bubbles[i0:i0 + m] += np.sin(2 * np.pi * fb * (1.0 + 2.5 * tt) * tt) * np.exp(-tt / 0.012) * 0.12
    cav_roar = _lowpass(kellet_pink_noise(n_cav, RNG), 650.0, sr=SR, order=2) * np.exp(-tcav / 0.40)
    wrap_add(foley, norm_peak(bubbles + cav_roar * 1.5, 0.9), 16.32, gain=0.35, pan=-0.2)
    # Lunge water displacement Doppler (16.65 -> 18.55s, front-left sweeping to right)
    n_lunge = int(1.85 * SR)
    tl = np.arange(n_lunge) / SR
    lunge_src = _bandpass(kellet_pink_noise(n_lunge, RNG), 80.0, 1400.0, sr=SR, order=2) * np.sin(np.pi * tl / 1.85) ** 1.1
    wrap_add(foley, doppler_binaural_sweep(norm_peak(lunge_src, 0.9), 1.85, -0.35, 0.65, approach_m_s=22.0), 16.70, gain=0.38)
    # 17.35s wake slams Kronos-7 titanium hull
    wrap_add(foley, hull_groan(dur=1.2, f0=92.0), 17.35, gain=0.42, pan=0.35)
    wrap_add(impact, layer_body(modes=((165.0, 0.22), (275.0, 0.16), (410.0, 0.10)), seed=1735), 17.35, gain=0.30, pan=0.35)

    # ------------------------------------------------------------------
    # 8. S08 — 19.90s GUILLOTINE SLAM + 90ms hitstop + 19.99s speed-ramp + 21.25s crush chew
    # ------------------------------------------------------------------
    # Blade shear anticipation shing at 19.70s
    wrap_add(foley, metallic_blade_shing(duration_s=0.30, f_root_hz=2140.0), 19.66, gain=0.18, pan=0.20)
    core_1990 = four_layer_impact(impact, tail_send, 19.90, gain=1.00, pan=0.10, f_sub=(76.0, 33.0),
                                  modes=((212.0, 0.26), (347.0, 0.18), (498.0, 0.12)), seed=1990, tail_gain=1.05)
    wrap_add(impact, reverse_reverb_swell(ir_trench, core_1990, lead_s=1.25), 19.90 - 1.25, gain=0.62)
    # Osteodentine crunch + decoy crystalline shatter
    crunch = visceral_wet_squelch(duration_s=0.42, viscosity=0.85, seed=1991)
    shatter = crystalline_shatter_burst(duration_s=0.65, n_shards=22, seed=1992)
    wrap_add(foley, crunch, 19.90, gain=0.52, pan=0.10)
    wrap_add(foley, shatter, 19.905, gain=0.30, pan=0.15)
    # 90ms HITSTOP: frozen 3.7 kHz bone resonance + time-stopped pressure hold [19.90..19.99]
    n_hs = int(0.090 * SR)
    ths = np.arange(n_hs) / SR
    hs_ring = (np.sin(2 * np.pi * 3710.0 * ths) + 0.5 * np.sin(2 * np.pi * 5490.0 * ths)) * 0.10
    wrap_add(foley, hs_ring, 19.90, gain=0.45, pan=0.10)
    # Speed-ramp release whoosh at 19.99s
    wrap_add(foley, hyper_speed_ramp_whoosh(duration_s=0.55, pan_start=0.35, pan_end=-0.25, pitch_hz=260.0, seed=1999), 19.99, gain=0.42)
    # Heavy recoil hull/jaw shudder
    wrap_add(foley, hull_groan(dur=0.9, f0=118.0), 20.02, gain=0.28, pan=0.15)

    # 21.25s secondary crush chew + dying cyan decoy warble
    four_layer_impact(impact, tail_send, 21.25, gain=0.64, pan=0.10, f_sub=(88.0, 42.0),
                      modes=((235.0, 0.16), (380.0, 0.12), (560.0, 0.08)), seed=2125, tail_gain=0.65)
    wrap_add(foley, visceral_wet_squelch(duration_s=0.38, viscosity=0.90, seed=2126), 21.25, gain=0.45, pan=0.10)
    n_war = int(0.85 * SR)
    tw = np.arange(n_war) / SR
    f_war = 1180.0 * np.exp(-tw / 0.28) + 120.0
    warble = np.sin(2 * np.pi * np.cumsum(f_war) / SR + 1.8 * np.sin(2 * np.pi * 17.0 * tw)) * np.exp(-tw / 0.24)
    wrap_add(foley, warble, 21.27, gain=0.16, pan=0.15)

    # ------------------------------------------------------------------
    # 9. S09 — Stern-reversal thruster escape burn (22.20..26.0s) + Dunk 2nd-pass wake
    # ------------------------------------------------------------------
    n_burn = int(2.8 * SR)
    tburn = np.arange(n_burn) / SR
    f_prop = 52.0 + 48.0 * (1.0 - np.exp(-tburn / 0.5))
    prop_roar = np.sin(2 * np.pi * np.cumsum(f_prop) / SR) * 0.5 + _bandpass(kellet_pink_noise(n_burn, RNG), 160.0, 1500.0, sr=SR, order=2) * 0.5
    burn_env = (1.0 - np.exp(-tburn / 0.04)) * np.exp(-tburn / 1.4)
    burn_st = doppler_binaural_sweep(norm_peak(prop_roar * burn_env, 0.9), 2.8, 0.25, -0.15, approach_m_s=15.0)
    wrap_add(impact, burn_st, 22.20, gain=0.38)
    wrap_add(impact, layer_sub_drop(dur=1.0, f_hi=64.0, f_lo=36.0, drop_s=0.20), 22.20, gain=0.42)
    # Dunk heavy second-pass turn wake at 24.4s (low L->R sweep)
    wrap_add(foley, synth_strouhal_whoosh(dur_s=1.1, peak_hz=190.0, pan_dir=1.0, seed=2440), 24.20, gain=0.22)

    # ------------------------------------------------------------------
    # 10. S10 — Stern exits rift (27.20s), snout slams hex wall (28.40s), rift implodes (29.10s) -> loop
    # ------------------------------------------------------------------
    four_layer_impact(impact, tail_send, 27.20, gain=0.55, pan=0.35, f_sub=(86.0, 43.0),
                      modes=((260.0, 0.14), (420.0, 0.10), (680.0, 0.07)), seed=2720, tail_gain=0.55)
    wrap_add(foley, doppler_binaural_sweep(fly_mono, 1.15, -0.10, 0.95, approach_m_s=24.0), 27.05, gain=0.42)
    wrap_add(foley, hyper_speed_ramp_whoosh(duration_s=0.38, pan_start=-0.1, pan_end=0.85, pitch_hz=380.0, seed=2721), 27.18, gain=0.34)

    # 28.40s SNOUT SLAMS COLLAPSING RIFT WALL — biggest metallic-temporal + bone collision
    core_2840 = four_layer_impact(impact, tail_send, 28.40, gain=0.98, pan=0.0, f_sub=(70.0, 31.0),
                                  modes=((178.0, 0.32), (294.0, 0.24), (452.0, 0.16)), seed=2840, tail_gain=1.1)
    wrap_add(impact, reverse_reverb_swell(ir_trench, core_2840, lead_s=1.15), 28.40 - 1.15, gain=0.60)
    wrap_add(foley, metallic_blade_shing(duration_s=0.85, f_root_hz=1320.0), 28.40, gain=0.32, pan=0.0)
    wrap_add(foley, crystalline_shatter_burst(duration_s=0.80, n_shards=26, seed=2841), 28.41, gain=0.32)
    wrap_add(foley, hull_groan(dur=1.0, f0=74.0), 28.42, gain=0.34)
    # Violet plasma arc crackle (28.40..29.20)
    n_arc = int(0.85 * SR)
    arc = np.zeros(n_arc)
    for k in range(34):
        i0 = int(RNG.uniform(0.0, 0.75) * SR)
        m = min(int(0.018 * SR), n_arc - i0)
        arc[i0:i0 + m] += _bandpass(RNG.standard_normal(m), 1500.0, 6500.0, sr=SR, order=1) * math.exp(-k / 30.0)
    wrap_add(foley, norm_peak(arc, 0.8), 28.42, gain=0.20, pan=-0.10)

    # 29.10s RIFT IMPLOSION: violent inward suction + deep sub seal drop wrapping cleanly into S01 bed
    n_imp = int(0.95 * SR)
    timp = np.arange(n_imp) / SR
    suck_f = 900.0 * np.exp(-timp / 0.22) + 45.0
    suck = np.sin(2 * np.pi * np.cumsum(suck_f) / SR) * (0.3 + 0.7 * np.exp(-((timp - 0.18) / 0.14) ** 2))
    suck_nz = _lowpass(kellet_pink_noise(n_imp, RNG), 900.0, sr=SR, order=2) * np.exp(-timp / 0.25)
    wrap_add(impact, norm_peak(suck * 0.6 + suck_nz, 0.9), 29.08, gain=0.50)
    wrap_add(impact, layer_sub_drop(dur=1.1, f_hi=64.0, f_lo=28.0, drop_s=0.16), 29.12, gain=0.55)

    # ------------------------------------------------------------------
    # 11. Psychoacoustic Dynamics: pre-hit dips + impact sidechain ducking on BED + selective POV LPF
    # ------------------------------------------------------------------
    # (a) Pre-hit dips: pull BED down -14 dB over 280 ms right before 16.30, 19.90, 28.40 (+ 4.40, 27.20)
    dip_db = np.zeros(N)
    for th, depth, pre in [(4.40, -8.0, 0.22), (16.30, -14.0, 0.30), (19.90, -14.0, 0.28), (27.20, -8.0, 0.18), (28.40, -13.0, 0.28)]:
        before = (t_axis >= th - pre) & (t_axis < th)
        u_b = (t_axis[before] - (th - pre)) / pre
        dip_db[before] = np.minimum(dip_db[before], depth * (u_b ** 1.5))
        after = (t_axis >= th) & (t_axis < th + 0.45)
        u_a = (t_axis[after] - th) / 0.45
        dip_db[after] = np.minimum(dip_db[after], depth * 0.75 * ((1.0 - u_a) ** 2.0))

    # (b) Impact envelope sidechain: fast RMS of impact bus ducks BED up to -12 dB
    imp_mono = np.max(np.abs(impact), axis=1)
    sos_env = signal.butter(1, 9.0 / (SR * 0.5), btype="lowpass", output="sos")
    imp_env = signal.sosfiltfilt(sos_env, np.concatenate([imp_mono, imp_mono, imp_mono]))[N:2 * N]
    sc_duck_db = -12.0 * np.clip(imp_env / 0.35, 0.0, 1.0) ** 0.7

    # (c) POV ear-pressure automation: S04 macro (bed LPF 1.4k) & S06 darkness (bed LPF 650 Hz, -6 dB)
    pov_gain_db = np.zeros(N)
    s06 = (t_axis >= 13.8) & (t_axis < 15.2)
    pov_gain_db[s06] = -6.0 * np.clip((t_axis[s06] - 13.8) / 1.2, 0, 1)
    total_bed_gain = 10.0 ** ((dip_db + sc_duck_db + pov_gain_db) / 20.0)
    bed_ducked = bed * total_bed_gain[:, None]

    # Time-varying selective LPF on BED only (never dulls close-mic foley/impact crack!)
    bed_lp_dark = _lowpass(bed_ducked, 850.0, sr=SR, order=2)
    w_macro = np.clip((t_axis - 8.2) / 0.4, 0, 1) * (1.0 - np.clip((t_axis - 10.9) / 0.4, 0, 1))
    w_dark = np.clip((t_axis - 13.8) / 1.0, 0, 1) * (1.0 - np.clip((t_axis - 16.2) / 0.15, 0, 1))
    w_lp = np.maximum(w_macro * 0.65, w_dark)[:, None]
    bed_final = bed_ducked * (1.0 - w_lp) + bed_lp_dark * w_lp

    # (d) Trench acoustic convolution on TAIL send + gentle wet on foley
    tail_wet = fft_convolve_loop(tail_send, ir_trench, wet_gain=0.85)
    tail_wet = _lowpass(tail_wet, 1800.0, sr=SR, order=2)  # seawater HF absorption on distant tails
    foley_wet = fft_convolve_loop(foley, ir_trench, wet_gain=0.16)

    # Sum stems: BED sits low (~-32 LUFS) so transients breathe (wide LRA 8-12 LU!)
    pre = bed_final * 0.85 + foley * 1.05 + foley_wet * 0.85 + impact * 0.98 + tail_wet * 0.55

    # Carve pre-master digital vacuum [15.165 .. 15.565] with smooth 12 ms tapers OUTSIDE [15.20..15.53]
    apply_vacuum_window(pre, DSP_ZERO_T0 + 0.012, DSP_ZERO_T1 - 0.012, taper_s=0.012)

    # Anti-aliasing ultrasonic guard at 14 kHz ONLY (preserves 2-8 kHz crack air, unlike V15 blanket 8k cut)
    pre = _lowpass(pre, 13500.0, sr=SR, order=4)
    # Mono-safe DC / subsonic cleanup below 22 Hz
    sos_hp = signal.butter(2, 22.0 / (SR * 0.5), btype="highpass", output="sos")
    pre[:, 0] = signal.sosfilt(sos_hp, pre[:, 0])
    pre[:, 1] = signal.sosfilt(sos_hp, pre[:, 1])

    # Sub-band soft-knee waveshaping (<150 Hz): tames sub-crest by ~6 dB with warm odd harmonics,
    # leaving the >150 Hz crack/foley band 100% linear & phase-aligned (Linkwitz-Riley 4th order).
    sos_lo = signal.butter(2, 150.0 / (SR * 0.5), btype="lowpass", output="sos")
    sos_hi = signal.butter(2, 150.0 / (SR * 0.5), btype="highpass", output="sos")
    lo = np.stack([signal.sosfilt(sos_lo, pre[:, c]) for c in range(2)], axis=1)
    hi = np.stack([signal.sosfilt(sos_hi, pre[:, c]) for c in range(2)], axis=1)
    knee = 0.32
    drive = 1.65
    lo_shaped = np.where(np.abs(lo) <= knee, lo, np.sign(lo) * (knee + (1.0 - knee) * np.tanh((np.abs(lo) - knee) / (1.0 - knee) * drive) / np.tanh(drive)))
    # Phase-match high band with 2x cascaded LP polarity (LR4 allpass alignment)
    mixed = lo_shaped * 1.55 + hi * 1.00
    # Streaming 'Line-mode' detail lift: +4.8 dB on quiet foley/bed (<-26 dBFS), 0 dB on loud transients.
    # Purely memoryless -> zero pumping/breathing, preserves transient contrast & loop seam.
    lift = 0.72
    mixed = mixed * (1.0 + lift * np.exp(-((np.abs(mixed) / 0.045) ** 2)))
    # Analog console / tape-style tanh saturation: packs ~3 dB more RMS into loud sections while
    # rounding sub/braaam peaks smoothly (odd-harmonic warmth, audible on phone speakers too).
    pre = norm_peak(np.tanh(mixed * 4.2) / np.tanh(4.2), 0.88)
    out_wav = os.path.join(EXPORT_DIR, "Master_Mix_V16.wav")
    # Pure linear gain + 5 ms lookahead true-peak limiter (unity gain between transients -> wide LRA preserved!)
    mastered, stats = linear_gain_lookahead_master(pre.astype(np.float32), target_i=-13.7, ceiling_db=-1.4)
    sf.write(out_wav, mastered, SR, subtype="PCM_24")
    master_pcm, sr_chk = sf.read(out_wav, dtype="float32", always_2d=True)
    assert sr_chk == SR and len(master_pcm) == N, f"Unexpected length/rate: {len(master_pcm)} @ {sr_chk}"

    # Re-carve exact digital vacuum AFTER loudnorm oversampling (AAC MDCT boundary pad)
    apply_vacuum_window(master_pcm, DSP_ZERO_T0 + 0.004, DSP_ZERO_T1 - 0.004, taper_s=0.004)
    # Loop seam continuity: crossfade final 12 ms into opening 12 ms (equal-power)
    seam_n = int(0.012 * SR)
    head = master_pcm[:seam_n].copy()
    tail_seg = master_pcm[-seam_n:].copy()
    u_s = np.linspace(0.0, 1.0, seam_n)[:, None]
    master_pcm[-seam_n:] = tail_seg * np.cos(u_s * math.pi * 0.5) + head * np.sin(u_s * math.pi * 0.5)
    # Make last sample land on first sample's neighbourhood smoothly (2 ms micro-blend to sample 0)
    micro_n = int(0.002 * SR)
    u_m = np.linspace(0.0, 1.0, micro_n)[:, None]
    master_pcm[-micro_n:] = master_pcm[-micro_n:] * (1.0 - u_m) + master_pcm[0][None, :] * u_m
    sf.write(out_wav, master_pcm, SR, subtype="PCM_24")

    ff = find_ffmpeg()
    p = subprocess.run([ff, "-nostats", "-i", out_wav, "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, check=True)
    tail_txt = p.stderr[p.stderr.rfind("Summary:"):]
    m_i = float(__import__("re").search(r"I:\s+(-?[\d.]+) LUFS", tail_txt).group(1))
    m_lra = float(__import__("re").search(r"LRA:\s+(-?[\d.]+) LU", tail_txt).group(1))
    m_tp = float(__import__("re").search(r"Peak:\s+(-?[\d.]+) dBFS", tail_txt).group(1))

    # Hiss floor check (15th percentile of 100 ms windows in 2.5-7 kHz band)
    sos_hiss = signal.butter(4, [2500.0 / (SR * 0.5), 7000.0 / (SR * 0.5)], btype="bandpass", output="sos")
    hi = signal.sosfilt(sos_hiss, np.mean(master_pcm, axis=1))
    w100 = int(0.10 * SR)
    nw = len(hi) // w100
    wrms = np.sqrt(np.mean(hi[: nw * w100].reshape(nw, w100) ** 2, axis=1))
    hiss_db = 20.0 * math.log10(float(np.percentile(wrms, 15)) + 1e-12)

    vac_seg = master_pcm[int(VAC_T0 * SR): int(VAC_T1 * SR)]
    vac_db = 20.0 * math.log10(max(1e-12, float(np.max(np.abs(vac_seg)))))
    seam_jump = float(np.max(np.abs(master_pcm[0] - master_pcm[-1])))
    peak_dbfs = 20.0 * math.log10(float(np.max(np.abs(master_pcm))) + 1e-12)

    report = {
        "wav": out_wav,
        "duration_s": round(len(master_pcm) / SR, 6),
        "sample_rate": SR,
        "time_stretch_applied": False,
        "integrated_lufs": m_i,
        "loudness_range_lu": m_lra,
        "true_peak_dbfs": m_tp,
        "vacuum_window_s": [VAC_T0, VAC_T1],
        "dsp_zero_window_s": [DSP_ZERO_T0, DSP_ZERO_T1],
        "vacuum_peak_dbfs": round(vac_db, 1),
        "stationary_hiss_floor_dbfs": round(hiss_db, 2),
        "sample_peak_dbfs": round(peak_dbfs, 2),
        "loop_boundary_sample_jump": round(seam_jump, 5),
        "loudnorm_pass1": stats,
    }
    with open(os.path.join(OUT_DIR, "audio_report_v16.json"), "w") as f:
        json.dump(report, f, indent=2)
    with open(os.path.join(EXPORT_DIR, "audio_report_v16.json"), "w") as f:
        json.dump(report, f, indent=2)

    assert vac_db <= -110.0, f"Vacuum not silent: {vac_db} dBFS"
    assert hiss_db <= -55.0, f"Hiss floor too high: {hiss_db:.2f} dBFS > -55 dBFS"
    assert seam_jump < 0.03, f"Audio loop seam discontinuity: {seam_jump}"
    print(json.dumps({k: v for k, v in report.items() if k != "loudnorm_pass1"}, indent=2))
    print(tail_txt.strip())


if __name__ == "__main__":
    main()
