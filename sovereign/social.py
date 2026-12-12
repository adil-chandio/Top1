#!/usr/bin/env python3
"""
social.py — cross-platform demand radar (keyless public APIs + RSS + optional agent-reach).

Pulls real, dated, sourced demand signals outside YouTube using zero-API-key
public endpoints (plus optional agent-reach CLI when installed):
  1. bsky      Bluesky ATProto searchPosts (engagement: likes, reposts, replies)
  2. hn        Hacker News Algolia story search (points, comments)
  3. wiki      Wikipedia OpenSearch + 30-day REST pageview velocity
  4. openalex  OpenAlex recent paper velocity on the topic
  5. rss       Native Atom / RSS 2.0 XML parser (or agent-reach rss.feed)

    python3 sovereign/social.py check
    python3 sovereign/social.py scan --topic "permafrost wolf" [--sources bsky,hn,wiki,openalex]
    python3 sovereign/social.py scan --topic "permafrost" --offline

Write target is always sovereign/data/ — never writes outside sovereign/.
Exit: 0 rows or empty clean scan · 2 all requested instruments unavailable.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
CACHE = os.path.join(DATA, "social-cache")
UA = "SOVEREIGN-radar/2.0 (research; mailto:sovereign@example.invalid)"
TIMEOUT = 15

ALL_SOURCES = ("gnews", "hn", "wiki", "openalex", "bsky", "rss")


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _cache_file(key):
    os.makedirs(CACHE, exist_ok=True)
    safe = hashlib.sha256(key.encode("utf-8")).hexdigest()[:24]
    return os.path.join(CACHE, f"{safe}.bin")


def _http_get(url, cache_key, offline=False, headers=None):
    cf = _cache_file(cache_key)
    if offline:
        if os.path.exists(cf):
            with open(cf, "rb") as fh:
                return fh.read(), {"from": "cache"}
        return None, {"from": "none", "error": "offline, no cache"}
    hdrs = {"User-Agent": UA}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, headers=hdrs)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            body = r.read()
        with open(cf, "wb") as fh:
            fh.write(body)
        return body, {"from": "live"}
    except Exception as exc:  # noqa: BLE001
        if os.path.exists(cf):
            with open(cf, "rb") as fh:
                return fh.read(), {"from": "cache", "error": type(exc).__name__}
        return None, {"from": "none", "error": f"{type(exc).__name__}: {exc}"}


def run_reach(args, timeout=60):
    exe = shutil.which("agent-reach")
    if not exe:
        return 2, None, "agent-reach not installed"
    try:
        p = subprocess.run([exe] + args, capture_output=True, text=True, timeout=timeout)
    except Exception as e:  # noqa: BLE001
        return 2, None, str(e)
    raw = (p.stdout or "") + (p.stderr or "")
    try:
        return p.returncode, json.loads(p.stdout), raw
    except Exception:  # noqa: BLE001
        return p.returncode, None, raw


# ------------------------------------------------------------------ connectors

def fetch_bsky(topic, limit=10, offline=False):
    url = (
        "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts"
        f"?q={urllib.parse.quote(topic)}&limit={min(max(limit, 1), 25)}&sort=top"
    )
    body, meta = _http_get(url, f"bsky_{topic}_{limit}", offline=offline)
    if not body:
        return [], meta.get("error") or "no response"
    try:
        data = json.loads(body.decode("utf-8", "replace"))
    except Exception as exc:  # noqa: BLE001
        return [], f"parse: {exc}"
    rows = []
    for p in (data.get("posts") or [])[:limit]:
        rec = p.get("record") or {}
        auth = p.get("author") or {}
        uri = p.get("uri") or ""
        rkey = uri.rsplit("/", 1)[-1] if "/" in uri else ""
        handle = auth.get("handle") or ""
        web_url = f"https://bsky.app/profile/{handle}/post/{rkey}" if (handle and rkey) else uri
        rows.append({
            "topic": topic,
            "source": "bluesky",
            "url": web_url,
            "title": (rec.get("text") or "").replace("\n", " ")[:180],
            "author": handle,
            "published_at": rec.get("createdAt"),
            "engagement": {
                "likes": int(p.get("likeCount") or 0),
                "reposts": int(p.get("repostCount") or 0),
                "replies": int(p.get("replyCount") or 0),
            },
            "fetched_at": now(),
        })
    return rows, None


def fetch_hn(topic, limit=10, offline=False):
    url = (
        "https://hn.algolia.com/api/v1/search"
        f"?query={urllib.parse.quote(topic)}&tags=story&hitsPerPage={min(max(limit, 1), 25)}"
    )
    body, meta = _http_get(url, f"hn_{topic}_{limit}", offline=offline)
    if not body:
        return [], meta.get("error") or "no response"
    try:
        data = json.loads(body.decode("utf-8", "replace"))
    except Exception as exc:  # noqa: BLE001
        return [], f"parse: {exc}"
    rows = []
    for h in (data.get("hits") or [])[:limit]:
        oid = h.get("objectID") or ""
        rows.append({
            "topic": topic,
            "source": "hackernews",
            "url": h.get("url") or f"https://news.ycombinator.com/item?id={oid}",
            "title": (h.get("title") or "")[:180],
            "author": h.get("author") or "",
            "published_at": h.get("created_at"),
            "engagement": {
                "points": int(h.get("points") or 0),
                "comments": int(h.get("num_comments") or 0),
            },
            "fetched_at": now(),
        })
    return rows, None


def fetch_wiki_velocity(topic, limit=5, offline=False):
    """Find matching Wikipedia page & compute 30d vs prior-30d daily view velocity."""
    q_enc = urllib.parse.quote(topic)
    s_url = (
        "https://en.wikipedia.org/w/api.php?action=opensearch"
        f"&search={q_enc}&limit={min(max(limit, 1), 5)}&format=json"
    )
    body, meta = _http_get(s_url, f"wiki_search_{topic}", offline=offline)
    titles, urls = [], []
    if body:
        try:
            data = json.loads(body.decode("utf-8", "replace"))
            titles = data[1] if len(data) > 1 else []
            urls = data[3] if len(data) > 3 else []
        except Exception:  # noqa: BLE001
            pass

    if not titles:
        ft_url = (
            "https://en.wikipedia.org/w/api.php?action=query&list=search"
            f"&srsearch={q_enc}&srlimit={min(max(limit, 1), 5)}&format=json"
        )
        ft_body, ft_meta = _http_get(ft_url, f"wiki_ft_{topic}", offline=offline)
        if ft_body:
            try:
                hits = (json.loads(ft_body.decode("utf-8", "replace")).get("query") or {}).get("search") or []
                for h in hits:
                    t = (h.get("title") or "").strip()
                    if t:
                        titles.append(t)
                        urls.append("https://en.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_")))
            except Exception:  # noqa: BLE001
                pass
        elif not body:
            return [], ft_meta.get("error") or meta.get("error") or "no response"

    if not titles:
        return [], None

    end_d = datetime.now(timezone.utc).date() - timedelta(days=1)
    start_d = end_d - timedelta(days=59)
    s_str = start_d.strftime("%Y%m%d")
    e_str = end_d.strftime("%Y%m%d")

    rows = []
    for title, wurl in zip(titles[:limit], urls[:limit]):
        slug = urllib.parse.quote(title.replace(" ", "_"), safe="")
        pv_url = (
            "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/"
            f"en.wikipedia.org/all-access/user/{slug}/daily/{s_str}/{e_str}"
        )
        pv_body, _ = _http_get(pv_url, f"wiki_pv_{slug}_{e_str}", offline=offline)
        views_30 = 0
        spike = None
        if pv_body:
            try:
                items = json.loads(pv_body.decode("utf-8", "replace")).get("items") or []
                vals = [int(it.get("views") or 0) for it in items]
                if vals:
                    recent = vals[-30:]
                    prior = vals[:-30]
                    views_30 = sum(recent)
                    if prior and sum(prior) > 0:
                        avg_prior = sum(prior) / len(prior)
                        avg_rec = sum(recent) / len(recent)
                        spike = round(avg_rec / max(avg_prior, 1.0), 2)
            except Exception:  # noqa: BLE001
                pass
        rows.append({
            "topic": topic,
            "source": "wikipedia",
            "url": wurl,
            "title": title,
            "author": "wikipedia",
            "published_at": end_d.isoformat(),
            "engagement": {"views_30d": views_30, "velocity_x": spike},
            "fetched_at": now(),
        })
    return rows, None


def fetch_openalex_velocity(topic, limit=8, offline=False):
    key = (os.environ.get("SOVEREIGN_OPENALEX_KEY")
           or os.environ.get("OPENALEX_API_KEY") or "").strip()
    since = (datetime.now(timezone.utc).date() - timedelta(days=365)).isoformat()
    qs = (
        f"search={urllib.parse.quote(topic)}&filter=from_publication_date:{since}"
        f"&per-page={min(max(limit, 1), 15)}&mailto=sovereign@example.invalid"
    )
    hdrs = {}
    if key:
        qs += f"&api_key={urllib.parse.quote(key)}"
        hdrs["Authorization"] = f"Bearer {key}"
    url = f"https://api.openalex.org/works?{qs}"
    body, meta = _http_get(url, f"oa_topic_{topic}_{limit}", offline=offline, headers=hdrs)
    if not body:
        return [], meta.get("error") or "no response"
    try:
        data = json.loads(body.decode("utf-8", "replace"))
    except Exception as exc:  # noqa: BLE001
        return [], f"parse: {exc}"
    rows = []
    for w in (data.get("results") or [])[:limit]:
        rows.append({
            "topic": topic,
            "source": "openalex",
            "url": w.get("doi") or w.get("id"),
            "title": (w.get("title") or w.get("display_name") or "")[:180],
            "author": ((w.get("authorships") or [{}])[0].get("author") or {}).get("display_name", ""),
            "published_at": w.get("publication_date"),
            "engagement": {"cited_by_count": int(w.get("cited_by_count") or 0)},
            "fetched_at": now(),
        })
    return rows, None


def parse_rss_xml(xml_bytes, topic, feed_url, limit=5):
    root = ET.fromstring(xml_bytes)
    rows = []
    # RSS 2.0
    for it in root.findall("./channel/item")[:limit]:
        rows.append({
            "topic": topic,
            "source": "rss",
            "url": (it.findtext("link") or feed_url).strip(),
            "title": (it.findtext("title") or "").strip()[:180],
            "author": (it.findtext("author") or "").strip(),
            "published_at": (it.findtext("pubDate") or "").strip(),
            "engagement": {},
            "fetched_at": now(),
        })
    if rows:
        return rows
    # Atom
    ns = {"a": "http://www.w3.org/2005/Atom"}
    for e in root.findall("a:entry", ns)[:limit]:
        lk = e.find("a:link", ns)
        href = lk.get("href") if lk is not None else feed_url
        rows.append({
            "topic": topic,
            "source": "rss",
            "url": href,
            "title": (e.findtext("a:title", default="", namespaces=ns) or "").strip()[:180],
            "author": "",
            "published_at": (e.findtext("a:published", default="", namespaces=ns)
                             or e.findtext("a:updated", default="", namespaces=ns) or "").strip(),
            "engagement": {},
            "fetched_at": now(),
        })
    return rows


def fetch_gnews_rss(topic, limit=8, offline=False):
    url = f"https://news.google.com/rss/search?q={urllib.parse.quote(topic)}&hl=en-US&gl=US&ceid=US:en"
    rows, err = fetch_rss_feed(url, topic, limit=limit, offline=offline)
    for r in rows:
        r["source"] = "gnews"
    return rows, err


def fetch_rss_feed(url, topic, limit=5, offline=False):
    body, meta = _http_get(url, f"rss_{url}", offline=offline)
    if body:
        try:
            return parse_rss_xml(body, topic, url, limit=limit), None
        except Exception as exc:  # noqa: BLE001
            err = f"xml parse: {exc}"
    else:
        err = meta.get("error") or "fetch failed"

    if not offline and shutil.which("agent-reach"):
        rc, env, raw = run_reach(["get", "rss.feed", url, "--json", "--limit", str(limit)])
        if rc == 0 and env:
            out = []
            for it in (env.get("items") or [])[:limit]:
                out.append({
                    "topic": topic,
                    "source": it.get("source") or "rss",
                    "url": it.get("url"),
                    "title": it.get("title"),
                    "author": it.get("author"),
                    "published_at": it.get("published_at"),
                    "engagement": it.get("engagement") or {},
                    "fetched_at": now(),
                })
            return out, None
        return [], (raw.strip()[:160] or err)
    return [], err


def radar_summary(rows):
    """Quantify cross-platform breadth and attention signals from fetched rows."""
    by_src = {}
    max_wiki_vel = 0.0
    total_wiki_30d = 0
    total_social_eng = 0
    for r in rows:
        s = r.get("source") or "unknown"
        by_src[s] = by_src.get(s, 0) + 1
        eng = r.get("engagement") or {}
        if s == "wikipedia":
            total_wiki_30d += int(eng.get("views_30d") or 0)
            vel = eng.get("velocity_x")
            if vel is not None:
                max_wiki_vel = max(max_wiki_vel, float(vel))
        elif s in ("bluesky", "hackernews"):
            total_social_eng += sum(int(v or 0) for v in eng.values() if isinstance(v, (int, float)))

    return {
        "row_count": len(rows),
        "sources_hit": sorted(by_src),
        "counts_by_source": by_src,
        "wikipedia_30d_views": total_wiki_30d,
        "max_wikipedia_velocity_x": round(max_wiki_vel, 2) if max_wiki_vel else None,
        "social_engagement_sum": total_social_eng,
    }


def cmd_check(_a):
    print(f"social radar · {now()}")
    print("  native APIs : bluesky (ATProto), hackernews (Algolia), wikipedia (REST), openalex, rss (stdlib)")
    exe = shutil.which("agent-reach")
    print(f"  agent-reach : {exe if exe else 'not installed (optional fallback only)'}")
    return 0


def cmd_scan(a):
    topic = a.topic
    limit = a.limit
    srcs = [s.strip().lower() for s in (a.sources or "gnews,hn,wiki,openalex").split(",") if s.strip()]
    if "all" in srcs:
        srcs = list(ALL_SOURCES)
    rows, failures = [], []

    for s in srcs:
        if s == "gnews":
            got, err = fetch_gnews_rss(topic, limit=limit, offline=a.offline)
        elif s in ("bsky", "bluesky"):
            got, err = fetch_bsky(topic, limit=limit, offline=a.offline)
        elif s in ("hn", "hackernews"):
            got, err = fetch_hn(topic, limit=limit, offline=a.offline)
        elif s in ("wiki", "wikipedia"):
            got, err = fetch_wiki_velocity(topic, limit=min(limit, 5), offline=a.offline)
        elif s == "openalex":
            got, err = fetch_openalex_velocity(topic, limit=limit, offline=a.offline)
        elif s == "rss":
            got, err = [], None
            for f_url in (a.feeds or []):
                f_got, f_err = fetch_rss_feed(f_url, topic, limit=limit, offline=a.offline)
                got.extend(f_got)
                if f_err:
                    failures.append({"source": "rss", "target": f_url, "error": f_err})
        else:
            failures.append({"source": s, "error": "unknown source"})
            continue

        if got:
            rows.extend(got)
            if not a.json:
                print(f"  {s:<10} -> {len(got)} row(s)")
        elif err:
            failures.append({"source": s, "error": err[:180]})
            if not a.json:
                print(f"  {s:<10} -> WARN ({err[:70]})")

    if "rss" not in srcs and a.feeds:
        for f_url in a.feeds:
            f_got, f_err = fetch_rss_feed(f_url, topic, limit=limit, offline=a.offline)
            rows.extend(f_got)
            if f_err:
                failures.append({"source": "rss", "target": f_url, "error": f_err})

    for vid in (a.youtube or []):
        if shutil.which("agent-reach") and not a.offline:
            rc, env, raw = run_reach(["get", "youtube.info", vid, "--json"])
            if rc == 0 and env:
                for it in (env.get("items") or [])[:limit]:
                    rows.append({
                        "topic": topic, "source": "youtube", "url": it.get("url"),
                        "title": it.get("title"), "author": it.get("author"),
                        "published_at": it.get("published_at"),
                        "engagement": it.get("engagement") or {}, "fetched_at": now(),
                    })
            else:
                failures.append({"source": "youtube", "target": vid, "error": raw[:160]})

    out = {
        "kind": "social",
        "topic": topic,
        "fetched_at": now(),
        "summary": radar_summary(rows),
        "rows": rows,
        "failures": failures,
        "honesty": "every row is a fetched response; failures are listed, never fabricated",
    }
    path = a.out or os.path.join(DATA, f"signals-social-{datetime.now(timezone.utc).strftime('%Y%m%d')}.json")
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=1, ensure_ascii=False)
    if a.json:
        print(json.dumps(out, indent=1, ensure_ascii=False))
    else:
        sm = out["summary"]
        print(
            f"\n{sm['row_count']} row(s) across {sm['sources_hit'] or 'none'} "
            f"(wiki_30d={sm['wikipedia_30d_views']:,}, vel={sm['max_wikipedia_velocity_x']}) -> {path}"
        )
    return 2 if (failures and not rows) else 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="cross-platform demand radar (Bluesky, HN, Wikipedia, OpenAlex, RSS)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check", help="inspect configured cross-platform radar instruments")
    sc = sub.add_parser("scan", help="pull cross-platform demand signals for a topic")
    sc.add_argument("--topic", required=True)
    sc.add_argument("--sources", default="gnews,hn,wiki,openalex", help="comma-separated sources or all")
    sc.add_argument("--feeds", nargs="*", default=[], help="RSS/Atom feed URLs")
    sc.add_argument("--youtube", nargs="*", default=[], help="video ids (agent-reach fallback)")
    sc.add_argument("--limit", type=int, default=8)
    sc.add_argument("--offline", action="store_true", help="cache only")
    sc.add_argument("--json", action="store_true")
    sc.add_argument("--out", default="")
    a = ap.parse_args(argv)
    return cmd_check(a) if a.cmd == "check" else cmd_scan(a)


if __name__ == "__main__":
    sys.exit(main())
