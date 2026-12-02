#!/usr/bin/env python3
"""
Top1 V16.0 — AUTONOMOUS ULTRA CHAOS · TABAHI · NEGX · INVINCIBLE plan audit
(`v16_chaos_engine.py`).

Deterministic, dependency-free companion to
`tools/monarch-v6-imax-sdk/core/chaos_negx_v16_cinema_sdk.js`. Both implementations are asserted
identical (NegX projection math + plan-level error lists) in
`tools/director-producer-os/tests/test_director_producer_os.py`.

The four V16 laws enforced here:
  1. ULTRA CHAOS — a seeded, motivated, reversible entropy curve that peaks exactly on the
     Bruce Block climax beat and freezes inside every protected silence window.
  2. TABAHI     — exactly one irreversible destruction event, physically plausible
     (mass, impact speed, restitution, fragment count) and meaningful.
  3. NEGX       — the hero composes onto the +X band; the −X third is a protected rest channel
     wide enough for kinetic typography.
  4. INVINCIBLE — all 8 gate classes must be present, `pass`, and carry concrete evidence.
"""
from __future__ import annotations

import math
from typing import Any

V16_ENGINE_ID = "V16.0_AUTONOMOUS_ULTRA_CHAOS_TABAHI_NEGX_INVINCIBLE"
V16_CHAOS_LAW = "seeded_motivated_reversible"
V16_NEGX_BAND = (0.54, 0.78)
V16_MIN_REST_CHANNEL_PCT = 24.0
V16_MIN_ENTROPY_PEAK = 0.8
V16_MAX_SILENCE_ENTROPY = 0.2
V16_MIN_FRAGMENTS = 24
V16_RESTITUTION_RANGE = (0.15, 0.55)
V16_ANCHOR_TOLERANCE_M = 0.12

V16_INVINCIBLE_GATE_CLASSES = (
    "biomechanics",
    "optical_framing",
    "negx_composition",
    "chaos_seed",
    "tabahi_physics",
    "audio_loudness",
    "decoded_mp4",
    "claims_ledger",
)

CINEMA_GATES_MM = {
    "9:16_short": (20.25, 36.00),
    "16:9_long": (36.00, 20.25),
}

_EPS = 1e-9


def _sub(a: list[float], b: list[float]) -> tuple[float, float, float]:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _dot(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _cross(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _norm(v: tuple[float, float, float]) -> tuple[float, float, float]:
    n = math.sqrt(_dot(v, v))
    if n < _EPS:
        return (0.0, 0.0, 0.0)
    return (v[0] / n, v[1] / n, v[2] / n)


def compute_negx_screen_x(
    camera_pos: list[float],
    look_at: list[float],
    subject_pos: list[float] | None = None,
    lens_mm: float = 35.0,
    fmt: str = "9:16_short",
) -> float:
    """Horizontal screen position of a world point: 0.0 = −X frame edge, 1.0 = +X frame edge."""
    sensor_w_mm, _ = CINEMA_GATES_MM.get(fmt, CINEMA_GATES_MM["9:16_short"])
    subject_pos = subject_pos or [0.0, 0.0, 0.0]
    forward = _norm(_sub(look_at, camera_pos))
    right = _norm(_cross(forward, (0.0, 1.0, 0.0)))
    if _dot(right, right) < _EPS:
        right = (1.0, 0.0, 0.0)
    p = _sub(subject_pos, camera_pos)
    depth = _dot(p, forward)
    tan_half_x = (sensor_w_mm * 0.5) / float(lens_mm)
    if depth <= _EPS or tan_half_x <= _EPS:
        return 0.5
    ndc_x = _dot(p, right) / (depth * tan_half_x)
    return max(-4.0, min(4.0, 0.5 + 0.5 * ndc_x))


def compute_negx_composition(
    camera_pos: list[float],
    look_at: list[float],
    subject_pos: list[float] | None = None,
    subject_width_m: float = 1.0,
    lens_mm: float = 35.0,
    fmt: str = "9:16_short",
    band: tuple[float, float] = V16_NEGX_BAND,
    min_rest_channel_pct: float = V16_MIN_REST_CHANNEL_PCT,
) -> dict[str, Any]:
    sensor_w_mm, _ = CINEMA_GATES_MM.get(fmt, CINEMA_GATES_MM["9:16_short"])
    distance_m = math.sqrt(_dot(_sub(look_at, camera_pos), _sub(look_at, camera_pos)))
    visible_w = (2.0 * distance_m * (sensor_w_mm * 0.5)) / float(lens_mm)
    screen_x = compute_negx_screen_x(camera_pos, look_at, subject_pos, lens_mm, fmt)
    share = (float(subject_width_m) / visible_w) if visible_w > _EPS else 1.0
    rest_pct = (screen_x - share * 0.5) * 100.0
    in_band = (band[0] - _EPS) <= screen_x <= (band[1] + _EPS)
    rest_ok = rest_pct >= (min_rest_channel_pct - _EPS)
    return {
        "screenX": round(screen_x, 4),
        "subjectSharePct": round(share * 100.0, 2),
        "restChannelPct": round(rest_pct, 2),
        "visibleWidthM": round(visible_w, 4),
        "band": [float(band[0]), float(band[1])],
        "inBand": in_band,
        "restChannelOk": rest_ok,
        "ok": bool(in_band and rest_ok),
    }


def tabahai_impulse(
    mass_kg: float,
    impact_speed_mps: float,
    restitution: float = 0.31,
    fragment_count: int = 48,
) -> dict[str, Any]:
    """Analytic rigid-body destruction metrics (frame-independent; JS adds seeded fragment sampling)."""
    m = max(0.0, float(mass_kg))
    v = max(0.0, float(impact_speed_mps))
    e = max(0.0, min(0.95, float(restitution)))
    return {
        "massKg": m,
        "impactSpeedMps": v,
        "restitution": e,
        "fragmentCount": int(fragment_count),
        "kineticEnergyJ": round(0.5 * m * v * v, 4),
        "impulseNs": round(m * v * (1.0 + e), 4),
        "secondaryEnergyJ": round(0.5 * m * e * e * v * v, 4),
        "maxFragmentSpeedMps": round(v * (1.0 + e), 4),
    }


def audit_invincible_gates(gates: Any, min_evidence_chars: int = 12) -> tuple[list[str], list[str]]:
    violations: list[str] = []
    items = gates if isinstance(gates, list) else []
    if not items:
        return ["invincible_gates is empty — declare all 8 gate classes."], []
    seen: dict[str, dict[str, Any]] = {}
    for g in items:
        cls = str((g or {}).get("gate_class", ""))
        if cls not in V16_INVINCIBLE_GATE_CLASSES:
            violations.append(f"unknown gate_class '{cls}'. Allowed: {', '.join(V16_INVINCIBLE_GATE_CLASSES)}.")
            continue
        if cls in seen:
            violations.append(f"duplicate gate_class '{cls}'.")
        seen[cls] = g or {}
        if seen[cls].get("status") != "pass":
            violations.append(
                f"gate '{cls}' status is '{seen[cls].get('status')}' — V16 forbids unverified gates at plan lock."
            )
        evidence = str(seen[cls].get("evidence", "")).strip()
        if len(evidence) < min_evidence_chars:
            violations.append(
                f"gate '{cls}' needs >={min_evidence_chars} chars of concrete evidence, got {len(evidence)}."
            )
    for cls in V16_INVINCIBLE_GATE_CLASSES:
        if cls not in seen:
            violations.append(f"missing gate_class '{cls}' (all 8 are mandatory).")
    return violations, list(seen.keys())


def audit_v16_chaos_engine(plan: dict[str, Any]) -> tuple[list[str], list[str], dict[str, Any]]:
    """Returns (errors, warnings, report). Inactive plans return an inert, warning-free report."""
    cfg = plan.get("v16_chaos_engine")
    errors: list[str] = []
    warnings: list[str] = []
    if not isinstance(cfg, dict):
        return errors, warnings, {"engine": None, "active": False}

    fmt = plan.get("format", "9:16_short")
    shots = plan.get("shots", []) or []
    shot_map = {s["id"]: s for s in shots}
    beats = list((plan.get("dramaturgy", {}) or {}).get("beats", []) or [])
    beat_map = {b["beat_id"]: b for b in beats}
    climax_beat = str(
        ((plan.get("production_design", {}) or {}).get("bruce_block_visual_arc", {}) or {}).get(
            "climax_beat_id", ""
        )
    )
    dur = float(plan.get("duration_s", 0.0) or 0.0)
    tol = 1e-4

    # 01 — engine identity & seed
    if cfg.get("engine") != V16_ENGINE_ID:
        errors.append(f"V16-01: v16_chaos_engine.engine must be '{V16_ENGINE_ID}', got '{cfg.get('engine')}'.")
    seed = cfg.get("chaos_seed")
    if not isinstance(seed, int) or isinstance(seed, bool) or not (0 <= seed <= 4294967295):
        errors.append("V16-01: v16_chaos_engine.chaos_seed must be an integer in [0, 4294967295].")
    if cfg.get("chaos_law") != V16_CHAOS_LAW:
        errors.append(f"V16-01: chaos_law must be '{V16_CHAOS_LAW}' (chaos is seeded, motivated, reversible).")

    # 02 — entropy curve covers every beat and peaks on the climax
    curve = cfg.get("entropy_curve") or []
    curve_beats: set[str] = set()
    entropy_by_beat: dict[str, float] = {}
    peak = -1.0
    peak_beat = ""
    for entry in curve:
        bid = str((entry or {}).get("beat_id", ""))
        if bid not in beat_map:
            errors.append(f"V16-02: entropy_curve references unknown beat_id '{bid}'.")
            continue
        if bid in curve_beats:
            errors.append(f"V16-02: duplicate entropy_curve entry for beat '{bid}'.")
        curve_beats.add(bid)
        raw = (entry or {}).get("entropy_0_to_1")
        try:
            e = float(raw)
        except (TypeError, ValueError):
            errors.append(f"V16-02: beat '{bid}' entropy_0_to_1 must be within [0, 1], got '{raw}'.")
            continue
        if not math.isfinite(e) or e < 0.0 or e > 1.0:
            errors.append(f"V16-02: beat '{bid}' entropy_0_to_1 must be within [0, 1], got '{raw}'.")
            continue
        entropy_by_beat[bid] = e
        if e > peak:
            peak, peak_beat = e, bid
        strokes = [s for s in ((entry or {}).get("chaos_strokes") or []) if len(str(s).strip()) >= 8]
        if not strokes:
            errors.append(f"V16-02: beat '{bid}' declares no motivated chaos_strokes (need >=1 stroke of >=8 chars).")
    for b in beats:
        if b["beat_id"] not in curve_beats:
            errors.append(f"V16-02: entropy_curve is missing beat '{b['beat_id']}'.")
    if peak < V16_MIN_ENTROPY_PEAK - tol:
        errors.append(
            f"V16-02: peak chaos entropy is {peak:.2f} — V16 requires >= {V16_MIN_ENTROPY_PEAK:.2f}."
        )
    if climax_beat and peak_beat and peak_beat != climax_beat:
        errors.append(
            f"V16-02: chaos peaks on '{peak_beat}' but the Bruce Block climax is '{climax_beat}' — "
            "chaos must peak at the climax."
        )

    # 03 — the silence vacuum stays chaos-free
    windows = ((plan.get("sound_dramaturgy", {}) or {}).get("protected_hud_free_climax_windows_s") or [])
    for w in windows:
        try:
            w0, w1 = float(w[0]), float(w[1])
        except (TypeError, ValueError, IndexError):
            continue
        for b in beats:
            overlap = min(float(b["t1"]), w1) - max(float(b["t0"]), w0)
            if overlap <= tol:
                continue
            e = entropy_by_beat.get(b["beat_id"])
            if e is not None and e > V16_MAX_SILENCE_ENTROPY + tol:
                errors.append(
                    f"V16-03: beat '{b['beat_id']}' keeps entropy {e:.2f} inside protected window "
                    f"[{w0}, {w1}] — chaos must freeze to <= {V16_MAX_SILENCE_ENTROPY:.2f} in the silence vacuum."
                )

    # 04 — exactly one plausible, meaningful Tabahi
    tab = cfg.get("tabahai_event")
    extra_events = cfg.get("tabahai_events")
    if isinstance(extra_events, list) and extra_events:
        errors.append(
            f"V16-04: exactly ONE tabahai_event is allowed per film (found a tabahai_events array "
            f"with {len(extra_events)} entries — declare the single tabahai_event object instead)."
        )
    if not isinstance(tab, dict):
        errors.append("V16-04: exactly ONE tabahai_event object is required per film (found none).")
    tab_report: dict[str, Any] = {}
    if isinstance(tab, dict):
        sid = tab.get("shot_id")
        if sid not in shot_map:
            errors.append(f"V16-04: tabahai_event references unknown shot_id '{sid}'.")
        if tab.get("beat_id") not in beat_map:
            errors.append(f"V16-04: tabahai_event references unknown beat_id '{tab.get('beat_id')}'.")
        if climax_beat and tab.get("beat_id") != climax_beat:
            errors.append(
                f"V16-04: tabahai_event must sit in the climax beat '{climax_beat}', not '{tab.get('beat_id')}'."
            )
        try:
            frags = float(tab.get("fragment_count"))
        except (TypeError, ValueError):
            frags = float("nan")
        if not math.isfinite(frags) or frags < V16_MIN_FRAGMENTS:
            errors.append(
                f"V16-04: tabahai_event.fragment_count must be >= {V16_MIN_FRAGMENTS}, got '{tab.get('fragment_count')}'."
            )
        try:
            rest = float(tab.get("restitution"))
        except (TypeError, ValueError):
            rest = float("nan")
        if not math.isfinite(rest) or rest < V16_RESTITUTION_RANGE[0] or rest > V16_RESTITUTION_RANGE[1]:
            errors.append(
                f"V16-04: tabahai_event.restitution must be within "
                f"[{V16_RESTITUTION_RANGE[0]}, {V16_RESTITUTION_RANGE[1]}]."
            )
        try:
            mass = float(tab.get("mass_kg"))
        except (TypeError, ValueError):
            mass = 0.0
        if mass <= 0:
            errors.append("V16-04: tabahai_event.mass_kg must be > 0 (no weightless destruction).")
        try:
            speed = float(tab.get("impact_speed_mps"))
        except (TypeError, ValueError):
            speed = 0.0
        if speed <= 0:
            errors.append("V16-04: tabahai_event.impact_speed_mps must be > 0.")
        if tab.get("irreversible") is not True:
            errors.append("V16-04: tabahai_event.irreversible must be true — destruction is never undone.")
        if len(str(tab.get("meaning", "")).strip()) < 25:
            errors.append(
                "V16-04: tabahai_event.meaning must state the story consequence in >= 25 chars "
                "(no gratuitous destruction)."
            )
        if tab.get("living_creature_harmed") is True:
            errors.append("V16-04: tabahai_event.living_creature_harmed must be false — V16 never stages harm to a living being.")
        if mass > 0 and speed > 0 and math.isfinite(rest) and math.isfinite(frags):
            tab_report = tabahai_impulse(mass, speed, rest, int(frags))
            tab_report.pop("maxFragmentSpeedMps", None)

    # 05 — NegX negative-space-first composition
    negx = cfg.get("negx") or {}
    negx_report: dict[str, Any] = {"enabled": negx.get("enabled") is not False, "checked_shots": 0, "violations": [], "worst": None}
    enforce = negx.get("enabled") is not False and fmt == "9:16_short"
    if negx.get("enabled") is not False:
        if negx.get("rest_channel_side") != "minus_x":
            errors.append("V16-05: negx.rest_channel_side must be 'minus_x' (the −X third is the protected rest channel).")
        if negx.get("typography_lane") != "minus_x":
            errors.append("V16-05: negx.typography_lane must be 'minus_x' so type never crowds the hero.")
        try:
            min_rest = float(negx.get("min_rest_channel_pct"))
        except (TypeError, ValueError):
            min_rest = float("nan")
        if not math.isfinite(min_rest) or min_rest < V16_MIN_REST_CHANNEL_PCT:
            errors.append(f"V16-05: negx.min_rest_channel_pct must be >= {V16_MIN_REST_CHANNEL_PCT}.")
        raw_band = negx.get("subject_band_pct") or [54, 78]
        try:
            band = (float(raw_band[0]), float(raw_band[1]))
        except (TypeError, ValueError, IndexError):
            band = (float("nan"), float("nan"))
        band_ok = (
            len(raw_band) == 2
            and math.isfinite(band[0])
            and math.isfinite(band[1])
            and 45.0 <= band[0] < band[1] <= 90.0
        )
        if not band_ok:
            errors.append("V16-05: negx.subject_band_pct must be an ascending pair inside [45, 90].")
            band = V16_NEGX_BAND
        band_frac = (band[0] / 100.0, band[1] / 100.0)
        exempt = set(negx.get("exempt_shot_ids") or [])
        if enforce:
            for s in shots:
                sid = s["id"]
                if sid in exempt:
                    continue
                anchor = s.get("subject_anchor_xyz") or s["look_at_xyz"]
                offset = math.sqrt(_dot(_sub(anchor, s["look_at_xyz"]), _sub(anchor, s["look_at_xyz"])))
                limit = float(s["subject_width_m"]) * 0.5 + V16_ANCHOR_TOLERANCE_M
                if offset > limit + 1e-9:
                    errors.append(
                        f"V16-05: {sid} subject_anchor_xyz sits {offset:.3f}m from look_at_xyz — it must stay "
                        f"inside the subject footprint (<= {limit:.3f}m)."
                    )
                comp = compute_negx_composition(
                    s["camera_pos_xyz"],
                    s["look_at_xyz"],
                    anchor,
                    float(s["subject_width_m"]),
                    float(s["lens_mm_equiv"]),
                    fmt,
                    band_frac,
                    min_rest if math.isfinite(min_rest) else V16_MIN_REST_CHANNEL_PCT,
                )
                negx_report["checked_shots"] += 1
                worst = negx_report["worst"]
                if worst is None or comp["restChannelPct"] < worst["restChannelPct"]:
                    negx_report["worst"] = {"shot_id": sid, **comp}
                if not comp["inBand"]:
                    negx_report["violations"].append({"shot_id": sid, "screenX": comp["screenX"]})
                    errors.append(
                        f"V16-05: {sid} NegX violation — hero projects to screenX {comp['screenX']:.3f}, "
                        f"outside the +X band [{band_frac[0]:.2f}, {band_frac[1]:.2f}]."
                    )
                if not comp["restChannelOk"]:
                    errors.append(
                        f"V16-05: {sid} NegX violation — −X rest channel is only {comp['restChannelPct']:.1f}% "
                        f"(minimum {min_rest:.1f}%)."
                    )

    # 06 — Invincible 8 gates
    gate_violations, gate_classes = audit_invincible_gates(cfg.get("invincible_gates"))
    errors.extend(f"V16-06: {v}" for v in gate_violations)

    # 07 — autonomy
    autonomy = cfg.get("autonomy") or {}
    if autonomy.get("user_input_required") is not False:
        errors.append("V16-07: autonomy.user_input_required must be false — V16 self-decides from the user topic/script.")
    decisions = [d for d in (autonomy.get("decisions_made") or []) if len(str(d).strip()) >= 12]
    if len(decisions) < 3:
        errors.append(
            f"V16-07: autonomy.decisions_made needs >=3 documented directing decisions, got {len(decisions)}."
        )

    # 08 — rewatch gain
    gains = [g for g in (cfg.get("rewatch_gain") or []) if len(str(g).strip()) >= 15]
    if len(gains) < 2:
        errors.append(f"V16-08: rewatch_gain needs >=2 planted second-view details, got {len(gains)}.")

    # 09 — Tabahi shot must exist inside the timeline
    if isinstance(tab, dict) and tab.get("shot_id") in shot_map and dur > 0:
        if float(shot_map[tab["shot_id"]]["t0"]) >= dur - tol:
            errors.append("V16-09: tabahai_event shot must start before the film ends.")

    report = {
        "engine": cfg.get("engine"),
        "active": True,
        "chaos_seed": seed if isinstance(seed, int) and not isinstance(seed, bool) else None,
        "entropy_peak": None if peak < 0 else round(peak, 2),
        "entropy_peak_beat": peak_beat or None,
        "tabahai": tab_report,
        "negx": {
            "enabled": negx.get("enabled") is not False,
            "checked_shots": negx_report["checked_shots"],
            "violations": len(negx_report["violations"]),
            "worst": negx_report["worst"],
        },
        "invincible_gates_passed": len(gate_classes),
        "invincible_gate_classes": len(V16_INVINCIBLE_GATE_CLASSES),
    }
    return errors, warnings, report
