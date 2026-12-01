"""feel_v4 — does the film have a *feeling*, or only correct shots?

A plan can be legally perfect and still be cold: five beats that all say "tension", three
metaphors that are the same metaphor, and a soundtrack that never touches a body. That is
the difference between a film people finish and a film people scroll past.

This audit forces the director to declare, per beat:

  affect      tension / awe / dread / intimacy, 0–100 — and the curve must actually move
  senses      at least two senses per beat; a film that only uses sight is a slideshow
  metaphor    one *named* visual idea per beat, never repeated
  reference   at least 3 anchors, each with a measured number (not a vibe)
  audience    the line the viewer says out loud when it ends

plus a hard attention floor: no 1.2 s of the film may pass without an event on screen.
"""

from __future__ import annotations

import re
from typing import Any

from v3.psychology_v3 import Check, Report

FEEL_LAWS = (
    "feel.contract_present", "feel.affect_curve", "feel.no_flat_transition",
    "feel.sensory_anchors", "feel.metaphor_per_beat", "feel.reference_anchors",
    "feel.no_vague_vocabulary", "feel.attention_floor", "feel.audience_line",
)

AFFECT_AXES = ("tension", "awe", "dread", "intimacy")
SENSES = {"sight", "sound", "touch", "smell", "taste", "temperature", "proprioception"}
VAGUE = {
    "vibe", "vibes", "aesthetic", "cinematic", "epic", "cool", "awesome", "stunning",
    "beautiful", "dynamic", "energy", "engaging", "premium", "top notch", "next level",
}
MAX_GAP_S = 1.2


def _beats(plan: dict) -> list[dict]:
    return [b for b in ((plan.get("dramaturgy") or {}).get("beats") or []) if isinstance(b, dict)]


def _attention_times(plan: dict) -> list[float]:
    times = []
    for e in plan.get("event_ledger") or []:
        if isinstance(e, dict) and isinstance(e.get("t"), (int, float)):
            times.append(float(e["t"]))
    for t in plan.get("text_beats") or []:
        if isinstance(t, dict) and isinstance(t.get("t"), (int, float)):
            times.append(float(t["t"]))
    for s in plan.get("shots") or []:
        if isinstance(s, dict) and isinstance(s.get("t0"), (int, float)):
            times.append(float(s["t0"]))
    return sorted(set(times))


def audit_feel(plan: dict) -> Report:
    rep = Report(name="feel_v4")
    fc = plan.get("feel_contract") or {}
    beats = _beats(plan)
    beat_ids = [b.get("beat_id") for b in beats]

    rep.add(Check(
        "feel.contract_present", bool(fc),
        "the plan declares no feel_contract — vibes are not a plan. Declare the affect curve, "
        "the senses, the metaphor and the audience line before a frame is rendered.",
        evidence={"keys": sorted(fc.keys()) if fc else []}))

    # affection curve
    curve = [c for c in (fc.get("affect_curve") or []) if isinstance(c, dict)]
    covered = {c.get("beat_id") for c in curve}
    missing = [b for b in beat_ids if b not in covered]
    malformed = [c.get("beat_id") for c in curve
                 if any(not isinstance(c.get(a), (int, float)) or not 0 <= c.get(a, -1) <= 100
                        for a in AFFECT_AXES)]
    spread = {}
    if curve:
        for axis in AFFECT_AXES:
            vals = [float(c.get(axis, 0)) for c in curve if isinstance(c.get(axis), (int, float))]
            spread[axis] = round(max(vals) - min(vals), 1) if vals else 0.0
    moving_axes = sum(1 for v in spread.values() if v >= 30.0)
    rep.add(Check(
        "feel.affect_curve", bool(curve) and not missing and not malformed and moving_axes >= 2,
        f"affect curve incomplete or flat: missing beats {missing}, malformed {malformed}, "
        f"axes moving >=30 points: {moving_axes}/4 (spread {spread}). A film whose whole "
        f"emotional range is one beat has one beat too many.",
        evidence={"spread": spread, "beats": len(beat_ids), "covered": len(covered)}))

    # no flat transition between consecutive beats
    flat = []
    ordered = [c for b in beat_ids for c in curve if c.get("beat_id") == b]
    for a, b in zip(ordered, ordered[1:]):
        delta = max(abs(float(a.get(x, 0)) - float(b.get(x, 0))) for x in AFFECT_AXES)
        if delta < 8.0:
            flat.append((a.get("beat_id"), b.get("beat_id"), round(delta, 1)))
    rep.add(Check(
        "feel.no_flat_transition", not flat,
        f"beat(s) {flat} hand over with almost no emotional change — the cut is felt as "
        f"filler even when every frame is beautiful.",
        evidence={"flat_pairs": flat}))

    # senses
    anchors = [s for s in (fc.get("sensory_anchors") or []) if isinstance(s, dict)]
    thin = []
    for b in beat_ids:
        got = set()
        for a in anchors:
            if a.get("beat_id") == b:
                got |= {str(x).lower() for x in (a.get("senses") or [])} & SENSES
        if len(got) < 2:
            thin.append((b, sorted(got)))
    rep.add(Check(
        "feel.sensory_anchors", not thin,
        f"beat(s) {thin} carry fewer than two senses. Sight alone cannot hypnotise anyone; "
        f"the stick has a sound, the gauze has a temperature, the bin has a smell.",
        evidence={"thin": thin}))

    # metaphor per beat
    metas = [m for m in (fc.get("visual_metaphors") or []) if isinstance(m, dict)]
    named = {}
    for m in metas:
        text = str(m.get("metaphor") or "").strip()
        named.setdefault(m.get("beat_id"), []).append(text)
    bad_metaphor = []
    for b in beat_ids:
        texts = [t for t in named.get(b, []) if len(t) >= 20]
        if not texts:
            bad_metaphor.append(b)
    all_text = [t for ts in named.values() for t in ts if t]
    dup = len(all_text) - len(set(all_text))
    rep.add(Check(
        "feel.metaphor_per_beat", not bad_metaphor and dup == 0,
        f"beat(s) {bad_metaphor} have no named metaphor (>=20 chars, one sentence); "
        f"duplicates: {dup}. The metaphor is the thing they quote in the comments.",
        evidence={"offenders": bad_metaphor, "duplicates": dup}))

    # reference anchors with a measurement
    refs = [r for r in (fc.get("reference_anchors") or []) if isinstance(r, dict)]
    solid = [r for r in refs if r.get("work") and r.get("pattern")
             and re.search(r"\d", str(r.get("measured") or ""))]
    rep.add(Check(
        "feel.reference_anchors", len(solid) >= 3,
        f"only {len(solid)}/3 usable reference anchors. Each needs a work, the pattern taken "
        f"from it, and a measured number — 'V15 vibe' is not a reference, 'YAVG 44–61' is.",
        evidence={"solid": len(solid), "declared": len(refs)}))

    # vague vocabulary
    blob = " ".join(str(v) for v in fc.values()).lower()
    hits = sorted({w for w in VAGUE if w in blob})
    rep.add(Check(
        "feel.no_vague_vocabulary", not hits,
        f"the feel contract contains vague words {hits} — replace each with the physical "
        f"thing the audience will actually see or hear.",
        evidence={"hits": hits}))

    # attention floor
    dur = float(plan.get("duration_s") or 0.0)
    times = _attention_times(plan)
    marks = [0.0, *[t for t in times if 0 < t < dur], dur]
    gaps = [(marks[i], marks[i + 1], round(marks[i + 1] - marks[i], 2)) for i in range(len(marks) - 1)]
    dead = [g for g in gaps if g[2] > MAX_GAP_S]
    rep.add(Check(
        "feel.attention_floor", not dead,
        f"{len(dead)} stretch(es) longer than {MAX_GAP_S} s with nothing happening on screen: "
        f"{dead[:3]}. In vertical video a dead second is a scroll.",
        evidence={"dead": dead[:5], "events": len(times)}))

    # audience line
    line = str(fc.get("audience_line") or "").strip()
    rep.add(Check(
        "feel.audience_line", len(line) >= 20,
        "declare audience_line: the exact sentence a viewer says out loud when it ends. If "
        "you cannot write it, the film does not have one.",
        evidence={"audience_line": line[:120]}))

    return rep
