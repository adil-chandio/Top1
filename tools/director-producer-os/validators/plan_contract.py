#!/usr/bin/env python3
"""
Top1 plan contract validator (`plan_contract.py`) — V16.1 hardening.

Forensic finding (2026-12-02): the documented `director-plan.schema.json` enums and the plans that
actually exist disagreed in every single file (e.g. `HARD_CUT_ON_ACTION` vs `cut_on_action`,
`high_angle` vs `high_angle_vulnerable`, `dof_mode: "moderate"`, `overhead_90`). Because nothing
validated the contract, a plan could carry invented vocabulary (`shot_size: "ULTRA_WIDE_MEGA"`) and
still clear every linter gate.

This module closes that hole without rewriting history:

  1. `normalize_plan()` maps known legacy spellings onto the canonical vocabulary (deterministic,
     reported in the lint summary as `normalized_aliases`).
  2. `validate_plan_contract()` then rejects anything the canonical vocabulary does not know, with
     `CONTRACT-xx` errors that name the file field and the offending value.

It is a deliberately small, dependency-free subset validator: enums, numeric ranges, tuple shapes
and required keys for the fields a renderer actually consumes.
"""
from __future__ import annotations

import json
import os
from typing import Any

HERE = os.path.dirname(os.path.abspath(__file__))
SCHEMA_PATH = os.path.abspath(os.path.join(HERE, "..", "schemas", "director-plan.schema.json"))

FORMATS = ("9:16_short", "16:9_long")
FPS = (24, 30, 60)

SHOT_SIZE = ("EWS", "WS", "MWS", "MS", "MCU", "CU", "BCU", "ECU", "MACRO")
CAMERA_ANGLE = (
    "eye_level",
    "low_angle_hero",
    "high_angle_vulnerable",
    "overhead_gods_eye",
    "ground_worm_level",
    "dutch_unease",
    "ots_relational",
    "pov_first_person",
    "isometric_section",
)
POV_MODE = ("objective", "subjective")
DOF_MODE = ("deep", "medium", "shallow")
MOVE = (
    "static",
    "push_in",
    "pull_out",
    "truck_lateral",
    "pedestal_vertical",
    "crane_arc",
    "orbit_arc",
    "pan",
    "tilt",
    "whip_pan",
    "dolly_zoom",
    "rack_focus_locked",
    "tracking_follow",
    "vehicle_or_body_mount",
    "probe_macro_glide",
)
MOTIVATION = (
    "HOLD_STILLNESS",
    "FOLLOW",
    "REVEAL",
    "APPROACH",
    "WITHDRAW",
    "RELATE",
    "ORIENT",
    "SUBJECTIVE",
    "RHYTHM",
    "EXPRESSIVE",
)
CUT_IN_TYPE = (
    "opening_frame",
    "hard_cut",
    "cut_on_action",
    "match_cut_shape",
    "match_cut_motion",
    "foreground_wipe",
    "j_cut_audio_lead",
    "l_cut_audio_trail",
    "cross_cut_parallel",
    "loop_seam_match",
)
MURCH_CUT_DRIVER = ("emotion_51", "story_23", "rhythm_10", "eye_trace_7", "screen_plane_5", "spatial_3d_4")

# Legacy spellings observed in real plans (2026-10..2026-12). Mapping is presentational only:
# it never changes the story, the staging or the physics — only the token the renderer reads.
ALIASES: dict[str, dict[str, str]] = {
    "camera_angle": {
        "high_angle": "high_angle_vulnerable",
        "low_angle": "low_angle_hero",
        "overhead_90": "overhead_gods_eye",
        "overhead": "overhead_gods_eye",
        "dutch": "dutch_unease",
        "eye-level": "eye_level",
    },
    "dof_mode": {"moderate": "medium", "deep_focus": "deep", "shallow_focus": "shallow"},
    "cut_in_type": {
        "HARD_CUT_ON_ACTION": "cut_on_action",
        "HARD_CUT": "hard_cut",
        "CUT_ON_ACTION": "cut_on_action",
        "J_CUT_AUDIO_LEAD": "j_cut_audio_lead",
        "L_CUT_AUDIO_TRAIL": "l_cut_audio_trail",
        "MATCH_CUT_SHAPE": "match_cut_shape",
        "MATCH_CUT_GEOMETRY": "match_cut_shape",
        "LOOP_SEAM_MATCH": "loop_seam_match",
        "MATCH_CUT_MOTION": "match_cut_motion",
        "OPENING_FRAME": "opening_frame",
        "CROSS_CUT_PARALLEL": "cross_cut_parallel",
        "FOREGROUND_WIPE": "foreground_wipe",
        "OCCLUSION_WIPE_NATURAL": "foreground_wipe",
        "rack_focus_locked": "match_cut_motion",
    },
    "murch_cut_driver": {
        "EMOTION_51": "emotion_51",
        "STORY_23": "story_23",
        "RHYTHM_10": "rhythm_10",
        "RHYTHM_29": "rhythm_10",
        "EYE_TRACE_7": "eye_trace_7",
        "SCREEN_PLANE_5": "screen_plane_5",
        "SPATIAL_3D_4": "spatial_3d_4",
        "SPACE_3D_4": "spatial_3d_4",
    },
    "shot_size": {"ULTRA_WIDE": "EWS", "wide": "WS", "medium": "MS", "close": "CU", "macro": "MACRO"},
    "motivation": {
        "hold_stillness": "HOLD_STILLNESS",
        "follow": "FOLLOW",
        "reveal": "REVEAL",
        "approach": "APPROACH",
        "withdraw": "WITHDRAW",
        "relate": "RELATE",
        "orient": "ORIENT",
        "subjective": "SUBJECTIVE",
        "rhythm": "RHYTHM",
        "expressive": "EXPRESSIVE",
    },
}

SHOT_ENUMS = {
    "shot_size": SHOT_SIZE,
    "camera_angle": CAMERA_ANGLE,
    "pov_mode": POV_MODE,
    "dof_mode": DOF_MODE,
    "move": MOVE,
    "motivation": MOTIVATION,
    "cut_in_type": CUT_IN_TYPE,
    "murch_cut_driver": MURCH_CUT_DRIVER,
}

XYZ_FIELDS = ("camera_pos_xyz", "look_at_xyz", "subject_anchor_xyz")
XY_FIELDS = ("eye_trace_start_xy", "eye_trace_end_xy")


def _alias(field: str, value: Any) -> Any:
    table = ALIASES.get(field, {})
    if isinstance(value, str) and value in table:
        return table[value]
    return value


def normalize_plan(plan: dict[str, Any]) -> tuple[dict[str, Any], int]:
    """Return a normalized deep copy of the plan plus the number of aliases rewritten."""
    normalized = json.loads(json.dumps(plan))
    hits = 0
    for shot in normalized.get("shots", []) or []:
        for field in SHOT_ENUMS:
            if field in shot:
                new = _alias(field, shot[field])
                if new != shot[field]:
                    shot[field] = new
                    hits += 1
    return normalized, hits


def validate_plan_contract(plan: dict[str, Any]) -> list[str]:
    """Reject vocabulary, shapes and ranges the renderer cannot consume."""
    errors: list[str] = []

    # Top level
    if plan.get("format") not in FORMATS:
        errors.append(f"CONTRACT-01: format '{plan.get('format')}' is not one of {list(FORMATS)}.")
    if plan.get("fps") not in FPS:
        errors.append(f"CONTRACT-01: fps '{plan.get('fps')}' is not one of {list(FPS)}.")
    dur = plan.get("duration_s")
    if not isinstance(dur, (int, float)) or isinstance(dur, bool) or dur <= 3.0:
        errors.append(f"CONTRACT-01: duration_s must be a number > 3.0, got {dur!r}.")

    shots = plan.get("shots")
    if not isinstance(shots, list) or not shots:
        errors.append("CONTRACT-02: shots must be a non-empty array.")
        return errors

    seen_ids: set[str] = set()
    for shot in shots:
        if not isinstance(shot, dict):
            errors.append("CONTRACT-02: every shot must be an object.")
            continue
        sid = str(shot.get("id", "<missing-id>"))
        if sid in seen_ids:
            errors.append(f"CONTRACT-02: duplicate shot id '{sid}'.")
        seen_ids.add(sid)

        for field, allowed in SHOT_ENUMS.items():
            if field not in shot:
                errors.append(f"CONTRACT-03: {sid} is missing required field '{field}'.")
                continue
            if shot[field] not in allowed:
                errors.append(
                    f"CONTRACT-03: {sid}.{field}='{shot[field]}' is not in the canonical vocabulary "
                    f"{list(allowed)}."
                )

        for field in XYZ_FIELDS + XY_FIELDS:
            if field not in shot:
                continue
            value = shot[field]
            want = 2 if field in XY_FIELDS else 3
            if not isinstance(value, list) or len(value) != want:
                errors.append(f"CONTRACT-04: {sid}.{field} must be an array of {want} numbers.")
                continue
            if not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in value):
                errors.append(f"CONTRACT-04: {sid}.{field} must contain only numbers.")
                continue
            if field in XY_FIELDS and not all(0.0 <= float(v) <= 1.0 for v in value):
                errors.append(f"CONTRACT-04: {sid}.{field} must stay inside the 0..1 screen space.")

        lens = shot.get("lens_mm_equiv")
        if not isinstance(lens, (int, float)) or isinstance(lens, bool) or not (12 <= float(lens) <= 300):
            errors.append(f"CONTRACT-05: {sid}.lens_mm_equiv must be a number in [12, 300], got {lens!r}.")
        width = shot.get("subject_width_m")
        if not isinstance(width, (int, float)) or isinstance(width, bool) or float(width) <= 0:
            errors.append(f"CONTRACT-05: {sid}.subject_width_m must be a number > 0, got {width!r}.")
        t0, t1 = shot.get("t0"), shot.get("t1")
        if not isinstance(t0, (int, float)) or not isinstance(t1, (int, float)) or float(t1) <= float(t0):
            errors.append(f"CONTRACT-05: {sid} needs t1 > t0, got {t0!r}..{t1!r}.")

        layers = shot.get("layers_fg_mg_bg")
        if not isinstance(layers, dict):
            errors.append(f"CONTRACT-06: {sid}.layers_fg_mg_bg must be an object with fg/mg/bg.")

    # Beats
    beats = (plan.get("dramaturgy") or {}).get("beats") or []
    if not isinstance(beats, list) or len(beats) < 3:
        errors.append("CONTRACT-07: dramaturgy.beats must contain at least 3 beats.")
    else:
        for beat in beats:
            for key in ("beat_id", "t0", "t1", "intensity_0_to_100", "visual_route"):
                if key not in beat:
                    errors.append(f"CONTRACT-07: beat '{beat.get('beat_id', '?')}' is missing '{key}'.")
            intensity = beat.get("intensity_0_to_100")
            if isinstance(intensity, (int, float)) and not (0 <= float(intensity) <= 100):
                errors.append(f"CONTRACT-07: beat '{beat.get('beat_id')}' intensity must be 0..100.")

    # Sound windows
    windows = (plan.get("sound_dramaturgy") or {}).get("protected_hud_free_climax_windows_s")
    if isinstance(windows, list):
        for w in windows:
            if not isinstance(w, list) or len(w) != 2:
                errors.append("CONTRACT-08: every protected window must be a [start, end] pair.")

    # Scene geography: the fields every plan really carries (schema drift repaired in V16.2).
    geo = plan.get("scene_geography")
    if not isinstance(geo, list) or not geo:
        errors.append("CONTRACT-09: scene_geography must define at least one set.")
    else:
        for scene in geo:
            sid = scene.get("scene_id", "<missing>")
            for key in ("line_of_action_xz", "allowed_camera_side", "scale_reference_object"):
                if key not in scene:
                    errors.append(f"CONTRACT-09: scene '{sid}' is missing '{key}'.")
            if "key_light_direction_xyz" not in scene and "key_light_source_and_direction" not in scene:
                errors.append(
                    f"CONTRACT-09: scene '{sid}' needs either key_light_direction_xyz (vector) or "
                    "key_light_source_and_direction (prose) — an unmotivated key is a guess."
                )
            loa = scene.get("line_of_action_xz")
            if isinstance(loa, list) and len(loa) != 4:
                errors.append(f"CONTRACT-09: scene '{sid}'.line_of_action_xz must have 4 numbers.")

    # Packaging (V16.2): if it exists, it must be publishable.
    packaging = plan.get("packaging")
    if isinstance(packaging, dict):
        title = str(packaging.get("title", "")).strip()
        if title and not (12 <= len(title) <= 70):
            errors.append(f"CONTRACT-10: packaging.title is {len(title)} chars — keep it 12..70.")
        prompt = packaging.get("thumbnail_prompt")
        if prompt is not None and len(str(prompt).strip()) < 20:
            errors.append("CONTRACT-10: packaging.thumbnail_prompt needs >= 20 chars of actual image direction.")

    # Verify the schema file itself still parses (drift guard).
    try:
        json.loads(open(SCHEMA_PATH, "r", encoding="utf-8").read())
    except OSError:
        errors.append(f"CONTRACT-00: cannot read schema at {SCHEMA_PATH}.")

    return errors


if __name__ == "__main__":
    import sys

    path = sys.argv[1]
    raw = json.load(open(path, "r", encoding="utf-8"))
    norm, hits = normalize_plan(raw)
    errs = validate_plan_contract(norm)
    for e in errs:
        print(f"[ERROR] {e}")
    print(f"normalized aliases: {hits}; contract errors: {len(errs)}")
    sys.exit(1 if errs else 0)
