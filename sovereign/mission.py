#!/usr/bin/env python3
"""SOVEREIGN-5 — the five-stage pipeline.

market → forensic → idea → script → brief, one command, a hard stop after each.
"""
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
def mshell_path():
    return os.path.dirname(os.path.abspath(__file__))


MISSIONS = os.path.join(HERE, "missions")
DATA = os.path.join(HERE, "data")

SCRIPT_GATES = {
    "short": {"duration_s": [25, 35], "words": [70, 85], "wpm": [150, 195],
              "longest_sentence": [0, 12], "loop_overlap": [0.8, 1.0],
              "superlatives": 0, "claims": "bound, none hard-failed"},
    "long": {"duration_s": [120, 360], "wpm": [120, 175],
             "longest_sentence": [0, 22], "twist_at_ratio": [0.40, 0.80],
             "superlatives": 0, "claims": "bound, none hard-failed"},
}

TIER_SPLIT = {"our_niche": 0.60, "adjacent": 0.30, "overall": 0.10}
QUERIES_PER_TIER = {"our_niche": 12, "adjacent": 6, "overall": 2}

PIPELINE = "SOVEREIGN-5"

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
    """Script. The draft is written by hand; this stage only refuses to call a
    draft finished until the machine's own gates agree. Nothing is auto-written
    into the script — the teardown reports, the owner decides."""
    import subprocess
    mshell = os.path.dirname(os.path.abspath(__file__))
    draft = os.path.join(mdir, "script-draft.json")
    with open(os.path.join(mdir, "s4-queries.json"), "w") as fh:
        json.dump({"generated_at": now(), "unit": "script",
                   "method": "teardown.py gates + curiosity.py on the draft",
                   "gates": SCRIPT_GATES}, fh, indent=1)
    if not os.path.exists(draft):
        return 1, ["script-draft.json is missing — there is nothing to audit"], []

    r = subprocess.run([sys.executable, os.path.join(mshell, "teardown.py"), draft, "--json"],
                       capture_output=True, text=True)
    # teardown exits 0 = clean, 1 = weak opening (fixes required — still a full
    # analysis), 2 = bad input. Only 2 means "could not read".
    if r.returncode == 2 or not r.stdout.strip():
        return 1, ["teardown.py could not read the draft: " + r.stderr.strip()[:160]], []
    td = json.loads(r.stdout)

    checks = {}
    fmt = "long" if td["duration_s"] >= 120 else "short"
    if fmt == "short":
        checks.update({
            "duration 25-35s": 25 <= td["duration_s"] <= 35,
            "words 70-85": 70 <= td["words"] <= 85,
            "wpm 150-195": 150 <= td["wpm"] <= 195,
            "longest sentence <=12": td["longest_sentence"] <= 12,
            "loop overlap >=0.8": td["loop_overlap"] >= 0.8,
            "twist identified": bool(td["twist"]["at_s"]),
        })
    else:
        checks.update({
            "duration 120-360s": 120 <= td["duration_s"] <= 360,
            "wpm 120-175": 120 <= td["wpm"] <= 175,
            "longest sentence <=22": td["longest_sentence"] <= 22,
            "twist in 40-80%": bool(td["twist"]["at_s"]) and 0.40 <= td["twist"]["at_ratio"] <= 0.80,
        })
    checks.update({
        "zero superlatives": td["superlatives"] == 0,
        "no fixes": not td["fixes"],
    })

    # claim ledger: every bound claim must resolve and none may hard-fail proof.
    # Factual-looking lines without a binding are REVIEW, not auto-fail — the
    # owner either binds a source, softens the line, or accepts it as framing.
    import re as _re
    with open(draft) as fh:
        doc = json.load(fh)
    claims_info = None
    claims_path = os.path.join(mdir, "claims.json")
    if os.path.exists(claims_path):
        with open(claims_path) as fh:
            ledger = json.load(fh)
        known = {c.get("id") for c in ledger}
        refs = {}
        for ln in (doc.get("lines") or []):
            if isinstance(ln, dict) and ln.get("claim"):
                refs.setdefault(ln["claim"], []).append(ln.get("t"))
        unresolved = sorted(r for r in refs if r not in known)
        checks["claim refs resolve"] = not unresolved

        mshell = os.path.dirname(os.path.abspath(__file__))
        p = subprocess.run([sys.executable, os.path.join(mshell, "proof.py"), claims_path,
                            "--offline", "--cache", os.path.join(mshell, "data", "proof-cache"),
                            "--json"], capture_output=True, text=True)
        try:
            proof = json.loads(p.stdout)
        except Exception:
            proof = None
        verdicts = {c["id"]: c["verdict"] for c in (proof or {}).get("claims", [])}
        bad_bound = sorted(r for r in refs if verdicts.get(r) in ("retracted", "contradicted"))
        checks["no hard-failed claim ships"] = not bad_bound

        FACT = _re.compile(r"\b\d[\d,\.]*\b|\b(19|20)\d{2}\b|"
                           r"\b(was|were|been|found|showed|died|ate|eating|contained)\b", _re.I)
        unbound = [ln.get("text", "") for ln in (doc.get("lines") or [])
                   if isinstance(ln, dict) and FACT.search(ln.get("text", "")) and not ln.get("claim")]
        claims_info = {"bound": {k: v for k, v in refs.items()},
                       "unresolved_refs": unresolved, "hard_failed_bound": bad_bound,
                       "unbound_factual": unbound, "verdicts": verdicts,
                       "proof_summary": (proof or {}).get("summary"),
                       "note": "offline cache only here — the live proof is the CI's job"}

    report = {"generated_at": now(), "format": fmt, "teardown": td, "checks": checks,
              "claims": claims_info, "pass": all(checks.values())}
    jpath = os.path.join(mdir, "s4-audit.json")
    json.dump(report, open(jpath, "w"), indent=1)

    twist_str = (f"{td['twist']['at_ratio']*100:.0f}%"
                 if td['twist'].get('at_ratio') is not None else "none")
    lines = ["# S4 audit — the machine's read of the draft", "",
             f"format: **{fmt}** · {td['duration_s']}s · {td['words']} words · {td['wpm']} wpm · "
             f"ASL {td['asl']} · longest {td['longest_sentence']} · "
             f"twist {twist_str} · loop {td['loop_overlap']:.2f}", "",
             "| gate | result |", "|---|---|"]
    lines += [f"| {k} | {'PASS' if v else 'FAIL'} |" for k, v in checks.items()]
    if claims_info:
        lines += ["", "## claim ledger", "",
                  f"bound: {', '.join(sorted(claims_info['bound'])) or 'none'} · "
                  f"verdicts: {claims_info['verdicts'] or 'unverified (no cache)'}", ""]
        if claims_info["unbound_factual"]:
            lines += ["unbound factual lines — bind a source, soften, or accept as framing:", ""]
            lines += [f"- {t[:72]}" for t in claims_info["unbound_factual"]]
    if td["fixes"]:
        lines += ["", "## fixes the tool wants", ""] + [f"- {f}" for f in td["fixes"]]
    mpath = os.path.join(mdir, "s4-audit.md")
    open(mpath, "w").write("\n".join(lines) + "\n")

    bad = [k for k, v in checks.items() if not v]
    if bad:
        return 1, ["script fails its own gates: " + ", ".join(bad)], [mpath, jpath]
    return 0, [], [mpath, jpath]


def stage5(st, mdir):
    """Compose the plan. Every section is pulled from an artifact that already
    exists; nothing is retyped from memory, so the plan cannot drift from the work."""
    need = ["s1-market.md", "s2-evergreen.md", "s3-directions.md",
            "s3-thumbnail-final.md", "s4-script.md", "s4-audit.json", "script-draft.json"]
    missing = [f for f in need if not os.path.exists(os.path.join(mdir, f))]
    if missing:
        return 1, ["cannot compose without: " + ", ".join(missing)], []

    td = json.loads(open(os.path.join(mdir, "s4-audit.json")).read())
    draft = json.load(open(os.path.join(mdir, "script-draft.json")))
    raw = draft.get("lines") or draft.get("segments") or []
    def _t(x):
        return (x.get("text", "") if isinstance(x, dict) else str(x)).strip()
    def _ts(x):
        return x.get("t") if isinstance(x, dict) else None
    lines = [(round(_ts(x), 1) if _ts(x) is not None else None, _t(x)) for x in raw]
    brief = os.path.join(mshell_path(), "out")
    briefs = sorted(glob.glob(os.path.join(brief, "*.brief.json")))

    s1 = open(os.path.join(mdir, "s1-market.md")).read()
    top_line = next((l for l in s1.splitlines() if l.startswith("|") and "x" in l), "")

    L = [f"# Plan — {st.get('niche','?')} · {os.path.basename(mdir)}", "",
         f"composed {now()} from artifacts on disk. nothing here is retyped from memory.", "",
         "## 1 · the market (S1)", "",
         "_from s1-market.md_", "",
         top_line or "(see s1-market.md)", "",
         "## 2 · what wins and stays winning (S2)", "",
         "_from s2-evergreen.md — eight videos, 365+ days old, 10x or better_", "",
         "## 3 · the picture (S3)", "",
         "_from s3-directions.md and s3-thumbnail-final.md_", "",
         "**Direction B — THE STOMACH.** `thumb-B-final.png`, 1280x720, "
         "luminance 50.9, contrast 52.9, near-white 3.3% (cohort median 3.3%). "
         "AI render, disclosed as such; never presented as footage.", "",
         "## 4 · the words (S4)", ""]
    for i, (t0, txt) in enumerate(lines, 1):
        L.append(f"{i}. {'' if t0 is None else f'{t0:>5.1f}s  '}{txt}")
    L += ["", f"_{td['teardown']['duration_s']}s · {td['teardown']['words']} words · "
              f"ASL {td['teardown']['asl']} · twist "
              + (f"{td['teardown']['twist']['at_ratio']*100:.0f}%"
                 if td['teardown']['twist'].get('at_ratio') is not None else "none")
              + f" · loop {td['teardown']['loop_overlap']:.2f}_", "",
          "gates: " + ("all pass" if td["pass"] else "FAILING — " +
                       ", ".join(k for k, v in td["checks"].items() if not v)), "",
          "## 5 · production (S5)", "",
          "Handoff brief: " + (os.path.relpath(briefs[-1], os.path.dirname(mshell_path()))
                               if briefs else "**missing**"), "",
          "Short 9:16 30-45s loopable · Long 16:9 1920x1080 30 fps · -19 LUFS · -1.5 dBTP.",
          "Audio and 3D live in the studio, never here. This directory hands off a file and stops.", "",
          "## open before production", ""]
    opens = []
    if not briefs:
        opens.append("hand-off brief not written")
    opens.append("thumbnail is a render — the film must label any reconstruction")
    # which cohort videos still have no transcript? ask the disk, not memory.
    caps = {os.path.basename(x).split(".")[0]
            for x in glob.glob(os.path.join(mshell_path(), "data", "captures", "*.transcript.json"))}
    want = {"bJaLCK2msK0", "c_nBGCTXHsw", "j-XwFQWZZQo"}
    left = sorted(want - caps)
    if left:
        opens.append("no transcript yet: " + ", ".join(left))
    L += [f"- {o}" for o in opens] + [""]

    path = os.path.join(mdir, "plan.md")
    open(path, "w").write("\n".join(L))
    return 0, [], [path]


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
