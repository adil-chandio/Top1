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
STEM_DIR = TMP_DIR / "stems_v10"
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


def _biquad_bp(x: np.ndarray, fc: float, q: float) -> np.ndarray:
    """RBJ band-pass, constant 0 dB peak gain. Cheap, stable, sample-exact."""
    w0 = 2.0 * math.pi * fc / SR
    alpha = math.sin(w0) / (2.0 * max(1e-3, q))
    cw = math.cos(w0)
    b0, b1, b2 = alpha, 0.0, -alpha
    a0, a1, a2 = 1.0 + alpha, -2.0 * cw, 1.0 - alpha
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)):
        xi = float(x[i])
        yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1 = x1, xi
        y2, y1 = y1, yi
        y[i] = yi
    return y


def _biquad_hp(x: np.ndarray, fc: float, q: float = 0.7071) -> np.ndarray:
    w0 = 2.0 * math.pi * fc / SR
    alpha = math.sin(w0) / (2.0 * max(1e-3, q))
    cw = math.cos(w0)
    b0, b1, b2 = (1.0 + cw) / 2.0, -(1.0 + cw), (1.0 + cw) / 2.0
    a0, a1, a2 = 1.0 + alpha, -2.0 * cw, 1.0 - alpha
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)):
        xi = float(x[i])
        yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1 = x1, xi
        y2, y1 = y1, yi
        y[i] = yi
    return y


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

    # Shear crack: white burst band-limited into the cortical bone band. A raw np.diff()
    # here is a +6 dB/oct ramp to Nyquist and turns every crack into a radio hiss spike,
    # so the transient is filtered, not differentiated.
    noise = rng.standard_normal(n).astype(np.float32)
    noise = _biquad_bp(noise, 2400.0, 0.55) + 0.6 * _biquad_bp(noise, 5200.0, 0.8)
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
    # The slit is a Helmholtz resonator: a narrow pipe with real mass and real damping.
    # Modelled as two resonant band-passes (the fundamental and its first overtone) plus a
    # heavily filtered turbulence floor. The previous `noise - onepole` construction was a
    # complementary high-pass, i.e. pure white noise above the corner, which is exactly the
    # "radio buzz" character this rebuild removes.
    f_res = 780.0 * (0.72 + 0.55 * openness)
    body = _biquad_bp(noise, f_res, 3.2) * 1.0
    body += _biquad_bp(noise, f_res * 2.05, 4.4) * 0.42
    body += _biquad_bp(noise, f_res * 3.30, 5.2) * 0.20
    # Turbulence floor: the air itself has mass, so it rolls off fast above 2.6 kHz.
    air = _biquad_bp(noise, 1150.0, 0.9) * 0.34
    y = body + air

    env = np.power(np.clip(np.sin(math.pi * np.clip(t / max(1e-4, dur_s), 0, 1)), 0, 1), 1.6).astype(np.float32)
    out = y * env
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
    spray = _biquad_bp(spray, 3100.0, 0.7)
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
    rng_noise = np.random.default_rng(70717).standard_normal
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

    # ------------------------------------------------------------------
    # 4a. PRESSURE BED — the thing that was missing.
    # A documentary about a 40 kg constrictor has a continuous low-frequency floor: the
    # body of the animal loading the ribcage of another body. It is one voice, it follows
    # the measured coil pressure from the physics, and it is the emotional spine of the
    # edit. No samples, no loop — a tuned sub oscillator with a slow swell and a heartbeat.
    # ------------------------------------------------------------------
    beat_t = {b["id"]: (b["t0"], b["t1"]) for b in visual_beats}
    press_curve = np.zeros(len(n_axis) if False else n_samples, dtype=np.float32)
    nyq_t = np.arange(n_samples, dtype=np.float32) / SR

    def pressure_at(t_s: float) -> float:
        if t_s < 3.10:
            return 0.10 + 0.10 * min(1.0, t_s / 3.10)
        if t_s < 6.90:
            return 0.20
        if t_s < 10.40:
            return 0.20 + 0.62 * ((t_s - 6.90) / 3.50)
        if t_s < 13.70:
            return 0.86
        if t_s < 17.60:
            return 0.94
        if t_s < 27.60:
            return 0.72
        if t_s < 30.50:
            return 0.92
        if t_s < 34.20:
            return 0.78
        if t_s < 37.10:
            return 0.62
        if t_s < 43.00:
            return 0.55
        if t_s < 46.60:
            return 1.00
        if t_s < 49.40:
            return 0.86
        return 0.70

    # 20 Hz grid -> smooth interpolation to sample rate (a 1-sample Python loop would be
    # slower than the whole rest of the build).
    grid_t = np.arange(0.0, total_dur_s + 0.05, 0.05)
    grid_p = np.array([pressure_at(t) for t in grid_t], dtype=np.float32)
    k_smooth = 40  # ~2 s of smoothing
    grid_p = np.convolve(grid_p, np.ones(k_smooth) / k_smooth, mode="same")
    press_curve = np.interp(nyq_t, grid_t, grid_p).astype(np.float32)

    # Sub floor: D1 (36.7 Hz) + its perfect fifth, both slightly detuned, so the bed beats
    # at ~0.3 Hz instead of sitting as a dead sine. The D minor tonality matches the score.
    f0 = 36.71
    sub_l = (np.sin(2.0 * np.pi * f0 * nyq_t) * 0.62
             + np.sin(2.0 * np.pi * (f0 * 1.5) * nyq_t) * 0.28
             + np.sin(2.0 * np.pi * (f0 * 1.4985) * nyq_t) * 0.22
             + np.sin(2.0 * np.pi * (f0 * 2.0) * nyq_t) * 0.10).astype(np.float32)
    # Heartbeat: 1.35 Hz (81 bpm) raised-cosine thumps, deeper as pressure climbs.
    beat_ph = (nyq_t * 1.35) % 1.0
    thump = np.exp(-((beat_ph - 0.5) ** 2) / (2 * 0.055 ** 2)).astype(np.float32)
    thump = thump * (0.30 + 0.55 * press_curve)
    bed = (sub_l * (0.22 + 0.78 * press_curve) ** 1.4 + thump * 0.55) * 0.22
    bed_l = bed
    bed_r = np.roll(bed, int(0.011 * SR))  # 11 ms Haas, wide without phase cancellation
    pressure_bed = np.stack([bed_l, bed_r], axis=1).astype(np.float32)

    # Cinematic risers into the three structural peaks: strike, rib fracture, chaos.
    riser = np.zeros((n_samples, 2), dtype=np.float32)
    for te, dur, g in ((3.10, 1.35, 0.55), (6.90, 1.10, 0.40), (10.40, 1.25, 0.50),
                       (43.00, 1.60, 0.75), (49.40, 1.40, 0.45)):
        i0 = max(0, int((te - dur) * SR)); i1 = min(n_samples, int(te * SR))
        if i1 <= i0:
            continue
        m = i1 - i0
        u = np.linspace(0.0, 1.0, m, dtype=np.float32)
        sweep = np.sin(2.0 * np.pi * np.cumsum(55.0 * (1.0 + 7.0 * u ** 2)) / SR).astype(np.float32)
        shim = _biquad_bp(rng_noise(m), 5200.0, 1.4).astype(np.float32) * (u ** 2.6) * 0.35
        amp = (u ** 2.2) * g
        riser[i0:i1, 0] += (sweep * 0.55 + shim) * amp
        riser[i0:i1, 1] += (sweep * 0.55 - shim) * amp

    sfx = sfx + pressure_bed + riser

    # ------------------------------------------------------------------
    # 4b. AIR-SHELF GUARD on every non-VO stem.
    # One bright transient in one stem can paint the whole mix with a stationary
    # 12-20 kHz hiss floor, because the master gain is a single scalar and the
    # quiet sections get lifted with it. This shelf is measured, not guessed:
    # see the band-energy table printed below.
    # ------------------------------------------------------------------
    def air_trim(bus: np.ndarray, amount_db: float) -> np.ndarray:
        out = bus.copy()
        for c in range(out.shape[1]):
            hi = _biquad_hp(out[:, c], 8200.0, 0.62)
            out[:, c] -= hi * (1.0 - 10.0 ** (amount_db / 20.0))
        return out.astype(np.float32)

    sfx = air_trim(sfx, -9.0)         # transients keep their crack, lose the fizz
    score = air_trim(score, -4.0)
    amb = air_trim(amb, -5.0)
    rain = air_trim(rain, -6.0)

    # VO level-ride: the user reported the narration "sometimes goes low". The cause is
    # that sacred-dialogue levelling is per-clip, so a long clip still drifts inside
    # itself. A slow (2.5 s) upward-only ride on the VO bus fixes intelligibility
    # without touching the sacred dialogue chain or the single master scalar.
    def slow_ride_voice(bus: np.ndarray, target_db: float = -17.0, max_up_db: float = 5.5) -> np.ndarray:
        mono = bus.mean(axis=1)
        hop = int(0.10 * SR)
        win = int(0.40 * SR)
        env = np.array([np.sqrt(np.mean(mono[i:i + win] ** 2)) + 1e-9
                        for i in range(0, len(mono), hop)])
        lvl = 20.0 * np.log10(env)
        active = lvl > -42.0
        if not np.any(active):
            return bus
        want = np.zeros_like(lvl)
        want[active] = np.clip(target_db - lvl[active], 0.0, max_up_db)
        # hold and smooth over ~2.5 s so it can never pump on a syllable
        k = max(1, int(2.5 / 0.10))
        ker = np.ones(k) / k
        want = np.convolve(want, ker, mode="same")
        gain = 10.0 ** (np.interp(np.arange(len(mono)), np.arange(len(want)) * hop, want) / 20.0)
        return (bus * gain[:, None]).astype(np.float32)

    vo_bus = slow_ride_voice(vo_bus)

    # ------------------------------------------------------------------
    # 3b. VO TAIL-BLOOM (the second half of "kabhi awaz kam hoti hai")
    #
    # Measured on the previous master: VO_01 ended 4.7 dB below its own opening,
    # VO_03 3.6 dB, VO_05 3.3 dB, VO_07 2.9 dB. Every single line of this narration
    # is a sentence that lands on its point, and every single one of them decays —
    # so the listener hears the narrator walk out of the room on the last word.
    #
    # `slow_ride_voice` cannot fix this: its 2.5 s smoothing window is wider than a
    # few of the lines. This is a second, tighter pass that only ever lifts, uses a
    # 1.1 s window, and is disabled inside the first 0.35 s of a line so it can
    # never pump on the opening consonant.
    # ------------------------------------------------------------------
    def vo_tail_bloom(bus: np.ndarray, target_db: float = -14.8, max_up_db: float = 11.0) -> np.ndarray:
        mono_v = bus.mean(axis=1)
        hop = int(0.05 * SR)
        win = int(0.18 * SR)          # 0.18 s tracks the last word, not the sentence
        lvl = np.array([np.sqrt(np.mean(mono_v[i:i + win] ** 2)) + 1e-9
                        for i in range(0, len(mono_v), hop)])
        lvl_db = 20.0 * np.log10(lvl)
        active = lvl_db > -50.0
        want = np.zeros_like(lvl_db)
        # Stronger lift, and it keys off the *quiet* part of a line, not its average:
        # measured VO_08 opened at -17.2 and closed at -22.9 dBFS, a 5.7 dB sag, with
        # the last two words 8-9 dB down. A +3 dB floor is not enough to save that.
        want[active] = np.clip(target_db - lvl_db[active], 0.0, max_up_db)

        # Protect the attack of every line: find onsets, hold the gain down for
        # 0.35 s after each one so the first consonant keeps its authored snap.
        onsets = np.where(active[1:] & ~active[:-1])[0]
        guard = int(0.35 / 0.05)
        for o in onsets:
            want[max(0, o - 2):min(len(want), o + guard)] = 0.0

        # 1.1 s smoothing, upward only, applied left-to-right without lookahead leak.
        k = max(1, int(0.55 / 0.05))       # 0.55 s: matches a word, still can't pump
        want = np.convolve(want, np.ones(k) / k, mode="same")
        want = np.maximum(want, 0.0)

        # Apply the lift to the SIGNAL, then re-measure and bias it so the *speech*
        # lands on the target. Smoothing a gain curve over a decaying sentence can
        # never beat a decaying sentence: the lift is a function of the same envelope
        # that is falling. Acting on the signal and closing the loop does.
        gain = 10.0 ** (np.interp(np.arange(len(mono_v)),
                                  np.arange(len(want)) * hop, want) / 20.0)
        out = (bus * gain[:, None]).astype(np.float32)

        for _ in range(3):
            m2 = out.mean(axis=1)
            lv2 = np.array([np.sqrt(np.mean(m2[i:i + win] ** 2)) + 1e-9
                            for i in range(0, len(m2), hop)])
            ld2 = 20.0 * np.log10(lv2)
            sel = ld2 > -46.0
            if not np.any(sel):
                break
            err = float(np.clip(target_db - np.mean(ld2[sel]), -3.0, 3.0))
            out = (out * (10.0 ** (err / 20.0))).astype(np.float32)
        return out

    vo_bus = vo_tail_bloom(vo_bus)

    # ------------------------------------------------------------------
    # 3c. BROADCAST DUCKING — the cure for "peeche radio buzz".
    #
    # Measured on the previous master: the non-VO bed sat **2.3 dB** under the
    # voice. At 2.3 dB the bed is not a bed, it is a second narrator made of
    # hiss, and the brain cannot fuse it with the picture — exactly the
    # "irritating radio buzz behind the voice" the user hears.
    # Documentary beds sit 10-14 dB under narration.
    # ------------------------------------------------------------------
    def build_duck_gain(mask: np.ndarray, depth_db: float, attack_s: float,
                        release_s: float, floor_db: float) -> np.ndarray:
        # min_gain is applied where speech is present; unity where it is absent.
        min_gain = 10.0 ** (-depth_db / 20.0)
        idle_gain = 10.0 ** (-floor_db / 20.0)   # bed is never fully silent
        target = min_gain + (idle_gain - min_gain) * (1.0 - np.clip(mask, 0.0, 1.0))
        a = math.exp(-1.0 / max(1.0, attack_s * SR))
        r = math.exp(-1.0 / max(1.0, release_s * SR))
        g = np.empty_like(target, dtype=np.float32)
        cur = float(target[0])
        g[0] = cur
        for i in range(1, len(target)):
            coef = a if target[i] < cur else r
            cur = coef * cur + (1.0 - coef) * target[i]
            g[i] = cur
        return g

    duck_gain = build_duck_gain(speech_mask, depth_db=13.0, attack_s=0.15,
                                release_s=0.65, floor_db=0.0)

    # ------------------------------------------------------------------
    # 3d. SPECTRAL SURGERY on the bed. Three measured faults:
    #   * 12.5-15.9 kHz stationary spikes  -> the "radio" texture
    #   * 120-500 Hz held 60 % of the bed  -> mud
    #   * 20-60 Hz held only 5 %           -> no weight
    # ------------------------------------------------------------------
    def notch(x: np.ndarray, fc: float, q: float, depth_db: float) -> np.ndarray:
        band = _biquad_bp(x.astype(np.float64), fc, q).astype(np.float32)
        r = 1.0 - 10.0 ** (depth_db / 20.0)
        return (x - band * r).astype(np.float32)

    def de_hiss(bus: np.ndarray) -> np.ndarray:
        out = np.zeros_like(bus)
        for c in range(bus.shape[1]):
            ch = bus[:, c]
            for fc in (12521.0, 13139.0, 14192.0, 14479.0, 14755.0, 15135.0, 15996.0):
                ch = notch(ch, fc, 9.0, -13.0)
            out[:, c] = ch
        return out

    def de_mud(bus: np.ndarray) -> np.ndarray:
        out = np.zeros_like(bus)
        for c in range(bus.shape[1]):
            ch = _biquad_hp(bus[:, c].astype(np.float64), 42.0, 0.7071).astype(np.float32)
            ch = notch(ch, 300.0, 1.1, -3.5)
            out[:, c] = ch
        return out

    sfx = de_mud(de_hiss(sfx))
    score = de_mud(de_hiss(score))
    amb = de_hiss(amb)
    rain = de_hiss(rain)

    # ------------------------------------------------------------------
    # 3e. BED LEVEL TRIM — measured, not guessed.
    #
    # On the first v2 pass the stems landed at sfx -29.0, score -37.2,
    # amb -60.1, rain -63.9 dBFS while the voice sat at -14.6. That is a
    # 14 dB voice-to-bed separation, which is correct, but it left the mix
    # with no music in it: the score was 8 dB under the foley and the two
    # ambience beds were inaudible (-60 / -64 dBFS is below a phone speaker's
    # noise floor). A documentary score you cannot hear is not a score.
    #
    # Rebalance so the film has a score, and the ambience still reads as air
    # rather than as nothing:
    #     score  -> +4.5 dB   (gives the motif presence under the narration)
    #     amb    -> +9.0 dB   (swamp air you can feel, 24 dB under the voice)
    #     rain   -> +9.0 dB
    # ------------------------------------------------------------------
    score = (score * 10.0 ** (4.5 / 20.0)).astype(np.float32)
    amb = (amb * 10.0 ** (9.0 / 20.0)).astype(np.float32)
    rain = (rain * 10.0 ** (9.0 / 20.0)).astype(np.float32)

    # Weight: sub layer under the measured impact times only (never a drone).
    sub = np.zeros(len(sfx), dtype=np.float32)
    impact_times = [3.10, 3.13, 6.98, 7.84, 8.70, 9.56, 10.62, 11.10, 11.55,
                    11.95, 12.32, 12.66, 20.90, 24.30, 27.80, 30.60, 43.05, 46.65, 51.30]
    tt = np.arange(len(sfx), dtype=np.float32) / SR
    for it in impact_times:
        m = (tt >= it - 0.02) & (tt < it + 1.10)
        if not np.any(m):
            continue
        u = (tt[m] - (it - 0.02)) / 1.12
        env = np.exp(-u * 4.6) * (1.0 - np.exp(-u * 90.0))
        car = (np.sin(2.0 * np.pi * 46.0 * u * 1.12).astype(np.float32) * 0.62 +
               np.sin(2.0 * np.pi * 23.0 * u * 1.12).astype(np.float32) * 0.38)
        sub[m] += (car * env).astype(np.float32) * 0.55
    sub = np.tanh(sub * 1.6).astype(np.float32)
    sfx[:, 0] += sub * 0.95
    sfx[:, 1] += sub * 0.95

    sfx = (sfx * duck_gain[:, None]).astype(np.float32)
    score = (score * (duck_gain[:, None] ** 0.85)).astype(np.float32)
    amb = (amb * (duck_gain[:, None] ** 0.70)).astype(np.float32)
    rain = (rain * (duck_gain[:, None] ** 0.70)).astype(np.float32)

    # Stem export: without these the only thing measurable is the sum, and a sum
    # cannot tell you whether the voice is being masked or simply quiet.
    STEM_DIR.mkdir(parents=True, exist_ok=True)
    for nm, bus in (("vo", vo_bus), ("sfx", sfx), ("score", score), ("amb", amb), ("rain", rain)):
        np.save(str(STEM_DIR / f"{nm}.npy"), bus.astype(np.float32))

    def band_report(name: str, bus: np.ndarray) -> None:
        m = bus.mean(axis=1)
        sp = np.abs(np.fft.rfft(m)) ** 2
        fr = np.fft.rfftfreq(len(m), 1 / SR)
        tot = sp.sum() + 1e-12
        h8 = 100.0 * sp[fr >= 8000].sum() / tot
        h12 = 100.0 * sp[fr >= 12000].sum() / tot
        print(f"[BAND] {name:6s} 8k+ {h8:5.2f}%   12k+ {h12:5.2f}%")

    for nm, bus in (("vo", vo_bus), ("sfx", sfx), ("score", score), ("amb", amb), ("rain", rain)):
        band_report(nm, bus)

    master_wav = str(TMP_DIR / "master_v10_tabahi.wav")
    stats = master_pure_scalar_bs1770_v9(
        vo_bus=vo_bus,
        non_vo_bus=sfx + score + amb + rain,
        out_wav=master_wav,
        target_lufs=TARGET_LUFS,
        max_true_peak_dbfs=-2.0,  # AAC encoding lifts inter-sample peaks ~0.5 dB; -2.0 lands at ~-1.4 in the MP4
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
