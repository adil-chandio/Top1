#!/usr/bin/env python3
"""
teardown.py — forensic reverse-engineering of any video, from a transcript + metadata.

Upgrades in Phase 2:
  - Format-aware diagnostics (`short` <120s vs `long` >=120s, or `--format`).
  - Quarter-by-quarter pacing curve (Q1..Q4 WPM, gap words, numbers).
  - Micro-hook (0-5s) density & sensory/visual-cue metrics.
  - Heatmap alignment (`--heatmap ID.heatmap.json`): maps Most Replayed spikes
    to the exact transcript sentences spoken during the peak!
  - Cohort batch teardown (`--batch "sovereign/data/captures/*.transcript.json"`).
  - Optional LLM structural blueprint extraction (`--llm`) separating core
    question & mechanism from copyrighted phrasing.

Exit codes: 0 = analysed, 1 = fixes required, 2 = bad input.
"""

import argparse
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

BENCH_TITLE_WORDS = 10
BENCH_TITLE_CHARS = 56
BENCH_RETENTION_SCRIPTED = (0.40, 0.60)
HOOK_WINDOWS = [(0, 5, "pattern_interrupt"), (5, 15, "payoff_promise"), (15, 30, "commitment")]

GAP = re.compile(
    r"\b(only|still|never|not|no|missing|but|until|yet|except|without|"
    r"instead|nobody|nothing|cannot|can't|didn't|doesn't|wasn't|hidden)\b",
    re.I,
)
YOU = re.compile(r"\b(you|your|you're|yours)\b", re.I)
NUM = re.compile(
    r"\b\d[\d,\.]*\b|\b(one|two|three|four|five|six|seven|eight|nine|ten|"
    r"twenty|thirty|forty|fifty|hundred|thousand|million|billion|"
    r"fifty-seven|half|double|triple)\b",
    re.I,
)
METAPHOR = re.compile(
    r"\b(like a|like the|as if|imagine|think of it as|acts like|"
    r"is basically|is essentially|works like)\b",
    re.I,
)
SUPERLATIVE = re.compile(
    r"\b(most|biggest|worst|best|craziest|insane|unbelievable|"
    r"shocking|never seen|impossible|mindblowing|wildest)\b",
    re.I,
)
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


def compute_quarters(lines, dur):
    """Split transcript into Q1..Q4 to reveal pacing drops or curiosity sag."""
    if dur <= 0:
        return []
    q_dur = dur / 4.0
    buckets = [[] for _ in range(4)]
    for ln in lines:
        t = float(ln.get("t", 0))
        idx = min(3, max(0, int(t / q_dur)))
        buckets[idx].append(ln.get("text", ""))
    out = []
    for i, b in enumerate(buckets):
        txt = " ".join(b).strip()
        w = words(txt)
        out.append({
            "quarter": f"Q{i + 1}",
            "words": len(w),
            "wpm": round(len(w) / max(q_dur, 1e-9) * 60, 1),
            "gap_words": len(GAP.findall(txt)),
            "numbers": len(NUM.findall(txt)),
        })
    return out


def align_heatmap(lines, heatmap_data):
    """Map Most Replayed heatmap peaks onto the exact lines spoken in each window."""
    peaks = heatmap_data.get("peaks") or []
    if not peaks and heatmap_data.get("heatmap"):
        hm = [x for x in heatmap_data["heatmap"] if isinstance(x, dict) and x.get("value") is not None]
        hm.sort(key=lambda x: -float(x["value"]))
        peaks = [{"start_s": x.get("start_time", 0), "end_s": x.get("end_time", 0), "value": x["value"]} for x in hm[:5]]

    aligned = []
    for p in peaks[:5]:
        s0 = float(p.get("start_s", 0))
        s1 = float(p.get("end_s", s0 + 5))
        spoken = [ln["text"] for ln in lines if (s0 - 2.0) <= float(ln.get("t", 0)) <= (s1 + 2.0)]
        aligned.append({
            "start_s": round(s0, 1),
            "end_s": round(s1, 1),
            "replay_score": round(float(p.get("value", 0)), 3),
            "spoken": " ".join(spoken)[:220],
        })
    return aligned


def analyse(d, fmt_override=None, heatmap_data=None, use_llm=False):
    full = " ".join(l["text"] for l in d["lines"])
    w = words(full)
    dur = dur_of(d)
    fmt = fmt_override if fmt_override in ("short", "long") else ("long" if dur >= 120 else "short")

    sentences = [s for s in SENT_SPLIT.split(full) if s.strip()]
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

    # Twist: first corrective conjunction after 40% (long) or 45% (short)
    twist_floor = 0.40 if fmt == "long" else 0.45
    twist_t, twist_line = None, ""
    for l in d["lines"]:
        t = float(l.get("t", 0))
        if t >= dur * twist_floor and re.search(
            r"\b(but|until|not|never|yet|actually|instead|except)\b", l["text"], re.I
        ):
            twist_t, twist_line = round(t, 1), l["text"]
            break
    twist_ratio = round(twist_t / dur, 2) if (twist_t and dur > 0) else None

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
        fixes.append(f"no corrective turn after {int(twist_floor*100)}%: the video states, it does not subvert")
    elif fmt == "short" and not (0.45 <= twist_ratio <= 0.75):
        fixes.append(f"twist at {twist_ratio:.0%}: outside the 45-75% band")
    elif fmt == "long" and not (0.40 <= twist_ratio <= 0.80):
        fixes.append(f"twist at {twist_ratio:.0%}: outside the 40-80% long-form band")

    if fmt == "short" and loop_overlap < 0.15:
        fixes.append("ending does not return to the opening: no loop for a second view")
    if t_words > BENCH_TITLE_WORDS:
        fixes.append(f"title {t_words} words vs {BENCH_TITLE_WORDS}-word median")
    if sup >= 2:
        fixes.append("superlative stacking: opens a gap but supplies no content")
    if wpm > 210:
        fixes.append(f"{wpm} wpm: past the point where a viewer can absorb; check the read")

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
    breaths = re.split(r"[,;:—–()]|\.\s|\!\s|\?\s", " ; ".join(l["text"] for l in d["lines"]))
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

    quarters = compute_quarters(d["lines"], dur)
    heatmap_aligned = align_heatmap(d["lines"], heatmap_data) if heatmap_data else None

    llm_blueprint = None
    if use_llm:
        sys.path.insert(0, HERE)
        import llm  # noqa: PLC0415
        if llm.has_any_provider():
            sample = "\n".join(f"[{ln.get('t', 0)}s] {ln.get('text', '')}" for ln in d["lines"][:60])
            ans, _meta, _err = llm.complete_json(
                f"VIDEO: {title or d.get('id')}\nTRANSCRIPT:\n{sample[:3500]}\n\n"
                "Extract ONLY non-copyrightable structural elements (NEVER copy phrasing).\n"
                'Return JSON: {"core_question": str, "mechanism": str, "beats": [str], "weak_spot": str}',
                system="You are a forensic documentary structural analyst. Reply JSON only.",
                max_tokens=500,
                temperature=0.1,
            )
            if isinstance(ans, dict):
                llm_blueprint = ans

    res = {
        "id": d.get("id", ""),
        "title": title,
        "channel": d.get("channel", ""),
        "format": fmt,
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
            "micro_hook_words": len(words(hook5)),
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
        "quarters": quarters,
        "readaloud": readaloud,
        "title_stats": {
            "words": t_words,
            "chars": t_chars,
            "over_words": t_words > BENCH_TITLE_WORDS,
            "over_chars": t_chars > BENCH_TITLE_CHARS,
        },
        "fixes": fixes,
    }
    if heatmap_aligned is not None:
        res["heatmap_aligned"] = heatmap_aligned
    if llm_blueprint is not None:
        res["llm_blueprint"] = llm_blueprint
    return res


STEAL_SHEET = """
What may be taken (ideas are not owned):
  · the QUESTION the video plants
  · the structural order (cold open → evidence → correction → consequence)
  · the category of mechanism (isotope proof, cross-section, before/after)
  · the fact that a number sits in the first five seconds

What may never be taken (expression is owned):
  · any sentence, phrase or metaphor from the transcript
  · the shot sequence, the edit rhythm, the voice, the face, the artwork
"""


def report(r):
    print()
    print(f"TEARDOWN  {r['id'] or r['title'][:50]}  [{r['format']}]")
    print(
        f"channel {r['channel'] or '—'} · {r['duration_s']}s · {r['words']} words · "
        f"{r['wpm']} wpm · ASL {r['asl']} · longest sentence {r['longest_sentence']}"
    )
    if r["outlier_multiple"]:
        tag = "BREAKOUT" if r["outlier_multiple"] >= 10 else "strong" if r["outlier_multiple"] >= 3 else "baseline"
        print(f"outlier {r['outlier_multiple']}x channel median  -> {tag}")
    print()
    h = r["hook"]
    print("HOOK")
    print(f"  0-5s    [{h['first_sentence_type']} · {h['micro_hook_words']}w] {h['0_5s'][:88]}")
    print(f"  5-15s   {h['5_15s'][:88]}")
    print(f"  15-30s  {h['15_30s'][:88]}")
    print(
        f"  number in 0-5s: {h['number_in_first_5s']}   "
        f"first number at {h['time_to_first_number_s']}s"
    )
    print(
        f"  'you' by 15s:   {h['second_person_by_15s']}   "
        f"first 'you' at {h['time_to_first_you_s']}s"
    )
    print(f"  gap words in first 30s: {h['gap_words_in_30s']}")
    print()
    print("BODY & PACING")
    print(f"  gap density    {r['gap_density_per_100w']} / 100 words")
    print(f"  number density {r['number_density_per_100w']} / 100 words")
    print(f"  metaphors {r['metaphors']} · superlatives {r['superlatives']}")
    tw = r["twist"]
    if tw["at_s"] is None:
        print(f"  twist none · loop overlap {r['loop_overlap']:.2f}")
    else:
        print(f"  twist at {tw['at_s']}s ({tw['at_ratio']:.0%}) · loop overlap {r['loop_overlap']:.2f}")
    if r.get("quarters"):
        q_str = " · ".join(f"{q['quarter']}:{q['wpm']}wpm/{q['gap_words']}gap" for q in r["quarters"])
        print(f"  quarters       {q_str}")
    if r.get("heatmap_aligned"):
        print("\nHEATMAP REPLAY PEAKS")
        for hp in r["heatmap_aligned"][:3]:
            print(f"  {hp['start_s']:>5.1f}s ({hp['replay_score']:.2f}): {hp['spoken'][:84]}")
    if r.get("llm_blueprint"):
        bp = r["llm_blueprint"]
        print("\nLLM BLUEPRINT")
        print(f"  question : {bp.get('core_question', '')}")
        print(f"  mechanism: {bp.get('mechanism', '')}")
    print()
    if r["fixes"]:
        print(f"FIXES ({len(r['fixes'])})")
        for f in r["fixes"]:
            print(f"  - {f}")
    else:
        print("FIXES  none — clean on every rule")
    print(STEAL_SHEET)


def cmd_batch(pattern, fmt=None, use_llm=False, as_json=False, out_path=None):
    files = sorted(glob.glob(pattern))
    if not files:
        print(f"error: no files matched {pattern}", file=sys.stderr)
        return 2
    rows = []
    for f in files:
        try:
            d = load(f)
            r = analyse(d, fmt_override=fmt, use_llm=use_llm)
            r["_file"] = os.path.basename(f)
            rows.append(r)
        except Exception:  # noqa: BLE001
            continue
    if not rows:
        print("error: zero readable transcript JSON files", file=sys.stderr)
        return 2

    if as_json:
        payload = {"count": len(rows), "teardowns": rows}
        txt = json.dumps(payload, indent=1)
        if out_path:
            with open(out_path, "w", encoding="utf-8") as fh:
                fh.write(txt)
        else:
            print(txt)
        return 0

    lines = [
        f"# Batch Competitor Teardown ({len(rows)} videos)",
        "",
        "| id | fmt | dur | wpm | asl | num<=5s | you<=15s | twist | loop |",
        "|---|---|---:|---:|---:|---|---|---:|---:|",
    ]
    for r in rows:
        tw = f"{r['twist']['at_ratio']*100:.0f}%" if r["twist"]["at_ratio"] is not None else "none"
        lines.append(
            f"| {r['id'] or r['_file'][:18]} | {r['format']} | {r['duration_s']}s | {r['wpm']} | "
            f"{r['asl']} | {'y' if r['hook']['number_in_first_5s'] else 'n'} | "
            f"{'y' if r['hook']['second_person_by_15s'] else 'n'} | {tw} | {r['loop_overlap']:.2f} |"
        )
    md = "\n".join(lines) + "\n"
    if out_path:
        os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as fh:
            fh.write(md)
        print(f"wrote {out_path} ({len(rows)} videos)")
    else:
        print(md)
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="forensic teardown of a video transcript")
    ap.add_argument("path", nargs="?", help="transcript JSON file")
    ap.add_argument("--batch", default=None, help="glob of transcript JSONs to summarize")
    ap.add_argument("--heatmap", default=None, help="optional heatmap JSON from fetch.py")
    ap.add_argument("--format", choices=["short", "long"], default=None)
    ap.add_argument("--llm", action="store_true", help="extract structural blueprint via llm.py")
    ap.add_argument("--out", default=None, help="output file path (for --batch)")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    if args.batch:
        return cmd_batch(args.batch, fmt=args.format, use_llm=args.llm, as_json=args.json, out_path=args.out)

    if not args.path:
        ap.error("pass a transcript path or --batch glob")

    try:
        d = load(args.path)
    except Exception as exc:  # noqa: BLE001
        print(f"error: {exc}", file=sys.stderr)
        return 2

    hm = None
    if args.heatmap and os.path.exists(args.heatmap):
        with open(args.heatmap, encoding="utf-8") as fh:
            hm = json.load(fh)

    r = analyse(d, fmt_override=args.format, heatmap_data=hm, use_llm=args.llm)
    if args.json:
        print(json.dumps(r, indent=1))
    else:
        report(r)
    return 0 if not r["fixes"] else 1


if __name__ == "__main__":
    sys.exit(main())
