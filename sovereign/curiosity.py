#!/usr/bin/env python3
"""
curiosity.py — universal multi-niche curiosity optimum scorer for titles & thumbnail copy.

Grounded in Aubin Le Quere & Matias (Scientific Reports 2025, 8,977 headline A/B
tests): the relationship between concreteness and clicking is CURVILINEAR. Too
vague loses. Too concrete also loses.

Upgrades in Phase 2:
  - Domain-agnostic 350+ concrete noun & tech/material/science/object vocabulary
    (fixes narrow extinct-life bias so tech, engineering, history, biology,
    psychology, and finance titles score accurately).
  - Specificity detection for brand/tech mixed-case tokens (iPhone, DNA, MRI,
    4K) and temporal/measurement anchors without miscounting plain Title Case.
  - Cohort calibration support: `curiosity.py --calibrate "sovereign/data/ingest-*.json"`
    learns empirical cohort band & stores sovereign/data/curiosity-band.json.
  - Optional `--llm` qualitative curiosity-gap check via llm.py.

Exit codes: 0 = OPTIMAL inside band, 1 = outside band, 2 = input error.
"""

import argparse
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
DEFAULT_BAND_FILE = os.path.join(DATA, "curiosity-band.json")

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
baby child mother father woman man body corpse carcass mummy specimen
concrete steel iron copper gold silver bronze titanium aluminum silicon uranium carbon
diamond quartz granite limestone clay brick concrete's asphalt glasswork mirror prism
laser battery chip microchip processor transistor circuit sensor radar sonar antenna
microscope telescope satellite rocket engine turbine rotor piston valve gear spring
submarine ship shipwreck boat anchor hull propeller plane jet wing fuselage cockpit
bridge tunnel dam vault bunker tower pyramid tomb coffin sarcophagus statue mask
sword spear shield armor helmet crown throne scroll map compass clock gearwheel
crack cracks fracture seam scar hole pit crater trench cavern cave canyon glacier
iceberg volcano lava magma ashfall earthquake faultline tsunami whirlpool tide reef
whale shark octopus squid crab lobster coral fossil amber skeleton ribcage fang
bacteria virus microbe parasite fungus spore mold cell cells dna rna genome gene
protein enzyme molecule atom proton electron neutron isotope neutron radiation beam
capsule pill syringe vaccine scalpel bandage xray scan mri ultrasound monitor
keyboard mouse laptop tablet iphone android server cable fiber satellite dish drone
wallet bank vault cash dollar bill check receipt coin vault safe key lock padlock
door window wall floor ceiling roof stair stairs elevator ladder pipe drain sewer
car truck train rail track wheel tire brake airbag seatbelt helmet parachute
paint brush canvas ink pen pencil book page letter stamp envelope box jar bottle
bowl cup plate fork spoon pan pot oven stove fridge freezer microwave
""".split())

ABSTRACT = set("""
justice power truth meaning society freedom love fear time change system market culture
trust value values purpose idea ideas reason logic future past hope loss control order
chaos risk safety quality growth progress process structure balance memory identity
choice decision belief opinion emotion success failure wealth economy politics
relationship community tradition knowledge information attention motivation psychology
life death nature reality existence consciousness thought mind soul spirit destiny
mystery phenomenon secret truth theory concept principle strategy secret aspect factor
""".split())

VAGUE = set("this that it these those something things stuff somehow someone somewhere anything".split())

SUPERLATIVE = set("""
most worst best biggest craziest insane unbelievable shocking impossible
unimaginable incredible ultimate extreme massive mindblowing wildest
""".split())

GAP_MARKERS = [
    r"\bonly\b", r"\bstill\b", r"\bnever\b", r"\bno\b", r"\bnot\b", r"\bmissing\b",
    r"\bbut\b", r"\buntil\b", r"\bbefore\b", r"\byet\b", r"\bwhy\b", r"\bhow\b",
    r"\bwhat\b", r"\bthis\b", r"\bthat\b", r"\bthese\b", r"\bthose\b", r"\binstead\b",
    r"\bhidden\b", r"\bwithout\b", r"\?\s*$",
]

WORD = re.compile(r"[a-zA-Z0-9']+")
ALPHA_WORD = re.compile(r"[a-z']+", re.I)
NUMBER = re.compile(r"\d[\d,\.]*")
UNIT = re.compile(
    r"\b(\d[\d,\.]*)\s*(years?|yrs?|cm|mm|m|km|g|kg|grams?|hours?|hrs?|"
    r"minutes?|mins?|seconds?|secs?|days?|weeks?|months?|decades?|centuries?|"
    r"percent|%|times?|x|tonnes?|tons?|feet|ft|miles?|mph|watts?|volts?|gb|tb|mb)\b",
    re.I,
)
TECH_TOKEN = re.compile(
    r"\b(?:i[A-Z][a-zA-Z0-9]+|[A-Z][a-z]+[A-Z][a-zA-Z0-9]*|"
    r"DNA|RNA|MRI|CPU|GPU|USB|AI|LED|LCD|OLED|NASA|ESA|CERN|GPS|UV|IR|CT|PET|"
    r"3D|4K|8K|HD|FPS|IQ|GDP|CEO|FBI|CIA|NATO|MIT|[A-Za-z]+\d+)\b"
)
CONCRETE_SUFFIX = re.compile(
    r"(?:phone|scope|meter|graph|chip|stone|bone|glass|wire|ship|craft|plane|"
    r"bot|ware|tube|pipe|beam|wall|proof|core|volt|watt|gram|byte)$",
    re.I,
)


def load_band(band_override=None):
    if band_override:
        parts = [float(x.strip()) for x in band_override.split(",")]
        if len(parts) == 2 and parts[0] < parts[1]:
            return parts[0], parts[1], "cli"
    if os.path.exists(DEFAULT_BAND_FILE):
        try:
            with open(DEFAULT_BAND_FILE, encoding="utf-8") as fh:
                d = json.load(fh)
            lo, hi = float(d["band_lo"]), float(d["band_hi"])
            if 0.0 <= lo < hi <= 1.0:
                return lo, hi, "calibrated"
        except Exception:  # noqa: BLE001
            pass
    return BAND_LO, BAND_HI, "prior"


def tokens(text):
    return [w.lower() for w in ALPHA_WORD.findall(text)]


def concreteness(text):
    """Information density per word across all domains."""
    words = tokens(text)
    if not words:
        return 0.0, {}, 0.0

    hits = {
        "concrete": 0,
        "abstract": 0,
        "vague": 0,
        "number": 0,
        "unit": 0,
        "superlative": 0,
        "tech_token": 0,
    }
    tech_matches = set() if text.isupper() else set(m.lower() for m in TECH_TOKEN.findall(text))
    for w in words:
        if w in CONCRETE or CONCRETE_SUFFIX.search(w):
            hits["concrete"] += 1
        elif w in tech_matches:
            hits["tech_token"] += 1
        elif w in ABSTRACT:
            hits["abstract"] += 1
        elif w in VAGUE:
            hits["vague"] += 1
        if w in SUPERLATIVE:
            hits["superlative"] += 1

    hits["number"] = len(NUMBER.findall(text))
    hits["unit"] = len(UNIT.findall(text))

    n = len(words)
    info = (
        hits["concrete"] * 1.0
        + hits["tech_token"] * 1.0
        + hits["number"] * 1.5
        + hits["unit"] * 1.0
    )
    abstraction = hits["abstract"] * 1.0 + hits["vague"] * 0.5 + hits["superlative"] * 0.5
    density = (info - abstraction) / n
    return round(density, 3), hits, density


def gap_present(text):
    return any(re.search(p, text, re.I) for p in GAP_MARKERS)


def judge(text, band_lo=BAND_LO, band_hi=BAND_HI, use_llm=False):
    c, hits, _raw = concreteness(text)
    gapped = gap_present(text)
    words = len(tokens(text))

    if c < band_lo:
        verdict = "TOO_VAGUE"
        correction = "add_concrete_detail"
        delta = round(band_lo - c, 3)
    elif c > band_hi:
        verdict = "TOO_CONCRETE"
        correction = "remove_detail"
        delta = round(c - band_hi, 3)
    else:
        verdict = "OPTIMAL"
        correction = "none"
        delta = 0.0

    notes = []
    if verdict == "OPTIMAL" and not gapped:
        notes.append(
            "in band but no gap marker: add one word that opens a question "
            "(only / still / yet / missing / why / how)"
        )
    if hits.get("superlative", 0) >= 2:
        notes.append(
            "superlative stacking: research says superlatives open a gap but "
            "supply no content — one is enough"
        )
    if hits.get("vague", 0) >= 2:
        notes.append(
            "unanchored pronouns (this/that/it): a gap needs an object to be "
            "missing FROM"
        )
    if words > 9:
        notes.append(f"{words} words: at 168 px, only the first 3-5 survive")

    llm_review = None
    if use_llm:
        sys.path.insert(0, HERE)
        import llm  # noqa: PLC0415
        if llm.has_any_provider():
            ans, _meta, _err = llm.complete_json(
                f'Title/Copy: "{text}"\n'
                "Rate curiosity gap strength (0.0-1.0) and specificity vs vagueness.\n"
                'Return JSON: {"gap_score": 0.0-1.0, "verdict": "OPTIMAL|TOO_VAGUE|TOO_CONCRETE", "tip": "..."}',
                system="You are a headline A/B test analyst grounded in Aubin Le Quere & Matias (2025). JSON only.",
                max_tokens=220,
                temperature=0.0,
            )
            if isinstance(ans, dict):
                llm_review = ans

    out = {
        "text": text,
        "concreteness": c,
        "verdict": verdict,
        "correction": correction,
        "distance_to_band": delta,
        "gap_present": gapped,
        "words": words,
        "signals": hits,
        "band": [band_lo, band_hi],
        "notes": notes,
    }
    if llm_review is not None:
        out["llm_review"] = llm_review
    return out


def cmd_calibrate(ingest_glob, out_path=DEFAULT_BAND_FILE):
    files = sorted(glob.glob(ingest_glob))
    winners, baseline = [], []
    for p in files:
        try:
            with open(p, encoding="utf-8") as fh:
                d = json.load(fh)
        except Exception:  # noqa: BLE001
            continue
        for v in d.get("videos", []):
            title = (v.get("title") or "").strip()
            out_x = v.get("outlier")
            if not title or out_x is None:
                continue
            c, _, _ = concreteness(title)
            if out_x >= 3.0:
                winners.append(c)
            else:
                baseline.append(c)

    if len(winners) < 10:
        print(f"error: only {len(winners)} >=3x titles found — need >=10 to calibrate band", file=sys.stderr)
        return 1

    winners.sort()
    p25 = winners[max(0, int(0.25 * len(winners)))]
    p75 = winners[min(len(winners) - 1, int(0.75 * len(winners)))]
    lo = round(max(0.03, min(p25, 0.12)), 3)
    hi = round(min(0.45, max(p75, 0.25)), 3)
    payload = {
        "calibrated_from": [os.path.basename(f) for f in files],
        "n_winners": len(winners),
        "n_baseline": len(baseline),
        "winner_iqr": [round(p25, 3), round(p75, 3)],
        "band_lo": lo,
        "band_hi": hi,
    }
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=1)
    print(f"calibrated curiosity band [{lo:.2f}, {hi:.2f}] from {len(winners)} >=3x winners -> {out_path}")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="universal curiosity optimum scorer")
    ap.add_argument("text", nargs="?", help="copy to score, or - to read stdin")
    ap.add_argument("--file", help="one line of copy per line")
    ap.add_argument("--band", default=None, help="override band lo,hi (e.g. 0.05,0.30)")
    ap.add_argument("--calibrate", default=None, help="ingest JSON glob to calibrate cohort band")
    ap.add_argument("--llm", action="store_true", help="include optional LLM curiosity-gap review")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    if args.calibrate:
        return cmd_calibrate(args.calibrate)

    band_lo, band_hi, band_src = load_band(args.band)

    lines = []
    if args.file:
        try:
            with open(args.file, encoding="utf-8") as fh:
                lines = [ln.strip() for ln in fh if ln.strip()]
        except OSError as exc:
            print(f"error: {exc}", file=sys.stderr)
            return 2
    elif args.text == "-":
        lines = [ln.strip() for ln in sys.stdin if ln.strip()]
    elif args.text:
        lines = [args.text]
    else:
        ap.print_help()
        return 2

    rows = [judge(ln, band_lo=band_lo, band_hi=band_hi, use_llm=args.llm) for ln in lines]

    if args.json:
        print(json.dumps({"band_source": band_src, "lines": rows}, indent=1))
    else:
        print()
        for r in rows:
            flag = {"OPTIMAL": "ok  ", "TOO_VAGUE": "LOW ", "TOO_CONCRETE": "HIGH"}[r["verdict"]]
            print(
                f"{flag} {r['concreteness']:.2f}  {r['verdict']:<12} {r['correction']:<20} "
                f"gap={'y' if r['gap_present'] else 'n'}  | {r['text'][:64]}"
            )
            if r["correction"] != "none":
                arrow = "add detail" if r["correction"] == "add_concrete_detail" else "remove detail"
                print(f"       distance to band {r['distance_to_band']:.2f} -> {arrow}")
            for note in r["notes"]:
                print(f"       ! {note}")
        print()
        print(f"band {band_lo:.2f}-{band_hi:.2f} ({band_src})")
        print()

    return 0 if all(r["verdict"] == "OPTIMAL" for r in rows) else 1


if __name__ == "__main__":
    sys.exit(main())
