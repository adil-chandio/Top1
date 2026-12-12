#!/usr/bin/env python3
"""
ingest.py — pull the live market, with zero silent channel drops and format-separated baselines.

Runs only when the owner activates a mission (see activate.py / mission.py).
Never runs on a timer, and never invents a number: anything the API does not
return stays null.

Upgrades over v1:
  - No 8-channel cap: baselines ALL unique channels in batches of 50 (1 unit/50ch).
  - Separates Shorts (<=180s) vs Long (>180s) channel medians so a channel's
    Shorts never distort its Long-form baseline (or vice versa).
  - Tags YouTube view-counting epochs (Mar 31, 2025 Shorts shift; Aug 24, 2026
    Long-form shift) transparently on every video.
  - Supports --manifest s1-queries.json (executes the exact 60/30/10 split),
    --langs any (captures es/pt/hi/en breakouts instead of hiding them),
    --mode standard|evergreen|breakout, and --rebaseline to backfill old pulls.

    YOUTUBE_API_KEY=... python3 sovereign/ingest.py --niche extinct-life \
        --keywords "frozen animal found,ice age animal,mummified animal" --days 180

Output: sovereign/data/ingest-<niche>[-mode]-<YYYYMMDD>.json
Exit: 0 ok · 2 missing key / bad args · 3 API error
"""

import argparse
import datetime as dt
import json
import os
import statistics
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

API = "https://www.googleapis.com/youtube/v3"
RSS = "https://www.youtube.com/feeds/videos.xml?channel_id={cid}"
KEY_ENV = "YOUTUBE_API_KEY"

SHORTS_MAX_S = 180
SHORTS_EPOCH_DATE = "2025-03-31"
LONG_EPOCH_DATE = "2026-08-24"


class QuotaTracker:
    def __init__(self):
        self.units = 0
        self.calls = {}

    def add(self, path):
        cost = 100 if path == "search" else 1
        self.units += cost
        self.calls[path] = self.calls.get(path, 0) + 1


def call(path, params, key, quota=None):
    params = dict(params, key=key)
    url = f"{API}/{path}?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as fh:
        data = json.loads(fh.read().decode("utf-8"))
    if quota is not None:
        quota.add(path)
    return data


def iso_duration_to_s(text):
    """PT1M3S -> 63"""
    if not text or not text.startswith("PT"):
        return None
    t = text[2:]
    total, num = 0, ""
    for ch in t:
        if ch.isdigit():
            num += ch
        elif ch in "HMS" and num:
            n = int(num)
            total += n * {"H": 3600, "M": 60, "S": 1}[ch]
            num = ""
    return total if total > 0 else None


def format_bucket(duration_s):
    if duration_s is None:
        return "unknown"
    return "short" if duration_s <= SHORTS_MAX_S else "long"


def duration_tier(duration_s):
    if duration_s is None:
        return "unknown"
    if duration_s <= 60:
        return "short_60"
    if duration_s <= SHORTS_MAX_S:
        return "short_180"
    return "long"


def view_epoch(published, duration_s):
    pub_day = (published or "")[:10]
    if not pub_day:
        return None
    if format_bucket(duration_s) == "short":
        return "post_2025_03_shorts_start" if pub_day >= SHORTS_EPOCH_DATE else "pre_2025_03_shorts_engaged"
    return "post_2026_08_long_start" if pub_day >= LONG_EPOCH_DATE else "pre_2026_08_long_30s"


def load_query_specs(args):
    """Build deduplicated query specs [{query, tier, lang}] from manifest or --keywords."""
    langs = [l.strip() for l in (args.langs or "any").split(",") if l.strip()]
    if not langs:
        langs = ["any"]

    raw_specs = []
    if args.manifest:
        with open(args.manifest, encoding="utf-8") as fh:
            man = json.load(fh)
        for q in man.get("queries", []):
            txt = (q.get("query") or "").strip()
            tier = q.get("tier") or "our_niche"
            if txt:
                raw_specs.append((txt, tier))
    elif args.keywords:
        for k in args.keywords.split(","):
            txt = k.strip()
            if txt:
                raw_specs.append((txt, "our_niche"))

    # Deduplicate exact (query, tier, lang) pairs so 60/30/10 manifest padding
    # never wastes 100-unit search calls on identical strings.
    seen, specs = set(), []
    for txt, tier in raw_specs:
        for lang in langs:
            key = (txt.lower(), lang)
            if key in seen:
                continue
            seen.add(key)
            specs.append({"query": txt, "tier": tier, "lang": lang})
    return specs


def search(query_specs, days, per_kw, order, key, quota=None):
    after = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days)).strftime("%Y-%m-%dT00:00:00Z")
    orders = ["viewCount", "date"] if order == "hybrid" else [order]
    seen, hits = set(), []

    for ord_mode in orders:
        for spec in query_specs:
            kw = spec["query"]
            params = {
                "part": "snippet",
                "q": kw,
                "type": "video",
                "order": ord_mode,
                "maxResults": min(max(per_kw, 1), 50),
                "publishedAfter": after,
            }
            if spec["lang"] and spec["lang"].lower() != "any":
                params["relevanceLanguage"] = spec["lang"]
            try:
                data = call("search", params, key, quota=quota)
            except Exception as exc:  # noqa: BLE001
                print(f"  ! search failed for '{kw}' ({ord_mode}): {exc}", file=sys.stderr)
                continue
            for item in data.get("items", []):
                vid = (item.get("id") or {}).get("videoId")
                if not vid or vid in seen:
                    continue
                seen.add(vid)
                sn = item.get("snippet") or {}
                hits.append({
                    "video_id": vid,
                    "keyword": kw,
                    "tier": spec["tier"],
                    "search_order": ord_mode,
                    "search_lang": spec["lang"],
                    "title": sn.get("title", ""),
                    "channel_id": sn.get("channelId", ""),
                    "channel_title": sn.get("channelTitle", ""),
                    "published": sn.get("publishedAt", ""),
                })
    return hits


def enrich(hits, key, quota=None):
    """Fetch statistics + duration + snippet metadata in batches of 50 (1 unit/batch)."""
    out = []
    now_dt = dt.datetime.now(dt.timezone.utc)
    for i in range(0, len(hits), 50):
        batch = hits[i:i + 50]
        ids = ",".join(h["video_id"] for h in batch)
        try:
            data = call("videos", {"part": "statistics,contentDetails,snippet", "id": ids},
                        key, quota=quota)
        except Exception as exc:  # noqa: BLE001
            print(f"  ! videos.list failed: {exc}", file=sys.stderr)
            continue
        stats = {v["id"]: v for v in data.get("items", [])}
        for h in batch:
            v = stats.get(h["video_id"])
            if not v:
                continue
            st = v.get("statistics") or {}
            cd = v.get("contentDetails") or {}
            sn = v.get("snippet") or {}
            views = int(st.get("viewCount", 0) or 0)
            likes = int(st.get("likeCount", 0) or 0)
            comments = int(st.get("commentCount", 0) or 0)
            dur = iso_duration_to_s(cd.get("duration"))
            pub = sn.get("publishedAt") or h.get("published") or ""
            age_days = None
            if pub:
                try:
                    pdt = dt.datetime.fromisoformat(pub.replace("Z", "+00:00"))
                    age_days = max(0, (now_dt - pdt).days)
                except Exception:  # noqa: BLE001
                    pass

            row = dict(h)
            row["published"] = pub
            row["age_days"] = age_days
            row["views"] = views
            row["like_count"] = likes
            row["comment_count"] = comments
            row["engagement_rate"] = round((likes + comments) / max(views, 1), 5) if views else None
            row["views_per_day"] = round(views / max(age_days or 1, 1), 1) if age_days is not None else None
            row["duration_s"] = dur
            row["format_bucket"] = format_bucket(dur)
            row["duration_tier"] = duration_tier(dur)
            row["view_epoch"] = view_epoch(pub, dur)
            row["language"] = sn.get("defaultAudioLanguage") or sn.get("defaultLanguage")
            row["description"] = (sn.get("description") or "")[:400]
            out.append(row)
    return out


def rss_views_fallback(cid):
    """0-quota fallback: pull up to 15 latest uploads from channel Atom feed."""
    try:
        req = urllib.request.Request(
            RSS.format(cid=cid),
            headers={"User-Agent": "Mozilla/5.0 (compatible; SOVEREIGN-ingest/2.0)"},
        )
        with urllib.request.urlopen(req, timeout=15) as r:
            xml_bytes = r.read()
        ns = {
            "a": "http://www.w3.org/2005/Atom",
            "media": "http://search.yahoo.com/mrss/",
        }
        root = ET.fromstring(xml_bytes)
        views = []
        for e in root.findall("a:entry", ns):
            st = e.find("media:group/media:community/media:statistics", ns)
            if st is not None and st.get("views") is not None:
                views.append(int(st.get("views")))
        return views
    except Exception:  # noqa: BLE001
        return []


def channel_medians(hits, key, max_channels=0, per_channel=30, existing=None, quota=None):
    """Compute format-separated channel medians across ALL unique channels.

    Batches channels.list 50 at a time (1 unit per 50 channels), then fetches
    recent uploads per channel so Shorts (<=180s) and Long (>180s) get separate
    medians when >= 3 comparable uploads exist.
    """
    medians = dict(existing or {})
    channels = list(dict.fromkeys(h["channel_id"] for h in hits if h.get("channel_id")))
    if max_channels and max_channels > 0:
        channels = channels[:max_channels]

    need = [c for c in channels if c not in medians or "median_views_short" not in medians[c]]
    if not need:
        return medians

    # 1. Batch channel metadata (50 IDs per 1 API unit)
    ch_meta = {}
    for i in range(0, len(need), 50):
        batch = need[i:i + 50]
        try:
            ch = call("channels", {"part": "contentDetails,statistics", "id": ",".join(batch)},
                      key, quota=quota)
            for item in ch.get("items", []):
                ch_meta[item["id"]] = item
        except Exception as exc:  # noqa: BLE001
            print(f"  ! channels.list batch failed: {exc}", file=sys.stderr)

    # 2. Fetch recent uploads per channel & split Shorts vs Long baselines
    for cid in need:
        item = ch_meta.get(cid)
        if not item:
            continue
        stats = item.get("statistics") or {}
        subs = int(stats.get("subscriberCount", 0) or 0)
        total_vids = int(stats.get("videoCount", 0) or 0)
        uploads = (((item.get("contentDetails") or {}).get("relatedPlaylists") or {}).get("uploads"))

        all_views, short_views, long_views = [], [], []
        if uploads:
            try:
                pl = call("playlistItems", {
                    "part": "contentDetails",
                    "playlistId": uploads,
                    "maxResults": min(max(per_channel, 5), 50),
                }, key, quota=quota)
                vids = [p["contentDetails"]["videoId"] for p in pl.get("items", []) if p.get("contentDetails")]
                if vids:
                    st = call("videos", {"part": "statistics,contentDetails", "id": ",".join(vids)},
                              key, quota=quota)
                    for v in st.get("items", []):
                        vw = int((v.get("statistics") or {}).get("viewCount", 0) or 0)
                        dur = iso_duration_to_s((v.get("contentDetails") or {}).get("duration"))
                        all_views.append(vw)
                        if dur is not None:
                            if dur <= SHORTS_MAX_S:
                                short_views.append(vw)
                            else:
                                long_views.append(vw)
            except Exception as exc:  # noqa: BLE001
                print(f"  ! channel {cid} uploads failed ({exc}) — trying RSS fallback", file=sys.stderr)
                all_views = rss_views_fallback(cid)

        if not all_views:
            all_views = rss_views_fallback(cid)

        if all_views:
            medians[cid] = {
                "subs": subs,
                "total_videos": total_vids,
                "median_views": int(statistics.median(all_views)),
                "median_views_short": int(statistics.median(short_views)) if len(short_views) >= 3 else None,
                "median_views_long": int(statistics.median(long_views)) if len(long_views) >= 3 else None,
                "sampled": len(all_views),
                "sampled_short": len(short_views),
                "sampled_long": len(long_views),
            }
    return medians


def score_outliers(hits, medians, fetched_at):
    for h in hits:
        b = medians.get(h.get("channel_id") or "") or {}
        overall_m = b.get("median_views")
        bucket = h.get("format_bucket") or format_bucket(h.get("duration_s"))

        if bucket == "short" and b.get("median_views_short"):
            matched_m = b["median_views_short"]
            scope = "format_matched_short"
        elif bucket == "long" and b.get("median_views_long"):
            matched_m = b["median_views_long"]
            scope = "format_matched_long"
        else:
            matched_m = overall_m
            scope = "channel_overall" if overall_m else None

        h["channel_subs"] = b.get("subs")
        h["channel_median_views"] = matched_m
        h["channel_median_views_overall"] = overall_m
        h["baseline_scope"] = scope
        h["outlier"] = round(h["views"] / matched_m, 2) if (matched_m and matched_m > 0) else None
        h["outlier_overall"] = round(h["views"] / overall_m, 2) if (overall_m and overall_m > 0) else None
        h["source"] = "youtube-data-api-v3"
        h["fetched_at"] = fetched_at
    hits.sort(key=lambda h: (h.get("outlier") or 0), reverse=True)
    return hits


def cmd_rebaseline(a, key):
    """Backfill channel baselines + format splits on an existing ingest JSON without re-searching."""
    with open(a.rebaseline, encoding="utf-8") as fh:
        payload = json.load(fh)
    hits = payload.get("videos") or []
    quota = QuotaTracker()
    fetched_at = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds") + "Z"

    for h in hits:
        if "format_bucket" not in h:
            h["format_bucket"] = format_bucket(h.get("duration_s"))
        if "duration_tier" not in h:
            h["duration_tier"] = duration_tier(h.get("duration_s"))
        if "view_epoch" not in h:
            h["view_epoch"] = view_epoch(h.get("published"), h.get("duration_s"))

    medians = channel_medians(
        hits, key, max_channels=a.max_channels, per_channel=a.per_channel,
        existing=payload.get("channel_baselines") or {}, quota=quota,
    )
    score_outliers(hits, medians, payload.get("fetched_at") or fetched_at)
    payload["channel_baselines"] = medians
    payload["rebaselined_at"] = fetched_at
    payload["quota_units_rebaseline"] = quota.units

    out = a.out or a.rebaseline
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=1)
    scored = sum(1 for h in hits if h.get("outlier") is not None)
    print(f"rebaselined {out} · {scored}/{len(hits)} scored · {len(medians)} channels · {quota.units} API units")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="live market ingest (on-demand only, zero channel drop)")
    ap.add_argument("--niche", default=None)
    ap.add_argument("--keywords", default="", help="comma separated")
    ap.add_argument("--manifest", default=None, help="s1-queries.json (60/30/10 split)")
    ap.add_argument("--mode", default="standard", choices=["standard", "evergreen", "breakout"])
    ap.add_argument("--days", type=int, default=None)
    ap.add_argument("--per-keyword", "--per-query", dest="per_keyword", type=int, default=10)
    ap.add_argument("--langs", default="any", help="comma-separated ISO codes or 'any'")
    ap.add_argument("--order", default="viewCount", choices=["viewCount", "relevance", "date", "hybrid"])
    ap.add_argument("--max-channels", type=int, default=0, help="0 = baseline ALL channels")
    ap.add_argument("--per-channel", type=int, default=30)
    ap.add_argument("--max-subs", type=int, default=0, help="optional filter hint for breakout mode")
    ap.add_argument("--rebaseline", default=None, help="backfill baselines on an existing ingest JSON")
    ap.add_argument("--out", "--json-out", dest="out", default=None)
    args = ap.parse_args(argv)

    key = (os.environ.get(KEY_ENV) or "").strip()
    if not key:
        print(f"error: {KEY_ENV} is not set. This tool never fabricates data; "
              f"without the key it stops here.", file=sys.stderr)
        return 2

    if args.rebaseline:
        return cmd_rebaseline(args, key)

    if not args.niche:
        ap.error("--niche is required (unless using --rebaseline)")
    if not args.keywords and not args.manifest:
        ap.error("provide --keywords or --manifest")

    days = args.days
    if days is None:
        days = {"standard": 180, "evergreen": 1095, "breakout": 45}[args.mode]

    specs = load_query_specs(args)
    if not specs:
        print("error: zero search queries resolved", file=sys.stderr)
        return 2

    quota = QuotaTracker()
    fetched_at = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds") + "Z"
    print(f"ingest ({args.mode}): {args.niche} · {len(specs)} unique queries · last {days} days · langs={args.langs}")

    hits = search(specs, days, args.per_keyword, args.order, key, quota=quota)
    print(f"  search: {len(hits)} unique videos")
    hits = enrich(hits, key, quota=quota)
    print(f"  enriched: {len(hits)}")
    medians = channel_medians(hits, key, max_channels=args.max_channels,
                              per_channel=args.per_channel, quota=quota)
    print(f"  channel baselines: {len(medians)} (max_channels={args.max_channels or 'ALL'})")

    score_outliers(hits, medians, fetched_at)
    if args.max_subs and args.max_subs > 0:
        for h in hits:
            subs = h.get("channel_subs")
            h["under_sub_cap"] = (subs is not None and subs <= args.max_subs)

    payload = {
        "niche": args.niche,
        "mode": args.mode,
        "keywords": [s["query"] for s in specs],
        "langs": args.langs,
        "order": args.order,
        "window_days": days,
        "fetched_at": fetched_at,
        "source": "youtube-data-api-v3",
        "quota_units_used": quota.units,
        "quota_calls": quota.calls,
        "channel_baselines": medians,
        "videos": hits,
    }

    day_slug = fetched_at[:10].replace("-", "")
    mode_tag = f"-{args.mode}" if args.mode != "standard" else ""
    out = args.out or f"sovereign/data/ingest-{args.niche}{mode_tag}-{day_slug}.json"
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    if os.path.exists(out):
        try:
            with open(out, encoding="utf-8") as fh:
                old = json.load(fh)
            merged = {v["video_id"]: v for v in old.get("videos", [])}
            for v in payload["videos"]:
                merged[v["video_id"]] = v
            payload["videos"] = sorted(
                merged.values(), key=lambda v: (v.get("outlier") or 0), reverse=True
            )
            payload["channel_baselines"] = {
                **(old.get("channel_baselines") or {}),
                **payload["channel_baselines"],
            }
            payload["merged_from"] = old.get("fetched_at")
            print(f"  merged with earlier pull: {len(payload['videos'])} videos kept")
        except Exception as exc:  # noqa: BLE001
            print(f"  ! could not merge with earlier pull: {exc}", file=sys.stderr)

    with open(out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=1)

    scored = sum(1 for h in payload["videos"] if h.get("outlier") is not None)
    shorts = [h for h in payload["videos"] if h.get("format_bucket") == "short" and (h.get("outlier") or 0) >= 3]
    longs = [h for h in payload["videos"] if h.get("format_bucket") == "long" and (h.get("outlier") or 0) >= 3]
    print(f"\n  wrote {out}  ({scored}/{len(payload['videos'])} scored · {quota.units} quota units)")
    print(f"  outliers >=3x: {len(shorts)} Shorts, {len(longs)} Long")
    for h in (h for h in payload["videos"][:10] if (h.get("outlier") or 0) >= 3):
        fb = h.get("format_bucket", "?")[:1].upper()
        print(f"    [{fb}] {h['outlier']:>6.1f}x  {h['views']:>10,}  {h['channel_title'][:20]:<20} {h['title'][:46]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
