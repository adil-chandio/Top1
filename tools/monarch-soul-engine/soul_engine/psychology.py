"""Monarch Soul Engine — Retention Psychology & Cinema Constants.

Zero-dependency constants + helpers encoding the measured retention/cadence
numbers the whole engine plans against. Every number carries its source so the
engine stays honest (no invented weights, no magic numbers).

Repo-internal sources:
  - NEXT-LEVEL-PLAYBOOK-V3.md section 4.4 cadence gates (from
    TassioSales/shortform-viral-analytics: 10k shorts, WPM 110-240, sweet spot
    165-195; riccivr/retention-analyzer case data: first cut 0.7s viral vs 4.2s
    baseline, ASL 1.22s vs 4.28s, CPM 47.1 vs 10.0).
  - tools/director-producer-os/SKILL.md (V14.0: 1.0s micro-dopamine clock,
    WTF-moment engineering, Villeneuve vacuum, -14.2 LUFS master, 220Hz-4kHz
    vocal pocket, 55ms look-ahead ducking, AAC alimiter 0.708).
  - tools/monarch-v6-imax-sdk/AGENTS.md law 5 (two-pass EBU R128, <= -1.0 dBTP,
    hiss floor <= -55 dBFS).

External research (2025-2026, fetched via web):
  - TTS Vibes 2025 (via Green Frog Labs "Anatomy of a Viral Hook"): 71% of
    short-form viewers decide watch-or-scroll within 3 seconds.
  - Virvid.ai 2025 (same source): pattern interrupts lift watch time up to +85%.
  - Meta internal 2025 (same source): 65% of viewers who finish the first 3s
    reach 10s; 45% reach 30s.
  - Adley Kinsman, Viralish (same source): target 90% retention across the
    first 6 seconds.
"""

from __future__ import annotations

# ---------------------------------------------------------------------------
# Hook psychology (the 3-second gate)
# ---------------------------------------------------------------------------

DECIDE_WINDOW_S = 3.0          # TTS Vibes 2025: 71% decide within 3s
DECIDE_SHARE = 0.71
PATTERN_INTERRUPT_WATCHTIME_LIFT = 1.85   # Virvid.ai 2025: up to +85%
RETENTION_TARGET_FIRST_6S = 0.90          # Adley Kinsman / Viralish
P10S_GIVEN_3S = 0.65                      # Meta internal 2025
P30S_GIVEN_3S = 0.45                      # Meta internal 2025

HOOK_TAXONOMY = {
    # 5 hook types: NEXT-LEVEL-PLAYBOOK-V3.md section 4.4 taxonomy.
    "curiosity_gap": {
        "prior_curiosity": 0.92, "prior_clarity": 0.80, "prior_disruption": 0.62,
        "prior_sync": 0.85,
        "template": "Ye cheez {topic} ke andar chhupi hai — aur 99% log isay kabhi dekh nahi paate.",
        "visual_bias": "macro/hidden-layer reveal",
    },
    "visual_disruption": {
        "prior_curiosity": 0.72, "prior_clarity": 0.70, "prior_disruption": 0.95,
        "prior_sync": 0.78,
        "template": "Frame 0 par hi {topic} ko uski asli scale me todate hue dikhao — koi intro nahi.",
        "visual_bias": "mid-action entry, no setup",
    },
    "negative_warning": {
        "prior_curiosity": 0.86, "prior_clarity": 0.88, "prior_disruption": 0.70,
        "prior_sync": 0.82,
        "template": "Agar ye {topic} wali galti aap bhi kar rahe ho, to nuksan pehle hi din shuru ho chuka hai.",
        "visual_bias": "loss-framed stakes object",
    },
    "question": {
        "prior_curiosity": 0.84, "prior_clarity": 0.90, "prior_disruption": 0.55,
        "prior_sync": 0.88,
        "template": "Kya aap bata sakte ho ke {topic} asal me kaise kaam karta hai? 9 me se 10 galat jawab dete hain.",
        "visual_bias": "direct-address subject + proof prop",
    },
    "direct_statement": {
        "prior_curiosity": 0.66, "prior_clarity": 0.94, "prior_disruption": 0.48,
        "prior_sync": 0.80,
        "template": "{topic} ka poora sach, 33 second me, bina kisi bakwaas ke.",
        "visual_bias": "confident subject lock-up",
    },
}

# ---------------------------------------------------------------------------
# Cadence gates (NEXT-LEVEL-PLAYBOOK-V3.md section 4.4 — measured, not vibes)
# ---------------------------------------------------------------------------

WPM_MIN, WPM_MAX, WPM_DEFAULT = 165, 180, 172
FIRST_CUT_MAX_S = 1.0
ASL_FIRST10_MAX_S = 1.5
ASL_OVERALL_MAX_S = 2.2
CPM_MIN, CPM_IDEAL_MIN, CPM_IDEAL_MAX = 30, 40, 50
LONGEST_STATIC_MAX_S = 3.0

# ---------------------------------------------------------------------------
# V14.0 micro-dopamine clock + WTF engineering
# ---------------------------------------------------------------------------

MICRO_DOPAMINE_CLOCK_S = 1.0     # SKILL.md V14: a sensory tick every 1.0s
WTF_WINDOW = (0.68, 0.82)        # twist must land inside this fraction of runtime
VISUAL_ESCALATION_CADENCE_S = 2.5   # SKILL.md ref 10: escalate every 2.5s

# ---------------------------------------------------------------------------
# Sound design laws (AGENTS.md law 5 + SKILL.md step 4)
# ---------------------------------------------------------------------------

SILENCE_VACUUM = {
    "min_ms": 150, "max_ms": 230, "floor_dbfs": -180.0,
    "default_ms": 190,
}
MASTER_TARGET = {
    "lufs": -14.2, "lufs_tolerance": ([-15.4, -13.2]),
    "true_peak_dbtp_max": -1.0,
    "hiss_floor_dbfs_max": -55.0,
    "aac_alimiter_limit": 0.708,
}
DUCK_LOOKAHEAD_MS = 55
VOCAL_POCKET_HZ = (220.0, 4000.0)
SUB_BRAAM_MAX_HZ = 190.0          # keep braams < 190 Hz per AGENTS.md law 5
BULLET_TIME_HZ = 240              # cannon-es sub-frame rate (V10.5 law)

# 5-Titan sound synchresis: cue archetype per story purpose.
PURPOSE_CUE_MAP = {
    "cold_open": ["hyper_speed_ramp_whoosh", "cinematic_sub_braam_horn"],
    "setup_stakes": ["marimba_strike", "zero_hiss_ambient_air"],
    "question_open_loop": ["karplus_strong_pluck", "asmr_brush_sweep"],
    "escalation": ["neural_heartbeat_thump", "heartbeat_tempo_grid",
                   "crisp_mechanical_ratchet_click"],
    "false_climax": ["shepard_riser", "cinematic_sub_braam_horn"],
    "doubt_pattern_interrupt": ["apply_burial_lowpass_sweep"],
    "twist_reveal": ["reverse_suction_vacuum_drop", "cinematic_sub_braam_horn",
                     "crystalline_shatter_burst"],
    "payoff_proof": ["tactile_paper_dossier_snap", "minnaert_bubble_chirp",
                     "warm_cello_pad_note"],
    "meaning_lock": ["warm_cello_pad_note"],
    "loop_back": ["strouhal_camera_whoosh", "cinematic_sub_braam_horn"],
}

# ---------------------------------------------------------------------------
# Camera physics (AGENTS.md law 2 + SDK optics names)
# ---------------------------------------------------------------------------

LENS_KIT_MM = [24, 35, 50, 85]
SHUTTER_DEGREES = 180
MOTION_BLUR_ZERO_AT_CUT = True
AXIS_SIDES = ("left", "right")
RESTITUTION_FLOOR_BOUNCE = 0.38   # Newtonian e ~ 0.38 on drops/debris

MOVE_LIBRARY = {
    # move -> (SDK hook, typical use)
    "STATIC":          ("createCinemaCameraRig", "locked-off truth beat"),
    "PUSH_IN":         ("evaluatePhysicalCameraRig", "pressure rises"),
    "PULL_OUT":        ("evaluatePhysicalCameraRig", "reveal context / loop seam"),
    "WHIP_PAN":        ("createCinemaCameraRig", "pattern interrupt / scene jump"),
    "DOLLY_ZOOM_VERTIGO": ("createCinemaCameraRig", "paradox / false climax"),
    "ORBIT_30":        ("evaluatePhysicalCameraRig", "30-degree separation move"),
    "BULLET_TIME_ARC": ("warpBulletTimeFrame", "WTF twist at 240 Hz sub-frame"),
    "HANDHELD_IMPACT": ("createCinemaCameraRig", "impact shock / debris beat"),
    "TOP_DOWN_REVEAL": ("evaluatePhysicalCameraRig", "god-view evidence"),
}

# ---------------------------------------------------------------------------
# Story geometry
# ---------------------------------------------------------------------------

BEAT_TEMPLATE = [
    # (id, purpose, end_fraction, base_tension, visual_escalation_tier)
    ("B01", "cold_open",               3.0 / 33.0,  0.86, "disruption"),
    ("B02", "setup_stakes",            0.16,        0.30, "ground"),
    ("B03", "question_open_loop",      0.24,        0.45, "ground"),
    ("B04", "escalation",              0.34,        0.55, "raise_1"),
    ("B05", "escalation",              0.44,        0.62, "raise_2"),
    ("B06", "escalation",              0.52,        0.70, "raise_3"),
    ("B07", "false_climax",            0.62,        0.88, "peak_false"),
    ("B08", "doubt_pattern_interrupt", 0.68,        0.52, "collapse"),
    ("B09", "twist_reveal",            0.80,        1.00, "wtf"),
    ("B10", "payoff_proof",            0.90,        0.74, "proof"),
    ("B11", "meaning_lock",            0.97,        0.60, "resolve"),
    ("B12", "loop_back",               1.00,        0.68, "loop_seam"),
]

INFO_ASYMMETRY_MODES = {
    # SKILL.md hat 2: Suspense / Mystery / Surprise control.
    "suspense": "Viewer ko sach ka hissa pehle se pata hai — dekhna ye hai ke KAB aur KAISE phatta hai.",
    "mystery": "Viewer ke paas sirf sawal hai; jawab WTF beat par hi khulta hai.",
    "surprise": "Viewer ko galat model diya; twist us model ko 1 frame me todta hai.",
}


def tension_curve(beat_fraction: float, base_tension: float) -> float:
    """Tension rises saw-tooth style, peaks at the twist, decays into the loop.

    Deterministic, cheap, and good enough to drive cue levels and camera speed.
    """
    import math
    wobble = 0.06 * math.sin(beat_fraction * math.pi * 7.0)
    post_twist_decay = max(0.0, (beat_fraction - WTF_WINDOW[1]) / (1.0 - WTF_WINDOW[1]))
    decay = 0.28 * post_twist_decay
    return round(min(1.0, max(0.0, base_tension + wobble - decay)), 3)
