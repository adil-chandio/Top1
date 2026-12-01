#!/usr/bin/env python3
"""
Builds and forensically verifies the Sacred-VO Eargasm Master Audio + Exact 5-Beat Storyboard
Timeline (`timeline_v9_bench.json`) for the Monarch V9 16-Second Cinema Benchmark Slice!
"""

from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "tools" / "monarch-v6-imax-sdk" / "python"))
sys.path.insert(0, str(REPO_ROOT / "tools" / "director-producer-os" / "validators"))

from audio_imax_dsp import write_srt_vtt  # noqa: E402
from audio_monarch_eargasm_v9 import (  # noqa: E402
    SR,
    AcousticScoreEngineV9,
    SfxVaultV9,
    build_smooth_speech_activity_mask_v9,
    master_pure_scalar_bs1770_v9,
    process_sacred_dialogue_clip_v9,
    render_clean_ambience_bed_v9,
    verify_eargasm_master_v9,
)
from retention_psychology_gatekeeper_v9 import audit_storyboard_retention_v9  # noqa: E402

PROJECT_DIR = Path(__file__).resolve().parent
TMP_DIR = Path("/tmp/python_v9_bench")
VO_DIR = TMP_DIR / "vo"


def main() -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    fps = 30

    vo_specs = [
        {
            "id": "VO_01",
            "file": str(VO_DIR / "vo_01.mp3"),
            "en": "This Burmese python is swallowing prey wider than its own skull, without stopping to breathe for a single second.",
        },
        {
            "id": "VO_02",
            "file": str(VO_DIR / "vo_02.mp3"),
            "en": "Watch the floor of its stretched lower jaw. A muscular cartilage tube pushes out past the teeth like a living snorkel.",
        },
        {
            "id": "VO_03",
            "file": str(VO_DIR / "vo_03.mp3"),
            "en": "While an unfused chin ligament stretches forty three percent wide, that tiny valve keeps pumping fresh air.",
        },
    ]

    clips = []
    t_cursor = 0.22
    acts = []
    gaps = [0.38, 0.36]

    for idx, spec in enumerate(vo_specs):
        leveled = process_sacred_dialogue_clip_v9(spec["file"], target_lufs=-15.5)
        dur = len(leveled) / SR
        t0 = round(t_cursor, 3)
        t1 = round(t0 + dur, 3)
        acts.append({
            "id": spec["id"],
            "t0": t0,
            "t1": t1,
            "dur": round(dur, 3),
            "f0": int(round(t0 * fps)),
            "f1": int(round(t1 * fps)),
            "en": spec["en"],
        })
        clips.append((t0, leveled))
        if idx < len(gaps):
            t_cursor = t1 + gaps[idx]
        else:
            t_cursor = t1 + 0.55

    # Round total duration to an exact integer frame count at 30 fps
    total_frames = int(math.ceil(t_cursor * fps))
    total_dur_s = round(total_frames / fps, 4)
    n_samples = int(round(total_dur_s * SR))

    vo_bus = np.zeros((n_samples, 2), dtype=np.float32)
    for t0, clip in clips:
        i0 = int(round(t0 * SR))
        m = min(len(clip), n_samples - i0)
        vo_bus[i0 : i0 + m] += clip[:m]

    speech_mask = build_smooth_speech_activity_mask_v9(vo_bus, hold_gap_s=0.55)

    # Subdivide ~21s across 7 tight high-retention visual sub-beats (~2.9 - 3.4s each, ZERO stale holds!)
    b1_end = round(acts[0]["t0"] + acts[0]["dur"] * 0.48, 3)
    b2_end = round(acts[0]["t1"] + 0.16, 3)
    b3_end = round(acts[1]["t0"] + acts[1]["dur"] * 0.46, 3)
    b4_end = round(acts[1]["t1"] + 0.16, 3)
    b5_end = round(acts[2]["t0"] + acts[2]["dur"] * 0.42, 3)
    b6_end = round(acts[2]["t0"] + acts[2]["dur"] * 0.84, 3)
    b7_end = total_dur_s

    visual_beats = [
        {
            "id": "B01_WETLAND_SWALLOW_HOOK",
            "t0": 0.0,
            "t1": b1_end,
            "f0": 0,
            "f1": int(round(b1_end * fps)),
            "starts_mid_action": True,
            "stage_preset": "wetland_depth_diorama",
            "camera_mode": "low_angle_scale_monument",
            "opens_loops": ["how_breathe_blocked_throat", "how_jaw_clears_wide_skull"],
            "closes_loops": [],
            "cause_effect": {
                "force": "alternating_pterygoid_tooth_walk",
                "visible_consequence": "continuous_python_neck_stretches_around_real_deer_shoulders",
            },
            "visual_tags": ["real_deer_glb", "continuous_peristaltic_skin_v9"],
        },
        {
            "id": "B02_MACRO_THROAT_SEAL_PARADOX",
            "t0": b1_end,
            "t1": b2_end,
            "f0": int(round(b1_end * fps)),
            "f1": int(round(b2_end * fps)),
            "stage_preset": "wetland_depth_diorama",
            "camera_mode": "low_angle_scale_monument",
            "opens_loops": [],
            "closes_loops": [],
            "cause_effect": {
                "force": "prey_ribcage_plugs_oral_cavity",
                "visible_consequence": "zero_cheek_gap_hermetic_skin_seal_around_fur",
            },
            "visual_tags": ["interscalar_skin_stretch", "wet_saliva_clearcoat"],
        },
        {
            "id": "B03_INFINITE_MEDICAL_ZOOM_GLOTTIS",
            "t0": b2_end,
            "t1": b3_end,
            "f0": int(round(b2_end * fps)),
            "f1": int(round(b3_end * fps)),
            "stage_preset": "wetland_depth_diorama",
            "camera_mode": "infinite_medical_zoom",
            "opens_loops": [],
            "closes_loops": [],
            "cause_effect": {
                "force": "hyoid_protraction_and_csg_cheek_cutaway",
                "visible_consequence": "wet_rima_glottidis_valve_exposed_under_deer_ribcage",
            },
            "visual_tags": ["csg_anatomical_cutaway", "wet_mucosa_sss_ior_1_4", "callout_rima_glottidis"],
        },
        {
            "id": "B04_BIOMECH_STUDIO_CARTILAGE_RINGS",
            "t0": b3_end,
            "t1": b4_end,
            "f0": int(round(b3_end * fps)),
            "f1": int(round(b4_end * fps)),
            "stage_preset": "surgical_biomech_studio",
            "camera_mode": "whip_pan_match",
            "opens_loops": [],
            "closes_loops": ["how_breathe_blocked_throat"],
            "cause_effect": {
                "force": "heavy_prey_downward_compression_load",
                "visible_consequence": "c_shaped_tracheal_cartilage_rings_resist_collapse",
            },
            "visual_tags": ["xray_cartilage_rings", "callout_tracheal_rings"],
        },
        {
            "id": "B05_MAMMAL_FUSED_SKULL_CONTRAST",
            "t0": b4_end,
            "t1": b5_end,
            "f0": int(round(b4_end * fps)),
            "f1": int(round(b5_end * fps)),
            "stage_preset": "surgical_biomech_studio",
            "camera_mode": "isometric_diorama_glide",
            "opens_loops": [],
            "closes_loops": [],
            "cause_effect": {
                "force": "mandibular_elevation_against_fused_symphysis",
                "visible_consequence": "mammal_skull_locked_at_fixed_jaw_width",
            },
            "visual_tags": ["real_scattering_skull_glb", "callout_fused_chin"],
        },
        {
            "id": "B06_PYTHON_UNFUSED_43PCT_STRETCH",
            "t0": b5_end,
            "t1": b6_end,
            "f0": int(round(b5_end * fps)),
            "f1": int(round(b6_end * fps)),
            "stage_preset": "surgical_biomech_studio",
            "camera_mode": "whip_pan_match",
            "opens_loops": [],
            "closes_loops": ["how_jaw_clears_wide_skull"],
            "cause_effect": {
                "force": "quadrate_swing_and_mental_ligament_tension",
                "visible_consequence": "unfused_lower_mandibles_spread_43pct_elastic_skin",
            },
            "visual_tags": ["articulated_python_skull", "callout_unfused_symphysis"],
        },
        {
            "id": "B07_WETLAND_MACRO_BREATH_PAYOFF",
            "t0": b6_end,
            "t1": b7_end,
            "f0": int(round(b6_end * fps)),
            "f1": total_frames,
            "stage_preset": "wetland_depth_diorama",
            "camera_mode": "low_angle_scale_monument",
            "opens_loops": [],
            "closes_loops": [],
            "cause_effect": {
                "force": "deep_esophageal_peristalsis_wave_and_glottis_inhale",
                "visible_consequence": "deer_advances_deeper_while_snorkel_valve_pumps_vapor_plume",
            },
            "visual_tags": ["peristalsis_progression", "vapor_breath_plume"],
        },
    ]

    # Run V9 Retention Psychology Gatekeeper BEFORE rendering a single frame!
    storyboard_plan = {
        "format_mode": "documentary_3d",
        "render_config": {
            "width": 1920,
            "height": 1080,
            "render_scale": 1.0,
            "framebuffer_type": "HalfFloatType",
            "has_studio_pmrem_ibl": True,
        },
        "audio_config": {
            "mastering_mode": "pure_scalar_bs1770_sacred_vo_v9",
            "uses_stationary_noise_drone": False,
        },
        "visual_beats": visual_beats,
    }
    gate = audit_storyboard_retention_v9(storyboard_plan)
    assert gate["passed"], f"V9 Retention Gatekeeper REJECTED storyboard: {gate['violations']}"
    print("[V9 RETENTION GATEKEEPER] 100% PASSED:", json.dumps(gate["metrics"], indent=2))

    # Build Frame-Synced Real CC0 Foley + Multi-Sampled Acoustic Score + Silky Clean Ambience!
    vault = SfxVaultV9()
    sfx_bus = np.zeros((n_samples, 2), dtype=np.float32)

    # Beat 1 & 2: Cold-open jaw ratchet & hermetic neck seal
    vault.place_synced(sfx_bus, "impact-medium-soft", moment_s=0.06, gain_db=-4.5, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "bio_slime_01.ogg", moment_s=0.14, gain_db=-5.5, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "mechanical-lock-light", moment_s=b1_end + 0.05, gain_db=-7.5, rate=0.78, pan=-0.18, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "bio_mud_squelch_01.ogg", moment_s=b1_end + 0.15, gain_db=-6.5, pan=0.12, speech_mask=speech_mask)

    # Beat 3: Infinite Medical Zoom into Wet Oral Cutaway + Rima Glottidis Valve Breath!
    vault.place_synced(sfx_bus, "move-zoom-in", moment_s=b2_end + 0.08, gain_db=-3.5, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "whoosh-medium-soft", moment_s=b2_end + 0.25, gain_db=-4.5, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "pop-small-in", moment_s=b2_end + 0.65, gain_db=-6.0, pan=0.22, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "organic_gentle_swish.wav", moment_s=b2_end + 1.35, gain_db=-7.5, rate=0.72, lowpass_hz=1750.0, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "bio_bubble_01.ogg", moment_s=b2_end + 1.42, gain_db=-8.5, speech_mask=speech_mask)

    # Beat 4: Whip-Match into Surgical Studio Cartilage Rings under Load!
    vault.place_synced(sfx_bus, "swish-medium", moment_s=b3_end, gain_db=-4.0, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "riser-1s-soft", moment_s=b3_end + 1.25, gain_db=-5.5, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "impact-light-firm", moment_s=b3_end + 1.26, gain_db=-4.5, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "pop-small-in", moment_s=b3_end + 0.55, gain_db=-6.0, pan=-0.22, speech_mask=speech_mask)

    # Beat 5 & 6: Mammal Fused Skull vs Python +43% Unfused Symphysis Stretch!
    vault.place_synced(sfx_bus, "whoosh-fast-soft", moment_s=b4_end, gain_db=-4.0, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "mechanical-switch-heavy", moment_s=b4_end + 0.55, gain_db=-6.5, rate=0.82, pan=-0.30, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "swish-medium", moment_s=b5_end, gain_db=-4.2, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "bio_slime_06.ogg", moment_s=b5_end + 0.85, gain_db=-5.5, pan=0.28, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "pop-medium-in", moment_s=b5_end + 0.45, gain_db=-6.0, pan=0.25, speech_mask=speech_mask)

    # Beat 7: Final Wetland Macro Peristalsis Wave + Valve Breath Plume + Sub Boom Payoff!
    vault.place_synced(sfx_bus, "reverse-whoosh-short-soft", moment_s=b6_end, gain_db=-4.5, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "boom-hit-medium", moment_s=b6_end + 0.04, gain_db=-4.2, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "bio_slime_10.ogg", moment_s=b6_end + 0.55, gain_db=-5.8, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "organic_gentle_swish.wav", moment_s=acts[2]["t1"] - 0.35, gain_db=-7.0, rate=0.68, lowpass_hz=1700.0, speech_mask=speech_mask)
    vault.place_synced(sfx_bus, "shimmer-short-soft", moment_s=total_dur_s - 0.38, gain_db=-7.5, speech_mask=speech_mask)

    score_engine = AcousticScoreEngineV9()
    score_bus = score_engine.render_documentary_cue_v9(
        duration_s=total_dur_s,
        speech_mask=speech_mask,
        motif_notes=("D2", "A2", "F3", "E3", "Bb2", "F3", "G2", "A3"),
        phrase_bars_s=2.8,
        seed=909,
    )
    amb_bus = render_clean_ambience_bed_v9(total_dur_s, "amb_stream_loop_01.ogg", target_lufs=-49.5)

    master_wav = str(TMP_DIR / "master_v9_bench.wav")
    master_stats = master_pure_scalar_bs1770_v9(
        vo_bus=vo_bus,
        non_vo_bus=sfx_bus + score_bus + amb_bus,
        out_wav=master_wav,
        target_lufs=-14.4,
        max_true_peak_dbfs=-1.2,
    )
    audio_qa = verify_eargasm_master_v9(master_wav, acts)
    print("[V9 EARGASM AUDIO QA] 100% PASSED:", json.dumps({**master_stats, **audio_qa}, indent=2))

    # Write clean Latin-1 safe captions (.srt & .vtt)
    cues = []
    for a in acts:
        words = a["en"].split()
        mid = len(words) // 2
        t_mid = round((a["t0"] + a["t1"]) * 0.5, 3)
        cues.append({"t0": a["t0"], "t1": t_mid, "text": " ".join(words[:mid])})
        cues.append({"t0": t_mid, "t1": a["t1"], "text": " ".join(words[mid:])})
    write_srt_vtt(
        cues,
        str(PROJECT_DIR / "captions_v9_bench.srt"),
        str(PROJECT_DIR / "captions_v9_bench.vtt"),
    )

    timeline = {
        "version": "Monarch-V9-Autonomous-Ultra-Benchmark",
        "fps": fps,
        "width": 1920,
        "height": 1080,
        "render_scale": 1.0,
        "total_frames": total_frames,
        "total_duration_s": total_dur_s,
        "voice_id": "voice-03",
        "acts": acts,
        "visual_beats": visual_beats,
        "cues": cues,
        "retention_audit": gate,
        "audio_verification": {**master_stats, **audio_qa},
    }
    tl_path = PROJECT_DIR / "timeline_v9_bench.json"
    with open(tl_path, "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)
    print(f"[TIMELINE WRITTEN] {tl_path} ({total_dur_s}s | {total_frames} frames @ 30fps)")


if __name__ == "__main__":
    main()
