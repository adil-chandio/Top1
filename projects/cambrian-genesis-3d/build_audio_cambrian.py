#!/usr/bin/env python3
"""
CAMBRIAN GENESIS: THE ALIEN DYNASTY (508 MILLION YEARS AGO)
Master 48 kHz / 24-bit Dolby Trailer Audio Engine, Word-Level Aligner & GPU Envelope Exporter!
  - Zero time-stretch (`1.000x` natural speech speed/pitch) on registered `voice-00` narration
  - Exact 30.000s (`900` frames @ `30 fps`) lock
  - `-180 dBFS` (`200 ms`) Pre-Twist Digital Vacuum Drop right before `"Wait."`
  - Sub-180 Hz Hans-Zimmer-style abyssal brass/sub-braaams, Minnaert hydro-bubbles,
    32-plate mechanical iris shutter clicks, sonar pings, and trilobite chitin crunch foley
  - Two-pass linear EBU R128 broadcast loudness (`-14.2 LUFS` / `-1.5 dBTP`) + zero radio hiss!
"""
import json
import math
import os
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")

import numpy as np
import soundfile as sf
from scipy import signal

from audio_imax_dsp import (
    SR,
    FPS,
    fade_io,
    load_wav_48k_stereo,
    place_clip,
    write_srt_vtt,
)
from audio_eargasm_v7 import (
    normalize_and_polish_vo_clip,
    synth_sub_air_breeze,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_bowed_warm_cello_pad,
    synth_shepard_suction_into_vacuum,
    synth_clean_sub_impact,
    build_and_verify_eargasm_master,
)
from audio_singularity_v14 import (
    visceral_wet_squelch,
    crisp_mechanical_ratchet_click,
    cinematic_sub_braam_horn,
    hyper_speed_ramp_whoosh,
    crystalline_shatter_burst,
    neural_heartbeat_thump,
)
from word_aligner_v10 import (
    align_words_in_vo_clip,
    compute_frame_audio_envelopes,
)

DURATION_S = 30.0
TOTAL_FRAMES = 900
OUT_DIR = "/tmp/cambrian_genesis_build"
PROJECT_DIR = "/home/user/Top1/projects/cambrian-genesis-3d"
EXPORT_DIR = "/home/user/Top1/exports/cambrian-genesis-3d"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PROJECT_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)


def trim_voiced(wav_st: np.ndarray, max_pause_s: float = 0.10, thresh: float = 0.0025) -> np.ndarray:
    mono_sq = np.mean(wav_st ** 2, axis=1)
    win = int(0.012 * SR)
    rms = np.sqrt(np.convolve(mono_sq, np.ones(win, dtype=np.float32) / win, mode="same"))
    voiced = np.flatnonzero(rms > thresh)
    if len(voiced) == 0:
        return wav_st
    s0 = max(0, int(voiced[0]) - int(0.018 * SR))
    s1 = min(len(wav_st), int(voiced[-1]) + int(0.028 * SR))
    seg = wav_st[s0:s1]

    seg_rms = rms[s0:s1]
    is_sil = seg_rms <= thresh
    max_sil = int(round(max_pause_s * SR))
    fade_n = int(0.008 * SR)
    out_parts = []
    i = 0
    n = len(seg)
    while i < n:
        if not is_sil[i]:
            j = i + 1
            while j < n and not is_sil[j]:
                j += 1
            out_parts.append(seg[i:j])
            i = j
        else:
            j = i + 1
            while j < n and is_sil[j]:
                j += 1
            sil_len = j - i
            if sil_len <= max_sil:
                out_parts.append(seg[i:j])
            else:
                keep_a = max_sil // 2
                keep_b = max_sil - keep_a
                pa = seg[i : i + keep_a].copy()
                pb = seg[j - keep_b : j].copy()
                if len(pa) > fade_n:
                    pa[-fade_n:] *= np.linspace(1.0, 0.0, fade_n, dtype=np.float32)[:, None]
                if len(pb) > fade_n:
                    pb[:fade_n] *= np.linspace(0.0, 1.0, fade_n, dtype=np.float32)[:, None]
                out_parts.append(pa)
                out_parts.append(pb)
            i = j
    return fade_io(np.vstack(out_parts), 0.012, 0.018)


def slice_clause_from_wav(path: str, t_start_s: float, t_end_s: float | None = None) -> np.ndarray:
    st = load_wav_48k_stereo(path)
    i0 = max(0, int(round(t_start_s * SR)))
    i1 = len(st) if t_end_s is None else min(len(st), int(round(t_end_s * SR)))
    return st[i0:i1]


def to_stereo(mono: np.ndarray, pan: float = 0.0) -> np.ndarray:
    if mono.ndim == 2:
        return mono
    ang = (np.clip(pan, -1.0, 1.0) + 1.0) * (math.pi * 0.25)
    return np.column_stack([mono * math.cos(ang), mono * math.sin(ang)]).astype(np.float32)


def synth_sonar_abyss_ping(freq_hz: float = 620.0, dur_s: float = 1.35) -> np.ndarray:
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    sig = (
        np.sin(2.0 * math.pi * freq_hz * t) * np.exp(-t * 4.2) * 0.65
        + np.sin(2.0 * math.pi * (freq_hz * 1.5) * t) * np.exp(-t * 7.5) * 0.22
    )
    # Subtle underwater Haas stereo shimmer echo
    delay = int(0.085 * SR)
    left = sig.copy()
    right = np.zeros_like(sig)
    right[delay:] = sig[:-delay] * 0.72
    right += sig * 0.45
    st = np.column_stack([left, right]) * 0.42
    return fade_io(st.astype(np.float32), 0.006, 0.12)


def main():
    n_samples = int(round(DURATION_S * SR))

    # 1. Load & Polish 1.000x Natural Speech Clips (Zero time-stretch!)
    raw_specs = [
        (
            "L01",
            load_wav_48k_stereo("/tmp/cambrian_vo_30/c01.wav"),
            "Half a billion years ago, Earth belonged to alien monsters.",
        ),
        (
            "L02",
            load_wav_48k_stereo("/tmp/cambrian_vo_30/c02.wav"),
            "Meet Anomalocaris, our planet's first apex predator, hunting with twenty-four thousand crystal lenses.",
        ),
        (
            "L03",
            load_wav_48k_stereo("/tmp/cambrian_vo/line_04.wav"),
            "Wait.",
        ),
        (
            "L04",
            load_wav_48k_stereo("/tmp/cambrian_vo_30/c03.wav"),
            "Beneath its head sat an iris of thirty-two razor plates, built like a living camera shutter.",
        ),
        (
            "L05",
            # Clean clause cut at natural 6.20s silence gap ("...five-eyed Opabinia snatched prey with a clawed trunk.")
            slice_clause_from_wav("/tmp/cambrian_vo/line_06.wav", 2.35, 6.22),
            "Five-eyed Opabinia snatched prey with a clawed trunk.",
        ),
        (
            "L06",
            # Clean clause cut at natural 4.35s silence gap ("...before their entire alien dynasty vanished into black stone.")
            slice_clause_from_wav("/tmp/cambrian_vo/line_07.wav", 4.40, None),
            "Before their entire alien dynasty vanished into black stone.",
        ),
    ]

    polished = []
    for lid, raw_st, text in raw_specs:
        tight = trim_voiced(raw_st, max_pause_s=0.095)
        pol = normalize_and_polish_vo_clip(tight, target_voiced_rms_db=-18.5, tighten=False)
        polished.append((lid, pol, text))
        print(f"[VO] {lid}: {len(pol)/SR:.3f}s | '{text}'")

    # Schedule lines cleanly across 0.18s .. 29.55s with a dramatic 210ms -180dBFS Vacuum Drop before L03 ("Wait.")!
    vo_bus = np.zeros((n_samples, 2), dtype=np.float32)
    line_timings = []
    all_words = []

    cursor = 0.22
    gaps_after = {
        "L01": 0.24,
        "L02": 0.34,  # Houses the 210ms -180 dBFS pre-twist vacuum window!
        "L03": 0.22,
        "L04": 0.26,
        "L05": 0.28,
        "L06": 0.0,
    }

    vacuum_window_s = (0.0, 0.0)

    for lid, clip_st, text in polished:
        dur = len(clip_st) / SR
        if lid == "L03":
            # Exact pre-twist digital vacuum right before "Wait."!
            vacuum_window_s = (round(cursor - 0.22, 4), round(cursor - 0.015, 4))

        t0 = round(cursor, 4)
        t1 = round(cursor + dur, 4)
        assert t1 <= DURATION_S - 0.25, f"VO overflow: {lid} ends at {t1:.3f}s > {DURATION_S - 0.25:.3f}s!"
        place_clip(vo_bus, clip_st, t0, gain=1.0)

        line_timings.append({"id": lid, "t0": t0, "t1": t1, "text": text})
        words = align_words_in_vo_clip(np.mean(clip_st, axis=1), text, t0, sr=SR, line_id=lid)
        all_words.extend(words)
        cursor = t1 + gaps_after[lid]

    print(f"[VO Schedule] Final VO ends at {line_timings[-1]['t1']:.3f}s / {DURATION_S:.1f}s | Vacuum={vacuum_window_s}")

    # 2. Define 6 Epic Cinema Shots locked 1:1 to Narrative & Visual Beats (`900` frames @ 30fps)
    l_map = {x["id"]: x for x in line_timings}
    f_s02 = max(90, int(round((l_map["L02"]["t0"] - 0.14) * FPS)))
    f_s03 = int(round((l_map["L02"]["t0"] + 3.45) * FPS))
    f_s04 = int(round(l_map["L03"]["t0"] * FPS))  # Exact frame of "Wait." after vacuum!
    f_s05 = int(round((l_map["L05"]["t0"] - 0.12) * FPS))
    f_s06 = int(round((l_map["L06"]["t0"] - 0.14) * FPS))

    shots = [
        {"id": "S01", "f0": 0,     "f1": f_s02, "scene": 0, "title": "508 MA CAMBRIAN ABYSS — ALIEN OCEAN CATHEDRAL"},
        {"id": "S02", "f0": f_s02, "f1": f_s03, "scene": 1, "title": "ANOMALOCARIS — EARTH'S FIRST APEX SUPER-PREDATOR"},
        {"id": "S03", "f0": f_s03, "f1": f_s04, "scene": 2, "title": "24,000 CRYSTAL LENSES — COMPOUND EYE MACRO"},
        {"id": "S04", "f0": f_s04, "f1": f_s05, "scene": 3, "title": "32-PLATE ORAL SHUTTER — BIOMECHANICAL IRIS"},
        {"id": "S05", "f0": f_s05, "f1": f_s06, "scene": 4, "title": "OPABINIA & HALLUCIGENIA — FIVE-EYED ABYSSALCLASH"},
        {"id": "S06", "f0": f_s06, "f1": TOTAL_FRAMES, "scene": 5, "title": "BURGESS SHALE FOSSILIZATION — FROZEN IN BLACK STONE"},
    ]
    shot_cuts = [s["f0"] for s in shots if s["f0"] > 0]
    print("[Shot Cuts]", [(s["id"], s["f0"], s["f1"], round(s["f0"]/FPS, 2), round(s["f1"]/FPS, 2)) for s in shots])

    # 3. Synthesize 4-Act Sci-Fi Abyssal Score, Sub-Braams & Physical Underwater Foley!
    score_bus = np.zeros((n_samples, 2), dtype=np.float32)
    foley_bus = np.zeros((n_samples, 2), dtype=np.float32)
    impact_bus = np.zeros((n_samples, 2), dtype=np.float32)
    sub_air_bus = synth_sub_air_breeze(DURATION_S, seed=508)

    # Loop-safe fade at f=0 and f=899 so loop seam audio envelope matches cleanly
    sub_air_bus = fade_io(sub_air_bus, 0.08, 0.12)

    # Dark D-Minor Sci-Fi Cello & Sub-Harmonic Drone Progression (D2 -> Bb1 -> G1 -> A1 -> D2)
    chord_roots = [
        (0.05, 5.2, 73.42),    # D2
        (5.0,  6.2, 58.27),    # Bb1
        (11.0, 6.0, 65.41),    # C2
        (16.8, 6.2, 55.00),    # A1
        (22.6, 7.2, 73.42),    # D2 resolve
    ]
    for t_c, dur_c, f_root in chord_roots:
        pad1 = synth_bowed_warm_cello_pad(f_root, dur_c)
        pad2 = synth_bowed_warm_cello_pad(f_root * 1.498, dur_c) * 0.55  # Fifth
        place_clip(score_bus, pad1, t_c, gain=0.52)
        place_clip(score_bus, pad2, t_c + 0.05, gain=0.36)

    # Crystalline arpeggiated bioluminescent pulses during compound-eye & fossil scenes
    arp_notes = [293.66, 349.23, 440.00, 523.25, 440.00, 349.23, 293.66, 261.63]
    for idx in range(34):
        t_n = 0.45 + idx * 0.84
        if t_n >= DURATION_S - 0.6 or (vacuum_window_s[0] - 0.15 <= t_n <= vacuum_window_s[1] + 0.1):
            continue
        f_n = arp_notes[idx % len(arp_notes)]
        mar = synth_marimba_bar(f_n, 0.55)
        pluck = synth_karplus_strong_pluck(f_n * 0.5, 0.72)
        pan = math.sin(idx * 0.9) * 0.45
        place_clip(score_bus, to_stereo(mar[:, 0] if mar.ndim == 2 else mar, pan), t_n, gain=0.22)
        if idx % 2 == 0:
            place_clip(score_bus, to_stereo(pluck[:, 0] if pluck.ndim == 2 else pluck, -pan), t_n, gain=0.18)

    # Massive Hans-Zimmer Sub-Braam Horns on Opening, Apex Reveal, Oral Iris Twist & Fossil Finale!
    braam_cues = [
        (0.08, 2.2, 46.25, 0.78),
        (shots[1]["f0"] / FPS, 1.9, 55.00, 0.72),
        (shots[3]["f0"] / FPS + 0.04, 2.1, 41.20, 0.85),
        (shots[5]["f0"] / FPS, 2.5, 36.71, 0.82),
    ]
    for tb, dur_b, fb, gb in braam_cues:
        br = cinematic_sub_braam_horn(duration_s=dur_b, f0_hz=fb, sr=SR)
        place_clip(impact_bus, to_stereo(br, 0.0), tb, gain=gb)
        thump = synth_clean_sub_impact(fb * 1.1, 0.55)
        place_clip(impact_bus, to_stereo(thump, 0.0), tb, gain=0.65)

    # Reverse Suction Riser directly into the -180 dBFS Pre-Twist Vacuum before "Wait."!
    suction_dur = 1.25
    suction = synth_shepard_suction_into_vacuum(suction_dur)
    place_clip(impact_bus, suction, max(0.1, vacuum_window_s[0] - suction_dur), gain=0.72)

    # Abyssal Sonar Pings, Hydrodynamic Swim Whooshes, 32-Plate Camera-Shutter Iris Clicks & Fossil Crystallization!
    place_clip(foley_bus, synth_sonar_abyss_ping(587.33, 1.4), 0.35, gain=0.45)
    place_clip(foley_bus, synth_sonar_abyss_ping(659.25, 1.3), shots[2]["f0"] / FPS + 0.25, gain=0.42)

    # Hydrodynamic whip whooshes on every major camera cut
    for ci, fc in enumerate(shot_cuts):
        tc = fc / FPS - 0.14
        if vacuum_window_s[0] - 0.18 <= tc <= vacuum_window_s[1]:
            continue
        wh = hyper_speed_ramp_whoosh(duration_s=0.36, pan_start=-0.7 if ci % 2 == 0 else 0.7, pan_end=0.7 if ci % 2 == 0 else -0.7, pitch_hz=260.0, sr=SR, seed=600 + ci)
        place_clip(foley_bus, wh, max(0.02, tc), gain=0.44)

    # S02/S05 biological underwater swim & appendage strike squelches
    place_clip(foley_bus, to_stereo(visceral_wet_squelch(0.32, 0.65, SR, 701), -0.25), shots[1]["f0"] / FPS + 0.85, gain=0.34)
    place_clip(foley_bus, to_stereo(visceral_wet_squelch(0.30, 0.72, SR, 702), 0.30), shots[4]["f0"] / FPS + 1.45, gain=0.38)

    # S03 24,000-lens compound eye optical precision ticks
    eye_ticks = crisp_mechanical_ratchet_click(n_clicks=8, spacing_s=0.075, metallic=0.75, sr=SR, seed=801)
    place_clip(foley_bus, to_stereo(eye_ticks, 0.15), shots[2]["f0"] / FPS + 0.55, gain=0.34)

    # S04 32-Plate Circular Iris Camera-Shutter Snap Sequence!
    shutter_clicks = crisp_mechanical_ratchet_click(n_clicks=6, spacing_s=0.11, metallic=0.88, sr=SR, seed=802)
    place_clip(foley_bus, to_stereo(shutter_clicks, 0.0), l_map["L04"]["t0"] + 0.65, gain=0.46)
    shutter_lock = crisp_mechanical_ratchet_click(n_clicks=3, spacing_s=0.06, metallic=0.95, sr=SR, seed=803)
    place_clip(foley_bus, to_stereo(shutter_lock, -0.1), l_map["L04"]["t1"] - 0.95, gain=0.48)

    # S06 Burgess Shale Stone Tectonic Lock & Crystalline Compression
    shatter = crystalline_shatter_burst(duration_s=0.75, n_shards=16, sr=SR, seed=901)
    place_clip(foley_bus, to_stereo(shatter, 0.0), shots[5]["f0"] / FPS + 0.55, gain=0.36)
    hb = neural_heartbeat_thump(bpm=56.0, beats=3, sr=SR)
    place_clip(impact_bus, to_stereo(hb, 0.0), DURATION_S - 3.6, gain=0.48)

    # Ensure clean zero-crossing taper at very start and end for seamless replay
    score_bus = fade_io(score_bus, 0.06, 0.18)
    foley_bus = fade_io(foley_bus, 0.04, 0.14)
    impact_bus = fade_io(impact_bus, 0.04, 0.16)

    master_wav = os.path.join(OUT_DIR, "cambrian_master_48k.wav")
    stats = build_and_verify_eargasm_master(
        vo_bus=vo_bus,
        score_bus=score_bus,
        foley_bus=foley_bus,
        impact_bus=impact_bus,
        sub_air_bus=sub_air_bus,
        line_timings=line_timings,
        vacuum_window_s=vacuum_window_s,
        out_wav=master_wav,
        target_lufs=-14.2,
        target_tp=-1.5,
    )
    print("[EBU R128 Master Verified]", json.dumps(stats, indent=2))

    # 4. Compute 900-frame GPU Audio-Reactive [sub, trans] Envelope for WebGL2 Shader Coupling!
    master_pcm, _ = sf.read(master_wav, dtype="float32", always_2d=True)
    frame_env = compute_frame_audio_envelopes(master_pcm, total_frames=TOTAL_FRAMES, fps=FPS, sr=SR)
    # Zero endpoints for clean loop seam!
    frame_env[0] = [0.0, 0.0]
    frame_env[-1] = [0.0, 0.0]

    # Export SRT / VTT captions
    write_srt_vtt(
        line_timings,
        os.path.join(EXPORT_DIR, "Cambrian-Genesis-3D-Captions.srt"),
        os.path.join(EXPORT_DIR, "Cambrian-Genesis-3D-Captions.vtt"),
    )

    voice_lock = {
        "project_id": "cambrian-genesis-3d",
        "fps": FPS,
        "duration_s": DURATION_S,
        "total_frames": TOTAL_FRAMES,
        "time_stretch_applied": False,
        "vacuum_window_s": list(vacuum_window_s),
        "audio_stats": stats,
        "shots": shots,
        "shot_cuts": shot_cuts,
        "lines": line_timings,
        "words": all_words,
        "frame_audio_env": frame_env,
    }
    lock_path = os.path.join(PROJECT_DIR, "voice-lock-cambrian.json")
    with open(lock_path, "w", encoding="utf-8") as f:
        json.dump(voice_lock, f, indent=2)
    print(f"[VoiceLock Saved] -> {lock_path} ({len(all_words)} aligned words, {TOTAL_FRAMES} frames)")


if __name__ == "__main__":
    main()
