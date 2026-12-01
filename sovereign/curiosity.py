#!/usr/bin/env python3
"""
curiosity.py — the curiosity optimum scorer for titles and thumbnail copy.

Most packaging advice says "open a curiosity gap". The research says something
narrower and more useful: the relationship between concreteness and clicking is
CURVILINEAR (meta-analysis of 8,977 headline A/B tests, Aubin Le Quere & Matias,
Scientific Reports 2025). Too vague loses. Too concrete also loses. There is a
band.

This tool estimates where a line of copy sits, and returns a signed correction:
add a concrete detail, or remove one.

    python3 sovereign/curiosity.py "57,000 Years Old. Her Fur Is Still Perfect."
    python3 sovereign/curiosity.py --file lines.txt --json
    echo "THEY FOUND THIS IN THE MUD" | python3 sovereign/curiosity.py -

Exit codes: 0 = inside the band, 1 = outside (a correction is needed), 2 = input error.

CAVEAT, stated up front: this is a lexicon proxy for the concreteness dimension
in that literature, not the paper's own model, and the band is a prior taken from
news-style headlines. Treat it as a steering wheel, not a speedometer. Our own
cohort data should move the band once there is enough of it.
"""

import argparse
import json
import math
import re
import sys

# ------------------------------------------------------------------ the model

# information density per word: (concrete + numbers + units - abstraction) / words
BAND_LO = 0.05
BAND_HI = 0.30

CONCRETE = set("""
ice mud permafrost bone bones egg shell shells membrane yolk fur hair skin eye eyes
eyelid eyelash teeth tooth jaw jaws skull face muzzle paw paws claw claws feather wing
scale scales hand hands glove finger fingers palm arm leg foot feet head neck throat
mouth tongue stomach gut rib ribs spine muscle muscles nerve nerves brain heart lung
liver blood water meltwater droplet droplets snow rain frost crystal crystals salt sugar
oil stone stones rock rocks sand soil dirt earth wood metal glass paper rope wire nail
lamp light beam shadow fire smoke steam ash dust mote motes seed root roots leaf leaves
bark branch forest field mudslide flood river lake sea ocean sky cloud sun moon star
wolf pup dog cat bird fish snake hen chicken eggshell farmer miner shovel knife blade
needle thread cloth coat boot hat ring coin money card phone screen camera lens
baby child mother father woman man body corpse carcass mummy carcass specimen
""".split())

ABSTRACT = set("""
justice power truth meaning society freedom love fear time change system market culture
trust value values purpose idea ideas reason logic future past hope loss control order
chaos risk safety quality growth progress process structure balance memory identity
choice decision belief opinion emotion success failure wealth economy politics
relationship community tradition knowledge information attention motivation psychology
life death nature reality existence consciousness thought mind soul spirit
""".split())

VAGUE = set("this that it these those something things stuff somehow someone somewhere".split())

SUPERLATIVE = set("""
most worst best biggest craziest insane unbelievable shocking impossible insane
unimaginable incredible ultimate perfect ultimate extreme massive insane
""".split())

# gap openers: negation/absence words, question words, and definite deictics
# ("this / that") which point at something the viewer cannot see yet
GAP_MARKERS = [
    r"\bonly\b", r"\bstill\b", r"\bnever\b", r"\bno\b", r"\bnot\b", r"\bmissing\b",
    r"\bbut\b", r"\buntil\b", r"\bbefore\b", r"\byet\b", r"\bwhy\b", r"\bhow\b",
    r"\bwhat\b", r"\bthis\b", r"\bthat\b", r"\bthese\b", r"\bthose\b", r"\?\s*$",
]

WORD = re.compile(r"[a-z']+", re.I)
NUMBER = re.compile(r"\d[\d,\.]*")
UNIT = re.compile(r"\b(\d[\d,\.]*)\s*(years?|yrs?|cm|mm|m|km|g|kg|grams?|hours?|hrs?|"
                  r"minutes?|seconds?|days?|weeks?|months?|percent|%|times?|x)\b", re.I)


def tokens(text):
    return [w.lower() for w in WORD.findall(text)]


def concreteness(text):
    """Information density per word. Higher = more specific, more closed a question."""
    words = tokens(text)
    if not words:
        return 0.0, {}, 0.0

    hits = {"concrete": 0, "abstract": 0, "vague": 0, "number": 0, "unit": 0, "superlative": 0}
    for w in words:
        if w in CONCRETE:
            hits["concrete"] += 1
        elif w in ABSTRACT:
            hits["abstract"] += 1
        elif w in VAGUE:
            hits["vague"] += 1
        if w in SUPERLATIVE:
            hits["superlative"] += 1

    hits["number"] = len(NUMBER.findall(text))
    hits["unit"] = len(UNIT.findall(text))

    n = len(words)
    info = hits["concrete"] * 1.0 + hits["number"] * 1.5 + hits["unit"] * 1.0
    abstraction = hits["abstract"] * 1.0 + hits["vague"] * 0.5 + hits["superlative"] * 0.5
    density = (info - abstraction) / n
    return round(density, 3), hits, density


def gap_present(text):
    return any(re.search(p, text, re.I) for p in GAP_MARKERS)


def judge(text):
    c, hits, raw = concreteness(text)
    gapped = gap_present(text)
    words = len(tokens(text))

    if c < BAND_LO:
        verdict = "TOO_VAGUE"
        correction = "add_concrete_detail"
        delta = round(BAND_LO - c, 3)
    elif c > BAND_HI:
        verdict = "TOO_CONCRETE"
        correction = "remove_detail"
        delta = round(c - BAND_HI, 3)
    else:
        verdict = "OPTIMAL"
        correction = "none"
        delta = 0.0

    # a band score with no question in it has nothing for the gap to close
    notes = []
    if verdict == "OPTIMAL" and not gapped:
        notes.append("in band but no gap marker: add one word that opens a question "
                     "(only / still / yet / missing / why)")
    if hits.get("superlative", 0) >= 2:
        notes.append("superlative stacking: research says superlatives open a gap but "
                     "supply no content — one is enough")
    if hits.get("vague", 0) >= 2:
        notes.append("unanchored pronouns (this/that/it): a gap needs an object to be "
                     "missing FROM")
    if words > 9:
        notes.append(f"{words} words: at 168 px, only the first 3-5 survive")

    return {
        "text": text,
        "concreteness": c,
        "verdict": verdict,
        "correction": correction,
        "distance_to_band": delta,
        "gap_present": gapped,
        "words": words,
        "signals": hits,
        "band": [BAND_LO, BAND_HI],
        "notes": notes,
    }


# ----------------------------------------------------------------------- main

def main(argv=None):
    ap = argparse.ArgumentParser(description="curiosity optimum scorer")
    ap.add_argument("text", nargs="?", help="copy to score, or - to read stdin")
    ap.add_argument("--file", help="one line of copy per line")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    lines = []
    if args.file:
        try:
            lines = [l.strip() for l in open(args.file, encoding="utf-8") if l.strip()]
        except OSError as exc:
            print(f"error: {exc}", file=sys.stderr)
            return 2
    elif args.text == "-":
        lines = [l.strip() for l in sys.stdin if l.strip()]
    elif args.text:
        lines = [args.text]
    else:
        ap.print_help()
        return 2

    rows = [judge(l) for l in lines]

    if args.json:
        print(json.dumps({"lines": rows}, indent=1))
    else:
        print()
        for r in rows:
            flag = {"OPTIMAL": "ok  ", "TOO_VAGUE": "LOW ", "TOO_CONCRETE": "HIGH"}[r["verdict"]]
            print(f"{flag} {r['concreteness']:.2f}  {r['verdict']:<12} {r['correction']:<20} "
                  f"gap={'y' if r['gap_present'] else 'n'}  | {r['text'][:64]}")
            if r["correction"] != "none":
                arrow = "add detail" if r["correction"] == "add_concrete_detail" else "remove detail"
                print(f"       distance to band {r['distance_to_band']:.2f} -> {arrow}")
            for note in r["notes"]:
                print(f"       ! {note}")
        print()
        print(f"band {BAND_LO:.2f}-{BAND_HI:.2f} (headline research prior, not a law)")
        print()

    return 0 if all(r["verdict"] == "OPTIMAL" for r in rows) else 1


if __name__ == "__main__":
    sys.exit(main())
