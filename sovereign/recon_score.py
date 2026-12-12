#!/usr/bin/env python3
"""
recon_score.py — MONARCH SOVEREIGN arbitrage scorer.

Scores a candidate as: proven idea x new format / clone risk, then runs six gates.
Zero dependencies (stdlib only) so it runs anywhere, including CI.

    python3 sovereign/recon_score.py candidates.json
    python3 sovereign/recon_score.py candidates.json --json
    python3 sovereign/recon_score.py candidates.json --explain

Exit codes: 0 = at least one LAUNCH, 1 = no launch (watch/kill only), 2 = input error.
"""

import argparse
import json
import math
import os
import sys

# ---------------------------------------------------------------- configuration

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_CALIBRATION = os.path.join(HERE, "data", "calibration.json")
NEWTON = 2.9  # baseline calibration constant, see DESIGN.md §2 anchors
NEWTON_MIN = 2.4
NEWTON_MAX = 3.4

DURABLE = {"curiosity", "recognition", "awe", "justice"}
DURABLE_WEIGHT = 1.25

TRIGGERS = [
    "cognitive_violation", "threat", "curiosity", "pattern_break",
    "loss_aversion", "identity_threat", "awe", "social_proof",
    "unfinished_action", "taboo_proximity", "recognition", "justice",
]

# one hit here and the candidate is dead, whatever it scores
VETOES = {"disgust_bait", "pest_filth", "fake_found_footage", "gore", "shock_for_shock"}

GATES = {
    "G1_demand": 500_000,      # baseline views
    "G2_channels": 6,          # channels already using the format
    "G2_age_days": 120,        # format age
    "G4_clone": 0.65,          # minimum distance
    "G5_truth": 0.80,          # claim confidence
    "G6_days": 5,              # production days
}

LAUNCH = 0.62
WATCH = 0.50


# ------------------------------------------------------------------- utilities

def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))


def lg(x, floor=1.0):
    """log10 that refuses to explode on missing or zero data."""
    return math.log10(max(float(x or 0), floor))


def pct(x, lo, hi):
    """Inclusive integer range check."""
    return lo <= x <= hi


# ---------------------------------------------------------------------- scores

def proof_score(c):
    """P — has someone else's money already validated the idea?"""
    return clamp(lg(c.get("baseline_views")) / 8.0)


def novelty_score(c):
    """N — is the format actually cheap in this niche, right now?"""
    age = c.get("format_age_days")
    chans = c.get("channels_using")
    top = c.get("format_top_views")
    age_c = clamp(1.0 - (float(age) / 180.0)) if age is not None else 0.0
    sat_c = clamp(1.0 - (float(chans) / 10.0)) if chans is not None else 0.0
    proof_c = clamp(lg(top) / 8.0) if top else 0.0
    return 0.40 * age_c + 0.40 * sat_c + 0.20 * proof_c


def psyche_score(c):
    """Y — weighted trigger intensity, durable four weighted above the rest."""
    triggers = c.get("triggers") or {}
    num = 0.0
    den = 0.0
    for name in TRIGGERS:
        w = DURABLE_WEIGHT if name in DURABLE else 1.0
        den += 5.0 * w
        num += clamp(float(triggers.get(name, 0) or 0), 0, 5) * w
    extra_den = 0.0
    for name in VETOES:
        if float(triggers.get(name, 0) or 0) > 0:
            extra_den += 5.0
    return clamp(num / den) if den else 0.0


def durability(c):
    """Share of the psyche weight sitting in the durable four (not fear/shock)."""
    t = c.get("triggers") or {}
    durable = sum(float(t.get(k, 0) or 0) for k in DURABLE)
    total = sum(float(t.get(k, 0) or 0) for k in TRIGGERS if k not in VETOES)
    return 1.0 if total <= 0 else durable / total


def effective_newton(cal_path=DEFAULT_CALIBRATION):
    """Read optional calibrated Newton multiplier, clamped safely to [2.4, 3.4]."""
    if cal_path and os.path.exists(cal_path):
        try:
            with open(cal_path, encoding="utf-8") as fh:
                d = json.load(fh)
            val = float(d.get("newton", NEWTON))
            return max(NEWTON_MIN, min(NEWTON_MAX, val))
        except Exception:  # noqa: BLE001
            pass
    return NEWTON


def arbitrage(c, newton=None):
    P = proof_score(c)
    N = novelty_score(c)
    Y = psyche_score(c)
    C = clamp(1.0 - float(c.get("clone_distance", 0) or 0))
    K = max(float(c.get("production_days", 5) or 5), 0.1)
    raw = (P ** 0.9) * (N ** 1.1) * Y / ((1.0 + C) * (1.0 + K / 5.0))
    k_new = effective_newton() if newton is None else max(NEWTON_MIN, min(NEWTON_MAX, float(newton)))
    return clamp(raw * k_new), {"P": P, "N": N, "Y": Y, "C": C, "K": K, "newton": k_new}


# ----------------------------------------------------------------------- gates

def run_gates(c, m):
    """Returns (list of {gate, ok, detail})."""
    t = c.get("triggers") or {}
    out = []

    bv = c.get("baseline_views") or 0
    out.append({"gate": "G1_demand", "ok": bv >= GATES["G1_demand"],
                "detail": f"{bv:,} baseline views (need {GATES['G1_demand']:,})"})

    ch = c.get("channels_using")
    age = c.get("format_age_days")
    nov_ok = (ch is not None and ch <= GATES["G2_channels"]) and \
             (age is not None and age <= GATES["G2_age_days"])
    out.append({"gate": "G2_novelty", "ok": nov_ok,
                "detail": f"{ch} channels, format {age} days "
                          f"(need <= {GATES['G2_channels']} and <= {GATES['G2_age_days']})"})

    hits = sorted(k for k in VETOES if float(t.get(k, 0) or 0) > 0)
    out.append({"gate": "G3_safety", "ok": not hits,
                "detail": "clean" if not hits else "VETO: " + ", ".join(hits)})

    cd = float(c.get("clone_distance", 0) or 0)
    out.append({"gate": "G4_clone", "ok": cd >= GATES["G4_clone"],
                "detail": f"distance {cd:.2f} (need >= {GATES['G4_clone']})"})

    cc = float(c.get("claim_confidence", 0) or 0)
    out.append({"gate": "G5_truth", "ok": cc >= GATES["G5_truth"],
                "detail": f"claim confidence {cc:.2f} (need >= {GATES['G5_truth']})"})

    days = float(c.get("production_days", 99) or 99)
    out.append({"gate": "G6_window", "ok": days <= GATES["G6_days"],
                "detail": f"{days:g} production days (need <= {GATES['G6_days']})"})

    return out


def verdict_for(a, gates):
    failed = [g["gate"] for g in gates if not g["ok"]]
    if failed:
        return "KILL", failed
    if a >= LAUNCH:
        return "LAUNCH", []
    if a >= WATCH:
        return "WATCH", []
    return "KILL", ["A_below_watch"]


def score_one(c, newton=None):
    a, parts = arbitrage(c, newton=newton)
    gates = run_gates(c, parts)
    verdict, blockers = verdict_for(a, gates)
    return {
        "id": c.get("id") or c.get("idea", "?")[:24],
        "idea": c.get("idea", ""),
        "format": c.get("format", ""),
        "arbitrage": round(a, 3),
        "verdict": verdict,
        "blockers": blockers,
        "durability": round(durability(c), 2),
        "parts": {k: round(v, 3) for k, v in parts.items()},
        "gates": gates,
    }


# ------------------------------------------------------------------------ main

def load(path):
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    cands = data.get("candidates") if isinstance(data, dict) else data
    if not isinstance(cands, list) or not cands:
        raise ValueError("expected a non-empty list, or {\"candidates\": [...]}")
    return cands


def main(argv=None):
    ap = argparse.ArgumentParser(description="MONARCH SOVEREIGN arbitrage scorer")
    ap.add_argument("path", help="candidates JSON")
    ap.add_argument("--calibration", default=DEFAULT_CALIBRATION, help="optional calibration JSON")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    ap.add_argument("--explain", action="store_true", help="show component scores")
    args = ap.parse_args(argv)

    try:
        cands = load(args.path)
    except Exception as exc:  # noqa: BLE001 - CLI boundary
        print(f"error: {exc}", file=sys.stderr)
        return 2

    k_new = effective_newton(args.calibration)
    rows = sorted((score_one(c, newton=k_new) for c in cands), key=lambda r: -r["arbitrage"])

    if args.json:
        print(json.dumps({"slate": rows}, indent=1))
    else:
        print()
        print(f"{'#':<3}{'ID':<26}{'A':>6}  {'VERDICT':<7} {'DUR':>4}  BLOCKER / FORMAT")
        print("-" * 92)
        for i, r in enumerate(rows, 1):
            blk = ",".join(r["blockers"]) if r["blockers"] else "-"
            print(f"{i:<3}{r['id'][:25]:<26}{r['arbitrage']:>6.3f}  "
                  f"{r['verdict']:<7} {r['durability']:>4.2f}  {blk} | {r['format'][:28]}")
            if args.explain:
                p = r["parts"]
                print(f"     P {p['P']:.2f}  N {p['N']:.2f}  Y {p['Y']:.2f}  "
                      f"C {p['C']:.2f}  K {p['K']:g}")
                for g in r["gates"]:
                    print(f"     {'ok ' if g['ok'] else 'FAIL'} {g['gate']:<11} {g['detail']}")
        launches = [r for r in rows if r["verdict"] == "LAUNCH"]
        print("-" * 92)
        print(f"{len(launches)} launch / {len(rows)} candidates"
              + ("  -> build the top LAUNCH" if launches else "  -> no gap this cycle"))
        print()

    return 0 if any(r["verdict"] == "LAUNCH" for r in rows) else 1


if __name__ == "__main__":
    sys.exit(main())
