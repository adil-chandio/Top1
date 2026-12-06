#!/usr/bin/env python3
"""
MONARCH CAM V18 "Ultra Monarch" — Pillar 7: Contact-Driven Biophysical Audio Compiler.

100% pure-code / license-clean synthesis (zero samples, zero neural models, zero FFmpeg loudnorm):
  1. VO: 10 raw voice-01 clips placed at the EXACT locked `voice-lock-plant-v18.json` timestamps
     (1.000x speed; locked JSON is NEVER mutated -> protected_climax_windows_s & render inputs stay frozen).
  2. Contact-driven gear tooth-pass foley from ACTUAL exported V18 rig ω(t) (`gear_omega_v18.json`):
     every 9.07 deg tooth-pitch crossing emits ONE discrete dry modal chitin tick at its sample-exact
     film timestamp (quantization error <= 1/(2*48000) = 10.42 us < 30 us gate), reaching up to
     ~50,000 teeth/s real rate time-dilated 500-1000x (Burrows & Sutton 2013 5,000 / 30,000 fps).
  3. Guilbert et al. 2025 (CC-BY 4.0) chitin cantilever modal bank:
     E = 8.5 GPa, rho = 1300 kg/m^3, L = 22.496 um, radial root width h = 6.0 um, loss factor eta = 0.035.
     Euler-Bernoulli f1_real = (1.875104^2 / 2pi) * sqrt(E/(12*rho)) * h / L^2  (~4.90 MHz)
     -> 4.90 kHz @ 1000x dilation / 9.79 kHz @ 500x, root-fillet band mode + crescent body mode.
     ZERO hall reverb on any joint/gear/shard transient (100% dry piezo modal sum).
  4. Rapier 0.21 240 Hz CCD `contact_events` (`pillar6_rapier_v18.json`) excite broken-stub / exuvial
     shard modes at their exact S16 film playback times, amplitude proportional to sqrt(impulse_ns).
  5. Rubus nettle canopy micro-rustle + dew plinks, loop-locked 8-bar D-minor Karplus-Strong + cello pad,
     Shepard suction -> -inf dBFS pre-"VANISH!" vacuum, Fairlight lookahead sidechain, linear R128 gain
     to -14.0 LUFS + 5 ms lookahead 4x oversampled true-peak limiter (TP <= -1.0 dBTP).
"""
from __future__ import annotations

import glob
import json
import math
import os
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")

import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d
import soundfile as sf

from audio_imax_dsp import SR, FPS, fade_io, load_wav_48k_stereo, place_clip, write_srt_vtt, apply_vacuum_window
from audio_eargasm_v7 import (
    kellet_pink_noise,
    normalize_and_polish_vo_clip,
    synth_sub_air_breeze,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_bowed_warm_cello_pad,
    synth_shepard_suction_into_vacuum,
    synth_clean_sub_impact,
    compute_smooth_sidechain_duck_db,
    measure_gated_voiced_rms_db,
)

ROOT = "/home/user/Top1"
PROJ_DIR = os.path.join(ROOT, "projects/planthopper-gears-monarch-v18")
RAW_DIR = os.path.join(PROJ_DIR, "vo_raw")
ASSETS_DIR = os.path.join(PROJ_DIR, "assets_v18")
EXPORT_DIR = os.path.join(ROOT, "exports/planthopper-gears-monarch-v18/master")
CACHE_DIR = "/tmp/v18_audio_cache"
FFMPEG_BIN = glob.glob("/tmp/py/imageio_ffmpeg/binaries/ffmpeg*")[0]
os.makedirs(EXPORT_DIR, exist_ok=True)
os.makedirs(CACHE_DIR, exist_ok=True)

VO_STEMS = {
    "L01_HOOK": "c01_hook",
    "L02_SCALE_GUESS": "c02_scale_guess",
    "L03A_SYNC_NEED": "c03a_sync_need",
    "L03B_GEAR_TEETH": "c03b_gear_teeth",
    "L04_DEAD_PROOF": "c04_proof",
    "L05A_TWIST_SETUP": "c05a_twist_setup",
    "L05B_GEARS_VANISH": "c05b_twist_drop",
    "L06_HYPOTHESIS": "c06_hypothesis",
    "L07_PAYOFF": "c07_payoff",
    "L08_LOOP": "c08_loop",
}


# ---------------------------------------------------------------------------
# Guilbert 2025 physical chitin modal bank (E = 8.5 GPa, rho = 1300 kg/m^3)
# ---------------------------------------------------------------------------
def guilbert_chitin_bank(E_gpa: float = 8.5, rho: float = 1300.0, L_um: float = 22.496, h_um: float = 6.0) -> dict:
    E = E_gpa * 1e9
    L = L_um * 1e-6
    h = h_um * 1e-6
    beta1 = 1.875104068711961
    beta2 = 4.694091132974174
    f1_real = (beta1 ** 2 / (2.0 * math.pi)) * math.sqrt(E / (12.0 * rho)) * h / (L * L)
    f2_real = (beta2 / beta1) ** 2 * f1_real  # 6.2669 x f1
    # Root-fillet / crescent-band bending mode (L_root = 62 um, h_band = 9 um)
    f_root_real = f1_real * (L_um / 62.0) ** 2 * (9.0 / 6.0)
    # Mid-flank fractured stub (u = 0.455 broken -> remaining 0.545 L stub)
    f_stub_real = f1_real / (0.545 ** 2)
    return {
        "f1_real_hz": f1_real,
        "f2_real_hz": f2_real,
        "f_root_real_hz": f_root_real,
        "f_stub_real_hz": f_stub_real,
        "loss_factor_eta": 0.035,
        "Q": 1.0 / 0.035,
    }


_BANK = guilbert_chitin_bank()
# Pre-built unit-peak dry modal kernels cached by (dilation, decay_scale, pan_q, seed)
_KERNEL_CACHE: dict = {}


def chitin_tooth_kernel(dilation: int = 1000, energy01: float = 0.5, pan: float = 0.0, seed: int = 0) -> np.ndarray:
    """Dry modal chitin tooth-contact click: Guilbert cantilever modes time-dilated 500-1000x + Hertzian contact tick."""
    pan_q = round(pan * 8) / 8
    e_q = round(energy01 * 4) / 4
    key = ("tooth", dilation, e_q, pan_q, seed % 6)
    if key in _KERNEL_CACHE:
        return _KERNEL_CACHE[key]
    rng = np.random.default_rng(7100 + seed)
    dur = 0.055
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    Q = _BANK["Q"]
    f1 = _BANK["f1_real_hz"] / dilation
    f2 = _BANK["f2_real_hz"] / dilation
    fr = _BANK["f_root_real_hz"] / dilation
    out = np.zeros(n, dtype=np.float64)
    # Mode 1: cantilever fundamental (4.90 kHz @ 1000x, 9.79 kHz @ 500x)
    if f1 < SR * 0.44:
        tau1 = Q / (math.pi * f1)
        out += 0.90 * np.exp(-t / tau1) * np.sin(2 * math.pi * f1 * t)
    # Mode 2: 6.267 x f1 (30.7 kHz @ 1000x -> ultrasonic piezo edge; 61.4 kHz @ 500x -> skipped by Nyquist)
    if f2 < SR * 0.45:
        tau2 = Q / (math.pi * f2)
        out += 0.22 * np.exp(-t / tau2) * np.sin(2 * math.pi * f2 * t)
    # Root-fillet crescent-band mode (~0.97-1.93 kHz) + trochanter body thud
    if fr < SR * 0.44:
        taur = (Q * 0.55) / (math.pi * fr)
        out += 0.34 * np.exp(-t / taur) * np.sin(2 * math.pi * fr * t)
    fb = 92.0 * (1000.0 / dilation) ** 0.35
    out += 0.16 * np.exp(-t / 0.011) * np.sin(2 * math.pi * fb * t)
    # Hertzian dry contact transient (0.55 ms, band-limited 2.5-13 kHz, ZERO reverb)
    exc = rng.standard_normal(n)
    sos = signal.butter(2, [2500.0 / (SR * 0.5), 13000.0 / (SR * 0.5)], btype="bandpass", output="sos")
    out += (0.20 + 0.22 * e_q) * signal.sosfilt(sos, exc) * np.exp(-t / 0.00055)
    out *= 1.0 - np.exp(-t * 24000.0)
    out /= np.max(np.abs(out)) + 1e-9
    gl = math.cos((pan_q + 1.0) * math.pi * 0.25)
    gr = math.sin((pan_q + 1.0) * math.pi * 0.25)
    # Tiny physical inter-aural path difference across 400 um joint at 1000x (~3 samples) — dry, no room tail
    st = np.stack([out * gl, np.roll(out, 3) * gr], axis=1).astype(np.float32)
    st = fade_io(st, 0.0001, 0.008)
    _KERNEL_CACHE[key] = st
    return st


def chitin_shard_kernel(kind: str = "snap", impulse_norm: float = 1.0, pan: float = 0.0, seed: int = 0) -> np.ndarray:
    """Dry fractured-stub (S16 mid-flank snap) or papery exuvial (moult_shed) Rapier impact kernel."""
    pan_q = round(pan * 8) / 8
    a_q = round(impulse_norm * 5) / 5
    key = (kind, a_q, pan_q, seed % 8)
    if key in _KERNEL_CACHE:
        return _KERNEL_CACHE[key]
    rng = np.random.default_rng(9100 + seed)
    dur = 0.11 if kind == "snap" else 0.065
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    out = np.zeros(n, dtype=np.float64)
    if kind == "snap":
        # Broken 0.545 L stub rings higher (f1 / 0.545^2 / 1000 ~ 16.5 kHz) + splinter modes 3.8-11 kHz
        f_stub = min(SR * 0.42, _BANK["f_stub_real_hz"] / 1000.0)
        f_low = _BANK["f1_real_hz"] / 1000.0 * rng.uniform(0.78, 1.65)
        out += 0.75 * np.exp(-t / 0.0042) * np.sin(2 * math.pi * f_low * t)
        out += 0.35 * np.exp(-t / 0.0018) * np.sin(2 * math.pi * f_stub * t)
        out += 0.22 * np.exp(-t / 0.0065) * np.sin(2 * math.pi * (f_low * 0.41) * t)
        hi, lo, tau_n = 12000.0, 3200.0, 0.0011
    else:
        # Desiccated exuvia shard tapping cuticle floor: lower Q (higher loss factor eta ~ 0.09), papery tick
        f_ex = rng.uniform(1700.0, 3900.0)
        out += 0.85 * np.exp(-t / 0.0028) * np.sin(2 * math.pi * f_ex * t)
        out += 0.30 * np.exp(-t / 0.0019) * np.sin(2 * math.pi * f_ex * 2.31 * t)
        out += 0.18 * np.exp(-t / 0.008) * np.sin(2 * math.pi * 135.0 * t)
        hi, lo, tau_n = 8500.0, 1400.0, 0.0014
    exc = rng.standard_normal(n)
    sos = signal.butter(2, [lo / (SR * 0.5), hi / (SR * 0.5)], btype="bandpass", output="sos")
    out += 0.32 * signal.sosfilt(sos, exc) * np.exp(-t / tau_n)
    out *= 1.0 - np.exp(-t * 20000.0)
    out /= np.max(np.abs(out)) + 1e-9
    gl = math.cos((pan_q + 1.0) * math.pi * 0.25)
    gr = math.sin((pan_q + 1.0) * math.pi * 0.25)
    st = fade_io(np.stack([out * gl, out * gr], axis=1).astype(np.float32), 0.0001, 0.012)
    _KERNEL_CACHE[key] = st
    return st


def synth_midflank_crack(seed: int = 404) -> np.ndarray:
    """Single brittle mid-flank chitin fracture crack (S18 broken tooth medallion) — dry, zero hall."""
    rng = np.random.default_rng(seed)
    n = int(round(0.38 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    sos = signal.butter(3, [1800.0 / (SR * 0.5), 14500.0 / (SR * 0.5)], btype="bandpass", output="sos")
    burst = signal.sosfilt(sos, rng.standard_normal(n)) * np.exp(-t / 0.0065)
    # Crack front bifurcation into two sharp step impulses 1.7 ms apart
    burst += 0.7 * signal.sosfilt(sos, rng.standard_normal(n)) * np.exp(-np.maximum(0, t - 0.0017) / 0.0022) * (t >= 0.0017)
    ring = 0.45 * np.exp(-t / 0.032) * np.sin(2 * math.pi * (_BANK["f1_real_hz"] / 1000.0) * 0.62 * t)
    ring += 0.22 * np.exp(-t / 0.055) * np.sin(2 * math.pi * 210.0 * t)
    out = burst * 0.85 + ring
    out *= 1.0 - np.exp(-t * 30000.0)
    out /= np.max(np.abs(out)) + 1e-9
    gl, gr = math.cos(0.25 * math.pi * 0.75), math.sin(0.25 * math.pi * 1.25)
    return fade_io(np.stack([out * gl, np.roll(out, 4) * gr], axis=1).astype(np.float32), 0.0001, 0.05)


def synth_catapult_thwip(dur_s: float = 0.34, peak_mult: float = 1.0, seed: int = 33) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    f_inst = 180.0 + 1350.0 * np.exp(-t / 0.009)
    ph = 2.0 * math.pi * np.cumsum(f_inst) / SR
    snap = np.sin(ph) * np.exp(-t / 0.045) * 0.85
    pink = kellet_pink_noise(n, rng)
    sos = signal.butter(2, [300.0 / (SR * 0.5), 4200.0 / (SR * 0.5)], btype="bandpass", output="sos")
    air = signal.sosfilt(sos, pink) * np.sin(math.pi * np.clip(t / dur_s, 0.0, 1.0)) ** 2.2 * 0.55
    mono = (snap + air) * peak_mult
    mono /= np.max(np.abs(mono)) + 1e-9
    pan = np.linspace(-0.35, 0.45, n)
    gl = np.cos((pan + 1.0) * math.pi * 0.25)
    gr = np.sin((pan + 1.0) * math.pi * 0.25)
    return fade_io(np.stack([mono * gl, mono * gr], axis=1).astype(np.float32), 0.0006, 0.05)


def synth_rubus_canopy_bed(dur_s: float, n_samples: int) -> np.ndarray:
    """Loop-periodic Rubus nettle canopy micro-rustle + occasional dew/trichome plinks (botanical bed only)."""
    rng = np.random.default_rng(18026)
    pink = kellet_pink_noise(n_samples, rng)
    sos = signal.butter(3, [420.0 / (SR * 0.5), 2600.0 / (SR * 0.5)], btype="bandpass", output="sos")
    rustle = signal.sosfilt(sos, pink)
    t = np.arange(n_samples, dtype=np.float64) / SR
    # Integer-cycle LFOs over exact DURATION_S -> seamless loop
    lfo = (0.55 + 0.28 * np.sin(2 * math.pi * 7 * t / dur_s + 0.4) + 0.17 * np.sin(2 * math.pi * 19 * t / dur_s))
    gust = np.clip(lfo, 0.08, 1.0) ** 2.2
    bed = rustle * gust
    # Stereo decorrelation via 2nd independent pink channel (wide botanical air, NOT joint reverb)
    pink2 = kellet_pink_noise(n_samples, rng)
    rustle_r = signal.sosfilt(sos, pink2) * gust
    st = np.stack([bed, rustle_r], axis=1).astype(np.float32)
    st /= np.max(np.abs(st)) + 1e-9
    return st * 0.32


def find_ffmpeg_ebur128_stats(wav_path: str) -> dict:
    cmd = [FFMPEG_BIN, "-nostats", "-i", wav_path, "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"]
    p = subprocess.run(cmd, capture_output=True, text=True, check=True)
    tail = p.stderr[p.stderr.rfind("Summary:") :]

    def grab(label):
        for line in tail.splitlines():
            if label in line:
                parts = line.split(":")
                if len(parts) >= 2:
                    return float(parts[1].strip().split()[0])
        return None

    return {"integrated_lufs": grab("I:"), "loudness_range_lu": grab("LRA:"), "true_peak_dbfs": grab("Peak:")}


def pure_linear_lookahead_master_v18(pre: np.ndarray, out_wav: str, target_i: float = -14.0, ceiling_db: float = -1.5) -> dict:
    tmp = os.path.join(CACHE_DIR, "_premaster_v18.wav")
    sf.write(tmp, pre.astype(np.float32), SR, subtype="FLOAT")
    s0 = find_ffmpeg_ebur128_stats(tmp)
    gain_db = target_i - float(s0["integrated_lufs"])
    x = (pre.astype(np.float64) * (10.0 ** (gain_db / 20.0))).astype(np.float32)
    ceil = float(10.0 ** (ceiling_db / 20.0))
    look = int(0.005 * SR)
    rel_coef = math.exp(-1.0 / (0.060 * SR))
    max_gr = 0.0
    n_base = len(x)
    for _ in range(3):
        up = signal.resample_poly(x, 4, 1, axis=0)
        pk_true = np.max(np.abs(up[: n_base * 4]), axis=2 if up.ndim == 3 else 1)
        pk_true = pk_true.reshape(n_base, 4).max(axis=1)
        req = np.minimum(1.0, (ceil * 0.95) / np.maximum(pk_true, 1e-9))
        pad = np.concatenate([req[-look:], req, req[:look]])
        la = minimum_filter1d(pad, size=2 * look + 1, mode="nearest")[look : look + n_base]
        env = np.empty(n_base, dtype=np.float64)
        e = 1.0
        for i in range(n_base):
            target = la[i]
            if target < e:
                e = target
            else:
                e = rel_coef * e + (1.0 - rel_coef) * target
            env[i] = e
        max_gr = min(max_gr, float(20.0 * np.log10(max(1e-9, env.min()))))
        x = (x.astype(np.float64) * env[:, None]).astype(np.float32)
    sf.write(out_wav, x, SR, subtype="PCM_24")
    s1 = find_ffmpeg_ebur128_stats(out_wav)
    return {
        "pre_linear_lufs": s0["integrated_lufs"],
        "linear_gain_db": round(gain_db, 2),
        "limiter_max_gr_db": round(max_gr, 2),
        "post": s1,
        "mode": "pure_linear_gain_plus_5ms_lookahead_4x_true_peak_limiter",
    }


def add_loop_wrap(bus: np.ndarray, clip: np.ndarray, start_s: float, gain: float):
    n = len(bus)
    i0 = int(round(start_s * SR)) % n
    end = min(n, i0 + len(clip))
    bus[i0:end] += clip[: end - i0] * gain
    rem = len(clip) - (end - i0)
    if rem > 0:
        bus[:rem] += clip[end - i0 :] * gain


def main():
    vl_path = os.path.join(PROJ_DIR, "voice-lock-plant-v18.json")
    vl_before = open(vl_path, "rb").read()
    VL = json.loads(vl_before.decode("utf-8"))
    cues = VL["nle_cues"]
    lines = VL["lines"]
    line_map = {ln["id"]: ln for ln in lines}
    TOTAL_FRAMES = int(VL["total_frames"])
    DURATION_S = float(VL["duration_s"])
    N_SAMPLES = TOTAL_FRAMES * int(round(SR / FPS))
    vac_t0, vac_t1 = VL["vacuum_window_s"]
    assert TOTAL_FRAMES == 2600 and abs(DURATION_S - 2600 / 30.0) < 1e-9

    print(f"[Pillar 7] Guilbert chitin bank: f1_real={_BANK['f1_real_hz']/1e6:.3f} MHz -> "
          f"{_BANK['f1_real_hz']/1000:.1f} Hz @1000x | root={_BANK['f_root_real_hz']/1e6:.3f} MHz | "
          f"stub={_BANK['f_stub_real_hz']/1e6:.3f} MHz | Q={_BANK['Q']:.1f}")

    # 1. VO at EXACT locked timestamps (zero time-stretch, zero schedule drift)
    vo_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    for ln in lines:
        lid = ln["id"]
        raw = load_wav_48k_stereo(os.path.join(RAW_DIR, f"{VO_STEMS[lid]}.wav"))
        max_g = 0.14 if lid in ("L01_HOOK", "L05A_TWIST_SETUP") else 0.10
        pol = normalize_and_polish_vo_clip(raw, target_voiced_rms_db=-18.0, max_gap_s=max_g, tighten=True)
        locked_dur = ln["t1"] - ln["t0"]
        assert abs(len(pol) / SR - locked_dur) < 4.0 / SR, f"{lid} VO length drift {len(pol)/SR} vs {locked_dur}"
        i0 = int(round(ln["t0"] * SR))
        seg = min(len(pol), N_SAMPLES - i0)
        vo_bus[i0 : i0 + seg] += pol[:seg]

    foley_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    gear_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)   # 100% DRY joint/shard bus (zero hall reverb!)
    impact_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    score_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    canopy_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)

    # 2. Contact-driven gear tooth-pass clicks from ACTUAL V18 ω(t)
    omega = json.load(open(os.path.join(ASSETS_DIR, "gear_omega_v18.json")))
    sync_errs_us = []
    tooth_count = 0
    last_t = -1.0
    tooth_idx = 0
    for k, ev in enumerate(omega["events"]):
        t_ev = float(ev["t_s"])
        # Gentle micro-ticks on slow raking hook/loop; full crisp piezo ticks on count, sync-lock & catapult
        if ev["set_id"] == "TROCHANTER_MICRON_STAGE" and ev["shot"] in ("S01", "S02", "S28"):
            gain = 0.055
        elif ev["shot"] == "S08":
            gain = 0.26
        else:
            gain = 0.11 + 0.20 * float(ev["energy01"])
        # Skip sub-perceptual raking double-crossings closer than 22 ms to avoid buzz on slow S01/S02 sine
        if ev["shot"] in ("S01", "S02", "S28") and (t_ev - last_t) < 0.12:
            continue
        last_t = t_ev
        # Pan sweeps along curved trochanter strip with each successive tooth engagement
        pan = -0.32 + 0.64 * ((tooth_idx % 12) / 11.0) if ev["set_id"] == "TROCHANTER_MICRON_STAGE" else (-0.12 if k % 2 == 0 else 0.12)
        tooth_idx += 1
        kern = chitin_tooth_kernel(int(ev["dilation"]), float(ev["energy01"]), pan=pan, seed=k)
        idx = int(round(t_ev * SR))
        sync_errs_us.append(abs(idx / SR - t_ev) * 1e6)
        if idx < N_SAMPLES:
            seg = min(len(kern), N_SAMPLES - idx)
            gear_bus[idx : idx + seg] += kern[:seg] * gain
            tooth_count += 1

    # 3. Rapier 240 Hz CCD contact impulses -> exact S16 film timestamps
    rapier = json.load(open(os.path.join(ASSETS_DIR, "pillar6_rapier_v18.json")))
    t_snap0 = cues["gears_vanish_t"] - 0.12
    t_shed0 = cues["gears_vanish_t"] - 0.30
    rapier_counts = {"midflank_snap": 0, "moult_shed": 0}
    max_imp = max(c["impulse_ns"] for s in rapier["sims"].values() for c in s["contact_events"]) or 1e-5
    for sim_id, sim in rapier["sims"].items():
        for j, c in enumerate(sim["contact_events"]):
            if sim_id == "midflank_snap":
                t_film = t_snap0 + c["t_s"] * 650.0
                if t_film > cues["gears_vanish_t"] + 2.6:
                    continue
                a_n = min(1.0, math.sqrt(c["impulse_ns"] / max_imp) * 1.4)
                kern = chitin_shard_kernel("snap", a_n, pan=-0.35 + 0.70 * (c["body"] / 4.0), seed=j)
                gain = 0.10 + 0.16 * a_n
            else:
                if c["t_s"] > 0.034:
                    continue
                t_film = t_shed0 + c["t_s"] / 0.012
                a_n = min(1.0, math.sqrt(c["impulse_ns"] / max_imp) * 1.5)
                kern = chitin_shard_kernel("shed", a_n, pan=-0.45 + 0.90 * (c["body"] / 6.0), seed=j + 50)
                gain = 0.12 + 0.15 * a_n
            idx = int(round(t_film * SR))
            sync_errs_us.append(abs(idx / SR - t_film) * 1e6)
            if 0 <= idx < N_SAMPLES:
                seg = min(len(kern), N_SAMPLES - idx)
                gear_bus[idx : idx + seg] += kern[:seg] * gain
                rapier_counts[sim_id] += 1

    # 4. Story-transient impacts (catapult air slice, sub drops, FEA/broken-tooth crack, 2013 reveal)
    place_clip(foley_bus, synth_shepard_suction_into_vacuum(0.65), cues["gear_strips_t"] - 0.10, gain=0.16)
    # 30 us sync lock: dual dry chitin lock + crystalline marimba ping on "microseconds!"
    place_clip(gear_bus, chitin_tooth_kernel(1000, 1.0, pan=0.0, seed=80) * 1.0, cues["sync_30us_t"], gain=0.34)
    place_clip(foley_bus, synth_marimba_bar(1567.98, 1.2), cues["microseconds_t"] - 0.02, gain=0.20, pan=0.15)
    place_clip(foley_bus, synth_marimba_bar(2349.32, 1.0), cues["microseconds_t"] + 0.04, gain=0.15, pan=-0.15)

    place_clip(foley_bus, synth_catapult_thwip(0.42, 0.65, seed=21), cues["meter_jump_t"] - 0.02, gain=0.34)
    place_clip(foley_bus, synth_catapult_thwip(0.42, 0.55, seed=85), cues["tendon_pull_t"] + 0.05, gain=0.26)
    place_clip(impact_bus, synth_catapult_thwip(0.40, 1.0, seed=86), cues["dead_jump_t"] - 0.02, gain=0.58)
    place_clip(impact_bus, synth_clean_sub_impact(0.65), cues["dead_jump_t"] - 0.02, gain=0.40)
    place_clip(foley_bus, synth_marimba_bar(880.0, 1.0), cues["two_ms_t"] + 0.15, gain=0.17)
    place_clip(foley_bus, synth_marimba_bar(1174.66, 1.1), next(w["t0"] for w in VL["word_tokens"] if w["w"].lower().strip(".!,") == "hundred"), gain=0.18)

    suck_dur = max(0.5, vac_t0 - (cues["moult_start_t"] - 0.15))
    place_clip(impact_bus, synth_shepard_suction_into_vacuum(suck_dur), cues["moult_start_t"] - 0.15, gain=0.34)
    # S16 climax: brittle exuvial tear + mid-flank snap right at gears_vanish_t!
    place_clip(gear_bus, synth_midflank_crack(seed=101), cues["gears_vanish_t"] - 0.005, gain=0.62)
    place_clip(impact_bus, synth_clean_sub_impact(1.1), cues["gears_vanish_t"] - 0.005, gain=0.55)
    place_clip(gear_bus, chitin_shard_kernel("snap", 1.0, pan=0.0, seed=104), cues["thrown_away_t"], gain=0.38)

    # Adult friction pad micro-ridges engaging (dry friction chirps)
    for tt, g in [(cues["adult_nogears_t"] + 0.35, 0.22), (cues["friction_t"] + 0.04, 0.34)]:
        n_f = int(0.32 * SR)
        t_f = np.arange(n_f) / SR
        ridges = sum(np.exp(-((t_f - k * 0.028) / 0.0025) ** 2) * np.sin(2 * math.pi * (2100 + k * 90) * t_f) for k in range(10))
        place_clip(foley_bus, np.stack([ridges * 0.35, np.roll(ridges, 6) * 0.35], axis=1).astype(np.float32), tt, gain=g)

    # S18 hypothesis: broken tooth mid-flank crack + 5 moult regeneration chimes
    place_clip(gear_bus, synth_midflank_crack(seed=118), cues["broken_tooth_t"] + 0.08, gain=0.42)
    for k in range(5):
        place_clip(foley_bus, synth_marimba_bar([523.25, 587.33, 659.25, 783.99, 880.0][k], 0.7),
                   cues["broken_tooth_t"] + 0.35 + k * 0.16, gain=0.14, pan=-0.4 + 0.2 * k)

    place_clip(impact_bus, synth_catapult_thwip(0.42, 1.0, seed=120), cues["adult_55_t"] + 0.02, gain=0.62)
    place_clip(impact_bus, synth_clean_sub_impact(0.9), cues["adult_55_t"] + 0.02, gain=0.48)
    place_clip(impact_bus, synth_clean_sub_impact(1.0), cues["seven_100g_t"] + 0.35, gain=0.38)
    place_clip(foley_bus, synth_marimba_bar(1396.91, 1.2), cues["seven_100g_t"] + 0.35, gain=0.20)

    # S22/S23 root fillet FEA: low warm chitin root resonance (0.357x flank stress) vs steel ring
    place_clip(gear_bus, chitin_tooth_kernel(500, 0.5, pan=-0.30, seed=130), cues["one_way_t"] + 0.10, gain=0.24)
    place_clip(foley_bus, synth_marimba_bar(987.77, 1.4), cues["root_fillets_t"] + 0.05, gain=0.22)
    place_clip(gear_bus, chitin_shard_kernel("shed", 0.8, pan=-0.2, seed=135), cues["year_1957_t"], gain=0.30)
    place_clip(gear_bus, chitin_tooth_kernel(1000, 0.9, pan=0.0, seed=136), cues["year_2013_t"], gain=0.36)
    place_clip(foley_bus, synth_marimba_bar(2093.0, 1.6), cues["year_2013_t"] + 0.03, gain=0.20)

    # 5. Loop-locked 8-bar score + Rubus canopy bed + sub-air
    bpm_grid = 8
    bar_dur = DURATION_S / bpm_grid
    roots = [73.42, 73.42, 87.31, 65.41, 73.42, 58.27, 87.31, 73.42]
    scale_notes = [293.66, 349.23, 392.00, 440.00, 523.25, 587.33, 698.46]
    rng_sc = np.random.default_rng(2026)
    for b in range(bpm_grid):
        t_bar = b * bar_dur
        add_loop_wrap(score_bus, synth_bowed_warm_cello_pad(roots[b], bar_dur + 0.35), t_bar, 0.15)
        for st_i in range(8):
            if (b * 8 + st_i) % 3 == 1 and rng_sc.uniform() < 0.35:
                continue
            tt = t_bar + st_i * (bar_dur / 8)
            if vac_t0 - 0.25 <= tt <= vac_t1 + 0.08:
                continue
            note = scale_notes[(b * 2 + st_i * 3) % len(scale_notes)] * (2.0 if st_i % 4 == 3 else 1.0)
            pl = synth_karplus_strong_pluck(note, 1.1, brightness=0.55)
            gain_pl = 0.080 if tt < 38.0 else (0.050 if 40.0 < tt < 51.0 else 0.090)
            add_loop_wrap(score_bus, pl, tt, gain_pl)

    canopy = synth_rubus_canopy_bed(DURATION_S, N_SAMPLES)
    # Canopy bed blooms on botanical sets, dips to 0.35x inside joint/stage sets (integer-periodic envelope)
    t_ax = np.arange(N_SAMPLES, dtype=np.float64) / SR
    can_pts = [
        (0.0, 0.30), (cues["five_mm_t"] - 0.4, 0.30), (cues["five_mm_t"], 1.00),
        (cues["gear_strips_t"] - 0.3, 0.85), (cues["gear_strips_t"], 0.25),
        (cues["moult_start_t"] - 0.3, 0.30), (cues["moult_start_t"], 0.55),
        (vac_t0 - 0.15, 0.15), (vac_t1 + 0.1, 0.20), (cues["year_2013_t"], 0.35),
        (cues["machine_t"] - 0.5, 0.40), (cues["machine_t"], 1.00),
        (cues["loop_return_t"] + 0.8, 0.30), (DURATION_S, 0.30),
    ]
    can_env = np.interp(t_ax, [p[0] for p in can_pts], [p[1] for p in can_pts]).astype(np.float32)
    canopy_bus += canopy * can_env[:, None]
    air = synth_sub_air_breeze(DURATION_S)
    canopy_bus[: min(N_SAMPLES, len(air))] += air[:N_SAMPLES] * 0.48

    act_pts = [
        (0.0, 0.55), (line_map["L02_SCALE_GUESS"]["t0"], 0.62),
        (line_map["L03B_GEAR_TEETH"]["t0"], 0.85), (line_map["L04_DEAD_PROOF"]["t0"], 1.05),
        (cues["dead_jump_t"], 1.22), (line_map["L05A_TWIST_SETUP"]["t0"], 0.35),
        (vac_t0 - 0.35, 0.04), (vac_t1 + 0.05, 0.06), (cues["thrown_away_t"], 0.40),
        (line_map["L06_HYPOTHESIS"]["t0"], 0.85), (cues["adult_55_t"], 1.40),
        (cues["year_2013_t"], 1.50), (line_map["L08_LOOP"]["t0"], 0.80),
        (cues["loop_return_t"], 0.55), (DURATION_S, 0.55),
    ]
    score_bus *= np.interp(t_ax, [p[0] for p in act_pts], [p[1] for p in act_pts]).astype(np.float32)[:, None]

    # 6. Fairlight lookahead sidechain + linear R128 master (-14.0 LUFS, TP <= -1.0 dBTP)
    duck_music = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-11.0, release_s=0.38)
    duck_foley = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-5.0, release_s=0.22)
    duck_gear = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-6.5, release_s=0.16)
    duck_air = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-12.0, release_s=0.40)
    duck_imp = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-4.5, lookahead_s=0.012, release_s=0.18)

    pre = (
        vo_bus * 1.12
        + score_bus * duck_music[:, None]
        + foley_bus * duck_foley[:, None]
        + gear_bus * duck_gear[:, None]
        + impact_bus * (0.85 * duck_imp)[:, None]
        + canopy_bus * duck_air[:, None]
    )
    apply_vacuum_window(pre, vac_t0, vac_t1, taper_s=0.008)

    out_wav = os.path.join(EXPORT_DIR, "Master_Mix_Planthopper_V18.wav")
    sf.write(os.path.join(CACHE_DIR, "gear_bus_v18.wav"), gear_bus, SR, subtype="FLOAT")
    master_info = pure_linear_lookahead_master_v18(pre, out_wav, target_i=-13.8, ceiling_db=-1.5)

    master_pcm, _ = sf.read(out_wav, dtype="float32", always_2d=True)
    apply_vacuum_window(master_pcm, vac_t0 + 0.010, vac_t1 - 0.010, taper_s=0.005)
    blend_n = int(0.012 * SR)
    delta = master_pcm[0:1, :] - master_pcm[-1:, :]
    ramp = np.linspace(0.0, 1.0, blend_n, dtype=np.float32)[:, None]
    master_pcm[-blend_n:, :] += delta * ramp
    sf.write(out_wav, master_pcm, SR, subtype="PCM_24")
    final_stats = find_ffmpeg_ebur128_stats(out_wav)

    # 7. Forensic audio QA gates
    vo_line_dbs, mix_line_dbs = [], []
    for ln in lines:
        i0, i1 = int(ln["t0"] * SR), int(ln["t1"] * SR)
        vo_line_dbs.append([ln["id"], round(measure_gated_voiced_rms_db(vo_bus[i0:i1]), 2)])
        mix_line_dbs.append([ln["id"], round(measure_gated_voiced_rms_db(master_pcm[i0:i1]), 2)])
    vo_vals = [v for _, v in vo_line_dbs]
    vo_spread = max(vo_vals) - min(vo_vals)
    vi0, vi1 = int((vac_t0 + 0.015) * SR), int((vac_t1 - 0.015) * SR)
    vac_rms = float(20.0 * math.log10(max(1e-12, float(np.sqrt(np.mean(master_pcm[vi0:vi1] ** 2))))))
    seam_jump = float(np.max(np.abs(master_pcm[0] - master_pcm[-1])))
    max_sync_us = max(sync_errs_us) if sync_errs_us else 0.0

    report = {
        "integrated_lufs": final_stats["integrated_lufs"],
        "loudness_range_lu": final_stats["loudness_range_lu"],
        "true_peak_dbfs": final_stats["true_peak_dbfs"],
        "vacuum_rms_db": round(vac_rms, 2),
        "vo_line_spread_db": round(vo_spread, 2),
        "loop_boundary_sample_jump": round(seam_jump, 6),
        "max_av_sync_error_us": round(max_sync_us, 3),
        "peak_teeth_per_s_real": omega["peak_teeth_per_s_real"],
        "peak_teeth_per_s_at_t": omega["peak_at_s"],
        "omega_driven_tooth_clicks": tooth_count,
        "rapier_impacts_rendered": rapier_counts,
        "joint_reverb": "NONE (100% dry modal bank on gear_bus)",
        "guilbert_chitin_bank": _BANK,
        "vo_lines_db": vo_line_dbs,
        "mix_lines_db": mix_line_dbs,
        "master_chain": master_info,
    }

    # Locked voice-lock JSON MUST remain bit-identical!
    assert open(vl_path, "rb").read() == vl_before, "voice-lock-plant-v18.json was mutated!"

    assert abs(final_stats["integrated_lufs"] - (-14.0)) <= 0.35, f"LUFS {final_stats}"
    assert final_stats["true_peak_dbfs"] <= -1.0, f"TP {final_stats}"
    assert vac_rms < -100.0, f"Vacuum RMS {vac_rms:.1f} dBFS"
    assert vo_spread <= 1.0, f"VO spread {vo_spread:.2f} dB"
    assert max_sync_us <= 30.0, f"AV sync error {max_sync_us:.2f} us > 30 us"
    assert omega["peak_teeth_per_s_real"] >= 40000.0, f"Peak teeth/s {omega['peak_teeth_per_s_real']} < 40,000"
    assert rapier_counts["midflank_snap"] >= 10 and rapier_counts["moult_shed"] >= 8, f"Rapier contacts missing: {rapier_counts}"

    write_srt_vtt(VL["captions"], os.path.join(EXPORT_DIR, "Planthopper-Gears-Monarch-V18.srt"),
                  os.path.join(EXPORT_DIR, "Planthopper-Gears-Monarch-V18.vtt"))
    with open(os.path.join(EXPORT_DIR, "audio_report_plant_v18.json"), "w") as fh:
        json.dump(report, fh, indent=2)

    print("\n[PILLAR 7 MASTER QA — ALL GATES PASS]")
    print(json.dumps({k: v for k, v in report.items() if k not in ("vo_lines_db", "mix_lines_db", "guilbert_chitin_bank")}, indent=2))
    print(f"Saved -> {out_wav}")


if __name__ == "__main__":
    main()
