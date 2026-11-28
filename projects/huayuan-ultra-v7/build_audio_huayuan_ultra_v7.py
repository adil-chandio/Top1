#!/usr/bin/env python3
"""
Gate 2 — V7.0 Eargasm Broadcast Audio Master for Huayuan: Ocean in Stone (First 1-Minute Master)
Project: Extinct Life — `huayuan-ultra-v7` (~512 Ma Huayuan Biota, Nature Zeng et al.)
Duration: 60.000s (1,800 exact frames @ 30.000 fps), 48 kHz / 24-bit Master WAV.

Enforces:
  1. Per-Clip Active-Speech Gated Loudness Leveler (`normalize_and_polish_vo_clip`) at exact 1.000x speed (`voice-02`).
  2. ZERO Stationary Radio Buzz/Hiss (`synth_sub_air_breeze` strictly < 245 Hz).
  3. 4-Act Deep-Ocean Acoustic Score (Karplus-Strong Harp-Guitar + Rosewood Marimba + Bowed Cello Pads)
     with -4.5 dB @ 1.85 kHz vocal-pocket EQ carve + Fairlight lookahead sidechain ducking.
  4. 1:1 Chion-Synchronized Underwater & Quarry Physical Foley:
     - Hydrodynamic Anomalocaris fin-lobe water surges
     - Shepard Suction -> [6.58s..6.81s] -240 dBFS Vacuum -> Sub-Abyssal Extinction Shock
     - Submarine Turbidity Mud-Avalanche + Minnaert Rising Bubbles (`f = 3.26 / r`)
     - Hunan Quarry Steel Chisel Strike + Laminated Black-Shale Split + PhISEM Brush Sweep
     - 105mm Nervous-Tissue Crystalline Modal Pings
"""
import json
import math
import os
import sys

sys.path.insert(0, "/tmp/py")
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
sys.path.insert(0, os.path.join(ROOT, "tools/monarch-v6-imax-sdk/python"))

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
    biquad_high_shelf,
    biquad_peaking_eq,
    build_and_verify_eargasm_master,
    kellet_pink_noise,
    normalize_and_polish_vo_clip,
    synth_bowed_warm_cello_pad,
    synth_clean_sub_impact,
    synth_geological_rock_split,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_osteological_rib_click,
    synth_phisem_brush_and_grains,
    synth_shepard_suction_into_vacuum,
    synth_strouhal_whoosh,
    synth_sub_air_breeze,
)

DURATION_S = 60.000
TOTAL_FRAMES = int(round(DURATION_S * FPS))  # 1800
N_SAMPLES = int(round(DURATION_S * SR))

VO_DIR_TMP = "/tmp/huayuan_ultra_v7/vo_raw"
VO_DIR_EXP = os.path.join(ROOT, "exports/huayuan-ultra-v7/vo_raw")
RAW_DIR = VO_DIR_TMP if os.path.isdir(VO_DIR_TMP) else VO_DIR_EXP

OUT_DIR = "/tmp/huayuan_ultra_v7"
EXPORT_DIR = os.path.join(ROOT, "exports/huayuan-ultra-v7")
PROJECT_DIR = os.path.join(ROOT, "projects/huayuan-ultra-v7")

LINES_SPEC = [
    ("L01_HOOK",       "c01_hook.wav",       0.300, "More than five hundred million years ago, the ocean held animals unlike anything alive today."),
    ("L02_EXTINCTION", "c02_extinction.wav", 6.840, "Then, extinction struck. And the next chapter nearly vanished from the fossil record."),
    ("L03_BURIAL",     "c03_burial.wav",    13.880, "Soft bodies decay fast. To preserve them, sediment must bury them before they disappear."),
    ("L04_HUAYUAN",    "c04_huayuan.wav",   20.120, "In Huayuan, southern China, scientists found a remarkable window into that lost world."),
    ("L05_512MA",      "c05_512ma.wav",     26.960, "These fossils are approximately five hundred and twelve million years old, from a deeper part of the ancient sea."),
    ("L06_SPECIES",    "c06_species.wav",   35.060, "The rocks reveal more than a hundred and fifty species, across sixteen major animal groups, including many new to science."),
    ("L07_NERVES",     "c07_nerves.wav",    43.420, "Predators, spiny animals, and even traces of delicate nervous tissue survived in stone."),
    ("L08_REFUGE",     "c08_refuge.wav",    49.600, "The site may reveal a deeper-water refuge after extinction. But that idea is still being tested."),
    ("L09_OUTRO",      "c09_outro.wav",     55.900, "What other lost worlds are waiting beneath our feet?"),
]


def synth_hydrodynamic_fin_surge(dur_s: float = 0.74, pan: float = 0.0, seed: int = 101) -> np.ndarray:
    """Low-passed hydrodynamic water displacement pulse (< 240 Hz, zero HF hiss!) as Anomalocaris flaps surge."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float32) / SR
    pink = kellet_pink_noise(n, rng)
    sos = signal.butter(3, [40.0 / (SR * 0.5), 235.0 / (SR * 0.5)], btype="bandpass", output="sos")
    swirl = signal.sosfilt(sos, pink)
    ph = 2.0 * math.pi * np.cumsum(56.0 - 20.0 * (t / dur_s)) / SR
    sub = 0.36 * np.sin(ph)
    env = np.sin(math.pi * np.clip(t / dur_s, 0.0, 1.0)) ** 1.6
    s = ((swirl * 0.8 + sub) * env).astype(np.float32)
    s /= (np.max(np.abs(s)) + 1e-9)
    gl = math.cos((pan + 1.0) * math.pi * 0.25)
    gr = math.sin((pan + 1.0) * math.pi * 0.25)
    return fade_io(np.stack([s * gl, np.roll(s, 8) * gr], axis=1), 0.01, 0.05)


def synth_submarine_turbidity_avalanche(dur_s: float = 5.45, seed: int = 51200) -> np.ndarray:
    """
    Gravity-driven submarine turbidity mud-avalanche (`14.00s .. 19.45s`):
      - Deep < 255 Hz silt-flow rumble + underwater low-pass occlusion
      - Discrete Poisson coarse sediment impacts + 32 Minnaert rising pore-water bubbles (`f = 3.26 / r`)!
    """
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float32) / SR
    pink_l = kellet_pink_noise(n, rng)
    pink_r = kellet_pink_noise(n, rng)

    sos_low = signal.butter(4, [30.0 / (SR * 0.5), 250.0 / (SR * 0.5)], btype="bandpass", output="sos")
    env = (1.0 - np.exp(-t * 4.5)) * np.exp(-np.maximum(0.0, t - 2.4) * 0.65)
    out_l = signal.sosfilt(sos_low, pink_l) * env * 1.15
    out_r = signal.sosfilt(sos_low, pink_r) * env * 1.15

    # Sub-bass slope slump boom at dt = 0.15s
    ph_boom = 2.0 * math.pi * np.cumsum(34.0 + 44.0 * np.exp(-t * 5.5)) / SR
    boom = 0.95 * np.exp(-t * 2.6) * np.sin(ph_boom)
    out_l += boom
    out_r += boom

    # Minnaert rising trapped-water/gas micro-bubbles as mud settles (`dt = 0.8s .. 4.9s`)
    for _ in range(32):
        bt0 = float(rng.uniform(0.75, dur_s - 0.35))
        i0 = int(bt0 * SR)
        m = min(int(0.085 * SR), n - i0)
        if m <= 8:
            continue
        tt = np.arange(m, dtype=np.float32) / SR
        f0 = float(rng.uniform(320.0, 860.0))
        f_inst = f0 * (1.0 + 0.65 * (tt / 0.085) ** 1.5)
        bub = float(rng.uniform(0.10, 0.22)) * np.exp(-tt * 38.0) * np.sin(2.0 * math.pi * np.cumsum(f_inst) / SR)
        p = float(rng.uniform(-0.7, 0.7))
        out_l[i0:i0 + m] += bub * (0.5 - 0.4 * p)
        out_r[i0:i0 + m] += bub * (0.5 + 0.4 * p)

    out = np.stack([out_l, out_r], axis=1).astype(np.float32)
    out /= (np.max(np.abs(out)) + 1e-9)
    return fade_io(out, 0.03, 0.18)


def synth_huayuan_4act_ocean_score(dur_s: float = 60.0) -> np.ndarray:
    """
    4-Act Deep-Ocean & Paleontology Discovery Score in D Dorian / D Minor (100% Loop-Seamless at 60.0s):
      - Act I   (0.0..6.45s): Shimmering Karplus-Strong underwater harp-guitar arpeggios + D2 cello pedal
      - Act II  (6.88..20.0s): Dark low cello fifths (Bb1-F2, G1-D2) beneath extinction & turbidity burial
      - Act III (20.1..49.5s): Rosewood marimba + plucked acoustic guitar + warm cello discovery theme
      - Act IV  (49.5..60.0s): Deep-sea refuge mystery cadence resolving seamlessly back to Act I D-Dorian!
    Carves -4.5 dB @ 1.85 kHz vocal pocket so dialogue stays crystal clear!
    """
    n = int(round(dur_s * SR))
    score = np.zeros((n, 2), dtype=np.float32)

    # 1. Bowed Low Cello Harmonic Foundation (< 290 Hz)
    chords = [
        (0.00,  6.45, [73.42, 110.00, 146.83], 0.34),  # Act I Wonder: D2 - A2 - D3
        (6.90, 13.80, [58.27,  87.31, 130.81], 0.36),  # Act II Extinction: Bb1 - F2 - C3
        (13.85,19.95, [49.00,  73.42, 116.54], 0.38),  # Act II Burial: G1 - D2 - Bb2
        (20.10,26.90, [65.41,  98.00, 146.83], 0.32),  # Act III Quarry: C2 - G2 - D3
        (26.95,35.00, [73.42, 110.00, 164.81], 0.34),  # Act III 512Ma Sea: D2 - A2 - E3
        (35.05,43.35, [58.27,  87.31, 146.83], 0.34),  # Act III 153 Species: Bb1 - F2 - D3
        (43.40,49.50, [65.41,  98.00, 164.81], 0.32),  # Act III Nerves: C2 - G2 - E3
        (49.55,55.80, [55.00,  82.41, 130.81], 0.33),  # Act IV Refuge: A1 - E2 - C3
        (55.85,60.00, [73.42, 110.00, 146.83], 0.35),  # Act IV Loop Return: D2 - A2 - D3
    ]
    for t0, t1, freqs, gain in chords:
        for fi, fq in enumerate(freqs):
            pad = synth_bowed_warm_cello_pad(fq, dur_s=t1 - t0)
            place_clip(score, pad, t0, gain=gain * (0.82 ** fi))

    # 2. Shimmering Karplus-Strong Plucked Acoustic Harp-Guitar + Rosewood Marimba
    arp_d_dorian = [293.66, 349.23, 440.00, 523.25, 440.00, 349.23, 329.63, 293.66]
    arp_discovery = [293.66, 329.63, 440.00, 587.33, 523.25, 440.00, 349.23, 329.63]

    for wt0, wt1, pat, step_s in [
        (0.00,  6.20, arp_d_dorian,  0.50),
        (20.15,49.30, arp_discovery, 0.50),
        (49.65,59.75, arp_d_dorian,  0.50),
    ]:
        t_cur = wt0
        k = 0
        while t_cur < wt1 - 0.12:
            fq = pat[k % len(pat)]
            pan = -0.34 if (k % 2 == 0) else 0.34
            pluck = synth_karplus_strong_pluck(fq, dur_s=1.05, brightness=0.48, pan=pan, seed=500 + (k % 16))
            place_clip(score, pluck, t_cur, gain=0.28 if (k % 4 == 0) else 0.19, wrap_loop=True)
            if wt0 >= 20.0 and wt1 <= 50.0 and (k % 2 == 0):
                mar = synth_marimba_bar(fq, dur_s=0.52, pan=-pan * 0.7)
                place_clip(score, mar, t_cur, gain=0.16)
            t_cur += step_s
            k += 1

    score = biquad_peaking_eq(score, 1850.0, -4.5, q=0.85)
    score = biquad_high_shelf(score, 9200.0, -3.5, slope=0.8)
    score /= (np.max(np.abs(score)) + 1e-9)
    return score.astype(np.float32)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(EXPORT_DIR, exist_ok=True)

    vo_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    foley_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    impact_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)

    line_timings = []
    captions = []

    # 1. Level & Polish All 9 Dry VO Clips (`voice-02`, 1.000x exact speed, <= 1.0 dB spread!)
    for lid, fname, t0, text in LINES_SPEC:
        raw = load_wav_48k_stereo(os.path.join(RAW_DIR, fname))
        leveled = normalize_and_polish_vo_clip(raw, target_voiced_rms_db=-18.0, max_gap_s=0.18, tighten=True)
        dur = len(leveled) / SR
        t1 = round(t0 + dur, 4)
        assert t1 < DURATION_S - 0.35, f"Line {lid} overruns 60.0s: t1={t1}"
        place_clip(vo_bus, leveled, t0, gain=1.0)
        line_timings.append({
            "id": lid,
            "file": fname,
            "t0": round(t0, 4),
            "t1": t1,
            "f0": int(round(t0 * FPS)),
            "f1": int(round(t1 * FPS)),
            "text": text,
        })
        captions.append({"t0": round(t0, 3), "t1": round(t1, 3), "text": text})
        print(f"[VO] {lid:15s} [{t0:6.3f}..{t1:6.3f}s] dur={dur:5.3f}s")

    # 2. Synthesize Zero-Hiss Hydrostatic Sub-Air + 4-Act Deep-Ocean Score
    sub_air_bus = synth_sub_air_breeze(DURATION_S, seed=512153)
    score_bus = synth_huayuan_4act_ocean_score(DURATION_S)

    # 3. Frame-Locked Chion Synchresis Foley & Impacts
    swim_cues = [0.75, 2.30, 3.90, 28.40, 31.40, 36.40, 40.10, 51.40, 57.40]
    for si, st_t in enumerate(swim_cues):
        place_clip(foley_bus, synth_hydrodynamic_fin_surge(0.74, pan=0.38 * math.sin(si * 1.4), seed=200 + si), st_t, gain=0.28)

    # Pre-Extinction Shepard Suction -> -240 dBFS Vacuum [6.560s, 6.800s] -> Abyssal Extinction Shock (6.83s)!
    VAC_T0, VAC_T1 = 6.560, 6.800
    place_clip(impact_bus, synth_shepard_suction_into_vacuum(dur_s=0.88, seed=6560), VAC_T0 - 0.89, gain=0.40)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=1.65, root_hz=34.65), 6.83, gain=0.52)

    # S03 (14.00..19.45s): Gravity-Driven Submarine Turbidity Mud-Avalanche + Silt Compaction Seal!
    place_clip(impact_bus, synth_submarine_turbidity_avalanche(dur_s=5.45, seed=51200), 14.00, gain=0.72)

    # S04 (20.00..26.80s): Hunan Quarry Transition Whoosh + Steel Chisel Shale Split (21.10s) + Brush Sweep (22.35s)!
    place_clip(foley_bus, synth_strouhal_whoosh(dur_s=0.54, peak_hz=290.0, pan_dir=1.0, seed=701), 19.86, gain=0.24)
    place_clip(foley_bus, synth_geological_rock_split(dur_s=1.85, reverse=False, seed=704), 21.10, gain=0.36)
    place_clip(foley_bus, synth_phisem_brush_and_grains(dur_s=0.52, pan_start=-0.32, pan_end=0.32, seed=705), 22.35, gain=0.25)

    # S05 (26.80s): Continental Slope Deep-Sea Dive Strouhal Whoosh!
    place_clip(foley_bus, synth_strouhal_whoosh(dur_s=0.76, peak_hz=260.0, pan_dir=-1.0, seed=708), 26.75, gain=0.28)

    # S08 (43.40..49.50s): 105mm Stereomicroscope Macro Lock + 3 Delicate Nervous-Tissue Crystalline Modal Pings!
    place_clip(foley_bus, synth_strouhal_whoosh(dur_s=0.48, peak_hz=380.0, pan_dir=1.0, seed=712), 43.35, gain=0.22)
    for idx, nt in enumerate([45.60, 46.75, 47.90]):
        place_clip(foley_bus, synth_osteological_rib_click(freq_hz=920.0 + idx * 140.0, pan=-0.22 + idx * 0.22, seed=81 + idx), nt, gain=0.22)
        place_clip(foley_bus, synth_marimba_bar(587.33 * (1.0 + 0.125 * idx), dur_s=0.62, pan=0.22 - idx * 0.22), nt + 0.03, gain=0.18)

    # 4. Build & Forensically Verify Eargasm Printmaster (-14.2 LUFS, -1.5 dBTP, Zero Buzz, Uniform VO!)
    master_wav = os.path.join(OUT_DIR, "master_mix_huayuan_ultra_v7.wav")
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
    print("\n[HUAYUAN AUDIO EARGASM V7 TELEMETRY]", json.dumps(qa, indent=2))

    shots = [
        {"id": "S01", "f0":    0, "f1":  198, "set": "SHALLOW_REEF",  "lens_mm": 24,  "move": "static"},
        {"id": "S02", "f0":  198, "f1":  408, "set": "SHALLOW_REEF",  "lens_mm": 35,  "move": "push_in"},
        {"id": "S03", "f0":  408, "f1":  596, "set": "SLOPE_BURIAL",  "lens_mm": 35,  "move": "tracking_follow"},
        {"id": "S04", "f0":  596, "f1":  804, "set": "QUARRY_LAB",    "lens_mm": 50,  "move": "truck_lateral"},
        {"id": "S05", "f0":  804, "f1": 1048, "set": "DEEP_REFUGE",   "lens_mm": 24,  "move": "crane_descend"},
        {"id": "S06", "f0": 1048, "f1": 1180, "set": "DEEP_REFUGE",   "lens_mm": 35,  "move": "static"},
        {"id": "S07", "f0": 1180, "f1": 1302, "set": "DEEP_REFUGE",   "lens_mm": 50,  "move": "static"},
        {"id": "S08", "f0": 1302, "f1": 1488, "set": "QUARRY_LAB",    "lens_mm": 105, "move": "probe_macro_glide"},
        {"id": "S09", "f0": 1488, "f1": 1676, "set": "DEEP_REFUGE",   "lens_mm": 35,  "move": "static"},
        {"id": "S10", "f0": 1676, "f1": 1800, "set": "SHALLOW_REEF",  "lens_mm": 24,  "move": "static"},
    ]

    vac_qa = [round(VAC_T0 + 0.025, 3), round(VAC_T1 - 0.025, 3)]
    lock_data = {
        "project": "huayuan-ultra-v7",
        "channel": "extinct-channel",
        "format": "16:9_long",
        "width": 1920,
        "height": 1080,
        "archetype_id": "W03_ABYSSAL_HYDROTHERMAL_DARK",
        "hud_philosophy": "H1_DOCUMENTARY_LOWER_THIRD",
        "science_source": "Zeng et al., Nature (s41586-025-10030-0) — ~512 Ma Huayuan soft-bodied biota, 153 species across 16 groups",
        "voice_id": "voice-02",
        "time_stretch_applied": False,
        "fps": FPS,
        "duration_s": DURATION_S,
        "total_frames": TOTAL_FRAMES,
        "vacuum_window_s": [VAC_T0, VAC_T1],
        "vacuum_qa_window": vac_qa,
        "swim_pulse_times_s": swim_cues,
        "turbidity_window_s": [14.00, 19.45],
        "quarry_chisel_split_s": 21.10,
        "quarry_brush_sweep_s": 22.35,
        "nerve_highlight_times_s": [45.60, 46.75, 47.90],
        "protected_climax_windows_s": [
            [VAC_T0, 6.84],
            [14.00, 19.86],
        ],
        "audio_qa": qa,
        "lines": line_timings,
        "shots": shots,
        "captions": captions,
    }

    lock_path = os.path.join(PROJECT_DIR, "voice-lock-huayuan-ultra-v7.json")
    with open(lock_path, "w", encoding="utf-8") as fh:
        json.dump(lock_data, fh, indent=2)

    write_srt_vtt(
        captions,
        os.path.join(EXPORT_DIR, "Huayuan-Ultra-Monarch-V7.srt"),
        os.path.join(EXPORT_DIR, "Huayuan-Ultra-Monarch-V7.vtt"),
    )
    print(f"[Gate 2 HUAYUAN V7 LOCKED] -> {lock_path}")


if __name__ == "__main__":
    main()
