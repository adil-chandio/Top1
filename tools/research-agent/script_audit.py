#!/usr/bin/env python3
"""Script pacing audit.

The retention rules from the playbook, enforced by measurement instead of memory:
pacing (WPM), sentence length, cue density, hook speed, twist placement, and the
channel's banned tropes.

Parses the locked-script markdown: timestamp headers, quoted narration, and
`[3D_CUE n]` / `[SFX_CUE]` / `[TWIST_BEAT]` lines.

Usage:
  python3 tools/research-agent/script_audit.py projects/x/stage-2-script/script-locked.md --format long
Exit code 1 when a hard gate fails.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

BANNED = [
    r"like and subscribe", r"smash (that|the) like", r"you won'?t believe",
    r"blood everywhere", r"guts? spilling", r"subscribe",
]
TWIST_RE = re.compile(r"\[TWIST_BEAT[^\]]*\]", re.I)
CUE_RE = re.compile(r"\[3D_CUE\s+([\d.]+)")
HEADER_RE = re.compile(r"\*\*\s*(\d{1,2}):(\d{2})\s*[–\-—]\s*(\d{1,2}):(\d{2})\s*\*\*")
QUOTED_RE = re.compile(r"[“\"](.+?)[”\"]", re.S)


def secs(m: int, s: int) -> int:
    return m * 60 + s


def sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]


def words(text: str) -> int:
    return len(re.findall(r"[A-Za-z0-9'’]+", text))


def parse(md: str) -> list[dict]:
    heads = list(HEADER_RE.finditer(md))
    blocks: list[dict] = []
    for i, h in enumerate(heads):
        start = secs(int(h.group(1)), int(h.group(2)))
        end = secs(int(h.group(3)), int(h.group(4)))
        body = md[h.end(): heads[i + 1].start() if i + 1 < len(heads) else len(md)]
        quotes = QUOTED_RE.findall(body)
        narration = " ".join(q.strip() for q in quotes if words(q) > 3)
        cue_times = [float(x) for x in CUE_RE.findall(body)]
        blocks.append(
            {
                "start": start,
                "end": end,
                "duration": max(1, end - start),
                "narration": narration,
                "words": words(narration),
                "cue_times": cue_times,
                "has_twist": bool(TWIST_RE.search(body)),
                "sfx": len(re.findall(r"\[SFX_CUE", body)),
            }
        )
    return blocks


def audit(path: Path, fmt: str) -> dict:
    md = path.read_text(encoding="utf-8")
    blocks = parse(md)
    if not blocks:
        return {"file": str(path), "error": "no timestamped sections found", "fail": ["parse"]}

    total_words = sum(b["words"] for b in blocks)
    total_time = sum(b["duration"] for b in blocks)
    wpm = round(total_words / total_time * 60, 1)

    all_narr = " ".join(b["narration"] for b in blocks)
    sents = sentences(all_narr)
    slens = [words(s) for s in sents] or [0]
    asl = round(sum(slens) / len(slens), 1)
    longest = max(slens)

    flat = all_narr.lower()
    banned_hits = [p for p in BANNED if re.search(p, flat)]

    first_cue = min((t for b in blocks for t in b["cue_times"]), default=None)
    twist = next((b for b in blocks if b["has_twist"]), None)
    twist_pct = round(twist["start"] / total_time * 100, 1) if twist else None

    cue_count = sum(len(b["cue_times"]) for b in blocks)
    cue_gap = round(total_time / cue_count, 1) if cue_count else None

    # Sub-second pacing: the longest stretch with no visual change.
    times = sorted(t for b in blocks for t in b["cue_times"]) + [total_time]
    gaps = [round(b - a, 1) for a, b in zip(times, times[1:])]
    worst_gap = max(gaps) if gaps else None

    wpm_band = (120, 175) if fmt == "long" else (150, 195)
    checks = {
        "wpm_in_band": wpm_band[0] <= wpm <= wpm_band[1],
        "longest_sentence_ok": longest <= 22,
        "hook_cue_under_1s": (first_cue is not None and first_cue <= 1.0),
        "twist_present": twist is not None,
        "twist_in_window": (twist_pct is not None and 40 <= twist_pct <= 80),
        "cue_gap_ok": (worst_gap is not None and worst_gap <= 9),
        "no_banned_tropes": not banned_hits,
        "has_sfx": any(b["sfx"] for b in blocks),
    }
    hard = ["wpm_in_band", "longest_sentence_ok", "hook_cue_under_1s", "no_banned_tropes", "twist_present"]
    fails = [k for k, v in checks.items() if not v]

    return {
        "file": path.name,
        "format": fmt,
        "sections": len(blocks),
        "runtime_s": total_time,
        "words": total_words,
        "wpm": wpm,
        "avg_sentence_words": asl,
        "longest_sentence_words": longest,
        "sentences": len(sents),
        "cues": cue_count,
        "cue_every_s": cue_gap,
        "worst_cue_gap_s": worst_gap,
        "first_cue_s": first_cue,
        "twist_at_s": twist["start"] if twist else None,
        "twist_at_pct": twist_pct,
        "banned_hits": banned_hits,
        "checks": checks,
        "hard_fail": [k for k in fails if k in hard],
        "advisory_fail": [k for k in fails if k not in hard],
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("script")
    ap.add_argument("--format", choices=["short", "long"], default="short")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    r = audit(Path(a.script), a.format)
    if a.json:
        print(json.dumps(r, indent=2))
    elif r.get("error"):
        print(f"\n{r['file']}: {r['error']}")
    else:
        print(f"\n{r['file']}  [{r['format']}]  {r['sections']} sections  {r['runtime_s']}s  {r['words']} words")
        print(f"  pacing   {r['wpm']} wpm   ASL {r['avg_sentence_words']}   longest {r['longest_sentence_words']}")
        print(f"  cues     {r['cues']} total, one every {r['cue_every_s']}s, worst gap {r['worst_cue_gap_s']}s, first at {r['first_cue_s']}s")
        print(f"  twist    {r['twist_at_s']}s ({r['twist_at_pct']}% of runtime)")
        if r["banned_hits"]:
            print(f"  BANNED   {r['banned_hits']}")
        for k, v in r["checks"].items():
            print(f"  {'ok  ' if v else 'FAIL'} {k}")
        if r["hard_fail"]:
            print(f"  hard failures: {r['hard_fail']}")
        if r["advisory_fail"]:
            print(f"  advisory: {r['advisory_fail']}")
    return 1 if r.get("hard_fail") or r.get("error") else 0


if __name__ == "__main__":
    sys.exit(main())
