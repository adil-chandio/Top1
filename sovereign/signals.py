#!/usr/bin/env python3
"""
signals.py — free YouTube-adjacent demand & hook signals (no API quota).

  1. rss       last 15 uploads of a channel via public Atom feed
  2. suggest   YouTube autocomplete demand expansion + intent classification
  3. skips     SponsorBlock crowd skip segments (identifies cuttable 0-15s hooks)
  4. comments  mine captured `.comments.json` for unanswered questions & topic requests

    python3 sovereign/signals.py rss --channel UCxxxxxxxx
    python3 sovereign/signals.py suggest --seed "frozen animal" --alphabet
    python3 sovereign/signals.py skips --video dQw4w9WgXcQ
    python3 sovereign/signals.py comments --glob "sovereign/data/captures/*.comments.json"

All live endpoints cache to sovereign/data/signals-cache/ and never fabricate data.
Exit: 0 ok · 1 partial (some inputs failed) · 2 bad input.
"""

import argparse
import glob
import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get("SOVEREIGN_SIGNALS_CACHE") or os.path.join(HERE, "data", "signals-cache")
UA = "Mozilla/5.0 (compatible; SOVEREIGN-signals/2.0)"
TIMEOUT = 20

RSS = "https://www.youtube.com/feeds/videos.xml?channel_id={cid}"
SUGGEST = ("https://suggestqueries.google.com/complete/search"
           "?client=youtube&ds=yt&hl=en&q={q}")
SPONSOR = ("https://sponsor.ajay.app/api/skipSegments/{prefix}"
           "?categories=%5B%22intro%22%2C%22filler%22%2C%22selfpromo%22"
           "%2C%22sponsor%22%2C%22interaction%22%2C%22preview%22%5D")

HOOK_WINDOW = 15.0

INTENT_BUCKETS = {
    "mechanism_how_why": re.compile(r"\b(how|why|works|mechanism|inside|explained)\b", re.I),
    "mystery_secret": re.compile(r"\b(secret|hidden|real|truth|actually|never|mystery|weird)\b", re.I),
    "comparison_vs": re.compile(r"\b(vs|versus|compared|difference|better|worse)\b", re.I),
    "discovery_news": re.compile(r"\b(found|discovered|202\d|new|revealed|unbelievable)\b", re.I),
}
QUESTION_PAT = re.compile(r"(\?|\b(why|how|what if|can you|someone explain|wait)\b)", re.I)
REQUEST_PAT = re.compile(r"\b(please make|do a video|next video|cover|part 2|explain)\b", re.I)
TIMESTAMP_PAT = re.compile(r"\b(\d{1,2}:\d{2})\b")


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def cache_path(name):
    os.makedirs(CACHE, exist_ok=True)
    return os.path.join(CACHE, re.sub(r"[^A-Za-z0-9._-]+", "_", name)[:120])


def get(url, cache_name, offline=False):
    """Return (bytes, meta). Cache is written on success, read on failure."""
    p = cache_path(cache_name)
    if offline:
        if os.path.exists(p):
            with open(p, "rb") as fh:
                return fh.read(), {"from": "cache"}
        return None, {"from": "none", "error": "offline, no cache"}
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            body = r.read()
        with open(p, "wb") as fh:
            fh.write(body)
        return body, {"from": "live"}
    except Exception as e:  # noqa: BLE001
        if os.path.exists(p):
            with open(p, "rb") as fh:
                return fh.read(), {"from": "cache", "error": type(e).__name__}
        return None, {"from": "none", "error": type(e).__name__}


# ---------------------------------------------------------------------- rss

def parse_rss(xml_bytes):
    ns = {"a": "http://www.w3.org/2005/Atom",
          "yt": "http://www.youtube.com/xml/schemas/2015",
          "media": "http://search.yahoo.com/mrss/"}
    root = ET.fromstring(xml_bytes)
    out = []
    for e in root.findall("a:entry", ns):
        vid = e.findtext("yt:videoId", default="", namespaces=ns)
        title = e.findtext("a:title", default="", namespaces=ns)
        pub = e.findtext("a:published", default="", namespaces=ns)
        stats = e.find("media:group/media:community/media:statistics", ns)
        views = int(stats.get("views", 0)) if stats is not None else None
        rating = e.find("media:group/media:starRating", ns)
        likes = int(rating.get("count", 0)) if rating is not None else None
        out.append({"video_id": vid, "title": title, "published": pub,
                    "views": views, "likes": likes})
    return out


def cmd_rss(a):
    results, failed = [], 0
    for cid in a.channel:
        body, meta = get(RSS.format(cid=cid), f"rss_{cid}", a.offline)
        if not body:
            failed += 1
            results.append({"channel_id": cid, "error": meta.get("error"), "uploads": []})
            continue
        try:
            ups = parse_rss(body)
        except Exception as e:  # noqa: BLE001
            failed += 1
            results.append({"channel_id": cid, "error": f"parse: {e}", "uploads": []})
            continue
        results.append({"channel_id": cid, "source": meta["from"],
                        "fetched_at": now(), "uploads": ups})
    payload = {"kind": "rss", "channels": results}
    emit(payload, a)
    return 1 if failed else 0


# ------------------------------------------------------------------ suggest

def parse_suggest(body):
    text = body.decode("utf-8", "replace").strip()
    if text.startswith("window.google"):
        start, end = text.find("("), text.rfind(")")
        text = text[start + 1:end]
    data = json.loads(text)
    terms = []
    for item in (data[1] if len(data) > 1 else []):
        terms.append(item[0] if isinstance(item, list) else str(item))
    return terms


def classify_suggest_intents(terms):
    buckets = {k: [] for k in INTENT_BUCKETS}
    buckets["general"] = []
    for t in terms:
        matched = False
        for k, pat in INTENT_BUCKETS.items():
            if pat.search(t):
                buckets[k].append(t)
                matched = True
        if not matched:
            buckets["general"].append(t)
    return {k: v for k, v in buckets.items() if v}


def cmd_suggest(a):
    seeds = [a.seed] if a.seed else []
    if a.alphabet:
        seeds += [f"{a.base or a.seed} {c}" for c in "abcdefghijklmnopqrstuvwxyz"]
        if a.seed:
            seeds.append(a.seed)
    if not seeds:
        print("error: give --seed (and optionally --alphabet to expand it)", file=sys.stderr)
        return 2

    rows, failed = [], 0
    for s in dict.fromkeys(seeds):
        body, meta = get(SUGGEST.format(q=urllib.parse.quote(s)), f"suggest_{s}", a.offline)
        if not body:
            failed += 1
            continue
        try:
            terms = parse_suggest(body)
        except Exception:  # noqa: BLE001
            failed += 1
            continue
        rows.append({"seed": s, "source": meta["from"], "terms": terms})

    all_terms = sorted(set(t for r in rows for t in r["terms"]))
    intents = classify_suggest_intents(all_terms)
    payload = {
        "kind": "suggest",
        "fetched_at": now(),
        "seeds": rows,
        "unique_terms": len(all_terms),
        "intents": intents,
        "terms": all_terms,
    }
    emit(payload, a)
    if not a.json:
        print(f"  {payload['unique_terms']} unique demand phrases from {len(rows)} seeds")
        for k, vals in intents.items():
            print(f"    [{k}] {len(vals)}: {', '.join(vals[:4])}")
    return 1 if failed else 0


# -------------------------------------------------------------------- skips

def sponsor_prefix(video_id):
    return hashlib.sha256(video_id.encode()).hexdigest()[:4]


def analyse_segments(segments, duration=None):
    intro = [s for s in segments if s.get("category") == "intro"]
    filler = [s for s in segments if s.get("category") == "filler"]
    promo = [s for s in segments if s.get("category") == "selfpromo"]
    sponsor = [s for s in segments if s.get("category") == "sponsor"]

    hook_cut = [s for s in intro + filler + promo + sponsor
                if s["segment"][0] < HOOK_WINDOW]
    first_cut = min((s["segment"][0] for s in intro + filler), default=None)
    total = sum(s["segment"][1] - s["segment"][0] for s in segments)
    return {
        "segments": len(segments),
        "intro_segments": len(intro),
        "filler_segments": len(filler),
        "promo_segments": len(promo),
        "sponsor_segments": len(sponsor),
        "hook_flagged": bool(hook_cut),
        "first_skippable_at_s": round(first_cut, 1) if first_cut is not None else None,
        "skippable_seconds": round(total, 1),
        "skippable_share": round(total / duration, 3) if duration else None,
    }


def cmd_skips(a):
    out, failed = [], 0
    for vid in a.video:
        body, meta = get(SPONSOR.format(prefix=sponsor_prefix(vid)),
                         f"sponsor_{vid}", a.offline)
        segs, duration = [], None
        if body:
            try:
                data = json.loads(body)
                blobs = data if isinstance(data, list) else [data]
                for b in blobs:
                    if b.get("videoID") != vid:
                        continue
                    for s in b.get("segments", []):
                        segs.append(s)
                        duration = duration or s.get("videoDuration") or None
            except Exception as e:  # noqa: BLE001
                failed += 1
                out.append({"video_id": vid, "error": f"parse: {e}"})
                continue
        else:
            failed += 1
        out.append({"video_id": vid, "source": meta.get("from"),
                    "has_data": bool(segs), **analyse_segments(segs, duration)})
    payload = {"kind": "skips", "fetched_at": now(), "hook_window_s": HOOK_WINDOW,
               "videos": out}
    emit(payload, a)
    if not a.json:
        flagged = [v for v in out if v.get("hook_flagged")]
        print(f"  {len(out)} videos · {len(flagged)} have the opening flagged skippable")
    return 1 if failed else 0


# ----------------------------------------------------------------- comments

def mine_comments_data(docs):
    """Extract top viewer questions, topic requests, and cited timestamps."""
    questions, requests, timestamps = [], [], []
    total_scanned = 0
    for doc in docs:
        vid = doc.get("video_id") or doc.get("id") or "?"
        for c in doc.get("comments") or []:
            txt = (c.get("text") or "").strip()
            if not txt:
                continue
            total_scanned += 1
            likes = int(c.get("likes") or 0)
            row = {"video_id": vid, "likes": likes, "text": txt[:200]}
            if REQUEST_PAT.search(txt):
                requests.append(row)
            elif QUESTION_PAT.search(txt):
                questions.append(row)
            ts = TIMESTAMP_PAT.findall(txt)
            if ts:
                timestamps.append({"video_id": vid, "timestamp": ts[0], "likes": likes, "text": txt[:140]})

    questions.sort(key=lambda r: -r["likes"])
    requests.sort(key=lambda r: -r["likes"])
    timestamps.sort(key=lambda r: -r["likes"])
    return {
        "comments_scanned": total_scanned,
        "question_count": len(questions),
        "request_count": len(requests),
        "top_questions": questions[:15],
        "top_requests": requests[:10],
        "cited_timestamps": timestamps[:10],
    }


def cmd_comments(a):
    files = []
    if a.input:
        files.extend(a.input)
    if a.glob:
        files.extend(sorted(glob.glob(a.glob)))
    files = sorted(dict.fromkeys(files))
    if not files:
        print("error: no comments files matched", file=sys.stderr)
        return 2
    docs = []
    for f in files:
        try:
            with open(f, encoding="utf-8") as fh:
                d = json.load(fh)
            if isinstance(d, dict):
                docs.append(d)
        except Exception:  # noqa: BLE001
            continue
    mined = mine_comments_data(docs)
    payload = {"kind": "comments_mined", "files": len(files), **mined}
    emit(payload, a)
    if not a.json:
        print(
            f"  mined {mined['comments_scanned']} comments across {len(files)} file(s): "
            f"{mined['question_count']} questions · {mined['request_count']} requests"
        )
        for q in mined["top_questions"][:5]:
            print(f"    [{q['likes']:>4}❤ {q['video_id']}] {q['text'][:84]}")
    return 0


# --------------------------------------------------------------------- emit

def emit(payload, a):
    text = json.dumps(payload, indent=1, ensure_ascii=False)
    if a.out:
        os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(text)
    if a.json:
        print(text)
    elif payload["kind"] == "rss":
        for ch in payload["channels"]:
            print(f"\n{ch['channel_id']}  ({ch.get('source', ch.get('error'))})")
            for u in ch["uploads"][:15]:
                v = f"{u['views']:,}" if u["views"] is not None else "—"
                print(f"  {u['published'][:10]}  {v:>12}  {u['title'][:60]}")


def main(argv=None):
    ap = argparse.ArgumentParser(description="free signals: rss, autocomplete, crowd skips, comments")
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--json", action="store_true")
    common.add_argument("--offline", action="store_true", help="cache only")
    common.add_argument("--out", default=None)
    sub = ap.add_subparsers(dest="cmd", required=True, parser_class=argparse.ArgumentParser)

    r = sub.add_parser("rss", parents=[common])
    r.add_argument("--channel", nargs="+", required=True, help="UC... ids")

    s = sub.add_parser("suggest", parents=[common])
    s.add_argument("--seed", default=None)
    s.add_argument("--alphabet", action="store_true", help="expand seed across a-z")
    s.add_argument("--base", default=None)

    k = sub.add_parser("skips", parents=[common])
    k.add_argument("--video", nargs="+", required=True)

    c = sub.add_parser("comments", parents=[common])
    c.add_argument("--input", nargs="*", default=[])
    c.add_argument("--glob", default="")

    a = ap.parse_args(argv)
    if a.offline and a.cmd != "comments" and not os.path.isdir(CACHE):
        print(f"error: no cache at {CACHE} to read offline", file=sys.stderr)
        return 2
    return {
        "rss": cmd_rss,
        "suggest": cmd_suggest,
        "skips": cmd_skips,
        "comments": cmd_comments,
    }[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
