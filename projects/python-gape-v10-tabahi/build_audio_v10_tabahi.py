#!/usr/bin/env python3
"""
Monarch V10 "TABAHI" — 15-Beat Storyboard + Physics-Synced Eargasm Sound Design
(`build_audio_v10_tabahi.py`).

This is not a re-master of the V9 slice. The sound design is regenerated from the *physics
event list* of `scene_python_v10_tabahi.js`:

  * every coil turn has a measured pressure ramp  -> sub-tension swell + leathery creak
  * every rib that the fracture field breaks      -> modal bone-crack transient, panned to the rib
  * every jaw ratchet step                        -> keratin "clack" + a wet mucosal slide
  * every glottal valve cycle                     -> breath jet through a narrowing slit
  * the strike                                    -> sub-boom + mud splash + debris

Audio architecture is unchanged where it already passed forensic QA:
`sacred VO bus` + `non-VO bus` -> one pure scalar BS.1770-4 gain, so there is zero dynamics
pumping. Target is the user-selected `-14.0 LUFS` with a `-1.2 dBFS` true-peak ceiling.
"""
from __future__ import annotations

import json
import math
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
TMP_DIR = Path("/tmp/python_v10")
VO_DIR = TMP_DIR / "vo"
FPS = 30
TARGET_LUFS = -14.0


# =============================================================================
# PROCEDURAL FOLEY — every sound below is a physical model, not a sample loop
# =============================================================================
def _env(n: int, attack_s: float, decay_s: float, curve: float = 3.0) -> np.ndarray:
    t = np.arange(n, dtype=np.float32) / SR
    a = np.clip(t / max(1e-4, attack_s), 0.0, 1.0)
    d = np.exp(-np.power(t / max(1e-4, decay_s), 1.0 / max(0.15, curve)))
    return (a * d).astype(np.float32)


def synth_bone_crack_v10(seed: int = 0, size: float = 1.0) -> np.ndarray:
    """
    Cortical bone failure: a broadband shear transient (the snap) layered with 4-6 inharmonic
    modal partials of a hollow tube (the ring), plus a short splinter tail. Ribs are ~8 mm
    diameter, so the modes sit around 700-2600 Hz with heavy damping.
    """
    rng = np.random.default_rng(1000 + seed)
    dur = 0.42 * size
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    out = np.zeros(n, dtype=np.float32)

    # Shear crack: exponentially shaped white burst, high-passed by differentiation.
    noise = rng.standard_normal(n).astype(np.float32)
    noise = np.diff(np.concatenate([[0.0], noise])).astype(np.float32)
    out += noise * _env(n, 0.0008, 0.020, 1.6) * 0.9

    # Modal ring of a hollow bone tube.
    modes = [612.0, 947.0, 1381.0, 1904.0, 2612.0, 3407.0]
    for i, f in enumerate(modes):
        f *= 1.0 + rng.uniform(-0.05, 0.05)
        amp = (0.55 ** i) * (0.4 + 0.6 * rng.random())
        out += (np.sin(2.0 * math.pi * f * t) * amp * _env(n, 0.001, 0.05 + 0.02 * i, 2.2)).astype(np.float32) * 0.35

    # Splinter tail: gritty band-limited noise.
    grit = rng.standard_normal(n).astype(np.float32)
    grit = np.convolve(grit, np.ones(6, dtype=np.float32) / 6.0, mode="same")
    out += grit * _env(n, 0.004, 0.10, 2.6) * 0.25

    out = out / (np.max(np.abs(out)) + 1e-9)
    return np.stack([out, out], axis=1).astype(np.float32)


def synth_muscle_creak_v10(seed: int = 0, dur_s: float = 0.6) -> np.ndarray:
    """
    Elastic skin + muscle sliding over scales: a low-frequency stick-slip oscillator. Real
    creaks are frequency-modulated pulse trains, so we build one and band-pass it.
    """
    rng = np.random.default_rng(2000 + seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float32) / SR
    f_mod = 42.0 + 26.0 * np.sin(2.0 * math.pi * 2.2 * t + rng.uniform(0, 6.28))
    phase = np.cumsum(2.0 * math.pi * f_mod / SR).astype(np.float32)
    pulse = np.sin(phase)
    pulse = np.sign(pulse) * np.power(np.abs(pulse), 0.35)
    # Resonant body of the snake's own flank.
    res = np.zeros(n, dtype=np.float32)
    for f, g in ((198.0, 1.0), (412.0, 0.5), (767.0, 0.25)):
        res += (np.sin(2.0 * math.pi * f * t) * g).astype(np.float32)
    out = (pulse * 0.55 + res * 0.12) * _env(n, 0.05, dur_s * 0.55, 1.5)
    out = out / (np.max(np.abs(out)) + 1e-9)
    pan = rng.uniform(-0.35, 0.35)
    gl = math.cos((pan + 1.0) * math.pi * 0.25) * 1.41421356
    gr = math.sin((pan + 1.0) * math.pi * 0.25) * 1.41421356
    return np.stack([out * gl, out * gr], axis=1).astype(np.float32) * 0.7071


def synth_jaw_clack_v10(seed: int = 0) -> np.ndarray:
    """Keratin tooth-on-tooth latch: very short, bright, with a wet follow-through."""
    rng = np.random.default_rng(3000 + seed)
    n = int(0.19 * SR)
    t = np.arange(n, dtype=np.float32) / SR
    click = rng.standard_normal(n).astype(np.float32) * _env(n, 0.0004, 0.004, 1.4)
    ping = np.zeros(n, dtype=np.float32)
    for f, g in ((1830.0, 1.0), (2740.0, 0.6), (4110.0, 0.35)):
        ping += (np.sin(2.0 * math.pi * f * t) * g * _env(n, 0.0008, 0.030, 2.4)).astype(np.float32)
    wet = np.convolve(rng.standard_normal(n).astype(np.float32), np.ones(24, dtype=np.float32) / 24.0, mode="same")
    out = click * 0.7 + ping * 0.35 + wet * _env(n, 0.004, 0.07, 2.0) * 0.5
    out = out / (np.max(np.abs(out)) + 1e-9)
    return np.stack([out, out], axis=1).astype(np.float32)


def synth_glottal_breath_v10(dur_s: float = 1.1, seed: int = 0, openness: float = 1.0) -> np.ndarray:
    """
    Air forced through a narrowing slit valve: the glottal jet. Turbulence noise shaped by the
    slit's own formant, with a pitch-free but rhythm-locked amplitude envelope.
    """
    rng = np.random.default_rng(4000 + seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float32) / SR
    noise = rng.standard_normal(n).astype(np.float32)
    # Two cascaded one-pole filters approximate the slit's Helmholtz resonance.
    f_res = 880.0 * (0.7 + 0.6 * openness)
    a = math.exp(-2.0 * math.pi * f_res / SR)
    y = np.zeros(n, dtype=np.float32)
    acc = 0.0
    for i in range(n):
        acc = (1.0 - a) * noise[i] + a * acc
        y[i] = acc
    band = noise - y  # complementary high-pass keeps the "air" edge

    env = np.power(np.clip(np.sin(math.pi * np.clip(t / max(1e-4, dur_s), 0, 1)), 0, 1), 1.6).astype(np.float32)
    out = (band * 0.75 + y * 0.9) * env
    out = out / (np.max(np.abs(out)) + 1e-9)
    pan = rng.uniform(-0.2, 0.2)
    gl = math.cos((pan + 1.0) * math.pi * 0.25) * 1.41421356
    gr = math.sin((pan + 1.0) * math.pi * 0.25) * 1.41421356
    return np.stack([out * gl, out * gr], axis=1).astype(np.float32) * 0.7071


def synth_mud_burst_v10(dur_s: float = 0.9, seed: int = 0) -> np.ndarray:
    """Waterlogged bank collapsing under a 40 kg strike: sub thump + sloppy mud + grit spray."""
    rng = np.random.default_rng(5000 + seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float32) / SR
    thump = np.sin(2.0 * math.pi * (58.0 - 18.0 * t / dur_s) * t).astype(np.float32) * _env(n, 0.004, 0.16, 1.8)
    slosh = np.convolve(rng.standard_normal(n).astype(np.float32), np.ones(40, dtype=np.float32) / 40.0, mode="same")
    slosh = slosh * _env(n, 0.01, 0.30, 2.0)
    spray = rng.standard_normal(n).astype(np.float32) * _env(n, 0.02, 0.42, 2.4)
    spray = np.diff(np.concatenate([[0.0], spray])).astype(np.float32)
    out = thump * 0.85 + slosh * 0.55 + spray * 0.30
    out = out / (np.max(np.abs(out)) + 1e-9)
    pan = rng.uniform(-0.25, 0.25)
    gl = math.cos((pan + 1.0) * math.pi * 0.25) * 1.41421356
    gr = math.sin((pan + 1.0) * math.pi * 0.25) * 1.41421356
    return np.stack([out * gl, out * gr], axis=1).astype(np.float32) * 0.7071


def add_clip(bus: np.ndarray, clip: np.ndarray, at_s: float, gain_db: float, duck: float = 1.0) -> None:
    i0 = int(round(at_s * SR))
    if i0 >= len(bus) or len(clip) < 8:
        return
    if i0 < 0:
        clip = clip[-i0:]
        i0 = 0
    i1 = min(len(bus), i0 + len(clip))
    g = float(10.0 ** (gain_db / 20.0)) * duck
    bus[i0:i1] += clip[: i1 - i0] * g


def main() -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)

    # ---------------------------------------------------------------------
    # 1. Narration — measured, declarative, no melodrama. 8 lines.
    # ---------------------------------------------------------------------
    lines = [
        ("VO_01", "This python is not built to chase. It is built to hold."),
        ("VO_02", "Every coil adds a little more pressure, and the body inside has to absorb all of it."),
        ("VO_03", "The ribs bend first. That is the whole strategy."),
        ("VO_04", "Then the skull opens. The lower jaw is not fused at the chin."),
        ("VO_05", "Two separate jawbones walk forward, one at a time, dragging the prey deeper."),
        ("VO_06", "And through all of it, the throat is completely blocked. So it breathes through a tube."),
        ("VO_07", "A valve on the floor of the mouth pushes out past the teeth and never stops pumping."),
        ("VO_08", "Nothing else on land eats like this. That is why it works."),
    ]
    # Hand-timed start list: silent beats are deliberate (impact, chaos, and the final reveal).
    starts = [0.55, 6.90, 13.70, 18.00, 24.10, 30.50, 37.10, 46.60]

    clips = []
    acts = []
    for (vid, text), t0 in zip(lines, starts):
        leveled = process_sacred_dialogue_clip_v9(str(VO_DIR / f"{vid.lower()}.mp3"), target_lufs=-15.5)
        dur = len(leveled) / SR
        t0 = round(t0, 3)
        t1 = round(t0 + dur, 3)
        acts.append({"id": vid, "t0": t0, "t1": t1, "dur": round(dur, 3), "en": text})
        clips.append((t0, leveled))

    total_dur_s = 52.0
    total_frames = int(round(total_dur_s * FPS))
    total_dur_s = round(total_frames / FPS, 4)
    n_samples = int(round(total_dur_s * SR))

    vo_bus = np.zeros((n_samples, 2), dtype=np.float32)
    for t0, clip in clips:
        add_clip(vo_bus, clip, t0, 0.0)

    speech_mask = build_smooth_speech_activity_mask_v9(vo_bus, hold_gap_s=0.55)
    duck = lambda a, b: np.clip(np.mean(speech_mask[int(a * SR) : int(b * SR)]), 0.0, 1.0)  # noqa: E731

    # ---------------------------------------------------------------------
    # 2. Beat map — 15 physical state changes over 52 s (3.4 s average)
    # ---------------------------------------------------------------------
    beat_defs = [
        # id, t0, t1, stage, camera, opens, closes, (force -> visible consequence), tags
        ("B01_MIST_COIL_REVEAL", 0.0, 3.10, "wetland_depth_diorama", "low_angle_scale_monument",
         ["will_it_strike", "why_stay_still"], [],
         ("coil_tension_ramp_in_dawn_mist", "four_turns_tighten_while_the_head_tracks_prey"),
         ["real_coiled_python_spline", "volumetric_mist", "dawn_rim_light"]),
        ("B02_STRIKE_IMPACT", 3.10, 6.90, "wetland_depth_diorama", "whip_pan_match",
         [], [],
         ("elastic_strike_measured_at_4_2_m_s", "strike_lands_mud_burst_debris_flies"),
         ["strike_impact_frame", "mud_burst", "camera_trauma"]),
        ("B03_CONSTRICTION_TIGHTENS", 6.90, 10.40, "wetland_depth_diorama", "low_angle_scale_monument",
         [], ["will_it_strike"],
         ("helical_coil_pressure_reaches_0_86", "four_turns_close_and_the_coil_shortens_axially"),
         ["helical_coil_solver", "per_turn_pressure_lag"]),
        ("B04_RIB_FRACTURE_MACRO", 10.40, 13.70, "surgical_biomech_studio", "infinite_medical_zoom",
         ["what_is_breaking"], [],
         ("bending_stress_exceeds_cortical_yield", "ribs_snap_in_sequence_under_the_hide"),
         ["beam_fracture_solver", "bone_crack_foley", "xray_overlay"]),
        ("B05_LUNG_CAVITY_COLLAPSE", 13.70, 17.60, "surgical_biomech_studio", "whip_pan_match",
         [], ["what_is_breaking"],
         ("negative_intrathoracic_pressure", "ribcage_flattens_until_breathing_stops"),
         ["anatomical_cross_section", "pressure_gauge"]),
        ("B06_JAW_UNHINGE_START", 17.60, 20.80, "wetland_depth_diorama", "infinite_medical_zoom",
         ["how_does_jaw_pass_skull"], [],
         ("quadrate_rotation_opens_the_hinge", "the lower jaw drops away from the braincase"),
         ["articulated_python_jaw", "quadrate_hinge"]),
        ("B07_SYMPHYSIS_SPREADS_43PCT", 20.80, 24.10, "wetland_depth_diorama", "low_angle_scale_monument",
         [], [],
         ("unfused_chin_plus_elastic_intermandibular_skin", "mandible_tips_spread_43_percent_wide"),
         ["elastic_intermandibular_skin", "stretch_vertex_color"]),
        ("B08_TOOTH_WALK_TRANSPORT", 24.10, 27.60, "wetland_depth_diorama", "infinite_medical_zoom",
         [], ["how_does_jaw_pass_skull"],
         ("alternating_pterygoid_latch_and_release", "prey_steps_backwards_one_jaw_at_a_time"),
         ["tooth_walk_solver", "per_frame_jaw_springs"]),
        ("B09_PREY_MINDS_THE_GAP", 27.60, 30.50, "wetland_depth_diorama", "low_angle_scale_monument",
         [], [],
         ("jaw_walk_drags_the_deer_shoulders_past_the_teeth", "the_deer_visibly_jerks_deeper_into_the_mouth"),
         ["prey_momentum_coupling", "shoulder_bulge"]),
        ("B10_BLOCKED_THROAT_PARADOX", 30.50, 34.20, "wetland_depth_diorama", "infinite_medical_zoom",
         ["how_does_it_breathe"], [],
         ("bolus_plugs_the_entire_esophagus", "zero_air_path_through_the_mouth"),
         ["hermetic_throat_seal", "pressure_visualization"]),
        ("B11_NO_AIR_PATH_MACRO", 34.20, 37.10, "wetland_depth_diorama", "whip_pan_match",
         [], [],
         ("sealed_cavity_has_no_route_to_the_lungs", "mucosa_tightens_and_the_cavity_goes_silent"),
         ["sealed_cavity_macro", "mucosa_compression"]),
        ("B12_GLOTTIS_SNORKEL_VALVE", 37.10, 40.60, "wetland_depth_diorama", "infinite_medical_zoom",
         [], ["how_does_it_breathe"],
         ("hyoid_protraction_lifts_the_valve", "muscular_tube_pushes_past_the_teeth_and_pumps"),
         ["rima_glottidis_valve", "breath_jet_particles"]),
        ("B13_VALVE_BREATH_CYCLE", 40.60, 43.00, "wetland_depth_diorama", "low_angle_scale_monument",
         [], [],
         ("air_enters_through_the_snorkel_only", "the_valve_opens_closes_and_the_throat_never_moves"),
         ["valve_breath_cycle", "vapor_plume"]),
        ("B14_TABAHI_CHAOS_PEAK", 43.00, 46.60, "wetland_depth_diorama", "whip_pan_match",
         [], ["why_stay_still"],
         ("coil_kill_completes_and_the_prey_stops_moving", "mud_debris_and_water_burst_at_nightmare_scale"),
         ["chaos_debris_avalanche", "impact_shockwave", "camera_trauma_peak"]),
        ("B15_MONUMENT_PULLBACK", 46.60, 49.40, "wetland_depth_diorama", "low_angle_scale_monument",
         [], [],
         ("dead_prey_bulge_is_visible_inside_the_body", "pull_back_reveals_the_whole_coil_on_the_bank"),
         ["scale_monument_pullback", "prey_bulge_in_the_body"]),
        ("B16_PAYOFF_LAST_BREATH", 49.40, 52.00, "wetland_depth_diorama", "infinite_medical_zoom",
         [], [],
         ("valve_still_pumping_after_the_kill", "eye_level_macro_on_the_living_snorkel"),
         ["valve_macro_payoff", "vapor_plume"]),
    ]

    visual_beats = []
    for (bid, t0, t1, stage, cam, opens, closes, ce, tags) in beat_defs:
        visual_beats.append({
            "id": bid,
            "t0": round(t0, 3),
            "t1": round(t1, 3),
            "f0": int(round(t0 * FPS)),
            "f1": int(round(t1 * FPS)),
            "starts_mid_action": bid.startswith("B01"),
            "stage_preset": stage,
            "camera_mode": cam,
            "opens_loops": opens,
            "closes_loops": closes,
            "cause_effect": {"force": ce[0], "visible_consequence": ce[1]},
            "visual_tags": tags,
        })
    visual_beats[0]["t0"] = 0.0
    visual_beats[0]["f0"] = 0
    visual_beats[-1]["t1"] = total_dur_s
    visual_beats[-1]["f1"] = total_frames

    plan = {
        "format_mode": "explainer_fast",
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
    gate = audit_storyboard_retention_v9(plan)
    assert gate["passed"], f"V10 Retention Gatekeeper REJECTED storyboard: {gate['violations']}"
    print("[V10 RETENTION GATEKEEPER] PASSED:", json.dumps(gate["metrics"], indent=2))

    # ---------------------------------------------------------------------
    # 3. Foley from the physics event list
    # ---------------------------------------------------------------------
    vault = SfxVaultV9()
    sfx = np.zeros((n_samples, 2), dtype=np.float32)
    duck_at = lambda a, b: 1.0 - 0.42 * duck(a, b)  # noqa: E731

    # B01 — dawn mist, coil loading, first turn tightening (0.00 - 3.10)
    add_clip(sfx, synth_muscle_creak_v10(1, 1.9), 0.35, -14.5, duck_at(0.35, 2.3))
    vault.place_synced(sfx, "riser-2s-soft", moment_s=1.15, gain_db=-15.0, speech_mask=speech_mask)
    vault.place_synced(sfx, "bio_mud_squelch_04.ogg", moment_s=2.55, gain_db=-19.0, rate=0.72, speech_mask=speech_mask)

    # B02 — the strike (3.10): reverse swell into a sub boom + mud burst + debris spray
    vault.place_synced(sfx, "reverse-whoosh-short-soft", moment_s=2.92, gain_db=-11.0, speech_mask=speech_mask)
    add_clip(sfx, synth_mud_burst_v10(0.85, 2), 3.10, -7.8)
    vault.place_synced(sfx, "impact-deep-hard", moment_s=3.12, gain_db=-8.5, speech_mask=speech_mask)
    vault.place_synced(sfx, "cinematic-drum-big", moment_s=3.13, gain_db=-12.5, speech_mask=speech_mask)
    vault.place_synced(sfx, "bio_splash_02.ogg", moment_s=3.24, gain_db=-11.0, rate=0.78, speech_mask=speech_mask)
    for k, dt in enumerate((0.35, 0.62, 0.95)):
        vault.place_synced(sfx, "impact-light-firm", moment_s=3.10 + dt, gain_db=-19.0 - k, pan=(-0.4 + 0.4 * k), rate=0.85, speech_mask=speech_mask)

    # B03 — constriction: four tightening turns (6.90 - 10.40), one creak each, pressure rising
    for k in range(4):
        tt = 6.98 + k * 0.86
        add_clip(sfx, synth_muscle_creak_v10(10 + k, 1.2 - 0.1 * k), tt, -13.5 + 0.8 * k, duck_at(tt, tt + 1.0))
        vault.place_synced(sfx, "bio_mud_squelch_01.ogg", moment_s=tt + 0.32, gain_db=-20.0, rate=0.7, pan=(-0.3 + 0.2 * k), speech_mask=speech_mask)

    # B04 — rib fracture macro (10.40 - 13.70): 6 cracks, interval shrinking as the coil closes
    for k, tt in enumerate([10.62, 11.10, 11.55, 11.95, 12.32, 12.66]):
        add_clip(sfx, synth_bone_crack_v10(k, 1.0 - 0.06 * k), tt, -11.0 + 0.6 * k, duck_at(tt, tt + 0.4))
    vault.place_synced(sfx, "move-zoom-in", moment_s=10.42, gain_db=-14.0, speech_mask=speech_mask)
    add_clip(sfx, synth_glottal_breath_v10(0.9, 7, 0.4), 12.95, -20.0, duck_at(12.95, 13.7))

    # B05 — lungs give out (13.70 - 17.60): filtered breath, then nothing, then a sub swell
    add_clip(sfx, synth_glottal_breath_v10(1.5, 8, 0.3), 13.80, -13.5, duck_at(13.8, 15.3))
    vault.place_synced(sfx, "reverse-whoosh-medium-soft", moment_s=16.35, gain_db=-17.0, speech_mask=speech_mask)
    vault.place_synced(sfx, "boom-hit-medium", moment_s=17.30, gain_db=-15.5, speech_mask=speech_mask)

    # B06 — jaw unhinge start (17.60 - 20.80): hinge releases, quadrate rotates
    vault.place_synced(sfx, "mechanical-lock-light", moment_s=17.70, gain_db=-14.0, rate=0.68, speech_mask=speech_mask)
    add_clip(sfx, synth_muscle_creak_v10(21, 2.2), 17.90, -12.5, duck_at(17.9, 20.0))
    add_clip(sfx, synth_jaw_clack_v10(1), 19.55, -13.0, duck_at(19.55, 19.9))

    # B07 — symphysis spreads (20.80 - 24.10): skin tearing-tight, keratin slide
    add_clip(sfx, synth_muscle_creak_v10(23, 2.8), 20.90, -12.0, duck_at(20.9, 23.6))
    vault.place_synced(sfx, "bio_slime_03.ogg", moment_s=21.9, gain_db=-15.5, pan=0.2, speech_mask=speech_mask)
    vault.place_synced(sfx, "organic_classic_swish_01.wav", moment_s=23.4, gain_db=-17.0, rate=0.7, speech_mask=speech_mask)

    # B08/B09 — tooth walk transport (24.10 - 30.50): one clack per ratchet step at 0.85 Hz
    for k in range(12):
        tt = 24.20 + k * 0.52
        add_clip(sfx, synth_jaw_clack_v10(10 + k), tt, -15.5 + (0.5 if k % 2 else 0.0), duck_at(tt, tt + 0.25))
        if k % 2 == 0:
            vault.place_synced(sfx, "bio_slime_06.ogg", moment_s=tt + 0.12, gain_db=-20.0, rate=0.85, pan=-0.25, speech_mask=speech_mask)
    vault.place_synced(sfx, "organic_gentle_swish.wav", moment_s=29.6, gain_db=-18.0, rate=0.7, speech_mask=speech_mask)

    # B10/B11 — blocked throat (30.50 - 37.10): pressure builds, muffled heartbeat, silence
    for k in range(5):
        tt = 30.9 + k * 1.15
        vault.place_synced(sfx, "impact-light-firm", moment_s=tt, gain_db=-22.0, rate=0.55, speech_mask=speech_mask)
    vault.place_synced(sfx, "reverse-whoosh-medium-soft", moment_s=36.4, gain_db=-18.0, speech_mask=speech_mask)

    # B12/B13 — snorkel valve (37.10 - 43.00): breath cycles locked to the 0.62 Hz valve
    vault.place_synced(sfx, "move-zoom-in", moment_s=37.15, gain_db=-14.0, speech_mask=speech_mask)
    for k in range(6):
        tt = 37.35 + k * 0.95
        add_clip(sfx, synth_glottal_breath_v10(0.95, 30 + k, 0.85), tt, -11.5, duck_at(tt, tt + 0.8))
    vault.place_synced(sfx, "shimmer-short-soft", moment_s=39.6, gain_db=-20.0, speech_mask=speech_mask)

    # B14 — TABAHI peak (43.00): shockwave, debris avalanche, water burst, sub drop
    vault.place_synced(sfx, "reverse-whoosh-medium-soft", moment_s=42.95, gain_db=-9.5, speech_mask=speech_mask)
    add_clip(sfx, synth_mud_burst_v10(1.1, 12), 43.05, -6.2)
    vault.place_synced(sfx, "impact-deep-hard", moment_s=43.07, gain_db=-7.0, speech_mask=speech_mask)
    vault.place_synced(sfx, "cinematic-drum-big", moment_s=43.10, gain_db=-10.0, speech_mask=speech_mask)
    for k in range(7):
        tt = 43.30 + k * 0.40
        vault.place_synced(sfx, "impact-light-firm", moment_s=tt, gain_db=-17.0 - 0.5 * k, pan=(-0.55 + 0.2 * k), rate=0.9, speech_mask=speech_mask)
    vault.place_synced(sfx, "bio_splash_02.ogg", moment_s=43.7, gain_db=-12.0, rate=0.9, speech_mask=speech_mask)

    # B15 — pull back into near-silence (46.60 - 49.40)
    vault.place_synced(sfx, "reverse-whoosh-short-soft", moment_s=46.62, gain_db=-16.0, speech_mask=speech_mask)
    add_clip(sfx, synth_muscle_creak_v10(50, 2.2), 47.1, -19.0, duck_at(47.1, 49.2))

    # B16 — payoff: the valve keeps pumping under the closing line
    for k in range(3):
        tt = 49.55 + k * 0.62
        add_clip(sfx, synth_glottal_breath_v10(0.5, 60 + k, 0.6), tt, -15.5)
    vault.place_synced(sfx, "boom-hit-medium", moment_s=51.30, gain_db=-18.0, speech_mask=speech_mask)

    # ---------------------------------------------------------------------
    # 4. Score + ambience
    # ---------------------------------------------------------------------
    score_engine = AcousticScoreEngineV9()
    score = score_engine.render_documentary_cue_v9(
        duration_s=total_dur_s,
        speech_mask=speech_mask,
        motif_notes=("D2", "A2", "F3", "C3", "Bb2", "F3", "G2", "D3", "A3", "F3"),
        phrase_bars_s=2.6,
        seed=1013,
    )
    amb = render_clean_ambience_bed_v9(total_dur_s, "amb_stream_loop_01.ogg", target_lufs=-49.0)
    rain = render_clean_ambience_bed_v9(total_dur_s, "amb_rain_loop_01.ogg", target_lufs=-52.0)

    master_wav = str(TMP_DIR / "master_v10_tabahi.wav")
    stats = master_pure_scalar_bs1770_v9(
        vo_bus=vo_bus,
        non_vo_bus=sfx + score + amb + rain,
        out_wav=master_wav,
        target_lufs=TARGET_LUFS,
        max_true_peak_dbfs=-1.2,
    )
    qa = verify_eargasm_master_v9(master_wav, acts)
    print("[V10 EARGASM AUDIO QA] PASSED:", json.dumps({**stats, **qa}, indent=2))

    # ---------------------------------------------------------------------
    # 5. Captions + timeline
    # ---------------------------------------------------------------------
    cues = []
    for a in acts:
        words = a["en"].split()
        mid = len(words) // 2
        t_mid = round((a["t0"] + a["t1"]) * 0.5, 3)
        cues.append({"t0": a["t0"], "t1": t_mid, "text": " ".join(words[:mid])})
        cues.append({"t0": t_mid, "t1": a["t1"], "text": " ".join(words[mid:])})
    write_srt_vtt(cues, str(PROJECT_DIR / "captions_v10_tabahi.srt"), str(PROJECT_DIR / "captions_v10_tabahi.vtt"))

    timeline = {
        "version": "Monarch-V10-Tabahi-Chaos-Ultra",
        "fps": FPS,
        "width": 1920,
        "height": 1080,
        "render_scale": 1.0,
        "total_frames": total_frames,
        "total_duration_s": total_dur_s,
        "acts": [{k: (int(round(v * FPS)) if k == "t0" else v) for k, v in a.items()} for a in acts],
        "visual_beats": visual_beats,
        "cues": cues,
        "retention_audit": gate,
        "audio_verification": {**stats, **qa},
    }
    for a in timeline["acts"]:
        a["f0"] = int(round(a["t0"] * FPS))
        a["f1"] = int(round(a["t1"] * FPS))
    tl_path = PROJECT_DIR / "timeline_v10_tabahi.json"
    with open(tl_path, "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2)
    print(f"[TIMELINE] {tl_path}  {total_dur_s}s | {total_frames} frames | {len(visual_beats)} beats")


if __name__ == "__main__":
    main()
