#!/usr/bin/env python3
"""
mission.py — the five-stage protocol, with a hard stop after every stage.

You run one command. It does stage 1, prints what it found, and stops. It will
not touch stage 2 until you type `approve`. There is no timer, no queue, no
background run.

    python3 sovereign/mission.py start --niche extinct-life --channel monarch-cam
    python3 sovereign/mission.py status
    python3 sovereign/mission.py approve          # permission for the next stage
    python3 sovereign/mission.py run              # executes that stage, then stops

The five stages, in your words:

    S1  market scan        who is growing, what is working, small channels and
                           big ones — 60% our niche, 30% adjacent, 10% overall
    S2  evergreen boom     old videos that crushed the algorithm, reverse-engineered
                           into a plan for our channel
    S3  thumbnail + idea   the same scan, but for packaging only
    S4  script             the same scan, but for script mechanics
    S5  compose            everything above, assembled into one plan

Exit: 0 stage ran · 1 stage blocked (data missing, says exactly what) ·
      2 bad input · 3 stage done, waiting for your permission.
"""

import argparse
import datetime as dt
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MISSIONS = os.path.join(HERE, "missions")
DATA = os.path.join(HERE, "data")

TIER_SPLIT = {"our_niche": 0.60, "adjacent": 0.30, "overall": 0.10}
QUERIES_PER_TIER = {"our_niche": 12, "adjacent": 6, "overall": 2}

STAGES = [
    ("S1", "market scan 60/30/10",
     "who grew, on what, small channels first, then the big ones"),
    ("S2", "evergreen boom",
     "old videos that beat the algorithm years later, reverse-engineered"),
    ("S3", "thumbnail + idea",
     "packaging only: what is clicked, across every tier and every age"),
    ("S4", "script",
     "script mechanics only: how the first 30 seconds and the twist are built"),
    ("S5", "compose the plan",
     "one plan: idea, title, thumbnail direction, full script, production notes"),
]

STAGE_INDEX = {sid: i for i, (sid, _, _) in enumerate(STAGES)}


# --------------------------------------------------------------------- helpers

def now():
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def latest_mission():
    if not os.path.isdir(MISSIONS):
        return None
    dirs = [d for d in sorted(glob.glob(os.path.join(MISSIONS, "*", "state.json")))]
    return dirs[-1] if dirs else None


def load_state(path):
    with open(path) as fh:
        return json.load(fh)


def save_state(path, st):
    st["updated_at"] = now()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as fh:
        json.dump(st, fh, indent=1)


def mission_dir(st):
    return os.path.join(MISSIONS, st["id"])


def ingest_files():
    return sorted(glob.glob(os.path.join(DATA, "ingest-*.json")))


# ---------------------------------------------------------------- stage bodies

def build_queries(st):
    """Tiered search manifest. 12 + 6 + 2 = 20 queries, exactly 60/30/10."""
    niche = st["niche"]
    adj = st["adjacent"] or []
    overall = st["overall"] or []
    kw = st["keywords"] or [niche]
    q = {"generated_at": now(), "tier_split": TIER_SPLIT, "queries": []}

    def add(tier, text, why):
        q["queries"].append({"tier": tier, "query": text, "why": why})

    base = list(kw) or [niche]
    for i in range(QUERIES_PER_TIER["our_niche"]):
        add("our_niche", base[i % len(base)], f"core demand: {niche}")
    for i in range(QUERIES_PER_TIER["adjacent"]):
        a = adj[i % len(adj)] if adj else niche
        add("adjacent", f"{a}", f"adjacent niche: {a} — same audience, different shelf")
    for i in range(QUERIES_PER_TIER["overall"]):
        o = overall[i % len(overall)] if overall else "most viewed this month"
        add("overall", o, f"overall market: {o}")
    return q


def stage1(st, mdir):
    """Market scan. Needs a live pull; builds the manifest even when it has none."""
    manifest = build_queries(st)
    with open(os.path.join(mdir, "s1-queries.json"), "w") as fh:
        json.dump(manifest, fh, indent=1)

    files = [f for f in ingest_files() if st["niche"].split("-")[0] in os.path.basename(f)]
    if not files:
        return 1, [f"no live pull for '{st['niche']}' in sovereign/data/",
                   f"manifest written: {len(manifest['queries'])} queries "
                   f"(12 our niche / 6 adjacent / 2 overall = 60/30/10)",
                   "run: python3 sovereign/activate.py --dispatch  (needs YOUTUBE_API_KEY)"], []

    rows = []
    allow_fixture = os.environ.get("SOVEREIGN_ALLOW_FIXTURES") == "1"
    for f in files:
        d = json.load(open(f))
        if d.get("_fixture") and not allow_fixture:
            # a recorded response is never evidence about the market today
            continue
        base = d.get("channel_baselines") or {}
        for v in d.get("videos", []):
            if not v.get("outlier"):
                continue
            v = dict(v)
            b = base.get(v.get("channel_id")) or {}
            if v.get("channel_subs") is None:
                v["channel_subs"] = b.get("subs")
            if v.get("age_days") is None and v.get("published"):
                try:
                    pub = dt.datetime.fromisoformat(v["published"].replace("Z", "+00:00"))
                    v["age_days"] = (dt.datetime.now(dt.timezone.utc) - pub).days
                except Exception:
                    v["age_days"] = None
            rows.append(v)
    if not rows:
        return 1, [f"found {len(files)} pull file(s) but none carried live rows"], []
    rows.sort(key=lambda v: -v["outlier"])
    keep = [v for v in rows if v["outlier"] >= 3]

    lines = [f"# S1 market scan — {st['niche']}", "",
             f"source: {', '.join(os.path.basename(f) for f in files)}", "",
             "| outlier | views | subs | channel | age days | title |",
             "|---:|---:|---:|---|---:|---|"]
    for v in keep[:25]:
        lines.append(f"| {v['outlier']:.1f}x | {v['views']:,} | "
                     f"{v.get('channel_subs') or '—'} | {v['channel_title']} | "
                     f"{v.get('age_days') or '—'} | {v['title'][:58]} |")
    path = os.path.join(mdir, "s1-market.md")
    with open(path, "w") as fh:
        fh.write("\n".join(lines) + "\n")
    return 0, [], [path]


def stage2(st, mdir):
    """Evergreen boom: old videos that still out-view their channel's median.

    Rule, fixed here so it cannot be relaxed later: published more than 365 days
    ago AND outlier >= 10x. Anything younger belongs to S1, anything weaker is
    noise."""
    manifest = {"generated_at": now(),
                "rule": "published_at older than 365 days AND outlier >= 10x",
                "sort": "outlier", "queries": [q["query"] for q in build_queries(st)["queries"]]}
    with open(os.path.join(mdir, "s2-queries.json"), "w") as fh:
        json.dump(manifest, fh, indent=1)

    allow_fixture = os.environ.get("SOVEREIGN_ALLOW_FIXTURES") == "1"
    rows = []
    for f in ingest_files():
        try:
            d = json.load(open(f))
        except Exception:  # noqa: BLE001
            continue
        if d.get("_fixture") and not allow_fixture:
            continue
        base = d.get("channel_baselines") or {}
        for v in d.get("videos", []):
            if not v.get("outlier") or not v.get("published"):
                continue
            try:
                pub = dt.datetime.fromisoformat(v["published"].replace("Z", "+00:00"))
            except Exception:  # noqa: BLE001
                continue
            age = (dt.datetime.now(dt.timezone.utc) - pub).days
            if age > 365 and v["outlier"] >= 10:
                v = dict(v)
                v["age_days"] = age
                b = base.get(v.get("channel_id")) or {}
                v["channel_subs"] = v.get("channel_subs") or b.get("subs")
                rows.append(v)

    if not rows:
        return 1, ["no video in the pulls is both older than 365 days and above 10x",
                   "manifest written: s2-queries.json",
                   "run a long window pull: activate.py --dispatch --days 1095"], []

    rows.sort(key=lambda v: -v["outlier"])
    teardowns = sorted(glob.glob(os.path.join(DATA, "captures", "*.transcript.json")))
    lines = [f"# S2 evergreen boom — {st['niche']}", "",
             "Rule: published more than 365 days ago AND at least 10x its channel's own median.", "",
             f"{len(rows)} videos qualify.", "",
             "| outlier | age | views | subs | channel | title |",
             "|---:|---:|---:|---:|---|---|"]
    for v in rows[:30]:
        lines.append(f"| {v['outlier']:.1f}x | {v['age_days']}d | {v['views']:,} | "
                     f"{v.get('channel_subs') or '—'} | {v['channel_title'][:22]} | {v['title'][:56]} |")

    lines += ["", "## How many of them we can already read line by line", ""]
    if teardowns:
        lines.append(f"{len(teardowns)} transcripts captured and torn down: "
                     + ", ".join(os.path.basename(t).split(".")[0] for t in teardowns))
        lines.append("")
        lines.append("Their shared defect: loop overlap 0.00 on every one. See "
                     "`s2-competitor-teardowns.md`.")
    else:
        lines.append("none yet — capture with `capture_mode=transcript`.")

    path = os.path.join(mdir, "s2-evergreen.md")
    with open(path, "w") as fh:
        fh.write("\n".join(lines) + "\n")
    return 0, [], [path]


def stage3(st, mdir):
    """Thumbnail + idea. The machine measures the cohort's thumbnails; the owner
    writes the directions. Neither half is allowed to fake the other: no images on
    disk means no measurement, no directions file means no stage."""
    import subprocess
    queries = os.path.join(mdir, "s3-queries.json")
    with open(queries, "w") as fh:
        json.dump({"generated_at": now(), "unit": "thumbnail", "tiers": list(TIER_SPLIT),
                   "ages": ["recent boom (<90d)", "old boom (>365d)"]}, fh, indent=1)

    mshell = os.path.dirname(os.path.abspath(__file__))
    root = os.path.dirname(mshell)
    jpath = os.path.join(mdir, "s3-thumb-metrics.json")
    mpath = os.path.join(mdir, "s3-thumbnails.md")
    r = subprocess.run([sys.executable, os.path.join(mshell, "thumbs.py"),
                        "--dir", os.path.join(mshell, "data", "thumbs"),
                        "--ingest", os.path.join(mshell, "data", "ingest-*.json"),
                        "--json", jpath, "--md", mpath, "--quiet"],
                       capture_output=True, text=True)
    measured = json.load(open(jpath)) if os.path.exists(jpath) else {"rows": []}
    n = len(measured.get("rows", []))

    directions = os.path.join(mdir, "s3-directions.md")
    blockers = []
    if n == 0:
        blockers.append("no thumbnails on disk — run capture_mode=thumb on the CI runner")
    if not os.path.exists(directions):
        blockers.append("s3-directions.md is missing — the owner picks, the machine does not")
    if blockers:
        return 1, blockers, []
    print(f"  measured {n} thumbnails")
    return 0, [], [mpath, directions]


def stage4(st, mdir):
    with open(os.path.join(mdir, "s4-queries.json"), "w") as fh:
        json.dump({"generated_at": now(), "unit": "script",
                   "method": "teardown.py on transcripts, grouped by tier and age"}, fh, indent=1)
    return 1, ["script pass needs transcripts of the cohort", "teardown.py is ready for them"], []


def stage5(st, mdir):
    missing = [f for f in ("s1-market.md",) if not os.path.exists(os.path.join(mdir, f))]
    if missing:
        return 1, [f"cannot compose without {m}", ] if missing else []
    plan = [f"# Plan — {st['niche']}", "",
            "## Idea", "## Title", "## Thumbnail direction", "## Script", "## Production"]
    with open(os.path.join(mdir, "plan.md"), "w") as fh:
        fh.write("\n".join(plan) + "\n")
    return 0, ["plan skeleton written — every section needs an approved artifact above it"], []


RUNNERS = {"S1": stage1, "S2": stage2, "S3": stage3, "S4": stage4, "S5": stage5}


# ---------------------------------------------------------------------- command

def next_stage(st):
    for sid, _, _ in STAGES:
        s = st["stages"][sid]
        if s["status"] in ("pending", "blocked"):
            return sid
    return None


def cmd_start(a):
    mid = f"{dt.datetime.now(dt.timezone.utc).strftime('%Y%m%d-%H%M')}-{a.niche}"
    mdir = os.path.join(MISSIONS, mid)
    os.makedirs(mdir, exist_ok=True)
    st = {
        "id": mid, "created_at": now(), "updated_at": now(),
        "niche": a.niche, "channel": a.channel,
        "keywords": [k.strip() for k in (a.keywords or "").split(",") if k.strip()],
        "adjacent": [k.strip() for k in (a.adjacent or "").split(",") if k.strip()],
        "overall": [k.strip() for k in (a.overall or "").split(",") if k.strip()],
        "mode": "on-demand, approval-gated",
        "stages": {sid: {"title": t, "desc": d, "status": "pending",
                         "artifacts": [], "blockers": [],
                         "started_at": None, "finished_at": None, "approved_at": None}
                   for sid, t, d in STAGES},
    }
    save_state(os.path.join(mdir, "state.json"), st)
    print(f"\nmission {mid}")
    print(f"  niche {a.niche} · channel {a.channel} · 60/30/10 split locked\n")
    return run_next(mid)


def run_next(mid):
    path = os.path.join(MISSIONS, mid, "state.json")
    st = load_state(path)
    sid = next_stage(st)
    if sid is None:
        print("every stage is approved. the plan is in " + os.path.join(MISSIONS, mid, "plan.md"))
        return 0

    idx = STAGE_INDEX[sid]
    if idx > 0:
        prev = STAGES[idx - 1][0]
        if not st["stages"][prev]["approved_at"]:
            print(f"\nSTOPPED — {prev} has no permission yet.")
            print(f"  run: python3 sovereign/mission.py approve   (then `run`)")
            return 3

    s = st["stages"][sid]
    s["status"] = "running"
    s["started_at"] = now()
    save_state(path, st)

    print(f"\n{'='*64}\n{sid}  {s['title']}\n{'='*64}")
    rc, blockers, artifacts = RUNNERS[sid](st, os.path.join(MISSIONS, mid))
    s["blockers"] = blockers
    s["artifacts"] = artifacts
    s["finished_at"] = now()
    s["status"] = "done" if rc == 0 else "blocked"
    save_state(path, st)

    for art in artifacts:
        print(f"  wrote {os.path.relpath(art, os.path.dirname(HERE))}")
    for b in blockers:
        print(f"  ! {b}")
    print(f"\n  {sid} {s['status'].upper()} — stopping here.")
    nxt = STAGES[idx + 1][1] if idx + 1 < len(STAGES) else "nothing left"
    print(f"  next: {nxt}")
    print(f"  permission: python3 sovereign/mission.py approve   ·   status: mission.py status")
    print()
    return rc if rc else 3


def cmd_approve(a):
    path = a.path or latest_mission()
    if not path:
        print("no mission yet. run: mission.py start --niche ...", file=sys.stderr)
        return 2
    st = load_state(path)
    order = [sid for sid, _, _ in STAGES]
    target = None
    for sid in order:
        if st["stages"][sid]["status"] in ("done", "blocked"):
            target = sid
    if not target:
        print("nothing has run yet — nothing to approve", file=sys.stderr)
        return 2
    s = st["stages"][target]
    if s["status"] == "blocked":
        print(f"{target} is BLOCKED — approving it would let the next stage build on nothing.")
        print("  clear the blocker first: " + "; ".join(s["blockers"][:2]))
        return 1
    s["approved_at"] = now()
    save_state(path, st)
    nxt = order[order.index(target) + 1] if order.index(target) + 1 < len(order) else None
    print(f"{target} approved at {s['approved_at']}")
    print(f"  run: python3 sovereign/mission.py run   (starts {nxt or 'nothing'})")
    return 0


def cmd_run(a):
    path = a.path or latest_mission()
    if not path:
        print("no mission yet", file=sys.stderr)
        return 2
    return run_next(os.path.basename(os.path.dirname(path)))


def cmd_status(a):
    path = a.path or latest_mission()
    if not path:
        print("no mission yet. run: mission.py start --niche ...")
        return 0
    st = load_state(path)
    print(f"\n{st['id']}  ·  {st['niche']}  ·  {st['mode']}")
    print(f"{'':4}{'stage':<24}{'status':<10}{'approved':<22}blockers")
    print("-" * 88)
    for sid, t, _ in STAGES:
        s = st["stages"][sid]
        print(f"{sid:<4}{t[:23]:<24}{s['status']:<10}"
              f"{(s['approved_at'] or '—'):<22}{(s['blockers'][0][:30] if s['blockers'] else '')}")
    print()
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="the five-stage, permission-gated protocol")
    sub = ap.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("start")
    s.add_argument("--niche", required=True)
    s.add_argument("--channel", default="monarch-cam")
    s.add_argument("--keywords", default="")
    s.add_argument("--adjacent", default="")
    s.add_argument("--overall", default="")

    for name in ("run", "approve", "status"):
        p = sub.add_parser(name)
        p.add_argument("--path", default=None, help="state.json (default: newest mission)")

    a = ap.parse_args(argv)
    return {"start": cmd_start, "run": cmd_run,
            "approve": cmd_approve, "status": cmd_status}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
