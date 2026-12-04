#!/usr/bin/env python3
"""
ABYSSAL APEX V15 — 30.0s Pure-Python Physical Underwater Sound-Design & Loop-Locked Score
==========================================================================================
Zero samples, zero time-stretch (`time_stretch_applied = False`), 100% NumPy/SciPy DSP
built on Monarch V6/V7/V12/V14 acoustic primitives:
  - Periodic integer-cycle hadal pressure bed + hydrothermal vent rumble (30s -> 0s seamless)
  - Kronos-7 58 Hz ducted-propeller cavitation hum + Poisson Minnaert bubble stream
  - 4.60s hex-rift temporal dilation: reverse suction + violet arc crackle + D1 sub bloom
  - 7.40s Anomalocaris 13-lobe metachronal propulsion swishes (binaural L->R tracking)
  - 10.20s Opabinia macro proboscis pinch: wet chitin squelch + precision claw click
  - 12.40s & 13.40s sonar decoy pings with physical 1500 m/s trench wall slapbacks
  - Exact 330 ms digital vacuum [16.10 .. 16.43 s] (padded zeros 16.06..16.47 for AAC MDCT)
  - 16.60s 36.71 Hz (D1) Dunkleosteus sub-braaam + 8.8 m water-displacement lunge
  - 20.90s guillotine bone-blade slam: 8 ms cavitation collapse + modal bone crunch + sub drop
  - 22.15s secondary crush + dying cyan buoy warble; 29.15s rift seal implosion -> loop
Printmaster: two-pass linear EBU R128 -14.2 LUFS / -1.5 dBTP (pre-AAC limiter at mux).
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
import soundfile as sf

from audio_imax_dsp import SR, fade_io, apply_vacuum_window, master_ebu_r128_linear, find_ffmpeg
from audio_eargasm_v7 import (
    kellet_pink_noise,
    synth_clean_sub_impact,
    synth_bowed_warm_cello_pad,
)
from audio_spatial_v12 import binaural_place_3d_clip, synth_velvet_rir
from audio_singularity_v14 import (
    crisp_mechanical_ratchet_click,
    cinematic_sub_braam_horn,
    reverse_suction_vacuum_drop,
    hyper_speed_ramp_whoosh,
    visceral_wet_squelch,
    _bandpass,
    _lowpass,
)

DUR_S = 30.0
N = int(round(DUR_S * SR))
VAC_T0, VAC_T1 = 16.10, 16.43
# AAC MDCT 1024-sample (21.33 ms) safety pad around QA vacuum window [16.10 .. 16.43]
DSP_ZERO_T0, DSP_ZERO_T1 = 16.055, 16.475

OUT_DIR = "/tmp/abyssal/audio"
os.makedirs(OUT_DIR, exist_ok=True)
EXPORT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../exports/abyssal-apex-v15"))
os.makedirs(EXPORT_DIR, exist_ok=True)


def place_stereo(bus: np.ndarray, clip: np.ndarray, t0: float, gain: float = 1.0):
    if clip.ndim == 1:
        clip = np.stack([clip, clip], axis=1)
    i0 = int(round(t0 * SR))
    if i0 >= len(bus):
        return
    if i0 < 0:
        clip = clip[-i0:]
        i0 = 0
    m = min(len(clip), len(bus) - i0)
    if m > 0:
        bus[i0 : i0 + m] += clip[:m] * gain


def fft_convolve_stereo(dry: np.ndarray, ir: np.ndarray) -> np.ndarray:
    out = np.zeros_like(dry, dtype=np.float64)
    for ch in range(2):
        wet = signal.fftconvolve(dry[:, ch], ir[:, ch], mode="full")[: len(dry)]
        out[:, ch] = wet
    return out


def loop_wrap_crossfade(raw: np.ndarray, xf_s: float = 1.5) -> np.ndarray:
    """Equal-power circular crossfade of last xf_s into first xf_s -> bit-smooth 30s->0s wrap."""
    L = int(round(xf_s * SR))
    out = raw[:N].copy()
    u = np.linspace(0.0, 1.0, L, dtype=np.float64)
    w_out = np.cos(u * 0.5 * math.pi)
    w_in = np.sin(u * 0.5 * math.pi)
    if out.ndim == 1:
        out[N - L :] = raw[N - L : N] * w_out + raw[:L] * w_in
    else:
        out[N - L :, :] = raw[N - L : N, :] * w_out[:, None] + raw[:L, :] * w_in[:, None]
    return out


def synth_hadal_bed(rng: np.random.Generator) -> np.ndarray:
    """Loop-locked deep hadal pressure rumble + distant hydrothermal sulfide roar + integer-cycle sub drones."""
    n_raw = N + int(2.0 * SR)
    t = np.arange(n_raw, dtype=np.float64) / SR
    pink_l = kellet_pink_noise(n_raw, np.random.default_rng(701)).astype(np.float64)
    pink_r = kellet_pink_noise(n_raw, np.random.default_rng(702)).astype(np.float64)
    # Deep oceanic low-pass (< 240 Hz) + sub-bass pressure (< 55 Hz)
    flow_l = _lowpass(pink_l, 210.0, sr=SR, order=3) * 0.55 + _lowpass(pink_l, 48.0, sr=SR, order=3) * 0.9
    flow_r = _lowpass(pink_r, 210.0, sr=SR, order=3) * 0.55 + _lowpass(pink_r, 48.0, sr=SR, order=3) * 0.9
    # Hydrothermal black-smoker mid-low roar slowly breathing (integer LFO cycles over 30s!)
    vent_l = _bandpass(pink_l, 90.0, 420.0, sr=SR, order=2) * (0.12 + 0.05 * np.sin(2 * np.pi * (3 / DUR_S) * t + 0.4))
    vent_r = _bandpass(pink_r, 90.0, 420.0, sr=SR, order=2) * (0.12 + 0.05 * np.sin(2 * np.pi * (3 / DUR_S) * t + 1.3))
    # Integer-cycle D1/A1 abyssal tonal hum (exact whole cycles in 30.0s -> mathematically seamless!)
    f_d1 = round(36.708 * DUR_S) / DUR_S      # 1101 / 30 = 36.700 Hz
    f_a1 = round(55.000 * DUR_S) / DUR_S      # 1650 / 30 = 55.000 Hz
    f_d2 = round(73.416 * DUR_S) / DUR_S      # 2202 / 30 = 73.400 Hz
    amp_mod = 0.85 + 0.15 * np.sin(2 * np.pi * (2 / DUR_S) * t)
    drone = (
        0.16 * np.sin(2 * np.pi * f_d1 * t)
        + 0.07 * np.sin(2 * np.pi * f_a1 * t + 0.5)
        + 0.035 * np.sin(2 * np.pi * f_d2 * t + 1.1)
    ) * amp_mod
    bed = np.stack([flow_l + vent_l + drone, flow_r + vent_r + drone * 0.98], axis=1)
    bed = loop_wrap_crossfade(bed, xf_s=1.5)
    bed /= np.max(np.abs(bed)) + 1e-9
    return bed.astype(np.float32)


def synth_propeller_hum(dur_s: float = 2.4, f_shaft: float = 58.0, seed: int = 33) -> np.ndarray:
    """Ducted ROV thruster: shaft fundamental + 5-blade passing tone + cavitation flutter noise."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur_s
    env = np.sin(np.pi * np.clip(u, 0.0, 1.0)) ** 1.2
    f_inst = f_shaft * (1.0 + 0.12 * np.sin(np.pi * u))
    ph = 2.0 * np.pi * np.cumsum(f_inst) / SR
    tone = 0.45 * np.sin(ph) + 0.22 * np.sin(2 * ph) + 0.12 * np.sin(5 * ph)
    cav = _bandpass(rng.standard_normal(n), 180.0, 950.0, sr=SR, order=2)
    cav *= 0.18 * (0.6 + 0.4 * np.sin(5 * ph))
    sig = _lowpass((tone + cav) * env, 1400.0, sr=SR, order=3)
    sig /= np.max(np.abs(sig)) + 1e-9
    return fade_io(sig.astype(np.float32), 0.04, 0.10)


def synth_minnaert_stream(dur_s: float = 1.4, n_bubbles: int = 34, seed: int = 55) -> np.ndarray:
    """Poisson Minnaert bubble chirps (rising pitch as entrained bubbles shrink/collapse)."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    out = np.zeros(n, dtype=np.float64)
    times = np.sort(rng.uniform(0.005, dur_s * 0.7, size=n_bubbles))
    for bt in times:
        f0 = rng.uniform(420.0, 1650.0)
        L = int(0.065 * SR)
        tb = np.arange(L) / SR
        f_inst = f0 * (1.0 + 1.8 * tb)
        phb = 2.0 * np.pi * np.cumsum(f_inst) / SR
        bub = np.sin(phb) * np.exp(-tb * 65.0) * rng.uniform(0.05, 0.25)
        i0 = int(bt * SR)
        m = min(L, n - i0)
        out[i0 : i0 + m] += bub[:m]
    out /= np.max(np.abs(out)) + 1e-9
    return fade_io(out.astype(np.float32), 0.005, 0.15)


def synth_sonar_ping(dur_s: float = 1.6, f0: float = 1320.0, f1: float = 860.0) -> np.ndarray:
    """Physical acoustic decoy ping + seawater trench wall slapbacks (v ~ 1500 m/s, lowpass per bounce)."""
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    out = np.zeros(n, dtype=np.float64)
    # Primary 140 ms down-chirped sonar pulse with smooth Gaussian-windowed envelope
    tau = 0.075
    k = (f1 - f0) / 0.16
    ph = 2.0 * np.pi * (f0 * t + 0.5 * k * t * t)
    env = np.exp(-((t - 0.07) / tau) ** 2) * (t < 0.30)
    pulse = (np.sin(ph) * 0.8 + 0.25 * np.sin(2 * ph)) * env
    out += pulse
    # Sub-harmonic transducer thump
    out += 0.35 * np.sin(2 * np.pi * 220.0 * t) * np.exp(-t * 22.0)
    # Physical trench reflections: 70m wall -> 93ms, 140m wall -> 187ms, 260m wall -> 347ms
    for dist_m, g, lp in [(68.0, 0.42, 2400.0), (135.0, 0.24, 1500.0), (255.0, 0.13, 900.0), (390.0, 0.07, 600.0)]:
        dly = 2.0 * dist_m / 1500.0
        i0 = int(round(dly * SR))
        echo = _lowpass(pulse, lp, sr=SR, order=2) * g
        m = min(len(echo), n - i0)
        if m > 0:
            out[i0 : i0 + m] += echo[:m]
    out /= np.max(np.abs(out)) + 1e-9
    return fade_io(out.astype(np.float32), 0.002, 0.08)


def synth_metachronal_swim(dur_s: float = 2.2, n_lobes: int = 13, freq_hz: float = 1.24, seed: int = 88) -> np.ndarray:
    """13 pairs of swimming lobes beating in a posterior-travelling metachronal wave -> pulsed water vortices."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur_s
    env = np.sin(np.pi * u) ** 1.1
    noise = _bandpass(rng.standard_normal(n), 120.0, 850.0, sr=SR, order=2)
    out = np.zeros(n, dtype=np.float64)
    for j in range(n_lobes):
        phase_lag = (j / n_lobes) * 0.38
        beat = np.maximum(0.0, np.sin(2 * np.pi * freq_hz * (t - phase_lag))) ** 4
        out += noise * beat * (1.0 / n_lobes) * 1.8
    out = _lowpass(out * env, 1100.0, sr=SR, order=2)
    out /= np.max(np.abs(out)) + 1e-9
    return fade_io(out.astype(np.float32), 0.08, 0.20)


def synth_guillotine_slam(dur_s: float = 1.8, seed: int = 2090) -> np.ndarray:
    """Dunkleosteus self-sharpening bone-blade guillotine + cavitation collapse + armored crunch."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    out = np.zeros(n, dtype=np.float64)
    # 1) Cavitation bubble-cloud collapse crack (ultra-fast 4 ms attack, 55 ms decay broadband pressure spike)
    crack = _bandpass(rng.standard_normal(n), 300.0, 6500.0, sr=SR, order=2)
    crack *= (1.0 - np.exp(-t * 900.0)) * np.exp(-t * 48.0) * 0.95
    out += crack
    # 2) Modal dermal-bone / titanium buoy shear resonances (inharmonic partials, 0.25..1.1 s decay)
    for f_m, dec, g in [(196.0, 5.5, 0.45), (418.0, 7.5, 0.36), (963.0, 11.0, 0.24), (1785.0, 15.0, 0.16), (3120.0, 22.0, 0.09)]:
        ring = np.sin(2 * np.pi * f_m * t + 0.15) * np.exp(-t * dec)
        ring *= 1.0 - np.exp(-t * 600.0)
        out += ring * g
    # 3) Crushing sonar-buoy shell grind (granular bone/ceramic fracture pops over 180 ms)
    for pt in rng.uniform(0.015, 0.24, size=22):
        i0 = int(pt * SR)
        L = int(0.025 * SR)
        tb = np.arange(L) / SR
        fr = rng.uniform(500.0, 2600.0)
        pop = np.sin(2 * np.pi * fr * tb) * np.exp(-tb * 160.0) * rng.uniform(0.06, 0.22)
        m = min(L, n - i0)
        out[i0 : i0 + m] += pop[:m]
    # 4) Low-frequency water-displacement pressure boom
    boom = _lowpass(rng.standard_normal(n), 130.0, sr=SR, order=3) * np.exp(-t * 4.2) * 1.4
    out += boom
    out = _lowpass(out, 7200.0, sr=SR, order=2)
    out /= np.max(np.abs(out)) + 1e-9
    return fade_io(out.astype(np.float32), 0.0008, 0.25)


def synth_dying_buoy_warble(dur_s: float = 1.1, seed: int = 2215) -> np.ndarray:
    """Crushed cyan sonar decoy: pitch-collapsing transducer whine + electric spark sputter."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    f_inst = 980.0 * np.exp(-t * 2.2) + 65.0
    f_inst *= 1.0 + 0.18 * np.sin(2 * np.pi * 23.0 * t) * np.exp(-t * 2.0)
    ph = 2.0 * np.pi * np.cumsum(f_inst) / SR
    env = np.exp(-t * 2.6) * (1.0 - np.exp(-t * 90.0))
    sputter = (np.sin(2 * np.pi * 17.0 * t) > 0.2).astype(np.float64) * np.exp(-t * 3.2)
    sig = (0.55 * np.sin(ph) + 0.20 * np.sin(2.7 * ph)) * env * (0.45 + 0.55 * sputter)
    sig = _lowpass(sig, 2800.0, sr=SR, order=3)
    sig /= np.max(np.abs(sig)) + 1e-9
    return fade_io(sig.astype(np.float32), 0.003, 0.15)


def synth_panic_shimmer(dur_s: float = 3.0, seed: int = 77) -> np.ndarray:
    """Millions of bioluminescent plankton igniting: sparse high bell-grains, strictly anti-hiss (decaying sines only!)."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    out = np.zeros(n, dtype=np.float64)
    for _ in range(90):
        t0 = rng.uniform(0.0, dur_s * 0.75)
        f = rng.uniform(1400.0, 3600.0)
        L = int(rng.uniform(0.08, 0.35) * SR)
        tb = np.arange(L) / SR
        g = rng.uniform(0.015, 0.07) * math.exp(-t0 * 0.6)
        grain = np.sin(2 * np.pi * f * tb) * np.sin(np.pi * np.clip(tb / (L / SR), 0, 1)) ** 2 * g
        i0 = int(t0 * SR)
        m = min(L, n - i0)
        out[i0 : i0 + m] += grain[:m]
    out /= np.max(np.abs(out)) + 1e-9
    return out.astype(np.float32)


def main():
    rng = np.random.default_rng(1503)
    dry = np.zeros((N, 2), dtype=np.float64)
    wet_bus = np.zeros((N, 2), dtype=np.float64)
    music = np.zeros((N, 2), dtype=np.float64)

    # ------------------------------------------------------------------
    # 1. Continuous loop-locked hadal pressure & vent ambience
    # ------------------------------------------------------------------
    bed = synth_hadal_bed(rng)
    dry += bed * 0.34

    # D-minor / Phrygian abyssal score swells (D2=73.42, A2=110, Eb3=155.56, F3=174.61, D3=146.83)
    for t0, dur, freq, g in [
        (0.0, 6.2, 73.42, 0.16),
        (4.2, 7.5, 110.00, 0.13),
        (8.8, 6.8, 146.83, 0.11),
        (12.0, 4.6, 155.56, 0.10),   # Phrygian Eb dread before vacuum!
        (16.45, 4.8, 73.42, 0.22),   # Dunkleosteus charge D2
        (19.2, 4.8, 77.78, 0.18),    # Eb2 tritone-ish bite tension over slam
        (24.0, 5.8, 73.42, 0.13),    # Return resolve back into f=0 D2
    ]:
        pad = synth_bowed_warm_cello_pad(freq, dur, swell_pow=1.25)
        place_stereo(music, pad, t0, gain=g)

    # ------------------------------------------------------------------
    # 2. S01 / S02 — Kronos-7 descent & hex-rift dilation (0.65s, 4.60s)
    # ------------------------------------------------------------------
    binaural_place_3d_clip(dry, synth_propeller_hum(2.8, 58.0, 31), 0.15, (-2.0, 0.3, 3.0), gain=0.26, sr=SR)
    binaural_place_3d_clip(dry, synth_minnaert_stream(1.6, 30, 41), 0.65, (-1.5, 0.5, 2.5), gain=0.22, sr=SR)
    place_stereo(wet_bus, synth_clean_sub_impact(1.5, root_hz=36.71), 4.55, gain=0.42)

    # Rift reverse-suction into dilation at 4.60s (riser BEFORE 4.60s + sub bloom AT 4.60s)
    rs = reverse_suction_vacuum_drop(riser_s=1.1, silence_hold_s=0.0, f_base_hz=110.0, sr=SR, seed=460)
    place_stereo(wet_bus, rs, 3.50, gain=0.30)
    arcs = crisp_mechanical_ratchet_click(n_clicks=9, spacing_s=0.075, metallic=0.85, sr=SR, seed=461)
    binaural_place_3d_clip(dry, arcs, 4.55, (1.0, 1.5, -1.0), gain=0.16, sr=SR)
    binaural_place_3d_clip(dry, synth_propeller_hum(2.2, 66.0, 32), 4.20, (0.5, 0.5, -1.0), gain=0.24, sr=SR)

    # ------------------------------------------------------------------
    # 3. S03 / S04 — Anomalocaris metachronal lobes (7.4s) & Opabinia macro pinch (10.2s)
    # ------------------------------------------------------------------
    swim = synth_metachronal_swim(2.4, 13, 1.24, 88)
    binaural_place_3d_clip(dry, swim, 6.70, (-1.0, 0.0, 1.5), gain=0.38, sr=SR)
    binaural_place_3d_clip(dry, synth_minnaert_stream(1.2, 18, 74), 7.40, (0.8, 0.2, 1.2), gain=0.16, sr=SR)

    squelch = visceral_wet_squelch(duration_s=0.32, viscosity=0.55, sr=SR, seed=1020)
    pinch = crisp_mechanical_ratchet_click(n_clicks=2, spacing_s=0.045, metallic=0.25, sr=SR, seed=1021)
    binaural_place_3d_clip(dry, squelch, 10.12, (0.3, -0.2, 0.8), gain=0.32, sr=SR)
    binaural_place_3d_clip(dry, pinch, 10.20, (0.3, -0.2, 0.8), gain=0.30, sr=SR)

    # ------------------------------------------------------------------
    # 4. S05 / S06 — Sonar decoy pings (12.40s, 13.40s) -> vacuum riser (15.4..16.06s)
    # ------------------------------------------------------------------
    for idx, tp in enumerate([12.40, 13.40]):
        ping = synth_sonar_ping(1.65, f0=1320.0 - idx * 90.0, f1=860.0 - idx * 60.0)
        place_stereo(wet_bus, ping, tp, gain=0.42 if idx == 0 else 0.38)
        place_stereo(dry, ping, tp, gain=0.22)

    # Rising dread suction into 16.10s vacuum (tapers to zero BEFORE 16.055s!)
    dread = reverse_suction_vacuum_drop(riser_s=1.35, silence_hold_s=0.05, f_base_hz=146.83, sr=SR, seed=1610)
    place_stereo(wet_bus, dread, 14.62, gain=0.34)

    # ------------------------------------------------------------------
    # 5. S07 — Vacuum exit twin heartbeats (16.48s) -> 36.71 Hz D1 BRAAAM (16.60s) -> lunge
    # ------------------------------------------------------------------
    place_stereo(dry, synth_clean_sub_impact(0.8, root_hz=36.71), 16.48, gain=0.30)
    braam = cinematic_sub_braam_horn(duration_s=2.6, f0_hz=36.708, drive=2.6, sr=SR)
    place_stereo(dry, braam, 16.60, gain=0.50)
    place_stereo(wet_bus, braam, 16.60, gain=0.28)

    lunge = hyper_speed_ramp_whoosh(duration_s=1.5, pan_start=0.4, pan_end=-0.6)
    place_stereo(wet_bus, lunge, 17.20, gain=0.40)
    binaural_place_3d_clip(dry, synth_metachronal_swim(2.2, 6, 0.72, 99), 17.30, (-1.5, 0.0, 0.5), gain=0.42, sr=SR)
    shimmer = synth_panic_shimmer(3.6, 77)
    place_stereo(wet_bus, np.stack([shimmer, np.roll(shimmer, 233)], axis=1), 17.10, gain=0.20)

    # ------------------------------------------------------------------
    # 6. S08 — 20.90s GUILLOTINE SLAM + cavitation collapse + 22.15s crush & buoy death
    # ------------------------------------------------------------------
    slam = synth_guillotine_slam(1.9, 2090)
    place_stereo(dry, slam, 20.90, gain=0.62)
    place_stereo(wet_bus, slam, 20.90, gain=0.45)
    place_stereo(dry, synth_clean_sub_impact(2.2, root_hz=36.71), 20.90, gain=0.68)

    slam2 = synth_panic_shimmer(1.4, 2091)
    place_stereo(wet_bus, np.stack([slam2, np.roll(slam2, 311)], axis=1), 20.92, gain=0.35)
    crush2 = synth_guillotine_slam(1.1, 2215)
    place_stereo(dry, crush2, 22.15, gain=0.26)
    place_stereo(wet_bus, crush2, 22.15, gain=0.18)
    binaural_place_3d_clip(dry, synth_dying_buoy_warble(1.15, 2215), 22.15, (-0.3, -0.2, 1.0), gain=0.24, sr=SR)

    # ------------------------------------------------------------------
    # 7. S09 — Reverse out of sealing rift (24.0s) -> implosion seal at 29.15s -> loop settle
    # ------------------------------------------------------------------
    binaural_place_3d_clip(dry, synth_propeller_hum(2.6, 64.0, 35), 24.20, (0.5, 0.5, -1.0), gain=0.26, sr=SR)
    seal_suck = reverse_suction_vacuum_drop(riser_s=1.25, silence_hold_s=0.0, f_base_hz=120.0, sr=SR, seed=2915)
    place_stereo(wet_bus, seal_suck, 27.90, gain=0.30)
    place_stereo(dry, synth_clean_sub_impact(1.1, root_hz=36.71), 29.05, gain=0.34)
    # Fade the 29.05 impact tail fully before 30.0s so start/end both rest on identical hadal bed
    tail_fade_start = int(29.55 * SR)
    tf = np.cos(np.linspace(0, 0.5 * math.pi, N - tail_fade_start)) ** 2
    # Clean explicit duck-to-bed over last 0.45s so all transient tails vanish into exact loop bed
    wet_bus[tail_fade_start:] *= tf[:, None]
    music[tail_fade_start:] *= tf[:, None]
    dry_transient = dry - bed * 0.34
    dry_transient[tail_fade_start:] *= tf[:, None]
    dry = bed * 0.34 + dry_transient

    # ------------------------------------------------------------------
    # 8. Convolution with physical trench Velvet RIR + digital vacuum carve
    # ------------------------------------------------------------------
    ir = synth_velvet_rir(preset="fajr_graveyard_mist", sr=SR, seed=1503)
    ir *= np.array([1.0, 0.96])[None, :]
    wet_conv = fft_convolve_stereo(wet_bus, ir)
    wet_conv /= np.max(np.abs(wet_conv)) + 1e-9
    wet_conv = _lowpass(wet_conv, 2600.0, sr=SR, order=2)  # water absorbs high frequencies strongly!

    # Also give music pad gentle trench depth
    music_wet = fft_convolve_stereo(music, ir) * 0.35
    pre = dry + music + music_wet + wet_conv * 0.42

    # Carve pre-master vacuum (tapers OUTSIDE [16.10..16.43])
    apply_vacuum_window(pre, DSP_ZERO_T0 + 0.010, DSP_ZERO_T1 - 0.010, taper_s=0.010)
    # Strict anti-hiss ceiling: nothing above 8 kHz survives hadal water column
    pre = _lowpass(pre, 8000.0, sr=SR, order=4)
    pre /= np.max(np.abs(pre)) + 1e-9
    pre *= 0.82

    out_wav = os.path.join(EXPORT_DIR, "Master_Mix.wav")
    stats = master_ebu_r128_linear(pre.astype(np.float32), out_wav, target_i=-14.2, target_tp=-1.5)
    master_pcm, sr_chk = sf.read(out_wav, dtype="float32", always_2d=True)
    assert sr_chk == SR and len(master_pcm) == N, f"Unexpected length/rate: {len(master_pcm)} @ {sr_chk}"

    # Re-carve exact digital vacuum AFTER loudnorm oversampling (pad across AAC MDCT boundary)
    apply_vacuum_window(master_pcm, DSP_ZERO_T0 + 0.004, DSP_ZERO_T1 - 0.004, taper_s=0.004)
    # Re-assert exact loop seam sample continuity (tiny 5 ms crossfade of last samples into first sample)
    seam_L = int(0.005 * SR)
    first_samp = master_pcm[0].copy()
    u_seam = (np.arange(seam_L) / seam_L)[:, None]
    master_pcm[-seam_L:] = master_pcm[-seam_L:] * (1.0 - u_seam) + first_samp[None, :] * u_seam
    sf.write(out_wav, master_pcm, SR, subtype="PCM_24")

    ff = find_ffmpeg()
    p = subprocess.run(
        [ff, "-nostats", "-i", out_wav, "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    )
    tail = p.stderr[p.stderr.rfind("Summary:"):]

    sos_hiss = signal.butter(4, [2500.0 / (SR * 0.5), 7000.0 / (SR * 0.5)], btype="bandpass", output="sos")
    hi = signal.sosfilt(sos_hiss, np.mean(master_pcm, axis=1))
    w100 = int(0.10 * SR)
    nw = len(hi) // w100
    wrms = np.sqrt(np.mean(hi[: nw * w100].reshape(nw, w100) ** 2, axis=1))
    hiss_db = 20.0 * math.log10(float(np.percentile(wrms, 15)) + 1e-12)

    vac_seg = master_pcm[int(VAC_T0 * SR) : int(VAC_T1 * SR)]
    vac_db = 20.0 * math.log10(max(1e-12, float(np.max(np.abs(vac_seg)))))
    seam_jump = float(np.max(np.abs(master_pcm[0] - master_pcm[-1])))
    peak_dbfs = 20.0 * math.log10(float(np.max(np.abs(master_pcm))) + 1e-12)

    report = {
        "wav": out_wav,
        "duration_s": round(len(master_pcm) / SR, 6),
        "sample_rate": SR,
        "time_stretch_applied": False,
        "vacuum_window_s": [VAC_T0, VAC_T1],
        "dsp_zero_window_s": [DSP_ZERO_T0, DSP_ZERO_T1],
        "vacuum_peak_dbfs": round(vac_db, 1),
        "stationary_hiss_floor_dbfs": round(hiss_db, 2),
        "sample_peak_dbfs": round(peak_dbfs, 2),
        "loop_boundary_sample_jump": round(seam_jump, 5),
        "ebur128_summary": tail.strip(),
    }
    assert vac_db <= -110.0, f"Vacuum not silent: {vac_db} dBFS"
    assert hiss_db <= -55.0, f"Hiss floor too high: {hiss_db:.2f} dBFS > -55 dBFS"
    assert seam_jump < 0.03, f"Audio loop seam discontinuity: {seam_jump}"
    with open(os.path.join(OUT_DIR, "audio_report.json"), "w") as f:
        json.dump(report, f, indent=2)
    print(json.dumps({k: v for k, v in report.items() if k != "ebur128_summary"}, indent=2))
    print(tail.strip())


if __name__ == "__main__":
    main()
