#!/usr/bin/env python3
"""
Top1 director-producer-os — script layer (`script_coverage.py`), V16.2.

Forensic finding (2026-12-02, second pass): the studio's plan validated cameras, lenses, chaos and
destruction — but **the user's actual script did not exist anywhere in it**. `grep -n "script"` over
the schema and validators returned only prose. A plan could be "perfect" and still say nothing, or say
something the shots never cover.

This module adds the missing floor: every spoken line lives in the plan, is owned by a shot, is
time-fitted to natural speech, is claim-classified, and never steps on the silence vacuum.

Plan block:

  "script": {
    "language": "roman_urdu",
    "voice_direction": "male, 40s, restrained, 1.000x",
    "lines": [
      {"line_id": "L01", "t0": 0.4, "t1": 3.4, "text": "…", "shot_id": "S01",
       "claim_class": "observed", "claim_note": "why this line is allowed to say this"}
    ]
  }
"""
from __future__ import annotations

from typing import Any

CLAIM_CLASSES = ("observed", "inference", "illustration", "opinion", "fiction", "myth_rupture")
NOTE_REQUIRED = ("observed", "inference", "illustration", "myth_rupture")
WPS_MIN, WPS_MAX = 1.8, 4.2
SHOT_TOLERANCE_S = 0.25
MIN_COVERAGE_RATIO = 0.70
MIN_CLAIM_NOTE_CHARS = 12


def _overlap(a0: float, a1: float, b0: float, b1: float) -> float:
    return min(a1, b1) - max(a0, b0)


def validate_script(plan: dict[str, Any], require: bool = False) -> tuple[list[str], list[str], dict[str, Any]]:
    """Returns (errors, warnings, report). `require=True` makes a missing block a hard error."""
    script = plan.get("script")
    errors: list[str] = []
    warnings: list[str] = []
    if not isinstance(script, dict) or not script.get("lines"):
        if require:
            errors.append(
                "SCRIPT-00: this V16 plan has no 'script' block. The director-producer-os cannot "
                "score, time or claim-check a film whose narration it has never seen."
            )
        return errors, warnings, {"active": False}

    dur = float(plan.get("duration_s", 0.0) or 0.0)
    tol = 1e-4
    shots = {s["id"]: s for s in (plan.get("shots") or [])}
    lines = script.get("lines") or []

    if not str(script.get("language", "")).strip():
        errors.append("SCRIPT-01: script.language is required (e.g. 'roman_urdu', 'hi-IN', 'en').")
    if len(str(script.get("voice_direction", "")).strip()) < 8:
        errors.append("SCRIPT-01: script.voice_direction must describe the voice in >= 8 chars (age, register, pace).")

    # 01 — shape, ids, timing
    seen_ids: set[str] = set()
    ordered = sorted(lines, key=lambda l: float(l.get("t0", 0.0)))
    for line in ordered:
        lid = str(line.get("line_id", "<missing>"))
        if lid in seen_ids:
            errors.append(f"SCRIPT-01: duplicate line_id '{lid}'.")
        seen_ids.add(lid)
        t0, t1 = line.get("t0"), line.get("t1")
        if not isinstance(t0, (int, float)) or not isinstance(t1, (int, float)) or float(t1) <= float(t0):
            errors.append(f"SCRIPT-01: {lid} needs t1 > t0, got {t0!r}..{t1!r}.")
            continue
        if float(t1) > dur + tol:
            errors.append(f"SCRIPT-01: {lid} ends at {t1}s, past duration_s {dur}s.")
        if not str(line.get("text", "")).strip():
            errors.append(f"SCRIPT-01: {lid} has no text.")
    for a, b in zip(ordered, ordered[1:]):
        if float(b.get("t0", 0)) < float(a.get("t1", 0)) - tol:
            errors.append(
                f"SCRIPT-01: lines '{a.get('line_id')}' ({a.get('t0')}..{a.get('t1')}) and "
                f"'{b.get('line_id')}' ({b.get('t0')}..{b.get('t1')}) overlap — one mouth, one line."
            )

    # 02 — every line is owned by a shot and fits inside it
    for line in ordered:
        lid = line.get("line_id")
        sid = line.get("shot_id")
        if sid not in shots:
            errors.append(f"SCRIPT-02: {lid} references unknown shot_id '{sid}'.")
            continue
        s0, s1 = float(shots[sid]["t0"]), float(shots[sid]["t1"])
        if float(line["t0"]) < s0 - SHOT_TOLERANCE_S or float(line["t1"]) > s1 + SHOT_TOLERANCE_S:
            errors.append(
                f"SCRIPT-02: {lid} ({line['t0']}..{line['t1']}s) is not covered by shot {sid} "
                f"({s0}..{s1}s) — the words have no picture."
            )

    # 03 — coverage budget
    covered = sum(max(0.0, float(l["t1"]) - float(l["t0"])) for l in ordered if isinstance(l.get("t0"), (int, float)) and isinstance(l.get("t1"), (int, float)))
    ratio = (covered / dur) if dur > 0 else 0.0
    if ratio < MIN_COVERAGE_RATIO:
        errors.append(
            f"SCRIPT-03: spoken lines cover only {ratio:.0%} of the film (minimum {MIN_COVERAGE_RATIO:.0%}); "
            "silence is a tool, not a default."
        )

    # 04 — claim discipline
    for line in ordered:
        lid = line.get("line_id")
        cc = line.get("claim_class")
        if cc not in CLAIM_CLASSES:
            errors.append(f"SCRIPT-04: {lid}.claim_class='{cc}' is not one of {list(CLAIM_CLASSES)}.")
            continue
        if cc in NOTE_REQUIRED and len(str(line.get("claim_note", "")).strip()) < MIN_CLAIM_NOTE_CHARS:
            errors.append(
                f"SCRIPT-04: {lid} is a '{cc}' claim and needs a claim_note >= "
                f"{MIN_CLAIM_NOTE_CHARS} chars (what entitles this line to say it)."
            )

    # 05 — natural speech rate
    for line in ordered:
        lid = line.get("line_id")
        span = float(line["t1"]) - float(line["t0"])
        words = len(str(line.get("text", "")).split())
        if span < 0.6:
            warnings.append(f"SCRIPT-05: {lid} is {span:.2f}s — too short to read aloud.")
            continue
        wps = words / span
        if wps < WPS_MIN or wps > WPS_MAX:
            errors.append(
                f"SCRIPT-05: {lid} speaks at {wps:.1f} words/s ({words} words in {span:.2f}s) — "
                f"natural 1.000x narration lives between {WPS_MIN} and {WPS_MAX}."
            )

    # 06 — the hook must actually be spoken early
    hook_limit = float((plan.get("producer_brief") or {}).get("hook_lands_within_s", 2.5))
    if ordered:
        first = ordered[0]
        if float(first["t0"]) > hook_limit + 0.25:
            errors.append(
                f"SCRIPT-06: first spoken line starts at {first['t0']}s but hook_lands_within_s is "
                f"{hook_limit}s — nobody stays for a silent opening."
            )

    # 07 — the vacuum stays wordless
    for w in ((plan.get("sound_dramaturgy") or {}).get("protected_hud_free_climax_windows_s") or []):
        for line in ordered:
            if _overlap(float(line["t0"]), float(line["t1"]), float(w[0]), float(w[1])) > tol:
                errors.append(
                    f"SCRIPT-07: {line.get('line_id')} speaks inside the protected silence window "
                    f"[{w[0]}, {w[1]}] — the vacuum is the loudest thing in the film."
                )

    report = {
        "active": True,
        "language": script.get("language"),
        "lines": len(ordered),
        "words": sum(len(str(l.get("text", "")).split()) for l in ordered),
        "coverage_pct": round(ratio * 100, 1),
        "claim_mix": {c: sum(1 for l in ordered if l.get("claim_class") == c) for c in CLAIM_CLASSES},
        "words_per_second_avg": round(
            sum(len(str(l.get("text", "")).split()) for l in ordered)
            / max(1e-6, sum(float(l["t1"]) - float(l["t0"]) for l in ordered)),
            2,
        ),
    }
    return errors, warnings, report
