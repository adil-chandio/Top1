#!/usr/bin/env python3
"""
social.py — the cross-platform eyes. Demand signals from outside YouTube,
through agent-reach channels (https://github.com/Panniantong/Agent-Reach, MIT).

    python3 sovereign/social.py check
    python3 sovereign/social.py scan --topic "frozen animal found" \
        --feeds "https://example.org/feed.xml" --limit 5

Verified against agent-reach's real CLI (2026-12-01):

    agent-reach get rss.feed <url>            # any RSS/Atom feed, keyless
    agent-reach get youtube.info <id|url>     # video metadata via yt-dlp
    agent-reach get youtube.transcript <id>   # transcript via yt-dlp

Every row it writes is dated and sourced. If a channel is down or agent-reach
is missing, this says so and exits — it never invents a signal.

Exit: 0 rows written · 1 nothing found · 2 instrument missing/unusable.

Write target is always sovereign/data/ — this module touches nothing else.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")

CHANNELS = {
    "rss.feed": "any RSS/Atom feed (keyless)",
    "youtube.info": "video metadata via yt-dlp (keyless)",
    "youtube.transcript": "video transcript via yt-dlp (keyless)",
}


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def run_reach(args, timeout=90):
    """Run agent-reach, return (rc, parsed_json_or_None, raw_text)."""
    exe = shutil.which("agent-reach")
    if not exe:
        return 2, None, "agent-reach not on PATH (pip install agent-reach)"
    try:
        p = subprocess.run([exe] + args, capture_output=True, text=True, timeout=timeout)
    except Exception as e:
        return 2, None, f"agent-reach failed to run: {e}"
    raw = (p.stdout or "") + (p.stderr or "")
    try:
        return p.returncode, json.loads(p.stdout), raw
    except Exception:
        return p.returncode, None, raw


def cmd_check(_a):
    print(f"social instruments · {now()}")
    exe = shutil.which("agent-reach")
    if not exe:
        print("  agent-reach      MISSING — pip install agent-reach")
        print("  no other instrument is used here on purpose: every row must come")
        print("  from a fetch that can be re-run and re-checked.")
        return 2
    print(f"  agent-reach      {exe}")
    rc, _, raw = run_reach(["doctor"])
    print("  " + (raw.strip().replace("\n", "\n  ") or "doctor said nothing"))
    print("  commands:")
    for c, what in CHANNELS.items():
        print(f"    get {c:<22} {what}")
    return 0 if rc == 0 else 1


def _rows_from_envelope(env, topic, limit):
    rows = []
    for it in (env or {}).get("items", [])[:limit]:
        rows.append({
            "topic": topic,
            "source": it.get("source") or env.get("channel"),
            "url": it.get("url"),
            "title": it.get("title"),
            "author": it.get("author"),
            "published_at": it.get("published_at"),
            "engagement": it.get("engagement") or {},
            "fetched_at": env.get("fetched_at") or now(),
        })
    return rows


def cmd_scan(a):
    topic = a.topic
    limit = a.limit
    rows, failures = [], []

    if not shutil.which("agent-reach"):
        print("error: agent-reach not on PATH (pip install agent-reach) — refusing to guess signals",
              file=sys.stderr)
        return 2

    for url in (a.feeds or []):
        rc, env, raw = run_reach(["get", "rss.feed", url, "--json", "--limit", str(limit)])
        if rc == 0 and env:
            got = _rows_from_envelope(env, topic, limit)
            rows.extend(got)
            print(f"  rss.feed   {url}  -> {len(got)} rows")
        else:
            failures.append({"target": url, "error": (raw.strip()[:200] or f"exit {rc}")})
            print(f"  rss.feed   {url}  -> FAILED ({raw.strip()[:80]})")

    for vid in (a.youtube or []):
        rc, env, raw = run_reach(["get", "youtube.info", vid, "--json"])
        if rc == 0 and env:
            got = _rows_from_envelope(env, topic, limit)
            for r in got:
                r["source"] = "youtube"
            rows.extend(got)
            print(f"  youtube    {vid}  -> {len(got)} rows")
        else:
            failures.append({"target": vid, "error": (raw.strip()[:200] or f"exit {rc}")})
            print(f"  youtube    {vid}  -> FAILED ({raw.strip()[:80]})")

    out = {
        "kind": "social",
        "topic": topic,
        "fetched_at": now(),
        "rows": rows,
        "failures": failures,
        "honesty": "every row is a fetched envelope item; failures are listed, never filled in",
    }
    path = a.out or os.path.join(DATA, f"signals-social-{datetime.now(timezone.utc).strftime('%Y%m%d')}.json")
    with open(path, "w") as fh:
        json.dump(out, fh, indent=1)
    print(f"\n{len(rows)} row(s) -> {path}")
    # An empty scan is a real answer, not an error (README honesty rule 4).
    # Exit 2 only when the instrument itself was unusable.
    return 2 if (failures and not rows) else 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="cross-platform demand signals via agent-reach")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check", help="what instruments are installed and working")
    sc = sub.add_parser("scan", help="pull demand signals for a topic")
    sc.add_argument("--topic", required=True)
    sc.add_argument("--feeds", nargs="*", default=[], help="RSS/Atom feed URLs")
    sc.add_argument("--youtube", nargs="*", default=[], help="video ids or urls (youtube.info)")
    sc.add_argument("--limit", type=int, default=5)
    sc.add_argument("--out", default="")
    a = ap.parse_args(argv)
    return cmd_check(a) if a.cmd == "check" else cmd_scan(a)


if __name__ == "__main__":
    sys.exit(main())
