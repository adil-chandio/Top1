#!/usr/bin/env python3
"""
hooklab.py — the hook bake-off. N opening lines enter, measurements decide.

    python3 sovereign/hooklab.py bake --candidates hooks.json
    python3 sovereign/hooklab.py score "THEY FOUND THIS IN THE MUD"

Candidates file: [{"id": "A", "text": "..."}, ...] or a plain .txt, one per line.

Every candidate is measured with instruments we already trust, not by vibes:
  curiosity band     curiosity.py — concreteness 0.05-0.30 is the optimum
  number in first 5s the fastest concrete anchor (teardown.py's own rule)
  second person      the viewer is implicated
  gap words          only/still/never/but/until/... — the open question
  superlatives       banned: they open a gap and supply no content
  words              a hook is a punch, not a paragraph

The ranking key is printed with the results. Ties go to the candidate closest
to the band centre (0.175) — a measured choice, stated out loud.

Exit: 0 ranked · 1 fewer than 2 candidates · 2 bad input.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAP = re.compile(r"\b(only|still|never|not|no|missing|but|until|yet|except|without|"
                 r"instead|nobody|nothing|cannot|can't|didn't|doesn't|wasn't)\b", re.I)
YOU = re.compile(r"\b(you|your|you're|yours)\b", re.I)
NUM = re.compile(r"\b\d[\d,\.]*\b|\b(one|two|three|four|five|six|seven|eight|nine|ten|"
                 r"twenty|thirty|forty|fifty|hundred|thousand|million|billion|"
                 r"fifty-seven|half|double|triple)\b", re.I)
SUPERLATIVE = re.compile(r"\b(most|biggest|worst|best|craziest|insane|unbelievable|"
                         r"shocking|never seen|impossible)\b", re.I)
BAND = (0.05, 0.30)
BAND_CENTRE = 0.175


def curiosity_of(text):
    """Run the real instrument and read its verdict — never re-implement the band."""
    p = subprocess.run([sys.executable, os.path.join(HERE, "curiosity.py"), text],
                       capture_output=True, text=True)
    out = p.stdout + p.stderr
    verdict = None
    for v in ("OPTIMAL", "TOO_CONCRETE", "TOO_VAGUE"):
        if v in out:
            verdict = v
            break
    conc = None
    for line in out.splitlines():
        if verdict and verdict in line:
            m = re.search(r"\d+\.\d+", line)
            if m:
                conc = float(m.group())
            break
    gap = re.search(r"gap=([yn])", out)
    return {"verdict": verdict, "concreteness": conc,
            "gap_present": (gap.group(1) == "y") if gap else None,
            "raw": out.strip().splitlines()[0] if out.strip() else ""}


def score_one(text):
    first_sent = re.split(r"[.!?]\s", text.strip())[0]
    words = len(text.split())
    c = curiosity_of(text)
    return {
        "text": text,
        "words": words,
        "curiosity": c["verdict"],
        "concreteness": c["concreteness"],
        "gap_present": c["gap_present"],
        "number_in_first_5s": bool(NUM.search(first_sent)),
        "second_person": bool(YOU.search(text)),
        "gap_words": len(GAP.findall(text)),
        "superlatives": len(SUPERLATIVE.findall(text)),
    }


def rank_key(s):
    in_band = s["curiosity"] == "OPTIMAL"
    conc = s["concreteness"] if s["concreteness"] is not None else 9.9
    return (0 if in_band else 1,
            abs(conc - BAND_CENTRE),
            s["superlatives"],
            s["words"])


def cmd_bake(a):
    path = a.candidates
    if not os.path.exists(path):
        print(f"error: no such file: {path}", file=sys.stderr)
        return 2
    with open(path) as fh:
        raw = fh.read()
    try:
        data = json.loads(raw)
        cands = [{"id": x.get("id") or f"H{i+1}", "text": x["text"]} for i, x in enumerate(data)]
    except (json.JSONDecodeError, TypeError, KeyError):
        cands = [{"id": f"H{i+1}", "text": ln.strip()}
                 for i, ln in enumerate(raw.splitlines()) if ln.strip()]
    if len(cands) < 2:
        print("error: a bake-off needs at least 2 candidates", file=sys.stderr)
        return 1

    rows = []
    for c in cands:
        s = score_one(c["text"])
        s["id"] = c["id"]
        rows.append(s)
    rows.sort(key=rank_key)

    lines = ["# Hook bake-off", "",
             f"{len(rows)} candidates · ranking key: OPTIMAL band first, "
             f"then closest to band centre {BAND_CENTRE}, then fewer superlatives, then shorter", "",
             "| # | id | band | conc | gap | num≤5s | you | gap-w | sup | words | hook |",
             "|---:|---|---|---:|---|---|---|---:|---:|---:|---|"]
    for i, s in enumerate(rows, 1):
        lines.append(
            f"| {i} | {s['id']} | {s['curiosity'] or '?'} | {s['concreteness']} | "
            f"{'y' if s['gap_present'] else 'n'} | {'y' if s['number_in_first_5s'] else 'n'} | "
            f"{'y' if s['second_person'] else 'n'} | {s['gap_words']} | {s['superlatives']} | "
            f"{s['words']} | {s['text'][:48]} |")
    winner = rows[0]
    lines += ["", f"**winner: {winner['id']}** — {winner['text'][:80]}", ""]
    if winner["superlatives"]:
        lines += ["", "⚠ winner still carries superlatives — cut them before it ships.", ""]
    if not winner["number_in_first_5s"]:
        lines += ["", "note: no number in the first 5s — the fastest concrete anchor is missing.", ""]

    if a.json:
        print(json.dumps({"ranked": rows, "winner": winner["id"],
                          "ranking_key": "band > centre-distance > superlatives > words"}, indent=1))
    else:
        print("\n".join(lines))
    return 0


def cmd_score(a):
    s = score_one(a.text)
    print(json.dumps(s, indent=1))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="hook bake-off — measurements, not vibes")
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("bake")
    b.add_argument("--candidates", required=True, help="JSON list or txt, one hook per line")
    b.add_argument("--json", action="store_true")
    s = sub.add_parser("score")
    s.add_argument("text")
    a = ap.parse_args(argv)
    return cmd_bake(a) if a.cmd == "bake" else cmd_score(a)


if __name__ == "__main__":
    sys.exit(main())
