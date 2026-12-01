"""cinema_density — the "no dead second" law.

The brief has been the same every time: *every second, without missing one, must be
cinema.* That is checkable. A second is dead if nothing happens in it: no image
change, no sound event, no physical state change, no line of text, no emotional
turn. Films do not fail because one frame is ugly; they fail because **whole
seconds pass with nothing to look at, and the thumb moves.**

So the plan must carry an explicit event ledger:

    "event_ledger": [
      {"t": 0.0, "kind": "physical", "what": "stone leaves the air and cracks the table"},
      {"t": 0.4, "kind": "sonic",    "what": "wood splinter, sub thump at 48 Hz"},
      ...
    ]

Rules:
  * every second of runtime must carry at least one event that is **not text**
    (an on-screen caption is not cinema; it is a label on cinema)
  * two events per second is the target for peak segments and the warning floor
  * the hero prop must change physical state at least every 6 s, or the world is
    static and the audience reads it as a still image with a voice on top
  * no gap larger than 1.2 s between consecutive events anywhere in the film

This is deliberately separate from `psychology_v3` (which is about the *macro*
attention curve). This one is the micro texture inside each second.
"""

from __future__ import annotations

import math
from collections import defaultdict
from typing import Any

from .psychology_v3 import Check, Report

EVENT_KINDS = {"visual", "physical", "sonic", "text", "emotional", "camera"}
NON_TEXT_KINDS = EVENT_KINDS - {"text", "emotional"}

MAX_EVENT_GAP_S = 1.2
HERO_STATE_CHANGE_MAX_GAP_S = 6.0
PEAK_SECOND_MIN_EVENTS = 2


def _events(plan: dict) -> list[dict[str, Any]]:
    raw = plan.get("event_ledger") or plan.get("events") or []
    out = []
    for e in raw:
        if not isinstance(e, dict):
            continue
        try:
            t = float(e.get("t"))
        except (TypeError, ValueError):
            continue
        out.append({"t": t, "kind": str(e.get("kind", "")).lower(), "what": e.get("what", "")})
    return sorted(out, key=lambda e: e["t"])


def audit_density(plan: dict) -> Report:
    rep = Report(name="cinema_density")
    duration = float(plan.get("duration_s") or 0.0)
    events = _events(plan)

    rep.add(Check(
        "density.ledger_present",
        bool(events),
        "the plan declares no event ledger — every second must be accounted for",
        evidence={"events": len(events)},
    ))
    if not events or duration <= 0:
        return rep

    # 1 — coverage: no dead second
    n_seconds = max(1, math.ceil(duration))
    by_second: dict[int, list[dict]] = defaultdict(list)
    for e in events:
        if 0 <= e["t"] < duration:
            by_second[int(e["t"])].append(e)

    dead, text_only = [], []
    for s in range(n_seconds):
        bucket = by_second.get(s, [])
        if not bucket:
            dead.append(s)
        elif not any(e["kind"] in NON_TEXT_KINDS for e in bucket):
            text_only.append(s)

    rep.add(Check(
        "density.no_dead_seconds",
        not dead,
        f"{len(dead)} second(s) with no event at all: {dead[:12]}",
        evidence={"dead_seconds": dead},
    ))
    rep.add(Check(
        "density.no_text_only_seconds",
        not text_only,
        f"{len(text_only)} second(s) carry only text — a caption is not cinema: {text_only[:12]}",
        evidence={"seconds": text_only},
    ))

    # 2 — texture: two things per second
    thin = [s for s in range(n_seconds) if len(by_second.get(s, [])) < PEAK_SECOND_MIN_EVENTS]
    rep.add(Check(
        "density.two_events_per_second",
        len(thin) <= max(2, n_seconds // 6),
        f"{len(thin)}/{n_seconds} seconds carry fewer than {PEAK_SECOND_MIN_EVENTS} events",
        severity="warn",
        evidence={"thin_seconds": thin[:12]},
    ))

    # 3 — micro gaps
    times = [e["t"] for e in events]
    marks = [0.0, *times, duration]
    gaps = [marks[i + 1] - marks[i] for i in range(len(marks) - 1)]
    worst = max(gaps) if gaps else duration
    rep.add(Check(
        "density.max_event_gap",
        worst <= MAX_EVENT_GAP_S,
        f"longest stretch with no event is {worst:.2f} s (limit {MAX_EVENT_GAP_S} s)",
        evidence={"worst_gap_s": round(worst, 3)},
    ))

    # 4 — the hero must physically change
    hero_prop = (plan.get("hero_prop") or {}).get("name")
    states = [e["t"] for e in events
              if e["kind"] == "physical" and (not hero_prop or hero_prop.lower() in str(e["what"]).lower())]
    if hero_prop:
        marks = [0.0, *states, duration]
        worst_gap = max(marks[i + 1] - marks[i] for i in range(len(marks) - 1)) if len(marks) > 1 else duration
        rep.add(Check(
            "density.hero_state_changes",
            worst_gap <= HERO_STATE_CHANGE_MAX_GAP_S,
            f"hero prop '{hero_prop}' holds its state for {worst_gap:.1f} s (limit "
            f"{HERO_STATE_CHANGE_MAX_GAP_S} s) — the world reads as a still image",
            evidence={"worst_gap_s": round(worst_gap, 2), "changes": len(states)},
        ))
    else:
        rep.add(Check("density.hero_prop_declared", False,
                      "no hero_prop declared: the plan has no object whose state can carry the film"))

    # 5 — every event must say what it is
    vague = [e for e in events if len(str(e["what"]).strip()) < 8 or e["kind"] not in EVENT_KINDS]
    rep.add(Check(
        "density.events_are_specific",
        not vague,
        f"{len(vague)} event(s) have no described action or an unknown kind",
        severity="warn",
        evidence={"count": len(vague)},
    ))

    return rep
