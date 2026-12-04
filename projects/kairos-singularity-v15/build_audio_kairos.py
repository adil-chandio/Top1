#!/usr/bin/env python3
"""
KAIROS SINGULARITY V15 — Pure-Python Physical Sound-Design & Loop-Locked Score Engine.
Zero samples, zero time-stretch (`time_stretch_applied = False`), 100% NumPy/SciPy DSP
built on Monarch V6/V7/V12/V14 acoustic primitives:
  - Woodworth ITD/ILD 3D binaural hydraulic servo + talon modal water-stone impacts (S01)
  - D2 stone resonance + 8 Hz resonator scan ticks + Shepard reverse suction (S02)
  - Exact 330 ms digital vacuum [6.150 .. 6.480 s] (-inf dBFS)
  - 42 Hz gravitational sub-braaam & loop-locked D-add9 bowed pad (S03)
  - Mode-7 Z-Portal Doppler whoosh + S04 true-vacuum orbit (hull-conduction ping only)
  - J-cut binaural river return & warm resolve crossfaded seamlessly into f=0 (S05)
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
    synth_geological_rock_split,
)
from audio_spatial_v12 import binaural_place_3d_clip, synth_velvet_rir
from audio_singularity_v14 import (
    crisp_mechanical_ratchet_click,
    cinematic_sub_braam_horn,
    reverse_suction_vacuum_drop,
    hyper_speed_ramp_whoosh,
    _bandpass,
    _lowpass,
)

DUR_S = 16.0
N = int(round(DUR_S * SR))
VAC_T0, VAC_T1 = 6.15, 6.48
# AAC MDCT frames are 1024 samples (21.33 ms): pad pure digital zero outside the 6.15..6.48 QA window
# so every AAC frame overlapping [6.15, 6.48] contains ONLY zeros (zero straddling transient leakage).
DSP_ZERO_T0, DSP_ZERO_T1 = 6.118, 6.502


def place_stereo(bus: np.ndarray, clip: np.ndarray, t0: float, gain: float = 1.0):
    i0 = int(round(t0 * SR))
    if i0 >= len(bus):
        return
    if i0 < 0:
        clip = clip[-i0:]
        i0 = 0
    m = min(len(clip), len(bus) - i0)
    if m > 0:
        bus[i0 : i0 + m] += clip[:m] * gain


def synth_hydraulic_servo(dur_s: float = 0.52, seed: int = 91) -> np.ndarray:
    """Pressurized hydraulic cylinder sigh: pitched actuator whine + band-swept oil-air hiss."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    u = t / dur_s
    env = np.sin(np.pi * np.clip(u, 0.0, 1.0)) ** 1.6
    f_act = 210.0 + 95.0 * np.sin(np.pi * u)
    ph = 2.0 * np.pi * np.cumsum(f_act) / SR
    whine = (np.sin(ph) * 0.35 + np.sin(2.0 * ph) * 0.12) * env
    noise = rng.standard_normal(n)
    air = _bandpass(noise, 320.0, 1650.0, sr=SR, order=2) * env * 0.55
    sig = _lowpass(whine + air, 2100.0, sr=SR, order=2)
    sig /= np.max(np.abs(sig)) + 1e-9
    return fade_io(sig.astype(np.float32), 0.015, 0.05)


def synth_minnaert_splash(dur_s: float = 0.85, seed: int = 404) -> np.ndarray:
    """Poisson-scheduled Minnaert bubble chirps + lowpassed turbulent water spray (no white hiss)."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    out = np.zeros(n, dtype=np.float64)
    # Initial turbulent plunge (lowpassed < 2.4 kHz, decays in 180 ms)
    plunge = _bandpass(rng.standard_normal(n), 160.0, 2200.0, sr=SR, order=2) * np.exp(-t * 16.0) * 0.55
    out += plunge
    n_bubbles = 26
    times = np.sort(rng.uniform(0.005, 0.42, size=n_bubbles))
    for bt in times:
        f0 = rng.uniform(620.0, 1950.0)
        L = int(0.055 * SR)
        tb = np.arange(L) / SR
        f_inst = f0 * (1.0 + 2.2 * tb)  # Minnaert rising chirp as bubble shrinks
        phb = 2.0 * np.pi * np.cumsum(f_inst) / SR
        bub = np.sin(phb) * np.exp(-tb * 75.0) * rng.uniform(0.08, 0.32)
        i0 = int(bt * SR)
        m = min(L, n - i0)
        out[i0 : i0 + m] += bub[:m]
    out /= np.max(np.abs(out)) + 1e-9
    return fade_io(out.astype(np.float32), 0.002, 0.12)


def synth_loop_river_bed(rng: np.random.Generator) -> np.ndarray:
    """Binaural canyon river: brown/pink flow < 900 Hz + sparse wide bubble trickles, seamless across 16s->0s."""
    # Generate 16s + 2s wrap and crossfold tail into head for mathematically seamless looping
    n_ext = N + int(2.0 * SR)
    t_ext = np.arange(n_ext, dtype=np.float64) / SR
    pink_l = kellet_pink_noise(n_ext, rng)
    pink_r = kellet_pink_noise(n_ext, rng)
    flow_l = _bandpass(pink_l, 90.0, 950.0, sr=SR, order=2)
    flow_r = _bandpass(pink_r, 90.0, 950.0, sr=SR, order=2)
    # Slow downstream amplitude modulation (periodic 0.5 Hz & 0.25 Hz -> exact integer cycles in 16 s!)
    mod_l = 0.82 + 0.18 * np.sin(2.0 * np.pi * 0.5 * t_ext + 0.3) * np.cos(2.0 * np.pi * 0.25 * t_ext)
    mod_r = 0.82 + 0.18 * np.sin(2.0 * np.pi * 0.5 * t_ext + 1.7) * np.cos(2.0 * np.pi * 0.25 * t_ext + 0.8)
    st = np.column_stack([flow_l * mod_l, flow_r * mod_r])
    # Discrete river lap trickles (kept sparse & < 1.8 kHz to respect zero-hiss law)
    for k in range(42):
        bt = rng.uniform(0.0, DUR_S)
        f0 = rng.uniform(380.0, 1250.0)
        L = int(0.045 * SR)
        tb = np.arange(L) / SR
        ph = 2.0 * np.pi * np.cumsum(f0 * (1.0 + 1.8 * tb)) / SR
        bub = np.sin(ph) * np.exp(-tb * 85.0) * rng.uniform(0.05, 0.14)
        pan = rng.uniform(-0.85, 0.85)
        i0 = int(bt * SR)
        st[i0 : i0 + L, 0] += bub * math.cos((pan + 1.0) * math.pi * 0.25)
        st[i0 : i0 + L, 1] += bub * math.sin((pan + 1.0) * math.pi * 0.25)
    # Crossfold last 1.5 s into first 1.5 s with equal-power law
    xf = int(1.5 * SR)
    w = np.sin(np.linspace(0.0, math.pi / 2.0, xf)) ** 2
    head = st[:xf].copy()
    tail = st[N : N + xf].copy()
    st[:xf] = head * np.sqrt(w)[:, None] + tail * np.sqrt(1.0 - w)[:, None]
    st = st[:N]
    st /= np.max(np.abs(st)) + 1e-9

    # Acoustic world gating: canyon present in S01/S02/S03-tilt & S05, ABSENT in S04 vacuum orbit!
    t = np.arange(N) / SR
    gate = np.ones(N, dtype=np.float64)
    # Thinning atmosphere as camera tilts toward Gargantua (6.48 -> 9.5 s)
    gate *= np.where(t > 6.48, 1.0 - 0.85 * np.clip((t - 6.48) / 2.6, 0.0, 1.0), 1.0)
    # Hard vacuum in orbit (9.55 .. 12.62 s), J-cut return 180 ms before S05 cut at 12.80 s
    fade_out = 1.0 - np.clip((t - 9.30) / 0.25, 0.0, 1.0)
    fade_in = np.clip((t - 12.62) / 0.55, 0.0, 1.0)
    orbit_mask = np.clip(fade_out + fade_in, 0.0, 1.0)
    gate *= orbit_mask
    # Subtle wider stereo in S05 binaural return
    width = np.where(t >= 12.8, 1.18, 1.0)[:, None]
    mid = 0.5 * (st[:, 0] + st[:, 1])
    side = 0.5 * (st[:, 0] - st[:, 1]) * width[:, 0]
    st = np.column_stack([mid + side, mid - side]) * gate[:, None]
    return st.astype(np.float32)


def synth_loop_locked_score() -> np.ndarray:
    """16.000 s loop-locked D-add9 -> D-open-fifth bowed cello & sub harmonic score (integer-cycle tremolo)."""
    score = np.zeros((N, 2), dtype=np.float32)
    t = np.arange(N) / SR

    def add_bowed(freq: float, t0: float, dur: float, gain: float, pan: float = 0.0):
        n_c = int(round(dur * SR))
        tc = np.arange(n_c, dtype=np.float64) / SR
        # Warm bowed string: odd/even harmonic blend with 4.8 Hz bow vibrato
        vib = 1.0 + 0.0022 * np.sin(2.0 * np.pi * 4.8 * tc)
        ph = 2.0 * np.pi * np.cumsum(freq * vib) / SR
        tone = (
            np.sin(ph) * 0.62
            + np.sin(2.0 * ph) * 0.22
            + np.sin(3.0 * ph) * 0.11
            + np.sin(4.0 * ph) * 0.05
        )
        tone = _lowpass(tone, 1400.0, sr=SR, order=2)
        atk = np.clip(tc / 0.65, 0.0, 1.0)
        rel = np.clip((dur - tc) / 0.85, 0.0, 1.0)
        env = (atk ** 1.4) * (rel ** 1.6)
        sig = (tone * env * gain).astype(np.float32)
        gl = math.cos((pan + 1.0) * math.pi * 0.25)
        gr = math.sin((pan + 1.0) * math.pi * 0.25)
        place_stereo(score, np.column_stack([sig * gl, sig * gr]), t0, 1.0)

    # Act I (S01): low D2/A2 pedal, quiet & mysterious; wraps around from tail of S05!
    add_bowed(73.42, 0.0, 3.6, 0.16, -0.15)     # D2
    add_bowed(110.00, 0.0, 3.6, 0.11, 0.18)     # A2
    # Act II (S02 scan): add E3 + F3 tension (Dadd9 colour), J-cut from 3.05 s
    add_bowed(73.42, 3.05, 3.45, 0.17, -0.15)
    add_bowed(146.83, 3.30, 3.15, 0.09, 0.25)   # D3
    add_bowed(164.81, 4.10, 2.35, 0.08, -0.30)  # E3 (9th shimmer)
    # Act III (S03 reveal 6.50 -> 9.80): full Dm(add9) cosmic swell under 42 Hz braaam
    add_bowed(73.42, 6.50, 3.50, 0.24, -0.10)
    add_bowed(110.00, 6.50, 3.50, 0.16, 0.12)
    add_bowed(174.61, 6.55, 3.35, 0.11, -0.32)  # F3
    add_bowed(220.00, 6.55, 3.35, 0.09, 0.32)   # A3
    add_bowed(329.63, 7.10, 2.70, 0.05, 0.05)   # E4 high halo sheen
    # Act IV (S04 orbit 9.60 -> 12.80): pure D/A fifth suspended in space (no air foley)
    add_bowed(73.42, 9.60, 3.35, 0.19, 0.0)
    add_bowed(110.00, 9.65, 3.25, 0.12, -0.20)
    add_bowed(220.00, 9.80, 3.10, 0.07, 0.22)
    # Act V (S05 return 12.80 -> 16.00): warm F#3 lift resolving to D/A pedal that joins t=0
    add_bowed(73.42, 12.70, 3.30, 0.17, -0.15)
    add_bowed(110.00, 12.75, 3.25, 0.11, 0.18)
    add_bowed(185.00, 13.00, 2.60, 0.08, 0.05)  # F#3 golden lift, released before loop seam

    # Velvet canyon room convolution on the mid/high strings only (sub stays tight!)
    rir = synth_velvet_rir(preset="courtyard_dusk", sr=SR, seed=1207)
    wet = np.zeros_like(score)
    for ch in range(2):
        conv = signal.fftconvolve(score[:, ch], rir[:, ch % rir.shape[1]] if rir.ndim == 2 else rir)[:N]
        wet[:, ch] = conv
    wet /= np.max(np.abs(wet)) + 1e-9
    out = score * 0.82 + wet * (np.max(np.abs(score)) * 0.22)
    return out.astype(np.float32)


def main():
    os.makedirs("/tmp/kairos_build/audio", exist_ok=True)
    out_wav = sys.argv[1] if len(sys.argv) > 1 else "/tmp/kairos_build/audio/master_mix.wav"
    os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
    rng = np.random.default_rng(20261204)

    river_bus = synth_loop_river_bed(rng)
    score_bus = synth_loop_locked_score()
    foley_bus = np.zeros((N, 2), dtype=np.float32)
    impact_bus = np.zeros((N, 2), dtype=np.float32)
    canyon_verb = np.zeros((N, 2), dtype=np.float32)

    # --- S01: Walker hydraulic servos + talon water-stone impacts (0.53, 1.15, 1.73, 2.35, 2.93 s)
    step_times = [0.53, 1.15, 1.73, 2.35, 2.93]
    for idx, ts in enumerate(step_times):
        x_pos = 5.0 + idx * 1.6  # walker moves left->right on screen-right
        pos = (x_pos, -3.5, -24.0)
        servo = synth_hydraulic_servo(0.50, seed=100 + idx)
        binaural_place_3d_clip(foley_bus, servo, ts - 0.28, pos, gain=4.2, sr=SR)
        lock = crisp_mechanical_ratchet_click(n_clicks=2, spacing_s=0.048, metallic=0.65, seed=200 + idx)
        lock = _lowpass(lock, 2800.0, sr=SR, order=2)
        binaural_place_3d_clip(foley_bus, lock, ts - 0.015, pos, gain=2.6, sr=SR)

        splash = synth_minnaert_splash(0.85, seed=300 + idx)
        splash_gain = 5.2 if abs(ts - 1.15) < 0.01 else 3.4
        binaural_place_3d_clip(foley_bus, splash, ts + 0.005, pos, gain=splash_gain, sr=SR)

        thud = synth_clean_sub_impact(dur_s=1.05, root_hz=48.0 if idx % 2 == 0 else 44.0)
        thud_gain = 0.62 if abs(ts - 1.15) < 0.01 else 0.42
        place_stereo(impact_bus, thud, ts, thud_gain)

    # --- S02: Monolith stone hum (J-cut at 3.08 s) + accelerating resonator scan ticks + gyro halo hum
    hum_dur = 3.10
    nh = int(hum_dur * SR)
    th = np.arange(nh) / SR
    hum = (
        0.55 * np.sin(2 * np.pi * 73.42 * th)
        + 0.30 * np.sin(2 * np.pi * 110.30 * th)
        + 0.18 * np.sin(2 * np.pi * 146.83 * th)
    ) * np.clip(th / 0.45, 0.0, 1.0) * np.clip((hum_dur - th) / 0.25, 0.0, 1.0)
    binaural_place_3d_clip(foley_bus, hum.astype(np.float32), 3.08, (-2.0, 6.0, -22.0), gain=2.4, sr=SR)

    # 8 Hz -> 11 Hz resonator ticks while blueprint scan climbs (3.55 .. 6.10 s)
    tk = 3.55
    k_i = 0
    while tk < 6.08:
        rate = 8.0 + 3.0 * ((tk - 3.55) / 2.53)
        clk = crisp_mechanical_ratchet_click(n_clicks=1, metallic=0.25 + 0.4 * (k_i / 22.0), seed=500 + k_i)
        clk = _lowpass(clk, 3200.0, sr=SR, order=2)
        binaural_place_3d_clip(foley_bus, clk, tk, (-2.0, 4.0 + k_i * 0.5, -20.0), gain=1.1 + 0.04 * k_i, sr=SR)
        tk += 1.0 / rate
        k_i += 1

    # Rising resonant scan shimmer at 4.2 s (climbing FM bell partials)
    nsh = int(1.95 * SR)
    tsh = np.arange(nsh) / SR
    ush = tsh / 1.95
    shimmer = np.zeros(nsh)
    for h_i, base_f in enumerate([293.66, 440.0, 587.33, 880.0]):
        f_inst = base_f * (1.0 + 0.5 * ush ** 1.4)
        phs = 2.0 * np.pi * np.cumsum(f_inst) / SR
        shimmer += np.sin(phs + 0.4 * np.sin(phs * 1.5)) * (0.22 / (1 + 0.5 * h_i)) * (ush ** 1.3)
    shimmer *= np.clip((1.95 - tsh) / 0.12, 0.0, 1.0)
    shimmer_st = np.column_stack([shimmer, np.roll(shimmer, 18)]).astype(np.float32)
    place_stereo(foley_bus, shimmer_st, 4.20, 0.55)

    # Pre-twist reverse suction slams to exact 0.0 at 6.150 s and holds 330 ms silence!
    suction = reverse_suction_vacuum_drop(riser_s=DSP_ZERO_T0 - 5.45, silence_hold_s=DSP_ZERO_T1 - DSP_ZERO_T0, f_base_hz=130.0)
    place_stereo(impact_bus, suction, 5.45, 0.85)

    # --- S03: 42 Hz gravitational sub-braaam emerging out of vacuum at 6.52 s + stone shockwave rumble
    braaam = cinematic_sub_braam_horn(duration_s=3.35, f0_hz=42.0, drive=2.1)
    place_stereo(impact_bus, braaam, 6.52, 0.95)
    place_stereo(impact_bus, synth_clean_sub_impact(dur_s=1.8, root_hz=42.0), 6.55, 0.55)
    rock = synth_geological_rock_split(dur_s=1.85, reverse=False, seed=612)
    if rock.ndim == 1:
        rock = np.column_stack([rock, np.roll(rock, 24)])
    rock = _lowpass(rock, 900.0, sr=SR, order=3)
    place_stereo(foley_bus, rock.astype(np.float32), 6.62, 0.32)

    # --- Portal S03 -> S04 (f=285..293 => 9.50..9.77 s): Doppler speed-ramp whoosh + sub pull
    whoosh = hyper_speed_ramp_whoosh(duration_s=0.48, pan_start=-0.55, pan_end=0.60, pitch_hz=230.0)
    place_stereo(impact_bus, whoosh, 9.42, 0.72)
    place_stereo(impact_bus, synth_clean_sub_impact(dur_s=1.2, root_hz=38.0), 9.62, 0.48)

    # --- S04 Orbit: TRUE VACUUM outside hull — ONLY interior structure-borne telemetry ping at 10.40 s
    nping = int(1.1 * SR)
    tp = np.arange(nping) / SR
    ping = (
        np.sin(2 * np.pi * 740.0 * tp) * np.exp(-tp * 9.0) * 0.55
        + np.sin(2 * np.pi * 1483.0 * tp) * np.exp(-tp * 16.0) * 0.22
        + np.sin(2 * np.pi * 110.0 * tp) * np.exp(-tp * 6.0) * 0.35
    )
    # Hull-conduction lowpass (no air path above 1.8 kHz!)
    ping = _lowpass(ping, 1800.0, sr=SR, order=3)
    binaural_place_3d_clip(foley_bus, ping.astype(np.float32), 10.40, (0.0, 0.4, 0.8), gain=0.85, sr=SR)
    kapton_tick = crisp_mechanical_ratchet_click(n_clicks=1, metallic=0.15, seed=1041)
    kapton_tick = _lowpass(kapton_tick, 1400.0, sr=SR, order=2)
    binaural_place_3d_clip(foley_bus, kapton_tick, 10.44, (-0.3, 0.2, 0.8), gain=0.35, sr=SR)
    # Distant 42 Hz orbital gravity drone (non-diegetic, < 120 Hz, no air foley!)
    nod = int(3.2 * SR)
    tod = np.arange(nod) / SR
    drone = (np.sin(2 * np.pi * 42.0 * tod) * 0.7 + np.sin(2 * np.pi * 63.0 * tod) * 0.2)
    drone *= np.clip(tod / 0.5, 0.0, 1.0) * np.clip((3.2 - tod) / 0.6, 0.0, 1.0)
    place_stereo(impact_bus, np.column_stack([drone, drone]).astype(np.float32), 9.65, 0.22)

    # --- S05: Distant hydraulic settle servo at 13.55 s (J-cut river already returned at 12.62 s)
    settle_servo = synth_hydraulic_servo(0.75, seed=901)
    binaural_place_3d_clip(foley_bus, settle_servo, 13.55, (5.0, -2.0, -24.0), gain=2.0, sr=SR)
    splash_far = synth_minnaert_splash(0.70, seed=902)
    binaural_place_3d_clip(foley_bus, splash_far, 13.85, (5.0, -3.0, -24.0), gain=1.4, sr=SR)

    # Kill any stray air foley inside S04 vacuum window [9.65 .. 12.62] on foley bus (except hull ping 10.4s)
    t_arr = np.arange(N) / SR
    vac_orbit = (t_arr >= 9.60) & (t_arr < 12.62) & ~((t_arr >= 10.38) & (t_arr <= 11.55))
    foley_bus[vac_orbit] *= 0.0

    # --- Bregman priority sum (no VO: instrumental/foley cinema cut)
    pre = (
        score_bus * 0.90
        + river_bus * 0.34
        + foley_bus * 0.80
        + impact_bus * 0.85
    )
    apply_vacuum_window(pre, DSP_ZERO_T0, DSP_ZERO_T1, taper_s=0.008)

    # Two-pass linear EBU R128 broadcast printmaster (-14.2 LUFS / -1.5 dBTP)
    stats = master_ebu_r128_linear(pre, out_wav, target_i=-14.2, target_tp=-1.5)
    master_pcm, sr_chk = sf.read(out_wav, dtype="float32", always_2d=True)
    assert sr_chk == SR and len(master_pcm) == N, f"Unexpected length/rate: {len(master_pcm)} @ {sr_chk}"
    # Re-carve exact digital vacuum after loudnorm oversampling (tapers strictly outside [6.15, 6.48])
    apply_vacuum_window(master_pcm, DSP_ZERO_T0 + 0.004, DSP_ZERO_T1 - 0.004, taper_s=0.004)
    sf.write(out_wav, master_pcm, SR, subtype="PCM_24")

    # Forensic verification with FFmpeg ebur128 true-peak + hiss floor + vacuum RMS + loop boundary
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
        "vacuum_peak_dbfs": round(vac_db, 1),
        "stationary_hiss_floor_dbfs": round(hiss_db, 2),
        "sample_peak_dbfs": round(peak_dbfs, 2),
        "loop_boundary_sample_jump": round(seam_jump, 5),
        "ebur128_summary": tail.strip(),
    }
    assert vac_db <= -110.0, f"Vacuum not silent: {vac_db} dBFS"
    assert hiss_db <= -55.0, f"Hiss floor too high: {hiss_db:.2f} dBFS > -55 dBFS"
    assert seam_jump < 0.03, f"Audio loop seam discontinuity: {seam_jump}"
    with open("/tmp/kairos_build/audio/audio_report.json", "w") as f:
        json.dump(report, f, indent=2)
    print(json.dumps({k: v for k, v in report.items() if k != "ebur128_summary"}, indent=2))
    print(tail.strip())


if __name__ == "__main__":
    main()
