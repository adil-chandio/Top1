#!/usr/bin/env python3
"""
Gate 2 V14.0 SINGULARITY Cinema Audio Master, Visceral ASMR Foley, 3D Binaural Haas Spatializer
& Cross-Script Spectral-Flux Forced Word Aligner (`projects/dopamine-ka-jaal-v16/build_audio_dopamine_v14.py`).

Script: "DOPAMINE KA JAAL" (The Dopamine Trap) - 3 AM scrolling, dopamine flood, chain rupture, dawn.
Voice: `voice-00` (Urdu masculine narration, `1.000x` exact natural speed, `time_stretch_applied = False`).
Vacuum: derived pre-RUKO window targeting the 75% climax mark (~28.4s / 38.0s).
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
    apply_vacuum_window,
    fade_io,
    load_wav_48k_stereo,
    place_clip,
    write_srt_vtt,
)
from audio_eargasm_v7 import (
    build_and_verify_eargasm_master,
    normalize_and_polish_vo_clip,
    synth_bowed_warm_cello_pad,
    synth_clean_sub_impact,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_shepard_suction_into_vacuum,
    synth_sub_air_breeze,
)
from word_aligner_v10 import apply_burial_lowpass_sweep, compute_frame_audio_envelopes
from audio_spatial_v12 import (
    align_words_spectral_flux_v12,
    binaural_place_3d_clip,
    convolve_acoustic_space,
)
from audio_singularity_v14 import (
    cinematic_sub_braam_horn,
    crisp_mechanical_ratchet_click,
    crystalline_shatter_burst,
    heartbeat_tempo_grid,
    hyper_speed_ramp_whoosh,
    metallic_blade_shing,
    neural_heartbeat_thump,
    reverse_suction_vacuum_drop,
    tactile_paper_dossier_snap,
    visceral_wet_squelch,
)

RAW_DIR = "/home/user/Top1/voice/dopamine-ka-jaal-v16"
OUT_DIR = "/tmp/dopamine_ka_jaal_v16"
PROJECT_DIR = "/home/user/Top1/projects/dopamine-ka-jaal-v16"
EXPORT_DIR = "/home/user/Top1/exports/dopamine-ka-jaal-v16"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PROJECT_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)


def trim_and_tighten_clip(wav: np.ndarray, max_internal_pause_s: float = 0.11, thresh: float = 0.0020) -> np.ndarray:
    mono_sq = np.mean(wav ** 2, axis=1)
    win = int(0.012 * SR)
    rms = np.sqrt(np.convolve(mono_sq, np.ones(win, dtype=np.float32) / win, mode="same"))
    voiced = np.flatnonzero(rms > thresh)
    if len(voiced) == 0:
        return wav
    s0 = max(0, int(voiced[0]) - int(0.022 * SR))
    s1 = min(len(wav), int(voiced[-1]) + int(0.036 * SR))
    seg = wav[s0:s1]

    seg_rms = rms[s0:s1]
    is_sil = seg_rms <= thresh
    max_sil_samples = int(round(max_internal_pause_s * SR))
    fade_n = int(0.008 * SR)
    chunks = []
    i = 0
    n = len(seg)
    while i < n:
        if not is_sil[i]:
            j = i + 1
            while j < n and not is_sil[j]:
                j += 1
            chunks.append(seg[i:j])
            i = j
        else:
            j = i + 1
            while j < n and is_sil[j]:
                j += 1
            sil_len = j - i
            if sil_len <= max_sil_samples:
                chunks.append(seg[i:j])
            else:
                keep = seg[i: i + max_sil_samples].copy()
                if len(keep) > 2 * fade_n:
                    keep[:fade_n] *= np.linspace(1.0, 0.25, fade_n)[:, None]
                    keep[-fade_n:] *= np.linspace(0.25, 1.0, fade_n)[:, None]
                chunks.append(keep)
            i = j
    return np.concatenate(chunks, axis=0).astype(np.float32)


def main() -> None:
    line_specs = [
        {
            "id": "L00_HOOK_3AM",
            "file": "vo_L00_hook.wav",
            "gap_after_s": 0.19,
            "roman_words": ["RAAT", "KE", "TEEN", "BAJ", "RAHE", "HAIN.", "TUM", "SO", "NAHI", "RAHE,", "TUM", "SCROLL", "KAR", "RAHE", "HO."],
        },
        {
            "id": "L01_TRAP_JAAL",
            "file": "vo_L01_trap.wav",
            "gap_after_s": 0.19,
            "roman_words": ["YEH", "BISTAR", "NAHI,", "YEH", "JAAL", "HAI.", "AUR", "TUM", "ISKE", "BEECHON-BEECH", "PHANSE", "HO."],
        },
        {
            "id": "L02_DROPS_RAGON",
            "file": "vo_L02_drops.wav",
            "gap_after_s": 0.19,
            "roman_words": ["HAR", "SWIPE", "PAR", "DOPAMINE", "KA", "EK", "QATRA", "TUMHARI", "RAGON", "MEIN", "UTAR", "JATA", "HAI."],
        },
        {
            "id": "L03_CHAIN_KARI",
            "file": "vo_L03_chain.wav",
            "gap_after_s": 0.20,
            "roman_words": ["PEHLI", "KARI,", "DOOSRI", "KARI,", "TEESRI", "KARI.", "ZANJEER", "MAZBOOT", "HO", "RAHI", "HAI."],
        },
        {
            "id": "L04_PRICE_QEEMAT",
            "file": "vo_L04_price.wav",
            "gap_after_s": 0.20,
            "roman_words": ["CHAAR", "GHANTE,", "SAINTEES", "MINUTE.", "AAJ", "KI", "RAAT", "KI", "QEEMAT", "VASOOL", "HO", "CHUKI", "HAI."],
        },
        {
            "id": "L05_PRESSURE_SCREEN",
            "file": "vo_L05_pressure.wav",
            "gap_after_s": 2.24,  # V14-retune: +0.36s dread-hold restores 75.0% vacuum with regen VO (dread braam + strain fills it, no dead air!)
            "roman_words": ["DABAO", "BARH", "RAHA", "HAI.", "NEEND", "MAR", "CHUKI.", "AB", "SIRF", "SCREEN", "ZINDA", "HAI."],
        },
        {
            "id": "L06_RUKO_PIVOT",
            "file": "vo_L06_ruko.wav",
            "gap_after_s": 1.60,  # Bullet-time rupture air: the money-shot breathes here
            "roman_words": ["RUKO."],
        },
        {
            "id": "L07_DAWN_SUBAH",
            "file": "vo_L07_dawn.wav",
            "gap_after_s": 1.40,  # Calm dawn tail to fill the seamless loop
            "roman_words": ["PHONE", "NEECHE", "RAKHO.", "EK", "GEHRA", "SAANS", "LO.", "SUBAH", "TUMHARA", "INTEZAAR", "KAR", "RAHI", "HAI."],
        },
    ]

    polished_clips = []
    cursor_s = 0.03  # V14: voiceover attacks almost immediately at t = 0.00s!
    line_timings = []
    word_tokens = []
    words_by_line = {}

    for spec in line_specs:
        wav_path = os.path.join(RAW_DIR, spec["file"])
        raw_st = load_wav_48k_stereo(wav_path)
        tight_st = trim_and_tighten_clip(raw_st, max_internal_pause_s=0.11)
        pol_st = normalize_and_polish_vo_clip(tight_st, target_voiced_rms_db=-18.0, tighten=False)
        dur_s = len(pol_st) / float(SR)
        t0 = round(cursor_s, 4)
        t1 = round(cursor_s + dur_s, 4)

        mono = 0.5 * (pol_st[:, 0] + pol_st[:, 1])
        aligned = align_words_spectral_flux_v12(mono, spec["roman_words"], t0, sr=SR, line_id=spec["id"])
        words_by_line[spec["id"]] = aligned
        word_tokens.extend(aligned)

        line_timings.append(
            {
                "id": spec["id"],
                "t0": round(t0, 3),
                "t1": round(t1, 3),
                "dur": round(dur_s, 3),
                "text": " ".join(spec["roman_words"]),
            }
        )
        polished_clips.append((t0, pol_st))
        cursor_s = t1 + spec["gap_after_s"]

    # Lock total duration to 38.0s (1,140 frames @ 30fps); expand only if VO overflows.
    TOTAL_FRAMES = max(1140, int(math.ceil(cursor_s * FPS / 30.0) * 30))
    DURATION_S = round(TOTAL_FRAMES / float(FPS), 3)
    total_samples = int(round(DURATION_S * SR))

    L = {item["id"]: item for item in line_timings}

    # THE 75% Villeneuve Vacuum: reverse-suction drop right before the pivot word "RUKO."
    VAC_T0 = round(L["L06_RUKO_PIVOT"]["t0"] - 0.28, 3)  # Explicit: vacuum kisses the pivot word
    VAC_T1 = round(L["L06_RUKO_PIVOT"]["t0"] - 0.015, 3)
    rupture_t = round(L["L06_RUKO_PIVOT"]["t0"] + 0.04, 3)

    # Assemble VO bus (with a breath of dawn air on the closing line)
    vo_bus = np.zeros((total_samples, 2), dtype=np.float32)
    score_bus = np.zeros((total_samples, 2), dtype=np.float32)
    foley_bus = np.zeros((total_samples, 2), dtype=np.float32)
    impact_bus = np.zeros((total_samples, 2), dtype=np.float32)
    for t0, clip in polished_clips:
        place_clip(vo_bus, clip, t0, gain=1.0)

    # Sub-air zero-hiss pink turbulence (< 220 Hz)
    sub_air_bus = synth_sub_air_breeze(DURATION_S, seed=1401) * 0.55

    # =========================================================================
    # 4-ACT D-MINOR SCORE (D2=73.42, C2=65.41, Bb1=58.27, A2=110.0, D3=146.83)
    # =========================================================================
    # Act I (0 .. L02 end): Hollow void drone + sparse glass plucks + ticking dread
    place_clip(score_bus, synth_bowed_warm_cello_pad(65.41, dur_s=L["L02_DROPS_RAGON"]["t1"]), 0.0, gain=0.30)
    pluck_a1 = [293.66, 349.23, 440.00, 392.00, 349.23, 293.66, 261.63, 329.63]
    for pi, t_pl in enumerate(np.linspace(0.4, L["L02_DROPS_RAGON"]["t1"] - 0.2, 12)):
        hz = pluck_a1[pi % len(pluck_a1)]
        place_clip(score_bus, synth_karplus_strong_pluck(hz, dur_s=1.2, pan=(-0.2 if pi % 2 == 0 else 0.2), seed=40 + pi), float(t_pl), gain=0.16)

    # Act II (L03 .. VAC): Chained ratchet ostinato + suspense fifth + Shepard suction
    act2_dur = max(1.5, VAC_T0 - L["L03_CHAIN_KARI"]["t0"])
    place_clip(score_bus, synth_bowed_warm_cello_pad(110.00, dur_s=act2_dur), L["L03_CHAIN_KARI"]["t0"], gain=0.30)
    t_ost = L["L03_CHAIN_KARI"]["t0"] + 0.1
    while t_ost < VAC_T0 - 0.9:
        place_clip(foley_bus, fade_io(crisp_mechanical_ratchet_click(n_clicks=1, metallic=0.3, seed=int(t_ost * 91) % 997), 0.001, 0.01), t_ost, gain=0.10)
        t_ost += 0.62
    place_clip(impact_bus, synth_shepard_suction_into_vacuum(dur_s=0.92, seed=1414), max(0.1, VAC_T0 - 0.94), gain=0.42)
    # V14 reverse-suction riser whose exact digital silence lands precisely on VAC_T0!
    suction = reverse_suction_vacuum_drop(riser_s=0.72, silence_hold_s=0.26, f_base_hz=130.0, seed=1404)
    place_clip(impact_bus, suction, VAC_T0 - 0.72, gain=0.55)

    # Act III (rupture .. L06 end + tail): Rupture braam + detuned grief cello
    place_clip(impact_bus, cinematic_sub_braam_horn(duration_s=1.85, f0_hz=55.0), rupture_t, gain=0.52)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=1.18, root_hz=36.71), rupture_t, gain=0.50)
    grief_dur = max(1.0, L["L06_RUKO_PIVOT"]["t1"] + 1.6 - rupture_t)
    place_clip(score_bus, synth_bowed_warm_cello_pad(58.27, dur_s=grief_dur), rupture_t, gain=0.36)
    place_clip(score_bus, synth_karplus_strong_pluck(58.27 * 4.0, dur_s=min(1.6, grief_dur), pan=0.18), rupture_t + 0.18, gain=0.20)

    # Act IV (L07 .. End): Dawn resolution pad + marimba heartbeat, convolved with open courtyard air
    dawn_dur = max(1.2, DURATION_S - L["L07_DAWN_SUBAH"]["t0"])
    dawn_pad = synth_bowed_warm_cello_pad(73.42, dur_s=dawn_dur) + 0.55 * synth_bowed_warm_cello_pad(146.83, dur_s=dawn_dur)
    dawn_pad = convolve_acoustic_space(dawn_pad, preset="courtyard_dusk", wet=0.34, sr=SR)
    place_clip(score_bus, dawn_pad, L["L07_DAWN_SUBAH"]["t0"], gain=0.34)
    place_clip(foley_bus, synth_marimba_bar(293.66, dur_s=1.1, pan=0.0), L["L07_DAWN_SUBAH"]["t0"], gain=0.16)
    place_clip(foley_bus, synth_marimba_bar(220.00, dur_s=1.2, pan=0.0), L["L07_DAWN_SUBAH"]["t0"] + 1.9, gain=0.13)

    # =========================================================================
    # V14 VISCERAL ASMR + 3D BINAURAL HAAS OBJECT FOLEY (frame-locked to VO words)
    # =========================================================================
    w_l00 = words_by_line["L00_HOOK_3AM"]
    w_l02 = words_by_line["L02_DROPS_RAGON"]
    w_l03 = words_by_line["L03_CHAIN_KARI"]
    w_l04 = words_by_line["L04_PRICE_QEEMAT"]
    w_l05 = words_by_line["L05_PRESSURE_SCREEN"]

    # 1. Neural wet-squelch dopamine drops across S01 hook + S05 river (Zack D.)
    for di, wkey in enumerate((1, 4, 7, 10)):
        wt = w_l00[min(wkey, len(w_l00) - 1)]["t0"]
        binaural_place_3d_clip(foley_bus, visceral_wet_squelch(duration_s=0.24, viscosity=0.7, seed=1500 + di),
                               wt, pos_xyz=(-0.5 + 0.3 * di, 0.1, -0.9), gain=0.30, sr=SR)
    for di, wkey in enumerate((3, 6, 9)):
        wt = w_l02[min(wkey, len(w_l02) - 1)]["t0"]
        binaural_place_3d_clip(foley_bus, visceral_wet_squelch(duration_s=0.20, viscosity=0.55, seed=1510 + di),
                               wt, pos_xyz=(0.4 - 0.3 * di, -0.1, -1.1), gain=0.24, sr=SR)

    # 2. Chain-link ratchet snaps on PEHLI / DOOSRI / TEESRI + 4th-link strain (Ali Abdaal totem)
    chain_snaps = []
    for ci, wkey in enumerate((0, 2, 4)):
        wt = w_l03[min(wkey, len(w_l03) - 1)]["t0"]
        chain_snaps.append(round(wt, 3))
        binaural_place_3d_clip(foley_bus, crisp_mechanical_ratchet_click(n_clicks=2, spacing_s=0.05, metallic=0.65, seed=1520 + ci),
                               wt, pos_xyz=(0.55, -0.1, -1.2), gain=0.42, sr=SR)
    strain_t = w_l05[7]["t0"]  # "SIRF" - the 4th link strains under vertigo
    binaural_place_3d_clip(foley_bus, crisp_mechanical_ratchet_click(n_clicks=3, spacing_s=0.07, metallic=0.8, seed=1529),
                           strain_t, pos_xyz=(0.55, -0.1, -1.2), gain=0.34, sr=SR)

    # 2b. Pre-vacuum dread-hold: the 4th link strains twice more as suction peaks (fills the intentional 1.5s dramatic gap)
    for di, dt in enumerate((0.45, 0.95, 1.45)):
        dread_t = VAC_T0 - 1.83 + dt
        if dread_t > L["L05_PRESSURE_SCREEN"]["t1"]:
            binaural_place_3d_clip(foley_bus, crisp_mechanical_ratchet_click(n_clicks=2, spacing_s=0.06, metallic=0.85, seed=1535 + di),
                                   dread_t, pos_xyz=(0.55, -0.1, -1.2), gain=0.30, sr=SR)
    place_clip(impact_bus, cinematic_sub_braam_horn(duration_s=1.9, f0_hz=49.0), VAC_T0 - 1.83, gain=0.34)

    # 3. Dossier paper snaps + highlighter shing on the screen-time verdict (MagnatesMedia)
    snap1_t = w_l04[0]["t0"]
    snap2_t = w_l04[4]["t0"]
    binaural_place_3d_clip(foley_bus, tactile_paper_dossier_snap(seed=1530), snap1_t, pos_xyz=(-0.9, 0.2, -1.6), gain=0.36, sr=SR)
    binaural_place_3d_clip(foley_bus, tactile_paper_dossier_snap(seed=1531), snap2_t, pos_xyz=(0.9, 0.2, -1.6), gain=0.36, sr=SR)
    binaural_place_3d_clip(foley_bus, metallic_blade_shing(duration_s=0.4, f_root_hz=1750.0), snap2_t + 0.12,
                           pos_xyz=(0.0, 0.3, -1.4), gain=0.13, sr=SR)

    # 4. S12 fracture crack igniting right at the vacuum cliff edge
    binaural_place_3d_clip(foley_bus, metallic_blade_shing(duration_s=0.55, f_root_hz=1480.0), VAC_T1 - 0.10,
                           pos_xyz=(0.3, 0.0, -0.9), gain=0.30, sr=SR)

    # 5. Rupture: crystalline phone-glass shatter + exact 240 Hz bake collisions if available
    binaural_place_3d_clip(foley_bus, crystalline_shatter_burst(duration_s=0.62, n_shards=18, seed=1540),
                           rupture_t, pos_xyz=(-0.3, 0.3, -1.2), gain=0.46, sr=SR)
    binaural_place_3d_clip(foley_bus, crystalline_shatter_burst(duration_s=0.5, n_shards=12, seed=1541),
                           rupture_t + 0.16, pos_xyz=(0.7, -0.1, -1.7), gain=0.30, sr=SR)
    phys_json = os.path.join(PROJECT_DIR, "assets_glb", "physics_bake_v14.json")
    if os.path.isfile(phys_json):
        with open(phys_json, "r", encoding="utf-8") as pf:
            pmeta = json.load(pf)
        for ci, ev in enumerate(pmeta.get("ruptureShards", {}).get("collisions", [])[:14]):
            ct = float(ev["tGlobal"])
            if rupture_t < ct < DURATION_S - 0.4:
                px = float(ev.get("x", -0.8 + 0.25 * (ci % 7)))
                pz = float(ev.get("z", -1.5))
                ping = crystalline_shatter_burst(duration_s=0.22, n_shards=4, seed=1600 + ci)
                binaural_place_3d_clip(foley_bus, ping, ct, pos_xyz=(px, -0.5, pz), gain=0.16, sr=SR)
    # Fallback deterministic shard schedule (replaced by exact bake on rebuild)
    for ci, dt in enumerate((0.31, 0.47, 0.62, 0.83, 1.05)):
        ct = rupture_t + dt
        if ct < DURATION_S - 0.4 and not os.path.isfile(phys_json):
            ping = crystalline_shatter_burst(duration_s=0.22, n_shards=4, seed=1600 + ci)
            binaural_place_3d_clip(foley_bus, ping, ct, pos_xyz=(-0.8 + 0.35 * ci, -0.5, -1.5), gain=0.16, sr=SR)

    # 6. Speed-ramp whooshes on portal dives + rupture orbit + loop crane
    place_clip(foley_bus, hyper_speed_ramp_whoosh(duration_s=0.34, pan_start=-0.6, pan_end=0.6, seed=1550),
               L["L01_TRAP_JAAL"]["t0"] - 0.05, gain=0.30)
    place_clip(foley_bus, hyper_speed_ramp_whoosh(duration_s=0.38, pan_start=-0.75, pan_end=0.75, seed=1551),
               L["L02_DROPS_RAGON"]["t0"] - 0.05, gain=0.34)
    place_clip(foley_bus, hyper_speed_ramp_whoosh(duration_s=0.36, pan_start=0.7, pan_end=-0.7, seed=1552),
               rupture_t + 0.05, gain=0.36)

    # 7. Emotional braams: void reveal + flood breach dread (rupture braam already in Act III)
    place_clip(impact_bus, cinematic_sub_braam_horn(duration_s=1.6, f0_hz=49.0), L["L01_TRAP_JAAL"]["t0"], gain=0.40)
    place_clip(impact_bus, cinematic_sub_braam_horn(duration_s=1.85, f0_hz=55.0), L["L05_PRESSURE_SCREEN"]["t0"], gain=0.44)

    # V16-A: whoosh stinger on every line attack (cut-glue) + RUKO verdict sub-drop
    for wi, lid in enumerate(("L03_CHAIN_KARI", "L04_PRICE_QEEMAT", "L05_PRESSURE_SCREEN", "L06_RUKO_PIVOT", "L07_DAWN_SUBAH")):
        wt0 = L[lid]["t0"] - 0.05
        if wt0 > 0.05:
            sgn = -0.7 if wi % 2 == 0 else 0.7
            place_clip(foley_bus, hyper_speed_ramp_whoosh(duration_s=0.30, pan_start=sgn, pan_end=-sgn, seed=1560 + wi), wt0, gain=0.22)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=1.05, root_hz=30.87), L["L06_RUKO_PIVOT"]["t0"], gain=0.50)

    # 8. Neural heartbeat grid accelerating into the 76% peak, muted inside the vacuum
    for bt in heartbeat_tempo_grid(DURATION_S, bpm_start=64.0, bpm_peak=118.0, peak_at_ratio=0.76,
                                   silence_windows=[(VAC_T0 - 0.05, VAC_T1 + 0.05)]):
        if bt < VAC_T0 - 0.1 or bt > rupture_t + 2.2:
            gain = 0.30 if bt > L["L04_PRICE_QEEMAT"]["t0"] else 0.20
            binaural_place_3d_clip(foley_bus, neural_heartbeat_thump(bpm=72.0, beats=1), bt,
                                   pos_xyz=(0.0, -0.2, -0.8), gain=gain, sr=SR)

    # Void-chamber early reflections on foley (tight dead room, zero wash)
    foley_bus = convolve_acoustic_space(foley_bus, preset="lonely_room_clock", wet=0.16, sr=SR)

    # Silk low-pass (< 1950 Hz) + Pre-Vacuum Psychoacoustic Burial/Drowning Muffle Sweep!
    sos_silk = signal.butter(4, 1750.0 / (SR * 0.5), btype="low", output="sos")
    score_bus = signal.sosfilt(sos_silk, np.tanh(score_bus / 0.38) * 0.38, axis=0).astype(np.float32)
    foley_bus = signal.sosfilt(sos_silk, np.tanh(foley_bus / 0.36) * 0.36, axis=0).astype(np.float32)

    apply_burial_lowpass_sweep(score_bus, VAC_T0 - 1.15, VAC_T0 - 0.02, sr=SR, f_hi=1900.0, f_lo=210.0)
    apply_burial_lowpass_sweep(foley_bus, VAC_T0 - 1.15, VAC_T0 - 0.02, sr=SR, f_hi=1900.0, f_lo=210.0)

    impact_bus = signal.sosfilt(sos_silk, np.tanh((impact_bus * 0.68) / 0.35) * 0.35, axis=0).astype(np.float32)
    # V16-A: scripted sidechain dips — score ducks under rupture / vacuum cliff / RUKO verdict
    for dip_t, dip_depth, dip_w in ((rupture_t, 0.50, 0.45), (VAC_T0, 0.55, 0.60), (L["L06_RUKO_PIVOT"]["t0"], 0.45, 0.40)):
        dc = int(round(dip_t * SR))
        hw = int(round(dip_w * SR))
        s0, s1 = max(0, dc - hw), min(len(score_bus), dc + hw)
        if s1 > s0:
            tri = 1.0 - dip_depth * np.maximum(0.0, 1.0 - np.abs(np.arange(s1 - s0) - (dc - s0)) / max(1, hw))
            score_bus[s0:s1] *= tri.astype(np.float32)[:, None]
    sub_air_bus = signal.sosfilt(sos_silk, sub_air_bus * 0.14, axis=0).astype(np.float32)

    master_wav = f"{EXPORT_DIR}/master_mix_dopamine_v16.wav"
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

    # Fade loop seam [0..35ms] and [end-65ms..end] so frame 0/N-1 audio env = 0!
    m_st, _ = sf.read(master_wav, dtype="float32")
    apply_vacuum_window(m_st, VAC_T0, VAC_T1)
    fade_n0 = int(0.035 * SR)
    fade_n1 = int(0.065 * SR)
    m_st[:fade_n0] *= np.linspace(0.0, 1.0, fade_n0, dtype=np.float32)[:, None]
    m_st[-fade_n1:] *= np.linspace(1.0, 0.0, fade_n1, dtype=np.float32)[:, None]
    sf.write(master_wav, m_st, SR, subtype="PCM_24")

    frame_audio_env = compute_frame_audio_envelopes(m_st, TOTAL_FRAMES, fps=FPS, sr=SR)
    frame_audio_env[0] = [0.0, 0.0]
    frame_audio_env[-1] = [0.0, 0.0]

    # =========================================================================
    # 15 RETENTION SHOTS LOCKED TO EXACT SPOKEN PHRASE BOUNDARIES
    # =========================================================================
    def s_to_f(sec: float) -> int:
        return max(0, min(TOTAL_FRAMES, int(round(sec * FPS))))

    f_s02 = s_to_f(L["L01_TRAP_JAAL"]["t0"] - 0.10)
    f_s03 = s_to_f(words_by_line["L01_TRAP_JAAL"][6]["t0"] - 0.06)
    f_s04 = s_to_f(L["L02_DROPS_RAGON"]["t0"] - 0.10)
    f_s05 = s_to_f(w_l02[6]["t0"] - 0.06)
    f_s06 = s_to_f(L["L03_CHAIN_KARI"]["t0"] - 0.10)
    f_s07 = s_to_f(w_l03[4]["t0"] - 0.06)
    f_s08 = s_to_f(L["L04_PRICE_QEEMAT"]["t0"] - 0.10)
    f_s09 = s_to_f(w_l04[4]["t0"] - 0.06)
    f_s10 = s_to_f(L["L05_PRESSURE_SCREEN"]["t0"] - 0.10)
    f_s11 = s_to_f(w_l05[7]["t0"] - 0.06)
    f_s12 = s_to_f(VAC_T0 - 0.55)
    f_s13 = s_to_f(L["L06_RUKO_PIVOT"]["t0"] - 0.03)
    f_s14 = s_to_f(L["L07_DAWN_SUBAH"]["t0"] - 0.06)
    f_s15 = s_to_f(words_by_line["L07_DAWN_SUBAH"][7]["t0"] - 0.06)

    raw_cuts = [0, f_s02, f_s03, f_s04, f_s05, f_s06, f_s07, f_s08, f_s09, f_s10, f_s11, f_s12, f_s13, f_s14, f_s15, TOTAL_FRAMES]
    cuts = [raw_cuts[0]]
    for c in raw_cuts[1:]:
        cuts.append(max(c, cuts[-1] + 20))  # Enforce >= 20-frame (0.67s) minimum shot length
    cuts[-1] = TOTAL_FRAMES

    shot_ids = [
        "S01_SKULL_MACRO_HOOK",
        "S02_VOID_PULLBACK_REVEAL",
        "S03_FACE_PHONE_GLOW",
        "S04_SOCKET_PORTAL_DIVE",
        "S05_RIVER_RIBBONS_MECHANISM",
        "S06_WRIST_LINK_SNAP",
        "S07_CHAIN_TALLY_SPAN",
        "S08_DOSSIER_RING_ORBIT",
        "S09_MASTER_TOTAL_CARD",
        "S10_BREACHING_FLOOD",
        "S11_VERTIGO_DOLLY_STRETCH",
        "S12_VACUUM_FINAL_LINK",
        "S13_RUPTURE_BULLET_TIME",
        "S14_DAWN_STANDING_FREE",
        "S15_GOLDEN_LOOP_RETURN",
    ]
    shots = []
    for idx, sid in enumerate(shot_ids):
        a, b = cuts[idx], cuts[idx + 1]
        shots.append(
            {
                "id": sid,
                "f0": a,
                "f1": b,
                "t0": round(a / float(FPS), 3),
                "t1": round(b / float(FPS), 3),
            }
        )

    srt_entries = []
    for lt in line_timings:
        srt_entries.append({"t0": lt["t0"], "t1": lt["t1"], "text": lt["text"]})

    write_srt_vtt(
        srt_entries,
        f"{EXPORT_DIR}/Dopamine-Ka-Jaal-V16.srt",
        f"{EXPORT_DIR}/Dopamine-Ka-Jaal-V16.vtt",
    )

    protected_climax = [[round(VAC_T0 - 0.2, 3), round(DURATION_S, 3)]]

    lock_data = {
        "project": "dopamine-ka-jaal-v16",
        "edition": "V16.0-MONARCH-INVINCIBLE",
        "physics_engine": "cannon-es-240Hz-rupture",
        "archetype_id": "W20_STARK_CHIAROSCURO_VOID_SPOTLIGHT",
        "hud_philosophy": "H2_DIEGETIC_IN_WORLD",
        "voice_id": "voice-00",
        "language": "ur",
        "time_stretch_applied": False,
        "fps": FPS,
        "duration_s": DURATION_S,
        "total_frames": TOTAL_FRAMES,
        "vacuum_window_s": [VAC_T0, VAC_T1],
        "vacuum_qa_window": [round(VAC_T0 + 0.025, 3), round(VAC_T1 - 0.025, 3)],
        "vacuum_pct": round(100.0 * VAC_T0 / DURATION_S, 2),
        "rupture_t": rupture_t,
        "rupture_f": s_to_f(rupture_t),
        "chain_snap_times": chain_snaps,
        "chain_strain_t": round(strain_t, 3),
        "dossier_snap_times": [round(snap1_t, 3), round(snap2_t, 3)],
        "protected_climax_windows_s": protected_climax,
        "audio_qa": qa,
        "lines": line_timings,
        "shots": shots,
        "word_tokens": word_tokens,
        "words_by_line": words_by_line,
        "frame_audio_env": frame_audio_env,
    }

    lock_path = f"{PROJECT_DIR}/voice-lock-dopamine-v16.json"
    with open(lock_path, "w", encoding="utf-8") as fh:
        json.dump(lock_data, fh, indent=2, ensure_ascii=False)

    print("\n[V16 AUDIO TELEMETRY]", json.dumps(qa, indent=2))
    print(f"[V16 VOICE LOCK READY] -> {lock_path} | duration={DURATION_S}s ({TOTAL_FRAMES}f) | words={len(word_tokens)} | vacuum={VAC_T0}-{VAC_T1}s ({100.0*VAC_T0/DURATION_S:.1f}%)")
    for s in shots:
        print(f"  {s['id']:32s} f=[{s['f0']:4d}..{s['f1']:4d})  t=[{s['t0']:6.3f}..{s['t1']:6.3f}s]")


if __name__ == "__main__":
    main()
