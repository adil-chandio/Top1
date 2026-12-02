#!/usr/bin/env python3
"""type_layer.py — judge the text layer the way the benchmarks are judged.

A short in this lane carries 25-35 designed beats a minute; below that the film reads like a
camera test, above it the words fight the picture. This reads `text_beats` straight out of the
plan (no browser, no claims) and fails the layer when it breaks the grammar the compositor
implements.

  python3 tools/director-producer-os/validators/type_layer.py projects/the-stick-v3/director-plan.json
"""
from __future__ import annotations

import json
import sys

GAP_MS = 140
KNOWN_STYLES = {"display_chalk", "display_crimson", "display_gold", "mono_gold", "micro_caps", "chapter_card"}
MIN_GAP_S = 0.9
BEATS_PER_MIN = (25.0, 35.0)
MAX_WORDS = 6


def main(path: str) -> int:
    plan = json.load(open(path))
    beats = sorted(plan.get("text_beats", []), key=lambda b: b["t"])
    dur = float(plan.get("duration_s", 0) or 0)
    checks = []

    def add(cid, ok, detail, ev=None):
        checks.append({"id": cid, "passed": bool(ok), "detail": detail, "evidence": ev or {}})

    add("type.present", len(beats) >= 8, f"{len(beats)} text beats declared")
    unknown = [b["text"] for b in beats if b.get("style") not in KNOWN_STYLES]
    add("type.styles_known", not unknown, f"beats with an unmapped style: {unknown[:4]}",
        {"known": sorted(KNOWN_STYLES)})

    gaps = [round(beats[i]["t"] - beats[i - 1]["t"], 3) for i in range(1, len(beats))]
    tight = [g for g in gaps if g < MIN_GAP_S]
    add("type.gap", not tight, f"gaps under {MIN_GAP_S}s: {tight[:5]}", {"min_gap_s": min(gaps) if gaps else None})

    span = (beats[-1]["t"] + 2.0 - beats[0]["t"]) if beats else 0
    bpm = round(len(beats) / span * 60, 1) if span else None
    add("type.density", bpm is not None and BEATS_PER_MIN[0] <= bpm <= BEATS_PER_MIN[1],
        f"{bpm} beats/min in a {span:.1f}s window (band {BEATS_PER_MIN})", {"bpm": bpm})

    long_beats = [(b["t"], b["text"]) for b in beats if len(b["text"].split()) > MAX_WORDS]
    add("type.words", not long_beats, f"beats longer than {MAX_WORDS} words: {long_beats[:4]}")

    roles = {}
    for b in beats:
        roles[b.get("role", "?")] = roles.get(b.get("role", "?"), 0) + 1
    add("type.roles", len(roles) >= 2, f"roles used: {roles}", {"roles": roles})

    last = beats[-1]["t"] if beats else 0
    add("type.fits_duration", dur == 0 or last < dur, f"last beat at {last}s inside {dur}s")
    add("type.silence_respected",
        all(not any(w["t0"] <= b["t"] + 0.05 <= w["t1"] for w in plan.get("silence_windows", []))
            for b in beats),
        "no beat lands inside a designed silence window",
        {"silences": plan.get("silence_windows", [])})

    ok = all(c["passed"] for c in checks)
    for c in checks:
        print(f"[{'OK  ' if c['passed'] else 'FAIL'}] {c['id']}: {c['detail']}")
    print(f"\nTYPE LAYER {'PASS' if ok else 'FAIL'} — {sum(c['passed'] for c in checks)}/{len(checks)}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "projects/the-stick-v3/director-plan.json"))
