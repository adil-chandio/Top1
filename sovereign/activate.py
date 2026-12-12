#!/usr/bin/env python3
"""
activate.py — on-demand entry point for SOVEREIGN.

Nothing runs on a timer. The agent executes when the owner invokes it, runs
available offline/live instruments (curiosity, novelty, clickmodel, social radar),
optionally dispatches GitHub Actions `sovereign-radar.yml` on the current branch,
writes `sovereign/out/<date>-<slug>.brief.json`, and stops.

    python3 sovereign/activate.py --niche extinct-life \
        --keywords "frozen animal found,ice age animal" \
        --question "what was the last thing this animal ate" \
        --format short [--run-social] [--dispatch]

Exit: 0 activated · 1 missing market data · 2 bad input.
"""

import argparse
import datetime as dt
import glob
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


def current_branch():
    try:
        r = subprocess.run(
            ["git", "rev-parse", "--abbrev-ref", "HEAD"],
            capture_output=True, text=True, timeout=10,
        )
        b = r.stdout.strip()
        return b if (r.returncode == 0 and b and b != "HEAD") else "main"
    except Exception:  # noqa: BLE001
        return "main"


def latest_ingest():
    if not os.path.isdir(DATA):
        return None
    files = sorted(f for f in os.listdir(DATA) if f.startswith("ingest-") and f.endswith(".json"))
    return os.path.join(DATA, files[-1]) if files else None


def latest_social():
    files = sorted(glob.glob(os.path.join(DATA, "signals-social-*.json")))
    return files[-1] if files else None


def dispatch(niche, keywords, ref=None):
    """Launch the CI job that can actually reach YouTube/external internet."""
    branch = ref or current_branch()
    cmd = [
        "gh", "workflow", "run", "sovereign-radar.yml",
        "--ref", branch,
        "-f", f"niche={niche}",
        "-f", f"keywords={keywords}",
    ]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    except Exception as exc:  # noqa: BLE001
        return False, f"could not dispatch: {exc}"
    if r.returncode != 0:
        return False, (r.stderr or r.stdout).strip()[:300]
    return True, f"dispatched sovereign-radar.yml on ref={branch}"


def local_report(niche, question, format_):
    """Run all available local instruments against local market & radar files."""
    findings = {}

    if question:
        p = subprocess.run(
            [sys.executable, os.path.join(HERE, "curiosity.py"), question, "--json"],
            capture_output=True, text=True,
        )
        if p.stdout.strip():
            try:
                cd = json.loads(p.stdout)
                findings["curiosity"] = (cd.get("lines") or [{}])[0]
            except json.JSONDecodeError:
                pass

    ing = latest_ingest()
    if ing:
        findings["available_instruments"] = [
            n for n in ("teardown.py", "recon_score.py", "novelty.py", "clickmodel.py")
            if os.path.exists(os.path.join(HERE, n))
        ]
        findings["data_file"] = os.path.relpath(ing, HERE)
        with open(ing, encoding="utf-8") as fh:
            payload = json.load(fh)
        vids = payload.get("videos", [])
        findings["videos_in_data"] = len(vids)
        findings["breakouts"] = [v["title"][:60] for v in vids if (v.get("outlier") or 0) >= 10][:5]

        if question:
            np_res = subprocess.run(
                [sys.executable, os.path.join(HERE, "novelty.py"),
                 "--corpus", ing, "--text", question, "--semantic", "tfidf", "--json"],
                capture_output=True, text=True,
            )
            if np_res.stdout.strip():
                try:
                    nd = json.loads(np_res.stdout)
                    row0 = (nd.get("results") or [nd])[0]
                    findings["novelty"] = {
                        "verdict": row0.get("verdict"),
                        "distance": row0.get("distance"),
                        "method": row0.get("method"),
                    }
                except json.JSONDecodeError:
                    pass
    else:
        findings["data_file"] = None

    soc = latest_social()
    if soc:
        try:
            with open(soc, encoding="utf-8") as fh:
                sd = json.load(fh)
            findings["social_radar"] = sd.get("summary")
        except Exception:  # noqa: BLE001
            pass

    return findings


def main(argv=None):
    ap = argparse.ArgumentParser(description="activate SOVEREIGN for one mission")
    ap.add_argument("--niche", required=True)
    ap.add_argument("--keywords", default="")
    ap.add_argument("--question", default="", help="the question the film must answer")
    ap.add_argument("--format", default="short", choices=["short", "long"])
    ap.add_argument("--run-social", action="store_true",
                    help="pull cross-platform radar (Bluesky, HN, Wikipedia, OpenAlex) before writing brief")
    ap.add_argument("--dispatch", action="store_true",
                    help="also launch the CI job that can reach YouTube API")
    args = ap.parse_args(argv)

    if not args.niche.strip():
        print("error: --niche is required", file=sys.stderr)
        return 2

    os.makedirs(MISSIONS, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)

    if args.run_social:
        topic = (args.keywords.split(",")[0].strip() if args.keywords else "") or args.niche
        subprocess.run(
            [sys.executable, os.path.join(HERE, "social.py"), "scan", "--topic", topic],
            capture_output=True, text=True, timeout=45,
        )

    now_utc = dt.datetime.now(dt.timezone.utc)
    today = now_utc.strftime("%Y-%m-%d")
    slug = slugify(args.niche + "-" + (args.question or "mission"))
    mission = {
        "activated_at": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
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
        print(
            f"    curiosity   {c['concreteness']:.2f} {c['verdict']} -> {c['correction']}  "
            f"gap={'y' if c['gap_present'] else 'n'}"
        )
    if findings.get("novelty"):
        nv = findings["novelty"]
        print(f"    novelty     {nv['verdict']} (d={nv['distance']}, {nv['method']})")
    if findings.get("social_radar"):
        sr = findings["social_radar"]
        print(
            f"    radar       {sr.get('row_count', 0)} hits across {sr.get('sources_hit')}  "
            f"wiki_30d={sr.get('wikipedia_30d_views', 0):,}"
        )
    if findings.get("data_file"):
        print(f"    market data {findings['data_file']} ({findings['videos_in_data']} videos)")
        for b in findings.get("breakouts") or []:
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
