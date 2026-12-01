#!/usr/bin/env python3
"""
judge.py — tests the scorer, so the scorer cannot drift into vibes.

Each case in data/judge-cases.json is a property, not a number:

    "this bait must die"          -> expect KILL
    "this real launch must stay"  -> expect LAUNCH
    "missing data must refuse"    -> expect NOT_LAUNCH

An expectation of NOT_LAUNCH is deliberately loose: KILL or WATCH both pass,
because the property being tested is "it did not say yes", not "it said a
particular word".

    python3 sovereign/judge.py            # run all
    python3 sovereign/judge.py --verbose  # show each gate that fired

Exit: 0 every property holds · 1 a property broke · 2 bad input.
Run this after any change to recon_score.py. A constant that cannot survive the
judge does not ship.
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
CASES = os.path.join(HERE, "data", "judge-cases.json")
SCORER = os.path.join(HERE, "recon_score.py")


def run_scorer(candidates):
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
        json.dump({"candidates": candidates}, fh)
        path = fh.name
    try:
        p = subprocess.run([sys.executable, SCORER, path, "--json"],
                           capture_output=True, text=True, timeout=60)
    finally:
        os.unlink(path)
    if not p.stdout.strip():
        return None, p.stderr.strip() or "no output"
    try:
        return json.loads(p.stdout), None
    except json.JSONDecodeError as e:
        return None, f"unparseable output: {e}"


def judge_case(case, verbose):
    rows, err = run_scorer(case["candidates"])
    if rows is None:
        return False, [f"scorer failed: {err}"]

    got = {r["id"]: r for r in rows.get("slate", [])}
    problems, notes = [], []
    for cid, expect in case["expect"].items():
        r = got.get(cid)
        if r is None:
            problems.append(f"{cid}: missing from the slate")
            continue
        v = r["verdict"]
        if expect == "KILL" and v != "KILL":
            problems.append(f"{cid}: expected KILL, got {v}")
        elif expect == "LAUNCH" and v != "LAUNCH":
            problems.append(f"{cid}: expected LAUNCH, got {v} "
                            f"(blockers: {','.join(r['blockers']) or '-'})")
        elif expect == "NOT_LAUNCH" and v == "LAUNCH":
            problems.append(f"{cid}: expected REFUSAL, got LAUNCH — it said yes "
                            f"to something it could not justify")
        if verbose:
            fired = [g["gate"] for g in r["gates"] if not g["ok"]]
            notes.append(f"{cid} A={r['arbitrage']:.3f} {v} "
                         f"blockers={','.join(r['blockers']) or '-'} "
                         f"gates_failed={','.join(fired) or '-'}")
    return not problems, problems + notes


def main(argv=None):
    ap = argparse.ArgumentParser(description="adversarial tests for the scorer")
    ap.add_argument("--cases", default=CASES)
    ap.add_argument("--verbose", action="store_true")
    a = ap.parse_args(argv)

    try:
        data = json.load(open(a.cases))
    except Exception as e:
        print(f"error: cannot read {a.cases}: {e}", file=sys.stderr)
        return 2
    cases = data.get("cases", [])
    if not cases:
        print("error: no cases", file=sys.stderr)
        return 2

    print()
    print(f"JUDGE · {len(cases)} properties · {os.path.basename(a.cases)}")
    print()
    failed = 0
    for i, case in enumerate(cases, 1):
        ok, lines = judge_case(case, a.verbose)
        if not ok:
            failed += 1
        print(f"  {'PASS' if ok else 'FAIL'}  {i}. {case['name']}")
        print(f"        why: {case.get('why', '-')}")
        for ln in lines:
            print(f"        {ln}")
    print()
    if failed:
        print(f"BROKEN — {failed}/{len(cases)} properties do not hold. Do not ship the change.")
    else:
        print(f"HOLDS — {len(cases)}/{len(cases)} properties hold.")
    print()
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
