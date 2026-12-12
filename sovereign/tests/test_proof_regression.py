#!/usr/bin/env python3
"""Fixture regression for proof.py.

The fixture ledger is a fixed verdict sequence:

    c1 OK · c2 OK · c3 FAIL · c4 MISS · c5 ???? · c6 FAIL
    BLOCKED c3, c6 · REVIEW c4, c5

Any change to proof.py that moves one of these verdicts moves the baseline,
and this test fails until a human looks at it. Timestamps are normalised.
"""
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # sovereign/
ROOT = os.path.dirname(HERE)
FIX = os.path.join(HERE, "tests", "fixtures")


def norm(s):
    return re.sub(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", "<TS>", s)


def main():
    r = subprocess.run(
        [sys.executable, "sovereign/proof.py",
         "sovereign/tests/fixtures/claims.json", "--offline",
         "--cache", "sovereign/tests/fixtures/proof-cache"],
        capture_output=True, text=True, cwd=ROOT)
    got = norm(r.stdout)
    with open(os.path.join(FIX, "proof-baseline.txt")) as fh:
        want = norm(fh.read())
    if got == want:
        print("PASS — proof fixture ledger is byte-identical to the baseline")
        return 0
    print("FAIL — proof output drifted from sovereign/tests/fixtures/proof-baseline.txt")
    import difflib
    for line in difflib.unified_diff(want.splitlines(), got.splitlines(),
                                     "baseline", "now", lineterm=""):
        print("   " + line)
    return 1


if __name__ == "__main__":
    sys.exit(main())
