#!/usr/bin/env python3
"""
test_gates.py — the S4 gates are machinery, so they get property tests.

    python3 sovereign/tests/test_gates.py        # exit 0 = every property holds

Six properties, each built from a synthetic draft in a temp dir:
  1. a clean short draft PASSES every gate
  2. a clean long draft PASSES every gate  (the format-aware set)
  3. a superlative in the hook FAILS
  4. no corrective turn after 45% FAILS the twist gate (long)
  5. a claim binding to a ledger id that does not exist FAILS
  6. a slow read (wpm below band) FAILS

A gate that cannot fail is not a gate. This file is what keeps that true.
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import mission  # noqa: E402

BODY = ("the river moved through the valley for thousands of years, "
        "and carried the sediment that buried the forest floor, in layers")

SHORT = [
    (0.0, "You are looking at a 57,000-year-old meal"),
    (3.0, "She died with it still inside her"),
    (5.5, "A miner found her melting out of northern mud"),
    (8.5, "Fur, lips, stomach all intact"),
    (11.0, "Then isotopes answered a question nobody asked"),
    (13.5, "She had been eating fish"),
    (16.0, "Fish in a place that has no river"),
    (18.0, "But the body was never the discovery"),
    (21.0, "The land she knew is the part that vanished"),
    (27.0, "You are looking at a 57,000-year-old meal"),
]


def long_draft_lines(twist=True):
    lines = [
        (0.0, "One question changed everything and the answer stayed hidden for decades"),
        (8.0, "You would never see the evidence without a careful eye"),
        (20.0, "The record shows what nobody expected and what the maps still cannot explain"),
    ]
    t = 36.0
    for i in range(23):
        if twist and i == 15:
            lines.append((t, "But the deeper record shows the water was already gone"))
        else:
            lines.append((t, BODY))
        t += 8.0
    lines.append((232.0, lines[0][1]))  # loop
    return lines


def build(mdir, lines, duration_s, claims=None, binds=None):
    os.makedirs(mdir, exist_ok=True)
    doc = {"id": "test", "title": "One Question", "channel": "test",
           "duration_s": duration_s,
           "lines": [{"t": t, "text": x} for t, x in lines]}
    if binds:
        for ln, cid in zip(doc["lines"], binds):
            if cid:
                ln["claim"] = cid
    with open(os.path.join(mdir, "script-draft.json"), "w") as fh:
        json.dump(doc, fh)
    if claims is not None:
        with open(os.path.join(mdir, "claims.json"), "w") as fh:
            json.dump(claims, fh)


def run_case(name, expect_pass, expect_gates, lines, duration_s, claims=None, binds=None):
    tmp = tempfile.mkdtemp(prefix="sovereign-gates-")
    try:
        build(tmp, lines, duration_s, claims=claims, binds=binds)
        st = {"niche": "test"}
        rc, blockers, _ = mission.stage4(st, tmp)
        audit = os.path.join(tmp, "s4-audit.json")
        if not os.path.exists(audit):
            print(f"  FAIL  {name}\n        stage4 blocked: {blockers}")
            return False
        rep = json.load(open(audit))
        failed = [k for k, v in rep["checks"].items() if not v]
        ok = (rep["pass"] == expect_pass) and all(
            (g in failed) if not expect_pass else (rep["checks"].get(g) is True)
            for g in expect_gates)
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")
        if not ok:
            print(f"        expected pass={expect_pass}, got pass={rep['pass']}, failed gates: {failed}")
        return ok
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    results = []
    results.append(run_case("short clean draft passes all gates", True, ["duration 25-35s"],
                            SHORT, 27.0))
    results.append(run_case("long clean draft passes all gates", True, ["wpm 120-175"],
                            long_draft_lines(), 240.0))

    bad = list(SHORT)
    bad[0] = (0.0, "You are looking at the CRAZIEST 57,000-year-old meal")
    results.append(run_case("superlative hook fails", False, ["zero superlatives"],
                            bad, 27.0))

    results.append(run_case("no corrective turn fails the twist gate (long)", False,
                            ["twist in 40-80%"], long_draft_lines(twist=False), 240.0))

    results.append(run_case("unresolved claim binding fails", False, ["claim refs resolve"],
                            SHORT, 27.0,
                            claims=[{"id": "c1", "text": "x", "doi": "10.0/fake", "year": 2020}],
                            binds=["cX", None, None, None, None, None, None, None, None, None]))

    slow = [(0.0, "You are looking at a meal"), (27.0, "That is all there is")]
    results.append(run_case("slow read fails the wpm band", False, ["wpm 150-195"],
                            slow, 27.0))

    print()
    print(f"{sum(results)}/{len(results)} gate properties hold")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
