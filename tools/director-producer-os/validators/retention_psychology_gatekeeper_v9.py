#!/usr/bin/env python3
"""
Monarch V9 Autonomous Ultra — Viewer-Brain Retention Psychology, Visual Causality &
Native-1080p Cinema Gatekeeper (`retention_psychology_gatekeeper_v9.py`).

Codifies empirical viral retention & visual-storytelling laws distilled from:
  - Zack D. Films (`2.2-3.5s` visual state cadence, `0.0s` mid-action cold open, Infinite
    Medical Zoom, surgical cross-sections, 1 clause = 1 physical cause->effect picture)
  - Fern / LEMMiNO / Imperial (5-Rule Cold Open with concrete timestamp/scale + Withheld
    Piece open-loop curiosity stacking + grounded 3D sets with zero empty black voids)
  - Wyzowl / Pro Cinema Sound Design (Sacred -15.5 LUFS VO, zero word-gap ducking breathing,
    frame-synced `sync.at` physical foley)
"""

from __future__ import annotations

from typing import Any, Dict, List, Set

BANNED_ABSTRACT_PROXIES = {
    "pie_chart_disc",
    "unlabeled_floating_spheres",
    "primitive_potato_blob",
    "macaroni_tube_skull",
    "pvc_garden_hose_organ",
    "empty_black_void",
    "static_museum_statue",
}


def audit_storyboard_retention_v9(plan: Dict[str, Any]) -> Dict[str, Any]:
    """
    Validates a V9 production storyboard/shot-plan before a single GPU frame is rendered!
    Returns `{ "passed": bool, "violations": List[str], "metrics": Dict[str, Any] }`.
    """
    violations: List[str] = []
    mode = str(plan.get("format_mode", "documentary_3d"))  # "explainer_fast" | "documentary_3d"
    max_beat_s = 4.2 if mode == "explainer_fast" else 5.5

    # 1. Native Resolution & HDR Pipeline Gate (kills 518p upscale blur forever!)
    render_cfg = plan.get("render_config", {})
    width = int(render_cfg.get("width", 0))
    height = int(render_cfg.get("height", 0))
    render_scale = float(render_cfg.get("render_scale", 0.0))
    fb_type = str(render_cfg.get("framebuffer_type", ""))
    has_env_ibl = bool(render_cfg.get("has_studio_pmrem_ibl", False))

    if min(width, height) < 1080:
        violations.append(f"RESOLUTION_TOO_LOW: {width}x{height} (must be >= 1080p native).")
    if render_scale < 0.98:
        violations.append(
            f"SUB_NATIVE_UPSCALE_BANNED: render_scale={render_scale} (< 0.98 causes blurry 3D under sharp HUD)."
        )
    if fb_type != "HalfFloatType":
        violations.append(f"NON_HDR_FRAMEBUFFER: framebuffer_type={fb_type!r} (must be 'HalfFloatType').")
    if not has_env_ibl:
        violations.append("MISSING_PMREM_IBL: scene.environment studio softbox HDRI is required for wet/PBR realism.")

    # 2. Shot & Visual Sub-Beat Pacing Gate
    beats: List[Dict[str, Any]] = list(plan.get("visual_beats", []))
    if len(beats) < 4:
        violations.append(f"TOO_FEW_VISUAL_BEATS: {len(beats)} beats (minimum 4 required).")
        return {"passed": False, "violations": violations, "metrics": {}}

    first = beats[0]
    if float(first.get("t0", 1.0)) > 0.15 or not bool(first.get("starts_mid_action", False)):
        violations.append("WEAK_COLD_OPEN: Beat 0 must start at t0<=0.15s mid-physical-action (never static/idle).")
    if bool(first.get("is_title_card", False)):
        violations.append("TITLE_CARD_COLD_OPEN_BANNED: Frame 0 must show physical anomaly, never a title card.")

    durations: List[float] = []
    open_loops: Set[str] = set()
    closed_loops: Set[str] = set()
    total_dur = max(float(b.get("t1", 0.0)) for b in beats)
    midpoint_had_open_loop = False

    for idx, b in enumerate(beats):
        bid = str(b.get("id", f"B{idx:02d}"))
        dur = float(b["t1"]) - float(b["t0"])
        durations.append(dur)

        if dur > max_beat_s:
            violations.append(
                f"STALE_HOLD_EXCEEDED [{bid}]: duration={dur:.2f}s > max {max_beat_s:.2f}s without visual state change!"
            )

        stage = str(b.get("stage_preset", "")).strip()
        if not stage or stage in ("void", "empty_black_void", "none"):
            violations.append(f"EMPTY_VOID_STAGE_BANNED [{bid}]: every beat must sit in a grounded 3D stage.")

        proxies = set(b.get("visual_tags", []))
        bad = proxies.intersection(BANNED_ABSTRACT_PROXIES)
        if bad:
            violations.append(f"BANNED_ABSTRACT_PROXY [{bid}]: {sorted(bad)} (use real anatomical/mechanical 3D!).")

        ce = b.get("cause_effect")
        if not isinstance(ce, dict) or not ce.get("force") or not ce.get("visible_consequence"):
            violations.append(
                f"MISSING_CAUSE_EFFECT [{bid}]: beat must specify physical force -> visible_consequence (show, don't tell)."
            )

        for ol in b.get("opens_loops", []):
            open_loops.add(str(ol))
        for cl in b.get("closes_loops", []):
            closed_loops.add(str(cl))

        if float(b["t0"]) <= total_dur * 0.55 <= float(b["t1"]):
            active_now = open_loops - closed_loops
            if len(active_now) >= 1:
                midpoint_had_open_loop = True

    if len(open_loops) == 0:
        violations.append("ZERO_CURIOSITY_LOOPS: script/storyboard opens 0 curiosity questions ('Withheld Piece').")
    if not midpoint_had_open_loop:
        violations.append("MIDPOINT_RETENTION_DROP: 0 unresolved open loops active across the 55% midpoint!")
    unclosed = open_loops - closed_loops
    if unclosed:
        violations.append(f"UNPAID_OPEN_LOOPS: curiosity loops opened but never paid off by climax: {sorted(unclosed)}")

    # 3. Audio Architecture Gate
    audio_cfg = plan.get("audio_config", {})
    if audio_cfg.get("mastering_mode") != "pure_scalar_bs1770_sacred_vo_v9":
        violations.append(
            "UNSAFE_VO_MASTERING: must use 'pure_scalar_bs1770_sacred_vo_v9' (FFmpeg dynamic loudnorm banned)."
        )
    if bool(audio_cfg.get("uses_stationary_noise_drone", False)):
        violations.append("RADIO_BUZZ_SOURCE_BANNED: stationary bandpassed noise drones are strictly prohibited.")

    avg_beat_s = round(sum(durations) / max(1, len(durations)), 2)
    cuts_per_min = round(60.0 / max(0.1, avg_beat_s), 1)
    return {
        "passed": len(violations) == 0,
        "violations": violations,
        "metrics": {
            "total_duration_s": round(total_dur, 2),
            "visual_beat_count": len(beats),
            "avg_visual_beat_s": avg_beat_s,
            "max_visual_beat_s": round(max(durations), 2),
            "visual_state_changes_per_min": cuts_per_min,
            "curiosity_loops_opened": len(open_loops),
            "curiosity_loops_paid_off": len(closed_loops),
        },
    }
