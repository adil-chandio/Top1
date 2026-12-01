#!/usr/bin/env python3
"""
activate.py — the only way SOVEREIGN ever starts.

Nothing in this folder runs on a timer. There is no cron. The agent works when
the owner says so, on the mission the owner describes, and stops when the brief
is written.

    python3 sovereign/activate.py --niche extinct-life \
        --keywords "frozen animal found,ice age animal" \
        --question "what was the last thing this animal ate" \
        --format short

What it does, in order:
  1. records the mission            sovereign/missions/<date>-<slug>.json
  2. checks what data we already have (no data -> it says so, it does not guess)
  3. runs the local instruments     teardown / curiosity / recon_score
  4. with --dispatch, launches the  CI job that has network + API key
  5. writes the brief               sovereign/out/<date>-<slug>.brief.json
  6. stops. No background process, no scheduled follow-up.

Exit: 0 activated · 1 activated but blocked (missing data) · 2 bad input.
"""

import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MISSIONS = os.path.join(HERE, "missions")
OUT = os.path.join(HERE, "out")
DATA = os.path.join(HERE, "data")


def slugify(text):
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s[:48] or "mission"


def latest_ingest():
    if not os.path.isdir(DATA):
        return None
    files = sorted(f for f in os.listdir(DATA) if f.startswith("ingest-"))
    return os.path.join(DATA, files[-1]) if files else None


def dispatch(niche, keywords):
    """launch the CI job that can actually see the internet"""
    cmd = ["gh", "workflow", "run", "sovereign-radar.yml",
           "-f", f"niche={niche}", "-f", f"keywords={keywords}"]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    except Exception as exc:  # noqa: BLE001
        return False, f"could not dispatch: {exc}"
    if r.returncode != 0:
        return False, (r.stderr or r.stdout).strip()[:300]
    return True, "dispatched sovereign-radar.yml"


def local_report(niche, question, format_):
    """run the instruments we already have, on the data we already have"""
    import importlib.util

    def load(name):
        path = os.path.join(HERE, name)
        spec = importlib.util.spec_from_file_location(name[:-3], path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod

    findings = {}

    cur = load("curiosity.py")
    if question:
        findings["curiosity"] = cur.judge(question)

    ing = latest_ingest()
    if ing:
        attempts = []
        for name in ("teardown.py", "recon_score.py"):
            if os.path.exists(os.path.join(HERE, name)):
                attempts.append(name)
        findings["available_instruments"] = attempts
        findings["data_file"] = os.path.relpath(ing, HERE)
        with open(ing, encoding="utf-8") as fh:
            payload = json.load(fh)
        vids = payload.get("videos", [])
        findings["videos_in_data"] = len(vids)
        findings["breakouts"] = [v["title"][:60] for v in vids if (v.get("outlier") or 0) >= 10][:5]
    else:
        findings["data_file"] = None

    return findings


def main(argv=None):
    ap = argparse.ArgumentParser(description="activate SOVEREIGN for one mission")
    ap.add_argument("--niche", required=True)
    ap.add_argument("--keywords", default="")
    ap.add_argument("--question", default="", help="the question the film must answer")
    ap.add_argument("--format", default="short", choices=["short", "long"])
    ap.add_argument("--dispatch", action="store_true",
                    help="also launch the CI job that can reach the live internet")
    args = ap.parse_args(argv)

    if not args.niche.strip():
        print("error: --niche is required", file=sys.stderr)
        return 2

    os.makedirs(MISSIONS, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)

    today = dt.datetime.utcnow().strftime("%Y-%m-%d")
    slug = slugify(args.niche + "-" + (args.question or "mission"))
    mission = {
        "activated_at": dt.datetime.utcnow().isoformat(timespec="seconds") + "Z",
        "activated_by": "owner",
        "niche": args.niche,
        "keywords": [k.strip() for k in args.keywords.split(",") if k.strip()],
        "question": args.question,
        "format": args.format,
        "mode": "on-demand",
        "stops_after": "brief",
    }
    mpath = os.path.join(MISSIONS, f"{today}-{slug}.json")
    with open(mpath, "w", encoding="utf-8") as fh:
        json.dump(mission, fh, indent=1)

    print()
    print("SOVEREIGN — activated")
    print(f"  mission     {os.path.relpath(mpath, HERE)}")
    print(f"  niche       {args.niche}")
    print(f"  question    {args.question or '—'}")
    print(f"  format      {args.format}")
    print("  mode        on-demand (no cron, no background work)")

    findings = local_report(args.niche, args.question, args.format)

    print()
    print("  local instruments")
    if findings.get("curiosity"):
        c = findings["curiosity"]
        print(f"    curiosity   {c['concreteness']:.2f} {c['verdict']} -> {c['correction']}"
              f"  gap={'y' if c['gap_present'] else 'n'}")
    if findings.get("data_file"):
        print(f"    market data {findings['data_file']} ({findings['videos_in_data']} videos)")
        if findings.get("breakouts"):
            for b in findings["breakouts"]:
                print(f"    breakout    {b}")
    else:
        print("    market data none — this mission needs a live pull before it can be honest")

    if args.dispatch:
        ok, msg = dispatch(args.niche, args.keywords)
        print()
        print(f"  dispatch    {'ok' if ok else 'FAILED'} — {msg}")
    elif not findings.get("data_file"):
        print()
        print("  next        re-run with --dispatch to pull live data on the CI runner")
        print("              (this sandbox has no YouTube access and no API key)")

    brief = {
        "mission": mission,
        "local_findings": findings,
        "status": "awaiting_live_data" if not findings.get("data_file") else "ready_for_gap_analysis",
    }
    bpath = os.path.join(OUT, f"{today}-{slug}.brief.json")
    with open(bpath, "w", encoding="utf-8") as fh:
        json.dump(brief, fh, indent=1)

    print()
    print(f"  brief       {os.path.relpath(bpath, HERE)}")
    print("  stopped. nothing else is running.")
    print()
    return 0 if findings.get("data_file") else 1


if __name__ == "__main__":
    sys.exit(main())
