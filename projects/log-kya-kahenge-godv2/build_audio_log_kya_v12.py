#!/usr/bin/env python3
"""
Gate 2 GOD V2 (V12.0) Cinema Audio Master, 3D Binaural Haas Spatializer, Velvet-Noise Room Convolution
& Cross-Script Spectral-Flux Forced Word Aligner (`projects/log-kya-kahenge-godv2/build_audio_log_kya_v12.py`).

Script: "Log Kya Kahenge... Akhir me sab bas yehi kehte hen, acha insan tha, إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ"
Voice: `voice-01` (Urdu soulful masculine narration, `1.000x` exact natural speed, `time_stretch_applied = False`).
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
)

RAW_DIR = "/tmp/log_kya_kahenge_v12/raw_vo"
OUT_DIR = "/tmp/log_kya_kahenge_v12"
PROJECT_DIR = "/home/user/Top1/projects/log-kya-kahenge-godv2"
EXPORT_DIR = "/home/user/Top1/exports/log-kya-kahenge-godv2"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PROJECT_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)


def trim_and_tighten_clip(wav: np.ndarray, max_internal_pause_s: float = 0.14, thresh: float = 0.0020) -> np.ndarray:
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
                keep = seg[i : i + max_sil_samples].copy()
                if len(keep) > 2 * fade_n:
                    keep[:fade_n] *= np.linspace(1.0, 0.25, fade_n)[:, None]
                    keep[-fade_n:] *= np.linspace(0.25, 1.0, fade_n)[:, None]
                chunks.append(keep)
            i = j
    return np.concatenate(chunks, axis=0).astype(np.float32)


def synth_clock_tick_mono(accent: bool = False, seed: int = 1) -> np.ndarray:
    """Crisp mechanical pendulum pocket-watch / wall-clock tick (modal brass escapement)."""
    n = int(0.055 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f1 = 1480.0 if accent else 1190.0
    f2 = 2320.0 if accent else 1880.0
    sig = (
        0.55 * np.sin(2.0 * math.pi * f1 * t) * np.exp(-t * 145.0)
        + 0.32 * np.sin(2.0 * math.pi * f2 * t) * np.exp(-t * 220.0)
        + 0.22 * np.sin(2.0 * math.pi * 420.0 * t) * np.exp(-t * 85.0)
    )
    return fade_io(sig.astype(np.float32), 0.001, 0.012)


def synth_rain_droplet_plip(freq_hz: float = 760.0, seed: int = 10) -> np.ndarray:
    """Discrete PhISEM/Minnaert raindrop landing on terracotta chhat puddle (zero broadband hiss!)."""
    n = int(0.075 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f_chirp = freq_hz * (1.0 + 0.42 * (1.0 - np.exp(-t * 55.0)))
    phase = 2.0 * math.pi * np.cumsum(f_chirp) / SR
    sig = 0.48 * np.sin(phase) * np.exp(-t * 68.0) + 0.18 * np.sin(2.0 * math.pi * 240.0 * t) * np.exp(-t * 42.0)
    return fade_io(sig.astype(np.float32), 0.001, 0.018)


def synth_voronoi_glass_shatter_mono(dur_s: float = 1.25, seed: int = 99) -> np.ndarray:
    """Inharmonic free-plate glass & brass monolith fracture + sub-crack thump (< 2.2 kHz clean modal bells)."""
    rng = np.random.default_rng(seed)
    n = int(dur_s * SR)
    out = np.zeros(n, dtype=np.float64)
    t = np.arange(n, dtype=np.float64) / SR
    # Deep structural monolith crack
    out += 0.65 * np.sin(2.0 * math.pi * (88.0 * np.exp(-t * 6.5) + 34.0) * t) * np.exp(-t * 5.2)
    # 22 discrete crystalline modal shard pings across 1.1s Bullet-Time window
    modes = [540.0, 790.0, 1120.0, 1460.0, 1740.0]
    for k in range(22):
        onset = int(rng.uniform(0.0, min(0.85, dur_s * 0.7)) * SR)
        m_len = min(n - onset, int(0.28 * SR))
        if m_len <= 32:
            continue
        mt = np.arange(m_len, dtype=np.float64) / SR
        f0 = float(rng.choice(modes)) * float(rng.uniform(0.92, 1.10))
        shard = (
            0.34 * np.sin(2.0 * math.pi * f0 * mt) * np.exp(-mt * 16.0)
            + 0.18 * np.sin(2.0 * math.pi * (f0 * 1.52) * mt) * np.exp(-mt * 26.0)
        )
        out[onset : onset + m_len] += shard
    return fade_io(np.tanh(out).astype(np.float32), 0.003, 0.08)


def synth_heavy_stone_burden_thud(freq_hz: float = 78.0) -> np.ndarray:
    n = int(0.42 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f_env = freq_hz * np.exp(-t * 9.0) + 36.0
    ph = 2.0 * math.pi * np.cumsum(f_env) / SR
    sig = 0.72 * np.sin(ph) * np.exp(-t * 8.5) + 0.25 * np.sin(2.0 * math.pi * 168.0 * t) * np.exp(-t * 24.0)
    return fade_io(sig.astype(np.float32), 0.002, 0.06)


def synth_nostalgic_shehnai_echo(freq_hz: float = 293.66, dur_s: float = 2.2) -> np.ndarray:
    """Warm, distant, low-passed nostalgic South Asian wedding reed melody heard from decades away."""
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    vib = 1.0 + 0.008 * np.sin(2.0 * math.pi * 5.2 * t)
    ph = 2.0 * math.pi * np.cumsum(freq_hz * vib) / SR
    sig = 0.42 * np.sin(ph) + 0.28 * np.sin(2.0 * ph) + 0.16 * np.sin(3.0 * ph)
    env = np.sin(np.clip(t / dur_s, 0.0, 1.0) * math.pi) ** 0.8
    sos = signal.butter(3, 1150.0 / (SR * 0.5), btype="low", output="sos")
    filt = signal.sosfilt(sos, sig * env)
    return np.stack([filt, filt * 0.94], axis=1).astype(np.float32)


def main() -> None:
    line_specs = [
        {
            "id": "L01_HOOK_LOG_KYA",
            "file": "vo_01.wav",
            "gap_after_s": 0.24,
            "roman_words": ["LOG", "KYA", "KAHENGE?", "YEH", "SAWAL", "NA", "UNSE", "JAAKE", "POOCHNA,"],
        },
        {
            "id": "L02_SHAADI_ZINDAGI",
            "file": "vo_02.wav",
            "gap_after_s": 0.25,
            "roman_words": [
                "JINKI", "SHAADI", "HOGAI,", "JINKE", "BACHE", "HEN,",
                "JINKI", "SAARI", "ZINDAGI", "GUZAR", "GAI",
                "UNHI", "LOGON", "KI", "BAAT", "MAAN", "MAAN", "KAR.",
            ],
        },
        {
            "id": "L03_AGAR_SAWAL_KAROGE",
            "file": "vo_03.wav",
            "gap_after_s": 0.24,
            "roman_words": ["AB", "AGAR", "AAP", "UNSE", "SAWAL", "KAROGE", "NA,", "LOG", "KYA", "KAHENGE?"],
        },
        {
            "id": "L04_JAWAB_ME_BATATA",
            "file": "vo_04.wav",
            "gap_after_s": 0.26,  # Vacuum 1 right before "Dekh Bhai, koi kuch nahi kehta!"
            "roman_words": ["UNKA", "JAWAB", "PATA", "HA", "KYA", "HOGA?", "ME", "BATATA", "HUN."],
        },
        {
            "id": "L05_KOI_KUCH_NAHI",
            "file": "vo_05.wav",
            "gap_after_s": 0.24,
            "roman_words": ["DEKH", "BHAI,", "KOI", "KUCH", "NAHI", "KEHTA."],
        },
        {
            "id": "L06_TU_KESA_HA",
            "file": "vo_06.wav",
            "gap_after_s": 0.24,
            "roman_words": ["KOI", "NAHI", "KEHTA,", "TU", "KESA", "HA?"],
        },
        {
            "id": "L07_KIS_TENSION_ME",
            "file": "vo_07.wav",
            "gap_after_s": 0.24,
            "roman_words": ["KOI", "NAHI", "KEHTA,", "BATA", "KIS", "TENSION", "ME", "HE,", "KIS", "PROBLEM", "ME", "HE?"],
        },
        {
            "id": "L08_TERE_SATH_KHARA",
            "file": "vo_08.wav",
            "gap_after_s": 0.26,
            "roman_words": ["KOI", "NAHI", "KEHTA,", "ME", "TERE", "SATH", "KHARA", "HUN."],
        },
        {
            "id": "L09_ACHA_INSAN_THA",
            "file": "vo_09.wav",
            "gap_after_s": 0.28,  # Sacred Silence Vacuum 2 right before إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ!
            "roman_words": ["AKHIR", "ME", "SAB", "YEHI", "KEHTE", "HEN,", "ACHA", "INSAN", "THA."],
        },
        {
            "id": "L10_INNA_LILLAHI",
            "file": "vo_10.wav",
            "gap_after_s": 2.15,  # Silent Fajr dawn breath to close seamless loop back to Frame 0!
            "roman_words": ["INNA", "LILLAHI", "WA", "INNA", "ILAYHI", "RAJI'UN"],
        },
    ]

    polished_clips = []
    cursor_s = 0.18
    line_timings = []
    word_tokens = []
    words_by_line = {}

    for spec in line_specs:
        wav_path = os.path.join(RAW_DIR, spec["file"])
        raw_st = load_wav_48k_stereo(wav_path)
        tight_st = trim_and_tighten_clip(raw_st, max_internal_pause_s=0.13)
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

    # Lock total duration cleanly to 38.0s (1,140 frames @ 30fps) for reverent Fajr dawn stillness & exact seamless loop!
    TOTAL_FRAMES = max(1140, int(math.ceil(cursor_s * FPS / 30.0) * 30))
    DURATION_S = round(TOTAL_FRAMES / float(FPS), 3)
    total_samples = int(round(DURATION_S * SR))

    L = {item["id"]: item for item in line_timings}

    # Two Dramatic Villeneuve Vacuums:
    # 1. Pre-Shatter Vacuum right before "Dekh Bhai, koi kuch nahi kehta."
    VAC1_T0 = round(L["L04_JAWAB_ME_BATATA"]["t1"] + 0.02, 3)
    VAC1_T1 = round(L["L05_KOI_KUCH_NAHI"]["t0"] - 0.015, 3)

    # 2. Sacred Funeral Vacuum right after "acha insan tha." before "إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ"
    VAC2_T0 = round(L["L09_ACHA_INSAN_THA"]["t1"] + 0.02, 3)
    VAC2_T1 = round(L["L10_INNA_LILLAHI"]["t0"] - 0.015, 3)

    # Assemble VO bus (with gentle room presence on final sacred verse)
    vo_bus = np.zeros((total_samples, 2), dtype=np.float32)
    score_bus = np.zeros((total_samples, 2), dtype=np.float32)
    foley_bus = np.zeros((total_samples, 2), dtype=np.float32)
    impact_bus = np.zeros((total_samples, 2), dtype=np.float32)
    for idx, (t0, clip) in enumerate(polished_clips):
        if idx == len(polished_clips) - 1:
            # Subtle sacred dawn courtyard reflection on L10 ("Inna lillahi...") low-passed < 2.1 kHz for zero HF hiss!
            sacred_rev = convolve_acoustic_space(clip, preset="fajr_graveyard_mist", wet=1.0, sr=SR)
            sos_rev = signal.butter(3, 1850.0 / (SR * 0.5), btype="low", output="sos")
            sacred_tail = signal.sosfilt(sos_rev, sacred_rev, axis=0).astype(np.float32) * 0.14
            place_clip(vo_bus, clip, t0, gain=1.0)
            place_clip(score_bus, sacred_tail, t0, gain=1.0)
        else:
            place_clip(vo_bus, clip, t0, gain=1.0)

    # Sub-air zero-hiss pink turbulence (< 220 Hz)
    sub_air_bus = synth_sub_air_breeze(DURATION_S, seed=1201) * 0.55

    # =========================================================================
    # 4-ACT EMOTIONAL SCORE (D Minor: D2=73.42, A2=110.0, F3=174.61, G3=196.0, Bb2=116.54)
    # =========================================================================

    # Act I (0 .. L02 end): Nostalgic twilight cello + V14.0 Sub-Braam Hook + distant muffled shaadi shehnai memory + plucks
    place_clip(impact_bus, cinematic_sub_braam_horn(duration_s=1.45, f0_hz=55.0), 0.12, gain=0.40)
    place_clip(foley_bus, hyper_speed_ramp_whoosh(duration_s=0.34, pan_start=-0.65, pan_end=0.45), 0.86, gain=0.22)
    place_clip(score_bus, synth_bowed_warm_cello_pad(73.42, dur_s=L["L02_SHAADI_ZINDAGI"]["t1"]), 0.0, gain=0.34)
    place_clip(
        score_bus,
        convolve_acoustic_space(synth_nostalgic_shehnai_echo(293.66, dur_s=3.4), preset="wedding_hall_muffled", wet=0.45, sr=SR),
        L["L02_SHAADI_ZINDAGI"]["t0"] + 0.15,
        gain=0.22,
    )
    pluck_notes_a1 = [293.66, 349.23, 440.00, 392.00, 349.23, 293.66, 261.63, 293.66]
    for pi, t_pl in enumerate(np.linspace(0.35, L["L04_JAWAB_ME_BATATA"]["t0"] - 0.3, 14)):
        hz = pluck_notes_a1[pi % len(pluck_notes_a1)]
        place_clip(score_bus, synth_karplus_strong_pluck(hz, dur_s=1.35, pan=(-0.22 if pi % 2 == 0 else 0.22), seed=20 + pi), float(t_pl), gain=0.20)

    # Act II (L03 .. VAC1): Suspense cello fifth + Accelerating Neural Heartbeat + Reverse-Suction into Vacuum 1!
    act2_dur = max(1.5, VAC1_T0 - L["L03_AGAR_SAWAL_KAROGE"]["t0"])
    place_clip(score_bus, synth_bowed_warm_cello_pad(110.00, dur_s=act2_dur), L["L03_AGAR_SAWAL_KAROGE"]["t0"], gain=0.32)
    hb_grid = heartbeat_tempo_grid(act2_dur, bpm_start=66.0, bpm_peak=108.0, peak_at_ratio=0.92)
    hb_single = neural_heartbeat_thump(bpm=82.0, beats=1, f_lub_hz=52.0, sr=SR)
    for bt in hb_grid:
        t_abs = L["L03_AGAR_SAWAL_KAROGE"]["t0"] + bt
        if t_abs < VAC1_T0 - 0.32:
            binaural_place_3d_clip(impact_bus, hb_single, t_abs, pos_xyz=(0.0, -0.1, -0.8), gain=0.30, sr=SR)

    place_clip(
        impact_bus,
        reverse_suction_vacuum_drop(riser_s=0.68, silence_hold_s=max(0.05, VAC1_T1 - VAC1_T0), f_base_hz=122.0, sr=SR),
        max(0.1, VAC1_T0 - 0.68),
        gain=0.48,
    )

    # Act III (L05 .. VAC2): Shattered Truth — V14.0 Sub-Braam + Crystalline Shatter + Blade Shing + D1/Bb1 grief chords!
    shatter_t = round(L["L05_KOI_KUCH_NAHI"]["t0"] + 0.04, 3)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=1.18, root_hz=36.71), shatter_t, gain=0.52)
    place_clip(impact_bus, cinematic_sub_braam_horn(duration_s=1.80, f0_hz=49.0), shatter_t, gain=0.46)
    binaural_place_3d_clip(foley_bus, crystalline_shatter_burst(duration_s=0.72, n_shards=22, sr=SR), shatter_t + 0.02, pos_xyz=(0.25, 0.35, -1.2), gain=0.36, sr=SR)
    binaural_place_3d_clip(foley_bus, metallic_blade_shing(duration_s=0.48, f_root_hz=1320.0, sr=SR), shatter_t + 0.01, pos_xyz=(-0.3, 0.4, -1.1), gain=0.20, sr=SR)

    grief_chords = [
        (L["L05_KOI_KUCH_NAHI"]["t0"], L["L06_TU_KESA_HA"]["t0"] - L["L05_KOI_KUCH_NAHI"]["t0"], 73.42),
        (L["L06_TU_KESA_HA"]["t0"], L["L07_KIS_TENSION_ME"]["t0"] - L["L06_TU_KESA_HA"]["t0"], 65.41),
        (L["L07_KIS_TENSION_ME"]["t0"], L["L08_TERE_SATH_KHARA"]["t0"] - L["L07_KIS_TENSION_ME"]["t0"], 58.27),
        (L["L08_TERE_SATH_KHARA"]["t0"], VAC2_T0 - L["L08_TERE_SATH_KHARA"]["t0"], 82.41),
    ]
    for ct0, cdur, chz in grief_chords:
        if cdur > 0.4:
            place_clip(score_bus, synth_bowed_warm_cello_pad(chz, dur_s=cdur), ct0, gain=0.38)
            place_clip(score_bus, synth_karplus_strong_pluck(chz * 4.0, dur_s=min(1.6, cdur), pan=0.18), ct0 + 0.18, gain=0.22)

    # Subtle sub-heartbeat on each "KOI NAHI KEHTA" hammer!
    for lid in ("L06_TU_KESA_HA", "L07_KIS_TENSION_ME", "L08_TERE_SATH_KHARA", "L09_ACHA_INSAN_THA"):
        place_clip(impact_bus, synth_clean_sub_impact(dur_s=0.72, root_hz=41.20), L[lid]["t0"], gain=0.38)

    # Act IV (L10 .. End): Sacred Fajr Dawn Resolution on "إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ" -> Loop back to D2
    dawn_dur = max(1.2, DURATION_S - L["L10_INNA_LILLAHI"]["t0"])
    dawn_pad = synth_bowed_warm_cello_pad(73.42, dur_s=dawn_dur) + 0.55 * synth_bowed_warm_cello_pad(146.83, dur_s=dawn_dur)
    dawn_pad = convolve_acoustic_space(dawn_pad, preset="fajr_graveyard_mist", wet=0.38, sr=SR)
    place_clip(score_bus, dawn_pad, L["L10_INNA_LILLAHI"]["t0"], gain=0.36)
    place_clip(foley_bus, synth_marimba_bar(293.66, dur_s=1.1, pan=0.0), L["L10_INNA_LILLAHI"]["t0"], gain=0.18)

    # =========================================================================
    # GOD V2 3D BINAURAL HAAS OBJECT FOLEY (Clock Ticks, Shatter Shards, Raindrops, Burden Stones)
    # =========================================================================
    # 1. Orbiting 3D Binaural Pendulum Clock Ticks across Act I & II (panning around listener's head!)
    t_tick = 0.50
    tick_idx = 0
    while t_tick < VAC1_T0 - 0.18:
        ang = tick_idx * 0.34
        pos_3d = (1.35 * math.sin(ang), 0.2, -1.6 * math.cos(ang))
        binaural_place_3d_clip(
            foley_bus,
            synth_clock_tick_mono(accent=(tick_idx % 2 == 0), seed=tick_idx),
            t_tick,
            pos_xyz=pos_3d,
            gain=0.22 if t_tick > L["L02_SHAADI_ZINDAGI"]["t0"] else 0.15,
            sr=SR,
        )
        t_tick += 0.50
        tick_idx += 1

    # 2. 3D Voronoi Monolith Glass Shatter in Bullet-Time (`shatter_t`)
    shatter_mono = synth_voronoi_glass_shatter_mono(dur_s=1.35, seed=1205)
    binaural_place_3d_clip(foley_bus, shatter_mono, shatter_t, pos_xyz=(-0.35, 0.4, -1.3), gain=0.48, sr=SR)
    binaural_place_3d_clip(foley_bus, shatter_mono[::-1] * 0.45, shatter_t + 0.14, pos_xyz=(0.85, -0.2, -1.8), gain=0.28, sr=SR)

    # If `physics_bake_v12.json` already exists, layer exact 3D shard/stone bounce collisions!
    phys_json = os.path.join(PROJECT_DIR, "assets_glb", "physics_bake_v12.json")
    stone_drop_t = round(L["L07_KIS_TENSION_ME"]["t0"] + 1.15, 3)
    if os.path.isfile(phys_json):
        with open(phys_json, "r", encoding="utf-8") as pf:
            pmeta = json.load(pf)
        for ci, ev in enumerate(pmeta.get("voronoiShatter", {}).get("collisions", [])[:12]):
            ct = float(ev["tGlobal"])
            if VAC1_T1 < ct < VAC2_T0 - 0.2:
                px = float(ev.get("x", (-0.9 + 0.3 * (ci % 6))))
                pz = float(ev.get("z", -1.6))
                ping = synth_rain_droplet_plip(freq_hz=1120.0 + (ci % 5) * 160.0, seed=300 + ci)
                binaural_place_3d_clip(foley_bus, ping, ct, pos_xyz=(px, -0.5, pz), gain=0.18, sr=SR)
        for ci, ev in enumerate(pmeta.get("burdenStones", {}).get("collisions", [])[:6]):
            ct = float(ev["tGlobal"])
            if ct < VAC2_T0 - 0.25:
                px = float(ev.get("x", -0.6 + 0.4 * ci))
                binaural_place_3d_clip(foley_bus, synth_heavy_stone_burden_thud(72.0 + 12.0 * ci), ct, pos_xyz=(px, -0.4, -1.5), gain=0.30, sr=SR)
    else:
        binaural_place_3d_clip(foley_bus, synth_heavy_stone_burden_thud(76.0), stone_drop_t, pos_xyz=(-0.65, -0.4, -1.5), gain=0.32, sr=SR)
        binaural_place_3d_clip(foley_bus, synth_heavy_stone_burden_thud(88.0), stone_drop_t + 0.62, pos_xyz=(0.65, -0.4, -1.5), gain=0.28, sr=SR)

    # 2b. V14.0 SINGULARITY Precision Foley (Marionette Ratchet, 3D Dossier Snaps, Z-Portal & 35mm Film-Burn Whooshes!)
    w_l02_ref = words_by_line["L02_SHAADI_ZINDAGI"]
    binaural_place_3d_clip(foley_bus, crisp_mechanical_ratchet_click(n_clicks=2, spacing_s=0.06, metallic=0.6, sr=SR), L["L02_SHAADI_ZINDAGI"]["t0"] + 0.12, pos_xyz=(0.0, 0.9, -1.2), gain=0.22, sr=SR)
    binaural_place_3d_clip(foley_bus, tactile_paper_dossier_snap(duration_s=0.19, sr=SR), w_l02_ref[3]["t0"] + 0.08, pos_xyz=(0.28, -0.1, -1.1), gain=0.25, sr=SR)
    place_clip(foley_bus, hyper_speed_ramp_whoosh(duration_s=0.32, pan_start=-0.75, pan_end=0.75, sr=SR), w_l02_ref[6]["t0"] - 0.16, gain=0.24)
    binaural_place_3d_clip(foley_bus, tactile_paper_dossier_snap(duration_s=0.20, sr=SR, seed=1499), L["L06_TU_KESA_HA"]["t0"] + 0.14, pos_xyz=(-0.32, -0.2, -0.9), gain=0.26, sr=SR)
    place_clip(foley_bus, hyper_speed_ramp_whoosh(duration_s=0.34, pan_start=0.75, pan_end=-0.75, sr=SR, seed=1488), L["L07_KIS_TENSION_ME"]["t0"] - 0.18, gain=0.24)

    # 3. Discrete 3D Raindrops on Terracotta Veranda Puddles across lonely dusk acts (zero broadband static!)
    rng_rain = np.random.default_rng(1212)
    t_r = 0.25
    r_idx = 0
    while t_r < DURATION_S - 0.35:
        in_vac = (VAC1_T0 - 0.08 <= t_r <= VAC1_T1 + 0.05) or (VAC2_T0 - 0.08 <= t_r <= VAC2_T1 + 0.05)
        in_shaadi = L["L02_SHAADI_ZINDAGI"]["t0"] <= t_r <= L["L02_SHAADI_ZINDAGI"]["t1"]
        if not in_vac and not in_shaadi:
            rx = float(rng_rain.uniform(-1.8, 1.8))
            rz = float(rng_rain.uniform(-2.6, -0.9))
            rfreq = float(rng_rain.uniform(620.0, 1080.0))
            binaural_place_3d_clip(foley_bus, synth_rain_droplet_plip(rfreq, seed=r_idx), t_r, pos_xyz=(rx, -0.6, rz), gain=0.11, sr=SR)
        t_r += float(rng_rain.uniform(0.26, 0.52))
        r_idx += 1

    # Convolve foley bus with subtle South Asian courtyard brick early reflections
    foley_bus = convolve_acoustic_space(foley_bus, preset="courtyard_dusk", wet=0.20, sr=SR)

    # Silk low-pass (< 1950 Hz) + Pre-Vacuum Psychoacoustic Burial/Drowning Muffle Sweeps!
    sos_silk = signal.butter(4, 1750.0 / (SR * 0.5), btype="low", output="sos")
    score_bus = signal.sosfilt(sos_silk, np.tanh(score_bus / 0.38) * 0.38, axis=0).astype(np.float32)
    foley_bus = signal.sosfilt(sos_silk, np.tanh(foley_bus / 0.36) * 0.36, axis=0).astype(np.float32)

    apply_burial_lowpass_sweep(score_bus, VAC1_T0 - 1.15, VAC1_T0 - 0.02, sr=SR, f_hi=1900.0, f_lo=210.0)
    apply_burial_lowpass_sweep(foley_bus, VAC1_T0 - 1.15, VAC1_T0 - 0.02, sr=SR, f_hi=1900.0, f_lo=210.0)
    apply_burial_lowpass_sweep(score_bus, VAC2_T0 - 1.10, VAC2_T0 - 0.02, sr=SR, f_hi=1900.0, f_lo=220.0)
    apply_burial_lowpass_sweep(foley_bus, VAC2_T0 - 1.10, VAC2_T0 - 0.02, sr=SR, f_hi=1900.0, f_lo=220.0)

    # Enforce Vacuum 2 on non-VO buses before master mix (build_and_verify_eargasm_master enforces VAC1 across full mix,
    # and we also zero VAC2 on all buses!)
    for bus in (vo_bus, score_bus, foley_bus, impact_bus, sub_air_bus):
        apply_vacuum_window(bus, VAC2_T0, VAC2_T1)

    impact_bus = signal.sosfilt(sos_silk, np.tanh((impact_bus * 0.48) / 0.28) * 0.28, axis=0).astype(np.float32)
    sub_air_bus = signal.sosfilt(sos_silk, sub_air_bus * 0.14, axis=0).astype(np.float32)

    master_wav = f"{OUT_DIR}/master_mix_log_kya_v12.wav"
    qa = build_and_verify_eargasm_master(
        vo_bus=vo_bus,
        score_bus=score_bus,
        foley_bus=foley_bus,
        impact_bus=impact_bus,
        sub_air_bus=sub_air_bus,
        line_timings=line_timings,
        vacuum_window_s=(VAC1_T0, VAC1_T1),
        out_wav=master_wav,
        target_lufs=-14.15,
        target_tp=-1.35,
    )

    # Zero-enforce VAC2 on final mastered WAV too & fade loop seam [0..45ms] and [end-60ms..end] so frame 0/N-1 audio env = 0!
    m_st, _ = sf.read(master_wav, dtype="float32")
    apply_vacuum_window(m_st, VAC2_T0, VAC2_T1)
    fade_n0 = int(0.035 * SR)
    fade_n1 = int(0.065 * SR)
    m_st[:fade_n0] *= np.linspace(0.0, 1.0, fade_n0, dtype=np.float32)[:, None]
    m_st[-fade_n1:] *= np.linspace(1.0, 0.0, fade_n1, dtype=np.float32)[:, None]
    sf.write(master_wav, m_st, SR, subtype="PCM_24")

    frame_audio_env = compute_frame_audio_envelopes(m_st, TOTAL_FRAMES, fps=FPS, sr=SR)
    frame_audio_env[0] = [0.0, 0.0]
    frame_audio_env[-1] = [0.0, 0.0]

    # =========================================================================
    # 14 HIGH-RETENTION CINEMA SHOTS LOCKED TO EXACT SPOKEN PHRASE BOUNDARIES
    # =========================================================================
    def s_to_f(sec: float) -> int:
        return max(0, min(TOTAL_FRAMES, int(round(sec * FPS))))

    w_l01 = words_by_line["L01_HOOK_LOG_KYA"]
    w_l02 = words_by_line["L02_SHAADI_ZINDAGI"]

    f_s02 = s_to_f(w_l01[3]["t0"] - 0.06)   # "YEH SAWAL NA UNSE JAAKE POOCHNA"
    f_s03 = s_to_f(L["L02_SHAADI_ZINDAGI"]["t0"] - 0.10)  # "JINKI SHAADI HOGAI"
    f_s04 = s_to_f(w_l02[3]["t0"] - 0.06)   # "JINKE BACHE HEN"
    f_s05 = s_to_f(w_l02[6]["t0"] - 0.06)   # "JINKI SAARI ZINDAGI GUZAR GAI"
    f_s06 = s_to_f(w_l02[11]["t0"] - 0.06)  # "UNHI LOGON KI BAAT MAAN MAAN KAR"
    f_s07 = s_to_f(L["L03_AGAR_SAWAL_KAROGE"]["t0"] - 0.10)
    f_s08 = s_to_f(L["L04_JAWAB_ME_BATATA"]["t0"] - 0.08)
    f_s09 = s_to_f(L["L05_KOI_KUCH_NAHI"]["t0"] - 0.03)
    f_s10 = s_to_f(L["L06_TU_KESA_HA"]["t0"] - 0.08)
    f_s11 = s_to_f(L["L07_KIS_TENSION_ME"]["t0"] - 0.08)
    f_s12 = s_to_f(L["L08_TERE_SATH_KHARA"]["t0"] - 0.08)
    f_s13 = s_to_f(L["L09_ACHA_INSAN_THA"]["t0"] - 0.10)
    f_s14 = s_to_f(L["L10_INNA_LILLAHI"]["t0"] - 0.06)

    cuts = [
        0, f_s02, f_s03, f_s04, f_s05, f_s06, f_s07,
        f_s08, f_s09, f_s10, f_s11, f_s12, f_s13, f_s14, TOTAL_FRAMES,
    ]
    shot_ids = [
        "S01_CHHAT_RAIN_HOOK",
        "S02_CHHAT_CHAI_SAWAL",
        "S03_SHAADI_PUPPET_STAGE",
        "S04_FATHER_CHILD_DREAMS",
        "S05_DECADES_CORRIDOR_WALK",
        "S06_SHADOW_LOG_POINTING",
        "S07_ELDER_REMBRANDT_EYES",
        "S08_SMOKED_MIRROR_VACUUM",
        "S09_VORONOI_SHATTER_BULLET_TIME",
        "S10_SILENT_PHONE_2AM_HAND",
        "S11_3AM_BILLS_HEAD_IN_HANDS",
        "S12_SOLITARY_MONSOON_RAIN",
        "S13_EMPTY_CHAIR_MOURNERS",
        "S14_JANAZAH_FAJR_INNA_LILLAHI",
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

    # SRT / WebVTT subtitles (clean Roman Urdu + Arabic closing verse)
    srt_entries = []
    for lt in line_timings:
        txt = lt["text"]
        if lt["id"] == "L10_INNA_LILLAHI":
            txt = "إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ — Inna lillahi wa inna ilayhi raji'un"
        srt_entries.append({"t0": lt["t0"], "t1": lt["t1"], "text": txt})

    write_srt_vtt(
        srt_entries,
        f"{EXPORT_DIR}/Log-Kya-Kahenge-GodV2.srt",
        f"{EXPORT_DIR}/Log-Kya-Kahenge-GodV2.vtt",
    )

    protected_climax = [[round(shots[12]["t0"], 3), round(DURATION_S, 3)]]

    lock_data = {
        "project": "log-kya-kahenge-godv2",
        "edition": "V12.0-GOD-V2-Autonomous-Ultra-Monarch-Chaos",
        "physics_engine": "cannon-es-240Hz-voronoi",
        "archetype_id": "W22_DESI_ROOFTOP_COURTYARD_DUSK",
        "hud_philosophy": "H0_PURE_CINEMA",
        "voice_id": "voice-01",
        "language": "ur",
        "time_stretch_applied": False,
        "fps": FPS,
        "duration_s": DURATION_S,
        "total_frames": TOTAL_FRAMES,
        "vacuum_window_s": [VAC1_T0, VAC1_T1],
        "vacuum_qa_window": [round(VAC1_T0 + 0.025, 3), round(VAC1_T1 - 0.025, 3)],
        "sacred_vacuum_window_s": [VAC2_T0, VAC2_T1],
        "shatter_t": shatter_t,
        "shatter_f": s_to_f(shatter_t),
        "stone_drop_t": stone_drop_t,
        "stone_drop_f": s_to_f(stone_drop_t),
        "protected_climax_windows_s": protected_climax,
        "audio_qa": qa,
        "lines": line_timings,
        "shots": shots,
        "word_tokens": word_tokens,
        "words_by_line": words_by_line,
        "frame_audio_env": frame_audio_env,
    }

    lock_path = f"{PROJECT_DIR}/voice-lock-log-kya-v12.json"
    with open(lock_path, "w", encoding="utf-8") as fh:
        json.dump(lock_data, fh, indent=2, ensure_ascii=False)

    print("\n[GOD V2 AUDIO TELEMETRY]", json.dumps(qa, indent=2))
    print(f"[GOD V2 VOICE LOCK READY] -> {lock_path} | duration={DURATION_S}s ({TOTAL_FRAMES}f) | words={len(word_tokens)}")
    for s in shots:
        print(f"  {s['id']:32s} f=[{s['f0']:4d}..{s['f1']:4d})  t=[{s['t0']:6.3f}..{s['t1']:6.3f}s]")


if __name__ == "__main__":
    main()
