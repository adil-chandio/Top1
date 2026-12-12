#!/usr/bin/env python3
"""
mission.py — SOVEREIGN-5, the permission-gated research pipeline.

One command runs the next unlocked stage and stops for your `approve`:

    python3 sovereign/mission.py start --niche extinct-life --channel monarch-cam --format short
    python3 sovereign/mission.py status
    python3 sovereign/mission.py doctor
    python3 sovereign/mission.py approve
    python3 sovereign/mission.py run

Stages:
    S1  market scan 60/30/10   format-aware outlier cohort (Shorts vs Long)
    S2  evergreen boom         old videos >365d with >=10x outlier + transcript audit
    S3  thumbnail + idea       cohort thumb measurement + optional LLM packaging ideas
    S4  script + proof         teardown gates + curiosity/novelty checks + proof ledger
    S5  compose the brief      dynamic plan.md + studio handoff out/<date>-<slug>.brief.json

Exit: 0 stage ran · 1 blocked · 2 bad input · 3 stage done, awaiting approval.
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


def mshell_path():
    return os.path.dirname(os.path.abspath(__file__))


MISSIONS = os.path.join(HERE, "missions")
DATA = os.path.join(HERE, "data")
OUT_DIR = os.path.join(HERE, "out")

SCRIPT_GATES = {
    "short": {
        "duration_s": [25, 35],
        "words": [70, 85],
        "wpm": [150, 195],
        "longest_sentence": [0, 12],
        "loop_overlap": [0.8, 1.0],
        "superlatives": 0,
        "claims": "bound, none hard-failed",
    },
    "long": {
        "duration_s": [120, 1200],
        "wpm": [120, 175],
        "longest_sentence": [0, 22],
        "twist_at_ratio": [0.40, 0.80],
        "superlatives": 0,
        "claims": "bound, none hard-failed",
    },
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


def now():
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def today_utc():
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")


def latest_mission():
    if not os.path.isdir(MISSIONS):
        return None
    dirs = [d for d in sorted(glob.glob(os.path.join(MISSIONS, "*", "state.json")))]
    return dirs[-1] if dirs else None


def load_state(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def save_state(path, st):
    st["updated_at"] = now()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(st, fh, indent=1)


def mission_dir(st):
    return os.path.join(MISSIONS, st["id"])


def ingest_files():
    return sorted(glob.glob(os.path.join(DATA, "ingest-*.json")))


def _slugify(text):
    s = re.sub(r"[^a-z0-9]+", "-", (text or "brief").lower()).strip("-")
    return s[:48] or "brief"


def _try_llm_json(prompt, system):
    sys.path.insert(0, HERE)
    import llm  # noqa: PLC0415
    if not llm.available():
        return None
    try:
        return llm.chat_json(prompt, system=system, temperature=0.3)
    except Exception:  # noqa: BLE001
        return None


def _video_outlier(v, fmt_hint=""):
    if fmt_hint == "short" and v.get("outlier_by_format"):
        return v["outlier_by_format"]
    if fmt_hint == "long" and v.get("outlier_by_format"):
        return v["outlier_by_format"]
    return v.get("outlier")


# ---------------------------------------------------------------- stage bodies

def build_queries(st, use_llm=False):
    """Tiered search manifest. 12 + 6 + 2 = 20 queries, 60/30/10."""
    niche = st["niche"]
    adj = st.get("adjacent") or []
    overall = st.get("overall") or []
    kw = st.get("keywords") or [niche]
    q = {"generated_at": now(), "tier_split": TIER_SPLIT, "queries": [], "source": "deterministic"}

    if use_llm:
        prompt = (
            f"YouTube niche: {niche}. Format: {st.get('format', 'both')}.\n"
            f"Seed keywords: {kw}. Adjacent niches: {adj}. Overall triggers: {overall}.\n"
            "Generate JSON with keys:\n"
            '  "our_niche": 12 distinct high-demand YouTube search queries,\n'
            '  "adjacent": 6 adjacent-shelf search queries,\n'
            '  "overall": 2 broad viral mechanism search queries.'
        )
        ans = _try_llm_json(prompt, "You are a YouTube outlier research strategist. JSON only.")
        if isinstance(ans, dict) and all(isinstance(ans.get(k), list) for k in ("our_niche", "adjacent", "overall")):
            for tier, count in QUERIES_PER_TIER.items():
                pool = [str(x).strip() for x in ans[tier] if str(x).strip()] or [niche]
                for i in range(count):
                    q["queries"].append({"tier": tier, "query": pool[i % len(pool)], "why": f"llm {tier}"})
            q["source"] = "llm"
            return q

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
    manifest = build_queries(st, use_llm=bool(st.get("use_llm")))
    qpath = os.path.join(mdir, "s1-queries.json")
    with open(qpath, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=1)

    niche_tok = st["niche"].split("-")[0]
    files = [f for f in ingest_files() if niche_tok in os.path.basename(f)] or ingest_files()
    if not files:
        return 1, [
            f"no live pull for '{st['niche']}' in sovereign/data/",
            f"manifest written: {len(manifest['queries'])} queries (12 our niche / 6 adjacent / 2 overall = 60/30/10)",
            "run: python3 sovereign/activate.py --dispatch  (needs YOUTUBE_API_KEY)",
        ], []

    rows = []
    allow_fixture = os.environ.get("SOVEREIGN_ALLOW_FIXTURES") == "1"
    fmt_filter = st.get("format", "")
    for f in files:
        with open(f, encoding="utf-8") as fh:
            d = json.load(fh)
        if d.get("_fixture") and not allow_fixture:
            continue
        base = d.get("channel_baselines") or {}
        for v in d.get("videos", []):
            out_score = _video_outlier(v, fmt_filter)
            if not out_score:
                continue
            v_fmt = v.get("format_bucket") or v.get("format")
            if fmt_filter in ("short", "long") and v_fmt and v_fmt != fmt_filter:
                continue
            v = dict(v)
            v["outlier"] = out_score
            v["format"] = v_fmt or "?"
            b = base.get(v.get("channel_id")) or {}
            if v.get("channel_subs") is None:
                v["channel_subs"] = b.get("subs")
            if v.get("age_days") is None and v.get("published"):
                try:
                    pub = dt.datetime.fromisoformat(v["published"].replace("Z", "+00:00"))
                    v["age_days"] = (dt.datetime.now(dt.timezone.utc) - pub).days
                except Exception:  # noqa: BLE001
                    v["age_days"] = None
            rows.append(v)

    if not rows:
        return 1, [f"found {len(files)} pull file(s) but none carried live rows"], []

    rows.sort(key=lambda v: -v["outlier"])
    keep = [v for v in rows if v["outlier"] >= 3]

    lines = [
        f"# S1 market scan — {st['niche']}",
        "",
        f"source: {', '.join(os.path.basename(f) for f in files)} · format filter: {fmt_filter or 'all'}",
        "",
        "| outlier | format | views | subs | channel | age days | title |",
        "|---:|---|---:|---:|---|---:|---|",
    ]
    for v in keep[:30]:
        lines.append(
            f"| {v['outlier']:.1f}x | {v.get('format') or '?'} | {v['views']:,} | "
            f"{v.get('channel_subs') or '—'} | {v['channel_title']} | "
            f"{v.get('age_days') or '—'} | {v['title'][:58]} |"
        )
    soc_files = sorted(glob.glob(os.path.join(DATA, "signals-social-*.json")))
    if soc_files:
        try:
            with open(soc_files[-1], encoding="utf-8") as fh:
                sd = json.load(fh)
            sm = sd.get("summary") or {}
            lines += [
                "",
                "## Cross-platform radar snapshot",
                "",
                f"topic: **{sd.get('topic', '?')}** · {sm.get('row_count', 0)} signals across "
                f"{', '.join(sm.get('sources_hit') or []) or 'none'} · "
                f"Wikipedia 30d views {sm.get('wikipedia_30d_views', 0):,} "
                f"(velocity {sm.get('max_wikipedia_velocity_x') or '—'}x)",
            ]
        except Exception:  # noqa: BLE001
            pass
    path = os.path.join(mdir, "s1-market.md")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    return 0, [], [path]


def stage2(st, mdir):
    manifest = {
        "generated_at": now(),
        "rule": "published_at older than 365 days AND outlier >= 10x",
        "sort": "outlier",
        "queries": [q["query"] for q in build_queries(st)["queries"]],
    }
    with open(os.path.join(mdir, "s2-queries.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=1)

    allow_fixture = os.environ.get("SOVEREIGN_ALLOW_FIXTURES") == "1"
    fmt_filter = st.get("format", "")
    rows = []
    for f in ingest_files():
        try:
            with open(f, encoding="utf-8") as fh:
                d = json.load(fh)
        except Exception:  # noqa: BLE001
            continue
        if d.get("_fixture") and not allow_fixture:
            continue
        base = d.get("channel_baselines") or {}
        for v in d.get("videos", []):
            out_score = _video_outlier(v, fmt_filter)
            if not out_score or not v.get("published"):
                continue
            v_fmt = v.get("format_bucket") or v.get("format")
            if fmt_filter in ("short", "long") and v_fmt and v_fmt != fmt_filter:
                continue
            try:
                pub = dt.datetime.fromisoformat(v["published"].replace("Z", "+00:00"))
            except Exception:  # noqa: BLE001
                continue
            age = (dt.datetime.now(dt.timezone.utc) - pub).days
            if age > 365 and out_score >= 10:
                v = dict(v)
                v["outlier"] = out_score
                v["format"] = v_fmt or "?"
                v["age_days"] = age
                b = base.get(v.get("channel_id")) or {}
                v["channel_subs"] = v.get("channel_subs") or b.get("subs")
                rows.append(v)

    if not rows:
        return 1, [
            "no video in the pulls is both older than 365 days and above 10x",
            "manifest written: s2-queries.json",
            "run a long window pull: activate.py --dispatch --days 1095",
        ], []

    rows.sort(key=lambda v: -v["outlier"])
    teardowns = sorted(glob.glob(os.path.join(DATA, "captures", "*.transcript.json")))
    td_rows = []
    for tp in teardowns:
        r = subprocess.run([sys.executable, os.path.join(HERE, "teardown.py"), tp, "--json"],
                           capture_output=True, text=True)
        if r.returncode in (0, 1) and r.stdout.strip():
            try:
                td_rows.append(json.loads(r.stdout))
            except json.JSONDecodeError:
                pass

    lines = [
        f"# S2 evergreen boom — {st['niche']}",
        "",
        "Rule: published more than 365 days ago AND at least 10x its channel's own median.",
        "",
        f"{len(rows)} videos qualify.",
        "",
        "| outlier | format | age | views | subs | channel | title |",
        "|---:|---|---:|---:|---:|---|---|",
    ]
    for v in rows[:30]:
        lines.append(
            f"| {v['outlier']:.1f}x | {v.get('format') or '?'} | {v['age_days']}d | "
            f"{v['views']:,} | {v.get('channel_subs') or '—'} | "
            f"{v['channel_title'][:22]} | {v['title'][:56]} |"
        )

    lines += ["", "## Captured transcripts & teardown patterns", ""]
    if teardowns:
        lines.append(
            f"{len(teardowns)} transcripts on disk: "
            + ", ".join(os.path.basename(t).split(".")[0] for t in teardowns)
        )
        if td_rows:
            avg_asl = round(sum(x.get("asl") or 0 for x in td_rows if x.get("asl")) / max(1, len(td_rows)), 2)
            lines.append(f"Average sentence length across parsed captures: {avg_asl} words.")
    else:
        lines.append("none yet — capture with `capture_mode=transcript`.")

    path = os.path.join(mdir, "s2-evergreen.md")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")

    artifacts = [path]
    if td_rows and st.get("use_llm"):
        briefs = [
            {"id": t.get("id"), "wpm": t.get("wpm"), "asl": t.get("asl"),
             "hook_0_5s": (t.get("hook") or {}).get("0_5s", "")[:180],
             "twist": (t.get("twist") or {}).get("line", "")}
            for t in td_rows[:8]
        ]
        ans = _try_llm_json(
            f"Analyze these competitor video transcripts:\n{json.dumps(briefs, indent=1)}\n\n"
            'Return JSON: {"patterns": [3 concise bullets], "missing_gaps": [2 bullets]}',
            "You are a forensic documentary script analyst. Cite only observable facts.",
        )
        if ans:
            wpath = os.path.join(mdir, "s2-winner-scripts.md")
            wlines = ["# S2 winner script patterns (LLM synthesis)", ""]
            for p in ans.get("patterns") or []:
                wlines.append(f"- {p}")
            wlines += ["", "## Gaps we can beat", ""]
            for g in ans.get("missing_gaps") or []:
                wlines.append(f"- {g}")
            with open(wpath, "w", encoding="utf-8") as fh:
                fh.write("\n".join(wlines) + "\n")
            artifacts.append(wpath)

    return 0, [], artifacts


def stage3(st, mdir):
    queries = os.path.join(mdir, "s3-queries.json")
    with open(queries, "w", encoding="utf-8") as fh:
        json.dump(
            {
                "generated_at": now(),
                "unit": "thumbnail",
                "tiers": list(TIER_SPLIT),
                "ages": ["recent boom (<90d)", "old boom (>365d)"],
            },
            fh,
            indent=1,
        )

    jpath = os.path.join(mdir, "s3-thumb-metrics.json")
    mpath = os.path.join(mdir, "s3-thumbnails.md")
    subprocess.run(
        [
            sys.executable,
            os.path.join(HERE, "thumbs.py"),
            "--dir", os.path.join(DATA, "thumbs"),
            "--ingest", os.path.join(DATA, "ingest-*.json"),
            "--json", jpath,
            "--md", mpath,
            "--quiet",
        ],
        capture_output=True,
        text=True,
    )
    measured = {"rows": []}
    if os.path.exists(jpath):
        with open(jpath, encoding="utf-8") as fh:
            measured = json.load(fh)
    n = len(measured.get("rows", []))

    ideas_md = os.path.join(mdir, "s3-ideas.md")
    if st.get("use_llm") and not os.path.exists(ideas_md):
        s1_path = os.path.join(mdir, "s1-market.md")
        s1_txt = ""
        if os.path.exists(s1_path):
            with open(s1_path, encoding="utf-8") as fh:
                s1_txt = fh.read()[:2500]
        ans = _try_llm_json(
            f"Niche: {st['niche']}. Format: {st.get('format', 'short')}.\n"
            f"Market winners:\n{s1_txt}\n\n"
            'Return JSON: {"ideas": [{"title": str, "angle": str, "thumb_concept": str, "thumb_word": str}]} (3 items).',
            "You are a documentary packaging director. Specific titles <=60 chars, 0 superlatives.",
        )
        if isinstance(ans, dict) and ans.get("ideas"):
            with open(os.path.join(mdir, "s3-ideas.json"), "w", encoding="utf-8") as fh:
                json.dump(ans, fh, indent=1)
            ilines = ["# S3 packaging ideas (LLM draft — owner selects)", ""]
            for idx, idea in enumerate(ans["ideas"], 1):
                ilines += [
                    f"## Idea {idx}: {idea.get('title', '')}",
                    f"- Angle: {idea.get('angle', '')}",
                    f"- Thumbnail: {idea.get('thumb_concept', '')} · Word: `{idea.get('thumb_word', '')}`",
                    "",
                ]
            with open(ideas_md, "w", encoding="utf-8") as fh:
                fh.write("\n".join(ilines))

    directions = os.path.join(mdir, "s3-directions.md")
    blockers = []
    if n == 0:
        blockers.append("no thumbnails on disk — run capture_mode=thumb on the CI runner")
    if not os.path.exists(directions):
        blockers.append("s3-directions.md is missing — the owner picks, the machine does not")
    if blockers:
        return 1, blockers, []
    print(f"  measured {n} thumbnails")
    cm_out = os.path.join(mdir, "s3-clickmodel.json")
    cm_res = subprocess.run(
        [
            sys.executable, os.path.join(HERE, "clickmodel.py"), "train",
            "--metrics", jpath,
            "--ingest", os.path.join(DATA, "ingest-*.json"),
            "--tune-lam",
            "--out", cm_out,
        ],
        capture_output=True, text=True,
    )
    arts = [mpath, directions]
    if cm_res.returncode == 0 and os.path.exists(cm_out):
        arts.append(cm_out)

    # Pre-flight mobile 168x94 audit for any candidate thumbnails inside mission dir
    cand_imgs = sorted(
        glob.glob(os.path.join(mdir, "thumb-*.png"))
        + glob.glob(os.path.join(mdir, "thumb-*.jpg"))
    )
    if cand_imgs:
        cand_json = os.path.join(mdir, "s3-candidate-thumbs.json")
        subprocess.run(
            [sys.executable, os.path.join(HERE, "thumbs.py"), "--check", *cand_imgs,
             "--json", cand_json, "--quiet"],
            capture_output=True, text=True,
        )
        if os.path.exists(cand_json):
            arts.append(cand_json)

    # Rank s3-ideas candidates against clickmodel + curiosity when both exist
    ideas_json = os.path.join(mdir, "s3-ideas.json")
    if os.path.exists(ideas_json) and os.path.exists(cm_out):
        with open(ideas_json, encoding="utf-8") as fh:
            ideas_doc = json.load(fh)
        titles = "|".join(
            str(x.get("title", "")).strip()
            for x in (ideas_doc.get("ideas") or [])
            if str(x.get("title", "")).strip()
        )
        if titles:
            rk_args = [
                sys.executable, os.path.join(HERE, "clickmodel.py"), "rank",
                "--model", cm_out, "--titles", titles, "--json",
            ]
            if cand_imgs:
                rk_args += ["--images", cand_imgs[0]]
            rk = subprocess.run(rk_args, capture_output=True, text=True)
            if rk.returncode == 0 and rk.stdout.strip():
                rk_path = os.path.join(mdir, "s3-packaging-rank.json")
                with open(rk_path, "w", encoding="utf-8") as fh:
                    fh.write(rk.stdout)
                arts.append(rk_path)

    if os.path.exists(ideas_md):
        arts.append(ideas_md)
    return 0, [], arts


def stage4(st, mdir):
    """Script gates + curiosity + novelty + claim ledger proof."""
    draft = os.path.join(mdir, "script-draft.json")
    with open(os.path.join(mdir, "s4-queries.json"), "w", encoding="utf-8") as fh:
        json.dump(
            {
                "generated_at": now(),
                "unit": "script",
                "method": "teardown.py gates + curiosity.py + novelty.py + proof.py",
                "gates": SCRIPT_GATES,
            },
            fh,
            indent=1,
        )

    if not os.path.exists(draft) and st.get("use_llm"):
        s3_dir = ""
        dp = os.path.join(mdir, "s3-directions.md")
        if os.path.exists(dp):
            with open(dp, encoding="utf-8") as fh:
                s3_dir = fh.read()[:1500]
        fmt_req = st.get("format") or "short"
        word_target = "72-82 words (28-32s)" if fmt_req == "short" else "320-450 words (150-220s)"
        ans = _try_llm_json(
            f"Write a {fmt_req} script draft for {st['niche']} ({word_target}).\n"
            f"Direction:\n{s3_dir}\n\n"
            "Rules: number in first 5s, 'you/your' by 15s, zero superlatives, loop final line back to line 0 (for short), "
            "corrective twist ('But ...'). Return JSON:\n"
            '{"id": str, "title": str, "duration_s": number, "lines": [{"t": number, "text": str}]}',
            "You are a precision science script writer. JSON only.",
        )
        if isinstance(ans, dict) and ans.get("lines"):
            with open(draft, "w", encoding="utf-8") as fh:
                json.dump(ans, fh, indent=1)

    if not os.path.exists(draft):
        return 1, ["script-draft.json is missing — there is nothing to audit"], []

    r = subprocess.run([sys.executable, os.path.join(HERE, "teardown.py"), draft, "--json"],
                       capture_output=True, text=True)
    if r.returncode == 2 or not r.stdout.strip():
        return 1, ["teardown.py could not read the draft: " + r.stderr.strip()[:160]], []
    td = json.loads(r.stdout)

    fmt_cfg = (st.get("format") or "").strip().lower()
    fmt = fmt_cfg if fmt_cfg in ("short", "long") else ("long" if td["duration_s"] >= 120 else "short")

    checks = {}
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
        lo_d, hi_d = SCRIPT_GATES["long"]["duration_s"]
        checks.update({
            f"duration {lo_d}-{hi_d}s": lo_d <= td["duration_s"] <= hi_d,
            "wpm 120-175": 120 <= td["wpm"] <= 175,
            "longest sentence <=22": td["longest_sentence"] <= 22,
            "twist in 40-80%": bool(td["twist"]["at_s"]) and 0.40 <= td["twist"]["at_ratio"] <= 0.80,
        })
    checks.update({
        "zero superlatives": td["superlatives"] == 0,
        "no fixes": not td["fixes"],
    })

    # Advisory curiosity, novelty & hooklab diagnostics
    title = td.get("title") or ""
    curiosity_band = None
    curiosity_score = None
    if title:
        cr = subprocess.run([sys.executable, os.path.join(HERE, "curiosity.py"), title, "--json"],
                            capture_output=True, text=True)
        if cr.returncode in (0, 1) and cr.stdout.strip():
            try:
                cd = json.loads(cr.stdout)
                ln0 = (cd.get("lines") or [{}])[0]
                curiosity_band = ln0.get("verdict")
                curiosity_score = ln0.get("concreteness")
            except json.JSONDecodeError:
                pass
        if not curiosity_band:
            for band in ("OPTIMAL", "TOO_CONCRETE", "TOO_VAGUE"):
                if band in cr.stdout:
                    curiosity_band = band
                    break

    novelty_verdict = None
    novelty_distance = None
    novelty_method = None
    corpus = sorted(glob.glob(os.path.join(DATA, "ingest-*.json")))
    if corpus and title:
        sem_mode = st.get("semantic") or os.environ.get("SOVEREIGN_SEMANTIC", "auto")
        nr = subprocess.run(
            [sys.executable, os.path.join(HERE, "novelty.py"),
             "--corpus", corpus[-1], "--text", title, "--semantic", sem_mode, "--json"],
            capture_output=True, text=True,
        )
        if nr.returncode in (0, 1) and nr.stdout.strip():
            try:
                nd = json.loads(nr.stdout)
                row0 = (nd.get("results") or [nd])[0]
                novelty_verdict = row0.get("verdict")
                novelty_distance = row0.get("distance")
                novelty_method = row0.get("method")
            except json.JSONDecodeError:
                pass

    hook_diag = None
    hook_0_5 = (td.get("hook") or {}).get("0_5s") or ""
    if hook_0_5:
        hr = subprocess.run(
            [sys.executable, os.path.join(HERE, "hooklab.py"), "score", hook_0_5],
            capture_output=True, text=True,
        )
        if hr.returncode == 0 and hr.stdout.strip():
            try:
                hook_diag = json.loads(hr.stdout)
            except json.JSONDecodeError:
                pass

    # Claim ledger verification
    with open(draft, encoding="utf-8") as fh:
        doc = json.load(fh)
    claims_info = None
    claims_path = os.path.join(mdir, "claims.json")
    if os.path.exists(claims_path):
        with open(claims_path, encoding="utf-8") as fh:
            ledger = json.load(fh)
        known = {c.get("id") for c in ledger}
        refs = {}
        for ln in (doc.get("lines") or []):
            if isinstance(ln, dict) and ln.get("claim"):
                refs.setdefault(ln["claim"], []).append(ln.get("t"))
        unresolved = sorted(r for r in refs if r not in known)
        checks["claim refs resolve"] = not unresolved

        cmd = [sys.executable, os.path.join(HERE, "proof.py"), claims_path,
               "--cache", os.path.join(DATA, "proof-cache"), "--json"]
        if os.environ.get("SOVEREIGN_LIVE_PROOF") != "1":
            cmd.append("--offline")
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
        try:
            proof = json.loads(p.stdout)
        except Exception:  # noqa: BLE001
            proof = None
        if proof:
            with open(os.path.join(mdir, "s4-proof.json"), "w", encoding="utf-8") as fh:
                json.dump(proof, fh, indent=1)
        verdicts = {c["id"]: c["verdict"] for c in (proof or {}).get("claims", [])}
        bad_bound = sorted(r for r in refs if verdicts.get(r) in ("retracted", "contradicted"))
        checks["no hard-failed claim ships"] = not bad_bound

        fact_pat = re.compile(
            r"\b\d[\d,\.]*\b|\b(19|20)\d{2}\b|\b(was|were|been|found|showed|died|ate|eating|contained)\b",
            re.I,
        )
        unbound = [
            ln.get("text", "")
            for ln in (doc.get("lines") or [])
            if isinstance(ln, dict) and fact_pat.search(ln.get("text", "")) and not ln.get("claim")
        ]
        claims_info = {
            "bound": {k: v for k, v in refs.items()},
            "unresolved_refs": unresolved,
            "hard_failed_bound": bad_bound,
            "unbound_factual": unbound,
            "verdicts": verdicts,
            "proof_summary": (proof or {}).get("summary"),
            "note": "offline cache unless SOVEREIGN_LIVE_PROOF=1",
        }

    report = {
        "generated_at": now(),
        "format": fmt,
        "teardown": td,
        "curiosity_band": curiosity_band,
        "curiosity_score": curiosity_score,
        "novelty_verdict": novelty_verdict,
        "novelty_distance": novelty_distance,
        "novelty_method": novelty_method,
        "hooklab": hook_diag,
        "checks": checks,
        "claims": claims_info,
        "pass": all(checks.values()),
    }
    jpath = os.path.join(mdir, "s4-audit.json")
    with open(jpath, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=1)

    twist_str = (
        f"{td['twist']['at_ratio']*100:.0f}%"
        if td["twist"].get("at_ratio") is not None
        else "none"
    )
    lines = [
        "# S4 audit — the machine's read of the draft",
        "",
        f"format: **{fmt}** · {td['duration_s']}s · {td['words']} words · {td['wpm']} wpm · "
        f"ASL {td['asl']} · longest {td['longest_sentence']} · "
        f"twist {twist_str} · loop {td['loop_overlap']:.2f}",
        "",
        "| gate | result |",
        "|---|---|",
    ]
    lines += [f"| {k} | {'PASS' if v else 'FAIL'} |" for k, v in checks.items()]
    if curiosity_band or novelty_verdict or hook_diag:
        parts = []
        if curiosity_band:
            parts.append(f"curiosity={curiosity_band}({curiosity_score})")
        if novelty_verdict:
            parts.append(f"novelty={novelty_verdict}(d={novelty_distance}, {novelty_method})")
        if hook_diag:
            parts.append(f"hook={hook_diag.get('curiosity')}({hook_diag.get('concreteness')})")
        lines += ["", "advisory: " + " · ".join(parts)]
    if claims_info:
        lines += [
            "",
            "## claim ledger",
            "",
            f"bound: {', '.join(sorted(claims_info['bound'])) or 'none'} · "
            f"verdicts: {claims_info['verdicts'] or 'unverified (no cache)'}",
            "",
        ]
        if claims_info["unbound_factual"]:
            lines += ["unbound factual lines — bind a source, soften, or accept as framing:", ""]
            lines += [f"- {t[:72]}" for t in claims_info["unbound_factual"]]
    if td["fixes"]:
        lines += ["", "## fixes the tool wants", ""] + [f"- {f}" for f in td["fixes"]]
    mpath = os.path.join(mdir, "s4-audit.md")
    with open(mpath, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")

    bad = [k for k, v in checks.items() if not v]
    if bad:
        return 1, ["script fails its own gates: " + ", ".join(bad)], [mpath, jpath]
    return 0, [], [mpath, jpath]


def _extract_s2_qualifying_count(s2_md):
    m = re.search(r"(\d+)\s+videos?\s+qualify", s2_md)
    if m:
        return f"{m.group(1)} videos >=365d & >=10x"
    return "see s2-evergreen.md"


def _extract_thumb_summary(mdir):
    tf = os.path.join(mdir, "s3-thumbnail-final.md")
    if os.path.exists(tf):
        with open(tf, encoding="utf-8") as fh:
            lines = [ln.strip() for ln in fh.read().splitlines() if ln.strip() and not ln.startswith("#")]
        if lines:
            return " ".join(lines[:3])[:260]
    tm = os.path.join(mdir, "s3-thumb-metrics.json")
    if os.path.exists(tm):
        with open(tm, encoding="utf-8") as fh:
            d = json.load(fh)
        rows = d.get("rows") or []
        return f"{len(rows)} cohort thumbnails measured; see s3-directions.md"
    return "see s3-directions.md"


def stage5(st, mdir):
    """Compose plan.md + studio handoff out/<date>-<slug>.brief.json dynamically."""
    need = ["s1-market.md", "s2-evergreen.md", "s3-directions.md",
            "s4-audit.json", "script-draft.json"]
    missing = [f for f in need if not os.path.exists(os.path.join(mdir, f))]
    if missing:
        return 1, ["cannot compose without: " + ", ".join(missing)], []

    with open(os.path.join(mdir, "script-draft.json"), encoding="utf-8") as fh:
        draft = json.load(fh)
    with open(os.path.join(mdir, "s4-audit.json"), encoding="utf-8") as fh:
        audit = json.load(fh)
    with open(os.path.join(mdir, "s1-market.md"), encoding="utf-8") as fh:
        s1_txt = fh.read()
    with open(os.path.join(mdir, "s2-evergreen.md"), encoding="utf-8") as fh:
        s2_txt = fh.read()

    raw = draft.get("lines") or draft.get("segments") or []
    lines = [
        (
            round(x["t"], 1) if isinstance(x, dict) and x.get("t") is not None else None,
            (x.get("text", "") if isinstance(x, dict) else str(x)).strip(),
        )
        for x in raw
    ]

    td = audit["teardown"]
    fmt = audit.get("format") or ("long" if td["duration_s"] >= 120 else "short")
    slug = _slugify(draft.get("id") or draft.get("title") or st.get("niche"))
    os.makedirs(OUT_DIR, exist_ok=True)
    brief_path = os.path.join(OUT_DIR, f"{today_utc()}-{slug}.brief.json")

    claims_info = audit.get("claims") or {}
    claims_section = None
    if claims_info:
        verdicts = claims_info.get("verdicts") or {}
        sup_n = sum(1 for v in verdicts.values() if v == "supported")
        tot_n = max(1, len(verdicts))
        claims_section = {
            "ledger": os.path.relpath(os.path.join(mdir, "claims.json"), os.path.dirname(HERE)),
            "verdicts": verdicts,
            "proof_summary": claims_info.get("proof_summary"),
            "claim_confidence": round(sup_n / tot_n, 2) if verdicts else 0.0,
        }

    brief_doc = {
        "brief_version": "2.0",
        "created_at": now(),
        "mission_id": os.path.basename(mdir),
        "for": {"channel": st.get("channel", "monarch-cam"), "niche": st.get("niche", "?")},
        "format": {
            "kind": fmt,
            "aspect": "9:16" if fmt == "short" else "16:9",
            "resolution": "1080x1920" if fmt == "short" else "1920x1080",
            "fps": 30,
            "target_seconds": round(td["duration_s"], 1),
            "loop": "frame 0 == final frame" if fmt == "short" else "none",
        },
        "title": draft.get("title") or td.get("title") or "",
        "script": {
            "draft_file": os.path.relpath(os.path.join(mdir, "script-draft.json"), os.path.dirname(HERE)),
            "words": td["words"],
            "wpm": td["wpm"],
            "asl": td["asl"],
            "twist_at_ratio": (td.get("twist") or {}).get("at_ratio"),
            "loop_overlap": td.get("loop_overlap"),
            "superlatives": td.get("superlatives"),
            "lines": [{"t": t0, "text": txt} for t0, txt in lines],
        },
        "gates_passed": [k for k, v in (audit.get("checks") or {}).items() if v],
        "gates_failed": [k for k, v in (audit.get("checks") or {}).items() if not v],
        "claims": claims_section,
        "claim_confidence": (claims_section or {}).get("claim_confidence"),
        "packaging": {
            "curiosity_band": audit.get("curiosity_band"),
            "curiosity_score": audit.get("curiosity_score"),
            "novelty_verdict": audit.get("novelty_verdict"),
            "novelty_distance": audit.get("novelty_distance"),
            "novelty_method": audit.get("novelty_method"),
            "hooklab": audit.get("hooklab"),
        },
        "not_in_scope": ["audio", "tts", "dsp", "3d code", "upload"],
        "handoff": "the studio reads this file; it never writes back",
    }
    with open(brief_path, "w", encoding="utf-8") as fh:
        json.dump(brief_doc, fh, indent=1)

    top_line = next((ln for ln in s1_txt.splitlines() if ln.startswith("|") and "x" in ln), "")
    thumb_summary = _extract_thumb_summary(mdir)
    twist_str = (
        f"{td['twist']['at_ratio']*100:.0f}%"
        if (td.get("twist") or {}).get("at_ratio") is not None
        else "none"
    )

    L = [
        f"# Plan — {st.get('niche', '?')} · {os.path.basename(mdir)}",
        "",
        f"composed {now()} from artifacts on disk. nothing here is retyped from memory.",
        "",
        "## 1 · the market (S1)",
        "",
        "_from s1-market.md_",
        "",
        top_line or "(see s1-market.md)",
        "",
        "## 2 · what wins and stays winning (S2)",
        "",
        f"_from s2-evergreen.md — {_extract_s2_qualifying_count(s2_txt)}_",
        "",
        "## 3 · the picture (S3)",
        "",
        "_from s3-directions.md_",
        "",
        thumb_summary,
        "",
        "## 4 · the words (S4)",
        "",
    ]
    for i, (t0, txt) in enumerate(lines, 1):
        L.append(f"{i}. {'' if t0 is None else f'{t0:>5.1f}s  '}{txt}")
    L += [
        "",
        f"_{td['duration_s']}s · {td['words']} words · ASL {td['asl']} · twist {twist_str} · loop {td['loop_overlap']:.2f}_",
        "",
        "gates: " + (
            "all pass"
            if audit["pass"]
            else "FAILING — " + ", ".join(k for k, v in audit["checks"].items() if not v)
        ),
        "",
        "## 5 · production (S5)",
        "",
        "Handoff brief: " + os.path.relpath(brief_path, os.path.dirname(HERE)),
        "",
        "Short 9:16 30-45s loopable · Long 16:9 1920x1080 30 fps · -19 LUFS · -1.5 dBTP.",
        "Audio and 3D live in the studio, never here. This directory hands off a file and stops.",
        "",
        "## open before production",
        "",
    ]

    opens = []
    caps = {
        os.path.basename(x).split(".")[0]
        for x in glob.glob(os.path.join(DATA, "captures", "*.transcript.json"))
    }
    evergreen_ids = set()
    for f in ingest_files():
        try:
            with open(f, encoding="utf-8") as fh:
                d = json.load(fh)
        except Exception:  # noqa: BLE001
            continue
        if d.get("_fixture"):
            continue
        for v in d.get("videos", []):
            vid = v.get("video_id") or v.get("id")
            if (v.get("outlier") or 0) >= 10 and vid:
                evergreen_ids.add(vid)
    uncaptured = sorted(evergreen_ids - caps)[:8]
    if uncaptured:
        opens.append(f"uncaptured >=10x cohort videos ({len(evergreen_ids - caps)} total): " + ", ".join(uncaptured))
    if not os.path.exists(os.path.join(mdir, "claims.json")):
        opens.append("no claims.json in mission directory — factual lines unverified by proof.py")
    if not opens:
        opens.append("none — brief and checks complete")
    L += [f"- {o}" for o in opens] + [""]

    path = os.path.join(mdir, "plan.md")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(L))
    return 0, [], [path, brief_path]


RUNNERS = {"S1": stage1, "S2": stage2, "S3": stage3, "S4": stage4, "S5": stage5}


# ---------------------------------------------------------------------- CLI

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
        "id": mid,
        "created_at": now(),
        "updated_at": now(),
        "niche": a.niche,
        "channel": a.channel,
        "format": a.format,
        "use_llm": bool(a.use_llm),
        "keywords": [k.strip() for k in (a.keywords or "").split(",") if k.strip()],
        "adjacent": [k.strip() for k in (a.adjacent or "").split(",") if k.strip()],
        "overall": [k.strip() for k in (a.overall or "").split(",") if k.strip()],
        "mode": "on-demand, approval-gated",
        "stages": {
            sid: {
                "title": t, "desc": d, "status": "pending",
                "artifacts": [], "blockers": [],
                "started_at": None, "finished_at": None, "approved_at": None,
            }
            for sid, t, d in STAGES
        },
    }
    save_state(os.path.join(mdir, "state.json"), st)
    print(f"\nmission {mid}")
    print(f"  niche {a.niche} · channel {a.channel} · format {a.format} · 60/30/10 split locked\n")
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
            print("  run: python3 sovereign/mission.py approve   (then `run`)")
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
    print("  permission: python3 sovereign/mission.py approve   ·   status: mission.py status\n")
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
    print(f"\n{st['id']}  ·  {st['niche']} ({st.get('format', 'auto')})  ·  {st['mode']}")
    print(f"{'':4}{'stage':<24}{'status':<10}{'approved':<22}blockers")
    print("-" * 88)
    for sid, t, _ in STAGES:
        s = st["stages"][sid]
        print(
            f"{sid:<4}{t[:23]:<24}{s['status']:<10}"
            f"{(s['approved_at'] or '—'):<22}{(s['blockers'][0][:30] if s['blockers'] else '')}"
        )
    print()
    return 0


def cmd_doctor(_a):
    print("\nSOVEREIGN DOCTOR — readiness & wired secrets\n")
    env_checks = [
        ("YOUTUBE_API_KEY", "market ingest"),
        ("GEMINI_API_KEY", "primary LLM + vision"),
        ("GROQ_API_KEY", "backup LLM + Whisper ASR"),
        ("OPENROUTER_API_KEY", "3rd fallback LLM"),
        ("SOVEREIGN_OPENALEX_KEY", "10x OpenAlex rate limit"),
        ("SOVEREIGN_BRIDGE_URL", "Apps Script / proxy transcript bridge"),
        ("SOVEREIGN_POT_URL", "bgutil PO-token server"),
    ]
    for key, desc in env_checks:
        on = bool((os.environ.get(key) or "").strip())
        print(f"  [{'ON ' if on else 'off'}] {key:<24} {desc}")
    br_file = os.path.join(HERE, "bridge", "bridge-url.txt")
    if os.path.exists(br_file):
        print(f"  [ON ] bridge/bridge-url.txt   checked-in bridge URL")
    ing = ingest_files()
    caps = glob.glob(os.path.join(DATA, "captures", "*.transcript.json"))
    print(f"\n  data: {len(ing)} ingest file(s) · {len(caps)} transcript(s)\n")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="the five-stage, permission-gated protocol")
    sub = ap.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("start")
    s.add_argument("--niche", required=True)
    s.add_argument("--channel", default="monarch-cam")
    s.add_argument("--format", choices=["short", "long", "both"], default="both")
    s.add_argument("--use-llm", action="store_true", help="enable LLM assistance when keys exist")
    s.add_argument("--keywords", default="")
    s.add_argument("--adjacent", default="")
    s.add_argument("--overall", default="")

    for name in ("run", "approve", "status"):
        p = sub.add_parser(name)
        p.add_argument("--path", default=None, help="state.json (default: newest mission)")

    sub.add_parser("doctor", help="check wired keys and local data")
    sub.add_parser("sync-memory", help="sync mission briefs & audits into SQLite memory")
    sub.add_parser("calibrate", help="run Brier & Newton calibration report from memory.py")
    bt = sub.add_parser("batch-teardown", help="batch teardown all captured competitor transcripts")
    bt.add_argument("--glob", default=os.path.join(DATA, "captures", "*.transcript.json"))
    bt.add_argument("--out", default=os.path.join(DATA, "batch-teardown.md"))

    rd = sub.add_parser("radar", help="cross-platform demand scan (Bluesky, HN, Wikipedia, OpenAlex)")
    rd.add_argument("--topic", required=True)
    rd.add_argument("--sources", default="bsky,hn,wiki,openalex")
    rd.add_argument("--offline", action="store_true")

    ey = sub.add_parser("eyes", help="audit video/frames visual cut pacing")
    ey.add_argument("--video", default="")
    ey.add_argument("--frames", nargs="*", default=None)

    ea = sub.add_parser("ears", help="audit audio loudness, dead-air & speech onset rate")
    ea.add_argument("--audio", required=True)

    a = ap.parse_args(argv)
    if a.cmd == "sync-memory":
        return subprocess.run([sys.executable, os.path.join(HERE, "memory.py"), "sync"]).returncode
    if a.cmd == "calibrate":
        return subprocess.run([sys.executable, os.path.join(HERE, "memory.py"), "calibrate"]).returncode
    if a.cmd == "batch-teardown":
        return subprocess.run(
            [sys.executable, os.path.join(HERE, "teardown.py"), "--batch", a.glob, "--out", a.out]
        ).returncode
    if a.cmd == "radar":
        cmd = [sys.executable, os.path.join(HERE, "social.py"), "scan", "--topic", a.topic, "--sources", a.sources]
        if a.offline:
            cmd.append("--offline")
        return subprocess.run(cmd).returncode
    if a.cmd == "eyes":
        cmd = [sys.executable, os.path.join(HERE, "eyes.py")]
        if a.video:
            cmd += ["--video", a.video]
        if a.frames:
            cmd += ["--frames", *a.frames]
        return subprocess.run(cmd).returncode
    if a.cmd == "ears":
        return subprocess.run([sys.executable, os.path.join(HERE, "ears.py"), "--audio", a.audio]).returncode
    return {
        "start": cmd_start,
        "run": cmd_run,
        "approve": cmd_approve,
        "status": cmd_status,
        "doctor": cmd_doctor,
    }[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
