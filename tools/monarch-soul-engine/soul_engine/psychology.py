"""Monarch Soul Engine — Retention Psychology & Cinema Constants.

Sources (measured, no invented weights):
  - NEXT-LEVEL-PLAYBOOK-V3.md s4.4 (cadence gates; TassioSales/shortform-viral-analytics
    10k shorts: WPM 110-240 sweet spot 165-195; riccivr/retention-analyzer case
    data: first cut 0.7s viral vs 4.2s baseline, ASL 1.22s vs 4.28s, CPM 47.1 vs 10.0)
  - tools/director-producer-os/SKILL.md V14.0 (1.0s micro-dopamine clock, WTF
    moment engineering, 2.5s visual escalation, Villeneuve vacuum, info asymmetry)
  - tools/monarch-v6-imax-sdk/AGENTS.md laws 2/3/5 (Newtonian, 9:16 fov trig,
    zero VO time-stretch, braams < 190 Hz, 150-230 ms -180 dBFS vacuum,
    55 ms look-ahead ducking, AAC alimiter 0.708, -14.2 LUFS)
"""

from __future__ import annotations

# --- Attention gates (short-form, measured) --------------------------------
WPM_MIN, WPM_MAX, WPM_DEFAULT = 165, 180, 172
FIRST_CUT_MAX_S = 1.0
ASL_FIRST10_MAX_S = 1.5
ASL_OVERALL_MAX_S = 2.2
CPM_MIN, CPM_IDEAL_MIN, CPM_IDEAL_MAX = 30, 40, 50
LONGEST_STATIC_MAX_S = 3.0
SHOTS_33S_MIN, SHOTS_33S_MAX = 20, 26      # V3 s4.4: 33s short carries 20-26 shots

# --- Hook taxonomy (V3 s4.4: one of these five) -----------------------------
HOOK_TYPES = ("curiosity_gap", "visual_disruption", "negative_warning",
              "question", "direct_statement")

# --- V14.0 micro-dopamine clock --------------------------------------------
MICRO_DOPAMINE_CLOCK_S = 1.0     # a sensory tick every 1.0s (SKILL.md V14)
VISUAL_ESCALATION_S = 2.5        # visual escalation cadence (SKILL.md ref 10)
WTF_WINDOW = (0.68, 0.82)        # twist must land inside 68-82% of runtime

# --- Sound laws (AGENTS.md law 5 + eargasm v7 engineering) ------------------
VACUUM_MIN_MS, VACUUM_MAX_MS, VACUUM_DEFAULT_MS = 150, 230, 190
VACUUM_FLOOR_DBFS = -180.0
BRAAM_MAX_HZ = 190.0             # braams stay below the 220 Hz-4 kHz vocal pocket
VOCAL_POCKET_HZ = (220.0, 4000.0)
DUCK_LOOKAHEAD_MS = 55
MASTER_LUFS = -14.2
MASTER_TP_DBTP = -1.0
AAC_ALIMITER_LIMIT = 0.708
VO_TIME_STRETCH = 1.000          # zero VO time-stretch law

# --- Camera physics (AGENTS.md law 2) ---------------------------------------
LENS_KIT_MM = [24, 35, 50, 85]
AXIS_SIDES = ("left", "right")
SHUTTER_DEGREES = 180
MOTION_BLUR_ZERO_AT_CUT = True
BULLET_TIME_HZ = 240
RESTITUTION_BOUNCE = 0.38

# --- Real SDK synth contracts (verified against source, Nov 2026) -----------
# audio_singularity_v14.py
SFX_BRAAM = "cinematic_sub_braam_horn"
SFX_VACUUM_DROP = "reverse_suction_vacuum_drop"
SFX_WHOOSH = "hyper_speed_ramp_whoosh"
SFX_SHATTER = "crystalline_shatter_burst"
SFX_RATCHET = "crisp_mechanical_ratchet_click"
SFX_DOSSIER = "tactile_paper_dossier_snap"
SFX_HEARTBEAT = "neural_heartbeat_thump"
SFX_HEARTBEAT_GRID = "heartbeat_tempo_grid"
SFX_WET_SQUELCH = "visceral_wet_squelch"
SFX_BLADE_SHING = "metallic_blade_shing"
# audio_eargasm_v7.py
SCORE_PLUCK = "synth_karplus_strong_pluck"
SCORE_MARIMBA = "synth_marimba_bar"
SCORE_CELLO = "synth_bowed_warm_cello_pad"
SCORE_SHEPARD = "synth_shepard_suction_into_vacuum"
SCORE_SUB_IMPACT = "synth_clean_sub_impact"
SCORE_WHOOSH = "synth_strouhal_whoosh"
AMBIENCE_AIR = "synth_sub_air_breeze"
ASMR_BRUSH = "synth_phisem_brush_and_grains"
FOLEY_STEPS = "synth_amphibian_crawl_footstep"
FOLEY_ROCK_SPLIT = "synth_geological_rock_split"
VO_POLISH = "normalize_and_polish_vo_clip"
MIX_DUCK = "compute_smooth_sidechain_duck_db"
MIX_MASTER = "build_and_verify_eargasm_master"
# audio_imax_dsp.py
DSP_VACUUM = "apply_vacuum_window"
# audio_spatial_v12.py
SPATIAL_PLACE = "binaural_place_3d_clip"
SPATIAL_RIR = "synth_velvet_rir"
SPATIAL_CONVOLVE = "convolve_acoustic_space"
SPATIAL_ALIGN = "align_words_spectral_flux_v12"

# Real SDK acoustic space presets (synth_velvet_rir)
RIR_PRESETS = ("courtyard_dusk", "wedding_hall_muffled", "lonely_room_clock",
               "fajr_graveyard_mist")

# Real camera SDK hooks (tools/monarch-v6-imax-sdk)
CAM_RIG = "createCinemaCameraRig"
CAM_PHYS_RIG = "evaluatePhysicalCameraRig"
CAM_BULLET_TIME = "warpBulletTimeFrame"
CAM_CURVES = "CinematicCurves"
CAM_OPTICS = "lensMmToThreeFovY"
CAM_AXIS_CHECK = "check180AxisSide"
CAM_30_CHECK = "compute30DegreeSeparation"

# Real move vocabulary (AGENTS.md law 2: Vertigo dolly-zoom on paradox beats,
# critically-damped impact shake, angular-pan velocity blur zeroed at cuts)
MOVE_LIBRARY = {
    "STATIC":            (CAM_PHYS_RIG, "CinematicCurves.easeInOutSine"),
    "PUSH_IN":           (CAM_PHYS_RIG, "CinematicCurves.easeOutCubic"),
    "PULL_OUT":          (CAM_PHYS_RIG, "CinematicCurves.easeInCubic"),
    "WHIP_PAN":          (CAM_RIG, "CinematicCurves.easeInOutQuart"),
    "DOLLY_ZOOM_VERTIGO": (CAM_RIG, "CinematicCurves.easeInOutQuint"),
    "ORBIT_30":          (CAM_PHYS_RIG, "CinematicCurves.linear"),
    "BULLET_TIME_ARC":   (CAM_BULLET_TIME, "CinematicCurves.easeOutBack"),
    "HANDHELD_IMPACT":   (CAM_RIG, "CinematicCurves.recoilSpring"),
    "TOP_DOWN_REVEAL":   (CAM_PHYS_RIG, "CinematicCurves.easeInOutSine"),
}

# --- 12-beat retention spine (fractions of runtime) -------------------------
# purpose, end_fraction, base_tension, tier
BEAT_TEMPLATE = [
    ("B01", "cold_open",               3.0 / 33.0, 0.86, "disruption"),
    ("B02", "setup_stakes",            0.16,       0.30, "ground"),
    ("B03", "question_open_loop",      0.24,       0.45, "ground"),
    ("B04", "escalation",              0.34,       0.55, "raise_1"),
    ("B05", "escalation",              0.44,       0.62, "raise_2"),
    ("B06", "escalation",              0.52,       0.70, "raise_3"),
    ("B07", "false_climax",            0.62,       0.88, "peak_false"),
    ("B08", "doubt_pattern_interrupt", 0.68,       0.52, "collapse"),
    ("B09", "twist_wtf",               0.80,       1.00, "wtf"),
    ("B10", "payoff_proof",            0.90,       0.74, "proof"),
    ("B11", "meaning_lock",            0.97,       0.60, "resolve"),
    ("B12", "loop_back",               1.00,       0.68, "loop_seam"),
]

INFO_ASYMMETRY = ("suspense", "mystery", "surprise")

# VO word-share per purpose (sums to 1.0)
WORD_SHARES = {
    "cold_open": 0.14, "setup_stakes": 0.12, "question_open_loop": 0.10,
    "escalation": 0.24, "false_climax": 0.10, "doubt_pattern_interrupt": 0.04,
    "twist_wtf": 0.09, "payoff_proof": 0.10, "meaning_lock": 0.05,
    "loop_back": 0.02,
}

CLAIM_CATEGORIES_ILLUSTRATIVE = "illustrative-animation"


def tension_curve(beat_fraction: float, base_tension: float) -> float:
    """Saw-tooth tension with post-twist decay. Deterministic, cheap."""
    import math
    wobble = 0.06 * math.sin(beat_fraction * math.pi * 7.0)
    decay = 0.28 * max(0.0, (beat_fraction - WTF_WINDOW[1]) / (1.0 - WTF_WINDOW[1]))
    return round(min(1.0, max(0.0, base_tension + wobble - decay)), 3)
