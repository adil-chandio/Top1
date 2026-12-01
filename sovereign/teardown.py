#!/usr/bin/env python3
"""
teardown.py — forensic reverse-engineering of any video, from a transcript + metadata.

This is the practical half of SOVEREIGN: instead of describing what "works", it
measures a real video's opening, pacing, gap mechanics, twist placement, loop and
title, then separates what may be taken (idea, question, structure) from what may
never be taken (words, shots, edit, face).

    python3 sovereign/teardown.py video.json
    python3 sovereign/teardown.py video.json --json

Input JSON:
    {
      "id": "…", "title": "…", "channel": "…",
      "views": 14520000, "channel_median_views": 900000,
      "duration_s": 33, "thumbnail_copy": "…",
      "lines": [{"t": 0.0, "text": "…"}, …]
    }

Exit codes: 0 = analysed, 1 = weak opening (fixes required), 2 = bad input.

Every benchmark in here is labelled BENCH (published figure) or HEURISTIC (our
own rule). Nothing is presented as a measurement of the audience.
"""

import argparse
import json
import re
import sys

# published benchmarks, 2026 sources
BENCH_TITLE_WORDS = 10        # median for million-view videos on <100K channels
BENCH_TITLE_CHARS = 56
BENCH_RETENTION_SCRIPTED = (0.40, 0.60)
HOOK_WINDOWS = [(0, 5, "pattern_interrupt"), (5, 15, "payoff_promise"), (15, 30, "commitment")]

GAP = re.compile(r"\b(only|still|never|not|no|missing|but|until|yet|except|without|"
                 r"instead|nobody|nothing|cannot|can't|didn't|doesn't|wasn't)\b", re.I)
YOU = re.compile(r"\b(you|your|you're|yours)\b", re.I)
NUM = re.compile(r"\b\d[\d,\.]*\b|\b(one|two|three|four|five|six|seven|eight|nine|ten|"
                 r"twenty|thirty|forty|fifty|hundred|thousand|million|billion|"
                 r"fifty-seven|thousand|half|double|triple)\b", re.I)
METAPHOR = re.compile(r"\b(like a|like the|as if|imagine|think of it as|acts like|"
                      r"is basically|is essentially|works like)\b", re.I)
SUPERLATIVE = re.compile(r"\b(most|biggest|worst|best|craziest|insane|unbelievable|"
                         r"shocking|never seen|impossible)\b", re.I)
SENT_SPLIT = re.compile(r"(?<=[.!?])\s+")


def load(path):
    with open(path, encoding="utf-8") as fh:
        d = json.load(fh)
    if not isinstance(d, dict):
        raise ValueError("expected a JSON object")
    lines = d.get("lines") or []
    if isinstance(lines, str):
        d["lines"] = [{"t": 0.0, "text": lines}]
    elif lines and isinstance(lines[0], str):
        d["lines"] = [{"t": float(i), "text": t} for i, t in enumerate(lines)]
    if not d.get("lines"):
        raise ValueError("no transcript lines")
    return d


def dur_of(d):
    if d.get("duration_s"):
        return float(d["duration_s"])
    return max(float(l.get("t", 0)) for l in d["lines"])


def words(text):
    return re.findall(r"[A-Za-z']+", text)


def segments(d):
    """group lines into the three hook windows and the body"""
    out = {name: [] for _, _, name in HOOK_WINDOWS}
    out["body"] = []
    for l in d["lines"]:
        t = float(l.get("t", 0))
        placed = False
        for lo, hi, name in HOOK_WINDOWS:
            if lo <= t < hi:
                out[name].append(l["text"])
                placed = True
                break
        if not placed:
            out["body"].append(l["text"])
    return {k: " ".join(v).strip() for k, v in out.items()}


def first_sentence_type(text):
    t = text.strip()
    if not t:
        return "empty"
    if t.endswith("?") or re.match(r"^(why|how|what|when|who|can|could|did|does|is|are)\b", t, re.I):
        return "question"
    if re.match(r"^(this|that|it|there|here)\b", t, re.I):
        return "deictic_claim"
    if NUM.search(t.split(".")[0]):
        return "number_claim"
    if YOU.search(t):
        return "second_person"
    if re.match(r"^(imagine|look|watch|see|picture)\b", t, re.I):
        return "imperative"
    return "statement"


def ts_first(pattern, d):
    for l in d["lines"]:
        if pattern.search(l["text"]):
            return round(float(l.get("t", 0)), 1)
    return None


def analyse(d):
    full = " ".join(l["text"] for l in d["lines"])
    w = words(full)
    dur = dur_of(d)
    sentences = [s for s in SENT_SPLIT.split(full) if s.strip()]
    # Auto-captions for Shorts often carry no punctuation at all. Splitting on
    # full stops then yields one enormous "sentence" and an ASL in the hundreds,
    # which is a parser artefact, not a fact about the video. Fall back to
    # caption lines and say so.
    marks = len(re.findall(r"[.!?]", full))
    punctuation = "present" if (marks / max(len(w), 1) * 100) >= 2 else "absent"
    if punctuation == "absent" and len(d["lines"]) >= 5:
        sentences = [l["text"] for l in d["lines"] if l["text"].strip()]
    asl_note = None if punctuation == "present" else "line-based fallback (no punctuation in captions)"
    asl = round(len(w) / max(len(sentences), 1), 2)
    wpm = round(len(w) / max(dur, 1e-9) * 60, 1)
    longest = max((len(words(s)) for s in sentences), default=0)

    seg = segments(d)
    hook5, hook15, hook30 = seg["pattern_interrupt"], seg["payoff_promise"], seg["commitment"]

    # twist: first corrective conjunction after 45% of runtime
    twist_t, twist_line = None, ""
    for l in d["lines"]:
        t = float(l.get("t", 0))
        if t >= dur * 0.45 and re.search(r"\b(but|until|not|never|yet|actually|instead|except)\b",
                                         l["text"], re.I):
            twist_t, twist_line = round(t, 1), l["text"]
            break
    twist_ratio = round(twist_t / dur, 2) if twist_t else None

    # loop: does the ending return to the opening?
    first_words = set(x.lower() for x in words(d["lines"][0]["text"]))
    last_words = set(x.lower() for x in words(d["lines"][-1]["text"]))
    loop_overlap = round(len(first_words & last_words) / max(len(first_words | last_words), 1), 2)

    gaps = len(GAP.findall(full))
    nums = len(NUM.findall(full))
    met = len(METAPHOR.findall(full))
    sup = len(SUPERLATIVE.findall(full))

    title = d.get("title", "")
    t_words = len(words(title))
    t_chars = len(title)

    views = d.get("views")
    median = d.get("channel_median_views")
    multiple = round(views / median, 1) if (views and median) else None

    fixes = []
    if not NUM.search(hook5):
        fixes.append("hook (0-5s) carries no number: the fastest concrete anchor is missing")
    hook15_cumulative = " ".join(x for x in (hook5, hook15) if x)
    if not YOU.search(hook15_cumulative):
        fixes.append("no second-person address in the first 15s: the viewer is not implicated")
    if len(GAP.findall(hook30)) < 2:
        fixes.append("fewer than two gap words in the first 30s: the open question is weak")
    if twist_t is None:
        fixes.append("no corrective turn after 45%: the video states, it does not subvert")
    elif not (0.45 <= twist_ratio <= 0.75):
        fixes.append(f"twist at {twist_ratio:.0%}: outside the 45-75% band")
    if loop_overlap < 0.15:
        fixes.append("ending does not return to the opening: no loop for a second view")
    if t_words > BENCH_TITLE_WORDS:
        fixes.append(f"title {t_words} words vs {BENCH_TITLE_WORDS}-word median for million-view "
                     f"videos on small channels")
    if sup >= 2:
        fixes.append("superlative stacking: opens a gap but supplies no content")
    if wpm > 210:
        fixes.append(f"{wpm} wpm: past the point where a viewer can absorb; check the read")

    # read-aloud gate (V3 §6.4): can a mouth actually say this at pace?
    def _syl(t):
        n = 0
        for wd in re.findall(r"[a-zA-Z]+", t):
            groups = re.findall(r"[aeiouy]+", wd.lower())
            k = len(groups)
            if wd.lower().endswith("e") and k > 1:
                k -= 1
            n += max(1, k)
        return n

    syll = _syl(full)
    syll_rate = round(syll / dur, 2) if dur else None
    # lines are cue units — a voice actor breathes at line boundaries even when
    # the caption carries no punctuation, so join with a pause marker first.
    breaths = re.split(r"[,;:—–()]|\.\s|\!\s|\?\s",
                       " ; ".join(l["text"] for l in d["lines"]))
    breath_words = max((len(b.split()) for b in breaths if b.strip()), default=0)
    bad_numbers = sorted(set(re.findall(r"\b\d{5,}\b|\b\d+\.\d{3,}\b", full)))
    readaloud = {
        "syllables": syll,
        "syllable_rate_per_s": syll_rate,
        "longest_breath_words": breath_words,
        "unreadable_numbers": bad_numbers,
    }
    if syll_rate is not None and syll_rate > 5.9:
        fixes.append(f"{syll_rate} syllables/s: faster than a natural read (~4-5); split the lines")
    if breath_words > 14:
        fixes.append(f"a breath group runs {breath_words} words: add a pause, the lungs will invent one")
    if bad_numbers:
        fixes.append(f"numbers a mouth cannot say cleanly: {', '.join(bad_numbers[:4])} — round or reword")

    return {
        "id": d.get("id", ""),
        "title": title,
        "channel": d.get("channel", ""),
        "duration_s": round(dur, 1),
        "words": len(w),
        "wpm": wpm,
        "asl": asl,
        "punctuation": punctuation,
        "asl_note": asl_note,
        "longest_sentence": longest,
        "outlier_multiple": multiple,
        "hook": {
            "first_sentence_type": first_sentence_type(d["lines"][0]["text"]),
            "0_5s": hook5,
            "5_15s": hook15,
            "15_30s": hook30,
            "number_in_first_5s": bool(NUM.search(hook5)),
            "second_person_by_15s": bool(YOU.search(hook15_cumulative)),
            "gap_words_in_30s": len(GAP.findall(" ".join(x for x in (hook5, hook15, hook30) if x))),
            "time_to_first_number_s": ts_first(NUM, d),
            "time_to_first_you_s": ts_first(YOU, d),
        },
        "gap_density_per_100w": round(gaps / max(len(w), 1) * 100, 1),
        "number_density_per_100w": round(nums / max(len(w), 1) * 100, 1),
        "metaphors": met,
        "superlatives": sup,
        "twist": {"at_s": twist_t, "at_ratio": twist_ratio, "line": twist_line},
        "loop_overlap": loop_overlap,
        "readaloud": readaloud,
        "title_stats": {"words": t_words, "chars": t_chars,
                        "over_words": t_words > BENCH_TITLE_WORDS,
                        "over_chars": t_chars > BENCH_TITLE_CHARS},
        "fixes": fixes,
    }


STEAL_SHEET = """
What may be taken (ideas are not owned):
  · the QUESTION the video plants
  · the structural order (cold open → evidence → correction → consequence)
  · the category of mechanism (isotope proof, cross-section, before/after)
  · the fact that a number sits in the first five seconds

What may never be taken (expression is owned):
  · any sentence, phrase or metaphor from the transcript
  · the shot sequence, the edit rhythm, the voice, the face, the artwork
  · the title wording, even re-ordered
A paraphrase is not a defence. Rewrite from the claim ledger, not from their script.
"""


def report(r, d):
    print()
    print(f"TEARDOWN  {r['id'] or r['title'][:50]}")
    print(f"channel {r['channel'] or '—'} · {r['duration_s']}s · {r['words']} words · "
          f"{r['wpm']} wpm · ASL {r['asl']} · longest sentence {r['longest_sentence']}")
    if r["outlier_multiple"]:
        tag = ("BREAKOUT" if r["outlier_multiple"] >= 10 else
               "strong" if r["outlier_multiple"] >= 3 else "baseline")
        print(f"outlier {r['outlier_multiple']}x channel median  -> {tag}")
    print()
    h = r["hook"]
    print("HOOK")
    print(f"  0-5s    [{h['first_sentence_type']}] {h['0_5s'][:88]}")
    print(f"  5-15s   {h['5_15s'][:88]}")
    print(f"  15-30s  {h['15_30s'][:88]}")
    print(f"  number in 0-5s: {h['number_in_first_5s']}   "
          f"first number at {h['time_to_first_number_s']}s")
    print(f"  'you' by 15s:   {h['second_person_by_15s']}   "
          f"first 'you' at {h['time_to_first_you_s']}s")
    print(f"  gap words in first 30s: {h['gap_words_in_30s']}")
    print()
    print("BODY")
    print(f"  gap density   {r['gap_density_per_100w']} / 100 words")
    print(f"  number density {r['number_density_per_100w']} / 100 words")
    print(f"  metaphors {r['metaphors']} · superlatives {r['superlatives']}")
    tw = r["twist"]
    if tw["at_s"] is None:
        print(f"  twist none · loop overlap {r['loop_overlap']:.2f}")
    else:
        print(f"  twist at {tw['at_s']}s ({tw['at_ratio']:.0%}) · loop overlap {r['loop_overlap']:.2f}")
    if tw["line"]:
        print(f"  twist line: {tw['line'][:80]}")
    print()
    t = r["title_stats"]
    print(f"TITLE  {t['words']} words / {t['chars']} chars "
          f"(bench {BENCH_TITLE_WORDS}w / {BENCH_TITLE_CHARS}c)")
    print()
    if r["fixes"]:
        print(f"FIXES ({len(r['fixes'])})")
        for f in r["fixes"]:
            print(f"  - {f}")
    else:
        print("FIXES  none — clean on every rule")
    print(STEAL_SHEET)


def main(argv=None):
    ap = argparse.ArgumentParser(description="forensic teardown of a video transcript")
    ap.add_argument("path")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    try:
        d = load(args.path)
    except Exception as exc:  # noqa: BLE001
        print(f"error: {exc}", file=sys.stderr)
        return 2
    r = analyse(d)
    if args.json:
        print(json.dumps(r, indent=1))
    else:
        report(r, d)
    return 0 if not r["fixes"] else 1


if __name__ == "__main__":
    sys.exit(main())
